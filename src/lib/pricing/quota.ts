import type { PlanTier } from './plans';

export const FREE_TRIAL_CARDS = 1;
export const AD_REWARD_CARDS_PER_VIEW = 1;
export const AD_REWARD_DAILY_CAP = 5;
export const REWARD_MINIMUM_WAIT_MS = 3000;
export const VIDEO_CARD_COST = 5;
export const STANDARD_CARD_COST = 1;
export type CardFormat = 'image' | 'svg' | 'html' | 'video';

export interface QuotaInput {
  tier: PlanTier;
  freeTrialUsed: number;
  adCardsSpentToday: number;
  adCardsEarnedToday: number;
  packCredits: number;
}

export interface Quota {
  unlimited: boolean;
  trialRemaining: number;
  adRemaining: number;
  baseDailyCards: number;
  dailyAllowance: number;
  dailyUsed: number;
  dailyRemaining: number;
  packRemaining: number;
  totalRemaining: number;
  adCardsEarnedToday: number;
  adCardsAvailableToEarn: number;
}

export function getCardCost(format: CardFormat): number {
  return format === 'video' ? VIDEO_CARD_COST : STANDARD_CARD_COST;
}
export function isUnlimitedTier(tier: PlanTier): boolean {
  return tier === 'plus' || tier === 'creator_pro';
}
export function getQuota(input: QuotaInput): Quota {
  const unlimited = isUnlimitedTier(input.tier);
  const trialRemaining = Math.max(0, FREE_TRIAL_CARDS - clamp(input.freeTrialUsed));
  const earned = clamp(input.adCardsEarnedToday);
  const spent = clamp(input.adCardsSpentToday);
  const adRemaining = Math.max(0, earned - spent);
  const packRemaining = clamp(input.packCredits);
  const dailyRemaining = trialRemaining + adRemaining;
  return {
    unlimited, trialRemaining, adRemaining, baseDailyCards: 0,
    dailyAllowance: earned, dailyUsed: spent, dailyRemaining,
    packRemaining, totalRemaining: unlimited ? Infinity : dailyRemaining + packRemaining,
    adCardsEarnedToday: earned,
    adCardsAvailableToEarn: unlimited ? 0 : Math.max(0, AD_REWARD_DAILY_CAP - earned),
  };
}
export interface ConsumptionPlan { fromDaily: number; fromPack: number }
// A paid generation spends purchased credits even when a free trial remains.
export function planConsumption(quota: Quota, cost: number): ConsumptionPlan | null {
  if (!Number.isInteger(cost) || cost <= 0) return null;
  if (quota.unlimited) return { fromDaily: 0, fromPack: 0 };
  if (quota.packRemaining >= cost) return { fromDaily: 0, fromPack: cost };
  if (quota.trialRemaining >= cost || quota.adRemaining >= cost) return { fromDaily: cost, fromPack: 0 };
  return null;
}
export function canAfford(quota: Quota, cost: number): boolean {
  return planConsumption(quota, cost) !== null;
}
export function canEarnAdReward(quota: Quota): boolean {
  return !quota.unlimited && quota.totalRemaining === 0 && quota.adCardsAvailableToEarn > 0;
}
export function describeQuota(quota: Quota): string {
  if (quota.unlimited) return 'Unlimited cards';
  if (quota.packRemaining) return `${quota.packRemaining} purchased cards left`;
  if (quota.trialRemaining) return 'Your first card is free';
  if (quota.adRemaining) return `${quota.adRemaining} ad-earned card ready`;
  return 'Get more cards to continue';
}
function clamp(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
