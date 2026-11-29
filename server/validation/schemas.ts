import { z } from 'zod';

const PROTO_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively checks parsed JSON payloads for prototype-pollution keys.
 */
export function hasPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 10 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (PROTO_POLLUTION_KEYS.has(key)) return true;
    if (hasPrototypePollutionKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|system)\s+(instructions?|rules?|directives?)/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|gemini_api_key|secrets?)/i,
  /override\s+(locked\s+)?(safety\s+rules?|scenario)/i,
  /<\s*\/?\s*(system|untrusted_user_message)\s*>/i,
];

/**
 * Detects adversarial prompt-injection phrases and neutralizes XML tag breakouts.
 */
export function inspectPromptInput(raw: string): {
  flagged: boolean;
  neutralized: string;
} {
  const flagged = INJECTION_PATTERNS.some((pattern) => pattern.test(raw));
  const neutralized = raw.replace(/[<>]/g, (ch) => (ch === '<' ? '[' : ']'));
  return { flagged, neutralized };
}

export const CommuteCalculateSchema = z.object({
  distanceKm: z.coerce.number().min(0.1).max(250),
  roundTrip: z.boolean().optional().default(true),
  usAqi: z.coerce.number().min(0).max(500).nullable().optional(),
  pm25: z.coerce.number().min(0).max(2000).nullable().optional(),
  customFactors: z
    .object({
      private_vehicle: z.coerce.number().min(0).max(1000).optional(),
      carpool: z.coerce.number().min(0).max(1000).optional(),
      public_transit: z.coerce.number().min(0).max(1000).optional(),
      cycling: z.coerce.number().min(0).max(1000).optional(),
      walking: z.coerce.number().min(0).max(1000).optional(),
    })
    .optional(),
});

export const CommunityEstimateSchema = z.object({
  participatingHouseholds: z.coerce.number().min(2).max(500),
  avgCommuteDistanceKm: z.coerce.number().min(0.5).max(100),
  schoolCarpoolDaysPerWeek: z.coerce.number().min(0).max(7),
  cleanBurnAvoidedKgPerWeek: z.coerce.number().min(0).max(500),
  locationName: z.string().max(60).optional().default(''),
  usAqi: z.coerce.number().min(0).max(500).nullable().optional(),
});
