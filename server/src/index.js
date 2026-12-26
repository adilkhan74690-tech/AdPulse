import { createApp } from './app.js';
import { env, isClerkConfigured, isCloudinaryConfigured } from './config/env.js';
import { checkDatabaseHealth, closePool } from './db/pool.js';

const app = createApp();

const server = app.listen(env.port, async () => {
  const db = await checkDatabaseHealth();
  console.log('');
  console.log('==============================================');
  console.log(`  AdPulse API listening on http://localhost:${env.port}`);
  console.log(`  Environment      : ${env.nodeEnv}`);
  console.log(`  Database (Neon)  : ${db.ok ? `connected (${db.latencyMs}ms)` : `UNAVAILABLE (${db.error})`}`);
  console.log(`  Clerk Auth       : ${isClerkConfigured() ? 'enabled' : 'not configured'}`);
  console.log(`  Cloudinary       : ${isCloudinaryConfigured() ? 'enabled' : 'not configured'}`);
  console.log(`  AI Mode          : ${env.mockAiGeneration ? 'MOCK_AI_GENERATION (demo)' : `LIVE (${env.geminiVideoModel})`}`);
  console.log(`  Sentry           : ${env.sentryDsn ? 'enabled' : 'disabled'}`);
  console.log('==============================================');
  console.log('');
});

async function shutdown(signal) {
  console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    console.log('[Server] Closed HTTP server and PostgreSQL pool.');
    process.exit(0);
  });

  // Force exit if connections hang longer than 10s
  setTimeout(() => {
    console.error('[Server] Forced exit after shutdown timeout.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
