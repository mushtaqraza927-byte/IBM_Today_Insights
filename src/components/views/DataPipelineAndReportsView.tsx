import React, { useRef, useState } from 'react';
import { Check, Database, Download, FileSpreadsheet, RefreshCw, Upload } from 'lucide-react';
import { PipelineResult } from '../../types/analytics';
import { KpiMetric } from '../ui/SharedPrimitives';
import { downloadTextFile, exportRowsToCsv, generateMarkdownReport } from '../../engine/reports';

export interface SampleDatasetOption {
  id: string;
  label: string;
  description: string;
  url: string;
}

export const SAMPLE_DATASETS: SampleDatasetOption[] = [
  {
    id: 'retail',
    label: 'Retail Master Sample (720 rows)',
    description: 'Clean multi-store grocery panel across 12 products and 5 cities',
    url: '/data/today_insights_retail_sample.csv',
  },
  {
    id: 'fmcg',
    label: 'FMCG Pack Sample (240 rows)',
    description: 'Baseline vs. current pack size & MRP transitions (DD-MM-YYYY)',
    url: '/data/today_insights_fmcg_sample.csv',
  },
  {
    id: 'messy',
    label: 'Messy Data Stress Test (293 rows)',
    description: 'Mixed casing, currency symbols (₹), unit aliases, and missing cells',
    url: '/data/today_insights_messy_sample.csv',
  },
];

