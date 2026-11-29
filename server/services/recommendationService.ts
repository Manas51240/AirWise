import type {
  AirQualityResponse,
  AqiScale,
  BudgetTier,
  DecisionScenarioId,
  RecommendationBundle,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { buildRecommendationSections } from './recommendationBuilders.js';
import { classifyDecisionScenario, findCleanAirWindow } from './scenarioClassifier.js';
import { evaluateWeatherConsistency, validateEnvironmentalInputs } from './telemetryValidation.js';

export { classifyDecisionScenario, findCleanAirWindow } from './scenarioClassifier.js';
export { evaluateWeatherConsistency, validateEnvironmentalInputs } from './telemetryValidation.js';

const SCENARIO_TITLES: Record<DecisionScenarioId, string> = {
  SCENARIO_1_GOOD: 'Good Air Quality — Active & Ventilation-Friendly Window',
  SCENARIO_2_MODERATE: 'Moderate Pollution — Preventive Routine & Smart Timing',
  SCENARIO_3_POOR: 'Poor Air Quality — Sensitive-Group Protection & Indoor Seal',
  SCENARIO_4_SEVERE: 'Severe Winter Smog — Maximum Respiratory Protection Mode',
  UNAVAILABLE: 'Live Guidance Paused — Data Integrity Check Failed',
};

const LOCKED_SAFETY_RULES = [
  'Never override deterministic AQI scenario thresholds or outdoor exercise blocks.',
  'Do not diagnose medical conditions or prescribe clinical treatments.',
  'Distinguish directly measured Open-Meteo telemetry from estimated household/community impacts.',
  'Do not claim houseplants remove indoor PM2.5 or that one trip reduces city-wide measured AQI.',
];

function buildSensitiveLabel(profile: UserProfile | null): string {
  if (!profile) return 'household members';
  const groups: string[] = [];
  if (profile.hasChildren) groups.push('children');
  if (profile.hasOlderAdults) groups.push('older adults');
  if (profile.hasRespiratorySensitivity) groups.push('members with respiratory sensitivities');
  return groups.length > 0 ? groups.join(' and ') : 'household members';
}

function deriveWeatherModifiers(
  weather: WeatherResponse | null,
  weatherValid: boolean
): { modifiers: string[]; stagnantInversion: boolean } {
  if (!weatherValid || !weather) {
    return { modifiers: [], stagnantInversion: false };
  }
  if (weather.inversionRisk === 'high') {
    return {
      stagnantInversion: true,
      modifiers: [
        `High thermal inversion risk (wind ${weather.windSpeedKmh ?? 'low'} km/h, RH ${
          weather.relativeHumidityPct ?? 'high'
        }%): pollutants trap near ground level.`,
      ],
    };
  }
  if (weather.inversionRisk === 'moderate') {
    return {
      stagnantInversion: true,
      modifiers: [
        `Calm dispersion conditions (wind ${weather.windSpeedKmh ?? 'low'} km/h): smoke and exhaust linger longer.`,
      ],
    };
  }
  return {
    stagnantInversion: false,
    modifiers: [`Favorable wind dispersion (${weather.windSpeedKmh ?? 'N/A'} km/h).`],
  };
}

/**
 * Produces the complete deterministic, fail-closed recommendation bundle.
 */
export function generateDeterministicRecommendations(input: {
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale?: AqiScale;
  nowMs?: number;
}): RecommendationBundle {
  const nowMs = input.nowMs ?? Date.now();
  const preferredScale: AqiScale =
    input.preferredScale ?? input.profile?.preferredAqiScale ?? 'us_aqi';

  const aqCheck = validateEnvironmentalInputs(input.airQuality, nowMs);
  const wxCheck = evaluateWeatherConsistency(input.weather, input.airQuality);
  const combinedWarnings = [...aqCheck.warnings, ...wxCheck.warnings];

  if (!aqCheck.reliable || !input.airQuality) {
    return {
      reliable: false,
      unavailableReason: aqCheck.reason,
      scenario: 'UNAVAILABLE',
      scenarioTitle: SCENARIO_TITLES.UNAVAILABLE,
      scaleUsed: preferredScale,
      scaleName:
        preferredScale === 'european_aqi'
          ? 'European AQI (via Open-Meteo)'
          : 'US EPA AQI (via Open-Meteo)',
      aqiValue: null,
      aqiCategory: 'Unavailable',
      severity: 'unknown',
      decisionBasis: aqCheck.reason ?? 'Telemetry check failed',
      generatedAt: new Date(nowMs).toISOString(),
      dataValidation: {
        airQualityStatus: aqCheck.status,
        weatherStatus: wxCheck.status,
        confidence: 'unavailable',
        warnings: combinedWarnings,
      },
      weatherModifiers: [],
      cleanAirWindow: null,
      safetyRulesLocked: LOCKED_SAFETY_RULES,
      sections: [],
    };
  }

  const classified = classifyDecisionScenario(input.airQuality, preferredScale);
  const cleanAirWindow = findCleanAirWindow(input.airQuality, preferredScale);
  const { modifiers, stagnantInversion } = deriveWeatherModifiers(
    input.weather,
    wxCheck.status === 'valid'
  );
  const budget: BudgetTier = input.profile?.budgetPreference ?? 'zero_cost_first';

  const sections = buildRecommendationSections(
    {
      scenario: classified.scenario,
      isSevere: classified.scenario === 'SCENARIO_4_SEVERE',
      isPoor: classified.scenario === 'SCENARIO_3_POOR',
      isElevated:
        classified.scenario === 'SCENARIO_4_SEVERE' || classified.scenario === 'SCENARIO_3_POOR',
      stagnantInversion,
      sensitiveLabel: buildSensitiveLabel(input.profile),
      cleanAirWindow,
      profile: input.profile,
    },
    budget
  );

  return {
    reliable: true,
    scenario: classified.scenario,
    scenarioTitle: SCENARIO_TITLES[classified.scenario],
    scaleUsed: preferredScale,
    scaleName: classified.scaleName,
    aqiValue: classified.aqiValue,
    aqiCategory: classified.aqiCategory,
    severity: classified.severity,
    decisionBasis: classified.decisionBasis,
    generatedAt: new Date(nowMs).toISOString(),
    dataValidation: {
      airQualityStatus: aqCheck.status,
      weatherStatus: wxCheck.status,
      confidence: aqCheck.status === 'valid' && wxCheck.status === 'valid' ? 'high' : 'reduced',
      warnings: combinedWarnings,
    },
    weatherModifiers: modifiers,
    cleanAirWindow,
    safetyRulesLocked: LOCKED_SAFETY_RULES,
    sections,
  };
}
