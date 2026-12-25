'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { CardPicture } from '@/components/CardPicture'
import InteractiveCard from '@/components/InteractiveCard'
import Envelope from './Envelope'
import { recordUserAction } from '@/lib/action'
import { trackCard } from '@/lib/card-events'
import { occasionGroup } from '@/lib/card-intent'
import { stationeryFor } from '@/lib/envelope'
import './recipient.css'

interface RecipientStageProps {
  editedCardId: string
  originalCardId: string
  cardType: string
  /** A stored picture, video or interactive card, or an SVG as a data URL. */
  src: string
  interactive: boolean
  recipientName?: string | null
  senderName?: string | null
  postmark?: string
  ownCard: boolean
  /** The letter and the music. Neither appears until the envelope is open. */
  letter?: ReactNode
  music?: ReactNode
  /** Replying and making a card of one's own, also held back until then. */
  children: ReactNode
}

export default function RecipientStage({
  editedCardId, originalCardId, cardType, src, interactive, recipientName, senderName, postmark, ownCard, letter, music, children,
}: RecipientStageProps) {
  const [open, setOpen] = useState(false)
  // Once read, the letter stays: opening the envelope again is only for show.
  const [seen, setSeen] = useState(false)
  const revealed = useRef(false)
  const kit = stationeryFor(cardType)
  const side = !interactive && !!(letter || music)

  useEffect(() => {
    if (ownCard) return
    const key = `mtc_viewed_${editedCardId}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* Storage is optional. */ }
    trackCard('recipient_opened', { shareId: editedCardId, entry: 'recipient', occasion: occasionGroup(cardType) })
    void recordUserAction(originalCardId, 'recipient_view').catch(() => {})
  }, [editedCardId, originalCardId, cardType, ownCard])

  useEffect(() => {
    if (!open) return
    setSeen(true)
    // Interactive cards report their own surprise, which comes later than the envelope.
    if (ownCard || interactive || revealed.current) return
    revealed.current = true
    trackCard('surprise_revealed', { shareId: editedCardId, entry: 'recipient' })
  }, [open, ownCard, interactive, editedCardId])

  const title = `A card for ${recipientName?.trim() || 'you'}`

  return (
    <main className="rc" data-seen={seen || undefined} data-side={side || undefined} data-interactive={interactive || undefined}
      style={{ '--desk': kit.desk, '--accent': kit.accent } as CSSProperties}>
      {ownCard && (
        <p className="rc-own">This is what they’ll see. <Link href="/my-cards/?view=sent">Check for replies in My Cards</Link></p>
      )}
      <h1 className="sr-only">{title}</h1>
      <div className="rc-scene">
        <div className="rc-card">
          <Envelope cardType={cardType} recipientName={recipientName} senderName={senderName} postmark={postmark} fill={interactive} onOpenChange={setOpen}>
            {interactive ? (
              <div data-card-face className="rc-full">
                <InteractiveCard src={src} title={title} className="h-full max-h-none" trackingShareId={editedCardId}
                  trackingCardId={ownCard ? undefined : originalCardId} />
              </div>
            ) : <div className="rc-picture"><CardPicture src={src} alt={title} controls priority /></div>}
          </Envelope>
        </div>
        {seen && side && <div className="rc-side">{letter}{music}</div>}
      </div>
      {seen && <>
        {interactive && <a href="#card-reply" className="rc-more">{ownCard ? 'More' : 'Write back'} <span aria-hidden>↓</span></a>}
        <div className="rc-after">
          {interactive && music}
          {children}
        </div>
      </>}
      <footer className="rc-foot">Made on <Link href="/">MewTruCard</Link></footer>
    </main>
  )
}
