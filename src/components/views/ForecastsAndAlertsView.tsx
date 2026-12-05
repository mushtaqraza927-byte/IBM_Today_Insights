import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { PipelineResult, SeverityLevel } from '../../types/analytics';
import { ForecastChart } from '../charts/Charts';
import { EmptyNotice, KpiMetric, SeverityLabel } from '../ui/SharedPrimitives';
import { exportRowsToCsv } from '../../engine/reports';

export function ForecastsAndAlertsView({ result }: { result: PipelineResult }) {
  const [subTab, setSubTab] = useState<'forecasts' | 'anomalies' | 'alerts'>('forecasts');
  const [selectedForecastProd, setSelectedForecastProd] = useState<string>(
    result.forecasts[0]?.productName ?? ''
  );
  const [severityFilter, setSeverityFilter] = useState<'ALL' | SeverityLevel>('ALL');

  const activeForecast =
    result.forecasts.find((f) => f.productName === selectedForecastProd) ?? result.forecasts[0];

  const filteredAlerts = result.alerts.filter(
    (a) => severityFilter === 'ALL' || a.severity === severityFilter
  );

  const beatBaselineCount = result.forecasts.filter((f) => f.beatBaseline).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Forecasts, Anomalies & Early Warnings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Chronological unit-price predictions, statistical outlier detection, and severity-ranked alerts.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ['forecasts', `Forecasts (${result.forecasts.length})`],
              ['anomalies', `Anomalies (${result.anomalies.length})`],
              ['alerts', `Alerts (${result.alerts.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'forecasts' && (
        <>
          {result.forecasts.length === 0 ? (
            <EmptyNotice
              title="Insufficient historical depth for forecasting"
              message="Forecasting requires at least 5 distinct monthly observations per product + measurement unit."
            />
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <KpiMetric
                  label="Forecastable SKUs"
                  value={result.forecasts.length.toString()}
                  subtext="Minimum 5 monthly points enforced"
                />
                <KpiMetric
                  label="Models Beating Naive Baseline"
                  value={`${beatBaselineCount} / ${result.forecasts.length}`}
                  subtext="Evaluated on 25% chronological holdout"
                  tone={beatBaselineCount > 0 ? 'positive' : 'neutral'}
                />
                <KpiMetric
                  label="Active Model (Selected SKU)"
                  value={activeForecast.modelName}
                  subtext={`Holdout RMSE ₹${activeForecast.rmse.toFixed(2)} vs Naive ₹${activeForecast.baselineRmse.toFixed(2)}`}
                />
              </div>

              <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                      [PREDICTION] Statistical Projection
                    </div>
                    <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {activeForecast.productName} — Unit Price Forecast ({activeForecast.unitPriceBasis})
                    </h2>
                  </div>
                  <div>
                    <label
                      htmlFor="fc-prod-select"
                      className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                    >
                      Select Forecast SKU
                    </label>
                    <select
                      id="fc-prod-select"
                      value={activeForecast.productName}
                      onChange={(e) => setSelectedForecastProd(e.target.value)}
                      className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {result.forecasts.map((f) => (
                        <option key={`${f.productName}-${f.quantityUnit}`} value={f.productName}>
                          {f.productName} ({f.projectedChangePct >= 0 ? '+' : ''}
                          {f.projectedChangePct.toFixed(1)}%)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <ForecastChart
                  series={activeForecast.series}
                  unitPriceBasis={activeForecast.unitPriceBasis}
                />
              </section>

              {/* Model Evaluation Leaderboard */}
              <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                  Chronological Holdout Validation Metrics
                </h2>
                <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                  Zero future leakage: models trained on initial 75% of series and scored on final 25%
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2.5 pr-3 font-medium">Product</th>
                        <th className="py-2.5 pr-3 font-medium">Model</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Train / Test</th>
                        <th className="py-2.5 pr-3 text-right font-medium">MAE</th>
                        <th className="py-2.5 pr-3 text-right font-medium">RMSE</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Naive RMSE</th>
                        <th className="py-2.5 pr-3 text-right font-medium">Latest → [PREDICTION]</th>
                        <th className="py-2.5 text-right font-medium">Projected Δ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {result.forecasts.map((f) => (
                        <tr
                          key={`${f.productName}-${f.quantityUnit}`}
                          onClick={() => setSelectedForecastProd(f.productName)}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            {f.productName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                            {f.modelName}
                            {f.beatBaseline ? ' · Beats baseline' : ''}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {f.nTrain} / {f.nTest}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            ₹{f.mae.toFixed(2)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            ₹{f.rmse.toFixed(2)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-500 tabular-nums">
                            ₹{f.baselineRmse.toFixed(2)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            ₹{f.latestActualUnitPrice.toFixed(2)} → ₹{f.projectedEndUnitPrice.toFixed(2)}
                          </td>
                          <td
                            className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                              f.projectedChangePct > 3
                                ? 'text-rose-600 dark:text-rose-400'
                                : f.projectedChangePct < -3
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {f.projectedChangePct >= 0 ? '+' : ''}
                            {f.projectedChangePct.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {subTab === 'anomalies' && (
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Statistical Anomaly Detection
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unsupervised MAD Z-score, 2.0×IQR fences, and multi-feature spike scoring (anomalies do not automatically imply shrinkflation)
              </p>
            </div>
          </div>

          {result.anomalies.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
              No statistical outliers exceeded anomaly thresholds.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Severity</th>
                    <th className="py-2.5 pr-3 font-medium">Date</th>
                    <th className="py-2.5 pr-3 font-medium">Product · Store</th>
                    <th className="py-2.5 pr-3 font-medium">Method</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Z-Score</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Unit Price</th>
                    <th className="py-2.5 font-medium">Diagnostic Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.anomalies.slice(0, 80).map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <SeverityLabel severity={a.severity} />
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                        {a.observationDate}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {a.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {a.storeName} · {a.brandName}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {a.method}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-medium tabular-nums">
                        {a.zScore >= 0 ? '+' : ''}
                        {a.zScore.toFixed(2)}σ
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        ₹{a.unitPriceInr.toFixed(2)}
                      </td>
                      <td className="max-w-xs py-2.5 text-slate-600 dark:text-slate-400">{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {subTab === 'alerts' && (
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Early-Warning Alert Center
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                De-duplicated alerts from historical events, statistical anomalies, and [PREDICTION] forecasts
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as 'ALL' | SeverityLevel)}
                aria-label="Filter alerts by severity"
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="ALL">All Severities ({result.alerts.length})</option>
                <option value="HIGH_RISK">High Risk</option>
                <option value="REQUIRES_VERIFICATION">Requires Verification</option>
                <option value="WARNING">Warning</option>
                <option value="INFORMATIONAL">Informational</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    result.alerts.map((a) => ({
                      Severity: a.severity,
                      Source: a.source,
                      Is_Prediction: a.isPrediction,
                      Date: a.observationDate,
                      Product: a.productName,
                      Store: a.storeName,
                      Type: a.alertType,
                      Explanation: a.explanation,
                      Recommended_Action: a.recommendedAction,
                    })),
                    'today_insights_alerts.csv'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export Alerts CSV
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredAlerts.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No alerts match the selected severity filter.
              </p>
            ) : (
              filteredAlerts.slice(0, 60).map((alert) => (
                <div key={alert.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      <SeverityLabel severity={alert.severity} />
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {alert.alertType}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {alert.source} · {alert.observationDate}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                    {alert.productName} ·{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {alert.storeName}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {alert.explanation}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Action: {alert.recommendedAction}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      )}
    </div>
  );
}
