'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Check } from 'lucide-react'
import LiveCard from '@/components/live-card/LiveCard'
import { recordUserAction } from '@/lib/action'
import { trackCard, trackSource } from '@/lib/card-events'
import { isApology, occasionGroup } from '@/lib/card-intent'
import { quickType } from '@/lib/quick-card'
import { replyChoices } from '@/lib/card-replies'
import { saveStudioDraft } from '@/lib/studio-draft'

interface RecipientActionsProps {
  editedCardId: string
  originalCardId: string
  cardType: string
  senderName?: string | null
  ownCard: boolean
  canReply: boolean
}

export default function RecipientActions({ editedCardId, originalCardId, cardType, senderName, ownCard, canReply }: RecipientActionsProps) {
  const [choice, setChoice] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [notice, setNotice] = useState('')
  const fields = { entry: 'recipient', shareId: editedCardId, occasion: occasionGroup(cardType) } as const
  const sender = senderName?.trim() || ''

  function startCard(mode: 'reply' | 'remix') {
    if (mode === 'reply' && sender) saveStudioDraft(sender)
    trackSource(editedCardId)
    trackCard(mode === 'reply' ? 'reply_started' : 'remix_started', { ...fields, entry: mode })
    void recordUserAction(originalCardId, mode === 'reply' ? 'recipient_reply_click' : 'recipient_create_click').catch(() => {})
  }

  async function reply() {
    if (!choice || sending) return
    setSending(true)
    try {
      const response = await fetch('/api/moment-response/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId: editedCardId, answer: choice }),
      })
      if (response.status === 403) {
        setNotice('Only the recipient can reply.')
        setDone(true)
        return
      }
      if (!response.ok) throw new Error()
      const { alreadyAnswered } = await response.json()
      setDone(true)
      if (!alreadyAnswered) trackCard('reply_completed', fields)
      setNotice(alreadyAnswered ? 'This card already has a reply.' : `Sent. ${sender || 'The sender'} will see it in My Cards.`)
    } catch {
      setNotice('Could not save your reply. Please try again.')
    } finally {
      setSending(false)
    }
  }

  if (ownCard) return <p id="card-reply" className="rc-note">The person you send this to can reply here, or make a card of their own.</p>

  const returnType = isApology(cardType) ? 'thinking' : quickType(cardType) === 'love' ? 'love' : 'thankyou'
  const remixType = quickType(cardType)
  const aiType = ['birthday', 'love', 'sorry', 'anniversary'].includes(cardType) ? cardType : 'birthday'
  return (
    <section id="card-reply" aria-label="Respond to this card" className="rc-respond">
      {canReply && !done && (
        <div className="rc-reply">
          <h2>{sender ? `Tell ${sender} it arrived` : 'Tell them it arrived'}</h2>
          <p>No sign-in needed. {sender || 'The sender'} will see it in My Cards.</p>
          <div className="rc-choices">
            {replyChoices(cardType).map(({ code, label }) => (
              <button key={code} type="button" aria-pressed={choice === code} disabled={sending}
                onClick={() => { if (!choice) trackCard('reply_started', fields); setChoice(code) }}>{label}</button>
            ))}
          </div>
          {choice && <button type="button" disabled={sending} onClick={reply} className="rc-send">{sending ? 'Sending…' : 'Send reply'}</button>}
        </div>
      )}
      {notice && <p role="status" className="rc-notice">{done && <Check size={18} strokeWidth={3} aria-hidden />}{notice}</p>}

      <div className="rc-make">
        <Link prefetch={false} href={`/quick/?mode=reply&occasion=${returnType}`} onClick={() => startCard('reply')}>
          <span className="rc-mini"><LiveCard id="reply" cardType={returnType} recipientName={sender} still /></span>
          <strong>{sender ? `Make one for ${sender}` : 'Make one back'}</strong>
          <span>{returnType === 'thankyou' ? 'A thank-you card, free' : 'A reply card, free'}</span>
        </Link>
        <Link prefetch={false} href={`/quick/?mode=remix&occasion=${remixType}`} onClick={() => startCard('remix')}>
          <span className="rc-mini"><LiveCard id="remix" cardType={remixType} still /></span>
          <strong>Make one for someone else</strong>
          <span>{cardType === 'birthday' ? 'A birthday card, free' : 'Free, no sign-in'}</span>
        </Link>
      </div>
      <Link prefetch={false} href={`/${aiType}/?format=interactive#card-maker`} className="rc-ai"
        onClick={() => { trackSource(editedCardId); void recordUserAction(originalCardId, 'recipient_create_click').catch(() => {}) }}>Or design one with AI</Link>
    </section>
  )
}
