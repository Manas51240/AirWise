import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.js';

const appPromise = createApp({
  isProduction: true,
  mountFrontend: false,
});

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  const app = await appPromise;
  return app(req as never, res as never);
}
