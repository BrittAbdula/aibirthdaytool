'use client'

import { useRef, useState } from 'react'
import { Copy, MessageCircle } from 'lucide-react'
import { recordUserAction } from '@/lib/action'
import { isApology, occasionGroup } from '@/lib/card-intent'
import { trackCard } from '@/lib/card-events'
import { Button } from '@/components/ui/button'

interface CardShareProps {
  cardType: string
  originalCardId: string
  draft?: { editedContent: string; recipientName: string; senderName: string }
  entry?: 'generator' | 'quick' | 'reply' | 'remix'
}

export function whatsappUrl(cardType: string, link: string) {
  const text = isApology(cardType) ? 'Something I wanted to say, whenever you’re ready.' :
    cardType === 'birthday' ? 'I made you a little birthday surprise 🎁' : 'Made this thinking of you 💌'
  return 'https://wa.me/?text=' + encodeURIComponent(`${text} ${link}`)
}

export default function CardShare({ cardType, originalCardId, draft, entry = 'generator' }: CardShareProps) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [saved, setSaved] = useState<{ id: string; url: string }>()
  const pending = useRef(false)

  async function share(channel: 'copy' | 'whatsapp') {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setNotice('')
    const tab = channel === 'whatsapp' ? window.open('', '_blank') : null
    if (tab) tab.opener = null
    try {
      let link = saved
      if (!link) {
        const response = await fetch('/api/edited-cards/', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ originalCardId, cardType, ...(draft || { shareOriginal: true }) }),
        })
        if (!response.ok) throw new Error()
        const { id } = await response.json()
        link = { id, url: `${window.location.origin}/to/${id}/` }
        setSaved(link)
        void recordUserAction(originalCardId, 'send').catch(() => {})
        const fields = { entry, shareId: id, cardId: originalCardId, occasion: occasionGroup(cardType) } as const
        trackCard('link_created', fields)
        if (entry === 'remix') trackCard('remix_completed', fields)
      }
      const fields = { shareId: link.id, entry }
      if (channel === 'whatsapp') {
        trackCard('whatsapp_clicked', fields)
        const url = whatsappUrl(cardType, link.url)
        if (tab) tab.location.replace(url)
        else window.location.assign(url)
      } else {
        try {
          await navigator.clipboard.writeText(link.url)
          trackCard('share_link_copied', fields)
          setNotice('Copied. Paste this link into your chat.')
        } catch {
          setNotice('Select and copy your link below.')
        }
      }
    } catch {
      tab?.close()
      setNotice('Could not save this card. Please try again.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-12 flex-1 gap-2" disabled={busy} onClick={() => share('whatsapp')}>
          <MessageCircle size={17} /> WhatsApp
        </Button>
        <Button type="button" variant="outline" className="h-12 flex-1 gap-2" disabled={busy} onClick={() => share('copy')}>
          <Copy size={16} /> Copy link
        </Button>
      </div>
      <p role="status" className="text-sm text-slate-600">{busy ? 'Saving your card…' : notice || 'Anyone with the link can open it. Hidden from the gallery.'}</p>
      {saved && <input aria-label="Card link" readOnly value={saved.url} onFocus={event => event.target.select()} className="w-full rounded-md border p-2 text-sm" />}
    </div>
  )
}
