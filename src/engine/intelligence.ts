import {
  AnalysedRow,
  BrandMetric,
  CategoryMetric,
  ConsumerImpactRow,
  EventCategory,
  ProductSummary,
  StoreMetric,
  StoreSpreadRow,
  TrendPoint,
} from '../types/analytics';

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return Number((sorted[base] + rest * (sorted[base + 1] - sorted[base])).toFixed(2));
  }
  return Number(sorted[base].toFixed(2));
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

export function buildProductSummaries(rows: AnalysedRow[]): ProductSummary[] {
  const map = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const key = `${r.productName}|||${r.quantityUnit}`;
    const list = map.get(key);
    if (list) list.push(r);
    else map.set(key, [r]);
  }

  const summaries: ProductSummary[] = [];
  for (const list of map.values()) {
    list.sort((a, b) => a.observationDate.localeCompare(b.observationDate));
    const first = list[0];
    const last = list[list.length - 1];

    // Group earliest/latest average across stores if multiple stores on boundary dates
    const earliestRows = list.filter((r) => r.observationDate === first.observationDate);
    const latestRows = list.filter((r) => r.observationDate === last.observationDate);

    const earliestQty = mean(earliestRows.map((r) => r.netQuantity));
    const latestQty = mean(latestRows.map((r) => r.netQuantity));
    const earliestPrice = mean(earliestRows.map((r) => r.sellingPriceInr));
    const latestPrice = mean(latestRows.map((r) => r.sellingPriceInr));
    const earliestUnitPrice = mean(earliestRows.map((r) => r.unitPriceInr));
    const latestUnitPrice = mean(latestRows.map((r) => r.unitPriceInr));

    const sfCount = list.filter((r) => r.isShrinkflation).length;
    const infCount = list.filter((r) => r.isInflation).length;

    summaries.push({
      productName: first.productName,
      brandName: first.brandName,
      category: first.category,
      quantityUnit: first.quantityUnit,
      unitPriceBasis: first.unitPriceBasis,
      observations: list.length,
      shrinkflationEvents: sfCount,
      inflationEvents: infCount,
      hasShrinkflation: sfCount > 0,
      earliestDate: first.observationDate,
      latestDate: last.observationDate,
      earliestQty: Number(earliestQty.toFixed(1)),
      latestQty: Number(latestQty.toFixed(1)),
      earliestPrice: Number(earliestPrice.toFixed(2)),
      latestPrice: Number(latestPrice.toFixed(2)),
      earliestUnitPrice: Number(earliestUnitPrice.toFixed(2)),
      latestUnitPrice: Number(latestUnitPrice.toFixed(2)),
      qtyChangeOverallPct:
        earliestQty > 0 ? Number((((latestQty - earliestQty) / earliestQty) * 100).toFixed(2)) : null,
      unitPriceChangeOverallPct:
        earliestUnitPrice > 0
          ? Number((((latestUnitPrice - earliestUnitPrice) / earliestUnitPrice) * 100).toFixed(2))
          : null,
    });
  }

  return summaries.sort((a, b) => (b.unitPriceChangeOverallPct ?? 0) - (a.unitPriceChangeOverallPct ?? 0));
}

export function buildBrandMetrics(rows: AnalysedRow[]): BrandMetric[] {
  const map = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const list = map.get(r.brandName);
    if (list) list.push(r);
    else map.set(r.brandName, [r]);
  }

  const result: BrandMetric[] = [];
  for (const [brandName, list] of map.entries()) {
    const upChanges = list.map((r) => r.unitPriceChangePct).filter((v): v is number => v !== null);
    const qtyChanges = list.map((r) => r.quantityChangePct).filter((v): v is number => v !== null);
    const sfEvents = list.filter((r) => r.isShrinkflation).length;

    result.push({
      brandName,
      productsCount: new Set(list.map((r) => r.productName)).size,
      observations: list.length,
      shrinkflationEvents: sfEvents,
      shrinkflationRatePct: list.length > 0 ? Number(((sfEvents / list.length) * 100).toFixed(1)) : 0,
      avgUnitPriceChangePct: upChanges.length ? Number(mean(upChanges).toFixed(2)) : 0,
      maxUnitPriceChangePct: upChanges.length ? Number(Math.max(...upChanges).toFixed(2)) : 0,
      avgQtyChangePct: qtyChanges.length ? Number(mean(qtyChanges).toFixed(2)) : 0,
    });
  }

  return result.sort((a, b) => b.avgUnitPriceChangePct - a.avgUnitPriceChangePct);
}

