import { Router } from 'express';
import { z } from 'zod';
import { clerkClient } from '@clerk/express';
import { requireApiAuth } from '../middleware/auth.js';
import {
  debitAndCreateGeneration,
  getUserWithTransactions,
  InsufficientCreditsError,
  UserNotFoundError,
  upsertUserWithSignupBonus,
} from '../services/creditService.js';
import {
  processGenerationJob,
  getGenerationByIdForUser,
  listGenerationsForUser,
  deleteGenerationByIdForUser,
} from '../services/generationService.js';
import { isClerkConfigured } from '../config/env.js';

const router = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const createGenerationSchema = z.object({
  type: z.enum(['image', 'video']),
  prompt: z
    .string()
    .trim()
    .min(5, 'Prompt must be at least 5 characters.')
    .max(1500, 'Prompt cannot exceed 1,500 characters.'),
  aspectRatio: z.enum(['9:16', '16:9', '1:1']).default('9:16'),
  durationSeconds: z.coerce.number().int().min(3).max(15).optional(),
  referenceImageUrl: z
    .string()
    .trim()
    .max(20_000_000) // allows safe data URI fallback in mock mode
    .refine(
      (val) =>
        val.startsWith('https://') ||
        val.startsWith('http://') ||
        val.startsWith('data:image/'),
      'Reference image URL must be an HTTP(S) URL or valid image data URI.'
    )
    .nullable()
    .optional(),
});

/**
 * Ensures a real Clerk user exists in PostgreSQL if webhook delivery lagged slightly.
 */
async function ensureClerkUserSynced(userId) {
  if (!isClerkConfigured()) return;
  const clerkUser = await clerkClient.users.getUser(userId);
  const email =
    clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
    clerkUser.emailAddresses?.[0]?.emailAddress;
  if (email) {
    await upsertUserWithSignupBonus({ id: userId, email, planTier: 'free' });
  }
}

/**
 * POST /api/generations
 *
 * Asynchronous generation pipeline:
 * 1. Validate request payload with Zod.
 * 2. Inside a single PostgreSQL transaction (BEGIN/COMMIT/ROLLBACK):
 *    - Atomically verify & deduct credits (5 for video, 1 for image)
 *    - Insert `generations` record with status 'pending'
 *    - Insert `credit_transactions` debit record
 * 3. Immediately respond `202 Accepted` with `{ jobId, status: 'pending', creditsBalance }`.
 * 4. Kick off the background worker (`processGenerationJob`) without blocking the HTTP response.
 */
router.post('/', requireApiAuth, async (req, res, next) => {
  try {
    const parsed = createGenerationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const { type, prompt, aspectRatio, durationSeconds, referenceImageUrl } = parsed.data;
    const txInput = {
      userId: req.userId,
      type,
      prompt,
      aspectRatio,
      durationSeconds: type === 'video' ? durationSeconds ?? 6 : null,
      referenceImageUrl: referenceImageUrl || null,
    };

    let result;
    try {
      result = await debitAndCreateGeneration(txInput);
    } catch (err) {
      // Handle race where a newly signed-up Clerk user submits before webhook arrives.
      if (err instanceof UserNotFoundError && !req.isDemoSession) {
        await ensureClerkUserSynced(req.userId);
        result = await debitAndCreateGeneration(txInput);
      } else {
        throw err;
      }
    }

    const { generation, creditsBalance } = result;

    // Schedule asynchronous worker after returning HTTP 202 response.
    // Never await this promise inside the route handler.
    setImmediate(() => {
      processGenerationJob(generation).catch((workerErr) => {
        console.error(`[Worker Dispatch] Uncaught error for job ${generation.id}:`, workerErr);
      });
    });

    return res.status(202).json({
      jobId: generation.id,
      status: generation.status,
      creditsBalance,
      generation,
    });
  } catch (err) {
    if (err instanceof InsufficientCreditsError) {
      return res.status(402).json({
        error: err.message,
        creditsBalance: err.balance,
        requiredCredits: err.required,
      });
    }
    if (err instanceof UserNotFoundError) {
      return res.status(404).json({ error: err.message });
    }
    return next(err);
  }
});

/**
 * GET /api/generations
 * Lists the authenticated user's generation history with optional `?type=` & `?status=` filters.
 */
router.get('/', requireApiAuth, async (req, res, next) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const offset = Math.max(0, Number.parseInt(req.query.offset, 10) || 0);

    const data = await listGenerationsForUser(req.userId, { type, status, limit, offset });

    return res.json({
      items: data.items,
      total: data.total,
      limit,
      offset,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/generations/:id
 * Polling endpoint enforcing Clerk auth and strict ownership (`WHERE id = $1 AND user_id = $2`).
 * Also returns current `creditsBalance` so the client reflects automatic refunds immediately.
 */
router.get('/:id', requireApiAuth, async (req, res, next) => {
  try {
    const jobId = req.params.id;
    if (!UUID_REGEX.test(jobId)) {
      return res.status(400).json({ error: 'Invalid generation job ID format.' });
    }

    const generation = await getGenerationByIdForUser(jobId, req.userId);
    if (!generation) {
      return res.status(404).json({ error: 'Generation job not found.' });
    }

    const profile = await getUserWithTransactions(req.userId, 1);

    return res.json({
      jobId: generation.id,
      status: generation.status,
      creditsBalance: profile?.user?.credits_balance ?? null,
      generation,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/generations/:id
 * Deletes a generation owned by the authenticated user (`WHERE id = $1 AND user_id = $2`).
 */
router.delete('/:id', requireApiAuth, async (req, res, next) => {
  try {
    const jobId = req.params.id;
    if (!UUID_REGEX.test(jobId)) {
      return res.status(400).json({ error: 'Invalid generation job ID format.' });
    }

    const deleted = await deleteGenerationByIdForUser(jobId, req.userId);
    if (!deleted) {
      return res.status(404).json({ error: 'Generation not found.' });
    }

    return res.status(200).json({ deleted: true, id: jobId });
  } catch (err) {
    return next(err);
  }
});

export default router;
