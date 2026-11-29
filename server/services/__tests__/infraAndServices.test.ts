import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { TtlCache } from '../../utils/cache.js';
import {
  airQualityProvider,
  interpretEuropeanAqi,
  interpretUsAqi,
} from '../airQualityService.js';
import { searchLocations } from '../geocodingService.js';
import {
  computeThermalInversionRisk,
  fetchWeather,
  mapWmoWeatherCode,
} from '../weatherService.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('Infrastructure, caching, rate limiting & Open-Meteo adapters', () => {
  it('TtlCache enforces TTL expiration and LRU maxEntries eviction', async () => {
    const cache = new TtlCache<string>(10);
    for (let i = 0; i < 12; i += 1) {
      cache.set(`k${i}`, `v${i}`, 5000);
    }
    assert.equal(cache.size, 10);
    assert.equal(cache.get('k0'), null);
    assert.equal(cache.get('k1'), null);
    assert.equal(cache.get('k11'), 'v11');

    cache.set('short', 'val', 5);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(cache.get('short'), null);
  });

  it('createRateLimiter enforces maxRequests and sets Retry-After on HTTP 429', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      message: 'Rate limit hit',
    });

    const makeReq = (ip: string) => ({ ip, socket: { remoteAddress: ip } }) as Request;
    let statusCode = 200;
    const headers: Record<string, string> = {};
    let body: unknown = null;
    let nextCalls = 0;

    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as Response;

    const next: NextFunction = () => {
      nextCalls += 1;
    };

    limiter(makeReq('10.0.0.1'), res, next);
    limiter(makeReq('10.0.0.1'), res, next);
    assert.equal(nextCalls, 2);

    limiter(makeReq('10.0.0.1'), res, next);
    assert.equal(statusCode, 429);
    assert.ok(Number(headers['Retry-After']) >= 1);
    assert.deepEqual((body as { error: string }).error, 'Rate limit hit');

    // Different IP should still be allowed
    limiter(makeReq('10.0.0.2'), res, next);
    assert.equal(nextCalls, 3);
  });

  it('weatherService computes thermal inversion risk and caches Open-Meteo responses', async () => {
    assert.equal(mapWmoWeatherCode(45), 'Fog');
    assert.equal(
      computeThermalInversionRisk({
        temperatureC: 10,
        relativeHumidityPct: 85,
        windSpeedKmh: 2.5,
        weatherCode: 45,
      }),
      'high'
    );
    assert.equal(
      computeThermalInversionRisk({
        temperatureC: 24,
        relativeHumidityPct: 40,
        windSpeedKmh: 16,
        weatherCode: 0,
      }),
      'low'
    );

    let fetchCount = 0;
    globalThis.fetch = (async () => {
      fetchCount += 1;
      return new Response(
        JSON.stringify({
          current: {
            time: new Date().toISOString().slice(0, 16),
            temperature_2m: 12.4,
            relative_humidity_2m: 80,
            wind_speed_10m: 3.2,
            weather_code: 45,
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const first = await fetchWeather(19.01, 72.81, { timezone: 'Asia/Kolkata' });
    assert.equal(first.cached, false);
    assert.equal(first.inversionRisk, 'high');
    assert.equal(first.weatherCondition, 'Fog');

    const second = await fetchWeather(19.01, 72.81, { timezone: 'Asia/Kolkata' });
    assert.equal(second.cached, true);
    assert.equal(fetchCount, 1);
  });

  it('airQualityService & geocodingService parse, format local timezones, and cache', async () => {
    assert.equal(interpretUsAqi(30).severity, 'good');
    assert.equal(interpretUsAqi(180).severity, 'severe');
    assert.equal(interpretEuropeanAqi(15).severity, 'good');
    assert.equal(interpretEuropeanAqi(75).severity, 'severe');

    const nowHourIso = new Date().toISOString().slice(0, 13) + ':00';
    globalThis.fetch = (async (url: RequestInfo | URL) => {
      if (String(url).includes('geocoding-api')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                name: 'Pune',
                admin1: 'Maharashtra',
                country: 'India',
                country_code: 'IN',
                latitude: 18.5204,
                longitude: 73.8567,
                timezone: 'Asia/Kolkata',
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          current: {
            time: nowHourIso,
            pm2_5: 55.2,
            pm10: 98.4,
            nitrogen_dioxide: 42.1,
            ozone: 35.0,
            carbon_monoxide: 500,
            us_aqi: 150,
            european_aqi: 62,
          },
          hourly: {
            time: [nowHourIso],
            pm2_5: [55.2],
            pm10: [98.4],
            us_aqi: [150],
            european_aqi: [62],
          },
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const cities = await searchLocations('Pune');
    assert.equal(cities.length, 1);
    assert.equal(cities[0].timezone, 'Asia/Kolkata');

    const aq = await airQualityProvider.fetchAirQuality(18.52, 73.85, {
      timezone: 'Asia/Kolkata',
    });
    assert.equal(aq.usAqi.value, 150);
    assert.equal(aq.hourly.length, 1);
    assert.match(aq.hourly[0].localTimeLabel, /(AM|PM)/);
  });
});
