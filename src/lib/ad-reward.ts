import { prisma } from './prisma';
import { getEntitlements, startOfToday } from './pricing/entitlements';
import { AD_REWARD_DAILY_CAP, REWARD_MINIMUM_WAIT_MS, canEarnAdReward } from './pricing/quota';

export function rewardedAdUnit(): string | undefined {
  const unit = process.env.GOOGLE_REWARDED_AD_UNIT?.trim();
  return unit && /^\/\d+\/.+/.test(unit) ? unit : undefined;
}
export async function startAdReward(userId: string) {
  const { quota } = await getEntitlements(userId);
  if (!canEarnAdReward(quota)) return null;
  const nonce = crypto.randomUUID();
  const day = startOfToday();
  await prisma.$executeRaw`
    INSERT INTO "ApiUsage" ("userId", date, "rewardNonce", "rewardExpiresAt")
    VALUES (${userId}, ${day}::date, ${nonce}, (now() AT TIME ZONE 'UTC') + interval '10 minutes')
    ON CONFLICT ("userId", date) DO UPDATE SET
      "rewardNonce" = EXCLUDED."rewardNonce", "rewardExpiresAt" = EXCLUDED."rewardExpiresAt",
      "rewardClaimed" = false, "updatedAt" = now()
  `;
  return nonce;
}
/** Enforce elapsed time and one claim. This does not verify an ad impression. */
export async function finishAdReward(userId: string, nonce: string): Promise<'granted' | 'already_claimed' | false> {
  const day = startOfToday();
  const affected = await prisma.$executeRaw`
    UPDATE "ApiUsage" SET "adCards" = "adCards" + 1, "rewardClaimed" = true, "updatedAt" = now()
    WHERE "userId" = ${userId} AND date = ${day}::date
      AND "rewardNonce" = ${nonce} AND "rewardExpiresAt" > (now() AT TIME ZONE 'UTC') AND NOT "rewardClaimed"
      -- The fixed ten-minute expiry also records the start time; the date filter enforces the UTC day boundary.
      AND "rewardExpiresAt" <= (now() AT TIME ZONE 'UTC') + interval '10 minutes'
        - ${REWARD_MINIMUM_WAIT_MS}::double precision * interval '1 millisecond'
      AND "adCards" < ${AD_REWARD_DAILY_CAP} AND "adCardsSpent" = "adCards"
  `;
  if (affected) return 'granted';
  // A retried completion after a lost response acknowledges the same reward.
  const rows = await prisma.$queryRaw<{ claimed: boolean }[]>`
    SELECT "rewardClaimed" AS claimed FROM "ApiUsage"
    WHERE "userId" = ${userId} AND date = ${day}::date AND "rewardNonce" = ${nonce}
  `;
  return rows[0]?.claimed === true ? 'already_claimed' : false;
}
