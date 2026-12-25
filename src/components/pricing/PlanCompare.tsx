'use client'

import { useState } from 'react'
import { PLAN_FEATURE_ROWS } from '@/lib/pricing/features'
import './pricing.css'

const PLANS = [
  { key: 'free', label: 'Free' },
  { key: 'pack', label: 'Card pack' },
  { key: 'plus', label: 'Plus' },
  { key: 'creatorPro', label: 'Creator Pro' },
] as const

type PlanKey = (typeof PLANS)[number]['key']

/** Four columns on a wide screen. On a phone, one plan at a time, so nothing scrolls sideways. */
export default function PlanCompare() {
  const [shown, setShown] = useState<PlanKey>('pack')
  return (
    <div className="cmp" data-shown={shown}>
      <div className="cmp-pick" role="group" aria-label="Plan to show">
        {PLANS.map(plan => (
          <button key={plan.key} type="button" aria-pressed={shown === plan.key} onClick={() => setShown(plan.key)}>{plan.label}</button>
        ))}
      </div>
      <table>
        <caption className="sr-only">Compare Free, card packs, Plus and Creator Pro</caption>
        <thead>
          <tr>
            <th scope="col">What you get</th>
            {PLANS.map(plan => <th key={plan.key} scope="col" data-plan={plan.key}>{plan.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {PLAN_FEATURE_ROWS.map(row => (
            <tr key={row.feature}>
              <th scope="row">{row.feature}</th>
              {PLANS.map(plan => (
                <td key={plan.key} data-plan={plan.key} data-off={row[plan.key] === 'Locked' || undefined}>{row[plan.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
