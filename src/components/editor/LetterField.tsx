'use client'

import { useId } from 'react'
import { letterParts } from '@/lib/envelope'

interface LetterFieldProps {
  value: string
  to: string
  from: string
  onChange: (value: string) => void
}

/** The same sheet the recipient unfolds, with their greeting and your name already in place. */
export default function LetterField({ value, to, from, onChange }: LetterFieldProps) {
  const id = useId()
  const { greeting, signature } = letterParts(value, to, from)
  return (
    <div className="lt" data-long={value.trim().length > 280 || undefined}>
      <label htmlFor={id} className="sr-only">Your letter</label>
      {greeting && <p>{greeting}</p>}
      <div className="lt-grow" data-value={value}>
        <textarea id={id} value={value} onChange={event => onChange(event.target.value)} rows={3} maxLength={3000} placeholder="Write something only you would say" />
      </div>
      {signature && <p className="lt-name">{signature}</p>}
    </div>
  )
}
