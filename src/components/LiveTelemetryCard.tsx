import { RefreshCw, Thermometer, Droplets, Wind, AlertCircle } from 'lucide-react';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  WeatherResponse,
} from '../types/airwise';
import { SeverityBadge } from './SeverityBadge';

interface LiveTelemetryCardProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  preferredScale: AqiScale;
  loading: boolean;
  error: string;
  onRefresh: () => void;
}

export function LiveTelemetryCard({
  location,
  airQuality,
  weather,
  preferredScale,
  loading,
  error,
  onRefresh,
}: LiveTelemetryCardProps) {
  const activeReading =
    preferredScale === 'european_aqi' ? airQuality?.europeanAqi : airQuality?.usAqi;

  return (
    <section
      aria-label="Live air quality and weather telemetry"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
            Live Environmental Telemetry ({location.timezone})
          </p>
          <h2 className="mt-0.5 text-xl font-bold text-slate-900">
            {location.name}
            {location.admin1 ? `, ${location.admin1}` : ''} · {location.country}
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Data'}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">
            {activeReading?.scaleName ?? 'Active AQI Index'}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-3xl font-extrabold text-slate-900">
              {activeReading?.value ?? '—'}
            </span>
            <span className="text-xs text-slate-600">
              / {activeReading?.maxScaleLabel ?? '0–500'}
            </span>
          </div>
          <div className="mt-2">
            <SeverityBadge
              severity={activeReading?.severity ?? 'unknown'}
              label={activeReading?.category ?? 'Unavailable'}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">Fine Particulates (PM2.5)</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900">
            {airQuality?.pollutants.pm25.value ?? '—'}{' '}
            <span className="text-xs font-normal text-slate-600">µg/m³</span>
          </p>
          <p className="mt-1 text-xs text-slate-600">
            PM10:{' '}
            <span className="tabular-nums font-semibold">
              {airQuality?.pollutants.pm10.value ?? '—'}
            </span>{' '}
            µg/m³ · NO₂:{' '}
            <span className="tabular-nums font-semibold">
              {airQuality?.pollutants.no2.value ?? '—'}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">Weather &amp; Dispersion</p>
          <div className="mt-2 space-y-1 text-xs text-slate-800">
            <p className="flex items-center gap-1.5 font-semibold">
              <Thermometer className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span className="tabular-nums">{weather?.temperatureC ?? '—'}°C</span> ·{' '}
              <span>{weather?.weatherCondition ?? 'Unavailable'}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Wind className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Wind:{' '}
              <span className="tabular-nums font-semibold">
                {weather?.windSpeedKmh ?? '—'} km/h
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <Droplets className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Humidity:{' '}
              <span className="tabular-nums font-semibold">
                {weather?.relativeHumidityPct ?? '—'}%
              </span>
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-medium text-slate-600">Thermal Inversion Risk</p>
          <p className="mt-2 text-lg font-bold capitalize text-slate-900">
            {weather?.inversionRisk ?? 'unknown'}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {weather?.inversionRisk === 'high'
              ? 'Calm wind + cool moist air traps smog near ground level.'
              : weather?.inversionRisk === 'moderate'
                ? 'Light wind slows pollutant dispersion during peak hours.'
                : 'Wind movement helps dilute surface emissions.'}
          </p>
        </div>
      </div>

      {location.countryCode === 'IN' && (
        <p className="mt-3 text-xs text-slate-600">
          <strong>Scale transparency:</strong> Displaying modeled Open-Meteo{' '}
          {preferredScale === 'european_aqi' ? 'European AQI' : 'US EPA AQI'}, not official India
          CPCB National AQI.
        </p>
      )}
    </section>
  );
}
