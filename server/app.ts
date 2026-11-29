import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { securityHeadersMiddleware } from './middleware/securityHeaders.js';
import apiRouter from './routes/api.js';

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

  app.use('/api', apiRouter);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request payload.' });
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
  app.use((_err: Error, _req: Request, res: Response, _next: NextFunction) => {
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
