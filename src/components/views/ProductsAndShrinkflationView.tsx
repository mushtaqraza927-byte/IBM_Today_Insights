import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { EventCategory, PipelineResult } from '../../types/analytics';
import { SimpleLineChart } from '../charts/Charts';
import { EmptyNotice, formatEventLabel } from '../ui/SharedPrimitives';
import { exportRowsToCsv } from '../../engine/reports';

export function ProductsAndShrinkflationView({
  result,
  selectedProduct,
  onSelectProduct,
}: {
  result: PipelineResult;
  selectedProduct: string;
  onSelectProduct: (name: string) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [eventFilter, setEventFilter] = useState<'ALL' | 'SHRINKFLATION' | 'INFLATION'>('ALL');
  const [storeFilter, setStoreFilter] = useState<string>('ALL');

  const productNames = useMemo(
    () => Array.from(new Set(result.analysedRows.map((r) => r.productName))).sort(),
    [result.analysedRows]
  );

  const activeProduct = productNames.includes(selectedProduct)
    ? selectedProduct
    : (result.productSummaries.find((p) => p.hasShrinkflation)?.productName ?? productNames[0] ?? '');

  const activeSummary = useMemo(
    () => result.productSummaries.find((p) => p.productName === activeProduct),
    [result.productSummaries, activeProduct]
  );

  const productStores = useMemo(() => {
    const stores = new Set(
      result.analysedRows.filter((r) => r.productName === activeProduct).map((r) => r.storeName)
    );
    return ['ALL', ...Array.from(stores).sort()];
  }, [result.analysedRows, activeProduct]);

  const productSeries = useMemo(() => {
    const rows = result.analysedRows
      .filter(
        (r) =>
          r.productName === activeProduct &&
          (storeFilter === 'ALL' || r.storeName === storeFilter)
      )
      .sort((a, b) => a.observationDate.localeCompare(b.observationDate));

    // If ALL stores, average by observationDate for clean timeline
    if (storeFilter === 'ALL') {
      const byDate = new Map<string, typeof rows>();
      for (const r of rows) {
        const arr = byDate.get(r.observationDate);
        if (arr) arr.push(r);
        else byDate.set(r.observationDate, [r]);
      }
      return Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, list]) => {
          const avgPrice = list.reduce((s, x) => s + x.sellingPriceInr, 0) / list.length;
          const avgUnitPrice = list.reduce((s, x) => s + x.unitPriceInr, 0) / list.length;
          const avgQty = list.reduce((s, x) => s + x.netQuantity, 0) / list.length;
          const hasSf = list.some((x) => x.isShrinkflation);
          const hasHike = list.some((x) => x.eventCategory === EventCategory.PRICE_INCREASE_ONLY);
          const highlight: 'shrinkflation' | 'hike' | 'normal' = hasSf
            ? 'shrinkflation'
            : hasHike
              ? 'hike'
              : 'normal';
          return { date, avgPrice, avgUnitPrice, avgQty, highlight };
        });
    }

    return rows.map((r) => ({
      date: r.observationDate,
      avgPrice: r.sellingPriceInr,
      avgUnitPrice: r.unitPriceInr,
      avgQty: r.netQuantity,
      highlight: (r.isShrinkflation
        ? 'shrinkflation'
        : r.eventCategory === EventCategory.PRICE_INCREASE_ONLY
          ? 'hike'
          : 'normal') as 'shrinkflation' | 'hike' | 'normal',
    }));
  }, [result.analysedRows, activeProduct, storeFilter]);

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(result.analysedRows.map((r) => r.category))).sort()],
    [result.analysedRows]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return result.analysedRows.filter((r) => {
      if (eventFilter === 'SHRINKFLATION' && !r.isShrinkflation) return false;
      if (eventFilter === 'INFLATION' && !r.isInflation) return false;
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      if (q) {
        const hay = `${r.productName} ${r.brandName} ${r.storeName} ${r.category} ${r.detectionNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result.analysedRows, eventFilter, categoryFilter, searchQuery]);

  if (productNames.length === 0) {
    return (
      <EmptyNotice
        title="No product observations available"
        message="Adjust your date range or upload a dataset with product pricing records."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Shrinkflation & Product Intelligence
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Inspect unit-price spikes, package-size reductions, and verified transition evidence per SKU.
        </p>
      </div>

      {/* Product Selector & Dual Charts */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <label
                htmlFor="product-select"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Inspect Product
              </label>
              <select
                id="product-select"
                value={activeProduct}
                onChange={(e) => {
                  onSelectProduct(e.target.value);
                  setStoreFilter('ALL');
                }}
                className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {productNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="store-filter"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Store Scope
              </label>
              <select
                id="store-filter"
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
                className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {productStores.map((st) => (
                  <option key={st} value={st}>
                    {st === 'ALL' ? 'All Stores (Mean)' : st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeSummary && (
            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Pack Size Change</div>
                <div
                  className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                    (activeSummary.qtyChangeOverallPct ?? 0) < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {activeSummary.earliestQty} → {activeSummary.latestQty} {activeSummary.quantityUnit} (
                  {(activeSummary.qtyChangeOverallPct ?? 0) >= 0 ? '+' : ''}
                  {activeSummary.qtyChangeOverallPct ?? 0}%)
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  Unit Price ({activeSummary.unitPriceBasis})
                </div>
                <div
                  className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                    (activeSummary.unitPriceChangeOverallPct ?? 0) > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  ₹{activeSummary.earliestUnitPrice.toFixed(2)} → ₹
                  {activeSummary.latestUnitPrice.toFixed(2)} (
                  {(activeSummary.unitPriceChangeOverallPct ?? 0) >= 0 ? '+' : ''}
                  {activeSummary.unitPriceChangeOverallPct ?? 0}%)
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Shrinkflation Triggers</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {activeSummary.shrinkflationEvents} / {activeSummary.observations} obs
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Unit Price ({activeSummary?.unitPriceBasis ?? 'per 100g'})
            </h3>
            <SimpleLineChart
              points={productSeries.map((pt) => ({
                label: pt.date,
                value: pt.avgUnitPrice,
                highlight: pt.highlight,
              }))}
              unitPrefix="₹"
              strokeClass="stroke-rose-600 dark:stroke-rose-400"
            />
          </div>

          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Net Package Quantity ({activeSummary?.quantityUnit ?? 'g'})
            </h3>
            <SimpleLineChart
              points={productSeries.map((pt) => ({
                label: pt.date,
                value: pt.avgQty,
                highlight: pt.highlight,
              }))}
              unitPrefix=""
              unitSuffix={` ${activeSummary?.quantityUnit ?? 'g'}`}
              strokeClass="stroke-slate-700 dark:stroke-slate-300"
            />
          </div>

          <div>
            <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Shelf Selling Price (₹)
            </h3>
            <SimpleLineChart
              points={productSeries.map((pt) => ({
                label: pt.date,
                value: pt.avgPrice,
                highlight: pt.highlight,
              }))}
              unitPrefix="₹"
              strokeClass="stroke-blue-600 dark:stroke-blue-400"
            />
          </div>
        </div>
      </section>

      {/* Evidence Explorer */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Transition Evidence Explorer
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {filteredEvents.length.toLocaleString()} matching observation rows
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ['ALL', 'All Events'],
                  ['SHRINKFLATION', 'Shrinkflation Only'],
                  ['INFLATION', 'All Inflationary'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEventFilter(key)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    eventFilter === key
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  filteredEvents.map((r) => ({
                    Date: r.observationDate,
                    Product: r.productName,
                    Brand: r.brandName,
                    Category: r.category,
                    Store: r.storeName,
                    Previous_Qty: r.prevNetQuantity ?? '',
                    Current_Qty: r.netQuantity,
                    Unit: r.quantityUnit,
                    Qty_Change_Pct: r.quantityChangePct ?? '',
                    Previous_Unit_Price: r.prevUnitPriceInr ?? '',
                    Current_Unit_Price: r.unitPriceInr,
                    Unit_Price_Change_Pct: r.unitPriceChangePct ?? '',
                    Classification: r.eventCategory,
                    Explanation: r.detectionNote,
                  })),
                  'today_insights_evidence.csv'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>

        {/* Search & Category filters */}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by product, brand, store, or note..."
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by product category"
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Date</th>
                <th className="py-2.5 pr-3 font-medium">Product · Brand</th>
                <th className="py-2.5 pr-3 font-medium">Store</th>
                <th className="py-2.5 pr-3 text-right font-medium">Pack Qty</th>
                <th className="py-2.5 pr-3 text-right font-medium">Price</th>
                <th className="py-2.5 pr-3 text-right font-medium">Unit Price Δ</th>
                <th className="py-2.5 pr-3 font-medium">Classification</th>
                <th className="py-2.5 font-medium">Evidence Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredEvents.slice(0, 120).map((r) => {
                const badge = formatEventLabel(r.eventCategory);
                return (
                  <tr
                    key={r.rowId}
                    onClick={() => onSelectProduct(r.productName)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {r.observationDate}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {r.productName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.brandName} · {r.category}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {r.storeName}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {r.prevNetQuantity ? (
                        <span>
                          <span className="text-slate-400">{r.prevNetQuantity}→</span>
                          <span className="font-medium text-slate-800 dark:text-slate-100">
                            {r.netQuantity}
                            {r.quantityUnit}
                          </span>
                        </span>
                      ) : (
                        <span>
                          {r.netQuantity}
                          {r.quantityUnit}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                      ₹{r.sellingPriceInr.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 pr-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        (r.unitPriceChangePct ?? 0) > 2
                          ? 'text-rose-600 dark:text-rose-400'
                          : (r.unitPriceChangePct ?? 0) < -2
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {r.unitPriceChangePct !== null
                        ? `${r.unitPriceChangePct >= 0 ? '+' : ''}${r.unitPriceChangePct.toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className={`py-2.5 pr-3 font-medium whitespace-nowrap ${badge.toneClass}`}>
                      {badge.text}
                    </td>
                    <td className="max-w-xs py-2.5 text-slate-600 dark:text-slate-400">
                      {r.detectionNote}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredEvents.length > 120 && (
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Showing first 120 of {filteredEvents.length.toLocaleString()} matching records. Export CSV to view all rows.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
