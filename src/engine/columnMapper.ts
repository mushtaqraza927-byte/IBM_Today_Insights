import type { ColumnMappingEntry, ColumnMappingResult } from '../types/analytics';

interface SchemaFieldDef {
  field: string;
  label: string;
  required: boolean;
  keywords: string[];
}

export const SCHEMA_FIELDS: SchemaFieldDef[] = [
  {
    field: 'product_id',
    label: 'Product ID / SKU',
    required: false,
    keywords: ['product_id', 'prod_id', 'pid', 'item_id', 'sku', 'sku_id', 'product_code', 'record_id'],
  },
  {
    field: 'product_name',
    label: 'Product Name',
    required: true,
    keywords: ['product_name', 'product name', 'productname', 'product', 'item_name', 'item', 'description', 'prod_name'],
  },
  {
    field: 'brand_name',
    label: 'Brand / Manufacturer',
    required: false,
    keywords: ['brand_name', 'brand', 'manufacturer', 'company', 'maker', 'mfr'],
  },
  {
    field: 'category',
    label: 'Category',
    required: false,
    keywords: ['category', 'cat', 'product_category', 'department', 'dept', 'section'],
  },
  {
    field: 'subcategory',
    label: 'Subcategory',
    required: false,
    keywords: ['subcategory', 'sub_category', 'subcat', 'sub_cat', 'product_type'],
  },
  {
    field: 'store_id',
    label: 'Store ID',
    required: false,
    keywords: ['store_id', 'store_code', 'outlet_id', 'shop_id'],
  },
  {
    field: 'store_name',
    label: 'Store / Retailer',
    required: false,
    keywords: ['store_name', 'store', 'retailer', 'outlet', 'shop', 'supermarket', 'mall'],
  },
  {
    field: 'store_type',
    label: 'Store Format',
    required: false,
    keywords: ['store_type', 'outlet_type', 'format', 'channel'],
  },
  {
    field: 'city',
    label: 'City / Region',
    required: false,
    keywords: ['city', 'location', 'area', 'region', 'locality', 'town'],
  },
  {
    field: 'observation_date',
    label: 'Observation Date',
    required: true,
    keywords: ['observation_date', 'date', 'recorded_date', 'capture_date', 'survey_date', 'month', 'year_month', 'period'],
  },
  {
    field: 'net_quantity',
    label: 'Net Quantity / Pack Size',
    required: true,
    keywords: ['net_quantity', 'current_qty', 'pack_size', 'quantity', 'weight', 'volume', 'net_weight', 'size', 'qty', 'net_volume'],
  },
  {
    field: 'quantity_unit',
    label: 'Measurement Unit',
    required: false,
    keywords: ['quantity_unit', 'unit', 'uom', 'measure', 'measurement_unit', 'unit_of_measure'],
  },
  {
    field: 'mrp_inr',
    label: 'MRP / List Price',
    required: false,
    keywords: ['mrp_inr', 'current_mrp', 'mrp', 'max_price', 'maximum_price', 'list_price', 'maximum_retail_price'],
  },
  {
    field: 'displayed_price_inr',
    label: 'Displayed Price',
    required: false,
    keywords: ['displayed_price_inr', 'displayed_price', 'shelf_price', 'tag_price', 'current_mrp', 'price'],
  },
  {
    field: 'selling_price_inr',
    label: 'Selling Price',
    required: true,
    keywords: ['selling_price_inr', 'selling_price', 'price', 'sale_price', 'actual_price', 'transaction_price', 'cost', 'amount', 'mrp'],
  },
  {
    field: 'promotion_flag',
    label: 'Promotion Flag',
    required: false,
    keywords: ['promotion_flag', 'promotion', 'promo', 'discount_flag', 'on_sale', 'is_promo'],
  },
];

