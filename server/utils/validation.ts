import type {
  AqiScale,
  BudgetTier,
  CommuteMethod,
  HeatingCookingFuel,
  IndoorFacility,
  OutdoorPreference,
  SelectedLocation,
  UserProfile,
  WorkArrangement,
} from '../../src/types/airwise.js';
import { UPSTREAM_TIMEOUT_MS } from '../config/constants.js';

const VALID_SCALES = new Set<AqiScale>(['us_aqi', 'european_aqi']);
const VALID_COMMUTES = new Set<CommuteMethod>([
  'private_vehicle',
  'carpool',
  'public_transit',
  'cycling',
  'walking',
  'remote',
]);
const VALID_WORK = new Set<WorkArrangement>(['on_site', 'hybrid', 'remote']);
const VALID_BUDGETS = new Set<BudgetTier>(['zero_cost_first', 'low_cost_diy', 'all_options']);
const VALID_FUELS = new Set<HeatingCookingFuel>([
  'electric_induction',
  'lpg_piped_gas',
  'mixed_solid_fuel',
]);
const VALID_FACILITIES = new Set<IndoorFacility>([
  'hepa_purifier',
  'diy_box_fan',
  'kitchen_exhaust',
  'ac_recirculation',
  'cross_ventilation',
]);
const VALID_OUTDOOR = new Set<OutdoorPreference>([
  'walking',
  'running_exercise',
  'school_commute',
  'playgrounds_parks',
]);

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    const isControl =
      code <= 0x1f ||
      code === 0x7f ||
      (code >= 0x200b && code <= 0x200d) ||
      code === 0xfeff;
    out += isControl ? ' ' : input[i];
  }
  return out;
}

/**
 * Strips ASCII control characters and invisible zero-width characters, trims, and caps length.
 */
export function sanitizeText(value: unknown, maxLength = 240): string {
  if (typeof value !== 'string') return '';
  return stripControlChars(value).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function isValidTimezone(tz: string): boolean {
  if (!tz) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function sanitizeTimezone(value: unknown): string {
  const cleaned = sanitizeText(value, 64);
  return isValidTimezone(cleaned) ? cleaned : 'UTC';
}

export function parseBoundedNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  if (typeof value === 'string' && value.trim() === '') return null;
  if (typeof value === 'boolean' || value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export function parseLatitude(value: unknown): number | null {
  return parseBoundedNumber(value, -90, 90);
}

export function parseLongitude(value: unknown): number | null {
  return parseBoundedNumber(value, -180, 180);
}

export function validateLocation(
  raw: unknown
): { location: SelectedLocation | null; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { location: null, errors: ['Location object is required.'] };
  }

  const obj = raw as Record<string, unknown>;
  const name = sanitizeText(obj.name, 80);
  const admin1 = sanitizeText(obj.admin1, 80) || undefined;
  const country = sanitizeText(obj.country, 80) || 'Unknown';
  const countryCode = sanitizeText(obj.countryCode, 6).toUpperCase();
  const latitude = parseLatitude(obj.latitude);
  const longitude = parseLongitude(obj.longitude);
  const timezone = sanitizeTimezone(obj.timezone);

  if (!name) errors.push('City name is required.');
  if (latitude === null) errors.push('Valid latitude (-90 to 90) is required.');
  if (longitude === null) errors.push('Valid longitude (-180 to 180) is required.');

  if (errors.length > 0 || latitude === null || longitude === null) {
    return { location: null, errors };
  }

  return {
    location: {
      name,
      admin1,
      country,
      countryCode,
      latitude,
      longitude,
      timezone,
    },
    errors: [],
  };
}

export function validateUserProfile(
  raw: unknown
): { profile: UserProfile | null; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') {
    return { profile: null, errors: ['Household profile object is required.'] };
  }

  const obj = raw as Record<string, unknown>;
  const locCheck = validateLocation(obj.location);
  errors.push(...locCheck.errors);

  const householdSize = parseBoundedNumber(obj.householdSize, 1, 20);
  if (householdSize === null || !Number.isInteger(householdSize)) {
    errors.push('Household size must be a whole number between 1 and 20.');
  }

  const commuteMethod = obj.commuteMethod as CommuteMethod;
  if (!VALID_COMMUTES.has(commuteMethod)) {
    errors.push('Invalid primary commute mode.');
  }

  const commuteDistanceKm = parseBoundedNumber(obj.commuteDistanceKm, 0, 250);
  if (commuteDistanceKm === null) {
    errors.push('One-way commute distance must be between 0 and 250 km.');
  } else if (commuteMethod !== 'remote' && commuteDistanceKm <= 0) {
    errors.push('Non-remote commute distance must be greater than 0 km.');
  }

  const workArrangement = obj.workArrangement as WorkArrangement;
  if (!VALID_WORK.has(workArrangement)) {
    errors.push('Invalid work arrangement.');
  }

  const preferredAqiScale: AqiScale = VALID_SCALES.has(obj.preferredAqiScale as AqiScale)
    ? (obj.preferredAqiScale as AqiScale)
    : 'us_aqi';

  const budgetPreference: BudgetTier = VALID_BUDGETS.has(obj.budgetPreference as BudgetTier)
    ? (obj.budgetPreference as BudgetTier)
    : 'zero_cost_first';

  const heatingCookingFuel: HeatingCookingFuel = VALID_FUELS.has(
    obj.heatingCookingFuel as HeatingCookingFuel
  )
    ? (obj.heatingCookingFuel as HeatingCookingFuel)
    : 'lpg_piped_gas';

  const rawOutdoor = Array.isArray(obj.outdoorPreferences) ? obj.outdoorPreferences : [];
  const outdoorPreferences = rawOutdoor.filter((item): item is OutdoorPreference =>
    VALID_OUTDOOR.has(item as OutdoorPreference)
  );

  const rawFacilities = Array.isArray(obj.indoorFacilities) ? obj.indoorFacilities : [];
  const indoorFacilities = rawFacilities.filter((item): item is IndoorFacility =>
    VALID_FACILITIES.has(item as IndoorFacility)
  );

  if (
    errors.length > 0 ||
    !locCheck.location ||
    householdSize === null ||
    commuteDistanceKm === null
  ) {
    return { profile: null, errors };
  }

  return {
    profile: {
      location: locCheck.location,
      householdSize,
      hasChildren: Boolean(obj.hasChildren),
      hasOlderAdults: Boolean(obj.hasOlderAdults),
      hasRespiratorySensitivity: Boolean(obj.hasRespiratorySensitivity),
      budgetPreference,
      heatingCookingFuel,
      commuteMethod,
      commuteDistanceKm: Math.round(commuteDistanceKm * 10) / 10,
      workArrangement,
      outdoorPreferences: Array.from(new Set(outdoorPreferences)),
      indoorFacilities: Array.from(new Set(indoorFacilities)),
      preferredAqiScale,
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt
          : new Date().toISOString(),
    },
    errors: [],
  };
}

export async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = UPSTREAM_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AirWise-Commons/1.0',
      },
    });

    if (!response.ok) {
      const err = new Error(`Upstream API returned HTTP ${response.status}`);
      (err as Error & { statusCode?: number }).statusCode =
        response.status === 429 ? 429 : 502;
      throw err;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new Error('Upstream environmental service timed out.');
      (timeoutErr as Error & { statusCode?: number }).statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
