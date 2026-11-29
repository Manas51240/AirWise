import type {
  AirQualityResponse,
  AqiReading,
  HourlyAirQualityPoint,
  SeverityLevel,
} from '../../src/types/airwise.js';
import { CACHE_TTLS_MS, DATA_INTEGRITY_BOUNDS } from '../config/constants.js';
import { TtlCache } from '../utils/cache.js';
import { formatLocalTimeLabel } from '../utils/timezone.js';
import { fetchJsonWithTimeout, sanitizeTimezone } from '../utils/validation.js';

interface OpenMeteoAirQualityRaw {
  latitude?: number;
  longitude?: number;
  current?: {
    time?: string;
    pm2_5?: number | null;
    pm10?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
    carbon_monoxide?: number | null;
    us_aqi?: number | null;
    european_aqi?: number | null;
  };
  hourly?: {
    time?: string[];
    pm2_5?: Array<number | null>;
    pm10?: Array<number | null>;
    us_aqi?: Array<number | null>;
    european_aqi?: Array<number | null>;
  };
}

export interface AirQualityProviderAdapter {
  readonly id: 'open-meteo' | 'cpcb-adapter-ready';
  readonly displayName: string;
  fetchAirQuality(
    lat: number,
    lon: number,
    options?: { countryCode?: string; timezone?: string; bypassCache?: boolean }
  ): Promise<AirQualityResponse>;
}

const aqCache = new TtlCache<AirQualityResponse>(200);

function roundNullable(val: unknown, decimals = 1): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) return null;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function interpretUsAqi(value: number | null): {
  category: string;
  severity: SeverityLevel;
} {
  if (value === null || !Number.isFinite(value)) {
    return { category: 'Unavailable', severity: 'unknown' };
  }
  if (value <= 50) return { category: 'Good', severity: 'good' };
  if (value <= 100) return { category: 'Moderate', severity: 'moderate' };
  if (value <= 150) return { category: 'Unhealthy for Sensitive Groups', severity: 'poor' };
  if (value <= 200) return { category: 'Unhealthy', severity: 'severe' };
  if (value <= 300) return { category: 'Very Unhealthy', severity: 'severe' };
  return { category: 'Hazardous', severity: 'severe' };
}

export function interpretEuropeanAqi(value: number | null): {
  category: string;
  severity: SeverityLevel;
} {
  if (value === null || !Number.isFinite(value)) {
    return { category: 'Unavailable', severity: 'unknown' };
  }
  if (value <= 20) return { category: 'Good', severity: 'good' };
  if (value <= 40) return { category: 'Fair', severity: 'moderate' };
  if (value <= 60) return { category: 'Moderate', severity: 'poor' };
  if (value <= 80) return { category: 'Poor', severity: 'severe' };
  if (value <= 100) return { category: 'Very Poor', severity: 'severe' };
  return { category: 'Extremely Poor', severity: 'severe' };
}

function buildHourlyForecast(
  raw: OpenMeteoAirQualityRaw,
  timezone: string,
  nowMs: number
): HourlyAirQualityPoint[] {
  const times = raw.hourly?.time ?? [];
  const points: HourlyAirQualityPoint[] = [];

  for (let i = 0; i < times.length; i += 1) {
    const rawTime = times[i];
    if (!rawTime) continue;
    const isoUtc = rawTime.endsWith('Z') ? rawTime : `${rawTime}:00Z`.replace(':00:00Z', ':00Z');
    const ts = Date.parse(isoUtc);
    if (!Number.isFinite(ts)) continue;
    // Keep current hour and upcoming 24 hours
    if (ts < nowMs - 60 * 60 * 1000) continue;

    const { localTimeLabel, localDateLabel } = formatLocalTimeLabel(isoUtc, timezone);
    points.push({
      timeIso: isoUtc,
      localTimeLabel,
      localDateLabel,
      usAqi: roundNullable(raw.hourly?.us_aqi?.[i], 0),
      europeanAqi: roundNullable(raw.hourly?.european_aqi?.[i], 0),
      pm25: roundNullable(raw.hourly?.pm2_5?.[i], 1),
      pm10: roundNullable(raw.hourly?.pm10?.[i], 1),
    });

    if (points.length >= 24) break;
  }

  return points;
}

