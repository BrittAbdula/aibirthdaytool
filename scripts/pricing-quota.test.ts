import assert from 'node:assert/strict';
import { getQuota, canAfford, planConsumption, canEarnAdReward, describeQuota, type QuotaInput } from '../src/lib/pricing/quota';
import { buildEntitlements } from '../src/lib/pricing/entitlements';
function quota(overrides: Partial<QuotaInput> = {}) {
  return getQuota({ tier: 'free', freeTrialUsed: 0, adCardsSpentToday: 0, adCardsEarnedToday: 0, packCredits: 0, ...overrides });
}
assert.equal(quota().totalRemaining, 1);
assert.equal(canAfford(quota(), 1), true);
assert.equal(canAfford(quota(), 5), false);
assert.equal(quota({ freeTrialUsed: 1 }).totalRemaining, 0);
assert.equal(canEarnAdReward(quota()), false, 'Use the trial before requesting an ad');
assert.equal(canEarnAdReward(quota({ freeTrialUsed: 1 })), true);
assert.equal(canAfford(quota({ freeTrialUsed: 1, adCardsEarnedToday: 1 }), 1), true);
assert.equal(canAfford(quota({ freeTrialUsed: 1, adCardsEarnedToday: 1, adCardsSpentToday: 1 }), 1), false);
assert.equal(canEarnAdReward(quota({ freeTrialUsed: 1, adCardsEarnedToday: 5, adCardsSpentToday: 5 })), false);
assert.deepEqual(planConsumption(quota({ packCredits: 1 }), 1), { fromDaily: 0, fromPack: 1 });
assert.equal(planConsumption(quota({ packCredits: 4 }), 5), null, 'Video cannot combine free and paid balances');
assert.deepEqual(planConsumption(quota({ packCredits: 5 }), 5), { fromDaily: 0, fromPack: 5 });
assert.equal(canAfford(quota(), -1), false);
assert.equal(canAfford(quota({ tier: 'plus' }), 5), true);
assert.equal(canEarnAdReward(quota({ tier: 'plus' })), false);
assert.equal(buildEntitlements('free', quota()).hasPaidAccess, false);
assert.equal(buildEntitlements('free', quota({ packCredits: 1 })).cleanDownload, true);
assert.equal(buildEntitlements('free', quota({ packCredits: 1 })).canExportBatch, false);
assert.equal(buildEntitlements('plus', quota({ tier: 'plus' })).batchLimit, 1);
assert.equal(buildEntitlements('creator_pro', quota({ tier: 'creator_pro' })).batchLimit, 50);
assert.equal(describeQuota(quota()), 'Your first card is free');
assert.equal(describeQuota(quota({ freeTrialUsed: 1 })), 'Get more cards to continue');
console.log('quota and entitlement rules passed');
