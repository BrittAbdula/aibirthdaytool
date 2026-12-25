'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { CardPicture } from '@/components/CardPicture'
import { whatsappUrl } from '@/components/CardShare'
import MailEnvelope from '@/components/my-cards/MailEnvelope'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { trackCard } from '@/lib/card-events'
import { stationeryFor } from '@/lib/envelope'

export interface SavedCard {
  id: string
  url: string
  /** They changed a link that is already out there. */
  updated: boolean
  isPublic: boolean
}

interface SendDialogProps {
  saved: SavedCard | null
  open: boolean
  onClose: () => void
  cardType: string
  recipientName: string
  picture: string
}

/** The card is in its envelope. All that is left is to send it. */
export default function SendDialog({ saved, open, onClose, cardType, recipientName, picture }: SendDialogProps) {
  const [copied, setCopied] = useState(false)
  const [shares, setShares] = useState(false)
  const name = recipientName.trim()
  const url = saved?.url || ''

  useEffect(() => { setCopied(false); setShares(typeof navigator.share === 'function') }, [open])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      trackCard('share_link_copied', { entry: 'editor', shareId: saved?.id })
      setCopied(true)
    } catch {
      document.querySelector<HTMLInputElement>('.sd-url')?.select()
    }
  }

  return (
    <Dialog open={open && !!saved} onOpenChange={next => { if (!next) onClose() }}>
      <DialogContent className="sd" onOpenAutoFocus={event => { event.preventDefault(); (event.currentTarget as HTMLElement).focus() }}>
        {saved && (
          <>
            <div className="sd-stage" style={{ '--desk': stationeryFor(cardType).desk } as CSSProperties}>
              <div><MailEnvelope cardType={cardType} name={name || 'You'} cards={[<CardPicture key="card" src={picture} alt="" align="bottom" priority />]} /></div>
            </div>
            <div className="sd-body">
              <DialogTitle className="sd-title">
                {saved.updated ? `${name ? `${name}’s card` : 'Your card'} is up to date` : `${name ? `${name}’s card` : 'Your card'} is ready to send`}
              </DialogTitle>
              <DialogDescription className="sd-note">
                {saved.updated && 'The link you already sent now opens this version. '}
                {saved.isPublic ? 'Anyone with the link can open it, and it shows in the gallery.' : 'Anyone with the link can open it. It stays out of the gallery.'}
              </DialogDescription>
              <div className="sd-pair">
                <a href={whatsappUrl(cardType, url)} target="_blank" rel="noopener noreferrer" className="ed-button"
                  onClick={() => trackCard('whatsapp_clicked', { entry: 'editor', shareId: saved.id })}><MessageCircle size={17} aria-hidden /> WhatsApp</a>
                <button type="button" onClick={() => void copy()} className="ed-button" data-quiet="">
                  {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
              <span role="status" className="sr-only">{copied ? 'Link copied' : ''}</span>
              <input readOnly value={url} aria-label="Card link" onFocus={event => event.target.select()} className="sd-url" />
              <p className="sd-more">
                <a href={url} target="_blank" rel="noopener noreferrer">See what they see</a>
                <a href={`mailto:?body=${encodeURIComponent(url)}`}>Email it</a>
                {shares && <button type="button" onClick={() => void navigator.share({ url }).catch(() => { /* Closed without choosing. */ })}>More ways to send</button>}
              </p>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
