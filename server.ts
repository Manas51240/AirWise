import 'dotenv/config';
import { createApp } from './server/app.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AirWise Commons server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AirWise Commons server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
