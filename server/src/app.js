import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { clerkMiddleware } from '@clerk/express';
import * as Sentry from '@sentry/node';
import { env, getAllowedOrigins, isClerkConfigured } from './config/env.js';
import healthRoutes from './routes/health.js';
import webhookRoutes from './routes/webhooks.js';
import userRoutes from './routes/user.js';
import uploadRoutes from './routes/uploads.js';
import generationRoutes from './routes/generations.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  app.set('trust proxy', 1);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // CORS
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server, webhooks, curl, and configured frontends
        if (!origin || allowedOrigins.includes(origin) || !env.isProduction) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS policy.`));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Demo-Session'],
    })
  );

  // CRITICAL: Mount Clerk webhook with RAW body parser BEFORE express.json()
  // so Svix cryptographic signature verification hashes the exact unparsed bytes.
  app.use('/api/webhooks', express.raw({ type: 'application/json', limit: '2mb' }), webhookRoutes);

  // Standard JSON body parsing for all other routes
  app.use(express.json({ limit: '15mb' }));

  // Public health endpoint (mounted before Clerk middleware so health checks
  // remain reachable even if auth credentials are missing or misconfigured).
  app.use('/api/health', healthRoutes);

  // Attach Clerk global middleware to inspect session JWTs without blocking public routes
  if (isClerkConfigured()) {
    app.use(
      clerkMiddleware({
        publishableKey: env.clerkPublishableKey,
        secretKey: env.clerkSecretKey,
        clockSkewInMs: env.clerkClockSkewMs,
        ...(env.isProduction ? { authorizedParties: allowedOrigins } : {}),
      })
    );
  }

  // Rate limiting on AI generation submission to prevent accidental spam/abuse
  const generationSubmitLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many generation requests. Please wait a minute and try again.' },
  });

  // Protected API routes
  app.use('/api/me', userRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/generations', (req, res, next) => {
    if (req.method === 'POST') return generationSubmitLimiter(req, res, next);
    return next();
  }, generationRoutes);

  // 404 handler for unmatched API routes
  app.use('/api', notFoundHandler);

  // Root info endpoint
  app.get('/', (_req, res) => {
    res.json({
      name: 'AdPulse API',
      status: 'running',
      health: '/api/health',
      mockAiGeneration: env.mockAiGeneration,
    });
  });

  // Sentry Express error handler MUST be registered after all routes and before custom handler
  Sentry.setupExpressErrorHandler(app);

  // Fallback structured JSON error handler
  app.use(errorHandler);

  return app;
}
