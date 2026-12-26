import pg from 'pg';
import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';

const { Pool } = pg;

if (!env.databaseUrl) {
  console.warn('[DB] DATABASE_URL is not set. Configure a Neon PostgreSQL connection string in server/.env.');
}

// Neon serverless PostgreSQL requires TLS. We enable SSL automatically whenever
// the connection string targets a remote host or explicitly specifies sslmode.
const shouldUseSsl =
  Boolean(env.databaseUrl) &&
  (env.databaseUrl.includes('sslmode=require') ||
    env.databaseUrl.includes('.neon.tech') ||
    env.isProduction);

export const pool = new Pool({
  connectionString: env.databaseUrl || undefined,
  ssl: shouldUseSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected idle client error:', err.message);
  Sentry.captureException(err, {
    tags: { component: 'postgres_pool' },
  });
});

/**
 * Execute a parameterized query using the shared connection pool.
 */
export async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Acquire a dedicated client for explicit BEGIN / COMMIT / ROLLBACK transactions.
 * Always release the client in a `finally` block.
 */
export async function getClient() {
  return pool.connect();
}

export async function checkDatabaseHealth() {
  if (!env.databaseUrl) {
    return { ok: false, error: 'DATABASE_URL not configured' };
  }
  try {
    const start = Date.now();
    await pool.query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function closePool() {
  await pool.end();
}
