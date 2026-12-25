'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface Choice {
  value: string
  label: string
  /** Two colours from the card this choice would draw. */
  swatch?: [string, string]
}

export const chipClass = (selected: boolean) => cn(
  'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
  selected ? 'border-[#202A3D] bg-[#202A3D] text-white' : 'border-[#E9D5DA] bg-white text-[#202A3D] hover:border-[#202A3D]/40 hover:bg-[#FFF8F6]',
)

export function Swatch({ colors }: { colors: [string, string] }) {
  return <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10"
    style={{ background: `linear-gradient(135deg, ${colors[0]} 50%, ${colors[1]} 50%)` }} />
}

/** One tap instead of open-scroll-pick. Rare options stay behind "More". */
export function ChipChoice({ label, value, options, visible = 8, customPlaceholder, onChange }: {
  label: string
  value: string
  options: Choice[]
  visible?: number
  customPlaceholder: string
  onChange: (value: string) => void
}) {
  const known = options.some(option => option.value === value)
  const [open, setOpen] = useState(false)
  const [custom, setCustom] = useState(false)
  const showCustom = custom || (!!value && !known)
  const shown = open ? options : options.filter((option, index) => index < visible || option.value === value)

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-[#202A3D]">{label}</legend>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {shown.map(option => (
          <button key={option.value} type="button" aria-pressed={!showCustom && option.value === value}
            className={chipClass(!showCustom && option.value === value)}
            onClick={() => { setCustom(false); onChange(option.value) }}>
            {option.swatch && <Swatch colors={option.swatch} />}{option.label}
          </button>
        ))}
        {open
          ? <button type="button" aria-pressed={showCustom} className={chipClass(showCustom)} onClick={() => { setCustom(true); if (known) onChange('') }}>Something else</button>
          : <button type="button" aria-expanded={false} className={cn(chipClass(showCustom), !showCustom && 'border-dashed text-[#525B70]')} onClick={() => setOpen(true)}>{showCustom ? value || 'Something else' : 'More'}</button>}
      </div>
      {showCustom && open && (
        <Input autoFocus aria-label={customPlaceholder} placeholder={customPlaceholder} maxLength={60} value={known ? '' : value}
          onChange={event => onChange(event.target.value)} className="mt-3 h-12 bg-white text-base" />
      )}
    </fieldset>
  )
}
