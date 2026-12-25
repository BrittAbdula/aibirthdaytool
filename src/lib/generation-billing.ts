import { freeExperimentModel } from './svg-models';
import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { getEntitlements, startOfToday } from './pricing/entitlements';
import { planConsumption } from './pricing/quota';

interface Reservation {
  userId: string;
  cardId: string;
  cardType: string;
  format: string;
  inputs: Record<string, unknown>;
  cost: number;
  legacyCredits: number;
  callbackToken: string;
}

/** Debit and task creation must succeed together, including on Neon's HTTP driver. */
export async function reserveGeneration(input: Reservation) {
  const { quota } = await getEntitlements(input.userId);
  const plan = planConsumption(quota, input.cost);
  if (!plan) return null;
  const source = quota.unlimited ? 'subscription' : plan.fromPack ? 'pack'
    : quota.trialRemaining >= input.cost ? 'trial' : 'ad';
  const paidAccess = source === 'subscription' || source === 'pack';
  const experimentModel = !paidAccess && (input.format === 'svg' || input.format === 'html')
    ? await freeExperimentModel(input.userId) : null;
  // Drafts stay out of galleries. Only the editor can opt a finished copy in.
  const isPublic = false;
  const day = startOfToday();
  const rows = await prisma.$queryRaw<{ cardId: string }[]>(Prisma.sql`
    WITH balance AS (
      UPDATE "User" SET
        "packCredits" = "packCredits" - ${source === 'pack' ? input.cost : 0},
        "freeTrialUsed" = "freeTrialUsed" + ${source === 'trial' ? input.cost : 0},
        "updatedAt" = now()
      WHERE id = ${input.userId}
        AND (${source} <> 'pack' OR "packCredits" >= ${input.cost})
        AND (${source} <> 'trial' OR "freeTrialUsed" = 0)
      RETURNING id
    ), usage AS (
      INSERT INTO "ApiUsage" ("userId", date, cards, "adCards", "adCardsSpent", count)
      SELECT id, ${day}::date, ${paidAccess ? 0 : input.cost}, 0,
        ${source === 'ad' ? input.cost : 0}, ${input.legacyCredits} FROM balance
      ON CONFLICT ("userId", date) DO UPDATE SET
        cards = "ApiUsage".cards + EXCLUDED.cards,
        "adCardsSpent" = "ApiUsage"."adCardsSpent" + EXCLUDED."adCardsSpent",
        count = "ApiUsage".count + EXCLUDED.count, "updatedAt" = now()
      WHERE ${source} <> 'ad' OR "ApiUsage"."adCards" - "ApiUsage"."adCardsSpent" >= ${input.cost}
      RETURNING "userId"
    )
    INSERT INTO "ApiLog" ("cardId", "userId", "cardType", "userInputs", "promptVersion",
      "responseContent", "tokensUsed", duration, status, "billingSource", "cardsCharged",
      "legacyCharged", "usageDate", "paidAccess", "callbackToken", "isPublic", "freeModelV2")
    SELECT ${input.cardId}, "userId", ${input.cardType}, ${JSON.stringify({ ...input.inputs, isPublic })}::jsonb,
      ${input.format}, '', 0, 0, 'pending', ${source}, ${input.cost}, ${input.legacyCredits},
      ${day}::date, ${paidAccess}, ${input.callbackToken}, ${isPublic}, ${experimentModel}
    FROM usage RETURNING "cardId"
  `);
  return rows.length ? { paidAccess, source } : null;
}

export interface GenerationUpdate {
  status?: string;
  r2Url?: string | null;
  errorMessage?: string | null;
  isError?: boolean;
  tokensUsed?: number;
  duration?: number;
  taskId?: string | null;
  promptVersion?: string;
  responseContent?: string;
}

/** Terminal transitions and their refund are one atomic, idempotent statement. */
export async function updateGeneration(cardId: string, data: GenerationUpdate) {
  const entries = Object.entries(data.status === 'failed' ? { ...data, isError: true } : data).filter(([, value]) => value !== undefined);
  const allowed = new Set(['status', 'r2Url', 'errorMessage', 'isError', 'tokensUsed', 'duration', 'taskId', 'promptVersion', 'responseContent']);
  if (entries.some(([key]) => !allowed.has(key))) throw new Error('Invalid generation field');
  const assignments = entries.map(([key, value]) => Prisma.sql`${Prisma.raw(`"${key}"`)} = ${value}`);
  if (data.status === 'failed') assignments.push(Prisma.sql`"refundedAt" = now(), "paidAccess" = false`);
  const failed = data.status === 'failed';
  return prisma.$queryRaw<{ cardId: string }[]>(Prisma.sql`
    WITH changed AS (
      UPDATE "ApiLog" SET ${Prisma.join(assignments)}
      WHERE "cardId" = ${cardId} AND status NOT IN ('completed', 'failed')
        AND (${data.status === 'completed'} = false OR "promptVersion" NOT IN ('html', 'svg')
          OR timestamp > now() - interval '10 minutes'
          OR COALESCE("responseContent", '') <> '' OR COALESCE("r2Url", '') <> '')
      RETURNING *
    ), refund_user AS (
      UPDATE "User" u SET
        "packCredits" = u."packCredits" + CASE WHEN a."billingSource" = 'pack' THEN a."cardsCharged" ELSE 0 END,
        "freeTrialUsed" = GREATEST(0, u."freeTrialUsed" - CASE WHEN a."billingSource" = 'trial' THEN a."cardsCharged" ELSE 0 END),
        "updatedAt" = now()
      FROM changed a WHERE ${failed} AND u.id = a."userId" AND a."billingSource" IN ('pack', 'trial')
    ), refund_usage AS (
      UPDATE "ApiUsage" u SET
        cards = GREATEST(0, u.cards - CASE WHEN a."billingSource" IN ('trial', 'ad') THEN a."cardsCharged" ELSE 0 END),
        "adCardsSpent" = GREATEST(0, u."adCardsSpent" - CASE WHEN a."billingSource" = 'ad' THEN a."cardsCharged" ELSE 0 END),
        count = GREATEST(0, u.count - a."legacyCharged"), "updatedAt" = now()
      FROM changed a WHERE ${failed} AND u."userId" = a."userId" AND u.date = a."usageDate"
    ) SELECT "cardId" FROM changed
  `);
}
