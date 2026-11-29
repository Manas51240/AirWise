import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { CitySearchInput } from '../components/CitySearchInput';
import { InfoModal } from '../components/InfoModal';
import { AirQualityForecastChart } from '../components/charts/AirQualityForecastChart';
import { CommunityHubModule } from '../components/dashboard/CommunityHubModule';
import { DashboardOverview } from '../components/dashboard/DashboardOverview';
import { EnvironmentalImpactModule } from '../components/dashboard/EnvironmentalImpactModule';
import { IndoorAirModule } from '../components/dashboard/IndoorAirModule';
import { RecommendationsPanel } from '../components/dashboard/RecommendationsPanel';
import { SustainableCommuteModule } from '../components/dashboard/SustainableCommuteModule';
import { GeminiChatPanel } from '../components/chat/GeminiChatPanel';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import { DEFAULT_FILTER_STATE, PRESET_CITIES } from '../services/storageService';
import type { AirQualityResponse, WeatherResponse } from '../types/airwise';

// jsdom does not compute CSS layout/colors for axe color-contrast checks
const AXE_JSDOM_CONFIG = { rules: { 'color-contrast': { enabled: false } } };

const MOCK_AQ: AirQualityResponse = {
  provider: 'Open-Meteo Air Quality API',
  providerAdapter: 'open-meteo',
  fetchedAt: new Date().toISOString(),
  observedAt: new Date().toISOString(),
  timezone: 'Asia/Kolkata',
  cached: false,
  stale: false,
  latitude: 28.6139,
  longitude: 77.209,
  usAqi: {
    scale: 'us_aqi',
    scaleName: 'US EPA AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: 165,
    category: 'Unhealthy',
    severity: 'severe',
    maxScaleLabel: '0–500',
    isOfficialIndiaCpcb: false,
  },
  europeanAqi: {
    scale: 'european_aqi',
    scaleName: 'European AQI (via Open-Meteo)',
    provider: 'Open-Meteo Air Quality API',
    value: 72,
    category: 'Poor',
    severity: 'severe',
    maxScaleLabel: '0–100+',
    isOfficialIndiaCpcb: false,
  },
  pollutants: {
    pm25: { value: 82, unit: 'µg/m³', label: 'PM2.5' },
    pm10: { value: 145, unit: 'µg/m³', label: 'PM10' },
    no2: { value: 42, unit: 'µg/m³', label: 'NO2' },
    ozone: { value: 38, unit: 'µg/m³', label: 'O3' },
    co: { value: 650, unit: 'µg/m³', label: 'CO' },
  },
  hourly: [
    {
      timeIso: new Date().toISOString(),
      localTimeLabel: '2:00 PM',
      localDateLabel: 'Nov 29',
      usAqi: 120,
      europeanAqi: 52,
      pm25: 44,
      pm10: 80,
    },
  ],
  missingFields: [],
};

const MOCK_WX: WeatherResponse = {
  provider: 'Open-Meteo Weather API',
  fetchedAt: new Date().toISOString(),
  observedAt: new Date().toISOString(),
  timezone: 'Asia/Kolkata',
  cached: false,
  latitude: 28.6139,
  longitude: 77.209,
  temperatureC: 14,
  relativeHumidityPct: 82,
  windSpeedKmh: 3.5,
  weatherCode: 45,
  weatherCondition: 'Fog',
  inversionRisk: 'high',
};

