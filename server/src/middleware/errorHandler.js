import { env } from '../config/env.js';

/**
 * 404 handler for unknown API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Final JSON error handler (runs after Sentry.setupExpressErrorHandler).
 */
export function errorHandler(err, req, res, _next) {
  const statusCode = Number.isInteger(err.statusCode)
    ? err.statusCode
    : Number.isInteger(err.status)
      ? err.status
      : 500;

  if (statusCode >= 500) {
    console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err);
  }

  const payload = {
    error:
      statusCode >= 500 && env.isProduction
        ? 'Internal server error'
        : err.message || 'An unexpected error occurred',
  };

  if (res.sentry) {
    payload.sentryEventId = res.sentry;
  }

  if (err.code) {
    payload.code = err.code;
  }

  res.status(statusCode).json(payload);
}
