import type {
  AirQualityResponse,
  AqiScale,
  CleanAirWindow,
  DecisionScenarioId,
  SeverityLevel,
} from '../../src/types/airwise.js';
import { interpretEuropeanAqi, interpretUsAqi } from './airQualityService.js';

const SCENARIO_RANK: Record<DecisionScenarioId, number> = {
  UNAVAILABLE: 0,
  SCENARIO_1_GOOD: 1,
  SCENARIO_2_MODERATE: 2,
  SCENARIO_3_POOR: 3,
  SCENARIO_4_SEVERE: 4,
};

const SCENARIO_SEVERITY: Record<DecisionScenarioId, SeverityLevel> = {
  SCENARIO_1_GOOD: 'good',
  SCENARIO_2_MODERATE: 'moderate',
  SCENARIO_3_POOR: 'poor',
  SCENARIO_4_SEVERE: 'severe',
  UNAVAILABLE: 'unknown',
};

interface ThresholdRule {
  minExclusive?: number;
  minInclusive?: number;
  scenario: DecisionScenarioId;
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
    preferredScale === 'european_aqi' ? interpretEuropeanAqi(aqiValue) : interpretUsAqi(aqiValue);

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
      ? (pt.europeanAqi ?? pt.pm25 ?? 9999)
      : (pt.usAqi ?? pt.pm25 ?? 9999);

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
