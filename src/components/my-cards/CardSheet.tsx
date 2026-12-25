'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { Check, Copy, MessageCircle, Trash2 } from 'lucide-react'
import type { ApiLogEntry, EditedCardEntry } from '@/app/my-cards/types'
import CardShare, { whatsappUrl } from '@/components/CardShare'
import { CardPicture } from '@/components/CardPicture'
import InteractiveCard from '@/components/InteractiveCard'
import RecipientMessage from '@/components/recipient/RecipientMessage'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { trackCard } from '@/lib/card-events'
import { stationeryFor } from '@/lib/envelope'
import { isInteractiveCardUrl } from '@/lib/interactive-card/document'
import { cardDate, cardSource, sharePath } from '@/lib/my-cards'
import { getSeoCardTypeLabel } from '@/lib/seo'
import '@/components/gallery/gallery.css'
import './my-cards.css'

export type OpenCard = { kind: 'link'; card: EditedCardEntry } | { kind: 'made'; card: ApiLogEntry }

interface CardSheetProps {
  open: OpenCard | null
  onClose: () => void
  onMakeAnother: (card: EditedCardEntry) => void
  onDelete: (open: OpenCard) => void
}

function LinkActions({ card }: { card: EditedCardEntry }) {
  const [note, setNote] = useState('')
  const [url, setUrl] = useState('')
  useEffect(() => { setUrl(window.location.origin + sharePath(card)); setNote('') }, [card])
  const type = card.cardType || ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      trackCard('share_link_copied', { shareId: card.id })
      setNote('Copied. Paste it into your chat.')
    } catch {
      setNote(url)
    }
  }

  return (
    <div>
      <div className="mc-pair">
        <button type="button" onClick={() => void copy()} className="mc-button">
          {note.startsWith('Copied') ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} Copy link
        </button>
        <a href={whatsappUrl(type, url)} target="_blank" rel="noopener noreferrer" onClick={() => trackCard('whatsapp_clicked', { shareId: card.id })}
          className="mc-button" data-quiet=""><MessageCircle size={17} aria-hidden /> WhatsApp</a>
      </div>
      <p role="status" className="mt-2 min-h-6 break-all text-sm text-[#525B70]">{note}</p>
    </div>
  )
}

/** One card, taken out to look at, with everything that can be done with it. */
export default function CardSheet({ open, onClose, onMakeAnother, onDelete }: CardSheetProps) {
  const card = open?.card
  const type = card?.cardType || ''
  const src = !open ? '' : open.kind === 'link' ? open.card.r2Url || '' : cardSource(open.card)
  const name = card?.recipientName?.trim()
  const title = `${getSeoCardTypeLabel(type)} card${name ? ` for ${name}` : ''}`

  return (
    <Dialog open={open !== null} onOpenChange={isOpen => { if (!isOpen) onClose() }}>
      <DialogContent className="look" onOpenAutoFocus={event => { event.preventDefault(); (event.currentTarget as HTMLElement).focus() }}>
        {open && card && (
          <>
            <div className="look-stage" style={{ '--desk': stationeryFor(type).desk } as CSSProperties}>
              <div className="look-card">
                {!src ? <p className="card-missing">Preview unavailable</p>
                  : isInteractiveCardUrl(src) ? <div className="look-play"><InteractiveCard src={src} title={title} className="h-full max-h-none" /></div>
                  : <CardPicture key={src} src={src} alt={title} controls priority />}
              </div>
            </div>
            <div className="look-side">
              <div>
                <DialogTitle className="pr-10 font-serif text-[1.75rem] font-semibold leading-[1.1] tracking-tight text-[#202A3D] text-balance">{title}</DialogTitle>
                <DialogDescription className="mt-2 text-[15px] text-[#525B70]">
                  {open.kind === 'made' ? `Made ${cardDate(open.card.timestamp)}`
                    : `Link made ${cardDate(open.card.createdAt)}${open.card.reply ? '. They wrote back' : open.card.opened ? '. It has been opened' : ''}`}
                </DialogDescription>
              </div>

              {open.kind === 'link' && open.card.reply && <p className="mc-answer">{open.card.reply}</p>}
              {open.kind === 'link' ? <LinkActions card={open.card} /> : <CardShare key={open.card.cardId} originalCardId={open.card.cardId} cardType={type} />}

              {open.kind === 'link' && open.card.message?.trim() && (
                <div className="look-letter"><RecipientMessage message={open.card.message} recipientName={name} senderName={open.card.senderName} /></div>
              )}

              <div className="mc-actions md:mt-auto">
                {open.kind === 'link' && name && <button type="button" onClick={() => onMakeAnother(open.card)}>Make {name} another</button>}
                {open.kind === 'link' && <a href={sharePath(open.card)} target="_blank" rel="noopener noreferrer">See what they see</a>}
                <Link href={`/${encodeURIComponent(type)}/edit/${encodeURIComponent(open.kind === 'link' ? open.card.id : open.card.cardId)}/`}>Edit or download</Link>
                <button type="button" onClick={() => onDelete(open)}><Trash2 size={15} aria-hidden /> Delete</button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
