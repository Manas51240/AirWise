import { useCallback, useEffect, useState } from 'react';
import { InfoModal } from './components/InfoModal';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { WorkspacePage, type WorkspaceTab } from './pages/WorkspacePage';
import {
  explainPlan,
  fetchEnvironment,
  fetchHealth,
  fetchRecommendations,
} from './services/apiClient';
import {
  loadFilterState,
  loadImpactRecords,
  loadSelectedLocation,
  loadUserProfile,
  saveFilterState,
  saveImpactRecords,
  saveSelectedLocation,
  saveUserProfile,
} from './services/storageService';
import type {
  AirQualityResponse,
  AqiScale,
  FilterMaintenanceState,
  ImpactRecord,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from './types/airwise';

export function App() {
  const [view, setView] = useState<'landing' | 'workspace'>('landing');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [aboutOpen, setAboutOpen] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(() => loadUserProfile());
  const [location, setLocation] = useState<SelectedLocation>(() => loadSelectedLocation());
  const [preferredScale, setPreferredScale] = useState<AqiScale>(
    () => loadUserProfile()?.preferredAqiScale ?? 'us_aqi'
  );

  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState('');

  const [recommendationBundle, setRecommendationBundle] =
    useState<RecommendationBundle | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  const [explanation, setExplanation] =
    useState<RecommendationExplanationResponse | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');

  const [filterState, setFilterState] = useState<FilterMaintenanceState>(() =>
    loadFilterState()
  );
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>(() =>
    loadImpactRecords()
  );
  const [aiConfigured, setAiConfigured] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then((h) => setAiConfigured(Boolean(h.providers?.aiAssistantConfigured)))
      .catch(() => setAiConfigured(false));
  }, []);

  const loadEnvForLocation = useCallback(
    async (target: SelectedLocation, refresh = false) => {
      setEnvLoading(true);
      setEnvError('');
      try {
        const bundle = await fetchEnvironment(target, refresh);
        setAirQuality(bundle.airQuality);
        setWeather(bundle.weather);
        if (bundle.errors.airQuality || bundle.errors.weather) {
          setEnvError(
            [bundle.errors.airQuality, bundle.errors.weather].filter(Boolean).join(' ')
          );
        }
      } catch (err) {
        setEnvError(
          err instanceof Error ? err.message : 'Unable to reach environmental telemetry API.'
        );
      } finally {
        setEnvLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    fetchEnvironment(location, false)
      .then((bundle) => {
        if (!active) return;
        setAirQuality(bundle.airQuality);
        setWeather(bundle.weather);
        setEnvError(
          [bundle.errors.airQuality, bundle.errors.weather].filter(Boolean).join(' ')
        );
      })
      .catch((err) => {
        if (!active) return;
        setEnvError(
          err instanceof Error ? err.message : 'Unable to reach environmental telemetry API.'
        );
      })
      .finally(() => {
        if (active) setEnvLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location]);

  useEffect(() => {
    let active = true;
    fetchRecommendations({
      location,
      airQuality,
      weather,
      profile,
      preferredScale,
    })
      .then((res) => {
        if (!active) return;
        setRecommendationBundle(res);
        setExplanation(null);
        setExplainError('');
      })
      .catch(() => {
        // Keep current bundle or let panel show empty state
      })
      .finally(() => {
        if (active) setRecLoading(false);
      });

    return () => {
      active = false;
    };
  }, [location, airQuality, weather, profile, preferredScale]);

  const handleSelectLocation = (next: SelectedLocation) => {
    setLocation(next);
    saveSelectedLocation(next);
  };

  const handleChangeScale = (scale: AqiScale) => {
    setPreferredScale(scale);
    if (profile) {
      const updated = { ...profile, preferredAqiScale: scale };
      setProfile(updated);
      saveUserProfile(updated);
    }
  };

  const handleExplainPlan = async () => {
    setExplaining(true);
    setExplainError('');
    try {
      const res = await explainPlan({
        location,
        airQuality,
        weather,
        profile,
        preferredScale,
      });
      setExplanation(res);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Unable to explain plan.');
    } finally {
      setExplaining(false);
    }
  };

  const handleSaveFilterState = (next: FilterMaintenanceState) => {
    setFilterState(next);
    saveFilterState(next);
  };

  const handleLogImpact = (rec: ImpactRecord) => {
    setImpactRecords((prev) => {
      const next = [rec, ...prev];
      saveImpactRecords(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    setImpactRecords([]);
    saveImpactRecords([]);
  };

  const handleSaveProfile = (next: UserProfile) => {
    setProfile(next);
    saveUserProfile(next);
    setPreferredScale(next.preferredAqiScale);
    if (
      next.location.name !== location.name ||
      Math.abs(next.location.latitude - location.latitude) > 0.01
    ) {
      setLocation(next.location);
      saveSelectedLocation(next.location);
    }
    setActiveTab('plan');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Navbar
        view={view}
        onNavigate={setView}
        preferredScale={preferredScale}
        onChangeScale={handleChangeScale}
        onOpenAbout={() => setAboutOpen(true)}
      />

      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {view === 'landing' ? (
          <LandingPage
            location={location}
            airQuality={airQuality}
            weather={weather}
            preferredScale={preferredScale}
            loading={envLoading}
            error={envError}
            onRefresh={() => void loadEnvForLocation(location, true)}
            onEnterWorkspace={(tab) => {
              if (tab) setActiveTab(tab as WorkspaceTab);
              setView('workspace');
            }}
          />
        ) : (
          <WorkspacePage
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            location={location}
            airQuality={airQuality}
            weather={weather}
            preferredScale={preferredScale}
            envLoading={envLoading}
            envError={envError}
            profile={profile}
            recommendationBundle={recommendationBundle}
            recLoading={recLoading}
            explanation={explanation}
            explaining={explaining}
            explainError={explainError}
            filterState={filterState}
            impactRecords={impactRecords}
            aiConfigured={aiConfigured}
            onSelectLocation={handleSelectLocation}
            onRefreshEnv={() => void loadEnvForLocation(location, true)}
            onExplainPlan={() => void handleExplainPlan()}
            onSaveFilterState={handleSaveFilterState}
            onLogImpact={handleLogImpact}
            onClearHistory={handleClearHistory}
            onSaveProfile={handleSaveProfile}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-600">
        <div className="mx-auto max-w-7xl px-4">
          AirWise Commons · Environmental guidance is informational and not a substitute for
          medical advice. Live telemetry via Open-Meteo.
        </div>
      </footer>

      <InfoModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}

export default App;
