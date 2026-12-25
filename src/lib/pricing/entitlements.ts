/**
 * The server's answer to "what is this user allowed to do right now".
 *
 * Every gate — the generator, downloads, privacy, the creator workspace — reads
 * from here instead of testing `plan === 'PREMIUM'` on its own, so a change to
 * what a tier includes happens in one place.
 */

import { prisma } from '../prisma';
import { isSubscriptionStatusEntitled } from '../subscription-status';
import { getTierForPriceId, type PlanTier } from './plans';
import {
  getQuota,
  type Quota,
} from './quota';

export const FREE_ROSTER_LIMIT = 3;
export const CREATOR_BATCH_LIMIT = 50;

export interface Entitlements {
  tier: PlanTier;
  quota: Quota;
  /** A pack balance buys the same per-card capabilities a subscription does. */
  hasPaidAccess: boolean;
  canUseVideo: boolean;
  canUsePremiumStyles: boolean;
  canKeepPrivate: boolean;
  cleanDownload: boolean;
  adFree: boolean;
  rosterLimit: number;
  batchLimit: number;
  canExportBatch: boolean;
}

/**
 * The start of the current UTC day.
 *
 * `setHours(0,0,0,0)` would use the runtime's local midnight, which lands on a
 * different calendar date once written to a `date` column on a UTC database —
 * so the day the allowance resets would depend on where the code happens to
 * run. Production runs in UTC and dev machines do not; pinning to UTC makes the
 * reset boundary the same everywhere.
 */
export function startOfToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * The coarse `User.plan` flag says whether someone is paying; the subscription's
 * price id says for what. A paying user whose price we cannot place is treated
 * as Creator Pro — that is the pre-split plan, and guessing generously is the
 * only safe direction when someone's money has already been taken.
 */
export function resolveTier(subscription: {
  status: string | null;
  stripePriceId: string | null;
} | null): PlanTier {
  if (!subscription || !isSubscriptionStatusEntitled(subscription.status)) return 'free';
  return getTierForPriceId(subscription.stripePriceId ?? '') ?? 'creator_pro';
}

export async function getEntitlements(userId: string): Promise<Entitlements> {
  const todayStart = startOfToday();

  const [user, usage] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        freeTrialUsed: true,
        packCredits: true,
        subscription: { select: { status: true, stripePriceId: true } },
      },
    }),
    prisma.apiUsage.findUnique({
      where: { userId_date: { userId, date: todayStart } },
      select: { adCardsSpent: true, adCards: true },
    }),
  ]);

  const tier = resolveTier(user?.subscription ?? null);
  const quota = getQuota({
    tier,
    freeTrialUsed: user?.freeTrialUsed ?? 0,
    adCardsSpentToday: usage?.adCardsSpent ?? 0,
    adCardsEarnedToday: usage?.adCards ?? 0,
    packCredits: user?.packCredits ?? 0,
  });

  return buildEntitlements(tier, quota);
}

export function buildEntitlements(tier: PlanTier, quota: Quota): Entitlements {
  const subscribed = tier !== 'free';
  const hasPaidAccess = subscribed || quota.packRemaining > 0;

  return {
    tier,
    quota,
    hasPaidAccess,
    canUseVideo: hasPaidAccess,
    canUsePremiumStyles: hasPaidAccess,
    canKeepPrivate: true,
    cleanDownload: hasPaidAccess,
    adFree: hasPaidAccess,
    rosterLimit: tier === 'creator_pro' ? Infinity : FREE_ROSTER_LIMIT,
    batchLimit: tier === 'creator_pro' ? CREATOR_BATCH_LIMIT : 1,
    canExportBatch: tier === 'creator_pro',
  };
}
