import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Database,
  LayoutDashboard,
  Menu,
  Moon,
  PackageMinus,
  RotateCcw,
  Sun,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_DETECTION_CONFIG,
  DetectionConfig,
  PipelineResult,
} from './types/analytics';
import { parseCsvString, parseUploadedFile } from './engine/parser';
import {
  buildBrandMetrics,
  buildCategoryMetrics,
  buildProductSummaries,
  buildStoreMetrics,
  buildTrendSeries,
} from './engine/intelligence';
import { generateExplainableInsights } from './engine/forecastingAndAnomalies';
import { executeTodayInsightsPipeline } from './engine/runPipeline';
import { OverviewView } from './components/views/OverviewView';
import { ProductsAndShrinkflationView } from './components/views/ProductsAndShrinkflationView';
import { BrandsCategoriesStoresView } from './components/views/BrandsCategoriesStoresView';
import { ConsumerImpactView } from './components/views/ConsumerImpactView';
import { ForecastsAndAlertsView } from './components/views/ForecastsAndAlertsView';
import {
  DataPipelineAndReportsView,
  SAMPLE_DATASETS,
  SampleDatasetOption,
} from './components/views/DataPipelineAndReportsView';

type NavTab = 'overview' | 'products' | 'brands' | 'impact' | 'forecasts' | 'pipeline';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Shrinkflation & Products', icon: PackageMinus },
  { id: 'brands', label: 'Brands & Stores', icon: Building2 },
  { id: 'impact', label: 'Consumer Impact', icon: Wallet },
  { id: 'forecasts', label: 'Forecasts & Alerts', icon: Activity },
  { id: 'pipeline', label: 'Data & Reports', icon: Database },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);

  const [datasetName, setDatasetName] = useState<string>('Retail Master Sample');
  const [activeSampleId, setActiveSampleId] = useState<string | null>('retail');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [config, setConfig] = useState<DetectionConfig>(DEFAULT_DETECTION_CONFIG);
  const [columnOverrides, setColumnOverrides] = useState<Record<string, string>>({});
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<string>('');

  const quickUploadRef = useRef<HTMLInputElement | null>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const loadSampleDataset = useCallback(async (sample: SampleDatasetOption) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const resp = await fetch(sample.url);
      if (!resp.ok) throw new Error(`Failed to fetch dataset (${resp.status})`);
      const text = await resp.text();
      const parsed = parseCsvString(text);
      setRawRows(parsed.rows);
      setRawHeaders(parsed.headers);
      setParseWarnings(parsed.warnings);
      setDatasetName(sample.label);
      setActiveSampleId(sample.id);
      setColumnOverrides({});
      setDateFrom('');
      setDateTo('');
      setSelectedProduct('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load sample dataset.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSampleDataset(SAMPLE_DATASETS[0]);
  }, [loadSampleDataset]);

  const handleFileUpload = useCallback(async (file: File) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0) {
        setLoadError(parsed.warnings[0] ?? 'Uploaded file contains no readable rows.');
        setIsLoading(false);
        return;
      }
      setRawRows(parsed.rows);
      setRawHeaders(parsed.headers);
      setParseWarnings(parsed.warnings);
      setDatasetName(file.name);
      setActiveSampleId(null);
      setColumnOverrides({});
      setDateFrom('');
      setDateTo('');
      setSelectedProduct('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not parse uploaded file.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Run pipeline on full dataset first, then apply optional date window cleanly
  const baseResult: PipelineResult = useMemo(() => {
    return executeTodayInsightsPipeline({
      datasetName,
      rawRows,
      rawHeaders,
      parseWarnings,
      config,
      columnOverrides,
    });
  }, [datasetName, rawRows, rawHeaders, parseWarnings, config, columnOverrides]);

  const filteredResult: PipelineResult = useMemo(() => {
    if (!baseResult.success || (!dateFrom && !dateTo)) return baseResult;

    const matchingRows = baseResult.analysedRows.filter((r) => {
      if (dateFrom && r.observationDate < dateFrom) return false;
      if (dateTo && r.observationDate > dateTo) return false;
      return true;
    });

    if (matchingRows.length === baseResult.analysedRows.length) return baseResult;

    const matchingDates = new Set(matchingRows.map((r) => r.observationDate));
    const filteredAnomalies = baseResult.anomalies.filter((a) =>
      matchingDates.has(a.observationDate)
    );
    const filteredImpacts = baseResult.consumerImpacts.filter((c) =>
      matchingDates.has(c.observationDate)
    );
    const filteredAlerts = baseResult.alerts.filter(
      (al) => al.isPrediction || matchingDates.has(al.observationDate)
    );
    const { storeMetrics, storeSpreads } = buildStoreMetrics(matchingRows);
    const { monthlyTrends, quarterlyTrends } = buildTrendSeries(matchingRows);

    return {
      ...baseResult,
      analysedRows: matchingRows,
      productSummaries: buildProductSummaries(matchingRows),
      brandMetrics: buildBrandMetrics(matchingRows),
      categoryMetrics: buildCategoryMetrics(matchingRows),
      storeMetrics,
      storeSpreads,
      consumerImpacts: filteredImpacts,
      monthlyTrends,
      quarterlyTrends,
      anomalies: filteredAnomalies,
      alerts: filteredAlerts,
      insights: generateExplainableInsights(
        matchingRows,
        filteredImpacts,
        filteredAnomalies,
        baseResult.forecasts
      ),
    };
  }, [baseResult, dateFrom, dateTo]);

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const handleUpdateMapping = (schemaField: string, mappedCol: string) => {
    setColumnOverrides((prev) => {
      const next = { ...prev };
      if (!mappedCol) delete next[schemaField];
      else next[schemaField] = mappedCol;
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Hidden quick-upload input for Top Bar CTA */}
      <input
        ref={quickUploadRef}
        type="file"
        accept=".csv,.tsv,.txt,.json,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileUpload(f);
          e.target.value = '';
        }}
      />

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="flex min-h-screen">
        {/* Left Navigation Sidebar (256px) */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Brand Wordmark */}
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('overview');
              }}
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <BarChart3 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <span>Today_Insights</span>
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Primary Navigation */}
          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {/* Detection Sensitivity Controls */}
            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="flex items-center justify-between px-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Detection Thresholds
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfig(DEFAULT_DETECTION_CONFIG);
                    setDateFrom('');
                    setDateTo('');
                  }}
                  title="Reset thresholds and filters"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>

              <div className="mt-3 space-y-3 px-2 text-xs">
                <div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <label htmlFor="thresh-qty">Min Qty Drop</label>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                      {config.qtyDecreaseThresholdPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    id="thresh-qty"
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={config.qtyDecreaseThresholdPct}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, qtyDecreaseThresholdPct: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-blue-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <label htmlFor="thresh-price">Price Tolerance</label>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                      ±{config.priceChangeTolerancePct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    id="thresh-price"
                    type="range"
                    min={0.5}
                    max={10}
                    step={0.5}
                    value={config.priceChangeTolerancePct}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, priceChangeTolerancePct: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-blue-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <label htmlFor="thresh-up">Min Unit-Price Rise</label>
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                      {config.unitPriceIncreaseMinPct.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    id="thresh-up"
                    type="range"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={config.unitPriceIncreaseMinPct}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, unitPriceIncreaseMinPct: Number(e.target.value) }))
                    }
                    className="mt-1 w-full accent-blue-600"
                  />
                </div>
              </div>
            </div>

            {/* Date Filter */}
            <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="px-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Date Window
              </div>
              <div className="mt-2.5 space-y-2 px-2 text-xs">
                <div>
                  <label htmlFor="date-from" className="text-slate-500 dark:text-slate-400">
                    From
                  </label>
                  <input
                    id="date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="date-to" className="text-slate-500 dark:text-slate-400">
                    To
                  </label>
                  <input
                    id="date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          </nav>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header Bar */}
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-md p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium text-slate-500 dark:text-slate-400 hidden sm:inline">
                    Today_Insights
                  </span>
                  <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
                  <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {currentNavLabel}
                  </span>
                </div>
                {baseResult.success && (
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {filteredResult.analysedRows.length.toLocaleString()} rows ·{' '}
                    {baseResult.quality.uniqueProducts} SKUs · {baseResult.quality.uniqueStores}{' '}
                    stores
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsDark((d) => !d)}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => quickUploadRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Dataset
              </button>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6 lg:p-8">
            {isLoading ? (
              <div className="space-y-4">
                <div className="h-8 w-56 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    />
                  ))}
                </div>
                <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
              </div>
            ) : loadError ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                <p className="font-semibold">Unable to load dataset</p>
                <p className="mt-1">{loadError}</p>
                <button
                  type="button"
                  onClick={() => void loadSampleDataset(SAMPLE_DATASETS[0])}
                  className="mt-4 rounded-md bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800"
                >
                  Restore Retail Sample Dataset
                </button>
              </div>
            ) : !filteredResult.success ? (
              <div className="space-y-6">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="font-semibold">Dataset Mapping Attention Required</p>
                  <ul className="mt-1 list-disc pl-5 text-xs">
                    {filteredResult.errors.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                </div>
                <DataPipelineAndReportsView
                  result={filteredResult}
                  activeSampleId={activeSampleId}
                  onSelectSample={(s) => void loadSampleDataset(s)}
                  onUploadFile={(f) => void handleFileUpload(f)}
                  columnOverrides={columnOverrides}
                  onUpdateColumnMapping={handleUpdateMapping}
                />
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <OverviewView
                    result={filteredResult}
                    onSelectProduct={(name) => setSelectedProduct(name)}
                    onNavigate={(tab) => setActiveTab(tab)}
                  />
                )}
                {activeTab === 'products' && (
                  <ProductsAndShrinkflationView
                    result={filteredResult}
                    selectedProduct={selectedProduct}
                    onSelectProduct={(name) => setSelectedProduct(name)}
                  />
                )}
                {activeTab === 'brands' && <BrandsCategoriesStoresView result={filteredResult} />}
                {activeTab === 'impact' && <ConsumerImpactView result={filteredResult} />}
                {activeTab === 'forecasts' && <ForecastsAndAlertsView result={filteredResult} />}
                {activeTab === 'pipeline' && (
                  <DataPipelineAndReportsView
                    result={filteredResult}
                    activeSampleId={activeSampleId}
                    onSelectSample={(s) => void loadSampleDataset(s)}
                    onUploadFile={(f) => void handleFileUpload(f)}
                    columnOverrides={columnOverrides}
                    onUpdateColumnMapping={handleUpdateMapping}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
