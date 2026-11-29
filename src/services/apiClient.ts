import type {
  AirQualityResponse,
  AqiScale,
  ChatRequest,
  ChatResponse,
  CommuteEmissionFactors,
  CommuteCalculationResponse,
  CommunityEstimateRequest,
  CommunityEstimateResponse,
  EnvironmentBundle,
  RecommendationBundle,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/airwise';

const REQUEST_TIMEOUT_MS = 12000;

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchHealth(): Promise<{
  status: string;
  providers: { aiAssistantConfigured: boolean; airQuality: string };
}> {
  return fetchJson('/api/health');
}

export async function searchCities(query: string): Promise<SelectedLocation[]> {
  return fetchJson(`/api/geocode?q=${encodeURIComponent(query)}`);
}

export async function fetchEnvironment(
  location: SelectedLocation,
  refresh = false
): Promise<EnvironmentBundle> {
  const params = new URLSearchParams({
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name,
    country: location.country,
    countryCode: location.countryCode,
    timezone: location.timezone || 'UTC',
  });
  if (location.admin1) params.set('admin1', location.admin1);
  if (refresh) params.set('refresh', 'true');
  return fetchJson(`/api/environment?${params.toString()}`);
}

export async function fetchRecommendations(params: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationBundle> {
  return fetchJson('/api/recommendations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function explainPlan(params: {
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  profile: UserProfile | null;
  preferredScale: AqiScale;
}): Promise<RecommendationExplanationResponse> {
  return fetchJson('/api/recommendations/explain', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function calculateCommute(params: {
  distanceKm: number;
  roundTrip: boolean;
  usAqi: number | null;
  pm25: number | null;
  customFactors?: Partial<CommuteEmissionFactors>;
}): Promise<CommuteCalculationResponse> {
  return fetchJson('/api/commute/calculate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function estimateCommunityImpact(
  params: CommunityEstimateRequest
): Promise<CommunityEstimateResponse> {
  return fetchJson('/api/community/estimate', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function sendChatMessage(params: ChatRequest): Promise<ChatResponse> {
  return fetchJson('/api/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}
