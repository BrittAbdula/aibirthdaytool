ALTER TABLE "User" ADD COLUMN "freeTrialUsed" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ApiUsage" ADD COLUMN "adCardsSpent" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "rewardNonce" TEXT, ADD COLUMN "rewardExpiresAt" TIMESTAMP(3),
  ADD COLUMN "rewardClaimed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ApiLog" ADD COLUMN "billingSource" TEXT,
  ADD COLUMN "cardsCharged" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "legacyCharged" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "usageDate" DATE, ADD COLUMN "refundedAt" TIMESTAMP(3),
  ADD COLUMN "paidAccess" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "callbackToken" TEXT;
-- Existing successful/in-flight generations count as the account's trial.
UPDATE "User" u SET "freeTrialUsed" = 1 WHERE EXISTS (
  SELECT 1 FROM "ApiLog" a WHERE a."userId" = u.id AND a.status <> 'failed'
);
-- Old counters do not distinguish spent ad credits from the old free allowance.
-- Do not make historical daily rewards spendable a second time.
UPDATE "ApiUsage" SET "adCardsSpent" = "adCards";
-- Preserve paid downloads for existing buyers; future access is per generation.
UPDATE "ApiLog" a SET "paidAccess" = true WHERE EXISTS (
  SELECT 1 FROM "Purchase" p WHERE p."userId" = a."userId" AND p.status = 'completed' AND p."stripeLivemode" IS NOT FALSE AND p."createdAt" <= a.timestamp
) OR EXISTS (
  SELECT 1 FROM "Subscription" s WHERE s."userId" = a."userId"
  AND s.status IN ('active', 'trialing') AND s."createdAt" <= a.timestamp
);
