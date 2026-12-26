import crypto from 'node:crypto';
import * as Sentry from '@sentry/node';
import { getClient, query } from '../db/pool.js';
import { CREDIT_COSTS, SIGNUP_BONUS_CREDITS } from '../config/env.js';

export class InsufficientCreditsError extends Error {
  constructor(balance, required) {
    super(`Insufficient credits. Required ${required}, available ${balance}.`);
    this.name = 'InsufficientCreditsError';
    this.statusCode = 402;
    this.balance = balance;
    this.required = required;
  }
}

export class UserNotFoundError extends Error {
  constructor(userId) {
    super(`User ${userId} was not found in the database.`);
    this.name = 'UserNotFoundError';
    this.statusCode = 404;
  }
}

/**
 * Atomically syncs a Clerk user into PostgreSQL.
 *
 * Idempotency guarantee:
 * - If the user ID does not exist yet, inserts the user with SIGNUP_BONUS_CREDITS (10)
 *   AND writes a matching 'signup_bonus' ledger row in `credit_transactions`.
 * - If the user already exists (e.g. Clerk retried `user.created` or sent `user.updated`),
 *   updates only the email address without granting duplicate signup credits.
 */
export async function upsertUserWithSignupBonus({ id, email, planTier = 'free' }) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const insertResult = await client.query(
      `INSERT INTO users (id, email, credits_balance, plan_tier)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING
       RETURNING id, email, credits_balance, plan_tier, created_at`,
      [id, email, SIGNUP_BONUS_CREDITS, planTier]
    );

    if (insertResult.rowCount === 1) {
      // Brand new user: record the immutable signup_bonus credit ledger row.
      await client.query(
        `INSERT INTO credit_transactions (user_id, generation_id, amount, reason)
         VALUES ($1, NULL, $2, 'signup_bonus')`,
        [id, SIGNUP_BONUS_CREDITS]
      );

      await client.query('COMMIT');
      Sentry.addBreadcrumb({
        category: 'credits',
        message: 'New user created with signup bonus',
        level: 'info',
        data: { userId: id, bonusCredits: SIGNUP_BONUS_CREDITS },
      });
      return { user: insertResult.rows[0], created: true };
    }

    // Existing user: update email safely if changed, never double-grant bonus credits.
    const updateResult = await client.query(
      `UPDATE users
          SET email = $2
        WHERE id = $1
        RETURNING id, email, credits_balance, plan_tier, created_at`,
      [id, email]
    );

    await client.query('COMMIT');
    return { user: updateResult.rows[0], created: false };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Deletes a user record (cascades to generations and credit_transactions).
 * Triggered by Clerk `user.deleted` webhook.
 */
export async function deleteUserById(userId) {
  const result = await query('DELETE FROM users WHERE id = $1 RETURNING id', [userId]);
  return result.rowCount > 0;
}

/**
 * Fetches user profile, current credit balance, and recent credit transactions.
 */
export async function getUserWithTransactions(userId, limit = 20) {
  const [userRes, txRes] = await Promise.all([
    query(
      `SELECT id, email, credits_balance, plan_tier, created_at
         FROM users
        WHERE id = $1`,
      [userId]
    ),
    query(
      `SELECT id, generation_id, amount, reason, created_at
         FROM credit_transactions
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2`,
      [userId, limit]
    ),
  ]);

  if (userRes.rowCount === 0) return null;

  return {
    user: userRes.rows[0],
    transactions: txRes.rows,
  };
}

/**
 * Atomically verifies balance, deducts credits, inserts a `pending` generation job,
 * and appends a negative `credit_transactions` ledger entry inside a single transaction.
 *
 * Concurrency safety:
 * PostgreSQL takes a row-level lock on the `users` row during the conditional UPDATE
 * (`WHERE id = $2 AND credits_balance >= $1`). Two simultaneous requests can never
 * spend the same credits or drive `credits_balance` below zero.
 */
