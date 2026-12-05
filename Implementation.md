# Today_Insights — 13-Phase Implementation Guide

This document outlines the **13 phases** used to design, engineer, and verify **Today_Insights**—a modern web platform for detecting retail shrinkflation, unit-price inflation, store price spreads, consumer financial impact, and statistical price forecasts.

---

## Phase 1: Project Initialization & Brand Migration
- **Objective:** Establish the React + TypeScript + Vite application foundation and complete the brand migration from *PackTruth* to **Today_Insights**.
- **Key Deliverables:**
  - Configured `package.json`, `tsconfig.json`, and `vite.config.ts` with Tailwind CSS v4 (`@tailwindcss/vite`).
  - Updated `metadata.json` and `index.html` titles, OpenGraph metadata, and application branding to **Today_Insights**.
  - Bundled three benchmark retail datasets in `public/data/` (`today_insights_retail_sample.csv`, `today_insights_fmcg_sample.csv`, `today_insights_messy_sample.csv`) for immediate startup exploration.

## Phase 2: Design System, Typography & Dual-Theme Setup
- **Objective:** Establish a readable, high-contrast visual system supporting both light and dark modes.
- **Key Deliverables:**
  - Configured `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css` so theme switching works cleanly across all components.
  - Loaded `Plus Jakarta Sans` (headings/navigation), `DM Sans` (body prose), and `JetBrains Mono` (`tabular-nums` for aligned metrics, unit prices, and dates) in `index.html`.
  - Added `prefers-reduced-motion` accessibility guards and clean hairline border conventions.

## Phase 3: Domain Type System & Pipeline Contracts
- **Objective:** Define strict TypeScript contracts for every stage of the analytics pipeline before implementing business logic.
- **Key Deliverables:**
  - Created `src/types/analytics.ts` defining `EventCategory`, `SeverityLevel`, `DetectionConfig`, `ColumnMappingResult`, `AuditEntry`, `DataQualityMetrics`, `AnalysedRow`, `ProductSummary`, `BrandMetric`, `CategoryMetric`, `StoreMetric`, `StoreSpreadRow`, `ConsumerImpactRow`, `TrendPoint`, `AnomalyRow`, `ForecastEvaluation`, `AlertItem`, `ExplainableInsight`, and `PipelineResult`.

## Phase 4: Multi-Format File Ingestion & Parsing
- **Objective:** Support frictionless client-side ingestion of heterogeneous retail files without server dependencies.
- **Key Deliverables:**
  - Built `src/engine/parser.ts` using **PapaParse** (CSV, TSV, semicolon-delimited text) and **SheetJS (`xlsx`)** (`.xlsx` / `.xls` first populated sheet extraction), plus structured **JSON** array parsing.
  - Added graceful handling for BOM markers, empty rows, and malformed line warnings.

## Phase 5: Automatic Schema Column Mapping
- **Objective:** Map arbitrary user spreadsheet headers to the canonical Today_Insights schema automatically.
- **Key Deliverables:**
  - Implemented `src/engine/columnMapper.ts` combining normalized keyword lookup and bigram Dice similarity scoring with per-field confidence ratings (`0–100%`).
  - Added automatic price-column fallback (`selling_price_inr` ← `displayed_price_inr` / `mrp_inr`) and support for manual user overrides.

## Phase 6: Data Cleaning, Unit Normalization & Audit Logging
- **Objective:** Clean messy retail data safely while recording every transformation transparently.
- **Key Deliverables:**
  - Implemented cleaning routines in `src/engine/pipeline.ts` to strip currency symbols (`₹`, `$`, `€`, `£`), normalize date strings (`YYYY-MM-DD`, `DD-MM-YYYY`, `MM/DD/YYYY`, Excel serial dates), standardize category casing, and exclude invalid/duplicate rows.
  - Unified measurement units (`gms`/`kg` → `g`, `ML`/`L` → `ml`, `pcs`/`units` → `count`) so quantities are never compared across incompatible units.
  - Generated structured `AuditEntry[]` records and `DataQualityMetrics` completeness statistics.

## Phase 7: Shrinkflation & Hidden Inflation Detection Engine
- **Objective:** Compute normalized unit prices and classify chronological product transitions accurately.
- **Key Deliverables:**
  - Calculated normalized `unit_price_inr` (`per 100g`, `per 100ml`, or `per unit`) in `src/engine/pipeline.ts`, supporting both multi-row chronological histories and baseline-comparison columns (`Baseline_Qty`, `Baseline_MRP`).
  - Classified transitions into `SHRINKFLATION_PRICE_UNCHANGED`, `SHRINKFLATION_AND_PRICE_INCREASE`, `PRICE_INCREASE_ONLY`, `PACKAGE_REDUCTION_NO_UNIT_INCREASE`, `QUANTITY_INCREASE`, `PRICE_DECREASE`, `REQUIRES_REVIEW`, and `NO_MATERIAL_CHANGE` driven by live `DetectionConfig` thresholds.

