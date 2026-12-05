import React, { useState } from 'react';
import { ArrowRight, Download } from 'lucide-react';
import { EventCategory, PipelineResult } from '../../types/analytics';
import {
  DonutBreakdownChart,
  HorizontalBarList,
  TrendComboChart,
} from '../charts/Charts';
import { KpiMetric, SeverityLabel } from '../ui/SharedPrimitives';
import { downloadTextFile, generateMarkdownReport } from '../../engine/reports';

export function OverviewView({
  result,
  onSelectProduct,
  onNavigate,
}: {
  result: PipelineResult;
  onSelectProduct: (productName: string) => void;
  onNavigate: (tab: 'products' | 'brands' | 'impact' | 'forecasts' | 'pipeline') => void;
}) {
  const [trendGranularity, setTrendGranularity] = useState<'monthly' | 'quarterly'>('monthly');

  const { analysedRows, productSummaries, monthlyTrends, quarterlyTrends, insights, consumerImpacts, alerts } =
    result;

  const sfEvents = analysedRows.filter((r) => r.isShrinkflation);
  const priceHikes = analysedRows.filter((r) => r.eventCategory === EventCategory.PRICE_INCREASE_ONLY);
  const sfOnly = analysedRows.filter(
    (r) => r.eventCategory === EventCategory.SHRINKFLATION_PRICE_UNCHANGED
  ).length;
  const sfPlusHike = analysedRows.filter(
    (r) => r.eventCategory === EventCategory.SHRINKFLATION_AND_PRICE_INCREASE
  ).length;
  const stableCount = analysedRows.filter(
    (r) =>
      r.eventCategory === EventCategory.NO_MATERIAL_CHANGE ||
      r.eventCategory === EventCategory.PRICE_DECREASE ||
      r.eventCategory === EventCategory.QUANTITY_INCREASE
  ).length;

  const affectedProducts = productSummaries.filter((p) => p.hasShrinkflation);
  const avgUpChange = (() => {
    const vals = analysedRows
      .map((r) => r.unitPriceChangePct)
      .filter((v): v is number => v !== null && v > 0);
    if (!vals.length) return 0;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  })();

  const topOffenders = affectedProducts.slice(0, 6).map((p) => ({
    label: p.productName,
    sublabel: `${p.brandName} · ${p.shrinkflationEvents} event${p.shrinkflationEvents > 1 ? 's' : ''}`,
    value: p.unitPriceChangeOverallPct ?? 0,
    displayValue: `${(p.unitPriceChangeOverallPct ?? 0) >= 0 ? '+' : ''}${(p.unitPriceChangeOverallPct ?? 0).toFixed(1)}%`,
    tone: 'danger' as const,
  }));

  const highRiskAlerts = alerts.filter((a) => a.severity === 'HIGH_RISK').length;
  const avgConsumerBurden = consumerImpacts.length
    ? consumerImpacts.reduce((acc, c) => acc + c.additionalCostPct, 0) / consumerImpacts.length
    : 0;

  return (
    <div className="space-y-6">
      {/* Header summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Executive Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Hidden inflation, shrinkflation triggers, and unit-price trajectory for{' '}
            <span className="font-medium text-slate-700 dark:text-slate-200">{result.datasetName}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadTextFile(
              generateMarkdownReport(result),
              'today_insights_executive_report.md',
              'text/markdown;charset=utf-8;'
            )
          }
          className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Export Report
        </button>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiMetric
          label="Shrinkflation Events"
          value={sfEvents.length.toLocaleString()}
          subtext={`${affectedProducts.length} of ${productSummaries.length} SKUs affected`}
          tone={sfEvents.length > 0 ? 'danger' : 'positive'}
        />
        <KpiMetric
          label="Avg Unit-Price Rise (Inflationary)"
          value={avgUpChange > 0 ? `+${avgUpChange.toFixed(1)}%` : '0.0%'}
          subtext={`${priceHikes.length} overt price hikes logged`}
          tone={avgUpChange >= 10 ? 'warning' : 'neutral'}
        />
        <KpiMetric
          label="Effective Consumer Cost Lift"
          value={consumerImpacts.length > 0 ? `+${avgConsumerBurden.toFixed(1)}%` : '0.0%'}
          subtext={`${consumerImpacts.length} cost-impact transitions`}
          tone={avgConsumerBurden >= 12 ? 'danger' : 'neutral'}
        />
        <KpiMetric
          label="Active Risk Alerts"
          value={alerts.length.toLocaleString()}
          subtext={`${highRiskAlerts} high-risk · ${result.anomalies.length} statistical anomalies`}
          tone={highRiskAlerts > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Unit-Price Inflation & Shrinkflation Timeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chronological transitions across all tracked stores
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setTrendGranularity('monthly')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  trendGranularity === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setTrendGranularity('quarterly')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  trendGranularity === 'quarterly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Quarterly
              </button>
            </div>
          </div>

          <TrendComboChart
            data={trendGranularity === 'monthly' ? monthlyTrends : quarterlyTrends}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Transition Classification
          </h2>
          <p className="mb-5 text-xs text-slate-500 dark:text-slate-400">
            Distribution of detected pricing & pack events
          </p>
          <DonutBreakdownChart
            slices={[
              {
                label: 'Shrinkflation (Price Flat)',
                value: sfOnly,
                colorClass: 'bg-rose-600',
                strokeHex: '#e11d48',
              },
              {
                label: 'Shrinkflation + Hike',
                value: sfPlusHike,
                colorClass: 'bg-rose-800',
                strokeHex: '#9f1239',
              },
              {
                label: 'Overt Price Hike',
                value: priceHikes.length,
                colorClass: 'bg-amber-500',
                strokeHex: '#f59e0b',
              },
              {
                label: 'Stable / Favorable',
                value: stableCount,
                colorClass: 'bg-emerald-600',
                strokeHex: '#059669',
              },
            ].filter((s) => s.value > 0)}
          />
        </section>
      </div>

      {/* Bottom 2-column split: Top Offenders + Explainable Insights */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Highest Unit-Price Surges (Shrinkflated SKUs)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any product to open its price & pack-size timeline
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
            >
              Inspect all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <HorizontalBarList
            items={topOffenders}
            onSelect={(label) => {
              onSelectProduct(label);
              onNavigate('products');
            }}
          />
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Key Explainable Findings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Deterministic evidence computed from observed transitions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('forecasts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap"
            >
              Forecasts & Alerts <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {insights.length === 0 ? (
              <p className="py-6 text-sm text-slate-500 dark:text-slate-400">
                No notable shrinkflation or anomaly findings under current thresholds.
              </p>
            ) : (
              insights.map((ins) => (
                <div key={ins.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <SeverityLabel severity={ins.severity} />
                    <span className="text-slate-400 dark:text-slate-500">
                      {ins.category.replace('_', ' ')}
                      {ins.isPrediction ? ' · [PREDICTION]' : ''}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {ins.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {ins.summary}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
