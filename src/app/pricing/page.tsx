import type { Metadata } from 'next';
import Link from 'next/link';
import GalleryHeader from '@/components/gallery/GalleryHeader';
import { PackCheckout } from '@/components/paywall/PackCheckout';
import PackFan from '@/components/pricing/PackFan';
import { CalendarArt, RosterArt } from '@/components/pricing/PlanArt';
import PlanCompare from '@/components/pricing/PlanCompare';
import PlanPicker from '@/components/pricing/PlanPicker';
import { PricingPageTracker } from '@/components/PricingPageTracker';
import { SKUS, formatPerCardPrice, formatPrice } from '@/lib/pricing/plans';
import { AD_REWARD_DAILY_CAP, VIDEO_CARD_COST } from '@/lib/pricing/quota';

export const metadata: Metadata = {
  title: 'Pricing | MewTruCard',
  description:
    'Make your first card free. Watch ads or buy cards to continue. Card packs from $2.99 never expire. Subscribe only if you make cards all the time.',
  alternates: { canonical: '/pricing' },
  openGraph: {
    title: 'MewTruCard Pricing',
    description: 'One free trial card, ad-earned cards, card packs that never expire, and subscriptions for regular creators.',
    url: 'https://mewtrucard.com/pricing',
    images: [{ url: 'https://mewtrucard.com/og-cover.jpg', width: 1200, height: 630, alt: 'MewTruCard pricing' }],
  },
};

const packs = [
  { sku: SKUS.pack_20, note: 'most popular', cardType: 'thankyou', name: 'Oliver' },
  { sku: SKUS.pack_50, note: 'best value', cardType: 'love', name: 'June' },
];

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-[#FFF8F6] text-[#202A3D]">
      <PricingPageTracker />

      <GalleryHeader title="Your first card is free">
        After that, watch an available ad for each extra card, up to {AD_REWARD_DAILY_CAP} a day, or buy
        a pack. Cards you buy never expire.
      </GalleryHeader>

      {/* One occasion: the case most people are actually in. */}
      <section aria-label="Card packs" className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pb-20 lg:px-8 lg:pt-7">
        <div className="pk-row">
          <div className="pk pk-one">
            <PackFan count={1} cardType="birthday" name="Maya" />
            <div className="pk-text">
              <h2>First card</h2>
              <p className="pk-price"><strong>$0</strong></p>
              <Link href="/birthday/" className="pr-button inline-flex items-center justify-center" data-quiet="">Make a card</Link>
              <p className="pk-more">No payment card needed.</p>
            </div>
          </div>

          {packs.map(({ sku, note, cardType, name }, index) => (
            <div key={sku.key} className="pk">
              <PackFan count={sku.cards ?? 1} cardType={cardType} name={name} />
              <div className="pk-text">
                <h2>{sku.label} <em>{note}</em></h2>
                <p className="pk-price"><strong>{formatPrice(sku.amountCents)}</strong> {formatPerCardPrice(sku)}</p>
                <PackCheckout pack={sku} quiet={index > 0} />
              </div>
            </div>
          ))}
        </div>

        <p className="mt-12 max-w-3xl text-lg leading-8 text-[#475066] sm:mt-14">
          Both packs unlock video, premium styles, clean downloads and ad-free card making.
          A video uses {VIDEO_CARD_COST} cards and anything else uses one. If a card fails to generate, you
          aren’t charged for it. Payment is handled by Stripe.
        </p>
      </section>

      {/* Every occasion: the recurring case. */}
      <section className="bg-[#E4E9F3] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-end lg:gap-12">
            <h2 className="font-serif text-4xl font-semibold leading-[1.06] tracking-tight text-balance sm:text-5xl">
              For people who make cards all the time
            </h2>
            <p className="text-base leading-7 text-[#475066]">
              Every birthday in the family, or everyone’s work anniversary. If that isn’t you, a pack is the better buy.
            </p>
          </div>
          <PlanPicker art={{ plus: <CalendarArt />, creator_pro: <RosterArt /> }} />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <h2 className="mb-6 font-serif text-3xl font-semibold tracking-tight sm:mb-9 sm:text-4xl">Everything side by side</h2>
        <PlanCompare />
      </section>
    </main>
  );
}
