import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import type { CostTier, SeverityLevel } from '../types/airwise';

export function SeverityBadge({ severity, label }: { severity: SeverityLevel; label: string }) {
  const styles: Record<SeverityLevel, string> = {
    good: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    moderate: 'bg-amber-50 text-amber-950 border-amber-300',
    poor: 'bg-orange-50 text-orange-950 border-orange-300',
    severe: 'bg-rose-50 text-rose-950 border-rose-300',
    unknown: 'bg-slate-100 text-slate-800 border-slate-300',
  };

  const Icon =
    severity === 'good'
      ? CheckCircle2
      : severity === 'moderate'
        ? AlertTriangle
        : severity === 'poor'
          ? ShieldAlert
          : severity === 'severe'
            ? AlertOctagon
            : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[severity]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function CostTierBadge({ tier }: { tier: CostTier }) {
  const meta: Record<CostTier, { label: string; classes: string }> = {
    free: {
      label: 'Zero-Cost Routine',
      classes: 'bg-teal-50 text-teal-900 border-teal-300',
    },
    low_cost_diy: {
      label: 'Low-Cost DIY',
      classes: 'bg-sky-50 text-sky-900 border-sky-300',
    },
    equipment: {
      label: 'Equipment / Upgrade',
      classes: 'bg-indigo-50 text-indigo-900 border-indigo-300',
    },
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta[tier].classes}`}
    >
      {meta[tier].label}
    </span>
  );
}
