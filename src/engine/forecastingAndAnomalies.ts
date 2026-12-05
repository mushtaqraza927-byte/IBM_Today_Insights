import {
  AlertItem,
  AnalysedRow,
  AnomalyRow,
  ConsumerImpactRow,
  ExplainableInsight,
  ForecastEvaluation,
  ForecastPoint,
  SeverityLevel,
} from '../types/analytics';

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function detectAnomalies(rows: AnalysedRow[]): AnomalyRow[] {
  const byProduct = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const key = `${r.productName}|||${r.quantityUnit}`;
    const list = byProduct.get(key);
    if (list) list.push(r);
    else byProduct.set(key, [r]);
  }

  const anomalies: AnomalyRow[] = [];

  for (const list of byProduct.values()) {
    if (list.length < 3) continue;
    const unitPrices = list.map((r) => r.unitPriceInr);
    const med = median(unitPrices);
    const absDevs = unitPrices.map((v) => Math.abs(v - med));
    const mad = median(absDevs);
    const sorted = [...unitPrices].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;

    for (const r of list) {
      const zScore =
        mad > 0
          ? Number(((0.6745 * (r.unitPriceInr - med)) / mad).toFixed(2))
          : 0;
      const upChg = r.unitPriceChangePct ?? 0;
      const qtyChg = r.quantityChangePct ?? 0;

      const isIqrOutlier = iqr > 0 && (r.unitPriceInr > q3 + 2.0 * iqr || r.unitPriceInr < q1 - 2.0 * iqr);
      const isSpike = Math.abs(upChg) >= 20 || qtyChg <= -10;
      const isZOutlier = Math.abs(zScore) >= 2.5;

      if (!isZOutlier && !isIqrOutlier && !isSpike) continue;

      const score = Number(
        Math.max(Math.abs(zScore), Math.abs(upChg) / 10, Math.abs(qtyChg) / 5).toFixed(2)
      );

      let severity: SeverityLevel = 'INFORMATIONAL';
      if (Math.abs(zScore) >= 4.0 || upChg >= 25 || qtyChg <= -15) {
        severity = 'HIGH_RISK';
      } else if (Math.abs(zScore) >= 2.5 || Math.abs(upChg) >= 12 || qtyChg <= -7) {
        severity = 'WARNING';
      }

      const method: AnomalyRow['method'] = isSpike
        ? 'Multi-Feature Spike'
        : isZOutlier
          ? 'Z-Score (MAD)'
          : 'IQR Fence';

      const reasons: string[] = [];
      if (isZOutlier) reasons.push(`MAD Z-score ${zScore > 0 ? '+' : ''}${zScore.toFixed(1)}σ vs product median`);
      if (isIqrOutlier) reasons.push(`Outside 2.0×IQR bounds (₹${q1.toFixed(2)}–₹${q3.toFixed(2)})`);
      if (upChg >= 20) reasons.push(`Unit price surged +${upChg.toFixed(1)}% in single transition`);
      if (qtyChg <= -10) reasons.push(`Package size dropped ${Math.abs(qtyChg).toFixed(1)}%`);

      anomalies.push({
        id: `anom-${r.rowId}`,
        observationDate: r.observationDate,
        productName: r.productName,
        brandName: r.brandName,
        category: r.category,
        storeName: r.storeName,
        quantityUnit: r.quantityUnit,
        unitPriceInr: r.unitPriceInr,
        unitPriceChangePct: r.unitPriceChangePct,
        quantityChangePct: r.quantityChangePct,
        zScore,
        anomalyScore: score,
        severity,
        method,
        reason: reasons.join('; '),
      });
    }
  }

  return anomalies.sort((a, b) => b.anomalyScore - a.anomalyScore);
}

function addMonths(ym: string, offset: number): string {
  const [y0, m0] = ym.split('-').map(Number);
  const total = y0 * 12 + (m0 - 1) + offset;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

function holtForecast(values: number[], horizon: number, alpha = 0.65, beta = 0.25): number[] {
  if (values.length === 0) return [];
  if (values.length === 1) return Array(horizon).fill(values[0]);

  let level = values[0];
  let trend = values[1] - values[0];

  for (let i = 1; i < values.length; i++) {
    const prevLevel = level;
    level = alpha * values[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }

  const out: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    out.push(Math.max(0.01, level + h * trend));
  }
  return out;
}

function smaForecast(values: number[], horizon: number, window = 3): number[] {
  const slice = values.slice(-Math.min(window, values.length));
  const avg = slice.reduce((a, b) => a + b, 0) / slice.length;
  return Array(horizon).fill(Math.max(0.01, avg));
}

function naiveForecast(values: number[], horizon: number): number[] {
  const last = values[values.length - 1] ?? 0;
  return Array(horizon).fill(Math.max(0.01, last));
}

function evalMetrics(actuals: number[], preds: number[]) {
  const n = actuals.length;
  let absErr = 0;
  let sqErr = 0;
  let pctErr = 0;
  let pctCount = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    absErr += Math.abs(err);
    sqErr += err * err;
    if (actuals[i] > 0) {
      pctErr += Math.abs(err / actuals[i]) * 100;
      pctCount++;
    }
  }

  return {
    mae: Number((absErr / n).toFixed(4)),
    rmse: Number(Math.sqrt(sqErr / n).toFixed(4)),
    mape: pctCount > 0 ? Number((pctErr / pctCount).toFixed(2)) : null,
  };
}