function normalizeObservedIso(rawTime: string | undefined): string | null {
  if (!rawTime) return null;
  const iso = rawTime.endsWith('Z') ? rawTime : `${rawTime}:00Z`.replace(':00:00Z', ':00Z');
  return Number.isFinite(Date.parse(iso)) ? iso : null;
}

class OpenMeteoAirQualityProvider implements AirQualityProviderAdapter {
  readonly id = 'open-meteo' as const;
  readonly displayName = 'Open-Meteo Air Quality API';

  async fetchAirQuality(
    lat: number,
    lon: number,
    options: { countryCode?: string; timezone?: string; bypassCache?: boolean } = {}
  ): Promise<AirQualityResponse> {
    const timezone = sanitizeTimezone(options.timezone);
    const cacheKey = `aq:${lat.toFixed(3)}:${lon.toFixed(3)}:${timezone}`;

    if (!options.bypassCache) {
      const cached = aqCache.get(cacheKey);
      if (cached) {
        return { ...cached, cached: true };
      }
    }

    const url =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
      `&current=pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,us_aqi,european_aqi` +
      `&hourly=pm2_5,pm10,us_aqi,european_aqi&forecast_days=2&timezone=GMT`;

    const raw = await fetchJsonWithTimeout<OpenMeteoAirQualityRaw>(url);
    const nowMs = Date.now();
    const observedAt = normalizeObservedIso(raw.current?.time);
    const observedMs = observedAt ? Date.parse(observedAt) : NaN;
    const stale =
      !Number.isFinite(observedMs) ||
      nowMs - observedMs > DATA_INTEGRITY_BOUNDS.MAX_DATA_AGE_MS;

    const pm25 = roundNullable(raw.current?.pm2_5, 1);
    const pm10 = roundNullable(raw.current?.pm10, 1);
    const no2 = roundNullable(raw.current?.nitrogen_dioxide, 1);
    const ozone = roundNullable(raw.current?.ozone, 1);
    const co = roundNullable(raw.current?.carbon_monoxide, 0);
    const usAqiVal = roundNullable(raw.current?.us_aqi, 0);
    const euAqiVal = roundNullable(raw.current?.european_aqi, 0);

    const missingFields: string[] = [];
    if (pm25 === null) missingFields.push('PM2.5');
    if (pm10 === null) missingFields.push('PM10');
    if (no2 === null) missingFields.push('NO2');
    if (ozone === null) missingFields.push('O3');
    if (co === null) missingFields.push('CO');
    if (usAqiVal === null) missingFields.push('US AQI');
    if (euAqiVal === null) missingFields.push('European AQI');

    const usInterp = interpretUsAqi(usAqiVal);
    const euInterp = interpretEuropeanAqi(euAqiVal);

    const usAqi: AqiReading = {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: this.displayName,
      value: usAqiVal,
      category: usInterp.category,
      severity: usInterp.severity,
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    };

    const europeanAqi: AqiReading = {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: this.displayName,
      value: euAqiVal,
      category: euInterp.category,
      severity: euInterp.severity,
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    };

    const response: AirQualityResponse = {
      provider: this.displayName,
      providerAdapter: this.id,
      fetchedAt: new Date(nowMs).toISOString(),
      observedAt,
      timezone,
      cached: false,
      stale,
      latitude: lat,
      longitude: lon,
      usAqi,
      europeanAqi,
      pollutants: {
        pm25: { value: pm25, unit: 'µg/m³', label: 'PM2.5' },
        pm10: { value: pm10, unit: 'µg/m³', label: 'PM10' },
        no2: { value: no2, unit: 'µg/m³', label: 'NO2' },
        ozone: { value: ozone, unit: 'µg/m³', label: 'O3' },
        co: { value: co, unit: 'µg/m³', label: 'CO' },
      },
      hourly: buildHourlyForecast(raw, timezone, nowMs),
      missingFields,
    };

    aqCache.set(cacheKey, response, CACHE_TTLS_MS.AIR_QUALITY);
    return response;
  }
}

export const airQualityProvider: AirQualityProviderAdapter = new OpenMeteoAirQualityProvider();

/**
 * Allows routes/services to inspect cached server telemetry directly without trusting client-modified numbers.
 */
export function getCachedAirQuality(
  lat: number,
  lon: number,
  timezone = 'UTC'
): AirQualityResponse | null {
  const tz = sanitizeTimezone(timezone);
  return aqCache.get(`aq:${lat.toFixed(3)}:${lon.toFixed(3)}:${tz}`);
}
