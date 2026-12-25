'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { CheckoutButton } from '@/components/paywall/CheckoutButton'
import { SKUS, formatPrice, getMonthlyEquivalent, getYearlySavingsPercent, type SubscriptionSkuKey } from '@/lib/pricing/plans'
import './pricing.css'

type Billing = 'monthly' | 'yearly'

const PLANS = [
  {
    key: 'plus',
    name: 'Plus',
    who: 'For people who make cards for everyone they know.',
    includes: 'Unlimited cards, with video, every premium style, clean downloads and no ads.',
  },
  {
    key: 'creator_pro',
    name: 'Creator Pro',
    who: 'For the person responsible for a whole team’s occasions.',
    includes: 'Everything in Plus, with an unlimited roster, a 30-day queue, batches of up to 50, export and history.',
  },
] as const

const savingsFor = (plan: 'plus' | 'creator_pro') => getYearlySavingsPercent(SKUS[`${plan}_monthly`], SKUS[`${plan}_yearly`])

/** One price and one button per plan; the switch decides whether they mean a month or a year. */
export default function PlanPicker({ art }: { art: Record<'plus' | 'creator_pro', ReactNode> }) {
  const [billing, setBilling] = useState<Billing>('monthly')

  return (
    <>
      <fieldset className="pl-switch">
        <legend className="sr-only">Billing</legend>
        {(['monthly', 'yearly'] as const).map(option => (
          <label key={option}>
            <input type="radio" name="billing" value={option} checked={billing === option} onChange={() => setBilling(option)} />
            <span>{option === 'monthly' ? 'Monthly' : <>Yearly <small>save up to {Math.max(savingsFor('plus'), savingsFor('creator_pro'))}%</small></>}</span>
          </label>
        ))}
      </fieldset>

      <div className="pl-grid">
        {PLANS.map(plan => {
          const sku = `${plan.key}_${billing}` as SubscriptionSkuKey
          return (
            <article key={plan.key} className="pl-plan">
              {art[plan.key]}
              <div className="pl-body">
                <h3>{plan.name}</h3>
                <p>{plan.who}</p>
                <p className="pl-price" aria-live="polite">
                  <strong>{formatPrice(SKUS[sku].amountCents)}</strong> {billing === 'monthly' ? 'a month' : 'a year'}
                  <span>{billing === 'yearly' ? `${getMonthlyEquivalent(SKUS[sku])}, ${savingsFor(plan.key)}% less than monthly` : 'Cancel anytime'}</span>
                </p>
                <CheckoutButton sku={sku} source={`pricing_page_${sku}`} className="pr-button">
                  Start {plan.name}
                </CheckoutButton>
                <p>{plan.includes}</p>
                {plan.key === 'creator_pro' && <Link href="/creator/" className="pr-link">Try one batch preview free</Link>}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
