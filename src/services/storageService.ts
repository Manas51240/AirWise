import type {
  FilterMaintenanceState,
  ImpactRecord,
  SelectedLocation,
  UserProfile,
} from '../types/airwise';

const KEYS = {
  PROFILE: 'airwise_profile_v1',
  LOCATION: 'airwise_location_v1',
  IMPACTS: 'airwise_impacts_v1',
  FILTER: 'airwise_filter_v1',
} as const;

export const PRESET_CITIES: SelectedLocation[] = [
  {
    name: 'New Delhi',
    admin1: 'Delhi',
    country: 'India',
    countryCode: 'IN',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Lahore',
    admin1: 'Punjab',
    country: 'Pakistan',
    countryCode: 'PK',
    latitude: 31.5204,
    longitude: 74.3587,
    timezone: 'Asia/Karachi',
  },
  {
    name: 'Mumbai',
    admin1: 'Maharashtra',
    country: 'India',
    countryCode: 'IN',
    latitude: 19.076,
    longitude: 72.8777,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'London',
    admin1: 'England',
    country: 'United Kingdom',
    countryCode: 'GB',
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: 'Europe/London',
  },
  {
    name: 'New York',
    admin1: 'New York',
    country: 'United States',
    countryCode: 'US',
    latitude: 40.7128,
    longitude: -74.006,
    timezone: 'America/New_York',
  },
];

export const DEFAULT_FILTER_STATE: FilterMaintenanceState = {
  hasPurifier: false,
  modelLabel: 'Room Air Cleaner / DIY Box-Fan Filter',
  installedDate: new Date().toISOString().slice(0, 10),
  lifespanDays: 180,
  dailyHours: 10,
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadUserProfile(): UserProfile | null {
  return safeReadJson<UserProfile | null>(KEYS.PROFILE, null);
}

export function saveUserProfile(profile: UserProfile): void {
  safeWriteJson(KEYS.PROFILE, profile);
}

export function loadSelectedLocation(): SelectedLocation {
  return safeReadJson<SelectedLocation>(KEYS.LOCATION, PRESET_CITIES[0]);
}

export function saveSelectedLocation(location: SelectedLocation): void {
  safeWriteJson(KEYS.LOCATION, location);
}

export function loadImpactRecords(): ImpactRecord[] {
  return safeReadJson<ImpactRecord[]>(KEYS.IMPACTS, []);
}

export function saveImpactRecords(records: ImpactRecord[]): void {
  safeWriteJson(KEYS.IMPACTS, records);
}

export function loadFilterState(): FilterMaintenanceState {
  return safeReadJson<FilterMaintenanceState>(KEYS.FILTER, DEFAULT_FILTER_STATE);
}

export function saveFilterState(state: FilterMaintenanceState): void {
  safeWriteJson(KEYS.FILTER, state);
}