## Phase 8: Brand, Category, Store & Consumer Impact Intelligence
- **Objective:** Transform row-level transition events into actionable market, retailer, and household-cost intelligence.
- **Key Deliverables:**
  - Built `src/engine/intelligence.ts` (`buildProductSummaries`, `buildBrandMetrics`, `buildCategoryMetrics`, `buildStoreMetrics`, `buildConsumerImpact`, `buildTrendSeries`).
  - Computed category unit-price change quantiles (`Q25`, `Median`, `Q75`, `Max`), same-month cross-store price spreads, and theoretical equivalent-quantity consumer cost increases.
  - Constructed continuous monthly and quarterly trend series that explicitly preserve observation gap months (`isGap: true`) without fabricating data.

## Phase 9: Statistical Anomaly Detection, Forecasting & Alert Engine
- **Objective:** Identify statistical pricing outliers, project near-term unit-price trajectories, and surface prioritized warnings.
- **Key Deliverables:**
  - Implemented `detectAnomalies` in `src/engine/forecastingAndAnomalies.ts` using MAD Z-scores, `2.0×IQR` fences, and multi-feature spike rules (explicitly distinguishing anomalies from shrinkflation).
  - Implemented `runForecasting` with a strict 75%/25% chronological holdout split (zero future leakage), comparing `Naive`, `SMA-3`, and `Holt ETS` via MAE/RMSE/MAPE and outputting `[PREDICTION]` series with 95% confidence bounds.
  - Built `generateAlerts` (de-duplicated across historical, anomaly, and forecast sources) and `generateExplainableInsights` (deterministic, evidence-linked summaries).

## Phase 10: Interactive SVG Visualization Library & UI Primitives
- **Objective:** Provide responsive, zero-bloat data visualizations and consistent metric components.
- **Key Deliverables:**
  - Built `src/components/charts/Charts.tsx` with custom SVG components: `TrendComboChart`, `HorizontalBarList`, `SimpleLineChart`, `ForecastChart` (with 95% CI band), and `DonutBreakdownChart`.
  - Created `src/components/ui/SharedPrimitives.tsx` (`KpiMetric`, `SeverityLabel`, `formatEventLabel`, `EmptyNotice`) enforcing `tabular-nums` alignment and explicit text+icon state labels.

## Phase 11: Multi-View Workspace & Interactive Controls
- **Objective:** Replace flat, cluttered tab strips with an intuitive six-section executive workspace.
- **Key Deliverables:**
  - Built six dedicated views in `src/components/views/`:
    1. `OverviewView.tsx` — Executive KPIs, trend timeline, transition donut, top shrinkflated SKUs, and key findings.
    2. `ProductsAndShrinkflationView.tsx` — Product-level unit price / pack size / shelf price charts and searchable Evidence Explorer.
    3. `BrandsCategoriesStoresView.tsx` — Brand matrix, category quantile spread, and interactive store benchmarking & price-spread finder.
    4. `ConsumerImpactView.tsx` — Equivalent-quantity cost ledger and attribution breakdown.
    5. `ForecastsAndAlertsView.tsx` — Forecast projections with validation leaderboard, statistical anomalies, and severity-filtered Alert Center.
    6. `DataPipelineAndReportsView.tsx` — Drag-and-drop dataset upload, built-in dataset switcher, column mapping editor, audit log, data explorer, and exports.
  - Wired `src/App.tsx` with a responsive 256px sidebar, real-time detection sensitivity sliders, date-window recalculation, quick-upload header action, and light/dark mode toggle.

## Phase 12: Reporting & Data Export Pipeline
- **Objective:** Enable immediate offline sharing and downstream analysis of all findings.
- **Key Deliverables:**
  - Implemented `src/engine/reports.ts` to generate downloadable Markdown executive reports (`today_insights_executive_report.md`) and CSV exports for analysed rows, product summaries, filtered evidence, consumer impacts, alerts, and audit logs.

## Phase 13: Documentation, Verification & Build Hardening
- **Objective:** Document the platform cleanly and verify type safety and production bundling.
- **Key Deliverables:**
  - Authored `README.md` with concise project documentation and embedded dashboard preview (`public/assets/.IBM/Screenshot_2026-12-05_080858_ff460b2b.png`).
  - Verified full TypeScript compliance (`npm run lint` / `tsc --noEmit`) and clean production build output (`npm run build`).
