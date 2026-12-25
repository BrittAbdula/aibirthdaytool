'use client'

import type { CSSProperties } from 'react'
import { handWidth, stationeryFor } from '@/lib/envelope'

interface EnvelopeFieldsProps {
  cardType: string
  to: string
  from: string
  onTo: (value: string) => void
  onFrom: (value: string) => void
}

/** The envelope they will get. The two names are written straight onto it. */
export default function EnvelopeFields({ cardType, to, from, onTo, onFrom }: EnvelopeFieldsProps) {
  const kit = stationeryFor(cardType)
  const style = {
    '--paper': kit.paper, '--ink': kit.ink, '--stamp': kit.wax,
    '--name': `${Math.min(15, 80 / Math.max(1, handWidth(to || 'Their name'))).toFixed(1)}cqw`,
  } as CSSProperties
  return (
    <div className="ev" style={style}>
      <label className="ev-from">
        <span>From</span>
        <input value={from} onChange={event => onFrom(event.target.value)} maxLength={60} placeholder="Your name" autoComplete="off" />
      </label>
      <i aria-hidden />
      <label className="ev-to">
        <span>To</span>
        <input value={to} onChange={event => onTo(event.target.value)} maxLength={60} placeholder="Their name" autoComplete="off" />
      </label>
    </div>
  )
}
