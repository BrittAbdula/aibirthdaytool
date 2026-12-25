import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { paymentFunnelQuery, type PaymentFunnelStats } from '../src/lib/payment-funnel-stats';

async function main() {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE "MonetizationEvent" ("userId" text,"stripeSessionId" text,"eventType" text,"createdAt" timestamp,source text);
    CREATE TABLE "Purchase" ("userId" text,"stripeSessionId" text,"createdAt" timestamp,"stripeLivemode" boolean,status text,"amountCents" int);
    CREATE TABLE "Subscription" ("stripeSubscriptionId" text,"userId" text);
    CREATE TABLE "StripeLog" ("objectId" text,"stripeSubscriptionId" text,"userId" text,"rawData" jsonb,"createdAt" timestamp,
      "eventType" text,"stripeLivemode" boolean,amount int,"stripePriceId" text);
    INSERT INTO "MonetizationEvent" VALUES
      ('pack',NULL,'offer_view','2026-11-01','quota'),('pack',NULL,'offer_click','2026-11-02','quota'),
      ('pack','cs_live_pack','checkout_session_created','2026-11-03','quota'),('pack','cs_live_pack','checkout_session_created','2026-11-03','quota'),
      ('pack','cs_live_pack','checkout_redirect_started','2026-11-03','quota'),('pack','cs_live_pack','checkout_redirect_started','2026-11-03','quota'),
      ('pack','cs_live_pack','checkout_payment_failed','2026-11-03','quota'),
      ('sub',NULL,'premium_modal_view','2026-11-01','pricing'),('sub',NULL,'pricing_cta_click','2026-11-02','pricing'),
      ('sub','cs_live_sub','checkout_session_created','2026-11-03','pricing'),
      ('sub','cs_live_sub','subscription_activated','2026-11-03','pricing'),
      ('cancel',NULL,'offer_click','2026-11-01','quota'),('cancel',NULL,'offer_view','2026-11-02','quota'),
      ('cancel','cs_test_never','checkout_session_created','2026-11-02','quota'),
      ('cancel','cs_live_cancel','checkout_session_created','2026-11-03','quota'),
      ('cancel','cs_live_cancel','checkout_cancelled','2026-11-03','quota'),
      ('cancel','cs_live_cancel','checkout_session_expired','2026-11-04','quota'),
      ('direct','cs_live_unconfirmed','checkout_session_created','2026-11-03','direct');
    INSERT INTO "Purchase" VALUES
      ('pack','cs_live_pack','2026-12-01',true,'completed',299),('cancel','cs_test_never','2026-11-22',false,'completed',299);
    INSERT INTO "Subscription" VALUES ('sub1','sub');
    INSERT INTO "StripeLog" VALUES
      ('old','sub1',NULL,'{}','2026-10-01','invoice.payment_succeeded',true,299,'price'),
      ('cs_live_sub','sub1','sub','{"invoice":"in1"}','2026-11-04','checkout.session.completed',true,299,'price'),
      ('in1','sub1',NULL,'{"billing_reason":"subscription_create"}','2026-11-04','invoice.payment_succeeded',true,299,'price'),
      ('in1','sub1',NULL,'{"billing_reason":"subscription_create"}','2026-11-05','invoice.payment_succeeded',true,299,'price'),
      ('foreign',NULL,NULL,'{}','2026-11-04','invoice.payment_succeeded',true,999,'other-price'),
      ('in2','sub1',NULL,'{"billing_reason":"subscription_cycle"}','2026-11-28','invoice.payment_succeeded',true,299,'price');
  `);
  const q = paymentFunnelQuery('2026-11-01','2026-11-30',['price']);
  const [r] = (await db.query<PaymentFunnelStats>(q.text, q.values)).rows;
  assert.deepEqual([r.viewers,r.clickers,r.checkoutUsers,r.paidUsers,r.eligibleViewers,r.firstBuyers],[3,2,2,2,2,1]);
  assert.deepEqual([r.periodPackOrders,r.periodSubscriptionInvoices],[0,2], 'Period receipts and eventual session outcomes have different date scopes');
  assert.deepEqual(r.sources.find(s => s.source === 'quota'), {
    source:'quota',sessions:2,redirects:1,cancellations:1,expired:1,failed:1,packPaid:1,subscriptionPaid:0,unconfirmed:0,
  });
  assert.equal(r.sources.find(s => s.source === 'direct')?.unconfirmed,1);
  assert.equal(r.sources.find(s => s.source === 'pricing')?.subscriptionPaid,1);
  await db.close();
  console.log('Ordered payment funnel, live receipt attribution and checkout outcomes passed');
}
main().catch(e => { console.error(e); process.exitCode=1; });
