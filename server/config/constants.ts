import type { CommuteEmissionFactors } from '../../src/types/airwise.js';

export const CACHE_TTLS_MS = {
  AIR_QUALITY: 10 * 60 * 1000,
  WEATHER: 10 * 60 * 1000,
  GEOCODING: 60 * 60 * 1000,
} as const;

export const UPSTREAM_TIMEOUT_MS = 8000;

export const DATA_INTEGRITY_BOUNDS = {
  MAX_DATA_AGE_MS: 90 * 60 * 1000,
  MAX_FUTURE_SKEW_MS: 30 * 60 * 1000,
  MAX_AQ_WEATHER_DRIFT_MS: 6 * 60 * 60 * 1000,
  AQI_MIN: 0,
  AQI_MAX: 500,
  PM25_MAX: 2000,
  PM10_MAX: 3000,
  NO2_MAX: 2000,
  O3_MAX: 1500,
  CO_MAX: 100000,
  TEMP_MIN_C: -80,
  TEMP_MAX_C: 60,
  WIND_MAX_KMH: 250,
} as const;

/**
 * DEFRA / UK DESNZ & IEA passenger transport emission averages (g CO2e / passenger-km).
 */
export const DEFAULT_EMISSION_FACTORS: CommuteEmissionFactors = {
  private_vehicle: 171,
  carpool: 68,
  public_transit: 41,
  cycling: 0,
  walking: 0,
};

/**
 * Conservative tailpipe PM2.5 emission factor for urban passenger cars (g PM2.5 / vehicle-km),
 * combining exhaust and non-exhaust brake/tire wear averages (EMEP/EEA).
 */
export const CAR_PM25_G_PER_KM = 0.028;

/**
 * Conservative residential open leaf/biomass burning PM2.5 factor (g PM2.5 / kg dry biomass),
 * based on EPA AP-42 / IPCC open-burning ranges.
 */
export const BIOMASS_OPEN_BURN_PM25_G_PER_KG = 8.5;

export const AQI_OUTDOOR_EXERCISE_CUTOFF = {
  US_AQI: 101,
  PM25: 35.5,
} as const;
