/**
 * What to offer, at which moment.
 *
 * The old paywall showed one message everywhere: a recurring team workflow with
 * a recipient roster and a brand preset. Most people who hit it were making a
 * single card for one person, so the offer answered a question they had not
 * asked. Each intent below resolves to the offer that actually matches it.
 */

import { SKUS, formatPerCardPrice, formatPrice, type SkuKey } from './plans';
import { VIDEO_CARD_COST } from './quota';

export type PaywallIntent =
  // Single-occasion moments: someone wants this card, now.
  | 'daily_limit'
  | 'video'
  | 'privacy'
  | 'download'
  | 'premium_style'
  // Recurring moments: someone is running the same process every month.
  | 'roster_limit'
  | 'batch_size'
  | 'batch_export'
  | 'preview_used'
  | 'csv_limit'
  | 'default';

export type PaywallAudience = 'single' | 'recurring';

export interface PaywallOffer {
  intent: PaywallIntent;
  audience: PaywallAudience;
  title: string;
  description: string;
  /** Listed first. */
  primary: SkuKey;
  /** Listed after it, in order. */
  secondary: SkuKey[];
}

const PACKS_AND_PLUS: Pick<PaywallOffer, 'audience' | 'primary' | 'secondary'> = {
  audience: 'single', primary: 'pack_20', secondary: ['pack_50', 'plus_monthly'],
};
const CREATOR: Pick<PaywallOffer, 'audience' | 'primary' | 'secondary'> = {
  audience: 'recurring', primary: 'creator_pro_monthly', secondary: ['plus_monthly'],
};

const OFFERS: Record<PaywallIntent, Omit<PaywallOffer, 'intent'>> = {
  daily_limit: {
    ...PACKS_AND_PLUS,
    secondary: ['pack_50'],
    title: 'Get more cards',
    description: 'Cards you buy never expire, and there are no ads.',
  },
  video: {
    ...PACKS_AND_PLUS,
    title: 'Make this one move',
    description: 'Video comes with any pack. One video uses five cards.',
  },
  privacy: {
    ...PACKS_AND_PLUS,
    title: 'Share without ads',
    description: 'Every new card stays out of the public gallery unless you choose otherwise. A pack also takes away the ads and the corner mark.',
  },
  download: {
    ...PACKS_AND_PLUS,
    title: 'Download it without the corner mark',
    description: 'Any pack takes our name off your downloads. Cards you make with it stay clean, even after the pack runs out.',
  },
  premium_style: {
    ...PACKS_AND_PLUS,
    title: 'Use any style you like',
    description: 'Every style comes with any pack, including the ones that take longer to make.',
  },
  roster_limit: {
    ...CREATOR,
    title: 'Keep everyone on one list',
    description: 'The free list holds three people. Creator Pro holds everyone, with the next 30 days already lined up.',
  },
  batch_size: {
    ...CREATOR,
    title: 'Make the whole list at once',
    description: 'Creator Pro makes up to 50 personal cards in one go, instead of a single preview.',
  },
  batch_export: {
    ...CREATOR,
    title: 'Take the finished cards with you',
    description: 'Creator Pro exports the whole batch and keeps its history for next time.',
  },
  preview_used: {
    ...CREATOR,
    title: 'That was your free preview',
    description: 'Creator Pro makes the rest of the list, and keeps your people and your brand for next month.',
  },
  csv_limit: {
    ...CREATOR,
    title: 'Import the whole list',
    description: 'The free plan takes the first three rows. Creator Pro takes all of them.',
  },
  default: {
    ...PACKS_AND_PLUS,
    title: 'Get more cards',
    description: 'Cards you buy never expire and work for every format.',
  },
};

/** What each thing for sale does about the wall they just hit. Nothing here may promise more than it lifts. */
export function describeOfferSku(key: SkuKey, intent: PaywallIntent): string {
  const sku = SKUS[key];
  if (sku.cards) {
    if (intent !== 'video') return formatPerCardPrice(sku) ?? '';
    return `Enough for ${Math.floor(sku.cards / VIDEO_CARD_COST)} videos`;
  }
  const price = `${formatPrice(sku.amountCents)} a ${sku.interval}`;
  if (sku.grantsTier === 'creator_pro') return price;
  if (intent === 'roster_limit' || intent === 'csv_limit') return `${price}. The list still stops at three people`;
  if (OFFERS[intent]?.audience === 'recurring') return `${price}. Unlimited cards, one at a time`;
  return `${price}, unlimited cards`;
}

interface CardBalance {
  /** Cards the job in hand takes. */
  needed?: number;
  /** Null until the balance has loaded, and for unlimited plans. */
  remaining: number | null | undefined;
  canWatchAd?: boolean;
}

/** Running out is said with the real numbers: a video can fail with cards still in hand. */
export function describeShortage({ needed = 1, remaining, canWatchAd }: CardBalance): Pick<PaywallOffer, 'title' | 'description'> {
  const { title, description } = OFFERS.daily_limit;
  if (typeof remaining !== 'number') return { title, description };
  if (remaining > 0) {
    return remaining < needed
      ? { title: `You need ${needed} cards for this`, description: `You have ${remaining} left. ${description}` }
      : { title, description };
  }
  return {
    title: 'You’re out of cards',
    description: canWatchAd ? 'Watch an ad to make this one, or buy a pack. Cards you buy never expire.' : description,
  };
}

export function resolvePaywallOffer(intent: PaywallIntent): PaywallOffer {
  return { intent, ...(OFFERS[intent] ?? OFFERS.default) };
}

export function isPaywallIntent(value: unknown): value is PaywallIntent {
  return typeof value === 'string' && value in OFFERS;
}
