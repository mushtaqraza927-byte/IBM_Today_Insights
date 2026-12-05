import {
  AnalysedRow,
  AuditEntry,
  ColumnMappingResult,
  DataQualityMetrics,
  DetectionConfig,
  EventCategory,
  SHRINKFLATION_CATEGORIES,
} from '../types/analytics';

function parseCurrencyNumber(val: unknown): { num: number | null; strippedSymbol: boolean } {
  if (val === null || val === undefined) return { num: null, strippedSymbol: false };
  if (typeof val === 'number') {
    return Number.isFinite(val) ? { num: val, strippedSymbol: false } : { num: null, strippedSymbol: false };
  }
  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'nan' || str.toLowerCase() === 'null' || str === '-') {
    return { num: null, strippedSymbol: false };
  }
  const hasSymbol = /[₹$€£,\s]/.test(str);
  const cleaned = str.replace(/[₹$€£,\s]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? { num: parsed, strippedSymbol: hasSymbol } : { num: null, strippedSymbol: false };
}

function normalizeDate(val: unknown): { iso: string | null; reformatted: boolean } {
  if (val === null || val === undefined) return { iso: null, reformatted: false };

  // Excel serial number
  if (typeof val === 'number' && val > 25000 && val < 80000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      return { iso: d.toISOString().slice(0, 10), reformatted: true };
    }
  }

  const s = String(val).trim();
  if (!s) return { iso: null, reformatted: false };

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { iso: s, reformatted: false };
  }

  // YYYY-MM
  if (/^\d{4}-\d{2}$/.test(s)) {
    return { iso: `${s}-01`, reformatted: true };
  }

  // DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        reformatted: true,
      };
    }
    // fallback if MM-DD-YYYY
    if (day >= 1 && day <= 12 && month >= 1 && month <= 31) {
      return {
        iso: `${year}-${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}`,
        reformatted: true,
      };
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return { iso: parsed.toISOString().slice(0, 10), reformatted: true };
  }

  return { iso: null, reformatted: false };
}

function normalizeUnitAndQty(rawUnit: string, qty: number): { unit: string; qty: number; basis: string; changed: boolean } {
  const u = rawUnit.trim().toLowerCase();
  if (!u || u === 'g' || u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams') {
    return { unit: 'g', qty, basis: 'per 100g', changed: u !== 'g' && u !== '' };
  }
  if (u === 'kg' || u === 'kilogram' || u === 'kilograms' || u === 'kgs') {
    return { unit: 'g', qty: qty * 1000, basis: 'per 100g', changed: true };
  }
  if (u === 'ml' || u === 'milliliter' || u === 'millilitre' || u === 'milliliters') {
    return { unit: 'ml', qty, basis: 'per 100ml', changed: rawUnit.trim() !== 'ml' };
  }
  if (u === 'l' || u === 'ltr' || u === 'litre' || u === 'liter' || u === 'liters') {
    return { unit: 'ml', qty: qty * 1000, basis: 'per 100ml', changed: true };
  }
  if (u === 'pcs' || u === 'pc' || u === 'count' || u === 'unit' || u === 'units' || u === 'pieces' || u === 'pack') {
    return { unit: 'count', qty, basis: 'per unit', changed: u !== 'count' };
  }
  return { unit: u, qty, basis: `per 100${u}`, changed: rawUnit.trim() !== u };
}

