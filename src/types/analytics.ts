export enum EventCategory {
  SHRINKFLATION_PRICE_UNCHANGED = 'SHRINKFLATION_PRICE_UNCHANGED',
  SHRINKFLATION_AND_PRICE_INCREASE = 'SHRINKFLATION_AND_PRICE_INCREASE',
  PRICE_INCREASE_ONLY = 'PRICE_INCREASE_ONLY',
  PACKAGE_REDUCTION_NO_UNIT_INCREASE = 'PACKAGE_REDUCTION_NO_UNIT_INCREASE',
  QUANTITY_INCREASE = 'QUANTITY_INCREASE',
  PRICE_DECREASE = 'PRICE_DECREASE',
  NO_MATERIAL_CHANGE = 'NO_MATERIAL_CHANGE',
  INSUFFICIENT_DATA = 'INSUFFICIENT_DATA',
  REQUIRES_REVIEW = 'REQUIRES_REVIEW',
}

export const SHRINKFLATION_CATEGORIES = new Set<EventCategory>([
  EventCategory.SHRINKFLATION_PRICE_UNCHANGED,
  EventCategory.SHRINKFLATION_AND_PRICE_INCREASE,
]);

export type SeverityLevel = 'HIGH_RISK' | 'WARNING' | 'REQUIRES_VERIFICATION' | 'INFORMATIONAL';

export interface DetectionConfig {
  qtyDecreaseThresholdPct: number;
  qtyIncreaseThresholdPct: number;
  priceChangeTolerancePct: number;
  unitPriceIncreaseMinPct: number;
  forecastHorizon: number;
}

export const DEFAULT_DETECTION_CONFIG: DetectionConfig = {
  qtyDecreaseThresholdPct: 1.0,
  qtyIncreaseThresholdPct: 1.0,
  priceChangeTolerancePct: 2.0,
  unitPriceIncreaseMinPct: 2.0,
  forecastHorizon: 3,
};

export interface ColumnMappingEntry {
  schemaField: string;
  label: string;
  required: boolean;
  mappedColumn: string | null;
  confidence: number;
  status: 'mapped' | 'low_confidence' | 'unmapped';
}

export interface ColumnMappingResult {
  mapping: Record<string, string>;
  entries: ColumnMappingEntry[];
  unmappedSchema: string[];
  unmappedInput: string[];
  warnings: string[];
}

export interface AuditEntry {
  id: string;
  stage: 'Parse' | 'Mapping' | 'Cleaning' | 'Normalization' | 'Validation';
  field: string;
  action: string;
  affectedRows: number;
  detail: string;
}

export interface DataQualityMetrics {
  totalRawRows: number;
  validAnalysedRows: number;
  droppedRows: number;
  completenessPct: number;
  missingValuesFixed: number;
  duplicatesRemoved: number;
  unitsNormalized: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  uniqueProducts: number;
  uniqueBrands: number;
  uniqueCategories: number;
  uniqueStores: number;
  uniqueCities: number;
}

export interface AnalysedRow {
  rowId: string;
  productId: string;
  productName: string;
  brandName: string;
  category: string;
  subcategory: string;
  storeId: string;
  storeName: string;
  storeType: string;
  city: string;
  observationDate: string; // YYYY-MM-DD
  observationMonth: string; // YYYY-MM
  netQuantity: number;
  quantityUnit: string;
  unitPriceBasis: string;
  mrpInr: number | null;
  displayedPriceInr: number;
  sellingPriceInr: number;
  promotionFlag: boolean;
  unitPriceInr: number;
  prevNetQuantity: number | null;
  prevPriceInr: number | null;
  prevUnitPriceInr: number | null;
  quantityChangePct: number | null;
  displayedPriceChangePct: number | null;
  unitPriceChangePct: number | null;
  eventCategory: EventCategory;
  isShrinkflation: boolean;
  isInflation: boolean;
  detectionNote: string;
}

export interface ProductSummary {
  productName: string;
  brandName: string;
  category: string;
  quantityUnit: string;
  unitPriceBasis: string;
  observations: number;
  shrinkflationEvents: number;
  inflationEvents: number;
  hasShrinkflation: boolean;
  earliestDate: string;
  latestDate: string;
  earliestQty: number;
  latestQty: number;
  earliestPrice: number;
  latestPrice: number;
  earliestUnitPrice: number;
  latestUnitPrice: number;
  qtyChangeOverallPct: number | null;
  unitPriceChangeOverallPct: number | null;
}

export interface BrandMetric {
  brandName: string;
  productsCount: number;
  observations: number;
  shrinkflationEvents: number;
  shrinkflationRatePct: number;
  avgUnitPriceChangePct: number;
  maxUnitPriceChangePct: number;
  avgQtyChangePct: number;
}