function normalizeHeader(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function similarity(a: string, b: string): number {
  if (a === b) return 1.0;
  if (!a || !b) return 0;
  if (a.includes(b) || b.includes(a)) {
    const ratio = Math.min(a.length, b.length) / Math.max(a.length, b.length);
    return 0.72 + ratio * 0.25;
  }

  // Dice coefficient on bigrams
  const bigrams = (s: string) => {
    const set = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const bg = s.slice(i, i + 2);
      set.set(bg, (set.get(bg) ?? 0) + 1);
    }
    return set;
  };
  const aMap = bigrams(a);
  const bMap = bigrams(b);
  let intersect = 0;
  for (const [bg, count] of aMap.entries()) {
    const bCount = bMap.get(bg) ?? 0;
    intersect += Math.min(count, bCount);
  }
  const total = Math.max(1, a.length - 1 + (b.length - 1));
  return (2 * intersect) / total;
}

export function mapColumns(headers: string[], overrides?: Record<string, string>): ColumnMappingResult {
  const mapping: Record<string, string> = {};
  const confidence: Record<string, number> = {};
  const usedHeaders = new Set<string>();
  const warnings: string[] = [];

  // Apply explicit overrides first
  if (overrides) {
    for (const [sf, col] of Object.entries(overrides)) {
      if (col && headers.includes(col)) {
        mapping[sf] = col;
        confidence[sf] = 1.0;
        usedHeaders.add(col);
      }
    }
  }

  // First pass: exact normalized keyword matches
  for (const def of SCHEMA_FIELDS) {
    if (mapping[def.field]) continue;
    for (const kw of def.keywords) {
      const normKw = normalizeHeader(kw);
      const match = headers.find((h) => !usedHeaders.has(h) && normalizeHeader(h) === normKw);
      if (match) {
        mapping[def.field] = match;
        confidence[def.field] = kw === def.field ? 1.0 : 0.94;
        usedHeaders.add(match);
        break;
      }
    }
  }

  // Second pass: fuzzy matching for remaining fields
  for (const def of SCHEMA_FIELDS) {
    if (mapping[def.field]) continue;
    let bestHeader: string | null = null;
    let bestScore = 0;

    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      const nh = normalizeHeader(h);
      for (const kw of def.keywords) {
        const score = similarity(nh, normalizeHeader(kw));
        if (score > bestScore) {
          bestScore = score;
          bestHeader = h;
        }
      }
    }

    if (bestHeader && bestScore >= 0.62) {
      mapping[def.field] = bestHeader;
      confidence[def.field] = Number(bestScore.toFixed(2));
      usedHeaders.add(bestHeader);
    }
  }

  // Fallback price sharing: if selling_price_inr missing, check displayed_price_inr or mrp_inr
  if (!mapping.selling_price_inr) {
    const fallback = mapping.displayed_price_inr || mapping.mrp_inr;
    if (fallback) {
      mapping.selling_price_inr = fallback;
      confidence.selling_price_inr = 0.85;
      warnings.push(`Mapped Selling Price using "${fallback}" as fallback.`);
    }
  }
  if (!mapping.displayed_price_inr && mapping.selling_price_inr) {
    mapping.displayed_price_inr = mapping.selling_price_inr;
    confidence.displayed_price_inr = confidence.selling_price_inr;
  }

  const entries: ColumnMappingEntry[] = SCHEMA_FIELDS.map((def) => {
    const col = mapping[def.field] ?? null;
    const conf = col ? (confidence[def.field] ?? 0.8) : 0;
    const status = !col ? 'unmapped' : conf >= 0.75 ? 'mapped' : 'low_confidence';
    return {
      schemaField: def.field,
      label: def.label,
      required: def.required,
      mappedColumn: col,
      confidence: conf,
      status,
    };
  });

  const unmappedSchema = entries.filter((e) => !e.mappedColumn).map((e) => e.schemaField);
  const unmappedInput = headers.filter((h) => !Object.values(mapping).includes(h));

  const missingRequired = entries.filter((e) => e.required && !e.mappedColumn);
  if (missingRequired.length > 0) {
    warnings.push(
      `Missing required fields: ${missingRequired.map((m) => m.label).join(', ')}. Adjust mapping in Pipeline & Reports if needed.`
    );
  }

  return {
    mapping,
    entries,
    unmappedSchema,
    unmappedInput,
    warnings,
  };
}
