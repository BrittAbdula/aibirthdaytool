import assert from 'node:assert/strict';
import Module from 'node:module';
import type Stripe from 'stripe';
import { startFakeNeon } from './fake-neon';

process.env.STRIPE_PLUS_MONTHLY_PRICE_ID = 'price_plus_monthly';
process.env.STRIPE_CREATOR_PRO_YEARLY_PRICE_ID = 'price_creator_yearly';

const USER = 'user_1';
const START = Date.UTC(2026, 11, 1) / 1000;
const END = Date.UTC(2027, 0, 1) / 1000;
let signedIn: { user: { id: string; email: string } } | null = { user: { id: USER, email: 'one@example.test' } };
let current: Stripe.Subscription;

function stripeSubscription(overrides: { status?: string; price?: string; interval?: string; cancel?: boolean; userId?: string } = {}) {
  return {
    id: 'sub_1', customer: 'cus_1', livemode: true, status: overrides.status ?? 'active',
    cancel_at_period_end: overrides.cancel ?? false, metadata: { userId: overrides.userId ?? USER },
    items: { data: [{
      current_period_start: START, current_period_end: END,
      price: { id: overrides.price ?? 'price_plus_monthly', unit_amount: 699, currency: 'usd', recurring: { interval: overrides.interval ?? 'month' } },
    }] },
  } as unknown as Stripe.Subscription;
}

class FakeStripe {
  static createFetchHttpClient() {}
  checkout = { sessions: { retrieve: async () => ({ mode: 'subscription', client_reference_id: USER, metadata: { userId: USER }, subscription: 'sub_1' }) } };
  subscriptions = { retrieve: async () => current };
}

const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
const originalLoad = loader._load;
loader._load = function(request, ...args) {
  if (request === 'stripe') return { __esModule: true, default: FakeStripe };
  if (request === '@/auth') return { auth: async () => signedIn };
  return originalLoad.call(this, request, ...args);
};

async function main() {
  const db = await startFakeNeon();
  await db.query(`INSERT INTO "User" (id, email, "updatedAt") VALUES ($1, 'one@example.test', now())`, [USER]);
  const { POST } = await import('../src/app/api/subscription/reconcile/route');
  const { GET } = await import('../src/app/api/subscription/route');

  const confirm = () => POST(new Request('https://example.test', { method: 'POST', body: JSON.stringify({ sessionId: 'cs_live_abc' }) }));
  const refresh = () => GET(new Request('https://example.test') as Parameters<typeof GET>[0]);
  const saved = async () => (await db.query<Record<string, unknown>>(
    `SELECT u.plan AS account, s.plan, s.status, s."billingPeriod", s."cancelAtPeriodEnd" AS cancel, s."stripePriceId" AS price,
      s."stripeSubscriptionId" AS stripe, s."endDate"::text AS "end" FROM "User" u LEFT JOIN "Subscription" s ON s."userId" = u.id`)).rows;
  const activations = async () => (await db.query(`SELECT source FROM "MonetizationEvent" WHERE "eventType" = 'subscription_activated'`)).rows;

  // Returning from checkout activates the plan, once.
  current = stripeSubscription();
  const first = await confirm();
  assert.equal(first.status, 200, 'the checkout return must save the subscription');
  assert.deepEqual(await first.json(), { plan: 'PREMIUM', status: 'active' });
  const active = { account: 'PREMIUM', plan: 'PREMIUM', status: 'active', billingPeriod: 'MONTHLY', cancel: false, price: 'price_plus_monthly', stripe: 'sub_1', end: '2027-01-01 00:00:00' };
  assert.deepEqual(await saved(), [active]);
  assert.equal((await confirm()).status, 200);
  assert.deepEqual(await saved(), [active], 'repeating it changes nothing');
  assert.deepEqual(await activations(), [{ source: 'checkout_reconciliation' }], 'one activation is counted once');

  // Opening the subscription window picks up changes made at Stripe, for every plan on sale.
  current = stripeSubscription({ price: 'price_creator_yearly', interval: 'year', cancel: true });
  const window = await (await refresh()).json();
  assert.equal(window.cancel_at_period_end, true);
  assert.equal(window.interval, 'yearly');
  assert.deepEqual(await saved(), [{ ...active, billingPeriod: 'YEARLY', cancel: true, price: 'price_creator_yearly' }]);

  // A save that fails half way leaves both records as they were.
  const before = await saved();
  await db.exec(`ALTER TABLE "User" ADD CONSTRAINT keep_premium CHECK (plan <> 'FREE')`);
  current = stripeSubscription({ status: 'canceled' });
  const originalError = console.error;
  console.error = () => {};
  try {
    assert.equal((await refresh()).status, 200, 'the window still opens with the saved state');
    assert.equal((await confirm()).status, 503);
  } finally {
    console.error = originalError;
  }
  assert.deepEqual(await saved(), before, 'the subscription must not change without the account');
  await db.exec(`ALTER TABLE "User" DROP CONSTRAINT keep_premium`);
  await refresh();
  assert.deepEqual((await saved()).map(({ account, plan, status }) => ({ account, plan, status })), [{ account: 'FREE', plan: 'FREE', status: 'canceled' }]);

  // Unknown prices, other people's subscriptions and signed-out visitors change nothing.
  const canceled = await saved();
  current = stripeSubscription({ price: 'price_unknown' });
  assert.equal((await confirm()).status, 400);
  assert.equal((await refresh()).status, 200);
  current = stripeSubscription({ userId: 'user_2' });
  assert.equal((await confirm()).status, 403);
  signedIn = null;
  assert.equal((await confirm()).status, 401);
  assert.equal((await refresh()).status, 401);
  assert.deepEqual(await saved(), canceled);

  console.log('Subscription sync writes passed');
  process.exit(0);
}
void main().catch(error => { console.error(error); process.exit(1); });
