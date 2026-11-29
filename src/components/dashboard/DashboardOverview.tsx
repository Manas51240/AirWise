import { useState } from 'react';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  WeatherResponse,
} from '../../types/airwise';
import { CitySearchInput } from '../CitySearchInput';
import { LiveTelemetryCard } from '../LiveTelemetryCard';
import { AirQualityForecastChart } from '../charts/AirQualityForecastChart';

interface DashboardOverviewProps {
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  preferredScale: AqiScale;
  loading: boolean;
  error: string;
  onSelectLocation: (loc: SelectedLocation) => void;
  onRefresh: () => void;
}

export function DashboardOverview({
  location,
  airQuality,
  weather,
  preferredScale,
  loading,
  error,
  onSelectLocation,
  onRefresh,
}: DashboardOverviewProps) {
  const [metricMode, setMetricMode] = useState<'aqi' | 'pm25'>('aqi');

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <CitySearchInput
          selectedLocation={location}
          onSelectLocation={onSelectLocation}
        />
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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              24-Hour Local Air Quality Trend
            </h3>
            <p className="text-xs text-slate-600">
              Spot midday clean-air windows to ventilate rooms or run essential errands.
            </p>
          </div>

          <div
            role="group"
            aria-label="Forecast chart metric"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setMetricMode('aqi')}
              aria-pressed={metricMode === 'aqi'}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                metricMode === 'aqi' ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-700'
              }`}
            >
              {preferredScale === 'european_aqi' ? 'EU AQI' : 'US AQI'}
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('pm25')}
              aria-pressed={metricMode === 'pm25'}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                metricMode === 'pm25' ? 'bg-white text-teal-900 shadow-xs' : 'text-slate-700'
              }`}
            >
              PM2.5 (µg/m³)
            </button>
          </div>
        </div>

        <div className="mt-4">
          <AirQualityForecastChart
            hourly={airQuality?.hourly ?? []}
            scale={preferredScale}
            metricMode={metricMode}
            timezone={location.timezone}
          />
        </div>
      </section>
    </div>
  );
}
