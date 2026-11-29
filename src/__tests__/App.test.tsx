import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { IndoorAirModule } from '../components/dashboard/IndoorAirModule';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import { DEFAULT_FILTER_STATE, PRESET_CITIES } from '../services/storageService';

const MOCK_AQ = {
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

const MOCK_WX = {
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

    const landingAxe = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(landingAxe.violations).toEqual([]);

    await user.click(screen.getByRole('button', { name: /Open Action Workspace/i }));
    expect(screen.getByRole('tablist')).toBeInTheDocument();

    const workspaceAxe = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(workspaceAxe.violations).toEqual([]);
  });

  it('displays cost-tiered indoor air hacks including DIY Corsi-Rosenthal filter and passes axe-core', async () => {
    const { container } = render(
      <IndoorAirModule
        airQuality={MOCK_AQ as never}
        profile={null}
        filterState={DEFAULT_FILTER_STATE}
        onSaveFilterState={() => {}}
      />
    );

    expect(screen.getByText(/DIY Corsi-Rosenthal Box-Fan Filter/i)).toBeInTheDocument();
    expect(screen.getByText(/Keep Windows Sealed/i)).toBeInTheDocument();
    expect(screen.getByText(/2:00 PM/i)).toBeInTheDocument();

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    });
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
});
