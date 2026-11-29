import { ArrowRight, ShieldCheck, Users, Wind, Sparkles } from 'lucide-react';
import { WINTER_SMOG_CHALLENGES } from '../data/airwiseData';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  WeatherResponse,
} from '../types/airwise';
import { LiveTelemetryCard } from '../components/LiveTelemetryCard';

interface LandingPageProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  preferredScale: AqiScale;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onEnterWorkspace: (tab?: string) => void;
}

export function LandingPage({
  location,
  airQuality,
  weather,
  preferredScale,
  loading,
  error,
  onRefresh,
  onEnterWorkspace,
}: LandingPageProps) {
  return (
    <div className="space-y-10">
      <section className="rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-900 via-teal-800 to-slate-900 px-6 py-10 text-white shadow-sm sm:px-10">
        <div className="max-w-3xl space-y-4">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Wind className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Winter Smog &amp; Urban Air Pollution Defense</span>
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Clear, Personalized Clean-Air Plans for Families and Neighborhoods
          </h1>
          <p className="text-sm leading-relaxed text-teal-50 sm:text-base">
            AirWise Commons combines live Open-Meteo pollution and thermal-inversion telemetry with
            deterministic WHO/EPA safety rules, cost-tiered indoor air hacks, community carpool
            modeling, and rule-grounded Gemini explanations.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onEnterWorkspace('plan')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-teal-950 hover:bg-teal-50"
            >
              <span>Open Action Workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('community')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              <span>Community Hub</span>
            </button>
          </div>
        </div>
      </section>

      <LiveTelemetryCard
        location={location}
        airQuality={airQuality}
        weather={weather}
        preferredScale={preferredScale}
        loading={loading}
        error={error}
        onRefresh={onRefresh}
      />

      <section aria-label="Core winter smog challenges addressed">
        <h2 className="text-xl font-bold text-slate-900">
          Why Generic AQI Widgets Fail During Winter Smog
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WINTER_SMOG_CHALLENGES.map((card) => (
            <article
              key={card.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{card.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:grid-cols-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Safety-Locked AI</h3>
            <p className="mt-1 text-xs text-slate-600">
              Deterministic validation checks freshness and bounds first—Gemini explains verified
              plans without ever inventing AQI numbers.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Zero-Cost to HEPA Tiers</h3>
            <p className="mt-1 text-xs text-slate-600">
              Practical options for every income level, from midday airing windows and wet-mopping
              to DIY Corsi-Rosenthal box-fan filters.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Users className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">Community Multipliers</h3>
            <p className="mt-1 text-xs text-slate-600">
              Estimate collective CO₂e and PM2.5 savings across households and share clean-air
              bulletins in one click.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