describe('AirWise Commons UI & WCAG Accessibility Suite', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/health')) {
          return new Response(
            JSON.stringify({
              status: 'ok',
              providers: { aiAssistantConfigured: false, airQuality: 'Open-Meteo' },
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/geocode')) {
          return new Response(JSON.stringify([PRESET_CITIES[3]]), { status: 200 });
        }
        if (url.includes('/api/environment')) {
          return new Response(
            JSON.stringify({
              location: PRESET_CITIES[0],
              airQuality: MOCK_AQ,
              weather: MOCK_WX,
              errors: {},
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/commute/calculate')) {
          return new Response(
            JSON.stringify({
              distanceKm: 8,
              roundTrip: true,
              effectiveDistanceKm: 16,
              baselineCarEmissionsKg: 2.74,
              recommendedMethod: 'public_transit',
              aqiGuardrailTriggered: true,
              aqiGuardrailMessage: 'Live AQI guardrail active.',
              measurementNote: 'Estimated from DEFRA factors.',
              options: [
                {
                  method: 'public_transit',
                  label: 'Public Transit (Metro / Bus)',
                  emissionFactorGPerKm: 41,
                  tripDistanceKm: 16,
                  tripEmissionsKg: 0.66,
                  co2AvoidedVsCarKg: 2.08,
                  outdoorSuitable: true,
                  suitabilityNote: 'Enclosed mode.',
                  recommended: true,
                },
                {
                  method: 'walking',
                  label: 'Walking',
                  emissionFactorGPerKm: 0,
                  tripDistanceKm: 16,
                  tripEmissionsKg: 0,
                  co2AvoidedVsCarKg: 2.74,
                  outdoorSuitable: false,
                  suitabilityNote: 'Blocked by live AQI guardrail.',
                  recommended: false,
                },
              ],
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/community/estimate')) {
          return new Response(
            JSON.stringify({
              participatingHouseholds: 12,
              weeklyCarTripsAvoided: 64,
              weeklyVehicleKmAvoided: 384,
              weeklyCo2AvoidedKg: 65.66,
              monthlyCo2AvoidedKg: 282.34,
              weeklyLocalTailpipePm25AvoidedG: 10.75,
              weeklyBiomassPm25AvoidedG: 212.5,
              totalEstimatedPm25AvoidedG: 223.25,
              bulletinText: '[AirWise Community Clean-Air Bulletin — New Delhi]',
              methodologyNote: 'Estimated using DEFRA/EPA factors.',
            }),
            { status: 200 }
          );
        }
        if (url.includes('/api/recommendations')) {
          return new Response(
            JSON.stringify({
              reliable: true,
              scenario: 'SCENARIO_4_SEVERE',
              scenarioTitle: 'Severe Winter Smog — Maximum Respiratory Protection Mode',
              scaleUsed: 'us_aqi',
              scaleName: 'US EPA AQI (via Open-Meteo)',
              aqiValue: 165,
              aqiCategory: 'Unhealthy',
              severity: 'severe',
              decisionBasis: 'US EPA AQI: 165',
              generatedAt: new Date().toISOString(),
              dataValidation: {
                airQualityStatus: 'valid',
                weatherStatus: 'valid',
                confidence: 'high',
                warnings: [],
              },
              weatherModifiers: ['High thermal inversion risk'],
              cleanAirWindow: {
                localTimeLabel: '2:00 PM',
                pm25: 44,
                usAqi: 120,
                europeanAqi: 52,
                summary: '2:00 PM (Nov 29) — lowest 24h forecast',
              },
              safetyRulesLocked: [],
              sections: [],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );
  });

  it('renders landing view, navigates to workspace, and passes axe-core accessibility checks', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Unhealthy/i)).toBeInTheDocument();
    });

    const landingAxe = await axe.run(container, AXE_JSDOM_CONFIG);
    expect(landingAxe.violations).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Open Action Workspace/i }));
    expect(await screen.findByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const workspaceAxe = await axe.run(container, AXE_JSDOM_CONFIG);
    expect(workspaceAxe.violations).toEqual([]);
  });

  it('displays cost-tiered indoor air hacks including DIY Corsi-Rosenthal filter and passes axe-core', async () => {
    const { container } = render(
      <IndoorAirModule
        airQuality={MOCK_AQ}
        profile={null}
        filterState={DEFAULT_FILTER_STATE}
        onSaveFilterState={() => {}}
      />
    );

    expect(screen.getByText(/DIY Corsi-Rosenthal Box-Fan Filter/i)).toBeInTheDocument();
    expect(screen.getByText(/Keep Windows Sealed/i)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemin', '0');

    const results = await axe.run(container, AXE_JSDOM_CONFIG);
    expect(results.violations).toEqual([]);
  });

  it('validates household profile form inputs cleanly and exposes accessible alerts', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <OnboardingProfileForm
        initialProfile={null}
        activeLocation={PRESET_CITIES[0]}
        preferredScale="us_aqi"
        onSaveProfile={onSave}
      />
    );

    const sizeInput = screen.getByLabelText(/Household Size/i);
    await user.clear(sizeInput);
    await user.type(sizeInput, '0');
    await user.click(screen.getByRole('button', { name: /Save Profile/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/between 1 and 20/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('renders Commute guardrail, Community Hub bulletin, and Forecast Data Table with 0 axe violations', async () => {
    const user = userEvent.setup();
    const onLog = vi.fn();

    const commuteView = render(
      <SustainableCommuteModule airQuality={MOCK_AQ} profile={null} onLogImpact={onLog} />
    );
    await waitFor(() => {
      expect(screen.getByText(/Public Transit/i)).toBeInTheDocument();
    });
    expect(await axe.run(commuteView.container, AXE_JSDOM_CONFIG)).toHaveProperty('violations', []);

    const communityView = render(
      <CommunityHubModule location={PRESET_CITIES[0]} airQuality={MOCK_AQ} onLogImpact={onLog} />
    );
    await waitFor(() => {
      expect(screen.getByText(/Shareable Neighborhood Clean-Air Bulletin/i)).toBeInTheDocument();
    });
    expect(await axe.run(communityView.container, AXE_JSDOM_CONFIG)).toHaveProperty(
      'violations',
      []
    );

    const chartView = render(
      <AirQualityForecastChart
        hourly={MOCK_AQ.hourly}
        scale="us_aqi"
        metricMode="aqi"
        timezone="Asia/Kolkata"
      />
    );
    await user.click(screen.getByRole('button', { name: /View Accessible Data Table/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(await axe.run(chartView.container, AXE_JSDOM_CONFIG)).toHaveProperty('violations', []);
  });

  it('supports keyboard navigation on CitySearchInput combobox and Escape close on InfoModal', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<CitySearchInput selectedLocation={PRESET_CITIES[0]} onSelectLocation={onSelect} />);

    const input = screen.getByRole('combobox');
    await user.type(input, 'Lon');
    await waitFor(() => {
      expect(screen.getByRole('listbox')).toBeInTheDocument();
    });
    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith(PRESET_CITIES[3]);

    const onClose = vi.fn();
    render(<InfoModal open={true} onClose={onClose} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('renders RecommendationsPanel, GeminiChatPanel, DashboardOverview & EnvironmentalImpactModule cleanly', async () => {
    const user = userEvent.setup();
    const onLog = vi.fn();
    const onClear = vi.fn();

    const overviewView = render(
      <DashboardOverview
        location={PRESET_CITIES[0]}
        airQuality={MOCK_AQ}
        weather={MOCK_WX}
        preferredScale="us_aqi"
        loading={false}
        error=""
        onSelectLocation={() => {}}
        onRefresh={() => {}}
      />
    );
    expect(screen.getByText(/24-Hour Local Air Quality Trend/i)).toBeInTheDocument();
    expect(await axe.run(overviewView.container, AXE_JSDOM_CONFIG)).toHaveProperty(
      'violations',
      []
    );

    const impactView = render(
      <EnvironmentalImpactModule records={[]} onLogImpact={onLog} onClearHistory={onClear} />
    );
    await user.click(screen.getByRole('button', { name: /Used metro\/bus/i }));
    expect(onLog).toHaveBeenCalled();
    expect(await axe.run(impactView.container, AXE_JSDOM_CONFIG)).toHaveProperty('violations', []);

    const planView = render(
      <RecommendationsPanel
        bundle={{
          reliable: true,
          scenario: 'SCENARIO_4_SEVERE',
          scenarioTitle: 'Severe Winter Smog',
          scaleUsed: 'us_aqi',
          scaleName: 'US EPA AQI',
          aqiValue: 165,
          aqiCategory: 'Unhealthy',
          severity: 'severe',
          decisionBasis: 'US EPA AQI: 165',
          generatedAt: new Date().toISOString(),
          dataValidation: {
            airQualityStatus: 'valid',
            weatherStatus: 'valid',
            confidence: 'high',
            warnings: [],
          },
          weatherModifiers: ['High thermal inversion risk'],
          cleanAirWindow: {
            localTimeLabel: '2:00 PM',
            pm25: 44,
            usAqi: 120,
            europeanAqi: 52,
            summary: '2:00 PM (Nov 29)',
          },
          safetyRulesLocked: [],
          sections: [
            {
              period: 'morning',
              label: 'Morning',
              timeWindow: '6:00 AM – 10:00 AM',
              recommendations: [
                {
                  id: 'r1',
                  title: 'Hold Morning Window Opening',
                  priority: 'critical',
                  category: 'routine',
                  costTier: 'free',
                  action: 'Keep windows sealed until midday.',
                  why_it_matters: 'Inversion traps smog.',
                  household_impact: 'Lowers indoor PM2.5.',
                  community_impact: 'Shared clean-air window.',
                  measurement_basis: 'EPA',
                  benefit_measurement_type: 'estimated',
                },
              ],
            },
          ],
        }}
        loading={false}
        explanation={null}
        explaining={false}
        explainError=""
        onExplainPlan={() => {}}
      />
    );
    expect(screen.getByText(/Hold Morning Window Opening/i)).toBeInTheDocument();
    expect(await axe.run(planView.container, AXE_JSDOM_CONFIG)).toHaveProperty('violations', []);

    const chatView = render(
      <GeminiChatPanel
        location={PRESET_CITIES[0]}
        airQuality={MOCK_AQ}
        weather={MOCK_WX}
        profile={null}
        preferredScale="us_aqi"
        aiConfigured={true}
      />
    );
    expect(screen.getByText(/Gemini Live \+ Locked Rules/i)).toBeInTheDocument();
    expect(await axe.run(chatView.container, AXE_JSDOM_CONFIG)).toHaveProperty('violations', []);
  });
});
