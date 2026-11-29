import type { SelectedLocation } from '../../src/types/airwise.js';
import { CACHE_TTLS_MS } from '../config/constants.js';
import { TtlCache } from '../utils/cache.js';
import { fetchJsonWithTimeout, sanitizeText, sanitizeTimezone } from '../utils/validation.js';

interface OpenMeteoGeoResult {
  name?: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
}

interface OpenMeteoGeoResponse {
  results?: OpenMeteoGeoResult[];
}

const geocodeCache = new TtlCache<SelectedLocation[]>(300);

export async function searchLocations(rawQuery: string): Promise<SelectedLocation[]> {
  const query = sanitizeText(rawQuery, 80);
  if (query.length < 2) return [];

  const cacheKey = query.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query
  )}&count=8&language=en&format=json`;

  const payload = await fetchJsonWithTimeout<OpenMeteoGeoResponse>(url);
  const results: SelectedLocation[] = (payload.results ?? [])
    .filter(
      (item): item is OpenMeteoGeoResult & { name: string; latitude: number; longitude: number } =>
        typeof item.name === 'string' &&
        typeof item.latitude === 'number' &&
        typeof item.longitude === 'number'
    )
    .map((item) => ({
      name: item.name,
      admin1: item.admin1,
      country: item.country || 'Unknown',
      countryCode: (item.country_code || '').toUpperCase(),
      latitude: Math.round(item.latitude * 10000) / 10000,
      longitude: Math.round(item.longitude * 10000) / 10000,
      timezone: sanitizeTimezone(item.timezone),
    }));

  geocodeCache.set(cacheKey, results, CACHE_TTLS_MS.GEOCODING);
  return results;
}