export function runForecasting(rows: AnalysedRow[], horizon = 3): ForecastEvaluation[] {
  // Aggregate monthly mean unit price per (productName, quantityUnit)
  const prodMonthMap = new Map<string, Map<string, number[]>>();
  const prodBasisMap = new Map<string, string>();

  for (const r of rows) {
    const key = `${r.productName}|||${r.quantityUnit}`;
    prodBasisMap.set(key, r.unitPriceBasis);
    let mMap = prodMonthMap.get(key);
    if (!mMap) {
      mMap = new Map<string, number[]>();
      prodMonthMap.set(key, mMap);
    }
    const arr = mMap.get(r.observationMonth);
    if (arr) arr.push(r.unitPriceInr);
    else mMap.set(r.observationMonth, [r.unitPriceInr]);
  }

  const evaluations: ForecastEvaluation[] = [];

  for (const [key, mMap] of prodMonthMap.entries()) {
    const periods = Array.from(mMap.keys()).sort();
    if (periods.length < 5) continue;

    const [productName, quantityUnit] = key.split('|||');
    const unitPriceBasis = prodBasisMap.get(key) ?? 'per 100g';
    const values = periods.map((p) => {
      const arr = mMap.get(p)!;
      return Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(4));
    });

    // Chronological split: last 25% (min 2) held out
    const nTest = Math.max(2, Math.floor(values.length * 0.25));
    const nTrain = values.length - nTest;
    if (nTrain < 3) continue;

    const train = values.slice(0, nTrain);
    const test = values.slice(nTrain);

    const naivePreds = naiveForecast(train, nTest);
    const smaPreds = smaForecast(train, nTest, 3);
    const holtPreds = holtForecast(train, nTest);

    const naiveEval = evalMetrics(test, naivePreds);
    const smaEval = evalMetrics(test, smaPreds);
    const holtEval = evalMetrics(test, holtPreds);

    let chosenName: ForecastEvaluation['modelName'] = 'Naive';
    let chosenEval = naiveEval;

    if (holtEval.rmse <= smaEval.rmse && holtEval.rmse < naiveEval.rmse) {
      chosenName = 'Holt ETS';
      chosenEval = holtEval;
    } else if (smaEval.rmse < naiveEval.rmse) {
      chosenName = 'SMA-3';
      chosenEval = smaEval;
    }

    // Residual std for 95% confidence interval
    const futurePreds =
      chosenName === 'Holt ETS'
        ? holtForecast(values, horizon)
        : chosenName === 'SMA-3'
          ? smaForecast(values, horizon, 3)
          : naiveForecast(values, horizon);

    const residualStd = Math.max(chosenEval.rmse, values[values.length - 1] * 0.02);

    const series: ForecastPoint[] = periods.map((period, idx) => ({
      period,
      actual: Number(values[idx].toFixed(2)),
      predicted: null,
      lowerBound: null,
      upperBound: null,
      isPrediction: false,
    }));

    const lastPeriod = periods[periods.length - 1];
    const lastVal = values[values.length - 1];

    // Bridge last actual point so chart lines connect seamlessly
    if (series.length > 0) {
      series[series.length - 1].predicted = series[series.length - 1].actual;
    }

    for (let h = 1; h <= horizon; h++) {
      const pred = Number(futurePreds[h - 1].toFixed(2));
      const margin = Number((1.96 * residualStd * Math.sqrt(h)).toFixed(2));
      series.push({
        period: addMonths(lastPeriod, h),
        actual: null,
        predicted: pred,
        lowerBound: Number(Math.max(0.01, pred - margin).toFixed(2)),
        upperBound: Number((pred + margin).toFixed(2)),
        isPrediction: true,
      });
    }

    const projectedEnd = Number(futurePreds[futurePreds.length - 1].toFixed(2));
    const projectedChangePct =
      lastVal > 0 ? Number((((projectedEnd - lastVal) / lastVal) * 100).toFixed(2)) : 0;

    evaluations.push({
      productName,
      quantityUnit,
      unitPriceBasis,
      modelName: chosenName,
      nTrain,
      nTest,
      mae: chosenEval.mae,
      rmse: chosenEval.rmse,
      mape: chosenEval.mape,
      baselineRmse: naiveEval.rmse,
      beatBaseline: chosenName !== 'Naive' && chosenEval.rmse < naiveEval.rmse,
      latestActualUnitPrice: Number(lastVal.toFixed(2)),
      projectedEndUnitPrice: projectedEnd,
      projectedChangePct,
      series,
    });
  }

  return evaluations.sort((a, b) => Math.abs(b.projectedChangePct) - Math.abs(a.projectedChangePct));
}

