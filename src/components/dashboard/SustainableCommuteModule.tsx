import { useEffect, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  PlusCircle,
  Car,
  Bus,
  Bike,
  Footprints,
  Users,
} from 'lucide-react';
import { calculateCommute } from '../../services/apiClient';
import type {
  AirQualityResponse,
  CommuteCalculationResponse,
  CommuteMethod,
  ImpactRecord,
  UserProfile,
} from '../../types/airwise';

interface SustainableCommuteModuleProps {
  airQuality: AirQualityResponse | null;
  profile: UserProfile | null;
  onLogImpact: (record: ImpactRecord) => void;
}

const MODE_ICONS: Record<Exclude<CommuteMethod, 'remote'>, typeof Car> = {
  private_vehicle: Car,
  carpool: Users,
  public_transit: Bus,
  cycling: Bike,
  walking: Footprints,
};

export function SustainableCommuteModule({
  airQuality,
  profile,
  onLogImpact,
}: SustainableCommuteModuleProps) {
  const [distanceKm, setDistanceKm] = useState<number>(
    profile?.commuteDistanceKm && profile.commuteDistanceKm > 0 ? profile.commuteDistanceKm : 8
  );
  const [roundTrip, setRoundTrip] = useState(true);
  const [result, setResult] = useState<CommuteCalculationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loggedMsg, setLoggedMsg] = useState('');

  useEffect(() => {
    let active = true;
    calculateCommute({
      distanceKm: Math.max(0.5, Math.min(250, distanceKm || 1)),
      roundTrip,
      usAqi: airQuality?.usAqi.value ?? null,
      pm25: airQuality?.pollutants.pm25.value ?? null,
    })
      .then((res) => {
        if (active) {
          setError('');
          setResult(res);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to calculate commute.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [distanceKm, roundTrip, airQuality]);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
          Exposure-Safe Commute Planner
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-900">
          Compare Travel Modes &amp; Personal Emissions
        </h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="commute-distance"
              className="block text-xs font-semibold text-slate-700"
            >
              One-Way Distance (km)
            </label>
            <input
              id="commute-distance"
              type="number"
              min={0.5}
              max={250}
              step={0.5}
              value={distanceKm}
              onChange={(e) => setDistanceKm(Number(e.target.value) || 0.5)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-end">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-800">
              <input
                type="checkbox"
                checked={roundTrip}
                onChange={(e) => setRoundTrip(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-700"
              />
              <span>Include return trip (round-trip)</span>
            </label>
          </div>
        </div>

        {result && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
              result.aqiGuardrailTriggered
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-emerald-300 bg-emerald-50 text-emerald-950'
            }`}
          >
            {result.aqiGuardrailTriggered ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{result.aqiGuardrailMessage}</span>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {error}
          </p>
        )}

        {loggedMsg && (
          <p
            role="status"
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{loggedMsg}</span>
          </p>
        )}

        {loading && !result ? (
          <p className="mt-4 text-xs text-slate-600">Calculating commute impact...</p>
        ) : result ? (
          <div className="mt-5 space-y-3">
            {result.options.map((opt) => {
              const Icon = MODE_ICONS[opt.method];
              return (
                <div
                  key={opt.method}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                    opt.recommended
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <span className="text-sm font-bold text-slate-900">{opt.label}</span>
                      {opt.recommended && (
                        <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                          Recommended
                        </span>
                      )}
                      {!opt.outdoorSuitable && (
                        <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-900">
                          Paused by AQI Guardrail
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{opt.suitabilityNote}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-right text-xs">
                      <p className="tabular-nums font-bold text-slate-900">
                        {opt.tripEmissionsKg} kg CO₂e
                      </p>
                      <p className="tabular-nums text-emerald-800">
                        Saves {opt.co2AvoidedVsCarKg} kg vs car
                      </p>
                    </div>

                    {opt.method !== 'private_vehicle' && (
                      <button
                        type="button"
                        disabled={!opt.outdoorSuitable}
                        onClick={() => {
                          if (!opt.outdoorSuitable) return;
                          onLogImpact({
                            id: `commute-${Date.now()}`,
                            dateIso: new Date().toISOString().slice(0, 10),
                            actionType: 'commute_shift',
                            label: `${opt.label} (${opt.tripDistanceKm} km)`,
                            co2AvoidedKg: opt.co2AvoidedVsCarKg,
                            distanceKm: opt.tripDistanceKm,
                            mode: opt.method,
                            measurementType: 'estimated',
                          });
                          setLoggedMsg(
                            `Logged ${opt.label}: est. ${opt.co2AvoidedVsCarKg} kg CO₂e avoided.`
                          );
                          window.setTimeout(() => setLoggedMsg(''), 3500);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                      >
                        <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Log Trip</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <p className="text-xs text-slate-600">{result.measurementNote}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
