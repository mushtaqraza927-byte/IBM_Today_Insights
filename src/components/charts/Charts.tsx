import React, { useState } from 'react';
import { ForecastPoint, TrendPoint } from '../../types/analytics';

/* ─────────────────────────────────────────────────────────────────────────────
 * 1. Monthly Trend Combo Chart (Bars: Shrinkflation Events, Line: Avg UP %)
 * ────────────────────────────────────────────────────────────────────────────*/
export function TrendComboChart({
  data,
  height = 260,
}: {
  data: TrendPoint[];
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No timeline observations available.
      </div>
    );
  }

  const W = 720;
  const H = height;
  const pad = { top: 20, right: 44, bottom: 36, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxEvents = Math.max(1, ...data.map((d) => d.shrinkflationEvents));
  const upVals = data
    .map((d) => d.avgUnitPriceChangePct)
    .filter((v): v is number => v !== null);
  const minUp = Math.min(0, ...(upVals.length ? upVals : [0]));
  const maxUp = Math.max(5, ...(upVals.length ? upVals : [5]));
  const upSpan = Math.max(1, maxUp - minUp);

  const barStep = plotW / data.length;
  const barW = Math.max(4, Math.min(26, barStep * 0.56));

  const xAt = (i: number) => pad.left + (i + 0.5) * barStep;
  const yUpAt = (val: number) => pad.top + plotH - ((val - minUp) / upSpan) * plotH;
  const yBarH = (events: number) => (events / maxEvents) * (plotH * 0.65);

  // Build line segments broken across gap months
  const segments: string[] = [];
  let currentSeg = '';
  data.forEach((d, i) => {
    if (d.isGap || d.avgUnitPriceChangePct === null) {
      if (currentSeg) {
        segments.push(currentSeg);
        currentSeg = '';
      }
      return;
    }
    const x = xAt(i);
    const y = yUpAt(d.avgUnitPriceChangePct);
    currentSeg += currentSeg ? ` L ${x.toFixed(1)} ${y.toFixed(1)}` : `M ${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  if (currentSeg) segments.push(currentSeg);

  const zeroY = yUpAt(0);
  const labelStride = Math.max(1, Math.ceil(data.length / 8));
  const active = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-rose-600/80" />
            Shrinkflation Events
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 bg-blue-600 dark:bg-blue-400" />
            Avg Unit-Price Change (%)
          </span>
        </div>
        {active && (
          <div className="font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums">
            {active.period} ·{' '}
            {active.isGap ? (
              'Gap (no observations)'
            ) : (
              <>
                {active.shrinkflationEvents} shrinkflation ·{' '}
                {active.avgUnitPriceChangePct !== null
                  ? `${active.avgUnitPriceChangePct >= 0 ? '+' : ''}${active.avgUnitPriceChangePct.toFixed(1)}% avg`
                  : 'N/A'}
              </>
            )}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full overflow-visible select-none"
        role="img"
        aria-label="Monthly shrinkflation events and average unit-price change trend"
      >
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = minUp + t * upSpan;
          const y = yUpAt(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
              >
                {val >= 0 ? `+${val.toFixed(0)}%` : `${val.toFixed(0)}%`}
              </text>
            </g>
          );
        })}

        {/* Zero baseline */}
        {minUp < 0 && maxUp > 0 && (
          <line
            x1={pad.left}
            x2={W - pad.right}
            y1={zeroY}
            y2={zeroY}
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {/* Bars */}
        {data.map((d, i) => {
          const bh = yBarH(d.shrinkflationEvents);
          const bx = xAt(i) - barW / 2;
          const by = pad.top + plotH - bh;
          const isHovered = hoverIdx === i;
          return (
            <g key={d.period}>
              {d.isGap && (
                <rect
                  x={xAt(i) - barStep * 0.4}
                  y={pad.top}
                  width={barStep * 0.8}
                  height={plotH}
                  className="fill-slate-100/70 dark:fill-slate-800/30"
                />
              )}
              {d.shrinkflationEvents > 0 && (
                <rect
                  x={bx}
                  y={by}
                  width={barW}
                  height={bh}
                  rx={2}
                  className={
                    isHovered
                      ? 'fill-rose-600 dark:fill-rose-500'
                      : 'fill-rose-500/75 dark:fill-rose-500/70'
                  }
                />
              )}
            </g>
          );
        })}

        {/* Line */}
        {segments.map((pathD, idx) => (
          <path
            key={idx}
            d={pathD}
            fill="none"
            className="stroke-blue-600 dark:stroke-blue-400"
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {/* Points + X labels + Hover zones */}
        {data.map((d, i) => {
          const cx = xAt(i);
          const cy =
            !d.isGap && d.avgUnitPriceChangePct !== null ? yUpAt(d.avgUnitPriceChangePct) : null;
          return (
            <g key={`pt-${d.period}`}>
              {cy !== null && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={hoverIdx === i ? 4.5 : 3}
                  className="fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-slate-900"
                  strokeWidth="1.5"
                />
              )}
              {i % labelStride === 0 && (
                <text
                  x={cx}
                  y={H - 12}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[10px] dark:fill-slate-400"
                >
                  {d.period}
                </text>
              )}
              <rect
                x={pad.left + i * barStep}
                y={pad.top}
                width={barStep}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}

        {/* Right axis label for events */}
        <text
          x={W - pad.right + 8}
          y={pad.top + 8}
          className="fill-rose-600 font-mono text-[10px] dark:fill-rose-400"
        >
          {maxEvents} ev
        </text>
        <text
          x={W - pad.right + 8}
          y={pad.top + plotH}
          className="fill-slate-400 font-mono text-[10px]"
        >
          0 ev
        </text>
      </svg>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 2. Horizontal Comparison Bar List (Crisp, tabular, clickable)
 * ────────────────────────────────────────────────────────────────────────────*/
export interface BarItem {
  label: string;
  sublabel?: string;
  value: number;
  displayValue: string;
  tone?: 'danger' | 'warning' | 'neutral' | 'positive';
}

export function HorizontalBarList({
  items,
  onSelect,
}: {
  items: BarItem[];
  onSelect?: (label: string) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No records available for comparison.
      </div>
    );
  }

  const maxAbs = Math.max(1, ...items.map((it) => Math.abs(it.value)));

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = Math.min(100, (Math.abs(item.value) / maxAbs) * 100);
        const barColor =
          item.tone === 'danger'
            ? 'bg-rose-600 dark:bg-rose-500'
            : item.tone === 'warning'
              ? 'bg-amber-500 dark:bg-amber-400'
              : item.tone === 'positive'
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : 'bg-blue-600 dark:bg-blue-500';

        const Wrapper = onSelect ? 'button' : 'div';
        return (
          <Wrapper
            key={`${item.label}-${item.sublabel ?? ''}`}
            type={onSelect ? 'button' : undefined}
            onClick={onSelect ? () => onSelect(item.label) : undefined}
            className={`block w-full text-left ${
              onSelect
                ? 'rounded-md p-1.5 -mx-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 focus-visible:outline-2 focus-visible:outline-blue-600'
                : ''
            }`}
          >
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <div className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                {item.label}
                {item.sublabel && (
                  <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                    {item.sublabel}
                  </span>
                )}
              </div>
              <span className="shrink-0 font-mono text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                {item.displayValue}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                style={{ width: `${Math.max(3, pct)}%` }}
              />
            </div>
          </Wrapper>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 3. Product Line Chart (with shrinkflation markers)
 * ────────────────────────────────────────────────────────────────────────────*/
export interface SeriesPoint {
  label: string;
  value: number;
  highlight?: 'shrinkflation' | 'hike' | 'normal';
  note?: string;
}

export function SimpleLineChart({
  points,
  unitPrefix = '₹',
  unitSuffix = '',
  strokeClass = 'stroke-blue-600 dark:stroke-blue-400',
  height = 200,
}: {
  points: SeriesPoint[];
  unitPrefix?: string;
  unitSuffix?: string;
  strokeClass?: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        No observations for selected product.
      </div>
    );
  }

  const W = 540;
  const H = height;
  const pad = { top: 18, right: 20, bottom: 30, left: 52 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const vals = points.map((p) => p.value);
  const rawMin = Math.min(...vals);
  const rawMax = Math.max(...vals);
  const span = Math.max(0.01, rawMax - rawMin);
  const minV = Math.max(0, rawMin - span * 0.12);
  const maxV = rawMax + span * 0.12;
  const vSpan = Math.max(0.01, maxV - minV);

  const xAt = (i: number) =>
    points.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (points.length - 1)) * plotW;
  const yAt = (v: number) => pad.top + plotH - ((v - minV) / vSpan) * plotH;

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.value).toFixed(1)}`)
    .join(' ');

  const stride = Math.max(1, Math.ceil(points.length / 6));
  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="w-full">
      <div className="mb-1.5 flex h-5 items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>
          {active ? (
            <span className="font-mono text-slate-800 dark:text-slate-100 tabular-nums">
              {active.label} · {unitPrefix}
              {active.value.toFixed(2)}
              {unitSuffix}
              {active.highlight === 'shrinkflation' ? ' · Shrinkflation' : ''}
            </span>
          ) : (
            'Hover points to inspect values'
          )}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible select-none">
        {[0, 0.33, 0.66, 1].map((t) => {
          const val = minV + t * vSpan;
          const y = yAt(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
              >
                {unitPrefix}
                {val >= 100 ? val.toFixed(0) : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={pathD} fill="none" className={strokeClass} strokeWidth="2.2" strokeLinejoin="round" />

        {points.map((p, i) => {
          const cx = xAt(i);
          const cy = yAt(p.value);
          const fillClass =
            p.highlight === 'shrinkflation'
              ? 'fill-rose-600 dark:fill-rose-500'
              : p.highlight === 'hike'
                ? 'fill-amber-500 dark:fill-amber-400'
                : 'fill-blue-600 dark:fill-blue-400';

          return (
            <g key={`${p.label}-${i}`}>
              <circle
                cx={cx}
                cy={cy}
                r={hoverIdx === i ? 5 : p.highlight === 'shrinkflation' ? 4.5 : 3}
                className={`${fillClass} stroke-white dark:stroke-slate-900`}
                strokeWidth="1.5"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
              {i % stride === 0 && (
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[10px] dark:fill-slate-500"
                >
                  {p.label.slice(0, 7)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 4. Forecast Chart (Actual + Predicted + 95% Confidence Band)
 * ────────────────────────────────────────────────────────────────────────────*/
export function ForecastChart({
  series,
  unitPriceBasis,
  height = 240,
}: {
  series: ForecastPoint[];
  unitPriceBasis: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length === 0) return null;

  const W = 680;
  const H = height;
  const pad = { top: 20, right: 24, bottom: 32, left: 54 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const allVals: number[] = [];
  for (const pt of series) {
    if (pt.actual !== null) allVals.push(pt.actual);
    if (pt.predicted !== null) allVals.push(pt.predicted);
    if (pt.lowerBound !== null) allVals.push(pt.lowerBound);
    if (pt.upperBound !== null) allVals.push(pt.upperBound);
  }
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(0.5, rawMax - rawMin);
  const minV = Math.max(0, rawMin - span * 0.12);
  const maxV = rawMax + span * 0.12;
  const vSpan = Math.max(0.5, maxV - minV);

  const xAt = (i: number) =>
    series.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (series.length - 1)) * plotW;
  const yAt = (v: number) => pad.top + plotH - ((v - minV) / vSpan) * plotH;

  const actualPts = series
    .map((p, i) => (p.actual !== null ? { i, v: p.actual } : null))
    .filter((p): p is { i: number; v: number } => p !== null);

  const predPts = series
    .map((p, i) => (p.predicted !== null ? { i, v: p.predicted } : null))
    .filter((p): p is { i: number; v: number } => p !== null);

  const bandPts = series
    .map((p, i) =>
      p.lowerBound !== null && p.upperBound !== null ? { i, lo: p.lowerBound, hi: p.upperBound } : null
    )
    .filter((p): p is { i: number; lo: number; hi: number } => p !== null);

  const actualPath = actualPts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(p.i).toFixed(1)} ${yAt(p.v).toFixed(1)}`)
    .join(' ');

  const predPath = predPts
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(p.i).toFixed(1)} ${yAt(p.v).toFixed(1)}`)
    .join(' ');

  let bandPath = '';
  if (bandPts.length > 0 && predPts.length > 0) {
    const bridgeIdx = predPts[0].i;
    const bridgeVal = predPts[0].v;
    const upper = [
      `M ${xAt(bridgeIdx).toFixed(1)} ${yAt(bridgeVal).toFixed(1)}`,
      ...bandPts.map((b) => `L ${xAt(b.i).toFixed(1)} ${yAt(b.hi).toFixed(1)}`),
    ].join(' ');
    const lower = [
      ...bandPts
        .slice()
        .reverse()
        .map((b) => `L ${xAt(b.i).toFixed(1)} ${yAt(b.lo).toFixed(1)}`),
      `L ${xAt(bridgeIdx).toFixed(1)} ${yAt(bridgeVal).toFixed(1)} Z`,
    ].join(' ');
    bandPath = `${upper} ${lower}`;
  }

  const stride = Math.max(1, Math.ceil(series.length / 7));
  const active = hoverIdx !== null ? series[hoverIdx] : null;

  return (
    <div className="w-full">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 bg-slate-800 dark:bg-slate-200" />
            Historical Actual ({unitPriceBasis})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-blue-600 dark:border-blue-400" />
            [PREDICTION] Forecast + 95% CI
          </span>
        </div>
        {active && (
          <div className="font-mono text-xs text-slate-800 dark:text-slate-100 tabular-nums">
            {active.period} ·{' '}
            {active.isPrediction && active.predicted !== null
              ? `[PREDICTION] ₹${active.predicted.toFixed(2)} (CI ₹${active.lowerBound?.toFixed(2)}–₹${active.upperBound?.toFixed(2)})`
              : active.actual !== null
                ? `Actual ₹${active.actual.toFixed(2)}`
                : ''}
          </div>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible select-none">
        {[0, 0.33, 0.66, 1].map((t) => {
          const val = minV + t * vSpan;
          const y = yAt(val);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                ₹{val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {bandPath && <path d={bandPath} className="fill-blue-500/15 dark:fill-blue-400/15" />}

        {actualPath && (
          <path
            d={actualPath}
            fill="none"
            className="stroke-slate-800 dark:stroke-slate-200"
            strokeWidth="2.25"
            strokeLinejoin="round"
          />
        )}

        {predPath && (
          <path
            d={predPath}
            fill="none"
            className="stroke-blue-600 dark:stroke-blue-400"
            strokeWidth="2.25"
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
        )}

        {series.map((pt, i) => {
          const cx = xAt(i);
          const v = pt.isPrediction ? pt.predicted : pt.actual;
          const cy = v !== null ? yAt(v) : null;
          return (
            <g key={pt.period}>
              {cy !== null && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={hoverIdx === i ? 4.5 : 3}
                  className={
                    pt.isPrediction
                      ? 'fill-blue-600 stroke-white dark:fill-blue-400 dark:stroke-slate-900'
                      : 'fill-slate-800 stroke-white dark:fill-slate-200 dark:stroke-slate-900'
                  }
                  strokeWidth="1.5"
                />
              )}
              {i % stride === 0 && (
                <text
                  x={cx}
                  y={H - 10}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {pt.period}
                </text>
              )}
              <rect
                x={cx - plotW / (series.length * 2)}
                y={pad.top}
                width={plotW / series.length}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 5. Donut Distribution Chart
 * ────────────────────────────────────────────────────────────────────────────*/
export interface DonutSlice {
  label: string;
  value: number;
  colorClass: string;
  strokeHex: string;
}

export function DonutBreakdownChart({ slices }: { slices: DonutSlice[] }) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  if (total === 0) {
    return (
      <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
        No categorized transitions available.
      </div>
    );
  }

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          {slices.map((slice) => {
            const frac = slice.value / total;
            const dash = frac * circumference;
            const offset = -cumulative * circumference;
            cumulative += frac;
            return (
              <circle
                key={slice.label}
                cx="70"
                cy="70"
                r={radius}
                fill="transparent"
                stroke={slice.strokeHex}
                strokeWidth="18"
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {total.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Events</span>
        </div>
      </div>

      <div className="w-full space-y-2">
        {slices.map((slice) => {
          const pct = ((slice.value / total) * 100).toFixed(1);
          return (
            <div key={slice.label} className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <span className={`inline-block h-2.5 w-2.5 rounded-xs ${slice.colorClass}`} />
                {slice.label}
              </span>
              <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                {slice.value.toLocaleString()} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