export function generateAlerts(
  rows: AnalysedRow[],
  anomalies: AnomalyRow[],
  forecasts: ForecastEvaluation[]
): AlertItem[] {
  const alerts: AlertItem[] = [];
  const dedup = new Set<string>();

  // 1. Historical threshold alerts
  for (const r of rows) {
    const upChg = r.unitPriceChangePct ?? 0;
    const qtyChg = r.quantityChangePct ?? 0;

    if (upChg >= 10 || qtyChg <= -5) {
      const key = `hist-${r.productName}-${r.storeName}-${r.observationDate}`;
      if (dedup.has(key)) continue;
      dedup.add(key);

      const isHigh = upChg >= 25 || qtyChg <= -15;
      const severity: SeverityLevel = isHigh ? 'HIGH_RISK' : 'WARNING';

      alerts.push({
        id: `alt-${r.rowId}`,
        productName: r.productName,
        brandName: r.brandName,
        category: r.category,
        storeName: r.storeName,
        observationDate: r.observationDate,
        alertType: r.isShrinkflation ? 'Shrinkflation Trigger' : 'Unit-Price Surge',
        severity,
        source: 'HISTORICAL',
        isPrediction: false,
        pctChange: upChg,
        explanation: r.detectionNote,
        recommendedAction: r.isShrinkflation
          ? 'Verify pack weight label on shelf and flag supplier for shrinkflation audit.'
          : 'Benchmark competitor retail pricing and review margin pass-through.',
      });
    }
  }

  // 2. Anomaly alerts
  for (const a of anomalies.slice(0, 25)) {
    const key = `anom-${a.productName}-${a.storeName}-${a.observationDate}`;
    if (dedup.has(key)) continue;
    dedup.add(key);

    alerts.push({
      id: `alt-anom-${a.id}`,
      productName: a.productName,
      brandName: a.brandName,
      category: a.category,
      storeName: a.storeName,
      observationDate: a.observationDate,
      alertType: `Statistical Anomaly (${a.method})`,
      severity: a.severity === 'HIGH_RISK' ? 'REQUIRES_VERIFICATION' : a.severity,
      source: 'ANOMALY',
      isPrediction: false,
      pctChange: a.unitPriceChangePct,
      explanation: `${a.reason}. Note: statistical anomalies do not automatically indicate shrinkflation.`,
      recommendedAction: 'Inspect promotional tags or data entry accuracy for this store observation.',
    });
  }

  // 3. Forecast alerts (strictly marked as predictions)
  for (const f of forecasts) {
    if (f.projectedChangePct >= 8) {
      const severity: SeverityLevel = f.projectedChangePct >= 18 ? 'WARNING' : 'INFORMATIONAL';
      alerts.push({
        id: `alt-fc-${f.productName}-${f.quantityUnit}`,
        productName: f.productName,
        brandName: 'Multiple Brands',
        category: 'Forecast Projection',
        storeName: 'All Stores',
        observationDate: f.series[f.series.length - 1]?.period ?? 'Upcoming',
        alertType: `[PREDICTION] Projected +${f.projectedChangePct.toFixed(1)}% Unit Price`,
        severity,
        source: 'FORECAST',
        isPrediction: true,
        pctChange: f.projectedChangePct,
        explanation: `[PREDICTION] ${f.modelName} projects unit price rising from ₹${f.latestActualUnitPrice.toFixed(2)} to ₹${f.projectedEndUnitPrice.toFixed(2)} ${f.unitPriceBasis} over the next ${f.series.filter((p) => p.isPrediction).length} months.`,
        recommendedAction: 'Consider forward procurement or alternative SKU sourcing if trend persists.',
      });
    }
  }

  const rank: Record<SeverityLevel, number> = {
    HIGH_RISK: 0,
    REQUIRES_VERIFICATION: 1,
    WARNING: 2,
    INFORMATIONAL: 3,
  };

  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function generateExplainableInsights(
  rows: AnalysedRow[],
  impacts: ConsumerImpactRow[],
  anomalies: AnomalyRow[],
  forecasts: ForecastEvaluation[]
): ExplainableInsight[] {
  const insights: ExplainableInsight[] = [];

  const sfRows = rows.filter((r) => r.isShrinkflation);
  if (sfRows.length > 0) {
    const worst = [...sfRows].sort((a, b) => (b.unitPriceChangePct ?? 0) - (a.unitPriceChangePct ?? 0))[0];
    insights.push({
      id: 'ins-sf-top',
      category: 'PATTERN',
      severity: 'HIGH_RISK',
      title: `${sfRows.length} confirmed shrinkflation event${sfRows.length > 1 ? 's' : ''} detected across dataset`,
      summary: `Peak unit-price shock occurred on ${worst.productName} (${worst.brandName}) at ${worst.storeName} on ${worst.observationDate}, where unit price jumped +${(worst.unitPriceChangePct ?? 0).toFixed(1)}% while pack size dropped ${Math.abs(worst.quantityChangePct ?? 0).toFixed(1)}%.`,
      productName: worst.productName,
      brandName: worst.brandName,
      isPrediction: false,
      evidence: {
        'Total Shrinkflation Events': sfRows.length,
        'Affected SKUs': new Set(sfRows.map((r) => r.productName)).size,
        'Peak Unit-Price Jump': `+${(worst.unitPriceChangePct ?? 0).toFixed(1)}%`,
      },
    });
  }

  if (impacts.length > 0) {
    const topImpact = impacts[0];
    const avgCostIncrease =
      impacts.reduce((acc, i) => acc + i.additionalCostPct, 0) / impacts.length;

    insights.push({
      id: 'ins-consumer-impact',
      category: 'CONSUMER_IMPACT',
      severity: avgCostIncrease >= 15 ? 'HIGH_RISK' : 'WARNING',
      title: `Consumers absorb +${avgCostIncrease.toFixed(1)}% average effective cost increase on impacted SKUs`,
      summary: `Buying the original ${topImpact.oldQty}${topImpact.quantityUnit} of ${topImpact.productName} at the new unit price of ₹${topImpact.newUnitPrice.toFixed(2)} ${topImpact.quantityUnit === 'count' ? 'per unit' : `per 100${topImpact.quantityUnit}`} theoretically costs ₹${topImpact.equivalentQtyCost.toFixed(2)} vs ₹${topImpact.oldPrice.toFixed(2)} previously (+${topImpact.additionalCostPct.toFixed(1)}%).`,
      productName: topImpact.productName,
      brandName: topImpact.brandName,
      isPrediction: false,
      evidence: {
        'Impacted Transitions': impacts.length,
        'Avg Effective Cost Increase': `+${avgCostIncrease.toFixed(1)}%`,
        'Highest SKU Impact': `+${topImpact.additionalCostPct.toFixed(1)}%`,
      },
    });
  }

  if (anomalies.length > 0) {
    const highAnoms = anomalies.filter((a) => a.severity === 'HIGH_RISK');
    const topAnom = anomalies[0];
    insights.push({
      id: 'ins-anomaly-summary',
      category: 'ANOMALY',
      severity: highAnoms.length > 0 ? 'REQUIRES_VERIFICATION' : 'WARNING',
      title: `${anomalies.length} statistical pricing anomalies flagged (${highAnoms.length} high-risk)`,
      summary: `${topAnom.productName} at ${topAnom.storeName} (${topAnom.observationDate}) recorded the highest anomaly score (${topAnom.anomalyScore}) via ${topAnom.method}: ${topAnom.reason}.`,
      productName: topAnom.productName,
      brandName: topAnom.brandName,
      isPrediction: false,
      evidence: {
        'Total Anomalies': anomalies.length,
        'High-Risk Outliers': highAnoms.length,
        'Peak Z-Score': `${topAnom.zScore.toFixed(2)}σ`,
      },
    });
  }

  const risingForecasts = forecasts.filter((f) => f.projectedChangePct > 3);
  if (risingForecasts.length > 0) {
    const topFc = risingForecasts[0];
    insights.push({
      id: 'ins-forecast-up',
      category: 'FORECAST',
      severity: topFc.projectedChangePct >= 15 ? 'WARNING' : 'INFORMATIONAL',
      title: `[PREDICTION] ${risingForecasts.length} SKU${risingForecasts.length > 1 ? 's' : ''} projected to experience unit-price inflation`,
      summary: `[PREDICTION] Using ${topFc.modelName} (holdout RMSE ₹${topFc.rmse.toFixed(2)}), ${topFc.productName} is projected to move from ₹${topFc.latestActualUnitPrice.toFixed(2)} to ₹${topFc.projectedEndUnitPrice.toFixed(2)} ${topFc.unitPriceBasis} (+${topFc.projectedChangePct.toFixed(1)}%).`,
      productName: topFc.productName,
      isPrediction: true,
      evidence: {
        'Model Selected': topFc.modelName,
        'Validation RMSE': `₹${topFc.rmse.toFixed(2)}`,
        'Projected Change': `+${topFc.projectedChangePct.toFixed(1)}%`,
      },
    });
  }

  return insights;
}
