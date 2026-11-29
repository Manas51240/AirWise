import { Router, type Request, type Response } from 'express';
import type {
  AirQualityResponse,
  AqiScale,
  ChatTurn,
  CommuteEmissionFactors,
  CommuteMethod,
  EnvironmentBundle,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  airQualityProvider,
  getCachedAirQuality,
} from '../services/airQualityService.js';
import { calculateCommunityImpact } from '../services/communityService.js';
import { calculateSustainableCommute } from '../services/environmentalImpactService.js';
import {
  explainRecommendationBundle,
  generateGroundedChatReply,
  isGeminiConfigured,
} from '../services/geminiService.js';
import { searchLocations } from '../services/geocodingService.js';
import { generateDeterministicRecommendations } from '../services/recommendationService.js';
import { fetchWeather, getCachedWeather } from '../services/weatherService.js';
import {
  parseBoundedNumber,
  parseLatitude,
  parseLongitude,
  sanitizeText,
  sanitizeTimezone,
  validateLocation,
  validateUserProfile,
} from '../utils/validation.js';

const router = Router();

const standardLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: 'Too many requests. Please wait a minute before trying again.',
});

const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: 'Too many AI assistant requests in one minute. Please pause briefly.',
});

/**
 * Resolves authoritative server telemetry for a location from cache (or fresh fetch if needed)
 * before falling back to validated snapshot payloads.
 */
async function resolveTelemetryForRequest(body: Record<string, unknown>): Promise<{
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
}> {
  let location: SelectedLocation | null = null;
  if (body.location) {
    const locCheck = validateLocation(body.location);
    if (locCheck.location) location = locCheck.location;
  }

  let airQuality: AirQualityResponse | null = null;
  let weather: WeatherResponse | null = null;

  if (location) {
    airQuality = getCachedAirQuality(
      location.latitude,
      location.longitude,
      location.timezone
    );
    weather = getCachedWeather(
      location.latitude,
      location.longitude,
      location.timezone
    );

    if (!airQuality && !body.airQuality) {
      try {
        airQuality = await airQualityProvider.fetchAirQuality(
          location.latitude,
          location.longitude,
          { countryCode: location.countryCode, timezone: location.timezone }
        );
      } catch {
        // Handled cleanly by deterministic validator
      }
    }
    if (!weather && !body.weather) {
      try {
        weather = await fetchWeather(location.latitude, location.longitude, {
          timezone: location.timezone,
        });
      } catch {
        // Handled cleanly by deterministic validator
      }
    }
  }

  if (!airQuality && body.airQuality && typeof body.airQuality === 'object') {
    airQuality = body.airQuality as AirQualityResponse;
  }
  if (!weather && body.weather && typeof body.weather === 'object') {
    weather = body.weather as WeatherResponse;
  }

  return { location, airQuality, weather };
}

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    providers: {
      airQuality: airQualityProvider.displayName,
      weather: 'Open-Meteo Weather API',
      geocoding: 'Open-Meteo Geocoding API',
      aiAssistantConfigured: isGeminiConfigured(),
    },
  });
});

router.get('/geocode', standardLimiter, async (req: Request, res: Response) => {
  const query = sanitizeText(req.query.q, 80);
  if (query.length < 2) {
    res.status(400).json({
      error: 'Please enter at least 2 characters to search for a city.',
    });
    return;
  }

  try {
    const result = await searchLocations(query);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to search locations.';
    const explicitStatus = (err as Error & { statusCode?: number }).statusCode;
    res.status(explicitStatus ?? 502).json({ error: message });
  }
});

router.get('/environment', standardLimiter, async (req: Request, res: Response) => {
  const lat = parseLatitude(req.query.lat);
  const lon = parseLongitude(req.query.lon);

  if (lat === null || lon === null) {
    res.status(400).json({
      error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
    });
    return;
  }

  const cityName = sanitizeText(req.query.city, 80) || 'Selected Location';
  const admin1 = sanitizeText(req.query.admin1, 80) || undefined;
  const country = sanitizeText(req.query.country, 80) || 'Unknown';
  const countryCode = sanitizeText(req.query.countryCode, 6).toUpperCase();
  const timezone = sanitizeTimezone(req.query.timezone);
  const bypassCache = req.query.refresh === 'true';

  const location: SelectedLocation = {
    name: cityName,
    admin1,
    country,
    countryCode,
    latitude: lat,
    longitude: lon,
    timezone,
  };

  const [aqOutcome, wxOutcome] = await Promise.allSettled([
    airQualityProvider.fetchAirQuality(lat, lon, {
      countryCode,
      timezone,
      bypassCache,
    }),
    fetchWeather(lat, lon, { timezone, bypassCache }),
  ]);

  const errors: EnvironmentBundle['errors'] = {};
  let airQuality: AirQualityResponse | null = null;
  let weather: WeatherResponse | null = null;

  if (aqOutcome.status === 'fulfilled') {
    airQuality = aqOutcome.value;
  } else {
    errors.airQuality =
      aqOutcome.reason instanceof Error
        ? aqOutcome.reason.message
        : 'Unable to fetch live air-quality data.';
  }

  if (wxOutcome.status === 'fulfilled') {
    weather = wxOutcome.value;
  } else {
    errors.weather =
      wxOutcome.reason instanceof Error
        ? wxOutcome.reason.message
        : 'Unable to fetch live weather data.';
  }

  const bundle: EnvironmentBundle = {
    location,
    airQuality,
    weather,
    errors,
  };

  if (!airQuality && !weather) {
    res.status(502).json({
      error:
        errors.airQuality ||
        errors.weather ||
        'Live air quality and weather services are currently unavailable.',
      bundle,
    });
    return;
  }

  res.json(bundle);
});

