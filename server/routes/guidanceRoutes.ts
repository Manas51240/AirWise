import { Router, type Request, type Response } from 'express';
import type { ChatTurn } from '../../src/types/airwise.js';
import {
  explainRecommendationBundle,
  generateGroundedChatReply,
} from '../services/geminiService.js';
import { generateDeterministicRecommendations } from '../services/recommendationService.js';
import { sanitizeText } from '../utils/validation.js';
import { aiLimiter, parseContextRequest, sendRouteError, standardLimiter } from './routeHelpers.js';

const guidanceRouter = Router();

guidanceRouter.post('/recommendations', standardLimiter, async (req: Request, res: Response) => {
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

guidanceRouter.post('/recommendations/explain', aiLimiter, async (req: Request, res: Response) => {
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
    sendRouteError(res, err, 'Unable to generate explanation.', '/api/recommendations/explain');
  }
});

guidanceRouter.post('/chat', aiLimiter, async (req: Request, res: Response) => {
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
    sendRouteError(res, err, 'Unable to generate chat response.', '/api/chat');
  }
});

export default guidanceRouter;
