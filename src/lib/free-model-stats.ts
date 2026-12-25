import { prisma } from './prisma';

export interface FreeModelStats {
  phase: 'v1' | 'v2';
  model: string;
  sampleId: string | null;
  users: number;
  cards: number;
  settled: number;
  delivered: number;
  primaryDelivered: number;
  saved: number;
  eligible: number;
  paid: number;
  credits: number | null;
  calls: number;
  pricedCalls: number;
}

export function getFreeModelStats(startDate: string, endDate: string) {
  return prisma.$queryRaw<FreeModelStats[]>`
    WITH assignments AS (
      SELECT 'v1' AS phase, "freeModelV1" AS model, "userId", timestamp, "cardId", status, "promptVersion"
      FROM "ApiLog" WHERE "freeModelV1" IS NOT NULL AND "freeModelV2" IS NULL
      UNION ALL
      SELECT 'v2', "freeModelV2", "userId", timestamp, "cardId", status, "promptVersion"
      FROM "ApiLog" WHERE "freeModelV2" IS NOT NULL
    ), members AS (
      SELECT phase, model, "userId", MIN(timestamp) AS joined FROM assignments
      WHERE "userId" IS NOT NULL
      GROUP BY phase, model, "userId"
      HAVING MIN(timestamp) >= ${startDate}::date AND MIN(timestamp) < ${endDate}::date + interval '1 day'
    ), payments AS (
      SELECT "userId", "createdAt" AS paid_at FROM "Purchase"
      WHERE "stripeLivemode" AND status IN ('completed', 'refunded') AND "amountCents" > 0
      UNION ALL
      SELECT COALESCE(l."userId", s."userId"), COALESCE(to_timestamp((l."rawData"#>>'{status_transitions,paid_at}')::bigint) AT TIME ZONE 'UTC', l."createdAt")
      FROM "StripeLog" l LEFT JOIN "Subscription" s ON s."stripeSubscriptionId" = l."stripeSubscriptionId"
      WHERE l."stripeLivemode" AND l."eventType" = 'invoice.payment_succeeded' AND amount > 0
    ), first_payments AS (
      SELECT "userId", MIN(paid_at) AS paid_at FROM payments GROUP BY "userId"
    ), users AS (
      SELECT m.phase, m.model, COUNT(*)::int AS users,
        COUNT(*) FILTER (WHERE joined <= (now() AT TIME ZONE 'UTC') - interval '7 days'
          AND (paid_at IS NULL OR paid_at >= joined))::int AS eligible,
        COUNT(*) FILTER (WHERE joined <= (now() AT TIME ZONE 'UTC') - interval '7 days'
          AND paid_at >= joined AND paid_at < joined + interval '7 days')::int AS paid
      FROM members m LEFT JOIN first_payments p USING ("userId") GROUP BY m.phase, m.model
    ), cards AS (
      SELECT a.* FROM members m JOIN assignments a USING (phase, model, "userId")
      WHERE a.timestamp < ${endDate}::date + interval '1 day'
    ), saves AS (
      SELECT c.phase, c.model, COUNT(DISTINCT c."cardId")::int AS saved,
        (ARRAY_AGG(e.id ORDER BY e."createdAt" DESC, e.id)
          FILTER (WHERE e."isPublic" AND c."promptVersion" IN (c.model, 'html-v2:' || c.model)))[1] AS "sampleId"
      FROM cards c JOIN "EditedCard" e ON e."originalCardId" = c."cardId"
      WHERE c.status = 'completed' AND NOT e.deleted GROUP BY c.phase, c.model
    ), quality AS (
      SELECT phase, model, COUNT(*)::int AS cards, COUNT(*) FILTER (WHERE status IN ('completed','failed','error'))::int AS settled,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS delivered,
        COUNT(*) FILTER (WHERE status = 'completed' AND "promptVersion" IN (model, 'html-v2:' || model))::int AS "primaryDelivered"
      FROM cards GROUP BY phase, model
    ), usage AS (
      SELECT c.phase, c.model, SUM(u.credits) AS credits, COUNT(*)::int AS calls, COUNT(u.credits)::int AS priced
      FROM cards c JOIN "ModelCallUsage" u ON u."cardId" = c."cardId" AND u.stage IN ('html','svg')
      GROUP BY c.phase, c.model
    )
    SELECT users.*, s."sampleId", q.cards, q.settled, q.delivered, q."primaryDelivered", COALESCE(s.saved,0) AS saved,
      u.credits, COALESCE(u.calls,0) AS calls, COALESCE(u.priced,0) AS "pricedCalls"
    FROM users JOIN quality q USING (phase,model) LEFT JOIN usage u USING (phase,model) LEFT JOIN saves s USING (phase,model)
  `;
}
