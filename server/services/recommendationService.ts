import type {
  AirQualityResponse,
  AqiScale,
  BudgetTier,
  CleanAirWindow,
  DecisionScenarioId,
  RecommendationBundle,
  SeverityLevel,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { interpretEuropeanAqi, interpretUsAqi } from './airQualityService.js';
import { buildRecommendationSections } from './recommendationBuilders.js';
import {
  evaluateWeatherConsistency,
  validateEnvironmentalInputs,
} from './telemetryValidation.js';

export { evaluateWeatherConsistency, validateEnvironmentalInputs } from './telemetryValidation.js';

const SCENARIO_RANK: Record<DecisionScenarioId, number> = {
  UNAVAILABLE: 0,
  SCENARIO_1_GOOD: 1,
  SCENARIO_2_MODERATE: 2,
  SCENARIO_3_POOR: 3,
  SCENARIO_4_SEVERE: 4,
};

const SCENARIO_TITLES: Record<DecisionScenarioId, string> = {
  SCENARIO_1_GOOD: 'Good Air Quality — Active & Ventilation-Friendly Window',
  SCENARIO_2_MODERATE: 'Moderate Pollution — Preventive Routine & Smart Timing',
  SCENARIO_3_POOR: 'Poor Air Quality — Sensitive-Group Protection & Indoor Seal',
  SCENARIO_4_SEVERE: 'Severe Winter Smog — Maximum Respiratory Protection Mode',
  UNAVAILABLE: 'Live Guidance Paused — Data Integrity Check Failed',
};

const SCENARIO_SEVERITY: Record<DecisionScenarioId, SeverityLevel> = {
  SCENARIO_1_GOOD: 'good',
  SCENARIO_2_MODERATE: 'moderate',
  SCENARIO_3_POOR: 'poor',
  SCENARIO_4_SEVERE: 'severe',
  UNAVAILABLE: 'unknown',
};

const LOCKED_SAFETY_RULES = [
  'Never override deterministic AQI scenario thresholds or outdoor exercise blocks.',
  'Do not diagnose medical conditions or prescribe clinical treatments.',
  'Distinguish directly measured Open-Meteo telemetry from estimated household/community impacts.',
  'Do not claim houseplants remove indoor PM2.5 or that one trip reduces city-wide measured AQI.',
];

interface ThresholdRule {
  minExclusive?: number;
  minInclusive?: number;
  scenario: DecisionScenarioId;
  note?: string;
}

const INDEX_RULES: Record<AqiScale, ThresholdRule[]> = {
  european_aqi: [
    { minExclusive: 60, scenario: 'SCENARIO_4_SEVERE' },
    { minExclusive: 40, scenario: 'SCENARIO_3_POOR' },
    { minExclusive: 20, scenario: 'SCENARIO_2_MODERATE' },
  ],
  us_aqi: [
    { minInclusive: 151, scenario: 'SCENARIO_4_SEVERE' },
    { minInclusive: 101, scenario: 'SCENARIO_3_POOR' },
    { minInclusive: 51, scenario: 'SCENARIO_2_MODERATE' },
  ],
};

const POLLUTANT_ESCALATION_RULES: Array<{
  label: string;
  getValue: (aq: AirQualityResponse) => number | null;
  tiers: Array<{ min: number; scenario: DecisionScenarioId; note?: string }>;
}> = [
  {
    label: 'PM2.5',
    getValue: (aq) => aq.pollutants.pm25.value,
    tiers: [
      { min: 55.5, scenario: 'SCENARIO_4_SEVERE', note: '>=55.5 severe threshold' },
      { min: 35.5, scenario: 'SCENARIO_3_POOR', note: '>=35.5 sensitive threshold' },
      { min: 12.1, scenario: 'SCENARIO_2_MODERATE', note: '>=12.1 moderate threshold' },
    ],
  },
  {
    label: 'PM10',
    getValue: (aq) => aq.pollutants.pm10.value,
    tiers: [
      { min: 255, scenario: 'SCENARIO_4_SEVERE' },
      { min: 155, scenario: 'SCENARIO_3_POOR' },
      { min: 55, scenario: 'SCENARIO_2_MODERATE' },
    ],
  },
  {
    label: 'NO2',
    getValue: (aq) => aq.pollutants.no2.value,
    tiers: [
      { min: 200, scenario: 'SCENARIO_4_SEVERE', note: 'WHO 1h alert' },
      { min: 100, scenario: 'SCENARIO_3_POOR' },
    ],
  },
  {
    label: 'O3',
    getValue: (aq) => aq.pollutants.ozone.value,
    tiers: [
      { min: 240, scenario: 'SCENARIO_4_SEVERE' },
      { min: 180, scenario: 'SCENARIO_3_POOR' },
    ],
  },
];

function matchIndexScenario(value: number | null, scale: AqiScale): DecisionScenarioId {
  if (value === null) return 'SCENARIO_1_GOOD';
  for (const rule of INDEX_RULES[scale]) {
    if (rule.minExclusive !== undefined && value > rule.minExclusive) return rule.scenario;
    if (rule.minInclusive !== undefined && value >= rule.minInclusive) return rule.scenario;
  }
  return 'SCENARIO_1_GOOD';
}

function escalateScenario(
  current: DecisionScenarioId,
  target: DecisionScenarioId
): DecisionScenarioId {
  return SCENARIO_RANK[target] > SCENARIO_RANK[current] ? target : current;
}

/**
 * Classifies verified air-quality telemetry into a scale-aware severity scenario.
 */
export function classifyDecisionScenario(
  airQuality: AirQualityResponse,
  preferredScale: AqiScale
): {
  scenario: DecisionScenarioId;
  scaleName: string;
  aqiValue: number | null;
  aqiCategory: string;
  severity: SeverityLevel;
  decisionBasis: string;
} {
  const reading = preferredScale === 'european_aqi' ? airQuality.europeanAqi : airQuality.usAqi;
  const aqiValue = reading.value;
  let scenario = matchIndexScenario(aqiValue, preferredScale);

  const basisNotes: string[] = [];
  if (aqiValue !== null) {
    basisNotes.push(`${reading.scaleName}: ${aqiValue} (${reading.category})`);
  }

  for (const pollutant of POLLUTANT_ESCALATION_RULES) {
    const val = pollutant.getValue(airQuality);
    if (val === null) continue;
    const hit = pollutant.tiers.find((t) => val >= t.min);
    if (!hit) continue;
    scenario = escalateScenario(scenario, hit.scenario);
    if (hit.scenario !== 'SCENARIO_2_MODERATE' || hit.note) {
      basisNotes.push(`${pollutant.label} ${val} µg/m³${hit.note ? ` (${hit.note})` : ''}`);
    }
  }

  const interp =
    preferredScale === 'european_aqi'
      ? interpretEuropeanAqi(aqiValue)
      : interpretUsAqi(aqiValue);

  return {
    scenario,
    scaleName: reading.scaleName,
    aqiValue,
    aqiCategory: interp.category,
    severity: SCENARIO_SEVERITY[scenario],
    decisionBasis: basisNotes.join(' · ') || 'Pollutant guideline evaluation',
  };
}

/**
 * Identifies the cleanest upcoming 24-hour local-time window from hourly forecasts.
 */
export function findCleanAirWindow(
  airQuality: AirQualityResponse,
  preferredScale: AqiScale
): CleanAirWindow | null {
  const candidates = airQuality.hourly.filter(
    (pt) => pt.pm25 !== null || pt.usAqi !== null || pt.europeanAqi !== null
  );
  if (candidates.length === 0) return null;

  const scorePoint = (pt: (typeof candidates)[number]): number =>
    preferredScale === 'european_aqi'
      ? pt.europeanAqi ?? pt.pm25 ?? 9999
      : pt.usAqi ?? pt.pm25 ?? 9999;

  const best = [...candidates].sort((a, b) => scorePoint(a) - scorePoint(b))[0];
  const metricText =
    preferredScale === 'european_aqi'
      ? `EU AQI ${best.europeanAqi ?? 'N/A'}`
      : `US AQI ${best.usAqi ?? 'N/A'}`;
  const pmText = best.pm25 !== null ? `PM2.5 ~${best.pm25} µg/m³` : '';

  return {
    localTimeLabel: best.localTimeLabel,
    pm25: best.pm25,
    usAqi: best.usAqi,
    europeanAqi: best.europeanAqi,
    summary: `${best.localTimeLabel} (${best.localDateLabel}) — lowest 24h forecast (${[
      metricText,
      pmText,
    ]
      .filter(Boolean)
      .join(', ')})`,
  };
}

function buildSensitiveLabel(profile: UserProfile | null): string {
  if (!profile) return 'household members';
  const groups: string[] = [];
  if (profile.hasChildren) groups.push('children');
  if (profile.hasOlderAdults) groups.push('older adults');
  if (profile.hasRespiratorySensitivity) groups.push('members with respiratory sensitivities');
  return groups.length > 0 ? groups.join(' and ') : 'household members';
}

function deriveWeatherModifiers(weather: WeatherResponse | null, weatherValid: boolean): {
  modifiers: string[];
  stagnantInversion: boolean;
} {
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
        classified.scenario === 'SCENARIO_4_SEVERE' ||
        classified.scenario === 'SCENARIO_3_POOR',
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
      confidence:
        aqCheck.status === 'valid' && wxCheck.status === 'valid' ? 'high' : 'reduced',
      warnings: combinedWarnings,
    },
    weatherModifiers: modifiers,
    cleanAirWindow,
    safetyRulesLocked: LOCKED_SAFETY_RULES,
    sections,
  };
}
