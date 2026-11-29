import type {
  AirQualityResponse,
  AqiScale,
  BudgetTier,
  CleanAirWindow,
  DataValidationSummary,
  DecisionScenarioId,
  PeriodRecommendationGroup,
  RecommendationBundle,
  RecommendationItem,
  SeverityLevel,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { DATA_INTEGRITY_BOUNDS } from '../config/constants.js';
import { interpretEuropeanAqi, interpretUsAqi } from './airQualityService.js';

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

function escalateScenario(
  current: DecisionScenarioId,
  target: DecisionScenarioId
): DecisionScenarioId {
  return SCENARIO_RANK[target] > SCENARIO_RANK[current] ? target : current;
}

function isInRange(val: number | null | undefined, min: number, max: number): boolean {
  if (val === null || val === undefined) return true;
  return Number.isFinite(val) && val >= min && val <= max;
}

export function validateEnvironmentalInputs(
  airQuality: AirQualityResponse | null,
  nowMs = Date.now()
): {
  status: DataValidationSummary['airQualityStatus'];
  reliable: boolean;
  reason?: string;
  warnings: string[];
} {
  const warnings: string[] = [];

  if (!airQuality) {
    return {
      status: 'unavailable',
      reliable: false,
      reason: 'Live air-quality telemetry is unavailable for this location.',
      warnings: ['No air-quality snapshot available.'],
    };
  }

  const boundsValid =
    isInRange(airQuality.usAqi.value, DATA_INTEGRITY_BOUNDS.AQI_MIN, DATA_INTEGRITY_BOUNDS.AQI_MAX) &&
    isInRange(airQuality.europeanAqi.value, DATA_INTEGRITY_BOUNDS.AQI_MIN, DATA_INTEGRITY_BOUNDS.AQI_MAX) &&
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
    warnings.push(`Partial telemetry: missing ${airQuality.missingFields.join(', ')}.`);
    return { status: 'partial', reliable: true, warnings };
  }

  return { status: 'valid', reliable: true, warnings };
}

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

  const warnings: string[] = [];
  const boundsValid =
    isInRange(weather.temperatureC, DATA_INTEGRITY_BOUNDS.TEMP_MIN_C, DATA_INTEGRITY_BOUNDS.TEMP_MAX_C) &&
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
  const conditionLower = weather.weatherCondition.toLowerCase();

  const snowCodes = new Set([71, 73, 75, 77, 85, 86]);
  const freezingPrecipCodes = new Set([56, 57, 66, 67]);

  if (code !== null && snowCodes.has(code) && temp !== null && temp > 12) {
    warnings.push(`Conflicting weather: snow code (${code}) reported at ${temp}°C.`);
    return { status: 'conflicting', warnings };
  }

  if (code !== null && freezingPrecipCodes.has(code) && temp !== null && temp > 10) {
    warnings.push(`Conflicting weather: freezing precipitation code (${code}) at ${temp}°C.`);
    return { status: 'conflicting', warnings };
  }

  if (code === 0 && /(storm|rain|fog|snow)/i.test(conditionLower)) {
    warnings.push('Conflicting weather: clear sky code disagrees with condition label.');
    return { status: 'conflicting', warnings };
  }

  if (weather.observedAt && airQuality?.observedAt) {
    const wxMs = Date.parse(weather.observedAt);
    const aqMs = Date.parse(airQuality.observedAt);
    if (
      Number.isFinite(wxMs) &&
      Number.isFinite(aqMs) &&
      Math.abs(wxMs - aqMs) > DATA_INTEGRITY_BOUNDS.MAX_AQ_WEATHER_DRIFT_MS
    ) {
      warnings.push('Weather and air-quality timestamps differ by >6 hours; weather modifiers omitted.');
      return { status: 'conflicting', warnings };
    }
  }

  return { status: 'valid', warnings };
}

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
  let scenario: DecisionScenarioId = 'SCENARIO_1_GOOD';
  const reading = preferredScale === 'european_aqi' ? airQuality.europeanAqi : airQuality.usAqi;
  const aqiValue = reading.value;

  if (preferredScale === 'european_aqi') {
    if (aqiValue !== null) {
      if (aqiValue > 60) scenario = 'SCENARIO_4_SEVERE';
      else if (aqiValue > 40) scenario = 'SCENARIO_3_POOR';
      else if (aqiValue > 20) scenario = 'SCENARIO_2_MODERATE';
      else scenario = 'SCENARIO_1_GOOD';
    }
  } else if (aqiValue !== null) {
    if (aqiValue >= 151) scenario = 'SCENARIO_4_SEVERE';
    else if (aqiValue >= 101) scenario = 'SCENARIO_3_POOR';
    else if (aqiValue >= 51) scenario = 'SCENARIO_2_MODERATE';
    else scenario = 'SCENARIO_1_GOOD';
  }

  const basisNotes: string[] = [];
  if (aqiValue !== null) {
    basisNotes.push(`${reading.scaleName}: ${aqiValue} (${reading.category})`);
  }

  const pm25 = airQuality.pollutants.pm25.value;
  if (pm25 !== null) {
    if (pm25 >= 55.5) {
      scenario = escalateScenario(scenario, 'SCENARIO_4_SEVERE');
      basisNotes.push(`PM2.5 ${pm25} µg/m³ (>=55.5 severe threshold)`);
    } else if (pm25 >= 35.5) {
      scenario = escalateScenario(scenario, 'SCENARIO_3_POOR');
      basisNotes.push(`PM2.5 ${pm25} µg/m³ (>=35.5 sensitive threshold)`);
    } else if (pm25 >= 12.1) {
      scenario = escalateScenario(scenario, 'SCENARIO_2_MODERATE');
      basisNotes.push(`PM2.5 ${pm25} µg/m³ (>=12.1 moderate threshold)`);
    }
  }

  const pm10 = airQuality.pollutants.pm10.value;
  if (pm10 !== null) {
    if (pm10 >= 255) {
      scenario = escalateScenario(scenario, 'SCENARIO_4_SEVERE');
      basisNotes.push(`PM10 ${pm10} µg/m³`);
    } else if (pm10 >= 155) {
      scenario = escalateScenario(scenario, 'SCENARIO_3_POOR');
      basisNotes.push(`PM10 ${pm10} µg/m³`);
    } else if (pm10 >= 55) {
      scenario = escalateScenario(scenario, 'SCENARIO_2_MODERATE');
    }
  }

  const no2 = airQuality.pollutants.no2.value;
  if (no2 !== null) {
    if (no2 >= 200) {
      scenario = escalateScenario(scenario, 'SCENARIO_4_SEVERE');
      basisNotes.push(`NO2 ${no2} µg/m³ (WHO 1h alert)`);
    } else if (no2 >= 100) {
      scenario = escalateScenario(scenario, 'SCENARIO_3_POOR');
      basisNotes.push(`NO2 ${no2} µg/m³`);
    }
  }

  const ozone = airQuality.pollutants.ozone.value;
  if (ozone !== null) {
    if (ozone >= 240) {
      scenario = escalateScenario(scenario, 'SCENARIO_4_SEVERE');
      basisNotes.push(`O3 ${ozone} µg/m³`);
    } else if (ozone >= 180) {
      scenario = escalateScenario(scenario, 'SCENARIO_3_POOR');
      basisNotes.push(`O3 ${ozone} µg/m³`);
    }
  }

  const interp =
    preferredScale === 'european_aqi'
      ? interpretEuropeanAqi(aqiValue)
      : interpretUsAqi(aqiValue);

  const severityMap: Record<DecisionScenarioId, SeverityLevel> = {
    SCENARIO_1_GOOD: 'good',
    SCENARIO_2_MODERATE: 'moderate',
    SCENARIO_3_POOR: 'poor',
    SCENARIO_4_SEVERE: 'severe',
    UNAVAILABLE: 'unknown',
  };

  return {
    scenario,
    scaleName: reading.scaleName,
    aqiValue,
    aqiCategory: interp.category,
    severity: severityMap[scenario],
    decisionBasis: basisNotes.join(' · ') || 'Pollutant guideline evaluation',
  };
}