export async function debitAndCreateGeneration({
  userId,
  type,
  prompt,
  referenceImageUrl = null,
  aspectRatio = '9:16',
  durationSeconds = null,
}) {
  const creditsCost = CREDIT_COSTS[type];
  if (!creditsCost) {
    throw new Error(`Unsupported generation type: ${type}`);
  }

  const jobId = crypto.randomUUID();
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Step 1: Atomic conditional debit on the user's balance.
    const debitRes = await client.query(
      `UPDATE users
          SET credits_balance = credits_balance - $1
        WHERE id = $2
          AND credits_balance >= $1
        RETURNING credits_balance`,
      [creditsCost, userId]
    );

    if (debitRes.rowCount === 0) {
      // Distinguish missing user (404) from insufficient balance (402).
      const userCheck = await client.query(
        'SELECT credits_balance FROM users WHERE id = $1',
        [userId]
      );
      await client.query('ROLLBACK');

      if (userCheck.rowCount === 0) {
        throw new UserNotFoundError(userId);
      }
      throw new InsufficientCreditsError(userCheck.rows[0].credits_balance, creditsCost);
    }

    const newBalance = debitRes.rows[0].credits_balance;

    // Step 2: Insert generation job in 'pending' status (returns immediately to client).
    const generationRes = await client.query(
      `INSERT INTO generations (
          id, user_id, type, prompt, reference_image_url,
          aspect_ratio, duration_seconds, credits_cost, status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
       RETURNING id, user_id, type, prompt, reference_image_url,
                 output_url, aspect_ratio, duration_seconds, credits_cost,
                 status, error_message, created_at, updated_at`,
      [
        jobId,
        userId,
        type,
        prompt,
        referenceImageUrl,
        aspectRatio,
        type === 'video' ? durationSeconds : null,
        creditsCost,
      ]
    );

    // Step 3: Record the immutable debit ledger entry linked to the generation job.
    await client.query(
      `INSERT INTO credit_transactions (user_id, generation_id, amount, reason)
       VALUES ($1, $2, $3, 'generation')`,
      [userId, jobId, -creditsCost]
    );

    await client.query('COMMIT');

    Sentry.addBreadcrumb({
      category: 'credits',
      message: 'Credits atomically debited for generation job',
      level: 'info',
      data: { userId, jobId, type, creditsCost, newBalance },
    });

    return {
      generation: generationRes.rows[0],
      creditsBalance: newBalance,
    };
  } catch (err) {
    // ROLLBACK is a no-op if already rolled back above; swallow rollback errors to preserve original.
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Atomically marks a failed generation job and refunds its exact `credits_cost`.
 *
 * Idempotency guarantee:
 * The conditional UPDATE only matches rows still in 'pending' or 'processing' status.
 * If called twice for the same jobId, the second call sees rowCount === 0 and skips
 * the refund — preventing double-refunds under retries or crashes.
 */
export async function refundFailedGeneration({ jobId, errorMessage }) {
  const safeMessage = String(errorMessage || 'Generation failed unexpectedly.').slice(0, 500);
  const client = await getClient();

  try {
    await client.query('BEGIN');

    // Step 1: Transition job to 'failed' only if it is not already terminal.
    const failRes = await client.query(
      `UPDATE generations
          SET status = 'failed',
              error_message = $2,
              updated_at = NOW()
        WHERE id = $1
          AND status IN ('pending', 'processing')
        RETURNING user_id, credits_cost`,
      [jobId, safeMessage]
    );

    if (failRes.rowCount === 0) {
      // Job was already refunded/completed/deleted — do not double-refund.
      await client.query('ROLLBACK');
      return { refunded: false, creditsBalance: null };
    }

    const { user_id: userId, credits_cost: creditsCost } = failRes.rows[0];

    // Step 2: Credit the exact deducted amount back to the user.
    const refundRes = await client.query(
      `UPDATE users
          SET credits_balance = credits_balance + $1
        WHERE id = $2
        RETURNING credits_balance`,
      [creditsCost, userId]
    );

    // Step 3: Append immutable refund entry to credit_transactions ledger.
    await client.query(
      `INSERT INTO credit_transactions (user_id, generation_id, amount, reason)
       VALUES ($1, $2, $3, 'refund')`,
      [userId, jobId, creditsCost]
    );

    await client.query('COMMIT');

    const newBalance = refundRes.rows[0]?.credits_balance ?? null;
    Sentry.addBreadcrumb({
      category: 'credits',
      message: 'Credits refunded after generation failure',
      level: 'warning',
      data: { userId, jobId, refundedAmount: creditsCost, newBalance },
    });

    return { refunded: true, creditsCost, creditsBalance: newBalance };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
