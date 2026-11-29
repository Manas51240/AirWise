import type {
  CommuteCalculationResponse,
  CommuteEmissionFactors,
  CommuteMethod,
  CommuteOptionEvaluation,
} from '../../src/types/airwise.js';
import {
  AQI_OUTDOOR_EXERCISE_CUTOFF,
  DEFAULT_EMISSION_FACTORS,
} from '../config/constants.js';

const MODE_LABELS: Record<Exclude<CommuteMethod, 'remote'>, string> = {
  private_vehicle: 'Private Vehicle (Solo Car)',
  carpool: 'Neighborhood / School Carpool',
  public_transit: 'Public Transit (Metro / Bus)',
  cycling: 'Cycling',
  walking: 'Walking',
};

const MODES_ORDER: Array<Exclude<CommuteMethod, 'remote'>> = [
  'private_vehicle',
  'carpool',
  'public_transit',
  'cycling',
  'walking',
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateSustainableCommute(params: {
  distanceKm: number;
  roundTrip: boolean;
  usAqi: number | null;
  pm25: number | null;
  customFactors?: Partial<CommuteEmissionFactors>;
}): CommuteCalculationResponse {
  const distanceKm = Math.max(0.1, Math.min(250, params.distanceKm));
  const effectiveDistanceKm = round2(params.roundTrip ? distanceKm * 2 : distanceKm);

  const factors: CommuteEmissionFactors = {
    private_vehicle: sanitizeFactor(
      params.customFactors?.private_vehicle,
      DEFAULT_EMISSION_FACTORS.private_vehicle
    ),
    carpool: sanitizeFactor(
      params.customFactors?.carpool,
      DEFAULT_EMISSION_FACTORS.carpool
    ),
    public_transit: sanitizeFactor(
      params.customFactors?.public_transit,
      DEFAULT_EMISSION_FACTORS.public_transit
    ),
    cycling: sanitizeFactor(
      params.customFactors?.cycling,
      DEFAULT_EMISSION_FACTORS.cycling
    ),
    walking: sanitizeFactor(
      params.customFactors?.walking,
      DEFAULT_EMISSION_FACTORS.walking
    ),
  };

  const aqMissing = params.usAqi === null && params.pm25 === null;
  const aqiUnsafeForOutdoor =
    (params.usAqi !== null && params.usAqi >= AQI_OUTDOOR_EXERCISE_CUTOFF.US_AQI) ||
    (params.pm25 !== null && params.pm25 >= AQI_OUTDOOR_EXERCISE_CUTOFF.PM25);

  const baselineCarEmissionsKg = round2(
    (effectiveDistanceKm * factors.private_vehicle) / 1000
  );

  const rawOptions: CommuteOptionEvaluation[] = MODES_ORDER.map((method) => {
    const factor = factors[method];
    const tripEmissionsKg = round2((effectiveDistanceKm * factor) / 1000);
    const co2AvoidedVsCarKg = round2(
      Math.max(0, baselineCarEmissionsKg - tripEmissionsKg)
    );

    const isActiveOutdoor = method === 'walking' || method === 'cycling';
    let outdoorSuitable = true;
    let suitabilityNote = 'Enclosed mode — lower inhaled particulate exposure.';

    if (isActiveOutdoor) {
      if (aqiUnsafeForOutdoor) {
        outdoorSuitable = false;
        suitabilityNote =
          'Blocked by live AQI guardrail (US AQI >= 101 or PM2.5 >= 35.5 µg/m³): high breathing rate increases inhaled PM2.5 dose.';
      } else if (aqMissing) {
        outdoorSuitable = false;
        suitabilityNote =
          'Live air-quality data unavailable — refresh telemetry before choosing active outdoor travel.';
      } else if (method === 'walking' && distanceKm > 4) {
        suitabilityNote =
          'Air quality is suitable, though >4 km one-way may be lengthy on foot.';
      } else if (method === 'cycling' && distanceKm > 18) {
        suitabilityNote =
          'Air quality is suitable, though >18 km one-way may be practical only for e-bikes or transit combos.';
      } else {
        suitabilityNote = 'Air quality and distance support zero-tailpipe active travel.';
      }
    }

    return {
      method,
      label: MODE_LABELS[method],
      emissionFactorGPerKm: factor,
      tripDistanceKm: effectiveDistanceKm,
      tripEmissionsKg,
      co2AvoidedVsCarKg,
      outdoorSuitable,
      suitabilityNote,
      recommended: false,
    };
  });

  // Choose lowest-emission eligible option respecting practical distance limits
  const practicalCandidates = rawOptions.filter((opt) => {
    if (!opt.outdoorSuitable) return false;
    if (opt.method === 'walking' && distanceKm > 4) return false;
    if (opt.method === 'cycling' && distanceKm > 18) return false;
    return true;
  });

  const fallbackPool =
    practicalCandidates.length > 0
      ? practicalCandidates
      : rawOptions.filter((opt) => opt.outdoorSuitable);

  const bestOption =
    [...fallbackPool].sort((a, b) => a.tripEmissionsKg - b.tripEmissionsKg)[0] ??
    rawOptions[2];

  const options = rawOptions.map((opt) => ({
    ...opt,
    recommended: opt.method === bestOption.method,
  }));

  const aqiGuardrailMessage = aqiUnsafeForOutdoor
    ? 'Live AQI guardrail active (US AQI >= 101 or PM2.5 >= 35.5 µg/m³): walking and cycling are disabled to protect lung health; enclosed public transit or carpooling is recommended.'
    : aqMissing
    ? 'Live air-quality reading unavailable: active outdoor modes are paused until live telemetry loads.'
    : 'Air quality is within safe range for active outdoor commuting.';

  return {
    distanceKm: round2(distanceKm),
    roundTrip: params.roundTrip,
    effectiveDistanceKm,
    baselineCarEmissionsKg,
    recommendedMethod: bestOption.method,
    aqiGuardrailTriggered: aqiUnsafeForOutdoor || aqMissing,
    aqiGuardrailMessage,
    measurementNote:
      'CO2e values are estimated from passenger transport factors (DEFRA/IEA). They represent personal trip emissions avoided, not directly measured city-wide AQI changes.',
    options,
  };
}

function sanitizeFactor(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1000, Math.round(value)));
}
