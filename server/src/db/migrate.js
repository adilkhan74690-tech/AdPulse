import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import { pool, closePool } from './pool.js';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(__dirname, 'schema.sql');

async function migrate() {
  if (!env.databaseUrl) {
    console.error('[DB Migrate] DATABASE_URL is missing. Aborting migration.');
    process.exitCode = 1;
    return;
  }

  console.log('[DB Migrate] Applying idempotent schema from schema.sql...');
  const sql = await fs.readFile(schemaPath, 'utf8');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('[DB Migrate] Schema applied successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[DB Migrate] Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePool();
  }
}

migrate();
