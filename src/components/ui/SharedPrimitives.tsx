import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { EventCategory, SeverityLevel } from '../../types/analytics';

export function KpiMetric({
  label,
  value,
  subtext,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  subtext: string;
  tone?: 'neutral' | 'danger' | 'warning' | 'positive';
}) {
  const accentText =
    tone === 'danger'
      ? 'text-rose-600 dark:text-rose-400'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'positive'
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-slate-900 dark:text-slate-100';

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${accentText}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtext}</div>
    </div>
  );
}

export function SeverityLabel({ severity }: { severity: SeverityLevel }) {
  if (severity === 'HIGH_RISK') {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        High Risk
      </span>
    );
  }
  if (severity === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Warning
      </span>
    );
  }
  if (severity === 'REQUIRES_VERIFICATION') {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Verify
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400">
      <Info className="h-3.5 w-3.5 shrink-0" />
      Informational
    </span>
  );
}

export function formatEventLabel(cat: EventCategory): { text: string; toneClass: string } {
  switch (cat) {
    case EventCategory.SHRINKFLATION_PRICE_UNCHANGED:
      return { text: 'Shrinkflation (Price Flat)', toneClass: 'text-rose-600 dark:text-rose-400' };
    case EventCategory.SHRINKFLATION_AND_PRICE_INCREASE:
      return { text: 'Shrinkflation + Price Hike', toneClass: 'text-rose-700 dark:text-rose-400' };
    case EventCategory.PRICE_INCREASE_ONLY:
      return { text: 'Overt Price Hike', toneClass: 'text-amber-600 dark:text-amber-400' };
    case EventCategory.PACKAGE_REDUCTION_NO_UNIT_INCREASE:
      return { text: 'Pack Reduced (Unit Flat)', toneClass: 'text-slate-600 dark:text-slate-400' };
    case EventCategory.QUANTITY_INCREASE:
      return { text: 'Pack Size Increase', toneClass: 'text-emerald-600 dark:text-emerald-400' };
    case EventCategory.PRICE_DECREASE:
      return { text: 'Price Reduction', toneClass: 'text-emerald-600 dark:text-emerald-400' };
    case EventCategory.REQUIRES_REVIEW:
      return { text: 'Requires Review', toneClass: 'text-indigo-600 dark:text-indigo-400' };
    case EventCategory.INSUFFICIENT_DATA:
      return { text: 'Baseline', toneClass: 'text-slate-400 dark:text-slate-500' };
    default:
      return { text: 'No Material Change', toneClass: 'text-slate-500 dark:text-slate-400' };
  }
}

export function EmptyNotice({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
      <CheckCircle2 className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500" />
      <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{message}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
