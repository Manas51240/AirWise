import type { InversionRisk, WeatherResponse } from '../../src/types/airwise.js';
import { CACHE_TTLS_MS } from '../config/constants.js';
import { TtlCache } from '../utils/cache.js';
import { fetchJsonWithTimeout, sanitizeTimezone } from '../utils/validation.js';

interface OpenMeteoWeatherRaw {
  current?: {
    time?: string;
    temperature_2m?: number | null;
    relative_humidity_2m?: number | null;
    wind_speed_10m?: number | null;
    weather_code?: number | null;
  };
}

const weatherCache = new TtlCache<WeatherResponse>(200);

const WMO_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export function mapWmoWeatherCode(code: number | null): string {
  if (code === null || !Number.isFinite(code)) return 'Weather condition unavailable';
  return WMO_LABELS[code] ?? `Weather code ${code}`;
}

export function computeThermalInversionRisk(params: {
  temperatureC: number | null;
  relativeHumidityPct: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
}): InversionRisk {
  const { temperatureC, relativeHumidityPct, windSpeedKmh, weatherCode } = params;
  if (windSpeedKmh === null && temperatureC === null) return 'unknown';

  const calmWind = windSpeedKmh !== null && windSpeedKmh < 7;
  const veryCalmWind = windSpeedKmh !== null && windSpeedKmh < 4.5;
  const coolAir = temperatureC !== null && temperatureC <= 18;
  const highHumidityOrFog =
    (relativeHumidityPct !== null && relativeHumidityPct >= 75) ||
    weatherCode === 45 ||
    weatherCode === 48;

  if (veryCalmWind && coolAir && highHumidityOrFog) return 'high';
  if (calmWind && (coolAir || highHumidityOrFog)) return 'moderate';
  return 'low';
}

function normalizeObservedIso(rawTime: string | undefined): string | null {
  if (!rawTime) return null;
  const iso = rawTime.endsWith('Z') ? rawTime : `${rawTime}:00Z`.replace(':00:00Z', ':00Z');
  return Number.isFinite(Date.parse(iso)) ? iso : null;
}

export async function fetchWeather(
  lat: number,
  lon: number,
  options: { timezone?: string; bypassCache?: boolean } = {}
): Promise<WeatherResponse> {
  const timezone = sanitizeTimezone(options.timezone);
  const cacheKey = `wx:${lat.toFixed(3)}:${lon.toFixed(3)}:${timezone}`;

  if (!options.bypassCache) {
    const cached = weatherCache.get(cacheKey);
    if (cached) return { ...cached, cached: true };
  }

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=GMT`;

  const raw = await fetchJsonWithTimeout<OpenMeteoWeatherRaw>(url);
  const temperatureC =
    typeof raw.current?.temperature_2m === 'number'
      ? Math.round(raw.current.temperature_2m * 10) / 10
      : null;
  const relativeHumidityPct =
    typeof raw.current?.relative_humidity_2m === 'number'
      ? Math.round(raw.current.relative_humidity_2m)
      : null;
  const windSpeedKmh =
    typeof raw.current?.wind_speed_10m === 'number'
      ? Math.round(raw.current.wind_speed_10m * 10) / 10
      : null;
  const weatherCode =
    typeof raw.current?.weather_code === 'number' ? raw.current.weather_code : null;

  const response: WeatherResponse = {
    provider: 'Open-Meteo Weather API',
    fetchedAt: new Date().toISOString(),
    observedAt: normalizeObservedIso(raw.current?.time),
    timezone,
    cached: false,
    latitude: lat,
    longitude: lon,
    temperatureC,
    relativeHumidityPct,
    windSpeedKmh,
    weatherCode,
    weatherCondition: mapWmoWeatherCode(weatherCode),
    inversionRisk: computeThermalInversionRisk({
      temperatureC,
      relativeHumidityPct,
      windSpeedKmh,
      weatherCode,
    }),
  };

  weatherCache.set(cacheKey, response, CACHE_TTLS_MS.WEATHER);
  return response;
}

export function getCachedWeather(
  lat: number,
  lon: number,
  timezone = 'UTC'
): WeatherResponse | null {
  const tz = sanitizeTimezone(timezone);
  return weatherCache.get(`wx:${lat.toFixed(3)}:${lon.toFixed(3)}:${tz}`);
}