router.post('/recommendations', standardLimiter, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid recommendation request body.' });
    return;
  }

  let validatedProfile: UserProfile | null = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return;
    }
    validatedProfile = check.profile;
  }

  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const { airQuality, weather } = await resolveTelemetryForRequest(body);

  const bundle = generateDeterministicRecommendations({
    airQuality,
    weather,
    profile: validatedProfile,
    preferredScale,
  });

  res.json(bundle);
});

router.post('/recommendations/explain', aiLimiter, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid explanation request body.' });
    return;
  }

  let validatedProfile: UserProfile | null = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return;
    }
    validatedProfile = check.profile;
  }

  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const { location, airQuality, weather } = await resolveTelemetryForRequest(body);

  try {
    const result = await explainRecommendationBundle({
      location,
      airQuality,
      weather,
      profile: validatedProfile,
      preferredScale,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate explanation.';
    const status = (err as Error & { statusCode?: number }).statusCode ?? 502;
    res.status(status).json({ error: message });
  }
});

router.post('/commute/calculate', standardLimiter, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid commute calculation request body.' });
    return;
  }

  const distanceKm = parseBoundedNumber(body.distanceKm, 0.1, 250);
  if (distanceKm === null) {
    res.status(400).json({
      error: 'One-way commute distance must be between 0.1 and 250 km.',
    });
    return;
  }

  const roundTrip = body.roundTrip !== false;
  const usAqi = parseBoundedNumber(body.usAqi, 0, 500);
  const pm25 = parseBoundedNumber(body.pm25, 0, 2000);

  const customFactors: Partial<CommuteEmissionFactors> = {};
  if (body.customFactors && typeof body.customFactors === 'object') {
    const raw = body.customFactors as Record<string, unknown>;
    const modes: Array<Exclude<CommuteMethod, 'remote'>> = [
      'private_vehicle',
      'carpool',
      'public_transit',
      'cycling',
      'walking',
    ];
    for (const mode of modes) {
      const parsed = parseBoundedNumber(raw[mode], 0, 1000);
      if (parsed !== null) customFactors[mode] = parsed;
    }
  }

  const result = calculateSustainableCommute({
    distanceKm,
    roundTrip,
    usAqi,
    pm25,
    customFactors,
  });

  res.json(result);
});

router.post('/community/estimate', standardLimiter, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid community estimate request body.' });
    return;
  }

  const participatingHouseholds = parseBoundedNumber(body.participatingHouseholds, 2, 500);
  const avgCommuteDistanceKm = parseBoundedNumber(body.avgCommuteDistanceKm, 0.5, 100);
  const schoolCarpoolDaysPerWeek = parseBoundedNumber(body.schoolCarpoolDaysPerWeek, 0, 7);
  const cleanBurnAvoidedKgPerWeek = parseBoundedNumber(body.cleanBurnAvoidedKgPerWeek, 0, 500);

  if (
    participatingHouseholds === null ||
    avgCommuteDistanceKm === null ||
    schoolCarpoolDaysPerWeek === null ||
    cleanBurnAvoidedKgPerWeek === null
  ) {
    res.status(400).json({
      error:
        'Community estimate inputs are out of bounds (households 2–500, distance 0.5–100 km, carpool days 0–7, biomass avoided 0–500 kg).',
    });
    return;
  }

  const usAqi = parseBoundedNumber(body.usAqi, 0, 500);
  const locationName = sanitizeText(body.locationName, 60);

  const result = calculateCommunityImpact({
    participatingHouseholds,
    avgCommuteDistanceKm,
    schoolCarpoolDaysPerWeek,
    cleanBurnAvoidedKgPerWeek,
    locationName,
    usAqi,
  });

  res.json(result);
});

router.post('/chat', aiLimiter, async (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid chat request body.' });
    return;
  }

  const message = sanitizeText(body.message, 500);
  if (!message) {
    res.status(400).json({ error: 'Please enter a non-empty question.' });
    return;
  }

  let validatedProfile: UserProfile | null = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return;
    }
    validatedProfile = check.profile;
  }

  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const history: ChatTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (item): item is ChatTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as ChatTurn).role === 'user' || (item as ChatTurn).role === 'assistant') &&
            typeof (item as ChatTurn).content === 'string'
        )
        .slice(-10)
    : [];

  const { location, airQuality, weather } = await resolveTelemetryForRequest(body);

  try {
    const reply = await generateGroundedChatReply({
      message,
      history,
      location,
      profile: validatedProfile,
      preferredScale,
      airQuality,
      weather,
    });
    res.json(reply);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unable to generate chat response.';
    const status = (err as Error & { statusCode?: number }).statusCode ?? 502;
    res.status(status).json({ error: errMsg });
  }
});

export default router;
