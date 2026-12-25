'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import LiveCard from '@/components/live-card/LiveCard'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { saveStudioDraft } from '@/lib/studio-draft'
import './my-cards.css'

const OCCASIONS = [
  { type: 'birthday', label: 'Birthday' },
  { type: 'thankyou', label: 'Thank you' },
  { type: 'congratulations', label: 'Congratulations' },
  { type: 'love', label: 'Love' },
  { type: 'anniversary', label: 'Anniversary' },
  { type: 'goodluck', label: 'Good luck' },
  { type: 'sorry', label: 'Sorry' },
  { type: 'christmas', label: 'Christmas' },
  { type: 'eidmubarak', label: 'Eid Mubarak' },
  { type: 'newyear', label: 'New year' },
]

export interface Addressee {
  recipientName: string
  relationship?: string | null
  senderName?: string | null
}

interface OccasionDialogProps {
  person: Addressee | null
  onClose: () => void
}

/** Choosing the next card by seeing their name already on it. */
export default function OccasionDialog({ person, onClose }: OccasionDialogProps) {
  const [picked, setPicked] = useState('')
  useEffect(() => { if (!person) setPicked('') }, [person])
  const remember = (type: string) => {
    setPicked(type)
    if (person) saveStudioDraft(person.recipientName, { relationship: person.relationship, signed: person.senderName })
  }
  return (
    <Dialog open={person !== null} onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="occ">
        <DialogTitle className="occ-title">What is {person?.recipientName}’s next card for?</DialogTitle>
        <DialogDescription className="occ-note">{person?.senderName ? 'We’ll fill in their name and how you signed the last one.' : 'We’ll fill in their name for you.'}</DialogDescription>
        <ul className="occ-grid">
          {OCCASIONS.map(({ type, label }) => (
            <li key={type}>
              <Link href={`/${type}/#card-maker`} onClick={() => remember(type)} className="occ-pick" data-picked={picked === type || undefined}>
                <span aria-hidden><LiveCard id={`occ-${type}`} still cardType={type} recipientName={person?.recipientName} signed={person?.senderName} /></span>
                {picked === type ? 'Opening…' : label}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/cards/" onClick={() => remember('all')} className="mc-link justify-self-start">{picked === 'all' ? 'Opening…' : 'See every occasion'}</Link>
      </DialogContent>
    </Dialog>
  )
}
