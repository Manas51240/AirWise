import { Info, Wind } from 'lucide-react';
import { DIY_CORSI_ROSENTHAL_STEPS } from '../../data/airwiseData';
import type { AirQualityResponse, FilterMaintenanceState, UserProfile } from '../../types/airwise';
import { CostTierBadge } from '../SeverityBadge';
import { FilterMaintenanceTracker } from './FilterMaintenanceTracker';

interface IndoorAirModuleProps {
  airQuality: AirQualityResponse | null;
  profile: UserProfile | null;
  filterState: FilterMaintenanceState;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
}

/**
 * Displays cost-tiered indoor air quality hacks, ventilation verdicts,
 * evidence-based myth checks, and the local filter lifespan tracker.
 */
export function IndoorAirModule({
  airQuality,
  profile,
  filterState,
  onSaveFilterState,
}: IndoorAirModuleProps) {
  const usAqi = airQuality?.usAqi.value ?? null;
  const pm25 = airQuality?.pollutants.pm25.value ?? null;
  const outdoorHigh = (usAqi !== null && usAqi >= 101) || (pm25 !== null && pm25 >= 35.5);
  const outdoorSevere = (usAqi !== null && usAqi >= 151) || (pm25 !== null && pm25 >= 55.5);

  const bestWindow = (() => {
    if (!airQuality || airQuality.hourly.length === 0) return null;
    const valid = airQuality.hourly.filter((h) => h.pm25 !== null);
    if (valid.length === 0) return null;
    const best = [...valid].sort((a, b) => (a.pm25 ?? 9999) - (b.pm25 ?? 9999))[0];
    return `${best.localTimeLabel} (${best.localDateLabel}, est. PM2.5 ${best.pm25} µg/m³)`;
  })();

  const verdictStyle = !airQuality
    ? 'border-slate-200 bg-slate-50 text-slate-800'
    : outdoorSevere
      ? 'border-rose-300 bg-rose-50 text-rose-950'
      : outdoorHigh
        ? 'border-amber-300 bg-amber-50 text-amber-950'
        : 'border-emerald-300 bg-emerald-50 text-emerald-950';

  const verdictTitle = !airQuality
    ? 'Ventilation Verdict: Waiting for live outdoor data'
    : outdoorSevere
      ? 'Keep Windows Sealed — Severe Outdoor Smog'
      : outdoorHigh
        ? 'Limit Window Opening — Elevated Outdoor Particulates'
        : 'Natural Cross-Ventilation Recommended';

  const verdictBody = !airQuality
    ? 'Refresh telemetry before opening windows for prolonged airing.'
    : outdoorHigh
      ? `Avoid continuous open windows while outdoor PM2.5 is elevated.${
          bestWindow ? ` Cleanest local 24h airing window: ${bestWindow}.` : ''
        }`
      : 'Outdoor conditions allow 20–30 minutes of cross-ventilation to flush indoor CO2 and cooking fumes.';

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
          Cost-Tiered Indoor Air Quality Playbook
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-900">Indoor Air Hacks for Any Budget</h2>

        <div
          className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-xs ${verdictStyle}`}
        >
          <Wind className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">{verdictTitle}</p>
            <p className="mt-1">{verdictBody}</p>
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
                <li>
                  • Keep solid-fuel smoke strictly vented outside; avoid indoor charcoal/wood.
                </li>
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
              <li>
                • Set split/central AC to <strong>recirculate</strong> (closed fresh-air intake).
              </li>
              <li>• Prioritize bedrooms where families spend 7–9 continuous hours overnight.</li>
            </ul>
          </article>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-800" aria-hidden="true" />
          <p>
            <strong>Evidence check (Plants vs. Filters):</strong> Controlled indoor air studies show
            potted houseplants do <em>not</em> remove fine PM2.5 fast enough to protect health
            during winter smog. Source control + mechanical MERV-13/HEPA filtration provide real
            particulate reduction.
          </p>
        </div>
      </section>

      <FilterMaintenanceTracker filterState={filterState} onSaveFilterState={onSaveFilterState} />
    </div>
  );
}