export interface CategoryMetric {
  category: string;
  productsCount: number;
  observations: number;
  shrinkflationEvents: number;
  shrinkflationRatePct: number;
  avgUnitPriceChangePct: number;
  q25UpChangePct: number;
  medianUpChangePct: number;
  q75UpChangePct: number;
  maxUpChangePct: number;
}

export interface StoreMetric {
  storeName: string;
  storeType: string;
  city: string;
  observations: number;
  productsCount: number;
  avgPrice: number;
  avgUnitPrice: number;
  shrinkflationEvents: number;
  avgUnitPriceChangePct: number;
}

export interface StoreSpreadRow {
  productName: string;
  quantityUnit: string;
  observationMonth: string;
  cheapestStore: string;
  cheapestPrice: number;
  mostExpensiveStore: string;
  mostExpensivePrice: number;
  priceSpreadAbs: number;
  priceSpreadPct: number;
  storesCompared: number;
}

export interface ConsumerImpactRow {
  id: string;
  observationDate: string;
  productName: string;
  brandName: string;
  category: string;
  storeName: string;
  quantityUnit: string;
  oldQty: number;
  newQty: number;
  qtyReductionPct: number;
  oldPrice: number;
  newPrice: number;
  priceChangePct: number;
  oldUnitPrice: number;
  newUnitPrice: number;
  unitPriceIncreasePct: number;
  equivalentQtyCost: number;
  additionalCostPerPurchase: number;
  additionalCostPct: number;
  impactType: 'SHRINKFLATION' | 'PRICE_INCREASE' | 'COMBINED' | 'OTHER';
  eventCategory: EventCategory;
}

export interface TrendPoint {
  period: string;
  observations: number;
  shrinkflationEvents: number;
  priceHikeEvents: number;
  avgUnitPriceChangePct: number | null;
  avgQtyChangePct: number | null;
  isGap: boolean;
}

export interface AnomalyRow {
  id: string;
  observationDate: string;
  productName: string;
  brandName: string;
  category: string;
  storeName: string;
  quantityUnit: string;
  unitPriceInr: number;
  unitPriceChangePct: number | null;
  quantityChangePct: number | null;
  zScore: number;
  anomalyScore: number;
  severity: SeverityLevel;
  method: 'Z-Score (MAD)' | 'IQR Fence' | 'Multi-Feature Spike';
  reason: string;
}

export interface ForecastPoint {
  period: string;
  actual: number | null;
  predicted: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  isPrediction: boolean;
}

export interface ForecastEvaluation {
  productName: string;
  quantityUnit: string;
  unitPriceBasis: string;
  modelName: 'Holt ETS' | 'SMA-3' | 'Naive';
  nTrain: number;
  nTest: number;
  mae: number;
  rmse: number;
  mape: number | null;
  baselineRmse: number;
  beatBaseline: boolean;
  latestActualUnitPrice: number;
  projectedEndUnitPrice: number;
  projectedChangePct: number;
  series: ForecastPoint[];
}

export interface AlertItem {
  id: string;
  productName: string;
  brandName: string;
  category: string;
  storeName: string;
  observationDate: string;
  alertType: string;
  severity: SeverityLevel;
  source: 'HISTORICAL' | 'ANOMALY' | 'FORECAST';
  isPrediction: boolean;
  pctChange: number | null;
  explanation: string;
  recommendedAction: string;
}

export interface ExplainableInsight {
  id: string;
  category: 'PATTERN' | 'CONSUMER_IMPACT' | 'ANOMALY' | 'FORECAST' | 'ALERT';
  severity: SeverityLevel;
  title: string;
  summary: string;
  productName?: string;
  brandName?: string;
  isPrediction: boolean;
  evidence: Record<string, string | number>;
}

export interface PipelineResult {
  success: boolean;
  datasetName: string;
  errors: string[];
  warnings: string[];
  rawRows: Record<string, unknown>[];
  rawHeaders: string[];
  mappingResult: ColumnMappingResult;
  auditLog: AuditEntry[];
  quality: DataQualityMetrics;
  analysedRows: AnalysedRow[];
  productSummaries: ProductSummary[];
  brandMetrics: BrandMetric[];
  categoryMetrics: CategoryMetric[];
  storeMetrics: StoreMetric[];
  storeSpreads: StoreSpreadRow[];
  consumerImpacts: ConsumerImpactRow[];
  monthlyTrends: TrendPoint[];
  quarterlyTrends: TrendPoint[];
  anomalies: AnomalyRow[];
  forecasts: ForecastEvaluation[];
  alerts: AlertItem[];
  insights: ExplainableInsight[];
}
