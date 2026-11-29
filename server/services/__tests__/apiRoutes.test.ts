import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../app.js';

let server: Server;
let baseUrl = '';

before(async () => {
  const app = await createApp({ isProduction: true, mountFrontend: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Express API routes & security integration tests', () => {
  it('GET /api/health returns status ok and security headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(res.headers.get('content-security-policy'));

    const body = (await res.json()) as { status: string; providers: { airQuality: string } };
    assert.equal(body.status, 'ok');
    assert.match(body.providers.airQuality, /Open-Meteo/);
  });

  it('rejects invalid geocode queries and invalid coordinates with HTTP 400', async () => {
    const geoRes = await fetch(`${baseUrl}/api/geocode?q=a`);
    assert.equal(geoRes.status, 400);

    const envRes = await fetch(`${baseUrl}/api/environment?lat=999&lon=77`);
    assert.equal(envRes.status, 400);
  });

  it('handles malformed JSON and unknown /api endpoints cleanly', async () => {
    const badJson = await fetch(`${baseUrl}/api/commute/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid_json',
    });
    assert.equal(badJson.status, 400);

    const notFound = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(notFound.status, 404);
  });

  it('POST /api/commute/calculate and /api/community/estimate compute valid outputs', async () => {
    const commuteRes = await fetch(`${baseUrl}/api/commute/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ distanceKm: 6, roundTrip: true, usAqi: 140, pm25: 50 }),
    });
    assert.equal(commuteRes.status, 200);
    const commuteData = (await commuteRes.json()) as {
      aqiGuardrailTriggered: boolean;
      recommendedMethod: string;
    };
    assert.equal(commuteData.aqiGuardrailTriggered, true);
    assert.equal(commuteData.recommendedMethod, 'public_transit');

    const commRes = await fetch(`${baseUrl}/api/community/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        participatingHouseholds: 10,
        avgCommuteDistanceKm: 5,
        schoolCarpoolDaysPerWeek: 3,
        cleanBurnAvoidedKgPerWeek: 15,
        locationName: 'Pune',
        usAqi: 110,
      }),
    });
    assert.equal(commRes.status, 200);
    const commData = (await commRes.json()) as { weeklyCo2AvoidedKg: number; bulletinText: string };
    assert.ok(commData.weeklyCo2AvoidedKg > 0);
    assert.match(commData.bulletinText, /Pune/);
  });

  it('POST /api/chat validates empty messages and safely guards missing telemetry', async () => {
    const emptyChat = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ', history: [], preferredScale: 'us_aqi' }),
    });
    assert.equal(emptyChat.status, 400);

    const noDataChat = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Is it safe outside?',
        history: [],
        location: null,
        profile: null,
        preferredScale: 'us_aqi',
        airQuality: null,
      }),
    });
    assert.equal(noDataChat.status, 200);
    const chatData = (await noDataChat.json()) as { reliable: boolean; provider: string };
    assert.equal(chatData.reliable, false);
    assert.equal(chatData.provider, 'deterministic-guard');
  });
});
