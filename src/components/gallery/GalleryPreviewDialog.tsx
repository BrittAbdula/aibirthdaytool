'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react'
import { CardPicture, isVideoUrl } from '@/components/CardPicture'
import InteractiveCard from '@/components/InteractiveCard'
import RecipientMessage from '@/components/recipient/RecipientMessage'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { Card } from '@/lib/cards'
import { stationeryFor } from '@/lib/envelope'
import { buildInspirationHref } from '@/lib/gallery-navigation'
import { isInteractiveCardUrl } from '@/lib/interactive-card/document'
import { buildCardPreviewAlt, forRecipient, getSeoCardTypeLabel } from '@/lib/seo'
import { readStudioDraft, saveStudioDraft } from '@/lib/studio-draft'
import './gallery.css'

interface GalleryPreviewDialogProps {
  /** Everything on the shelves, in order, so people can keep walking along them. */
  cards: Card[]
  card: Card | null
  onCardChange: (card: Card | null) => void
  /** Called when only a few cards are left to look at. */
  onNearEnd?: () => void
}

export function GalleryPreviewDialog({ cards, card, onCardChange, onNearEnd }: GalleryPreviewDialogProps) {
  const [copied, setCopied] = useState(false)
  const [name, setName] = useState('')
  const [direction, setDirection] = useState<'next' | 'previous' | undefined>()
  const touch = useRef<{ x: number; y: number } | null>(null)
  const index = card ? cards.findIndex((item) => item.id === card.id) : -1
  const previous = index > 0 ? cards[index - 1] : undefined
  const next = index >= 0 ? cards[index + 1] : undefined
  const open = card !== null

  useEffect(() => { if (open) setName((current) => current || readStudioDraft().recipientName || '') }, [open])

  useEffect(() => {
    if (index >= 0 && index >= cards.length - 4) onNearEnd?.()
  }, [index, cards.length, onNearEnd])

  // The neighbours are ready before anyone asks for them.
  useEffect(() => {
    for (const neighbour of [previous, next]) {
      if (neighbour?.r2Url && !isVideoUrl(neighbour.r2Url) && !isInteractiveCardUrl(neighbour.r2Url)) new Image().src = neighbour.r2Url
    }
  }, [previous, next])

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timeout)
  }, [copied])

  const go = (way: 'next' | 'previous') => {
    const target = way === 'next' ? next : previous
    if (!target) return
    setDirection(way)
    setCopied(false)
    onCardChange(target)
  }

  const copyMessage = async () => {
    if (!card?.message) return
    try {
      await navigator.clipboard.writeText(card.message)
      setCopied(true)
    } catch (error) {
      console.error('Copy failed:', error)
    }
  }

  const type = card ? getSeoCardTypeLabel(card.cardType) : ''
  const recipient = forRecipient(card?.relationship)
  const typed = name.trim()

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) { setDirection(undefined); onCardChange(null) } }}>
      <DialogContent
        className="look"
        onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus() }}
        onKeyDown={(event) => {
          if ((event.target as HTMLElement).tagName === 'INPUT') return
          if (event.key === 'ArrowRight') go('next')
          if (event.key === 'ArrowLeft') go('previous')
        }}
      >
        {card && (
          <>
            <div className="look-stage" style={{ '--desk': stationeryFor(card.cardType).desk } as CSSProperties}
              onTouchStart={(event) => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY } }}
              onTouchEnd={(event) => {
                if (!touch.current) return
                const x = event.changedTouches[0].clientX - touch.current.x
                const y = event.changedTouches[0].clientY - touch.current.y
                touch.current = null
                if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? 'next' : 'previous')
              }}>
              <div key={card.id} className="look-card" data-direction={direction}>
                {!card.r2Url ? <p className="card-missing">Preview unavailable</p>
                  : isInteractiveCardUrl(card.r2Url) ? <div className="look-play"><InteractiveCard src={card.r2Url} className="h-full max-h-none" /></div>
                  : <CardPicture src={card.r2Url} alt={buildCardPreviewAlt(card.cardType, card.relationship)} controls priority />}
              </div>
              <button type="button" onClick={() => go('previous')} disabled={!previous} aria-label="Previous card" className="look-step left-3"><ArrowLeft aria-hidden /></button>
              <button type="button" onClick={() => go('next')} disabled={!next} aria-label="Next card" className="look-step right-3"><ArrowRight aria-hidden /></button>
            </div>

            <div className="look-side">
              <DialogTitle className="pr-10 font-serif text-[1.75rem] font-semibold leading-[1.1] tracking-tight text-[#202A3D] text-balance">
                {type} card {recipient}
              </DialogTitle>
              <DialogDescription className="sr-only">A public card. Use the arrow keys to see the next one.</DialogDescription>

              {card.message?.trim() && (
                <div className="look-words">
                  <div className="look-letter"><RecipientMessage message={card.message} /></div>
                  <button type="button" onClick={() => void copyMessage()} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary underline-offset-4 hover:underline">
                    {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                    {copied ? 'Copied' : 'Copy these words'}
                  </button>
                </div>
              )}

              <div className="md:mt-auto">
                <label className="block font-semibold text-[#202A3D]">
                  Who is yours for?
                  <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Their name" autoComplete="off" className="look-name" />
                </label>
                <Link href={buildInspirationHref(card)} onClick={() => { if (typed) saveStudioDraft(typed) }} className="look-make">
                  <span className="truncate">{typed ? `Make one for ${typed}` : 'Make one like this'}</span>
                </Link>
                <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-[#525B70]">
                  <a href={`/to/${card.id}/`} target="_blank" rel="noopener noreferrer">Open it as a letter</a>
                  <Link href={`/${card.cardType}/edit/${card.id}/`}>Edit this card</Link>
                </p>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
