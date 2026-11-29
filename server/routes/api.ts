import { Router } from 'express';
import guidanceRouter from './guidanceRoutes.js';
import impactRouter from './impactRoutes.js';
import telemetryRouter from './telemetryRoutes.js';

const router = Router();

router.use(telemetryRouter);
router.use(guidanceRouter);
router.use(impactRouter);

export default router;
