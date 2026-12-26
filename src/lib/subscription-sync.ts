import type Stripe from 'stripe';
import type { BillingPeriod, Subscription } from '@prisma/client';
import { createTransactionalPrismaClient } from './prisma';
import { getStripeSubscriptionAnalytics, getSubscriptionInterval, getSubscriptionPeriod } from './stripe-webhook';
import { getUserPlanForSubscriptionStatus } from './subscription-status';

/** Copy Stripe's current state onto the subscription and the account: both are saved, or neither. */
export async function saveStripeSubscription(userId: string, stripeSubscription: Stripe.Subscription): Promise<Subscription> {
  const plan = getUserPlanForSubscriptionStatus(stripeSubscription.status);
  const billingPeriod: BillingPeriod = getSubscriptionInterval(stripeSubscription) === 'year' ? 'YEARLY' : 'MONTHLY';
  const { periodStart, periodEnd } = getSubscriptionPeriod(stripeSubscription);
  const data = {
    plan,
    billingPeriod,
    status: stripeSubscription.status,
    cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end,
    startDate: periodStart,
    endDate: periodEnd,
    nextBillingAt: periodEnd,
    ...getStripeSubscriptionAnalytics(stripeSubscription),
  };

  // The shared client reaches Neon over HTTP, which refuses every transaction.
  const client = createTransactionalPrismaClient();
  try {
    const [subscription] = await client.$transaction([
      client.subscription.upsert({ where: { userId }, create: { userId, ...data }, update: data }),
      client.user.update({ where: { id: userId }, data: { plan } }),
    ]);
    return subscription;
  } finally {
    await client.$disconnect();
  }
}
