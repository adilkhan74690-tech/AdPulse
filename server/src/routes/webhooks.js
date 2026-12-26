import { Router } from 'express';
import { Webhook } from 'svix';
import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';
import { upsertUserWithSignupBonus, deleteUserById } from '../services/creditService.js';

const router = Router();

/**
 * POST /api/webhooks/clerk
 * Mounted with `express.raw({ type: 'application/json' })` in app.js so Svix can
 * verify the exact cryptographic signature against the raw request payload.
 */
router.post('/clerk', async (req, res, next) => {
  try {
    if (!env.clerkWebhookSigningSecret) {
      return res.status(503).json({
        error: 'Clerk webhook signing secret is not configured.',
      });
    }

    const svixId = req.header('svix-id');
    const svixTimestamp = req.header('svix-timestamp');
    const svixSignature = req.header('svix-signature');

    if (!svixId || !svixTimestamp || !svixSignature) {
      return res.status(400).json({
        error: 'Missing required Svix signature headers.',
      });
    }

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body);

    const wh = new Webhook(env.clerkWebhookSigningSecret);
    let event;

    try {
      event = wh.verify(rawBody, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      });
    } catch (verifyErr) {
      Sentry.captureMessage('Clerk webhook Svix verification failed', {
        level: 'warning',
        tags: { component: 'clerk_webhook' },
        extra: { reason: verifyErr.message, svixId },
      });
      return res.status(400).json({
        error: 'Invalid webhook signature.',
      });
    }

    const eventType = event.type;
    const data = event.data || {};

    Sentry.addBreadcrumb({
      category: 'webhook',
      message: `Received verified Clerk event: ${eventType}`,
      level: 'info',
      data: { clerkUserId: data.id, svixId },
    });

    if (eventType === 'user.created' || eventType === 'user.updated') {
      const userId = data.id;
      const primaryEmailObj =
        data.email_addresses?.find((e) => e.id === data.primary_email_address_id) ||
        data.email_addresses?.[0];
      const email = primaryEmailObj?.email_address;

      if (!userId || !email) {
        return res.status(400).json({
          error: 'Webhook payload missing user id or primary email address.',
        });
      }

      // Idempotent upsert: grants 10 free credits + signup_bonus transaction ONLY once.
      const { user, created } = await upsertUserWithSignupBonus({
        id: userId,
        email,
        planTier: 'free',
      });

      return res.status(200).json({
        received: true,
        event: eventType,
        created,
        userId: user.id,
        creditsBalance: user.credits_balance,
      });
    }

    if (eventType === 'user.deleted') {
      if (data.id) {
        await deleteUserById(data.id);
      }
      return res.status(200).json({
        received: true,
        event: eventType,
        deleted: Boolean(data.id),
      });
    }

    // Acknowledge unhandled event types cleanly so Clerk stops retrying them.
    return res.status(200).json({
      received: true,
      ignored: true,
      event: eventType,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
