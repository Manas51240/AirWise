import { useEffect, useState } from 'react';
import { Users, Copy, Check, Share2, Leaf, PlusCircle } from 'lucide-react';
import { estimateCommunityImpact } from '../../services/apiClient';
import type {
  AirQualityResponse,
  CommunityEstimateResponse,
  ImpactRecord,
  SelectedLocation,
} from '../../types/airwise';

interface CommunityHubModuleProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  onLogImpact: (record: ImpactRecord) => void;
}

export function CommunityHubModule({ location, airQuality, onLogImpact }: CommunityHubModuleProps) {
  const [households, setHouseholds] = useState(12);
  const [avgKm, setAvgKm] = useState(6);
  const [carpoolDays, setCarpoolDays] = useState(4);
  const [avoidedBurnKg, setAvoidedBurnKg] = useState(25);
  const [estimate, setEstimate] = useState<CommunityEstimateResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [loggedMsg, setLoggedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    estimateCommunityImpact({
      participatingHouseholds: households,
      avgCommuteDistanceKm: avgKm,
      schoolCarpoolDaysPerWeek: carpoolDays,
      cleanBurnAvoidedKgPerWeek: avoidedBurnKg,
      locationName: location.name,
      usAqi: airQuality?.usAqi.value ?? null,
    })
      .then((res) => {
        if (active) {
          setError('');
          setEstimate(res);
        }
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Unable to estimate community impact.');
      });

    return () => {
      active = false;
    };
  }, [households, avgKm, carpoolDays, avoidedBurnKg, location.name, airQuality]);

  const handleCopyBulletin = async () => {
    if (!estimate) return;
    try {
      await navigator.clipboard.writeText(estimate.bulletinText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleShareBulletin = async () => {
    if (!estimate) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `AirWise Clean-Air Bulletin — ${location.name}`,
          text: estimate.bulletinText,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    await handleCopyBulletin();
  };

  const handleLogNoBurnPledge = () => {
    if (!estimate) return;
    const personalShareCo2 =
      Math.round((estimate.weeklyCo2AvoidedKg / estimate.participatingHouseholds) * 100) / 100;
    onLogImpact({
      id: `community-${Date.now()}`,
      dateIso: new Date().toISOString().slice(0, 10),
      actionType: 'community_action',
      label: `Community Carpool & No-Burn Share (${location.name})`,
      co2AvoidedKg: personalShareCo2,
      measurementType: 'estimated',
    });
    setLoggedMsg(`Logged household share (~${personalShareCo2} kg CO₂e/week estimated).`);
    window.setTimeout(() => setLoggedMsg(''), 3500);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
            Community Action &amp; Neighborhood Impact Modeler
          </p>
        </div>
        <h2 className="mt-1 text-xl font-bold text-slate-900">
          Multiply Clean-Air Choices Across Your Block or School
        </h2>
        <p className="mt-1 text-xs text-slate-600 max-w-2xl">
          Model collective neighborhood savings from school/work carpooling and eliminating open
          leaf/waste burning, then share a plain-language Clean-Air Bulletin with your community
          group.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="comm-households" className="block text-xs font-semibold text-slate-700">
              Participating Households
            </label>
            <input
              id="comm-households"
              type="number"
              min={2}
              max={500}
              value={households}
              onChange={(e) =>
                setHouseholds(Math.max(2, Math.min(500, Number(e.target.value) || 2)))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="comm-distance" className="block text-xs font-semibold text-slate-700">
              Avg One-Way Trip (km)
            </label>
            <input
              id="comm-distance"
              type="number"
              min={0.5}
              max={100}
              step={0.5}
              value={avgKm}
              onChange={(e) => setAvgKm(Math.max(0.5, Math.min(100, Number(e.target.value) || 1)))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="comm-days" className="block text-xs font-semibold text-slate-700">
              Carpool Days / Week
            </label>
            <input
              id="comm-days"
              type="number"
              min={0}
              max={7}
              value={carpoolDays}
              onChange={(e) =>
                setCarpoolDays(Math.max(0, Math.min(7, Number(e.target.value) || 0)))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="comm-burn" className="block text-xs font-semibold text-slate-700">
              Open Leaf/Waste Burn Avoided (kg/wk)
            </label>
            <input
              id="comm-burn"
              type="number"
              min={0}
              max={500}
              value={avoidedBurnKg}
              onChange={(e) =>
                setAvoidedBurnKg(Math.max(0, Math.min(500, Number(e.target.value) || 0)))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {error}
          </p>
        )}

        {estimate && (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-600">Solo Car Trips Avoided</p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-slate-900">
                  {estimate.weeklyCarTripsAvoided}
                  <span className="text-xs font-normal text-slate-600"> / week</span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-600">Est. CO₂e Avoided</p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-teal-800">
                  {estimate.weeklyCo2AvoidedKg} kg
                  <span className="text-xs font-normal text-slate-600"> / week</span>
                </p>
                <p className="tabular-nums text-[11px] text-slate-600">
                  ~{estimate.monthlyCo2AvoidedKg} kg/month
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-600">Est. Local PM2.5 Prevented</p>
                <p className="tabular-nums mt-1 text-2xl font-extrabold text-emerald-800">
                  {estimate.totalEstimatedPm25AvoidedG} g
                  <span className="text-xs font-normal text-slate-600"> / week</span>
                </p>
                <p className="tabular-nums text-[11px] text-slate-600">
                  Tailpipe {estimate.weeklyLocalTailpipePm25AvoidedG}g + No-burn{' '}
                  {estimate.weeklyBiomassPm25AvoidedG}g
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-xl border border-teal-200 bg-teal-50 p-4">
                <p className="text-xs font-semibold text-teal-950">Log Your Household Share</p>
                <button
                  type="button"
                  onClick={handleLogNoBurnPledge}
                  className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log Community Action</span>
                </button>
              </div>
            </div>

            {loggedMsg && (
              <p role="status" className="mt-3 text-xs font-semibold text-emerald-800">
                {loggedMsg}
              </p>
            )}

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Shareable Neighborhood Clean-Air Bulletin
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBulletin}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copied ? 'Copied!' : 'Copy Bulletin'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShareBulletin}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-sans text-xs leading-relaxed text-slate-800">
                {estimate.bulletinText}
              </pre>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-slate-600">
                <Leaf className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                <span>{estimate.methodologyNote}</span>
              </p>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
