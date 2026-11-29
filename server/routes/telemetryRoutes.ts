import { Router, type Request, type Response } from 'express';
import type { EnvironmentBundle, SelectedLocation } from '../../src/types/airwise.js';
import { airQualityProvider } from '../services/airQualityService.js';
import { isGeminiConfigured } from '../services/geminiService.js';
import { searchLocations } from '../services/geocodingService.js';
import { fetchWeather } from '../services/weatherService.js';
import {
  parseLatitude,
  parseLongitude,
  sanitizeText,
  sanitizeTimezone,
} from '../utils/validation.js';
import { sendRouteError, standardLimiter } from './routeHelpers.js';

const telemetryRouter = Router();

telemetryRouter.get('/health', (_req: Request, res: Response) => {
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

telemetryRouter.get('/geocode', standardLimiter, async (req: Request, res: Response) => {
  const query = sanitizeText(req.query.q, 80);
  if (query.length < 2) {
    res.status(400).json({ error: 'Please enter at least 2 characters to search for a city.' });
    return;
  }

  try {
    const result = await searchLocations(query);
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Failed to search locations.', '/api/geocode');
  }
});

telemetryRouter.get('/environment', standardLimiter, async (req: Request, res: Response) => {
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

export default telemetryRouter;
