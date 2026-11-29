import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AirQualityResponse,
  UserProfile,
  WeatherResponse,
} from '../../../src/types/airwise.js';
import {
  classifyDecisionScenario,
  generateDeterministicRecommendations,
} from '../recommendationService.js';

const NOW_MS = Date.parse('2026-11-29T08:00:00Z');
const FRESH = '2026-11-29T07:30:00Z';

function makeAq(overrides: Partial<AirQualityResponse> = {}): AirQualityResponse {
  return {
    provider: 'Open-Meteo Air Quality API',
    providerAdapter: 'open-meteo',
    fetchedAt: new Date(NOW_MS).toISOString(),
    observedAt: FRESH,
    timezone: 'Asia/Kolkata',
    cached: false,
    stale: false,
    latitude: 28.6139,
    longitude: 77.209,
    usAqi: {
      scale: 'us_aqi',
      scaleName: 'US EPA AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 35,
      category: 'Good',
      severity: 'good',
      maxScaleLabel: '0–500',
      isOfficialIndiaCpcb: false,
    },
    europeanAqi: {
      scale: 'european_aqi',
      scaleName: 'European AQI (via Open-Meteo)',
      provider: 'Open-Meteo Air Quality API',
      value: 18,
      category: 'Good',
      severity: 'good',
      maxScaleLabel: '0–100+',
      isOfficialIndiaCpcb: false,
    },
    pollutants: {
      pm25: { value: 9, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: 20, unit: 'µg/m³', label: 'PM10' },
      no2: { value: 18, unit: 'µg/m³', label: 'NO2' },
      ozone: { value: 42, unit: 'µg/m³', label: 'O3' },
      co: { value: 220, unit: 'µg/m³', label: 'CO' },
    },
    hourly: [
      {
        timeIso: '2026-11-29T08:00:00Z',
        localTimeLabel: '1:30 PM',
        localDateLabel: 'Nov 29',
        usAqi: 120,
        europeanAqi: 52,
        pm25: 42,
        pm10: 70,
      },
      {
        timeIso: '2026-11-29T10:00:00Z',
        localTimeLabel: '3:30 PM',
        localDateLabel: 'Nov 29',
        usAqi: 75,
        europeanAqi: 30,
        pm25: 22,
        pm10: 45,
      },
    ],
    missingFields: [],
    ...overrides,
  };
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    location: {
      name: 'New Delhi',
      admin1: 'Delhi',
      country: 'India',
      countryCode: 'IN',
      latitude: 28.6139,
      longitude: 77.209,
      timezone: 'Asia/Kolkata',
    },
    householdSize: 4,
    hasChildren: false,
    hasOlderAdults: true,
    hasRespiratorySensitivity: true,
    budgetPreference: 'zero_cost_first',
    heatingCookingFuel: 'lpg_piped_gas',
    commuteMethod: 'private_vehicle',
    commuteDistanceKm: 10,
    workArrangement: 'on_site',
    outdoorPreferences: ['walking'],
    indoorFacilities: ['kitchen_exhaust'],
    preferredAqiScale: 'us_aqi',
    updatedAt: FRESH,
    ...overrides,
  };
}

