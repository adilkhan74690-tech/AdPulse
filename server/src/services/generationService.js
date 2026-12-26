import * as Sentry from '@sentry/node';
import { query } from '../db/pool.js';
import { generateAdMedia } from './geminiService.js';
import { generateHuggingFaceImage } from './huggingFaceService.js';
import { env } from '../config/env.js';
import { uploadMediaBuffer } from './storageService.js';
import { refundFailedGeneration } from './creditService.js';

/**
 * Transitions a generation job from `pending` -> `processing`.
 */
async function markJobProcessing(jobId) {
  await query(
    `UPDATE generations
        SET status = 'processing',
            updated_at = NOW()
      WHERE id = $1
        AND status = 'pending'`,
    [jobId]
  );
}

/**
 * Transitions a generation job to `completed` with its final object-storage URL.
 */
async function markJobCompleted(jobId, outputUrl) {
  await query(
    `UPDATE generations
        SET status = 'completed',
            output_url = $2,
            error_message = NULL,
            updated_at = NOW()
      WHERE id = $1`,
    [jobId, outputUrl]
  );
}

/**
 * Asynchronous background worker triggered after `POST /api/generations` returns 202.
 *
 * Lifecycle:
 *   pending -> processing -> (Gemini AI -> Object Storage) -> completed
 *                         \-> on any error: Sentry report + atomic credit refund -> failed
 */
export async function processGenerationJob(job) {
  const {
    id: jobId,
    user_id: userId,
    type,
    prompt,
    reference_image_url: referenceImageUrl,
    aspect_ratio: aspectRatio,
    duration_seconds: durationSeconds,
  } = job;

  // Isolate Sentry scope per background job so userId/jobId tags never bleed across jobs.
  await Sentry.withScope(async (scope) => {
    scope.setUser({ id: userId });
    scope.setTag('userId', userId);
    scope.setTag('jobId', jobId);
    scope.setTag('generationType', type);
    scope.setContext('generation', {
      jobId,
      type,
      aspectRatio,
      durationSeconds,
      hasReferenceImage: Boolean(referenceImageUrl),
    });

    try {
      Sentry.addBreadcrumb({
        category: 'worker',
        message: 'Background worker picked up job',
        level: 'info',
        data: { jobId, userId, type },
      });

      await markJobProcessing(jobId);

      // Step 1: Route live image jobs to Hugging Face when IMAGE_PROVIDER=huggingface;
      // otherwise use Google Gemini (`gemini-omni-1.2-flash` for video / Gemini image) or mock mode.
      const useHuggingFace =
        type === 'image' && !env.mockAiGeneration && env.imageProvider === 'huggingface';

      const mediaResult = useHuggingFace
        ? await generateHuggingFaceImage({ prompt, aspectRatio, jobId })
        : await generateAdMedia({
            type,
            prompt,
            referenceImageUrl,
            aspectRatio,
            durationSeconds,
            jobId,
          });

      // Step 2: Persist media to object storage (never PostgreSQL).
      let outputUrl = mediaResult.directUrl;
      if (!outputUrl && mediaResult.buffer) {
        const uploaded = await uploadMediaBuffer({
          buffer: mediaResult.buffer,
          mimeType: mediaResult.mimeType,
          resourceType: type === 'video' ? 'video' : 'image',
          publicIdPrefix: `job_${jobId}`,
        });
        outputUrl = uploaded.url;
      }

      if (!outputUrl) {
        throw new Error('Media generation succeeded but produced no output URL.');
      }

      // Step 3: Mark generation completed with public HTTPS URL.
      await markJobCompleted(jobId, outputUrl);

      Sentry.addBreadcrumb({
        category: 'worker',
        message: 'Generation job completed successfully',
        level: 'info',
        data: { jobId, userId, type, mode: mediaResult.mode },
      });
    } catch (err) {
      console.error(`[Worker] Job ${jobId} failed for user ${userId}:`, err.message);

      // Tag & report failure to Sentry with full job/user correlation.
      Sentry.captureException(err, {
        tags: { userId, jobId, generationType: type, component: 'generation_worker' },
      });

      // Step 4: Atomically mark job `failed` and refund deducted credits.
      try {
        const refundResult = await refundFailedGeneration({
          jobId,
          errorMessage: err.message,
        });
        if (refundResult.refunded) {
          console.log(
            `[Worker] Refunded ${refundResult.creditsCost} credit(s) for failed job ${jobId} (new balance: ${refundResult.creditsBalance}).`
          );
        }
      } catch (refundErr) {
        // Critical alerting path: log and report refund failure separately to Sentry.
        console.error(`[Worker] CRITICAL: Failed to refund credits for job ${jobId}:`, refundErr.message);
        Sentry.captureException(refundErr, {
          level: 'fatal',
          tags: { userId, jobId, component: 'credit_refund' },
        });
      }
    }
  });
}

/**
 * Fetches a single generation row scoped strictly to its owner (`WHERE id = $1 AND user_id = $2`).
 */
export async function getGenerationByIdForUser(jobId, userId) {
  const result = await query(
    `SELECT id, user_id, type, prompt, reference_image_url, output_url,
            aspect_ratio, duration_seconds, credits_cost, status,
            error_message, created_at, updated_at
       FROM generations
      WHERE id = $1
        AND user_id = $2`,
    [jobId, userId]
  );
  return result.rows[0] || null;
}

/**
 * Lists generation history for the authenticated user with optional type/status filters.
 */
export async function listGenerationsForUser(userId, { type, status, limit = 50, offset = 0 } = {}) {
  const conditions = ['user_id = $1'];
  const params = [userId];

  if (type === 'image' || type === 'video') {
    params.push(type);
    conditions.push(`type = $${params.length}`);
  }

  if (['pending', 'processing', 'completed', 'failed'].includes(status)) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }

  params.push(limit, offset);
  const limitParam = `$${params.length - 1}`;
  const offsetParam = `$${params.length}`;

  const result = await query(
    `SELECT id, user_id, type, prompt, reference_image_url, output_url,
            aspect_ratio, duration_seconds, credits_cost, status,
            error_message, created_at, updated_at
       FROM generations
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
      LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const countResult = await query(
    `SELECT COUNT(*)::int AS total
       FROM generations
      WHERE ${conditions.join(' AND ')}`,
    params.slice(0, params.length - 2)
  );

  return {
    items: result.rows,
    total: countResult.rows[0]?.total ?? 0,
  };
}

/**
 * Deletes a single generation row owned by the authenticated user.
 * `credit_transactions.generation_id` uses ON DELETE SET NULL so ledger history stays intact.
 */
export async function deleteGenerationByIdForUser(jobId, userId) {
  const result = await query(
    `DELETE FROM generations
      WHERE id = $1
        AND user_id = $2
      RETURNING id`,
    [jobId, userId]
  );
  return result.rowCount > 0;
}
