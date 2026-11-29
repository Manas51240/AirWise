import 'dotenv/config';
import { createApp } from './server/app.js';
import logger from './server/utils/logger.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    logger.info('AirWise Commons server started', { port: PORT });
  });
}

startServer().catch((err) => {
  logger.error('Failed to start AirWise Commons server', err);
  process.exit(1);
});