function toTitleCase(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function computeUnitPrice(price: number, qty: number, unit: string): number {
  if (qty <= 0) return 0;
  if (unit === 'count') {
    return Number((price / qty).toFixed(4));
  }
  return Number(((price / qty) * 100).toFixed(4));
}

function classifyRow(
  qtyChg: number | null,
  priceChg: number | null,
  upChg: number | null,
  cfg: DetectionConfig
): { category: EventCategory; note: string } {
  if (qtyChg === null && priceChg === null && upChg === null) {
    return {
      category: EventCategory.INSUFFICIENT_DATA,
      note: 'Baseline observation (no prior comparison point).',
    };
  }

  const qtyDecreased = qtyChg !== null && qtyChg < -cfg.qtyDecreaseThresholdPct;
  const qtyIncreased = qtyChg !== null && qtyChg > cfg.qtyIncreaseThresholdPct;
  const priceUp = priceChg !== null && priceChg > cfg.priceChangeTolerancePct;
  const priceDown = priceChg !== null && priceChg < -cfg.priceChangeTolerancePct;
  const priceUnchanged = priceChg === null || Math.abs(priceChg) <= cfg.priceChangeTolerancePct;
  const upIncreased = upChg !== null && upChg > cfg.unitPriceIncreaseMinPct;

  if (qtyDecreased && upIncreased) {
    if (priceUnchanged) {
      return {
        category: EventCategory.SHRINKFLATION_PRICE_UNCHANGED,
        note: `Package quantity reduced ${Math.abs(qtyChg!).toFixed(1)}% with shelf price unchanged (±${Math.abs(priceChg ?? 0).toFixed(1)}%), raising unit price by ${upChg!.toFixed(1)}%.`,
      };
    }
    if (priceUp) {
      return {
        category: EventCategory.SHRINKFLATION_AND_PRICE_INCREASE,
        note: `Double inflation: package reduced ${Math.abs(qtyChg!).toFixed(1)}% while price rose ${priceChg!.toFixed(1)}%, surging unit price by ${upChg!.toFixed(1)}%.`,
      };
    }
    if (priceDown) {
      return {
        category: EventCategory.REQUIRES_REVIEW,
        note: `Package reduced ${Math.abs(qtyChg!).toFixed(1)}% and price dropped ${Math.abs(priceChg!).toFixed(1)}%, yet unit price rose ${upChg!.toFixed(1)}%.`,
      };
    }
  }

  if (qtyDecreased && !upIncreased) {
    return {
      category: EventCategory.PACKAGE_REDUCTION_NO_UNIT_INCREASE,
      note: `Package quantity reduced ${Math.abs(qtyChg!).toFixed(1)}%, but unit price did not increase significantly.`,
    };
  }

  if (priceUp && !qtyDecreased && upIncreased) {
    return {
      category: EventCategory.PRICE_INCREASE_ONLY,
      note: `Overt price hike of ${priceChg!.toFixed(1)}% with package quantity unchanged (unit price +${upChg!.toFixed(1)}%).`,
    };
  }

  if (qtyIncreased) {
    return {
      category: EventCategory.QUANTITY_INCREASE,
      note: `Package quantity increased by ${qtyChg!.toFixed(1)}%.`,
    };
  }

  if (priceDown) {
    return {
      category: EventCategory.PRICE_DECREASE,
      note: `Price decreased by ${Math.abs(priceChg!).toFixed(1)}%.`,
    };
  }

  return {
    category: EventCategory.NO_MATERIAL_CHANGE,
    note: 'No material change in package size or unit price.',
  };
}

export interface CleaningAndDetectionOutput {
  analysedRows: AnalysedRow[];
  auditLog: AuditEntry[];
  quality: DataQualityMetrics;
  warnings: string[];
}

export function runCleaningAndDetection(
  rawRows: Record<string, unknown>[],
  mappingResult: ColumnMappingResult,
  config: DetectionConfig
): CleaningAndDetectionOutput {
  const m = mappingResult.mapping;
  const auditLog: AuditEntry[] = [];
  const warnings: string[] = [...mappingResult.warnings];

  let currencyStrippedCount = 0;
  let datesReformattedCount = 0;
  let unitsNormalizedCount = 0;
  let categoriesCasedCount = 0;
  let droppedInvalidQty = 0;
  let droppedInvalidPrice = 0;
  let droppedInvalidDate = 0;
  let missingFallbackFixed = 0;

  interface IntermediateRow {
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
    observationDate: string;
    netQuantity: number;
    quantityUnit: string;
    unitPriceBasis: string;
    mrpInr: number | null;
    displayedPriceInr: number;
    sellingPriceInr: number;
    promotionFlag: boolean;
    unitPriceInr: number;
    baselineQtyHint: number | null;
    baselineMrpHint: number | null;
  }

  const cleaned: IntermediateRow[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];

    const productNameRaw = m.product_name ? String(raw[m.product_name] ?? '').trim() : '';
    if (!productNameRaw) {
      droppedInvalidQty++;
      continue;
    }

    const dateRes = m.observation_date ? normalizeDate(raw[m.observation_date]) : { iso: null, reformatted: false };
    if (!dateRes.iso) {
      droppedInvalidDate++;
      continue;
    }
    if (dateRes.reformatted) datesReformattedCount++;

    const qtyRes = m.net_quantity ? parseCurrencyNumber(raw[m.net_quantity]) : { num: null, strippedSymbol: false };
    if (qtyRes.num === null || qtyRes.num <= 0) {
      droppedInvalidQty++;
      continue;
    }

    const rawUnit = m.quantity_unit ? String(raw[m.quantity_unit] ?? '').trim() : 'g';
    const unitNorm = normalizeUnitAndQty(rawUnit, qtyRes.num);
    if (unitNorm.changed) unitsNormalizedCount++;

    const sellRes = m.selling_price_inr ? parseCurrencyNumber(raw[m.selling_price_inr]) : { num: null, strippedSymbol: false };
    const dispRes = m.displayed_price_inr ? parseCurrencyNumber(raw[m.displayed_price_inr]) : { num: null, strippedSymbol: false };
    const mrpRes = m.mrp_inr ? parseCurrencyNumber(raw[m.mrp_inr]) : { num: null, strippedSymbol: false };

    if (sellRes.strippedSymbol || dispRes.strippedSymbol || mrpRes.strippedSymbol) {
      currencyStrippedCount++;
    }

    let sellingPrice = sellRes.num;
    let displayedPrice = dispRes.num;
    const mrpPrice = mrpRes.num;

    if (sellingPrice === null && displayedPrice !== null) {
      sellingPrice = displayedPrice;
      missingFallbackFixed++;
    } else if (sellingPrice === null && mrpPrice !== null) {
      sellingPrice = mrpPrice;
      missingFallbackFixed++;
    }

    if (displayedPrice === null && sellingPrice !== null) {
      displayedPrice = sellingPrice;
    }

    if (sellingPrice === null || sellingPrice <= 0 || displayedPrice === null || displayedPrice <= 0) {
      droppedInvalidPrice++;
      continue;
    }

    const rawCategory = m.category ? String(raw[m.category] ?? '').trim() : 'General';
    const normCategory = rawCategory ? toTitleCase(rawCategory) : 'General';
    if (rawCategory && rawCategory !== normCategory) categoriesCasedCount++;

    const rawBrand = m.brand_name ? String(raw[m.brand_name] ?? '').trim() : '';
    const normBrand = rawBrand || 'Unbranded';

    const rawStore = m.store_name ? String(raw[m.store_name] ?? '').trim() : '';
    const normStore = rawStore || 'Primary Store';

    const promoRaw = m.promotion_flag ? String(raw[m.promotion_flag] ?? '').trim().toLowerCase() : '';
    const promotionFlag = promoRaw === 'true' || promoRaw === '1' || promoRaw === 'yes';

    // Optional baseline hints (for datasets like dataset.csv that provide Baseline_Qty & Baseline_MRP)
    const baseQtyRaw = raw['Baseline_Qty'] !== undefined ? parseCurrencyNumber(raw['Baseline_Qty']).num : null;
    const baseMrpRaw = raw['Baseline_MRP'] !== undefined ? parseCurrencyNumber(raw['Baseline_MRP']).num : null;

    const effectivePrice = sellingPrice;
    const unitPriceInr = computeUnitPrice(effectivePrice, unitNorm.qty, unitNorm.unit);

    cleaned.push({
      rowId: m.product_id ? `${String(raw[m.product_id] ?? i)}-${i}` : `ROW-${i + 1}`,
      productId: m.product_id ? String(raw[m.product_id] ?? `PRD-${i + 1}`).trim() : `PRD-${i + 1}`,
      productName: productNameRaw,
      brandName: normBrand,
      category: normCategory,
      subcategory: m.subcategory ? String(raw[m.subcategory] ?? '').trim() || normCategory : normCategory,
      storeId: m.store_id ? String(raw[m.store_id] ?? normStore).trim() : normStore,
      storeName: normStore,
      storeType: m.store_type ? String(raw[m.store_type] ?? '').trim() || 'Retail' : 'Retail',
      city: m.city ? String(raw[m.city] ?? '').trim() || 'Unspecified' : 'Unspecified',
      observationDate: dateRes.iso,
      netQuantity: Number(unitNorm.qty.toFixed(3)),
      quantityUnit: unitNorm.unit,
      unitPriceBasis: unitNorm.basis,
      mrpInr: mrpPrice !== null ? Number(mrpPrice.toFixed(2)) : null,
      displayedPriceInr: Number(displayedPrice.toFixed(2)),
      sellingPriceInr: Number(sellingPrice.toFixed(2)),
      promotionFlag,
      unitPriceInr,
      baselineQtyHint: baseQtyRaw !== null && baseQtyRaw > 0 ? normalizeUnitAndQty(rawUnit, baseQtyRaw).qty : null,
      baselineMrpHint: baseMrpRaw !== null && baseMrpRaw > 0 ? baseMrpRaw : null,
    });
  }

  // Deduplicate exact (productName, storeName, observationDate, quantityUnit)
  const seenKeys = new Set<string>();
  const deduped: IntermediateRow[] = [];
  let duplicatesRemoved = 0;

  for (const row of cleaned) {
    const key = `${row.productName}__${row.storeName}__${row.observationDate}__${row.quantityUnit}`;
    if (seenKeys.has(key)) {
      duplicatesRemoved++;
      continue;
    }
    seenKeys.add(key);
    deduped.push(row);
  }

  // Audit log entries
  if (currencyStrippedCount > 0) {
    auditLog.push({
      id: 'audit-currency',
      stage: 'Cleaning',
      field: 'selling_price_inr / mrp_inr',
      action: 'Stripped currency symbols & commas',
      affectedRows: currencyStrippedCount,
      detail: 'Converted formatted currency strings (e.g. ₹43.66) into numeric floats.',
    });
  }
  if (datesReformattedCount > 0) {
    auditLog.push({
      id: 'audit-dates',
      stage: 'Normalization',
      field: 'observation_date',
      action: 'Normalized date formats to ISO YYYY-MM-DD',
      affectedRows: datesReformattedCount,
      detail: 'Standardized DD-MM-YYYY / partial dates for accurate chronological sorting.',
    });
  }
  if (unitsNormalizedCount > 0) {
    auditLog.push({
      id: 'audit-units',
      stage: 'Normalization',
      field: 'quantity_unit / net_quantity',
      action: 'Standardized measurement units',
      affectedRows: unitsNormalizedCount,
      detail: 'Unified aliases (gms→g, ML→ml, pcs→count) and scaled kg/L to g/ml.',
    });
  }
  if (categoriesCasedCount > 0) {
    auditLog.push({
      id: 'audit-cats',
      stage: 'Normalization',
      field: 'category',
      action: 'Standardized category casing',
      affectedRows: categoriesCasedCount,
      detail: 'Converted mixed-case labels (e.g. "pantry staples") to consistent Title Case.',
    });
  }
  if (missingFallbackFixed > 0) {
    auditLog.push({
      id: 'audit-fallback',
      stage: 'Cleaning',
      field: 'selling_price_inr',
      action: 'Imputed selling price from displayed/MRP price',
      affectedRows: missingFallbackFixed,
      detail: 'Used displayed shelf price or MRP where transaction selling price was blank.',
    });
  }
  const totalDropped = droppedInvalidQty + droppedInvalidPrice + droppedInvalidDate;
  if (totalDropped > 0) {
    auditLog.push({
      id: 'audit-dropped',
      stage: 'Validation',
      field: 'net_quantity / price / date',
      action: 'Excluded incomplete or invalid observations',
      affectedRows: totalDropped,
      detail: `Skipped ${droppedInvalidQty} missing/zero quantity, ${droppedInvalidPrice} missing price, and ${droppedInvalidDate} invalid date rows.`,
    });
  }
  if (duplicatesRemoved > 0) {
    auditLog.push({
      id: 'audit-dedup',
      stage: 'Validation',
      field: 'composite_key',
      action: 'Removed duplicate store-date observations',
      affectedRows: duplicatesRemoved,
      detail: 'Kept first valid observation per product, store, date, and unit.',
    });
  }

  // Group chronologically by (productName, storeName, quantityUnit)
  const groups = new Map<string, IntermediateRow[]>();
  for (const row of deduped) {
    const gKey = `${row.productName}|||${row.storeName}|||${row.quantityUnit}`;
    const arr = groups.get(gKey);
    if (arr) arr.push(row);
    else groups.set(gKey, [row]);
  }

  const analysedRows: AnalysedRow[] = [];

  for (const groupRows of groups.values()) {
    groupRows.sort((a, b) => a.observationDate.localeCompare(b.observationDate));

    for (let idx = 0; idx < groupRows.length; idx++) {
      const curr = groupRows[idx];
      const prev = idx > 0 ? groupRows[idx - 1] : null;

      let prevQty: number | null = prev ? prev.netQuantity : null;
      let prevPrice: number | null = prev ? prev.sellingPriceInr : null;
      let prevUnitPrice: number | null = prev ? prev.unitPriceInr : null;

      // Support single-row or first-row baseline hint if dataset supplies Baseline_Qty & Baseline_MRP
      if (!prev && curr.baselineQtyHint && curr.baselineMrpHint) {
        prevQty = curr.baselineQtyHint;
        prevPrice = curr.baselineMrpHint;
        prevUnitPrice = computeUnitPrice(prevPrice, prevQty, curr.quantityUnit);
      }

      const qtyChg =
        prevQty && prevQty > 0 ? Number((((curr.netQuantity - prevQty) / prevQty) * 100).toFixed(2)) : null;
      const priceChg =
        prevPrice && prevPrice > 0
          ? Number((((curr.sellingPriceInr - prevPrice) / prevPrice) * 100).toFixed(2))
          : null;
      const upChg =
        prevUnitPrice && prevUnitPrice > 0
          ? Number((((curr.unitPriceInr - prevUnitPrice) / prevUnitPrice) * 100).toFixed(2))
          : null;

      const { category: eventCategory, note: detectionNote } = classifyRow(qtyChg, priceChg, upChg, config);
      const isShrinkflation = SHRINKFLATION_CATEGORIES.has(eventCategory);
      const isInflation =
        isShrinkflation || eventCategory === EventCategory.PRICE_INCREASE_ONLY;

      analysedRows.push({
        rowId: curr.rowId,
        productId: curr.productId,
        productName: curr.productName,
        brandName: curr.brandName,
        category: curr.category,
        subcategory: curr.subcategory,
        storeId: curr.storeId,
        storeName: curr.storeName,
        storeType: curr.storeType,
        city: curr.city,
        observationDate: curr.observationDate,
        observationMonth: curr.observationDate.slice(0, 7),
        netQuantity: curr.netQuantity,
        quantityUnit: curr.quantityUnit,
        unitPriceBasis: curr.unitPriceBasis,
        mrpInr: curr.mrpInr,
        displayedPriceInr: curr.displayedPriceInr,
        sellingPriceInr: curr.sellingPriceInr,
        promotionFlag: curr.promotionFlag,
        unitPriceInr: curr.unitPriceInr,
        prevNetQuantity: prevQty,
        prevPriceInr: prevPrice,
        prevUnitPriceInr: prevUnitPrice,
        quantityChangePct: qtyChg,
        displayedPriceChangePct: priceChg,
        unitPriceChangePct: upChg,
        eventCategory,
        isShrinkflation,
        isInflation,
        detectionNote,
      });
    }
  }

  analysedRows.sort((a, b) => a.observationDate.localeCompare(b.observationDate));

  const dates = analysedRows.map((r) => r.observationDate).sort();
  const quality: DataQualityMetrics = {
    totalRawRows: rawRows.length,
    validAnalysedRows: analysedRows.length,
    droppedRows: rawRows.length - analysedRows.length,
    completenessPct: rawRows.length > 0 ? Number(((analysedRows.length / rawRows.length) * 100).toFixed(1)) : 0,
    missingValuesFixed: missingFallbackFixed,
    duplicatesRemoved,
    unitsNormalized: unitsNormalizedCount,
    dateRangeStart: dates[0] ?? null,
    dateRangeEnd: dates[dates.length - 1] ?? null,
    uniqueProducts: new Set(analysedRows.map((r) => r.productName)).size,
    uniqueBrands: new Set(analysedRows.map((r) => r.brandName)).size,
    uniqueCategories: new Set(analysedRows.map((r) => r.category)).size,
    uniqueStores: new Set(analysedRows.map((r) => r.storeName)).size,
    uniqueCities: new Set(analysedRows.map((r) => r.city)).size,
  };

  return { analysedRows, auditLog, quality, warnings };
}
