import React from 'react';
import { Download, Info } from 'lucide-react';
import { PipelineResult } from '../../types/analytics';
import { DonutBreakdownChart, HorizontalBarList } from '../charts/Charts';
import { EmptyNotice, KpiMetric } from '../ui/SharedPrimitives';
import { exportRowsToCsv } from '../../engine/reports';

export function ConsumerImpactView({ result }: { result: PipelineResult }) {
  const impacts = result.consumerImpacts;

  if (impacts.length === 0) {
    return (
      <EmptyNotice
        title="No adverse consumer cost impacts detected"
        message="No shrinkflation or price-increase transitions exceeded the configured threshold in the active slice."
      />
    );
  }

  const avgCostLift = impacts.reduce((s, x) => s + x.additionalCostPct, 0) / impacts.length;
  const maxImpact = impacts[0];
  const totalTheoreticalDelta = impacts.reduce((s, x) => s + x.additionalCostPerPurchase, 0);

  const sfOnlyCount = impacts.filter((i) => i.impactType === 'SHRINKFLATION').length;
  const combinedCount = impacts.filter((i) => i.impactType === 'COMBINED').length;
  const priceOnlyCount = impacts.filter((i) => i.impactType === 'PRICE_INCREASE').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Consumer Financial Impact
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Equivalent-quantity cost analysis quantifying hidden household expenditure increases.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            exportRowsToCsv(
              impacts.map((c) => ({
                Date: c.observationDate,
                Product: c.productName,
                Brand: c.brandName,
                Category: c.category,
                Store: c.storeName,
                Old_Qty: c.oldQty,
                New_Qty: c.newQty,
                Unit: c.quantityUnit,
                Old_Price_INR: c.oldPrice,
                New_Price_INR: c.newPrice,
                Equivalent_Qty_Cost_INR: c.equivalentQtyCost,
                Additional_Cost_INR: c.additionalCostPerPurchase,
                Effective_Cost_Increase_Pct: c.additionalCostPct,
                Impact_Type: c.impactType,
              })),
              'today_insights_consumer_impact.csv'
            )
          }
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Download className="h-3.5 w-3.5" />
          Export Impact CSV
        </button>
      </div>

      {/* Methodology note (hairline border, no thick left bar) */}
      <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-100/70 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <p className="leading-relaxed">
          <strong className="font-semibold text-slate-900 dark:text-slate-100">
            Methodology Note:
          </strong>{' '}
          Equivalent-quantity cost measures the theoretical price a consumer pays to obtain the
          original package weight/volume at the new unit price. It reflects unit-value erosion rather
          than realized retail sales volume.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Impacted Transitions"
          value={impacts.length.toLocaleString()}
          subtext={`${new Set(impacts.map((i) => i.productName)).size} unique products affected`}
        />
        <KpiMetric
          label="Avg Effective Cost Lift"
          value={`+${avgCostLift.toFixed(1)}%`}
          subtext="Per equivalent original package"
          tone="danger"
        />
        <KpiMetric
          label="Highest Single-SKU Cost Lift"
          value={`+${maxImpact.additionalCostPct.toFixed(1)}%`}
          subtext={maxImpact.productName}
          tone="danger"
        />
        <KpiMetric
          label="Cumulative Basket Delta"
          value={`+₹${totalTheoreticalDelta.toFixed(2)}`}
          subtext="Sum of per-purchase equivalent uplifts"
          tone="warning"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Highest Effective Cost Increase by Product (%)
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Extra percentage paid to maintain original pack quantity
          </p>
          <HorizontalBarList
            items={impacts.slice(0, 10).map((imp) => ({
              label: imp.productName,
              sublabel: `${imp.storeName} · ${imp.oldQty}${imp.quantityUnit} → ${imp.newQty}${imp.quantityUnit}`,
              value: imp.additionalCostPct,
              displayValue: `+${imp.additionalCostPct.toFixed(1)}% (+₹${imp.additionalCostPerPurchase.toFixed(2)})`,
              tone:
                imp.impactType === 'COMBINED' || imp.impactType === 'SHRINKFLATION'
                  ? 'danger'
                  : 'warning',
            }))}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Impact Attribution Breakdown
          </h2>
          <p className="mb-5 text-xs text-slate-500 dark:text-slate-400">
            Source of consumer purchasing-power loss
          </p>
          <DonutBreakdownChart
            slices={[
              {
                label: 'Pure Shrinkflation',
                value: sfOnlyCount,
                colorClass: 'bg-rose-600',
                strokeHex: '#e11d48',
              },
              {
                label: 'Combined (Shrink + Hike)',
                value: combinedCount,
                colorClass: 'bg-rose-800',
                strokeHex: '#9f1239',
              },
              {
                label: 'Overt Price Increase',
                value: priceOnlyCount,
                colorClass: 'bg-amber-500',
                strokeHex: '#f59e0b',
              },
            ].filter((s) => s.value > 0)}
          />
        </section>
      </div>

      {/* Detailed Ledger Table */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
          Equivalent-Quantity Cost Ledger
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Date</th>
                <th className="py-2.5 pr-3 font-medium">Product · Store</th>
                <th className="py-2.5 pr-3 text-right font-medium">Pack Change</th>
                <th className="py-2.5 pr-3 text-right font-medium">Old Price</th>
                <th className="py-2.5 pr-3 text-right font-medium">Equiv. Qty Cost</th>
                <th className="py-2.5 pr-3 text-right font-medium">Extra Cost</th>
                <th className="py-2.5 text-right font-medium">Attribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {impacts.slice(0, 80).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                    {c.observationDate}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {c.productName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {c.brandName} · {c.storeName}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                    {c.oldQty}→{c.newQty} {c.quantityUnit}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                    ₹{c.oldPrice.toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                    ₹{c.equivalentQtyCost.toFixed(2)}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                    +₹{c.additionalCostPerPurchase.toFixed(2)} (+{c.additionalCostPct.toFixed(1)}%)
                  </td>
                  <td className="py-2.5 text-right text-slate-600 dark:text-slate-300">
                    {c.impactType.replace('_', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
