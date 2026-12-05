import { mapColumns } from './columnMapper';
import {
  detectAnomalies,
  generateAlerts,
  generateExplainableInsights,
  runForecasting,
} from './forecastingAndAnomalies';
import {
  buildBrandMetrics,
  buildCategoryMetrics,
  buildConsumerImpact,
  buildProductSummaries,
  buildStoreMetrics,
  buildTrendSeries,
} from './intelligence';
import { runCleaningAndDetection } from './pipeline';
import { DetectionConfig, PipelineResult } from '../types/analytics';

export function executeTodayInsightsPipeline(params: {
  datasetName: string;
  rawRows: Record<string, unknown>[];
  rawHeaders: string[];
  parseWarnings?: string[];
  config: DetectionConfig;
  columnOverrides?: Record<string, string>;
}): PipelineResult {
  const {
    datasetName,
    rawRows,
    rawHeaders,
    parseWarnings = [],
    config,
    columnOverrides,
  } = params;

  if (rawRows.length === 0 || rawHeaders.length === 0) {
    return {
      success: false,
      datasetName,
      errors: ['No rows or columns were detected in the dataset.'],
      warnings: parseWarnings,
      rawRows,
      rawHeaders,
      mappingResult: mapColumns([]),
      auditLog: [],
      quality: {
        totalRawRows: 0,
        validAnalysedRows: 0,
        droppedRows: 0,
        completenessPct: 0,
        missingValuesFixed: 0,
        duplicatesRemoved: 0,
        unitsNormalized: 0,
        dateRangeStart: null,
        dateRangeEnd: null,
        uniqueProducts: 0,
        uniqueBrands: 0,
        uniqueCategories: 0,
        uniqueStores: 0,
        uniqueCities: 0,
      },
      analysedRows: [],
      productSummaries: [],
      brandMetrics: [],
      categoryMetrics: [],
      storeMetrics: [],
      storeSpreads: [],
      consumerImpacts: [],
      monthlyTrends: [],
      quarterlyTrends: [],
      anomalies: [],
      forecasts: [],
      alerts: [],
      insights: [],
    };
  }

  const mappingResult = mapColumns(rawHeaders, columnOverrides);

  const missingReq = mappingResult.entries.filter((e) => e.required && !e.mappedColumn);
  if (missingReq.length > 0) {
    return {
      success: false,
      datasetName,
      errors: [
        `Required columns missing or unmapped: ${missingReq.map((m) => m.label).join(', ')}. Update column mappings below to proceed.`,
      ],
      warnings: [...parseWarnings, ...mappingResult.warnings],
      rawRows,
      rawHeaders,
      mappingResult,
      auditLog: [],
      quality: {
        totalRawRows: rawRows.length,
        validAnalysedRows: 0,
        droppedRows: rawRows.length,
        completenessPct: 0,
        missingValuesFixed: 0,
        duplicatesRemoved: 0,
        unitsNormalized: 0,
        dateRangeStart: null,
        dateRangeEnd: null,
        uniqueProducts: 0,
        uniqueBrands: 0,
        uniqueCategories: 0,
        uniqueStores: 0,
        uniqueCities: 0,
      },
      analysedRows: [],
      productSummaries: [],
      brandMetrics: [],
      categoryMetrics: [],
      storeMetrics: [],
      storeSpreads: [],
      consumerImpacts: [],
      monthlyTrends: [],
      quarterlyTrends: [],
      anomalies: [],
      forecasts: [],
      alerts: [],
      insights: [],
    };
  }

  const { analysedRows, auditLog, quality, warnings } = runCleaningAndDetection(
    rawRows,
    mappingResult,
    config
  );

  if (analysedRows.length === 0) {
    return {
      success: false,
      datasetName,
      errors: [
        'All rows were excluded during cleaning (check that quantity, price, and date columns contain valid values).',
      ],
      warnings: [...parseWarnings, ...warnings],
      rawRows,
      rawHeaders,
      mappingResult,
      auditLog,
      quality,
      analysedRows: [],
      productSummaries: [],
      brandMetrics: [],
      categoryMetrics: [],
      storeMetrics: [],
      storeSpreads: [],
      consumerImpacts: [],
      monthlyTrends: [],
      quarterlyTrends: [],
      anomalies: [],
      forecasts: [],
      alerts: [],
      insights: [],
    };
  }

  const productSummaries = buildProductSummaries(analysedRows);
  const brandMetrics = buildBrandMetrics(analysedRows);
  const categoryMetrics = buildCategoryMetrics(analysedRows);
  const { storeMetrics, storeSpreads } = buildStoreMetrics(analysedRows);
  const consumerImpacts = buildConsumerImpact(analysedRows);
  const { monthlyTrends, quarterlyTrends } = buildTrendSeries(analysedRows);

  const anomalies = detectAnomalies(analysedRows);
  const forecasts = runForecasting(analysedRows, config.forecastHorizon);
  const alerts = generateAlerts(analysedRows, anomalies, forecasts);
  const insights = generateExplainableInsights(analysedRows, consumerImpacts, anomalies, forecasts);

  return {
    success: true,
    datasetName,
    errors: [],
    warnings: [...parseWarnings, ...warnings],
    rawRows,
    rawHeaders,
    mappingResult,
    auditLog,
    quality,
    analysedRows,
    productSummaries,
    brandMetrics,
    categoryMetrics,
    storeMetrics,
    storeSpreads,
    consumerImpacts,
    monthlyTrends,
    quarterlyTrends,
    anomalies,
    forecasts,
    alerts,
    insights,
  };
}