export function DataPipelineAndReportsView({
  result,
  activeSampleId,
  onSelectSample,
  onUploadFile,
  columnOverrides,
  onUpdateColumnMapping,
}: {
  result: PipelineResult;
  activeSampleId: string | null;
  onSelectSample: (sample: SampleDatasetOption) => void;
  onUploadFile: (file: File) => void;
  columnOverrides: Record<string, string>;
  onUpdateColumnMapping: (schemaField: string, mappedCol: string) => void;
}) {
  const [subTab, setSubTab] = useState<'sources' | 'quality' | 'mapping' | 'explorer'>('sources');
  const [explorerMode, setExplorerMode] = useState<'analysed' | 'raw'>('analysed');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Data Pipeline & Reports
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload retail datasets, inspect automatic column mapping, audit data cleaning, and export reports.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ['sources', 'Datasets & Reports'],
              ['quality', `Quality & Audit (${result.auditLog.length})`],
              ['mapping', 'Column Mapping'],
              ['explorer', 'Data Explorer'],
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

      {subTab === 'sources' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Upload Dropzone */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Upload Custom Retail Dataset
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supports CSV, TSV, JSON arrays, and Excel (.xlsx / .xls). Columns are auto-mapped.
            </p>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-4 flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/20'
                  : 'border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/40'
              }`}
            >
              <Upload className="h-7 w-7 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                Drop your dataset file here, or browse from disk
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Required concepts: Product Name · Observation Date · Net Quantity · Price
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.json,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFile(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Choose File
              </button>
            </div>

            {/* Built-in Sample Datasets */}
            <h3 className="mt-6 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Built-in Benchmark Datasets
            </h3>
            <div className="mt-3 space-y-2.5">
              {SAMPLE_DATASETS.map((sample) => {
                const isActive = activeSampleId === sample.id;
                return (
                  <div
                    key={sample.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 ${
                      isActive
                        ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/20'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                        <Database className="h-3.5 w-3.5 text-slate-400" />
                        {sample.label}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {sample.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSample(sample)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Active
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          Load Dataset
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Report Downloads */}
          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Downloadable Intelligence Exports
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Export verified tables and executive summaries from Today_Insights
            </p>

            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    generateMarkdownReport(result),
                    'today_insights_executive_report.md',
                    'text/markdown;charset=utf-8;'
                  )
                }
                className="flex w-full items-center justify-between rounded-md border border-slate-200 p-3.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Executive Summary Report (.md)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Shrinkflation, brands, consumer impact, and forecast overview
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    result.analysedRows.map((r) => ({ ...r })),
                    'today_insights_analysed_dataset.csv'
                  )
                }
                className="flex w-full items-center justify-between rounded-md border border-slate-200 p-3.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Full Analysed Dataset (.csv)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {result.analysedRows.length.toLocaleString()} normalized observations with unit prices & deltas
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    result.productSummaries.map((p) => ({ ...p })),
                    'today_insights_product_summary.csv'
                  )
                }
                className="flex w-full items-center justify-between rounded-md border border-slate-200 p-3.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Product Shrinkflation Summary (.csv)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {result.productSummaries.length} SKU rollups with overall pack & price deltas
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    result.auditLog.map((a) => ({ ...a })),
                    'today_insights_audit_log.csv'
                  )
                }
                className="flex w-full items-center justify-between rounded-md border border-slate-200 p-3.5 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Transformation Audit Log (.csv)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {result.auditLog.length} documented cleaning & normalization operations
                  </div>
                </div>
                <Download className="h-4 w-4 text-slate-500" />
              </button>
            </div>
          </section>
        </div>
      )}

      {subTab === 'quality' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiMetric
              label="Dataset Completeness"
              value={`${result.quality.completenessPct}%`}
              subtext={`${result.quality.validAnalysedRows.toLocaleString()} of ${result.quality.totalRawRows.toLocaleString()} raw rows valid`}
              tone={result.quality.completenessPct >= 90 ? 'positive' : 'warning'}
            />
            <KpiMetric
              label="Units Normalized"
              value={result.quality.unitsNormalized.toLocaleString()}
              subtext="Aliases & kg/L scaled cleanly"
            />
            <KpiMetric
              label="Duplicates Removed"
              value={result.quality.duplicatesRemoved.toLocaleString()}
              subtext="Exact product-store-date dedup"
            />
            <KpiMetric
              label="Coverage Span"
              value={`${result.quality.uniqueProducts} SKUs`}
              subtext={`${result.quality.dateRangeStart ?? '—'} to ${result.quality.dateRangeEnd ?? '—'}`}
            />
          </div>

          <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-base font-semibold text-slate-900 dark:text-slate-100">
              Data Cleaning & Transformation Audit Log
            </h2>
            {result.auditLog.length === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                Dataset required zero corrective cleaning transformations.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Stage</th>
                      <th className="py-2.5 pr-3 font-medium">Target Field</th>
                      <th className="py-2.5 pr-3 font-medium">Action</th>
                      <th className="py-2.5 pr-3 text-right font-medium">Rows Affected</th>
                      <th className="py-2.5 font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.auditLog.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                          {entry.stage}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                          {entry.field}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                          {entry.action}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                          {entry.affectedRows.toLocaleString()}
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-400">{entry.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'mapping' && (
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Schema Column Mapping
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-detected header alignment. Override any field below to remap columns instantly.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3 font-medium">Today_Insights Field</th>
                  <th className="py-2.5 pr-3 font-medium">Requirement</th>
                  <th className="py-2.5 pr-3 font-medium">Mapped Dataset Column</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Confidence</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.mappingResult.entries.map((entry) => {
                  const currentVal = columnOverrides[entry.schemaField] ?? entry.mappedColumn ?? '';
                  return (
                    <tr key={entry.schemaField}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {entry.label}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {entry.schemaField}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                        {entry.required ? 'Required' : 'Optional'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <select
                          value={currentVal}
                          onChange={(e) => onUpdateColumnMapping(entry.schemaField, e.target.value)}
                          aria-label={`Map ${entry.label}`}
                          className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="">— Unmapped —</option>
                          {result.rawHeaders.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {entry.mappedColumn ? `${Math.round(entry.confidence * 100)}%` : '—'}
                      </td>
                      <td className="py-2.5">
                        {entry.status === 'mapped' ? (
                          <span className="font-medium text-emerald-600 dark:text-emerald-400">
                            Mapped
                          </span>
                        ) : entry.status === 'low_confidence' ? (
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            Low Confidence
                          </span>
                        ) : (
                          <span className="text-slate-400">Not Present</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === 'explorer' && (
        <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setExplorerMode('analysed')}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  explorerMode === 'analysed'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Analysed Rows ({result.analysedRows.length.toLocaleString()})
              </button>
              <button
                type="button"
                onClick={() => setExplorerMode('raw')}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  explorerMode === 'raw'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-slate-100'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Original Upload ({result.rawRows.length.toLocaleString()})
              </button>
            </div>
          </div>

          <div className="max-h-[480px] overflow-auto">
            {explorerMode === 'analysed' ? (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-white dark:bg-slate-900">
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Product</th>
                    <th className="py-2 pr-3 font-medium">Brand</th>
                    <th className="py-2 pr-3 font-medium">Store</th>
                    <th className="py-2 pr-3 text-right font-medium">Qty</th>
                    <th className="py-2 pr-3 text-right font-medium">Price</th>
                    <th className="py-2 pr-3 text-right font-medium">Unit Price</th>
                    <th className="py-2 font-medium">Event</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.analysedRows.slice(0, 150).map((r) => (
                    <tr key={r.rowId}>
                      <td className="py-2 pr-3 font-mono">{r.observationDate}</td>
                      <td className="py-2 pr-3 font-medium">{r.productName}</td>
                      <td className="py-2 pr-3">{r.brandName}</td>
                      <td className="py-2 pr-3">{r.storeName}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {r.netQuantity} {r.quantityUnit}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        ₹{r.sellingPriceInr.toFixed(2)}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        ₹{r.unitPriceInr.toFixed(2)}
                      </td>
                      <td className="py-2 font-mono text-[11px]">{r.eventCategory}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-white dark:bg-slate-900">
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {result.rawHeaders.map((h) => (
                      <th key={h} className="py-2 pr-3 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.rawRows.slice(0, 100).map((row, idx) => (
                    <tr key={idx}>
                      {result.rawHeaders.map((h) => (
                        <td key={h} className="py-2 pr-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {String(row[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