export function buildCategoryMetrics(rows: AnalysedRow[]): CategoryMetric[] {
  const map = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const list = map.get(r.category);
    if (list) list.push(r);
    else map.set(r.category, [r]);
  }

  const result: CategoryMetric[] = [];
  for (const [category, list] of map.entries()) {
    const upChanges = list
      .map((r) => r.unitPriceChangePct)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    const sfEvents = list.filter((r) => r.isShrinkflation).length;

    result.push({
      category,
      productsCount: new Set(list.map((r) => r.productName)).size,
      observations: list.length,
      shrinkflationEvents: sfEvents,
      shrinkflationRatePct: list.length > 0 ? Number(((sfEvents / list.length) * 100).toFixed(1)) : 0,
      avgUnitPriceChangePct: upChanges.length ? Number(mean(upChanges).toFixed(2)) : 0,
      q25UpChangePct: quantile(upChanges, 0.25),
      medianUpChangePct: quantile(upChanges, 0.5),
      q75UpChangePct: quantile(upChanges, 0.75),
      maxUpChangePct: upChanges.length ? Number(upChanges[upChanges.length - 1].toFixed(2)) : 0,
    });
  }

  return result.sort((a, b) => b.avgUnitPriceChangePct - a.avgUnitPriceChangePct);
}

export function buildStoreMetrics(rows: AnalysedRow[]): {
  storeMetrics: StoreMetric[];
  storeSpreads: StoreSpreadRow[];
} {
  const storeMap = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const list = storeMap.get(r.storeName);
    if (list) list.push(r);
    else storeMap.set(r.storeName, [r]);
  }

  const storeMetrics: StoreMetric[] = [];
  for (const [storeName, list] of storeMap.entries()) {
    const upChanges = list.map((r) => r.unitPriceChangePct).filter((v): v is number => v !== null);
    storeMetrics.push({
      storeName,
      storeType: list[0]?.storeType ?? 'Retail',
      city: list[0]?.city ?? 'Unspecified',
      observations: list.length,
      productsCount: new Set(list.map((r) => r.productName)).size,
      avgPrice: Number(mean(list.map((r) => r.sellingPriceInr)).toFixed(2)),
      avgUnitPrice: Number(mean(list.map((r) => r.unitPriceInr)).toFixed(2)),
      shrinkflationEvents: list.filter((r) => r.isShrinkflation).length,
      avgUnitPriceChangePct: upChanges.length ? Number(mean(upChanges).toFixed(2)) : 0,
    });
  }

  storeMetrics.sort((a, b) => a.avgPrice - b.avgPrice);

  // Cross-store price spread per (productName, quantityUnit, observationMonth)
  const spreadGroups = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const key = `${r.productName}|||${r.quantityUnit}|||${r.observationMonth}`;
    const arr = spreadGroups.get(key);
    if (arr) arr.push(r);
    else spreadGroups.set(key, [r]);
  }

  const storeSpreads: StoreSpreadRow[] = [];
  for (const list of spreadGroups.values()) {
    const byStore = new Map<string, number[]>();
    for (const r of list) {
      const prices = byStore.get(r.storeName);
      if (prices) prices.push(r.unitPriceInr);
      else byStore.set(r.storeName, [r.unitPriceInr]);
    }
    if (byStore.size < 2) continue;

    const storeAvgs = Array.from(byStore.entries()).map(([store, prices]) => ({
      store,
      avgUnitPrice: mean(prices),
    }));
    storeAvgs.sort((a, b) => a.avgUnitPrice - b.avgUnitPrice);

    const cheapest = storeAvgs[0];
    const mostExpensive = storeAvgs[storeAvgs.length - 1];
    if (cheapest.avgUnitPrice <= 0) continue;

    const spreadAbs = mostExpensive.avgUnitPrice - cheapest.avgUnitPrice;
    const spreadPct = (spreadAbs / cheapest.avgUnitPrice) * 100;

    storeSpreads.push({
      productName: list[0].productName,
      quantityUnit: list[0].quantityUnit,
      observationMonth: list[0].observationMonth,
      cheapestStore: cheapest.store,
      cheapestPrice: Number(cheapest.avgUnitPrice.toFixed(2)),
      mostExpensiveStore: mostExpensive.store,
      mostExpensivePrice: Number(mostExpensive.avgUnitPrice.toFixed(2)),
      priceSpreadAbs: Number(spreadAbs.toFixed(2)),
      priceSpreadPct: Number(spreadPct.toFixed(1)),
      storesCompared: storeAvgs.length,
    });
  }

  storeSpreads.sort((a, b) => b.priceSpreadPct - a.priceSpreadPct);
  return { storeMetrics, storeSpreads };
}

