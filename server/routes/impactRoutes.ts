import { Router, type Request, type Response } from 'express';
import { calculateCommunityImpact } from '../services/communityService.js';
import { calculateSustainableCommute } from '../services/environmentalImpactService.js';
import { sanitizeText } from '../utils/validation.js';
import { CommuteCalculateSchema, CommunityEstimateSchema } from '../validation/schemas.js';
import { standardLimiter } from './routeHelpers.js';

const impactRouter = Router();

impactRouter.post('/commute/calculate', standardLimiter, (req: Request, res: Response) => {
  const parsed = CommuteCalculateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'One-way commute distance must be between 0.1 and 250 km.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  res.json(
    calculateSustainableCommute({
      distanceKm: parsed.data.distanceKm,
      roundTrip: parsed.data.roundTrip,
      usAqi: parsed.data.usAqi ?? null,
      pm25: parsed.data.pm25 ?? null,
      customFactors: parsed.data.customFactors,
    })
  );
});

impactRouter.post('/community/estimate', standardLimiter, (req: Request, res: Response) => {
  const parsed = CommunityEstimateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error:
        'Community estimate inputs are out of bounds (households 2–500, distance 0.5–100 km, carpool days 0–7, biomass avoided 0–500 kg).',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  res.json(
    calculateCommunityImpact({
      participatingHouseholds: parsed.data.participatingHouseholds,
      avgCommuteDistanceKm: parsed.data.avgCommuteDistanceKm,
      schoolCarpoolDaysPerWeek: parsed.data.schoolCarpoolDaysPerWeek,
      cleanBurnAvoidedKgPerWeek: parsed.data.cleanBurnAvoidedKgPerWeek,
      locationName: sanitizeText(parsed.data.locationName, 60),
      usAqi: parsed.data.usAqi ?? null,
    })
  );
});

export default impactRouter;