export function findCleanAirWindow(
  airQuality: AirQualityResponse,
  preferredScale: AqiScale
): CleanAirWindow | null {
  const candidates = airQuality.hourly.filter(
    (pt) => pt.pm25 !== null || pt.usAqi !== null || pt.europeanAqi !== null
  );
  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => {
    const aScore =
      preferredScale === 'european_aqi'
        ? a.europeanAqi ?? (a.pm25 ?? 9999)
        : a.usAqi ?? (a.pm25 ?? 9999);
    const bScore =
      preferredScale === 'european_aqi'
        ? b.europeanAqi ?? (b.pm25 ?? 9999)
        : b.usAqi ?? (b.pm25 ?? 9999);
    return aScore - bScore;
  });

  const best = sorted[0];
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

function filterOrOrderByBudget(
  items: RecommendationItem[],
  budget: BudgetTier
): RecommendationItem[] {
  const rank: Record<RecommendationItem['costTier'], number> =
    budget === 'zero_cost_first'
      ? { free: 0, low_cost_diy: 1, equipment: 2 }
      : budget === 'low_cost_diy'
      ? { low_cost_diy: 0, free: 1, equipment: 2 }
      : { equipment: 0, low_cost_diy: 1, free: 2 };

  return [...items].sort((a, b) => rank[a.costTier] - rank[b.costTier]);
}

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

  const safetyRulesLocked = [
    'Never override deterministic AQI scenario thresholds or outdoor exercise blocks.',
    'Do not diagnose medical conditions or prescribe clinical treatments.',
    'Distinguish directly measured Open-Meteo telemetry from estimated household/community impacts.',
    'Do not claim houseplants remove indoor PM2.5 or that one trip reduces city-wide measured AQI.',
  ];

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
      safetyRulesLocked,
      sections: [],
    };
  }

  const classified = classifyDecisionScenario(input.airQuality, preferredScale);
  const cleanAirWindow = findCleanAirWindow(input.airQuality, preferredScale);
  const profile = input.profile;
  const sensitiveLabel = buildSensitiveLabel(profile);
  const budget: BudgetTier = profile?.budgetPreference ?? 'zero_cost_first';
  const isRemote = profile?.workArrangement === 'remote' || profile?.commuteMethod === 'remote';
  const hasHepa = profile?.indoorFacilities.includes('hepa_purifier') ?? false;
  const hasDiyBox = profile?.indoorFacilities.includes('diy_box_fan') ?? false;
  const hasExhaust = profile?.indoorFacilities.includes('kitchen_exhaust') ?? false;
  const hasCrossVent = profile?.indoorFacilities.includes('cross_ventilation') ?? false;
  const solidFuel = profile?.heatingCookingFuel === 'mixed_solid_fuel';

  const weatherModifiers: string[] = [];
  let stagnantInversion = false;
  if (wxCheck.status === 'valid' && input.weather) {
    if (input.weather.inversionRisk === 'high') {
      stagnantInversion = true;
      weatherModifiers.push(
        `High thermal inversion risk (wind ${input.weather.windSpeedKmh ?? 'low'} km/h, RH ${
          input.weather.relativeHumidityPct ?? 'high'
        }%): pollutants trap near ground level.`
      );
    } else if (input.weather.inversionRisk === 'moderate') {
      stagnantInversion = true;
      weatherModifiers.push(
        `Calm dispersion conditions (wind ${input.weather.windSpeedKmh ?? 'low'} km/h): smoke and exhaust linger longer.`
      );
    } else {
      weatherModifiers.push(
        `Favorable wind dispersion (${input.weather.windSpeedKmh ?? 'N/A'} km/h).`
      );
    }
  }

  const isSevere = classified.scenario === 'SCENARIO_4_SEVERE';
  const isPoor = classified.scenario === 'SCENARIO_3_POOR';
  const isElevated = isSevere || isPoor;

  // 1. Morning Window
  const morningItems: RecommendationItem[] = [
    {
      id: 'morning-ventilation-timing',
      title: isElevated
        ? 'Hold Morning Window Opening Until Midday Dip'
        : 'Morning Cross-Ventilation Check',
      priority: isElevated ? 'critical' : 'recommended',
      category: 'routine',
      costTier: 'free',
      action: isElevated
        ? `Keep exterior windows closed during early morning smog peaks.${
            cleanAirWindow
              ? ` Target your brief 15-minute airing around ${cleanAirWindow.localTimeLabel} when forecast pollution dips.`
              : ''
          }`
        : `Open windows for 20–30 minutes${
            hasCrossVent ? ' using cross-ventilation' : ''
          } before peak traffic builds.`,
      why_it_matters: stagnantInversion
        ? 'Cool morning air traps overnight traffic and heating particulates in a shallow inversion layer.'
        : 'Diurnal pollution typically spikes during morning rush hour and settles midday.',
      household_impact: isElevated
        ? `Prevents morning outdoor PM2.5 spikes from entering living spaces used by ${sensitiveLabel}.`
        : 'Flushes overnight indoor CO2 and stale air with fresh outdoor air.',
      community_impact: 'Encourages synchronized neighborhood clean-air airing windows.',
      measurement_basis: 'EPA/WHO diurnal PM2.5 and thermal inversion guidance',
      benefit_measurement_type: 'estimated',
    },
  ];

  // 2. Commute & Errands
  const commuteItems: RecommendationItem[] = [];
  if (isRemote) {
    commuteItems.push({
      id: 'commute-remote-errands',
      title: 'Batch Local Errands into One Midday Trip',
      priority: 'recommended',
      category: 'commute',
      costTier: 'free',
      action: isElevated
        ? `Stay off peak-traffic roads for local errands; combine grocery or school pickups into one enclosed trip${
            cleanAirWindow ? ` near ${cleanAirWindow.localTimeLabel}` : ''
          }.`
        : 'Walk or cycle for short local errands under 4 km and batch vehicle trips to avoid cold-start emissions.',
      why_it_matters: 'Cold-start vehicle trips emit disproportionately high particulates and NO2 per km.',
      household_impact: `Cuts roadside NO2/PM2.5 exposure for ${sensitiveLabel}.`,
      community_impact: 'Eliminates redundant neighborhood cold-start vehicle trips.',
      measurement_basis: 'DEFRA/IEA passenger emission factors',
      benefit_measurement_type: 'estimated',
    });
  } else if (isElevated) {
    commuteItems.push({
      id: 'commute-enclosed-low-emission',
      title: 'Switch from Solo Driving or Exposed Walking to Enclosed Transit/Carpool',
      priority: 'critical',
      category: 'commute',
      costTier: 'free',
      action: `Outdoor walking/cycling commutes are unsafe right now. Use enclosed public transit or a neighborhood carpool${
        profile?.commuteDistanceKm ? ` for your ${profile.commuteDistanceKm} km trip` : ''
      }, set car vents to recirculate, and wear a well-fitted N95/KF94 mask outdoors.`,
      why_it_matters:
        'Heavy breathing during active outdoor travel multiplies inhaled PM2.5 dose, while solo driving adds local tailpipe smog.',
      household_impact: `Lowers commuter particulate inhalation while keeping ${sensitiveLabel} protected.`,
      community_impact: 'Each shared ride or transit trip cuts ~60–76% of per-passenger tailpipe CO2e and local NOx.',
      measurement_basis: 'US EPA AQI >= 101 active-travel guardrail & DEFRA emission factors',
      benefit_measurement_type: 'estimated',
    });
  } else {
    commuteItems.push({
      id: 'commute-clean-shift',
      title: 'Prioritize Walking, Cycling, Transit, or Carpool',
      priority: 'recommended',
      category: 'commute',
      costTier: 'free',
      action:
        'Air quality supports active or shared travel today—swap solo car trips for walking, cycling, public transit, or carpooling.',
      why_it_matters: 'Road transport is a leading urban source of NO2 and fine brake/exhaust particulates.',
      household_impact: 'Saves fuel cost while maintaining healthy daily movement.',
      community_impact: 'Reduces local street-level congestion and cumulative neighborhood tailpipe emissions.',
      measurement_basis: 'DEFRA/IEA transport emission factors',
      benefit_measurement_type: 'estimated',
    });
  }

  // 3. Outdoor & Exercise
  const outdoorItems: RecommendationItem[] = [
    {
      id: 'outdoor-exposure-plan',
      title: isSevere
        ? 'Move All Exercise & Play Indoors'
        : isPoor
        ? `Restrict Strenuous Outdoor Activity for ${sensitiveLabel}`
        : 'Enjoy Planned Outdoor Activity Safely',
      priority: isSevere ? 'critical' : isPoor ? 'critical' : 'recommended',
      category: 'exposure',
      costTier: 'free',
      action: isSevere
        ? `Cancel outdoor workouts and park play for ${sensitiveLabel}. Choose indoor stretching or bodyweight movement and wear a snug N95/KF94 if essential outdoor travel is unavoidable.`
        : isPoor
        ? `Shorten outdoor time for ${sensitiveLabel}; move high-intensity exercise indoors and avoid busy arterial roads.`
        : classified.scenario === 'SCENARIO_2_MODERATE'
        ? `Keep outdoor plans light-to-moderate and monitor ${sensitiveLabel} for coughing or shortness of breath.`
        : `Outdoor conditions are favorable for ${sensitiveLabel}—favor parks and side streets away from heavy traffic.`,
      why_it_matters:
        'Minute ventilation rises 3–5× during brisk exercise, pulling fine PM2.5 deeper into lung tissue.',
      household_impact: `Directly reduces acute respiratory irritation risk for ${sensitiveLabel}.`,
      community_impact: 'Helps schools and local clubs schedule safer outdoor hours.',
      measurement_basis: 'WHO/EPA respiratory exertion guidance',
      benefit_measurement_type: 'estimated',
    },
  ];

  // 4. Indoor Air Quality Hacks (Cost-Tiered!)
  const indoorItems: RecommendationItem[] = [
    {
      id: 'indoor-source-control-free',
      title: 'Zero-Cost Indoor Source Control & Wet Cleaning',
      priority: isElevated ? 'critical' : 'recommended',
      category: 'indoor_air',
      costTier: 'free',
      action: `${
        hasExhaust
          ? 'Run your kitchen exhaust fan while cooking and for 15 minutes afterward.'
          : 'Crack a kitchen window briefly or cover pots while cooking to trap grease aerosols.'
      } Wet-mop floors instead of dry-sweeping, and avoid incense, candles, or indoor smoking.${
        solidFuel
          ? ' Transition away from wood/coal/solid-fuel indoor heating toward cleaner electric or well-vented options wherever possible.'
          : ''
      }`,
      why_it_matters:
        'Cooking fumes, incense, and resuspended floor dust routinely spike indoor PM2.5 above outdoor smog levels.',
      household_impact: 'Eliminates the largest preventable indoor particulate sources at zero cost.',
      community_impact: 'Reduces residential smoke contribution to neighborhood winter haze.',
      measurement_basis: 'EPA indoor particulate source-control guidance',
      benefit_measurement_type: 'estimated',
    },
    {
      id: 'indoor-diy-corsi-rosenthal',
      title: hasHepa
        ? 'Run True HEPA Filtration on Continuous Medium Fan'
        : hasDiyBox
        ? 'Position Your DIY Box-Fan Filter in the Main Living/Sleeping Room'
        : 'Low-Cost DIY Hack: Build a Corsi-Rosenthal Box-Fan Filter + Seal Drafts',
      priority: isElevated ? 'critical' : 'optional',
      category: 'indoor_air',
      costTier: hasHepa ? 'equipment' : 'low_cost_diy',
      action: hasHepa
        ? 'Keep your True HEPA (H13) purifier running continuously in occupied bedrooms/living rooms and seal window/door gaps with rolled damp towels during peak haze.'
        : hasDiyBox
        ? 'Run your DIY MERV-13 box-fan filter centrally and seal obvious door/window gaps with weatherstripping or rolled towels during inversion hours.'
        : 'For a fraction of commercial purifier cost, tape MERV-13 furnace filters to a standard 20-inch box fan (Corsi-Rosenthal box) and seal leaky door/window gaps with weatherstripping.',
      why_it_matters:
        'Mechanical MERV-13/HEPA filtration physically captures fine PM2.5 particles (unlike potted houseplants, which do not meaningfully filter particulates).',
      household_impact: 'Significantly lowers indoor PM2.5 concentration in bedrooms and family spaces.',
      community_impact: 'Shareable DIY build workshops help entire apartment blocks afford clean indoor air.',
      measurement_basis: 'ASHRAE/EPA mechanical filtration & DIY box-fan efficacy studies',
      benefit_measurement_type: 'estimated',
    },
  ];

  // 5. Evening & Community Action
  const eveningItems: RecommendationItem[] = [
    {
      id: 'evening-community-bulletin',
      title: 'Evening Smog Check & Neighborhood No-Burn Pledge',
      priority: isElevated ? 'recommended' : 'optional',
      category: 'community',
      costTier: 'free',
      action:
        'Evening cooling increases inversion trapping—avoid burning garden leaves or household trash, prep tomorrow’s transit/carpool plan, and share your neighborhood Clean-Air Bulletin from the Community Hub.',
      why_it_matters:
        'Open biomass burning emits ~8.5 g of PM2.5 per kg burned directly at breathing height during calm winter evenings.',
      household_impact: 'Keeps overnight bedroom infiltration lower while cooling drops air movement.',
      community_impact:
        'Coordinated no-burn evenings and school carpools measurably reduce neighborhood peak-hour emissions.',
      measurement_basis: 'EPA AP-42 biomass burning & community behavioral guidance',
      benefit_measurement_type: 'estimated',
    },
  ];

  const sections: PeriodRecommendationGroup[] = [
    {
      period: 'morning',
      label: 'Morning',
      timeWindow: '6:00 AM – 10:00 AM',
      recommendations: filterOrOrderByBudget(morningItems, budget),
    },
    {
      period: 'commute',
      label: 'Commute & Errands',
      timeWindow: '8:00 AM – 6:00 PM',
      recommendations: filterOrOrderByBudget(commuteItems, budget),
    },
    {
      period: 'outdoor',
      label: 'Outdoor & Exercise',
      timeWindow: 'Midday / Cleanest Window',
      recommendations: filterOrOrderByBudget(outdoorItems, budget),
    },
    {
      period: 'indoor',
      label: 'Indoor Air Hacks',
      timeWindow: 'All Day (Cost-Tiered)',
      recommendations: filterOrOrderByBudget(indoorItems, budget),
    },
    {
      period: 'evening',
      label: 'Evening & Community',
      timeWindow: '6:00 PM – 10:00 PM',
      recommendations: filterOrOrderByBudget(eveningItems, budget),
    },
  ];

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
    weatherModifiers,
    cleanAirWindow,
    safetyRulesLocked,
    sections,
  };
}
