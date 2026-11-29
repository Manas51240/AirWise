import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatLocalTimeLabel } from '../../utils/timezone.js';
import { calculateCommunityImpact } from '../communityService.js';
import { calculateSustainableCommute } from '../environmentalImpactService.js';

describe('environmentalImpactService, communityService & timezone utilities', () => {
  it('calculates commute CO2e accurately and blocks active outdoor modes when US AQI >= 101', () => {
    const cleanRes = calculateSustainableCommute({
      distanceKm: 10,
      roundTrip: true,
      usAqi: 42,
      pm25: 10,
    });
    // 20 km * 171 g/km = 3.42 kg baseline; transit 20 * 41 = 0.82 kg -> avoided 2.60 kg
    assert.equal(cleanRes.baselineCarEmissionsKg, 3.42);
    const transit = cleanRes.options.find((o) => o.method === 'public_transit');
    assert.equal(transit?.tripEmissionsKg, 0.82);
    assert.equal(transit?.co2AvoidedVsCarKg, 2.6);
    assert.equal(cleanRes.aqiGuardrailTriggered, false);
    assert.equal(cleanRes.recommendedMethod, 'cycling');

    const smogRes = calculateSustainableCommute({
      distanceKm: 10,
      roundTrip: true,
      usAqi: 185,
      pm25: 90,
    });
    assert.equal(smogRes.aqiGuardrailTriggered, true);
    const walk = smogRes.options.find((o) => o.method === 'walking');
    const bike = smogRes.options.find((o) => o.method === 'cycling');
    assert.equal(walk?.outdoorSuitable, false);
    assert.equal(bike?.outdoorSuitable, false);
    assert.equal(smogRes.recommendedMethod, 'public_transit');
  });

  it('models collective community carpool and open-burn PM2.5 savings with transparent methodology', () => {
    const res = calculateCommunityImpact({
      participatingHouseholds: 15,
      avgCommuteDistanceKm: 6,
      schoolCarpoolDaysPerWeek: 4,
      cleanBurnAvoidedKgPerWeek: 20,
      locationName: 'New Delhi',
      usAqi: 210,
    });

    // floor(15*2/3) = 10 solo cars removed/day * 4 days * 12 km = 480 km/week
    assert.equal(res.weeklyVehicleKmAvoided, 480);
    assert.equal(res.weeklyCo2AvoidedKg, 82.08);
    assert.ok(res.totalEstimatedPm25AvoidedG > 170);
    assert.match(res.bulletinText, /New Delhi/);
    assert.match(res.bulletinText, /estimated community emission reductions/i);
  });

  it('formats UTC timestamps into local IANA timezones safely', () => {
    const ist = formatLocalTimeLabel('2026-11-29T08:00:00Z', 'Asia/Kolkata');
    assert.equal(ist.tzUsed, 'Asia/Kolkata');
    assert.match(ist.localTimeLabel, /1:30\sPM/);

    const badTz = formatLocalTimeLabel('2026-11-29T08:00:00Z', 'Invalid/Zone');
    assert.equal(badTz.tzUsed, 'UTC');
  });
});
