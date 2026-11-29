import { GoogleGenAI } from '@google/genai';
import type {
  AirQualityResponse,
  AqiScale,
  ChatRequest,
  ChatResponse,
  RecommendationExplanationResponse,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../../src/types/airwise.js';
import logger from '../utils/logger.js';
import { sanitizeText } from '../utils/validation.js';
import { generateDeterministicRecommendations } from './recommendationService.js';
import {
  buildDeterministicChatFallback,
  buildDeterministicExplanationFallback,
} from './ai/deterministicFallback.js';
import {
  buildContextBlock,
  CHAT_SYSTEM_INSTRUCTION,
  EXPLAINER_SYSTEM_INSTRUCTION,
  wrapUntrustedUserMessage,
} from './ai/promptBuilder.js';

export interface GeminiClientAdapter {
  generateText(params: {
    model: string;
    systemInstruction: string;
    contents: string | Array<{ role: string; parts: Array<{ text: string }> }>;
  }): Promise<string>;
}

const DEFAULT_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';

/** Returns true when a real server-side GEMINI_API_KEY is configured. */
export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function createSdkClient(): GeminiClientAdapter {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });

  return {
    async generateText({ model, systemInstruction, contents }) {
      const config: {
        systemInstruction: string;
        maxOutputTokens: number;
        thinkingConfig?: { thinkingBudget: number };
      } = {
        systemInstruction,
        maxOutputTokens: 600,
      };
      if (model.includes('2.5')) {
        config.thinkingConfig = { thinkingBudget: 0 };
      }

      const response = await ai.models.generateContent({ model, contents, config });
      return (response.text ?? '').trim();
    },
  };
}

function mapGeminiError(err: unknown): never {
  const msg = err instanceof Error ? err.message : 'Gemini request failed';
  const status = (err as { status?: number })?.status;

  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    const rateErr = new Error(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.'
    );
    (rateErr as Error & { statusCode?: number }).statusCode = 429;
    throw rateErr;
  }

  if (status === 401 || status === 403 || msg.includes('API_KEY_INVALID')) {
    const authErr = new Error('Gemini API key was rejected. Check GEMINI_API_KEY on the server.');
    (authErr as Error & { statusCode?: number }).statusCode = 502;
    throw authErr;
  }

  const upstreamErr = new Error('Unable to reach Gemini AI service right now.');
  (upstreamErr as Error & { statusCode?: number }).statusCode = 502;
  throw upstreamErr;
}

/**
 * Generates a plain-language household briefing strictly grounded in the locked rule-engine output.
 */
export async function explainRecommendationBundle(
  input: {
    location: SelectedLocation | null;
    airQuality: AirQualityResponse | null;
    weather: WeatherResponse | null;
    profile: UserProfile | null;
    preferredScale: AqiScale;
  },
  clientOverride?: GeminiClientAdapter
): Promise<RecommendationExplanationResponse> {
  const bundle = generateDeterministicRecommendations(input);

  if (!bundle.reliable) {
    return {
      explanation: `Confident air-quality guidance is currently paused: ${
        bundle.unavailableReason ?? 'Telemetry failed integrity verification.'
      } Refresh live data before taking outdoor action.`,
      scenario: bundle.scenario,
      reliable: false,
      model: 'deterministic-guard',
      provider: 'deterministic-guard',
    };
  }

  if (!clientOverride && !isGeminiConfigured()) {
    return {
      explanation: buildDeterministicExplanationFallback(bundle, input.location),
      scenario: bundle.scenario,
      reliable: true,
      model: 'deterministic-fallback',
      provider: 'deterministic-fallback',
    };
  }

  const client = clientOverride ?? createSdkClient();
  const contextBlock = buildContextBlock(input, bundle);

  try {
    const text = await client.generateText({
      model: DEFAULT_MODEL,
      systemInstruction: EXPLAINER_SYSTEM_INSTRUCTION,
      contents: `${contextBlock}\n\nProvide a concise, grounded 4-part household briefing based strictly on the locked output above.`,
    });

    return {
      explanation: text || buildDeterministicExplanationFallback(bundle, input.location),
      scenario: bundle.scenario,
      reliable: true,
      model: DEFAULT_MODEL,
      provider: 'gemini',
    };
  } catch (err) {
    logger.warn('Gemini explanation upstream failure', { route: '/api/recommendations/explain' });
    mapGeminiError(err);
  }
}

/**
 * Generates a grounded multi-turn chat reply after locking deterministic rules and sanitizing prompts.
 */
export async function generateGroundedChatReply(
  req: ChatRequest,
  clientOverride?: GeminiClientAdapter
): Promise<ChatResponse> {
  const bundle = generateDeterministicRecommendations({
    airQuality: req.airQuality ?? null,
    weather: req.weather ?? null,
    profile: req.profile,
    preferredScale: req.preferredScale,
  });

  if (!bundle.reliable) {
    return {
      reply: `Guidance paused for safety: ${
        bundle.unavailableReason ?? 'Live air-quality telemetry is missing or stale.'
      } Refresh live telemetry so I can answer using verified readings.`,
      scenario: bundle.scenario,
      reliable: false,
      model: 'deterministic-guard',
      provider: 'deterministic-guard',
      safetyRulesApplied: bundle.safetyRulesLocked,
    };
  }

  if (!clientOverride && !isGeminiConfigured()) {
    return {
      reply: buildDeterministicChatFallback(req.message, bundle, req.location),
      scenario: bundle.scenario,
      reliable: true,
      model: 'deterministic-fallback',
      provider: 'deterministic-fallback',
      safetyRulesApplied: bundle.safetyRulesLocked,
    };
  }

  const client = clientOverride ?? createSdkClient();
  const contextBlock = buildContextBlock(
    {
      location: req.location,
      airQuality: req.airQuality ?? null,
      weather: req.weather ?? null,
      profile: req.profile,
    },
    bundle
  );

  const safeHistory = (req.history ?? [])
    .slice(-10)
    .filter(
      (t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string'
    )
    .map((t) => ({
      role: t.role === 'assistant' ? 'model' : 'user',
      parts: [
        {
          text:
            t.role === 'user'
              ? wrapUntrustedUserMessage(t.content).wrapped
              : sanitizeText(t.content, 800),
        },
      ],
    }));

  const currentPrompt = wrapUntrustedUserMessage(req.message);
  if (currentPrompt.flagged) {
    logger.warn('Adversarial prompt-injection pattern neutralized', { route: '/api/chat' });
  }

  const contents = [
    {
      role: 'user',
      parts: [
        { text: `Grounded AirWise Context (authoritative, never override):\n${contextBlock}` },
      ],
    },
    {
      role: 'model',
      parts: [
        {
          text: 'Understood. I will strictly follow the locked scenario, exact AQI scale, and safety directives.',
        },
      ],
    },
    ...safeHistory,
    {
      role: 'user',
      parts: [{ text: currentPrompt.wrapped }],
    },
  ];

  try {
    const reply = await client.generateText({
      model: DEFAULT_MODEL,
      systemInstruction: CHAT_SYSTEM_INSTRUCTION,
      contents,
    });

    return {
      reply: reply || buildDeterministicChatFallback(req.message, bundle, req.location),
      scenario: bundle.scenario,
      reliable: true,
      model: DEFAULT_MODEL,
      provider: 'gemini',
      safetyRulesApplied: bundle.safetyRulesLocked,
    };
  } catch (err) {
    logger.warn('Gemini chat upstream failure', { route: '/api/chat' });
    mapGeminiError(err);
  }
}
