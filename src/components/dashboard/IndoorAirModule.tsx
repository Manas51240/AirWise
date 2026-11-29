import { useState, type FormEvent } from 'react';
import { Fan, Wind, Info, CheckCircle2, Wrench } from 'lucide-react';
import { DIY_CORSI_ROSENTHAL_STEPS } from '../../data/airwiseData';
import type {
  AirQualityResponse,
  FilterMaintenanceState,
  UserProfile,
} from '../../types/airwise';
import { CostTierBadge } from '../SeverityBadge';

interface IndoorAirModuleProps {
  airQuality: AirQualityResponse | null;
  profile: UserProfile | null;
  filterState: FilterMaintenanceState;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
}

export function IndoorAirModule({
  airQuality,
  profile,
  filterState,
  onSaveFilterState,
}: IndoorAirModuleProps) {
  const [modelLabel, setModelLabel] = useState(filterState.modelLabel);
  const [installedDate, setInstalledDate] = useState(filterState.installedDate);
  const [lifespanDays, setLifespanDays] = useState(String(filterState.lifespanDays));
  const [dailyHours, setDailyHours] = useState(String(filterState.dailyHours));
  const [savedMsg, setSavedMsg] = useState('');
  const [nowMs] = useState(() => Date.now());

  const usAqi = airQuality?.usAqi.value ?? null;
  const pm25 = airQuality?.pollutants.pm25.value ?? null;
  const outdoorHigh =
    (usAqi !== null && usAqi >= 101) || (pm25 !== null && pm25 >= 35.5);
  const outdoorSevere =
    (usAqi !== null && usAqi >= 151) || (pm25 !== null && pm25 >= 55.5);

  const bestWindow = (() => {
    if (!airQuality || airQuality.hourly.length === 0) return null;
    const valid = airQuality.hourly.filter((h) => h.pm25 !== null);
    if (valid.length === 0) return null;
    const best = [...valid].sort((a, b) => (a.pm25 ?? 9999) - (b.pm25 ?? 9999))[0];
    return `${best.localTimeLabel} (${best.localDateLabel}, est. PM2.5 ${best.pm25} µg/m³)`;
  })();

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
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
          Cost-Tiered Indoor Air Quality Playbook
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-900">
          Indoor Air Hacks for Any Budget
        </h2>

        <div
          className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-xs ${
            !airQuality
              ? 'border-slate-200 bg-slate-50 text-slate-800'
              : outdoorSevere
              ? 'border-rose-300 bg-rose-50 text-rose-950'
              : outdoorHigh
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-emerald-300 bg-emerald-50 text-emerald-950'
          }`}
        >
          <Wind className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">
              {!airQuality
                ? 'Ventilation Verdict: Waiting for live outdoor data'
                : outdoorSevere
                ? 'Keep Windows Sealed — Severe Outdoor Smog'
                : outdoorHigh
                ? 'Limit Window Opening — Elevated Outdoor Particulates'
                : 'Natural Cross-Ventilation Recommended'}
            </p>
            <p className="mt-1">
              {!airQuality
                ? 'Refresh telemetry before opening windows for prolonged airing.'
                : outdoorHigh
                ? `Avoid continuous open windows while outdoor PM2.5 is elevated.${
                    bestWindow ? ` Cleanest local 24h airing window: ${bestWindow}.` : ''
                  }`
                : 'Outdoor conditions allow 20–30 minutes of cross-ventilation to flush indoor CO2 and cooking fumes.'}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <CostTierBadge tier="free" />
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              Source Control &amp; Wet Cleaning
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
              <li>• Wet-mop floors daily instead of dry sweeping (prevents dust resuspension).</li>
              <li>• Cover pots, run kitchen exhaust, and eliminate incense or candles.</li>
              <li>• Block leaky door/window gaps with rolled damp towels during peak haze.</li>
              {profile?.heatingCookingFuel === 'mixed_solid_fuel' && (
                <li>• Keep solid-fuel smoke strictly vented outside; avoid indoor charcoal/wood.</li>
              )}
            </ul>
          </article>

          <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <CostTierBadge tier="low_cost_diy" />
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              DIY Corsi-Rosenthal Box-Fan Filter
            </h3>
            <ol className="mt-2 space-y-1.5 text-xs text-slate-700">
              {DIY_CORSI_ROSENTHAL_STEPS.map((step, i) => (
                <li key={i}>
                  <span className="font-semibold">{i + 1}.</span> {step}
                </li>
              ))}
            </ol>
          </article>

          <article className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <CostTierBadge tier="equipment" />
            <h3 className="mt-2 text-sm font-bold text-slate-900">
              Mechanical HEPA &amp; AC Recirculation
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
              <li>• Choose True HEPA (H13) matched to room CADR; skip ionizers that emit ozone.</li>
              <li>• Set split/central AC to <strong>recirculate</strong> (closed fresh-air intake).</li>
              <li>• Prioritize bedrooms where families spend 7–9 continuous hours overnight.</li>
            </ul>
          </article>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" aria-hidden="true" />
          <p>
            <strong>Evidence check (Plants vs. Filters):</strong> Controlled indoor air studies show
            potted houseplants do <em>not</em> remove fine PM2.5 fast enough to protect health during
            winter smog. Source control + mechanical MERV-13/HEPA filtration provide real particulate reduction.
          </p>
        </div>
      </section>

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
            className={`h-full rounded-full ${
              percentUsed >= 85 ? 'bg-rose-600' : 'bg-teal-700'
            }`}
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
          <p role="status" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{savedMsg}</span>
          </p>
        )}
      </section>
    </div>
  );
}
