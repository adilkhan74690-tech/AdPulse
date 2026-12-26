import { Router } from 'express';
import { clerkClient } from '@clerk/express';
import { requireApiAuth } from '../middleware/auth.js';
import {
  getUserWithTransactions,
  upsertUserWithSignupBonus,
} from '../services/creditService.js';
import { isClerkConfigured, CREDIT_COSTS, env } from '../config/env.js';

const router = Router();

/**
 * GET /api/me
 * Returns the authenticated user's profile, credits balance, and recent ledger entries.
 * Includes a safe fallback sync from Clerk if a brand-new user arrives before their
 * webhook delivery finishes (still fully idempotent — never double-grants bonus credits).
 */
router.get('/', requireApiAuth, async (req, res, next) => {
  try {
    let record = await getUserWithTransactions(req.userId, 25);

    if (!record && !req.isDemoSession && isClerkConfigured()) {
      const clerkUser = await clerkClient.users.getUser(req.userId);
      const primaryEmail =
        clerkUser.emailAddresses?.find((e) => e.id === clerkUser.primaryEmailAddressId)
          ?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress;

      if (primaryEmail) {
        await upsertUserWithSignupBonus({
          id: req.userId,
          email: primaryEmail,
          planTier: 'free',
        });
        record = await getUserWithTransactions(req.userId, 25);
      }
    }

    if (!record) {
      return res.status(404).json({
        error: 'User account has not finished syncing. Please retry in a moment.',
      });
    }

    return res.json({
      user: record.user,
      transactions: record.transactions,
      isDemoSession: Boolean(req.isDemoSession),
      mockAiGeneration: env.mockAiGeneration,
      creditCosts: CREDIT_COSTS,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
