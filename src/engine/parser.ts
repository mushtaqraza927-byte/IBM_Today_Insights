import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export interface ParsedDataset {
  rows: Record<string, unknown>[];
  headers: string[];
  warnings: string[];
}

export function parseCsvString(text: string): ParsedDataset {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { rows: [], headers: [], warnings: ['The file is empty.'] };
  }

  const parsed = Papa.parse<Record<string, unknown>>(cleaned, {
    header: true,
    skipEmptyLines: 'greedy',
    dynamicTyping: false,
    transformHeader: (h) => h.trim(),
  });

  const warnings: string[] = [];
  if (parsed.errors.length > 0) {
    const sampleErr = parsed.errors[0];
    warnings.push(`CSV parser note at row ${sampleErr.row ?? '?'}: ${sampleErr.message}`);
  }

  const headers = parsed.meta.fields?.filter(Boolean) ?? [];
  const rows = (parsed.data ?? []).filter((row) =>
    Object.values(row).some((val) => val !== null && val !== undefined && String(val).trim() !== '')
  );

  return { rows, headers, warnings };
}

export async function parseUploadedFile(file: File): Promise<ParsedDataset> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.json')) {
    const text = await file.text();
    const raw = JSON.parse(text);
    const records: Record<string, unknown>[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.data)
        ? raw.data
        : Array.isArray(raw?.records)
          ? raw.records
          : [];

    if (!records.length) {
      return {
        rows: [],
        headers: [],
        warnings: ['JSON must contain an array of record objects (or a { data: [...] } object).'],
      };
    }

    const headerSet = new Set<string>();
    for (const r of records) {
      if (r && typeof r === 'object') {
        Object.keys(r).forEach((k) => headerSet.add(k));
      }
    }
    return { rows: records, headers: Array.from(headerSet), warnings: [] };
  }

  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const workbook = XLSX.read(buf, { type: 'array' });
    const firstSheetName = workbook.SheetNames.find((sheet) => {
      const ws = workbook.Sheets[sheet];
      return ws && XLSX.utils.sheet_to_json(ws).length > 0;
    });

    if (!firstSheetName) {
      return { rows: [], headers: [], warnings: ['Workbook contains no populated sheets.'] };
    }

    const ws = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { rows, headers, warnings: [] };
  }

  // Default: CSV / TSV / TXT
  const text = await file.text();
  return parseCsvString(text);
}
