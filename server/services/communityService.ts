import type {
  CommunityEstimateRequest,
  CommunityEstimateResponse,
} from '../../src/types/airwise.js';
import {
  BIOMASS_OPEN_BURN_PM25_G_PER_KG,
  CAR_PM25_G_PER_KM,
  DEFAULT_EMISSION_FACTORS,
} from '../config/constants.js';
import { sanitizeText } from '../utils/validation.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Models collective neighborhood impact of coordinated school/work carpools
 * and eliminating open leaf/waste burning. Explicitly labels outputs as estimates.
 */
export function calculateCommunityImpact(
  input: CommunityEstimateRequest
): CommunityEstimateResponse {
  const households = Math.max(2, Math.min(500, Math.round(input.participatingHouseholds)));
  const distanceKm = Math.max(0.5, Math.min(100, input.avgCommuteDistanceKm));
  const carpoolDays = Math.max(0, Math.min(7, Math.round(input.schoolCarpoolDaysPerWeek)));
  const avoidedBurnKg = Math.max(0, Math.min(500, input.cleanBurnAvoidedKgPerWeek));

  // Assume every 3 households sharing a carpool removes ~2 solo round-trip cars per day
  const soloCarsRemovedPerDay = Math.floor((households * 2) / 3);
  const weeklyCarTripsAvoided = soloCarsRemovedPerDay * carpoolDays * 2;
  const roundTripKm = distanceKm * 2;
  const weeklyVehicleKmAvoided = round2(soloCarsRemovedPerDay * carpoolDays * roundTripKm);

  const weeklyCo2AvoidedKg = round2(
    (weeklyVehicleKmAvoided * DEFAULT_EMISSION_FACTORS.private_vehicle) / 1000
  );
  const monthlyCo2AvoidedKg = round2(weeklyCo2AvoidedKg * 4.3);

  const weeklyLocalTailpipePm25AvoidedG = round2(
    weeklyVehicleKmAvoided * CAR_PM25_G_PER_KM
  );
  const weeklyBiomassPm25AvoidedG = round2(
    avoidedBurnKg * BIOMASS_OPEN_BURN_PM25_G_PER_KG
  );
  const totalEstimatedPm25AvoidedG = round2(
    weeklyLocalTailpipePm25AvoidedG + weeklyBiomassPm25AvoidedG
  );

  const cityLabel = sanitizeText(input.locationName, 60) || 'our neighborhood';
  const aqiNote =
    typeof input.usAqi === 'number' && Number.isFinite(input.usAqi)
      ? `Current US AQI in ${cityLabel}: ${input.usAqi}.`
      : `Live Clean-Air Advisory for ${cityLabel}.`;

  const advisoryLine =
    typeof input.usAqi === 'number' && input.usAqi >= 101
      ? 'Keep windows sealed during peak haze, wear N95/KF94 outdoors, run DIY box-fan/HEPA filters, and use enclosed carpools or transit.'
      : 'Use midday clean-air windows to ventilate homes, keep wet-mopping instead of sweeping, and coordinate carpools or active travel.';

  const bulletinText = [
    `[AirWise Community Clean-Air Bulletin — ${cityLabel}]`,
    aqiNote,
    advisoryLine,
    `Collective action goal (${households} households): ${weeklyCarTripsAvoided} solo car trips avoided/week & ${avoidedBurnKg} kg open leaf/waste burning prevented -> est. ${weeklyCo2AvoidedKg} kg CO2e & ${totalEstimatedPm25AvoidedG} g local PM2.5 emissions avoided weekly.`,
    '(Values are estimated community emission reductions, not measured city-wide AQI shifts.)',
  ].join('\n');

  return {
    participatingHouseholds: households,
    weeklyCarTripsAvoided,
    weeklyVehicleKmAvoided,
    weeklyCo2AvoidedKg,
    monthlyCo2AvoidedKg,
    weeklyLocalTailpipePm25AvoidedG,
    weeklyBiomassPm25AvoidedG,
    totalEstimatedPm25AvoidedG,
    bulletinText,
    methodologyNote:
      'Estimated using DEFRA car CO2e (171 g/km), EMEP/EEA urban car PM2.5 (0.028 g/km), and EPA AP-42 open biomass burning PM2.5 (8.5 g/kg). Estimates represent emissions prevented locally, not measured ambient AQI reductions.',
  };
}
