import { clerkClient, getAuth } from '@clerk/express';
import * as Sentry from '@sentry/node';
import {
  env,
  isClerkConfigured,
  DEMO_USER_ID,
  DEMO_USER_EMAIL,
} from '../config/env.js';
import { query } from '../db/pool.js';
import { upsertUserWithSignupBonus } from '../services/creditService.js';

/**
 * Lazy-syncs an authenticated Clerk user into Neon PostgreSQL if they do not exist yet.
 *
 * Uses a fast indexed primary-key check first so subsequent requests never hit Clerk's
 * Backend API. On a cache/DB miss, fetches the user's email from Clerk and delegates to
 * `upsertUserWithSignupBonus`, which runs inside a transaction using
 * `INSERT ... ON CONFLICT (id) DO NOTHING` to atomically grant 10 free credits and a
 * `signup_bonus` row in `credit_transactions` exactly once.
 */
async function ensureClerkUserInDb(userId) {
  const existing = await query('SELECT id FROM users WHERE id = $1', [userId]);
  if (existing.rowCount > 0) return;

  let email = `${userId}@clerk.local`;
  try {
    const clerkUser = await clerkClient.users.getUser(userId);
    const primaryEmail =
      clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId)
        ?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress;
    if (primaryEmail) email = primaryEmail;
  } catch (err) {
    // Do not block the user if Clerk's Backend API is momentarily unreachable;
    // the fallback email can be updated later by `/api/webhooks/clerk`.
    console.warn(`[Auth] Could not fetch Clerk email for ${userId}: ${err.message}`);
  }

  await upsertUserWithSignupBonus({
    id: userId,
    email,
    planTier: 'free',
  });
}

/**
 * Authenticates incoming API requests using Clerk's modern `getAuth(req)` API
 * (replacing deprecated `requireAuth()`).
 *
 * Portfolio Demo Mode:
 * ONLY when `MOCK_AI_GENERATION=true`, visitors clicking "Try Interactive Demo"
 * may pass `X-Demo-Session: true` to test the real PostgreSQL transaction,
 * credit deduction, 202 async job, and polling flow as an isolated demo user.
 * When `MOCK_AI_GENERATION=false` (production), `X-Demo-Session` is ignored.
 */
export async function requireApiAuth(req, res, next) {
  try {
    // 1. Always prefer a real authenticated Clerk session when available.
    if (isClerkConfigured()) {
      const auth = getAuth(req);
      const userId = auth?.userId;

      if (userId) {
        await ensureClerkUserInDb(userId);

        req.userId = userId;
        req.isDemoSession = false;

        Sentry.setUser({ id: userId });
        Sentry.setTag('userId', userId);
        return next();
      }

      // Helpful diagnostic when a Bearer token was supplied but rejected by Clerk.
      if (req.header('authorization')?.startsWith('Bearer ')) {
        console.warn(
          `[Auth] Rejected Bearer token on ${req.method} ${req.originalUrl} (no verified userId; check clock skew / Clerk keys).`
        );
      }
    }

    // 2. Explicit demo session allowed ONLY when MOCK_AI_GENERATION=true.
    const wantsDemoSession = req.header('x-demo-session') === 'true';
    if (env.mockAiGeneration && wantsDemoSession) {
      req.userId = DEMO_USER_ID;
      req.isDemoSession = true;

      // Ensure the demo reviewer user exists in PostgreSQL (idempotent, grants 10 credits once).
      await upsertUserWithSignupBonus({
        id: DEMO_USER_ID,
        email: DEMO_USER_EMAIL,
        planTier: 'free',
      });

      Sentry.setUser({ id: DEMO_USER_ID, username: 'demo-reviewer' });
      Sentry.setTag('userId', DEMO_USER_ID);
      Sentry.setTag('demoSession', 'true');
      return next();
    }

    return res.status(401).json({
      error: 'Unauthorized. Please sign in to access this resource.',
    });
  } catch (err) {
    return next(err);
  }
}
