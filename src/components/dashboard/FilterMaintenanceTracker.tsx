import { useState, type FormEvent } from 'react';
import { CheckCircle2, Fan, Wrench } from 'lucide-react';
import type { FilterMaintenanceState } from '../../types/airwise';

interface FilterMaintenanceTrackerProps {
  filterState: FilterMaintenanceState;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
}

/**
 * Tracks rated vs. usage-adjusted HEPA or MERV-13 DIY filter lifespan locally.
 */
export function FilterMaintenanceTracker({
  filterState,
  onSaveFilterState,
}: FilterMaintenanceTrackerProps) {
  const [modelLabel, setModelLabel] = useState(filterState.modelLabel);
  const [installedDate, setInstalledDate] = useState(filterState.installedDate);
  const [lifespanDays, setLifespanDays] = useState(String(filterState.lifespanDays));
  const [dailyHours, setDailyHours] = useState(String(filterState.dailyHours));
  const [savedMsg, setSavedMsg] = useState('');
  const [nowMs] = useState(() => Date.now());

  const installedMs = Date.parse(filterState.installedDate);
  const daysElapsed = Number.isFinite(installedMs)
    ? Math.max(0, Math.floor((nowMs - installedMs) / (24 * 60 * 60 * 1000)))
    : 0;
  const usageFactor = Math.max(0.5, filterState.dailyHours / 12);
  const effectiveElapsedDays = Math.round(daysElapsed * usageFactor);
  const remainingDays = Math.max(0, filterState.lifespanDays - effectiveElapsedDays);
  const percentUsed = Math.min(
    100,
    Math.round((effectiveElapsedDays / Math.max(1, filterState.lifespanDays)) * 100)
  );

  const handleSaveFilter = (e: FormEvent) => {
    e.preventDefault();
    const parsedDays = Math.max(30, Math.min(730, Number(lifespanDays) || 180));
    const parsedHours = Math.max(1, Math.min(24, Number(dailyHours) || 10));
    onSaveFilterState({
      hasPurifier: true,
      modelLabel: modelLabel.trim() || 'Room Air Cleaner / DIY Box-Fan Filter',
      installedDate: installedDate || new Date().toISOString().slice(0, 10),
      lifespanDays: parsedDays,
      dailyHours: parsedHours,
    });
    setSavedMsg('Filter maintenance reminder saved locally.');
    window.setTimeout(() => setSavedMsg(''), 3000);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Fan className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h3 className="text-base font-bold text-slate-900">
            HEPA / MERV-13 Filter Maintenance Tracker
          </h3>
        </div>
        <span className="tabular-nums text-xs font-semibold text-slate-700">
          Est. remaining life: {remainingDays} days ({percentUsed}% used)
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Estimated filter lifespan used"
        aria-valuenow={percentUsed}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full ${percentUsed >= 85 ? 'bg-rose-600' : 'bg-teal-700'}`}
          style={{ width: `${percentUsed}%` }}
        />
      </div>

      <form onSubmit={handleSaveFilter} className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label htmlFor="filter-model" className="block text-xs font-semibold text-slate-700">
            Purifier / DIY Filter Name
          </label>
          <input
            id="filter-model"
            type="text"
            value={modelLabel}
            onChange={(e) => setModelLabel(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="filter-installed" className="block text-xs font-semibold text-slate-700">
            Installed Date
          </label>
          <input
            id="filter-installed"
            type="date"
            value={installedDate}
            onChange={(e) => setInstalledDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="filter-hours" className="block text-xs font-semibold text-slate-700">
            Daily Run Hours
          </label>
          <input
            id="filter-hours"
            type="number"
            min={1}
            max={24}
            value={dailyHours}
            onChange={(e) => setDailyHours(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="filter-lifespan" className="block text-xs font-semibold text-slate-700">
            Rated Filter Days
          </label>
          <input
            id="filter-lifespan"
            type="number"
            min={30}
            max={730}
            value={lifespanDays}
            onChange={(e) => setLifespanDays(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex items-end sm:col-span-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save Filter Schedule</span>
          </button>
        </div>
      </form>

      {savedMsg && (
        <p
          role="status"
          className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>{savedMsg}</span>
        </p>
      )}
    </section>
  );
}
