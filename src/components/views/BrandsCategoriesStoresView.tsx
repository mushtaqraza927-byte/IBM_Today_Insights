import React, { useMemo, useState } from 'react';
import { PipelineResult } from '../../types/analytics';
import { HorizontalBarList } from '../charts/Charts';
import { EmptyNotice } from '../ui/SharedPrimitives';

export function BrandsCategoriesStoresView({ result }: { result: PipelineResult }) {
  const [subTab, setSubTab] = useState<'brands' | 'categories' | 'stores'>('brands');
  const [compareProduct, setCompareProduct] = useState<string>(
    result.productSummaries[0]?.productName ?? ''
  );

  const products = useMemo(
    () => Array.from(new Set(result.analysedRows.map((r) => r.productName))).sort(),
    [result.analysedRows]
  );

  const activeCompareProduct = products.includes(compareProduct)
    ? compareProduct
    : (products[0] ?? '');

  const storeRankForProduct = useMemo(() => {
    const rows = result.analysedRows.filter((r) => r.productName === activeCompareProduct);
    if (!rows.length) return [];

    const byStore = new Map<
      string,
      { prices: number[]; unitPrices: number[]; city: string; storeType: string; sf: number }
    >();
    for (const r of rows) {
      const entry = byStore.get(r.storeName) ?? {
        prices: [],
        unitPrices: [],
        city: r.city,
        storeType: r.storeType,
        sf: 0,
      };
      entry.prices.push(r.sellingPriceInr);
      entry.unitPrices.push(r.unitPriceInr);
      if (r.isShrinkflation) entry.sf++;
      byStore.set(r.storeName, entry);
    }

    return Array.from(byStore.entries())
      .map(([storeName, data]) => ({
        storeName,
        city: data.city,
        storeType: data.storeType,
        avgPrice: data.prices.reduce((a, b) => a + b, 0) / data.prices.length,
        avgUnitPrice: data.unitPrices.reduce((a, b) => a + b, 0) / data.unitPrices.length,
        observations: data.prices.length,
        shrinkflationEvents: data.sf,
      }))
      .sort((a, b) => a.avgUnitPrice - b.avgUnitPrice);
  }, [result.analysedRows, activeCompareProduct]);

  if (result.brandMetrics.length === 0 && result.categoryMetrics.length === 0) {
    return (
      <EmptyNotice
        title="No brand or store metadata available"
        message="Ensure your dataset includes brand, category, or store columns."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Brands, Categories & Store Benchmarking
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Compare shrinkflation exposure across manufacturers, product categories, and retail outlets.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ['brands', 'Brands'],
              ['categories', 'Categories'],
              ['stores', 'Store Benchmarking'],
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

      {subTab === 'brands' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Avg Unit-Price Change by Brand
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Top brands ranked by average transition inflation
            </p>
            <HorizontalBarList
              items={result.brandMetrics.slice(0, 12).map((b) => ({
                label: b.brandName,
                sublabel: `${b.productsCount} SKU${b.productsCount > 1 ? 's' : ''} · ${b.shrinkflationEvents} SF`,
                value: b.avgUnitPriceChangePct,
                displayValue: `${b.avgUnitPriceChangePct >= 0 ? '+' : ''}${b.avgUnitPriceChangePct.toFixed(2)}%`,
                tone:
                  b.avgUnitPriceChangePct > 5
                    ? 'danger'
                    : b.avgUnitPriceChangePct > 0
                      ? 'warning'
                      : 'positive',
              }))}
            />
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
              Brand Shrinkflation Matrix
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Brand</th>
                    <th className="py-2.5 pr-3 text-right font-medium">SKUs</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Obs</th>
                    <th className="py-2.5 pr-3 text-right font-medium">SF Events</th>
                    <th className="py-2.5 pr-3 text-right font-medium">SF Rate</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Avg UP Δ</th>
                    <th className="py-2.5 text-right font-medium">Peak UP Δ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.brandMetrics.map((b) => (
                    <tr key={b.brandName} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {b.brandName}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {b.productsCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {b.observations}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                        {b.shrinkflationEvents}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {b.shrinkflationRatePct}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {b.avgUnitPriceChangePct >= 0 ? '+' : ''}
                        {b.avgUnitPriceChangePct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-right font-mono font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                        +{b.maxUnitPriceChangePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Category Unit-Price Inflation
            </h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Average transition unit-price increase per retail category
            </p>
            <HorizontalBarList
              items={result.categoryMetrics.map((c) => ({
                label: c.category,
                sublabel: `${c.productsCount} SKUs · ${c.shrinkflationEvents} SF events`,
                value: c.avgUnitPriceChangePct,
                displayValue: `${c.avgUnitPriceChangePct >= 0 ? '+' : ''}${c.avgUnitPriceChangePct.toFixed(2)}%`,
                tone:
                  c.avgUnitPriceChangePct > 4
                    ? 'danger'
                    : c.avgUnitPriceChangePct > 0
                      ? 'warning'
                      : 'positive',
              }))}
            />
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
              Category Distribution & Quantile Spread (%)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Category</th>
                    <th className="py-2.5 pr-3 text-right font-medium">SF Events</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Avg UP Δ</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Q25</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Median</th>
                    <th className="py-2.5 pr-3 text-right font-medium">Q75</th>
                    <th className="py-2.5 text-right font-medium">Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.categoryMetrics.map((c) => (
                    <tr key={c.category} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        {c.category}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                        {c.shrinkflationEvents}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {c.avgUnitPriceChangePct >= 0 ? '+' : ''}
                        {c.avgUnitPriceChangePct.toFixed(2)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-500 tabular-nums">
                        {c.q25UpChangePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-medium tabular-nums">
                        {c.medianUpChangePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-500 tabular-nums">
                        {c.q75UpChangePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 text-right font-mono font-medium text-rose-600 dark:text-rose-400 tabular-nums">
                        +{c.maxUpChangePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {subTab === 'stores' && (
        <div className="space-y-6">
          {/* Cross-store Cheapest Finder */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Product Store Price Benchmarking
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Rank retailers by average unit price for a selected product
                </p>
              </div>
              <div>
                <label
                  htmlFor="bench-prod"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Select Product
                </label>
                <select
                  id="bench-prod"
                  value={activeCompareProduct}
                  onChange={(e) => setCompareProduct(e.target.value)}
                  className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {products.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {storeRankForProduct.length === 0 ? (
              <p className="text-sm text-slate-500">No store records for this product.</p>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <HorizontalBarList
                    items={storeRankForProduct.map((st, idx) => ({
                      label: st.storeName,
                      sublabel: `${st.city} · ${st.observations} obs${idx === 0 ? ' · Cheapest' : ''}`,
                      value: st.avgUnitPrice,
                      displayValue: `₹${st.avgUnitPrice.toFixed(2)}`,
                      tone: idx === 0 ? 'positive' : 'neutral',
                    }))}
                  />
                </div>
                <div className="overflow-x-auto lg:col-span-7">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2 pr-3 font-medium">Store</th>
                        <th className="py-2 pr-3 font-medium">City · Format</th>
                        <th className="py-2 pr-3 text-right font-medium">Avg Shelf Price</th>
                        <th className="py-2 pr-3 text-right font-medium">Avg Unit Price</th>
                        <th className="py-2 text-right font-medium">SF Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {storeRankForProduct.map((st) => (
                        <tr key={st.storeName}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            {st.storeName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500 dark:text-slate-400">
                            {st.city} · {st.storeType}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            ₹{st.avgPrice.toFixed(2)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-medium tabular-nums">
                            ₹{st.avgUnitPrice.toFixed(2)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                            {st.shrinkflationEvents}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Highest Cross-Store Spreads */}
          {result.storeSpreads.length > 0 && (
            <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                Highest Same-Month Price Spread Across Stores
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Unit-price variance between the cheapest and most expensive retailer for identical SKUs
              </p>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Month</th>
                      <th className="py-2.5 pr-3 font-medium">Product</th>
                      <th className="py-2.5 pr-3 font-medium">Cheapest Store</th>
                      <th className="py-2.5 pr-3 font-medium">Most Expensive Store</th>
                      <th className="py-2.5 text-right font-medium">Price Spread</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.storeSpreads.slice(0, 15).map((sp, i) => (
                      <tr key={`${sp.productName}-${sp.observationMonth}-${i}`}>
                        <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                          {sp.observationMonth}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                          {sp.productName}
                        </td>
                        <td className="py-2.5 pr-3 text-emerald-700 dark:text-emerald-400">
                          {sp.cheapestStore} (₹{sp.cheapestPrice.toFixed(2)})
                        </td>
                        <td className="py-2.5 pr-3 text-rose-700 dark:text-rose-400">
                          {sp.mostExpensiveStore} (₹{sp.mostExpensivePrice.toFixed(2)})
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          +{sp.priceSpreadPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
