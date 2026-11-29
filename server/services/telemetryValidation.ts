import type {
  AirQualityResponse,
  DataValidationSummary,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { DATA_INTEGRITY_BOUNDS } from '../config/constants.js';

function isInRange(val: number | null | undefined, min: number, max: number): boolean {
  if (val === null || val === undefined) return true;
  return Number.isFinite(val) && val >= min && val <= max;
}

/**
 * Validates air-quality telemetry against physical plausibility bounds,
 * observation freshness (<= 90 min), and future clock skew (<= 30 min).
 */
export function validateEnvironmentalInputs(
  airQuality: AirQualityResponse | null,
  nowMs = Date.now()
): {
  status: DataValidationSummary['airQualityStatus'];
  reliable: boolean;
  reason?: string;
  warnings: string[];
} {
  if (!airQuality) {
    return {
      status: 'unavailable',
      reliable: false,
      reason: 'Live air-quality telemetry is unavailable for this location.',
      warnings: ['No air-quality snapshot available.'],
    };
  }

  const boundsValid =
    isInRange(
      airQuality.usAqi.value,
      DATA_INTEGRITY_BOUNDS.AQI_MIN,
      DATA_INTEGRITY_BOUNDS.AQI_MAX
    ) &&
    isInRange(
      airQuality.europeanAqi.value,
      DATA_INTEGRITY_BOUNDS.AQI_MIN,
      DATA_INTEGRITY_BOUNDS.AQI_MAX
    ) &&
    isInRange(airQuality.pollutants.pm25.value, 0, DATA_INTEGRITY_BOUNDS.PM25_MAX) &&
    isInRange(airQuality.pollutants.pm10.value, 0, DATA_INTEGRITY_BOUNDS.PM10_MAX) &&
    isInRange(airQuality.pollutants.no2.value, 0, DATA_INTEGRITY_BOUNDS.NO2_MAX) &&
    isInRange(airQuality.pollutants.ozone.value, 0, DATA_INTEGRITY_BOUNDS.O3_MAX) &&
    isInRange(airQuality.pollutants.co.value, 0, DATA_INTEGRITY_BOUNDS.CO_MAX);

  if (!boundsValid) {
    return {
      status: 'invalid',
      reliable: false,
      reason: 'Air-quality readings failed physical plausibility bounds checks.',
      warnings: ['Out-of-range pollutant or AQI values detected; guidance blocked for safety.'],
    };
  }

  const observedMs = airQuality.observedAt ? Date.parse(airQuality.observedAt) : NaN;
  if (!Number.isFinite(observedMs)) {
    return {
      status: 'stale',
      reliable: false,
      reason: 'Observation timestamp is missing or unparseable.',
      warnings: ['Missing observation timestamp.'],
    };
  }

  if (observedMs - nowMs > DATA_INTEGRITY_BOUNDS.MAX_FUTURE_SKEW_MS) {
    return {
      status: 'invalid',
      reliable: false,
      reason: 'Air-quality observation timestamp is unexpectedly far in the future.',
      warnings: ['Future-skewed timestamp (>30 min) rejected.'],
    };
  }

  if (airQuality.stale || nowMs - observedMs > DATA_INTEGRITY_BOUNDS.MAX_DATA_AGE_MS) {
    return {
      status: 'stale',
      reliable: false,
      reason: 'Air-quality telemetry is older than 90 minutes. Refresh live data before acting.',
      warnings: ['Observation age exceeds 90-minute freshness threshold.'],
    };
  }

  const hasCoreMetric =
    airQuality.usAqi.value !== null ||
    airQuality.europeanAqi.value !== null ||
    airQuality.pollutants.pm25.value !== null ||
    airQuality.pollutants.pm10.value !== null;

  if (!hasCoreMetric) {
    return {
      status: 'invalid',
      reliable: false,
      reason: 'Both headline AQI indices and particulate readings (PM2.5/PM10) are missing.',
      warnings: ['Insufficient pollutant channels to classify air quality safely.'],
    };
  }

  if (airQuality.missingFields.length > 0) {
    return {
      status: 'partial',
      reliable: true,
      warnings: [`Partial telemetry: missing ${airQuality.missingFields.join(', ')}.`],
    };
  }

  return { status: 'valid', reliable: true, warnings: [] };
}

const SNOW_WMO_CODES = new Set([71, 73, 75, 77, 85, 86]);
const FREEZING_PRECIP_CODES = new Set([56, 57, 66, 67]);

/**
 * Verifies meteorological bounds and checks for physical contradictions
 * (e.g., snow codes at warm temperatures or >6h timestamp drift from AQ readings).
 */
export function evaluateWeatherConsistency(
  weather: WeatherResponse | null,
  airQuality: AirQualityResponse | null
): {
  status: DataValidationSummary['weatherStatus'];
  warnings: string[];
} {
  if (!weather) {
    return {
      status: 'unavailable',
      warnings: ['Weather telemetry unavailable; dispersion modifiers omitted.'],
    };
  }

  const boundsValid =
    isInRange(
      weather.temperatureC,
      DATA_INTEGRITY_BOUNDS.TEMP_MIN_C,
      DATA_INTEGRITY_BOUNDS.TEMP_MAX_C
    ) &&
    isInRange(weather.relativeHumidityPct, 0, 100) &&
    isInRange(weather.windSpeedKmh, 0, DATA_INTEGRITY_BOUNDS.WIND_MAX_KMH);

  if (!boundsValid) {
    return {
      status: 'invalid',
      warnings: ['Weather metrics failed physical bounds; weather modifiers omitted.'],
    };
  }

  const code = weather.weatherCode;
  const temp = weather.temperatureC;

  if (code !== null && SNOW_WMO_CODES.has(code) && temp !== null && temp > 12) {
    return {
      status: 'conflicting',
      warnings: [`Conflicting weather: snow code (${code}) reported at ${temp}°C.`],
    };
  }

  if (code !== null && FREEZING_PRECIP_CODES.has(code) && temp !== null && temp > 10) {
    return {
      status: 'conflicting',
      warnings: [`Conflicting weather: freezing precipitation code (${code}) at ${temp}°C.`],
    };
  }

  if (code === 0 && /(storm|rain|fog|snow)/i.test(weather.weatherCondition)) {
    return {
      status: 'conflicting',
      warnings: ['Conflicting weather: clear sky code disagrees with condition label.'],
    };
  }

  if (weather.observedAt && airQuality?.observedAt) {
    const wxMs = Date.parse(weather.observedAt);
    const aqMs = Date.parse(airQuality.observedAt);
    if (
      Number.isFinite(wxMs) &&
      Number.isFinite(aqMs) &&
      Math.abs(wxMs - aqMs) > DATA_INTEGRITY_BOUNDS.MAX_AQ_WEATHER_DRIFT_MS
    ) {
      return {
        status: 'conflicting',
        warnings: [
          'Weather and air-quality timestamps differ by >6 hours; weather modifiers omitted.',
        ],
      };
    }
  }

  return { status: 'valid', warnings: [] };
}
