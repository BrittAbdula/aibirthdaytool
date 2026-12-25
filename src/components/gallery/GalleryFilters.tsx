'use client'

import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import LiveCard from '@/components/live-card/LiveCard'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CARD_TYPES, RELATIONSHIPS } from '@/lib/card-constants'
import { GALLERY_TABS, PRIMARY_GALLERY_TYPES, type GalleryTab } from '@/lib/gallery-navigation'
import { forRecipient } from '@/lib/seo'
import { readStudioDraft } from '@/lib/studio-draft'
import { cn } from '@/lib/utils'
import './gallery.css'

interface GalleryFiltersProps {
  tab: GalleryTab
  type: string | null
  relationship: string | null
  onTabChange: (tab: GalleryTab) => void
  onTypeChange: (type: string | null) => void
  onRelationshipChange: (relationship: string | null) => void
}

const ANYONE = 'anyone'

/** Occasions that share a drawing get different colours, so the rack stays easy to scan. */
const RACK_GOAL: Record<string, string> = { wedding: 'fun', graduation: 'surprise' }

const primaryTypes = PRIMARY_GALLERY_TYPES.map((type) => CARD_TYPES.find((cardType) => cardType.type === type)).filter(
  (cardType): cardType is (typeof CARD_TYPES)[number] => Boolean(cardType)
)
const moreTypes = CARD_TYPES.filter((cardType) => !PRIMARY_GALLERY_TYPES.includes(cardType.type))

/** The occasions as a rack of small cards. They carry the name typed on the homepage, if there was one. */
export function GalleryFilters({
  tab,
  type,
  relationship,
  onTabChange,
  onTypeChange,
  onRelationshipChange,
}: GalleryFiltersProps) {
  const [name, setName] = useState('')
  useEffect(() => setName(readStudioDraft().recipientName || ''), [])
  const selectedMoreType = moreTypes.find((cardType) => cardType.type === type)

  return (
    <>
      <div role="group" aria-label="Filter by occasion" className="rack scrollbar-hide">
        <button type="button" onClick={() => onTypeChange(null)} aria-pressed={type === null} className="rack-item">
          <span className="rack-card rack-fan" aria-hidden>
            {['sorry', 'thankyou', 'birthday'].map((cardType) => (
              <LiveCard key={cardType} id={`fan-${cardType}`} cardType={cardType} recipientName={name} still />
            ))}
          </span>
          All
        </button>
        {primaryTypes.map((cardType) => (
          <button key={cardType.type} type="button" onClick={() => onTypeChange(cardType.type)} aria-pressed={type === cardType.type} className="rack-item">
            <span className="rack-card" aria-hidden><LiveCard id={`rack-${cardType.type}`} cardType={cardType.type} goal={RACK_GOAL[cardType.type]} recipientName={name} still /></span>
            {cardType.label}
          </button>
        ))}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger aria-label={selectedMoreType ? `Occasion: ${selectedMoreType.label}. More occasions` : 'More occasions'}
            data-selected={!!selectedMoreType || undefined} className="rack-item">
            <span className="rack-card" aria-hidden>
              {selectedMoreType
                ? <LiveCard id="rack-more" cardType={selectedMoreType.type} recipientName={name} still />
                : <span className="rack-more">+{moreTypes.length}</span>}
            </span>
            <span className="inline-flex items-center gap-0.5">{selectedMoreType ? selectedMoreType.label : 'More'}<ChevronDown className="h-4 w-4" aria-hidden /></span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="grid w-72 grid-cols-2 gap-0.5 rounded-xl border-[#EBD3D4] bg-white p-2">
            {moreTypes.map((cardType) => (
              <DropdownMenuItem
                key={cardType.type}
                onSelect={() => onTypeChange(cardType.type)}
                className={cn(
                  'min-h-11 rounded-lg px-2 py-2 text-sm text-[#202A3D] focus:bg-[#FFF1F5]',
                  type === cardType.type && 'bg-[#FFF1F5] font-semibold text-primary'
                )}
              >
                {cardType.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="shelf-bar">
        <div role="tablist" aria-label="Sort cards" className="shelf-tabs">
          {GALLERY_TABS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => onTabChange(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <Select value={relationship ?? ANYONE} onValueChange={(value) => onRelationshipChange(value === ANYONE ? null : value)}>
          <SelectTrigger
            aria-label="Filter by recipient"
            className="h-11 w-auto shrink-0 gap-1.5 border-0 bg-transparent px-1 text-sm font-semibold sm:px-2 sm:text-[15px] text-[#202A3D] shadow-none focus:ring-2 focus:ring-primary/40"
          >
            <SelectValue placeholder="For anyone" />
          </SelectTrigger>
          <SelectContent align="end" className="rounded-xl border-[#EBD3D4] bg-white">
            <SelectItem value={ANYONE}>For anyone</SelectItem>
            {RELATIONSHIPS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <span className="inline-block first-letter:uppercase">{forRecipient(item.value)}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  )
}
