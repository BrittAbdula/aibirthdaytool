import { Prisma } from '@prisma/client';

interface CheckoutSource {
  source: string;
  sessions: number;
  redirects: number;
  cancellations: number;
  expired: number;
  failed: number;
  packPaid: number;
  subscriptionPaid: number;
  unconfirmed: number;
}

export interface PaymentFunnelStats {
  viewers: number;
  clickers: number;
  checkoutUsers: number;
  paidUsers: number;
  firstBuyers: number;
  eligibleViewers: number;
  periodPackOrders: number;
  periodSubscriptionInvoices: number;
  sources: CheckoutSource[];
}

// Event dates select the funnel entrants and checkout sessions. Outcomes for those
// sessions may arrive later; only verified receipts count as a payment.
export function paymentFunnelQuery(startDate: string, endDate: string, priceIds: string[]) {
  return Prisma.sql`
    WITH events AS (
      SELECT "userId" uid, "stripeSessionId" sid, "eventType" kind, "createdAt" t, source
      FROM "MonetizationEvent" WHERE "createdAt" >= ${startDate}::date
        AND "createdAt" < ${endDate}::date + interval '1 day'
        AND "eventType" IN ('offer_view','premium_modal_view','pricing_page_view',
          'offer_click','pricing_cta_click','checkout_session_created')
    ), sessions AS (
      SELECT DISTINCT ON (sid) uid, sid, t, COALESCE(source, 'unknown') source FROM events
      WHERE kind = 'checkout_session_created' AND left(sid,8) = 'cs_live_'
      ORDER BY sid,t
    ), packs AS (
      SELECT "userId" uid, "stripeSessionId" sid, "createdAt" t
      FROM "Purchase" WHERE "stripeLivemode" AND status IN ('completed','refunded') AND "amountCents" > 0
    ), invoices AS (
      SELECT DISTINCT ON (l."objectId") l."objectId" invoice, l."stripeSubscriptionId" subscription,
        COALESCE(l."userId",s."userId") uid, l."rawData"->>'billing_reason' reason,
        COALESCE(to_timestamp((l."rawData"#>>'{status_transitions,paid_at}')::bigint) AT TIME ZONE 'UTC',l."createdAt") t
      FROM "StripeLog" l LEFT JOIN "Subscription" s ON s."stripeSubscriptionId" = l."stripeSubscriptionId"
      WHERE l."eventType" = 'invoice.payment_succeeded' AND l."stripeLivemode" AND l.amount > 0
        AND l."stripePriceId" IN (${Prisma.join(priceIds)})
      ORDER BY l."objectId",l."createdAt"
    ), first_paid AS (
      SELECT uid,min(t) t FROM (SELECT uid,t FROM packs UNION ALL SELECT uid,t FROM invoices) r GROUP BY uid
    ), subscription_orders AS (
      SELECT c.sid,min(i.t) paid FROM sessions c
      JOIN "StripeLog" l ON l."objectId" = c.sid AND l."eventType" = 'checkout.session.completed' AND l."stripeLivemode"
      JOIN invoices i ON i.invoice = l."rawData"->>'invoice'
        OR (i.subscription = l."stripeSubscriptionId" AND i.reason = 'subscription_create')
      GROUP BY c.sid
    ), signals AS (
      SELECT m."stripeSessionId" sid,
        bool_or(m."eventType"='checkout_redirect_started') redirected,
        bool_or(m."eventType"='checkout_cancelled') cancelled,
        bool_or(m."eventType"='checkout_session_expired') expired,
        bool_or(m."eventType"='checkout_payment_failed') failed
      FROM sessions c JOIN "MonetizationEvent" m ON m."stripeSessionId" = c.sid
      GROUP BY m."stripeSessionId"
    ), outcomes AS (
      SELECT c.*, p.t pack_paid, s.paid sub_paid, COALESCE(p.t,s.paid) paid,
        f.redirected, f.cancelled, f.expired, f.failed
      FROM sessions c LEFT JOIN packs p USING (sid) LEFT JOIN subscription_orders s USING (sid)
      LEFT JOIN signals f USING (sid)
    ), by_source AS (
      SELECT source,count(*)::int sessions,count(*) FILTER (WHERE redirected)::int redirects,
        count(*) FILTER (WHERE cancelled)::int cancellations,count(*) FILTER (WHERE expired)::int expired,
        count(*) FILTER (WHERE failed)::int failed,count(pack_paid)::int AS "packPaid",count(sub_paid)::int AS "subscriptionPaid",
        count(*) FILTER (WHERE paid IS NULL AND expired IS NOT TRUE)::int unconfirmed
      FROM outcomes GROUP BY source
    ), views AS (
      SELECT uid,min(t) viewed FROM events WHERE uid IS NOT NULL AND kind IN ('offer_view','premium_modal_view','pricing_page_view')
      GROUP BY uid
    ), clicks AS (
      SELECT v.uid,min(e.t) clicked FROM views v JOIN events e ON e.uid = v.uid AND e.t >= v.viewed
      WHERE e.kind IN ('offer_click','pricing_cta_click') GROUP BY v.uid
    ), ordered AS (
      SELECT v.uid,v.viewed,c.clicked,min(o.t) checked_out,min(o.paid) paid
      FROM views v LEFT JOIN clicks c USING (uid) LEFT JOIN outcomes o ON o.uid=v.uid AND o.t >= c.clicked
      GROUP BY v.uid,v.viewed,c.clicked
    )
    SELECT count(*)::int viewers,count(clicked)::int clickers,count(checked_out)::int AS "checkoutUsers",
      count(o.paid)::int AS "paidUsers",count(*) FILTER (WHERE o.paid=f.t AND f.t>=viewed)::int AS "firstBuyers",
      count(*) FILTER (WHERE f.t IS NULL OR f.t>=viewed)::int AS "eligibleViewers",
      (SELECT count(*)::int FROM packs WHERE t>=${startDate}::date AND t<${endDate}::date+interval '1 day') AS "periodPackOrders",
      (SELECT count(*)::int FROM invoices WHERE t>=${startDate}::date AND t<${endDate}::date+interval '1 day') AS "periodSubscriptionInvoices",
      COALESCE((SELECT jsonb_agg(b ORDER BY sessions DESC,source) FROM by_source b),'[]'::jsonb) AS sources
    FROM ordered o LEFT JOIN first_paid f USING (uid)
  `;
}
