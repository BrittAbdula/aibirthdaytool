'use client'

import LiveCard, { type LiveCardProps } from '@/components/live-card/LiveCard'
import { getCardCost } from '@/lib/pricing/quota'
import type { OutputFormat } from '@/lib/style-presets'
import { cn } from '@/lib/utils'

const FORMATS: { id: OutputFormat; name: string; line: string }[] = [
  { id: 'html', name: 'Interactive', line: 'They tap or hold to find a hidden surprise.' },
  { id: 'svg', name: 'Animated', line: 'Plays on its own the moment it opens.' },
  { id: 'image', name: 'Image', line: 'A still to save, print, or post.' },
  { id: 'video', name: 'Video', line: 'A short moving scene to save or share.' },
]

export function FormatPicker({ value, lockedToInteractive, card, onChange }: {
  value: OutputFormat
  lockedToInteractive: boolean
  card: LiveCardProps
  onChange: (format: OutputFormat) => void
}) {
  return (
    <div role="group" aria-label="Choose format" className="grid gap-3 sm:grid-cols-2">
      {FORMATS.map(({ id, name, line }) => {
        const selected = value === id
        const cost = getCardCost(id)
        return (
          <button key={id} type="button" aria-pressed={selected} disabled={lockedToInteractive && id !== 'html'} onClick={() => onChange(id)}
            className={cn('group flex items-center gap-4 rounded-2xl border p-3 pr-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45',
              selected ? 'border-[#202A3D] bg-white shadow-[0_10px_24px_-14px_rgba(32,42,61,.5)] ring-1 ring-[#202A3D]' : 'border-[#EFDDE1] bg-[#FFFBFA] hover:border-[#202A3D]/35')}>
            <span aria-hidden className={cn('format-demo relative block w-[62px] shrink-0 transition-transform', selected ? '-rotate-3' : 'group-hover:-rotate-2')} data-format={id}>
              <LiveCard {...card} id={`format-${id}`} still={id !== 'svg'} />
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-lg font-semibold text-[#202A3D]">{name}</span>
                <span className="whitespace-nowrap text-xs font-semibold text-[#6B5560]">{cost} {cost === 1 ? 'card' : 'cards'}</span>
              </span>
              <span className="mt-0.5 block text-sm leading-5 text-[#525B70]">{line}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
