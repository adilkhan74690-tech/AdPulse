import { Router } from 'express';
import { checkDatabaseHealth } from '../db/pool.js';
import { env, isClerkConfigured, isCloudinaryConfigured, CREDIT_COSTS } from '../config/env.js';

const router = Router();

router.get('/', async (_req, res) => {
  const db = await checkDatabaseHealth();
  const statusCode = db.ok ? 200 : 503;

  res.status(statusCode).json({
    status: db.ok ? 'ok' : 'degraded',
    service: 'adpulse-api',
    timestamp: new Date().toISOString(),
    database: db,
    config: {
      mockAiGeneration: env.mockAiGeneration,
      clerkConfigured: isClerkConfigured(),
      cloudinaryConfigured: isCloudinaryConfigured(),
      videoModel: env.geminiVideoModel,
      imageModel: env.geminiImageModel,
      creditCosts: CREDIT_COSTS,
    },
  });
});

export default router;
