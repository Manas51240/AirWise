import type { Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';

const appPromise = createApp({
  isProduction: true,
  mountFrontend: false,
});

/**
 * Vercel serverless entrypoint delegating `/api/*` requests to the Express app.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const app = await appPromise;
  app(req as Request, res as Response);
}
