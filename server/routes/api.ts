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
import { airQualityProvider, getCachedAirQuality } from '../services/airQualityService.js';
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

function sendUpstreamError(res: Response, err: unknown, fallbackMessage: string): void {
  const message = err instanceof Error ? err.message : fallbackMessage;
  const status = (err as Error & { statusCode?: number }).statusCode ?? 502;
  res.status(status).json({ error: message });
}

/**
 * Resolves authoritative server telemetry for a location from cache (or live fetch)
 * before falling back to request-supplied snapshots.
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
    airQuality = getCachedAirQuality(location.latitude, location.longitude, location.timezone);
    weather = getCachedWeather(location.latitude, location.longitude, location.timezone);

    if (!airQuality && !body.airQuality) {
      try {
        airQuality = await airQualityProvider.fetchAirQuality(
          location.latitude,
          location.longitude,
          { countryCode: location.countryCode, timezone: location.timezone }
        );
      } catch {
        // Missing telemetry is handled fail-closed by telemetryValidation
      }
    }
    if (!weather && !body.weather) {
      try {
        weather = await fetchWeather(location.latitude, location.longitude, {
          timezone: location.timezone,
        });
      } catch {
        // Unavailable weather degrades confidence cleanly without blocking AQ guidance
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

/**
 * Shared parser for recommendation, explain, and chat endpoints.
 */
async function parseContextRequest(
  req: Request,
  res: Response,
  invalidLabel: string
): Promise<{
  body: Record<string, unknown>;
  profile: UserProfile | null;
  preferredScale: AqiScale;
  location: SelectedLocation | null;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
} | null> {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: `Invalid ${invalidLabel} request body.` });
    return null;
  }

  let profile: UserProfile | null = null;
  if (body.profile) {
    const check = validateUserProfile(body.profile);
    if (check.errors.length > 0) {
      res.status(400).json({ error: check.errors[0], details: check.errors });
      return null;
    }
    profile = check.profile;
  }

  const preferredScale: AqiScale =
    body.preferredScale === 'european_aqi' ? 'european_aqi' : 'us_aqi';

  const telemetry = await resolveTelemetryForRequest(body);
  return { body, profile, preferredScale, ...telemetry };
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
    res.status(400).json({ error: 'Please enter at least 2 characters to search for a city.' });
    return;
  }

  try {
    const result = await searchLocations(query);
    res.json(result);
  } catch (err) {
    sendUpstreamError(res, err, 'Failed to search locations.');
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

  const timezone = sanitizeTimezone(req.query.timezone);
  const bypassCache = req.query.refresh === 'true';
  const location: SelectedLocation = {
    name: sanitizeText(req.query.city, 80) || 'Selected Location',
    admin1: sanitizeText(req.query.admin1, 80) || undefined,
    country: sanitizeText(req.query.country, 80) || 'Unknown',
    countryCode: sanitizeText(req.query.countryCode, 6).toUpperCase(),
    latitude: lat,
    longitude: lon,
    timezone,
  };

  const [aqOutcome, wxOutcome] = await Promise.allSettled([
    airQualityProvider.fetchAirQuality(lat, lon, {
      countryCode: location.countryCode,
      timezone,
      bypassCache,
    }),
    fetchWeather(lat, lon, { timezone, bypassCache }),
  ]);

  const errors: EnvironmentBundle['errors'] = {};
  const airQuality = aqOutcome.status === 'fulfilled' ? aqOutcome.value : null;
  const weather = wxOutcome.status === 'fulfilled' ? wxOutcome.value : null;

  if (aqOutcome.status === 'rejected') {
    errors.airQuality =
      aqOutcome.reason instanceof Error
        ? aqOutcome.reason.message
        : 'Unable to fetch live air-quality data.';
  }
  if (wxOutcome.status === 'rejected') {
    errors.weather =
      wxOutcome.reason instanceof Error
        ? wxOutcome.reason.message
        : 'Unable to fetch live weather data.';
  }

  const bundle: EnvironmentBundle = { location, airQuality, weather, errors };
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
  const ctx = await parseContextRequest(req, res, 'recommendation');
  if (!ctx) return;

  res.json(
    generateDeterministicRecommendations({
      airQuality: ctx.airQuality,
      weather: ctx.weather,
      profile: ctx.profile,
      preferredScale: ctx.preferredScale,
    })
  );
});

router.post('/recommendations/explain', aiLimiter, async (req: Request, res: Response) => {
  const ctx = await parseContextRequest(req, res, 'recommendation explanation');
  if (!ctx) return;

  try {
    const result = await explainRecommendationBundle({
      location: ctx.location,
      airQuality: ctx.airQuality,
      weather: ctx.weather,
      profile: ctx.profile,
      preferredScale: ctx.preferredScale,
    });
    res.json(result);
  } catch (err) {
    sendUpstreamError(res, err, 'Unable to generate explanation.');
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
    res.status(400).json({ error: 'One-way commute distance must be between 0.1 and 250 km.' });
    return;
  }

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

  res.json(
    calculateSustainableCommute({
      distanceKm,
      roundTrip: body.roundTrip !== false,
      usAqi: parseBoundedNumber(body.usAqi, 0, 500),
      pm25: parseBoundedNumber(body.pm25, 0, 2000),
      customFactors,
    })
  );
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

  res.json(
    calculateCommunityImpact({
      participatingHouseholds,
      avgCommuteDistanceKm,
      schoolCarpoolDaysPerWeek,
      cleanBurnAvoidedKgPerWeek,
      locationName: sanitizeText(body.locationName, 60),
      usAqi: parseBoundedNumber(body.usAqi, 0, 500),
    })
  );
});

router.post('/chat', aiLimiter, async (req: Request, res: Response) => {
  const ctx = await parseContextRequest(req, res, 'chat');
  if (!ctx) return;

  const message = sanitizeText(ctx.body.message, 500);
  if (!message) {
    res.status(400).json({ error: 'Please enter a non-empty question.' });
    return;
  }

  const history: ChatTurn[] = Array.isArray(ctx.body.history)
    ? ctx.body.history
        .filter(
          (item): item is ChatTurn =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as ChatTurn).role === 'user' || (item as ChatTurn).role === 'assistant') &&
            typeof (item as ChatTurn).content === 'string'
        )
        .slice(-10)
    : [];

  try {
    const reply = await generateGroundedChatReply({
      message,
      history,
      location: ctx.location,
      profile: ctx.profile,
      preferredScale: ctx.preferredScale,
      airQuality: ctx.airQuality,
      weather: ctx.weather,
    });
    res.json(reply);
  } catch (err) {
    sendUpstreamError(res, err, 'Unable to generate chat response.');
  }
});

export default router;
