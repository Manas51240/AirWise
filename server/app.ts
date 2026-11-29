import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { securityHeadersMiddleware } from './middleware/securityHeaders.js';
import apiRouter from './routes/api.js';
import logger from './utils/logger.js';
import { hasPrototypePollutionKey } from './validation/schemas.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  isProduction?: boolean;
  mountFrontend?: boolean;
}

/**
 * Builds the configured Express application for local hosting, serverless, and tests.
 */
export async function createApp(options: CreateAppOptions = {}) {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const mountFrontend = options.mountFrontend ?? true;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '64kb' }));
  app.use(securityHeadersMiddleware(isProduction));

  // Reject prototype-pollution keys across all JSON request payloads
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.body && hasPrototypePollutionKey(req.body)) {
      logger.warn('Blocked prototype-pollution payload attempt', { route: req.path });
      res.status(400).json({ error: 'Invalid property key in request payload.' });
      return;
    }
    next();
  });

  app.use('/api', apiRouter);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request payload.' });
      return;
    }
    if ((err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload exceeds 64 KB limit.' });
      return;
    }
    next(err);
  });

  if (mountFrontend) {
    const distDir = path.resolve(__dirname, '..', '..', 'dist');
    if (!isProduction) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // Final defensive error barrier ensuring internal stack traces are never exposed
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    logger.error('Unhandled Express error', err, { route: req.path });
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