describe('recommendationService deterministic logic & integrity', () => {
  it('classifies all 4 scenarios and includes cost-tiered recommendations with impact fields', () => {
    const severeAq = makeAq({
      usAqi: {
        scale: 'us_aqi',
        scaleName: 'US EPA AQI (via Open-Meteo)',
        provider: 'Open-Meteo Air Quality API',
        value: 220,
        category: 'Very Unhealthy',
        severity: 'severe',
        maxScaleLabel: '0–500',
        isOfficialIndiaCpcb: false,
      },
      pollutants: {
        pm25: { value: 140, unit: 'µg/m³', label: 'PM2.5' },
        pm10: { value: 260, unit: 'µg/m³', label: 'PM10' },
        no2: { value: 45, unit: 'µg/m³', label: 'NO2' },
        ozone: { value: 40, unit: 'µg/m³', label: 'O3' },
        co: { value: 800, unit: 'µg/m³', label: 'CO' },
      },
    });

    const bundle = generateDeterministicRecommendations({
      airQuality: severeAq,
      weather: null,
      profile: makeProfile(),
      preferredScale: 'us_aqi',
      nowMs: NOW_MS,
    });

    assert.equal(bundle.reliable, true);
    assert.equal(bundle.scenario, 'SCENARIO_4_SEVERE');
    assert.equal(bundle.sections.length, 5);
    assert.equal(bundle.cleanAirWindow?.localTimeLabel, '3:30 PM');

    const allRecs = bundle.sections.flatMap((s) => s.recommendations);
    assert.ok(allRecs.some((r) => r.costTier === 'free'));
    assert.ok(allRecs.some((r) => r.costTier === 'low_cost_diy'));
    for (const rec of allRecs) {
      assert.ok(rec.action.length > 0);
      assert.ok(rec.why_it_matters.length > 0);
      assert.ok(rec.household_impact.length > 0);
      assert.ok(rec.community_impact.length > 0);
    }
  });

  it('treats US EPA AQI and European EEA AQI scales non-interchangeably for value 52', () => {
    const aq = makeAq({
      usAqi: {
        scale: 'us_aqi',
        scaleName: 'US EPA AQI (via Open-Meteo)',
        provider: 'Open-Meteo Air Quality API',
        value: 52,
        category: 'Moderate',
        severity: 'moderate',
        maxScaleLabel: '0–500',
        isOfficialIndiaCpcb: false,
      },
      europeanAqi: {
        scale: 'european_aqi',
        scaleName: 'European AQI (via Open-Meteo)',
        provider: 'Open-Meteo Air Quality API',
        value: 52,
        category: 'Moderate',
        severity: 'poor',
        maxScaleLabel: '0–100+',
        isOfficialIndiaCpcb: false,
      },
    });

    const us = classifyDecisionScenario(aq, 'us_aqi');
    const eu = classifyDecisionScenario(aq, 'european_aqi');
    assert.equal(us.scenario, 'SCENARIO_2_MODERATE');
    assert.equal(eu.scenario, 'SCENARIO_3_POOR');
  });

  it('fails closed on stale (>90 min) or out-of-range telemetry', () => {
    const staleAq = makeAq({
      observedAt: '2026-11-29T05:00:00Z',
    });
    const staleRes = generateDeterministicRecommendations({
      airQuality: staleAq,
      weather: null,
      profile: null,
      nowMs: NOW_MS,
    });
    assert.equal(staleRes.reliable, false);
    assert.equal(staleRes.scenario, 'UNAVAILABLE');
    assert.equal(staleRes.sections.length, 0);

    const badBoundsAq = makeAq({
      pollutants: {
        pm25: { value: -15, unit: 'µg/m³', label: 'PM2.5' },
        pm10: { value: 20, unit: 'µg/m³', label: 'PM10' },
        no2: { value: 18, unit: 'µg/m³', label: 'NO2' },
        ozone: { value: 40, unit: 'µg/m³', label: 'O3' },
        co: { value: 200, unit: 'µg/m³', label: 'CO' },
      },
    });
    const invalidRes = generateDeterministicRecommendations({
      airQuality: badBoundsAq,
      weather: null,
      profile: null,
      nowMs: NOW_MS,
    });
    assert.equal(invalidRes.reliable, false);
    assert.equal(invalidRes.dataValidation.airQualityStatus, 'invalid');
  });

  it('detects conflicting weather (snow at 32°C) and degrades confidence without breaking AQ plan', () => {
    const badWx: WeatherResponse = {
      provider: 'Open-Meteo Weather API',
      fetchedAt: new Date(NOW_MS).toISOString(),
      observedAt: FRESH,
      timezone: 'Asia/Kolkata',
      cached: false,
      latitude: 28.6139,
      longitude: 77.209,
      temperatureC: 32,
      relativeHumidityPct: 45,
      windSpeedKmh: 8,
      weatherCode: 73,
      weatherCondition: 'Moderate snowfall',
      inversionRisk: 'low',
    };

    const res = generateDeterministicRecommendations({
      airQuality: makeAq(),
      weather: badWx,
      profile: makeProfile(),
      nowMs: NOW_MS,
    });

    assert.equal(res.reliable, true);
    assert.equal(res.dataValidation.weatherStatus, 'conflicting');
    assert.equal(res.dataValidation.confidence, 'reduced');
  });

  it('omits children wording when hasChildren is false and tailors remote commute guidance', () => {
    const poorAq = makeAq({
      usAqi: {
        scale: 'us_aqi',
        scaleName: 'US EPA AQI (via Open-Meteo)',
        provider: 'Open-Meteo Air Quality API',
        value: 135,
        category: 'Unhealthy for Sensitive Groups',
        severity: 'poor',
        maxScaleLabel: '0–500',
        isOfficialIndiaCpcb: false,
      },
      pollutants: {
        pm25: { value: 48, unit: 'µg/m³', label: 'PM2.5' },
        pm10: { value: 85, unit: 'µg/m³', label: 'PM10' },
        no2: { value: 30, unit: 'µg/m³', label: 'NO2' },
        ozone: { value: 40, unit: 'µg/m³', label: 'O3' },
        co: { value: 400, unit: 'µg/m³', label: 'CO' },
      },
    });

    const olderOnly = makeProfile({
      hasChildren: false,
      hasOlderAdults: true,
      hasRespiratorySensitivity: false,
      commuteMethod: 'remote',
      commuteDistanceKm: 0,
      workArrangement: 'remote',
    });

    const res = generateDeterministicRecommendations({
      airQuality: poorAq,
      weather: null,
      profile: olderOnly,
      nowMs: NOW_MS,
    });

    const outdoor = res.sections.find((s) => s.period === 'outdoor')?.recommendations[0];
    assert.match(outdoor?.action ?? '', /older adults/i);
    assert.doesNotMatch(outdoor?.action ?? '', /children/i);

    const commute = res.sections.find((s) => s.period === 'commute')?.recommendations[0];
    assert.match(commute?.action ?? '', /local errands/i);
  });
});
