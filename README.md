# Today_Insights

**Today_Insights** is a retail pricing intelligence and hidden-inflation analytics platform that detects **shrinkflation**, tracks **unit-price inflation**, benchmarks **brands and stores**, quantifies **consumer financial impact**, and generates **time-series forecasts** from raw retail datasets.

---

## Dashboard Preview

![Today_Insights Executive Overview Dashboard](public/assets/.IBM/Screenshot_2026-12-05_080858_ff460b2b.png)

---

## Key Capabilities

| Module | What It Delivers |
|---|---|
| **Executive Overview** | KPI summary strip, monthly/quarterly shrinkflation & unit-price trend chart, transition classification breakdown, and deterministic explainable findings. |
| **Shrinkflation & Products** | Per-SKU timeline charts (unit price, net package quantity, shelf price) paired with a filterable transition evidence ledger and CSV export. |
| **Brands & Stores** | Brand inflation rankings, category quantile distributions (`Q25` / `Median` / `Q75` / `Max`), cheapest-retailer finder, and same-month cross-store price spread analysis. |
| **Consumer Impact** | Theoretical equivalent-quantity cost analysis showing how much more consumers pay for the original package size after shrinkflation or price hikes. |
| **Forecasts & Alerts** | Chronological holdout-validated forecasting (`Holt ETS`, `SMA-3`, `Naive`) with 95% confidence bands, MAD Z-score & IQR anomaly detection, and severity-ranked alerts. |
| **Data Pipeline & Reports** | Drag-and-drop ingestion, automatic fuzzy column mapping with manual overrides, transformation audit log, and one-click Markdown & CSV report exports. |

---

## Supported Data Formats & Schema

Today_Insights accepts **CSV**, **TSV**, **JSON**, and **Excel (`.xlsx` / `.xls`)** files and automatically maps columns, normalizes currency symbols (`₹`, `$`, `€`, `£`), standardizes units (`kg` → `g`, `L` → `ml`, `pcs` → `count`), and normalizes date formats.

| Field | Requirement | Accepted Column Examples |
|---|---|---|
| **Product Name** | Required | `product_name`, `Product Name`, `item`, `description` |
| **Observation Date** | Required | `observation_date`, `Date`, `month`, `period` |
| **Net Quantity** | Required | `net_quantity`, `Pack Size`, `Current_Qty`, `weight`, `qty` |
| **Selling Price** | Required | `selling_price_inr`, `Selling_Price`, `Price`, `mrp` |
| **Brand / Category / Store / Unit** | Optional | `brand_name`, `category`, `store_name`, `Retailer`, `quantity_unit` |

Three benchmark datasets are included in `public/data/` for immediate evaluation:
- `today_insights_retail_sample.csv` (720 rows across 10+ SKUs and 4 stores)
- `today_insights_fmcg_sample.csv` (240 baseline-vs-current FMCG transitions)
- `today_insights_messy_sample.csv` (293 messy rows with currency formatting, unit aliases, and missing cells)

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Parsing & Exports:** PapaParse (CSV/TSV), SheetJS (`xlsx`), Markdown & CSV report generators
- **Analytics Engine:** Client-side TypeScript pipeline (`src/engine/`) for cleaning, unit-price normalization, shrinkflation classification, statistical anomaly detection, and forecasting

```text
├── public/
│   ├── assets/.IBM/             # Dashboard preview asset
│   └── data/                    # Built-in sample datasets
├── src/
│   ├── components/
│   │   ├── charts/              # Interactive SVG charts
│   │   ├── ui/                  # Reusable KPI & table primitives
│   │   └── views/               # 6 workspace views
│   ├── engine/                  # Parser, mapper, pipeline, intelligence, forecasting, reports
│   └── types/                   # Domain TypeScript interfaces
├── index.html
└── package.json
```

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (http://localhost:3000)
npm run dev

# 3. Type-check and build for production
npm run lint
npm run build
```
