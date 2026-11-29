import { Trash2, Award, PlusCircle } from 'lucide-react';
import type { ImpactRecord } from '../../types/airwise';
import { ImpactProgressChart, type DailyImpactDatum } from '../charts/ImpactProgressChart';

interface EnvironmentalImpactModuleProps {
  records: ImpactRecord[];
  onLogImpact: (record: ImpactRecord) => void;
  onClearHistory: () => void;
}

const QUICK_ACTIONS = [
  {
    label: 'Used metro/bus instead of solo car (10 km)',
    co2AvoidedKg: 1.3,
    actionType: 'commute_shift' as const,
  },
  {
    label: 'Shared school-run carpool with neighbors (8 km)',
    co2AvoidedKg: 0.82,
    actionType: 'community_action' as const,
  },
  {
    label: 'Composted yard leaves instead of open burning (5 kg)',
    co2AvoidedKg: 0.45,
    actionType: 'community_action' as const,
  },
];

export function EnvironmentalImpactModule({
  records,
  onLogImpact,
  onClearHistory,
}: EnvironmentalImpactModuleProps) {
  const totalCo2 = Math.round(
    records.reduce((acc, item) => acc + item.co2AvoidedKg, 0) * 100
  ) / 100;

  const today = new Date();
  const last7Days: DailyImpactDatum[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    const iso = dt.toISOString().slice(0, 10);
    const daySum = records
      .filter((r) => r.dateIso === iso)
      .reduce((acc, r) => acc + r.co2AvoidedKg, 0);
    last7Days.push({
      dayLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      co2AvoidedKg: Math.round(daySum * 100) / 100,
    });
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Estimated Household Sustainability Ledger
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">
              Your Direct Impact Tracker
            </h2>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-right">
            <p className="text-[11px] font-semibold uppercase text-teal-900">
              Cumulative Est. CO₂e Avoided
            </p>
            <p className="tabular-nums text-2xl font-extrabold text-teal-900">
              {totalCo2} kg
            </p>
          </div>
        </div>

        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Quick-Log Today&apos;s Low-Emission Choices
          </h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((qa) => (
              <button
                key={qa.label}
                type="button"
                onClick={() =>
                  onLogImpact({
                    id: `quick-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    dateIso: new Date().toISOString().slice(0, 10),
                    actionType: qa.actionType,
                    label: qa.label,
                    co2AvoidedKg: qa.co2AvoidedKg,
                    measurementType: 'estimated',
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-teal-50 hover:border-teal-400"
              >
                <PlusCircle className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>{qa.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <ImpactProgressChart data={last7Days} />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900">
              Logged Choices ({records.length})
            </h3>
          </div>
          {records.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Log</span>
            </button>
          )}
        </div>

        {records.length === 0 ? (
          <p className="mt-3 text-xs text-slate-600">
            No actions logged yet. Log a commute trip, community action, or quick choice above to
            track your household impact locally.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200 text-xs">
            {records.slice(0, 15).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="text-slate-600">
                    {item.dateIso} · {item.measurementType}
                  </p>
                </div>
                <span className="tabular-nums font-bold text-emerald-800">
                  +{item.co2AvoidedKg} kg CO₂e
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
