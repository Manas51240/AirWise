import type { Request, Response } from 'express';
import type {
  AirQualityResponse,
  AqiScale,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { airQualityProvider, getCachedAirQuality } from '../services/airQualityService.js';
import { fetchWeather, getCachedWeather } from '../services/weatherService.js';
import { formatSafeErrorResponse } from '../utils/errorSanitizer.js';
import logger from '../utils/logger.js';
import { validateLocation, validateUserProfile } from '../utils/validation.js';

export const standardLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 60,
  message: 'Too many requests. Please wait a minute before trying again.',
});

export const aiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 20,
  message: 'Too many AI assistant requests in one minute. Please pause briefly.',
});

/**
 * Formats and logs a safe upstream/server error payload without leaking secrets or stacks.
 */
export function sendRouteError(
  res: Response,
  err: unknown,
  fallbackMessage: string,
  route: string
): void {
  const safe = formatSafeErrorResponse(err, fallbackMessage);
  logger.warn(fallbackMessage, {
    route,
    requestId: safe.body.requestId,
    statusCode: safe.status,
  });
  res.status(safe.status).json(safe.body);
}

/**
 * Resolves authoritative server telemetry for a location from cache (or live fetch)
 * before falling back to request-supplied snapshots.
 */
export async function resolveTelemetryForRequest(body: Record<string, unknown>): Promise<{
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
        // Handled fail-closed by telemetryValidation
      }
    }
    if (!weather && !body.weather) {
      try {
        weather = await fetchWeather(location.latitude, location.longitude, {
          timezone: location.timezone,
        });
      } catch {
        // Unavailable weather degrades confidence cleanly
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
 * Shared parser and validator for recommendation, explain, and chat endpoints.
 */
export async function parseContextRequest(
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
