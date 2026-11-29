import { useCallback, useEffect, useState } from 'react';
import {
  explainPlan,
  fetchEnvironment,
  fetchHealth,
  fetchRecommendations,
} from '../services/apiClient';
import {
  loadFilterState,
  loadImpactRecords,
  loadSelectedLocation,
  loadUserProfile,
  saveFilterState,
  saveImpactRecords,
  saveSelectedLocation,
  saveUserProfile,
} from '../services/storageService';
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
} from '../types/airwise';

/**
 * Coordinates live telemetry, deterministic recommendations, Gemini briefings,
 * and privacy-first localStorage state across the AirWise application.
 */
export function useAirWiseWorkspace(onProfileSavedRedirect: () => void) {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadUserProfile());
  const [location, setLocation] = useState<SelectedLocation>(() => loadSelectedLocation());
  const [preferredScale, setPreferredScale] = useState<AqiScale>(
    () => loadUserProfile()?.preferredAqiScale ?? 'us_aqi'
  );

  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [envLoading, setEnvLoading] = useState(false);
  const [envError, setEnvError] = useState('');

  const [recommendationBundle, setRecommendationBundle] = useState<RecommendationBundle | null>(
    null
  );
  const [recLoading, setRecLoading] = useState(false);

  const [explanation, setExplanation] = useState<RecommendationExplanationResponse | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState('');

  const [filterState, setFilterState] = useState<FilterMaintenanceState>(() => loadFilterState());
  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>(() => loadImpactRecords());
  const [aiConfigured, setAiConfigured] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then((h) => setAiConfigured(Boolean(h.providers?.aiAssistantConfigured)))
      .catch(() => setAiConfigured(false));
  }, []);

  const refreshEnvironment = useCallback(
    async (target: SelectedLocation = location, refresh = true) => {
      setEnvLoading(true);
      setEnvError('');
      try {
        const bundle = await fetchEnvironment(target, refresh);
        setAirQuality(bundle.airQuality);
        setWeather(bundle.weather);
        if (bundle.errors.airQuality || bundle.errors.weather) {
          setEnvError([bundle.errors.airQuality, bundle.errors.weather].filter(Boolean).join(' '));
        }
      } catch (err) {
        setEnvError(
          err instanceof Error ? err.message : 'Unable to reach environmental telemetry API.'
        );
      } finally {
        setEnvLoading(false);
      }
    },
    [location]
  );

  useEffect(() => {
    let active = true;
    fetchEnvironment(location, false)
      .then((bundle) => {
        if (!active) return;
        setAirQuality(bundle.airQuality);
        setWeather(bundle.weather);
        setEnvError([bundle.errors.airQuality, bundle.errors.weather].filter(Boolean).join(' '));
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
    fetchRecommendations({ location, airQuality, weather, profile, preferredScale })
      .then((res) => {
        if (!active) return;
        setRecommendationBundle(res);
        setExplanation(null);
        setExplainError('');
      })
      .catch(() => {
        // Retain prior bundle gracefully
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
    onProfileSavedRedirect();
  };

  return {
    profile,
    location,
    preferredScale,
    airQuality,
    weather,
    envLoading,
    envError,
    recommendationBundle,
    recLoading,
    explanation,
    explaining,
    explainError,
    filterState,
    impactRecords,
    aiConfigured,
    refreshEnvironment,
    handleSelectLocation,
    handleChangeScale,
    handleExplainPlan,
    handleSaveFilterState,
    handleLogImpact,
    handleClearHistory,
    handleSaveProfile,
  };
}