export function buildConsumerImpact(rows: AnalysedRow[]): ConsumerImpactRow[] {
  const impacts: ConsumerImpactRow[] = [];

  for (const r of rows) {
    if (
      r.prevNetQuantity === null ||
      r.prevPriceInr === null ||
      r.prevUnitPriceInr === null ||
      r.prevNetQuantity <= 0 ||
      r.prevPriceInr <= 0 ||
      r.unitPriceChangePct === null
    ) {
      continue;
    }

    if (!r.isShrinkflation && r.eventCategory !== EventCategory.PRICE_INCREASE_ONLY) {
      continue;
    }

    // Cost to purchase the original quantity (prevNetQuantity) at the new unit price
    const equivalentQtyCost =
      r.quantityUnit === 'count'
        ? r.prevNetQuantity * r.unitPriceInr
        : (r.prevNetQuantity / 100) * r.unitPriceInr;

    const additionalCost = equivalentQtyCost - r.prevPriceInr;
    const additionalCostPct = (additionalCost / r.prevPriceInr) * 100;

    if (additionalCostPct <= 0.1) continue;

    const impactType: ConsumerImpactRow['impactType'] =
      r.eventCategory === EventCategory.SHRINKFLATION_PRICE_UNCHANGED
        ? 'SHRINKFLATION'
        : r.eventCategory === EventCategory.SHRINKFLATION_AND_PRICE_INCREASE
          ? 'COMBINED'
          : r.eventCategory === EventCategory.PRICE_INCREASE_ONLY
            ? 'PRICE_INCREASE'
            : 'OTHER';

    impacts.push({
      id: `imp-${r.rowId}`,
      observationDate: r.observationDate,
      productName: r.productName,
      brandName: r.brandName,
      category: r.category,
      storeName: r.storeName,
      quantityUnit: r.quantityUnit,
      oldQty: r.prevNetQuantity,
      newQty: r.netQuantity,
      qtyReductionPct: Number(Math.abs(Math.min(0, r.quantityChangePct ?? 0)).toFixed(2)),
      oldPrice: r.prevPriceInr,
      newPrice: r.sellingPriceInr,
      priceChangePct: r.displayedPriceChangePct ?? 0,
      oldUnitPrice: r.prevUnitPriceInr,
      newUnitPrice: r.unitPriceInr,
      unitPriceIncreasePct: r.unitPriceChangePct,
      equivalentQtyCost: Number(equivalentQtyCost.toFixed(2)),
      additionalCostPerPurchase: Number(additionalCost.toFixed(2)),
      additionalCostPct: Number(additionalCostPct.toFixed(2)),
      impactType,
      eventCategory: r.eventCategory,
    });
  }

  return impacts.sort((a, b) => b.additionalCostPct - a.additionalCostPct);
}

export function buildTrendSeries(rows: AnalysedRow[]): {
  monthlyTrends: TrendPoint[];
  quarterlyTrends: TrendPoint[];
} {
  if (rows.length === 0) return { monthlyTrends: [], quarterlyTrends: [] };

  const monthMap = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const list = monthMap.get(r.observationMonth);
    if (list) list.push(r);
    else monthMap.set(r.observationMonth, [r]);
  }

  const sortedMonths = Array.from(monthMap.keys()).sort();
  const monthlyTrends: TrendPoint[] = [];

  if (sortedMonths.length > 0) {
    const [startY, startM] = sortedMonths[0].split('-').map(Number);
    const [endY, endM] = sortedMonths[sortedMonths.length - 1].split('-').map(Number);

    let y = startY;
    let m = startM;
    let guard = 0;
    while ((y < endY || (y === endY && m <= endM)) && guard < 120) {
      guard++;
      const period = `${y}-${String(m).padStart(2, '0')}`;
      const list = monthMap.get(period);
      if (!list || list.length === 0) {
        monthlyTrends.push({
          period,
          observations: 0,
          shrinkflationEvents: 0,
          priceHikeEvents: 0,
          avgUnitPriceChangePct: null,
          avgQtyChangePct: null,
          isGap: true,
        });
      } else {
        const upChanges = list.map((r) => r.unitPriceChangePct).filter((v): v is number => v !== null);
        const qtyChanges = list.map((r) => r.quantityChangePct).filter((v): v is number => v !== null);
        monthlyTrends.push({
          period,
          observations: list.length,
          shrinkflationEvents: list.filter((r) => r.isShrinkflation).length,
          priceHikeEvents: list.filter((r) => r.eventCategory === EventCategory.PRICE_INCREASE_ONLY).length,
          avgUnitPriceChangePct: upChanges.length ? Number(mean(upChanges).toFixed(2)) : 0,
          avgQtyChangePct: qtyChanges.length ? Number(mean(qtyChanges).toFixed(2)) : 0,
          isGap: false,
        });
      }
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
  }

  const qMap = new Map<string, AnalysedRow[]>();
  for (const r of rows) {
    const [yr, mo] = r.observationMonth.split('-').map(Number);
    const q = Math.ceil(mo / 3);
    const qKey = `${yr}-Q${q}`;
    const list = qMap.get(qKey);
    if (list) list.push(r);
    else qMap.set(qKey, [r]);
  }

  const quarterlyTrends: TrendPoint[] = Array.from(qMap.keys())
    .sort()
    .map((period) => {
      const list = qMap.get(period)!;
      const upChanges = list.map((r) => r.unitPriceChangePct).filter((v): v is number => v !== null);
      const qtyChanges = list.map((r) => r.quantityChangePct).filter((v): v is number => v !== null);
      return {
        period,
        observations: list.length,
        shrinkflationEvents: list.filter((r) => r.isShrinkflation).length,
        priceHikeEvents: list.filter((r) => r.eventCategory === EventCategory.PRICE_INCREASE_ONLY).length,
        avgUnitPriceChangePct: upChanges.length ? Number(mean(upChanges).toFixed(2)) : 0,
        avgQtyChangePct: qtyChanges.length ? Number(mean(qtyChanges).toFixed(2)) : 0,
        isGap: false,
      };
    });

  return { monthlyTrends, quarterlyTrends };
}
