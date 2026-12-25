'use client'

import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import InteractiveCard from '@/components/InteractiveCard'
import CardShare from '@/components/CardShare'
import { quickCards, quickDocument, type QuickType } from '@/lib/quick-card'
import { trackCard } from '@/lib/card-events'
import { occasionGroup } from '@/lib/card-intent'
import { readStudioDraft } from '@/lib/studio-draft'

export default function QuickCard({ initialType, entry }: {
  initialType: QuickType
  entry: 'quick' | 'reply' | 'remix'
}) {
  const [type, setType] = useState(initialType)
  const [recipientName, setRecipient] = useState('')
  const [senderName, setSender] = useState('')
  const [drafts, setDrafts] = useState(quickCards)
  const { opening, reveal } = drafts[type]
  // Someone writing back already told us who they are writing to.
  useEffect(() => { if (entry === 'reply') setRecipient(current => current || readStudioDraft().recipientName || '') }, [entry])
  const editedContent = JSON.stringify(quickDocument(type, recipientName, senderName, opening, reveal))
  const valid = !!(opening.trim() && reveal.trim())

  return (
    <main className="min-h-screen bg-[#fff8f4] px-4 py-8 text-[#442831] sm:py-14">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_400px] lg:gap-x-16">
        <section className="space-y-5">
          <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">
            {entry === 'reply' ? 'Send a little note back' : 'A quick card, just for them'}
          </h1>
          <p>Free, no sign-in needed. {entry === 'reply' ? 'Share the new link in your chat when you’re ready.' : 'Write a greeting and hide one more line inside.'}</p>
          <div role="group" aria-label="Occasion" className="flex flex-wrap gap-2">
            {(Object.keys(quickCards) as QuickType[]).map(key => (
              <button key={key} aria-pressed={key === type}
                className="min-h-11 rounded-full border border-[#d3b8b9] bg-white px-4 text-sm font-medium aria-pressed:border-[#81334a] aria-pressed:bg-[#81334a] aria-pressed:text-white"
                onClick={() => { setType(key); trackCard('occasion_selected', { entry, occasion: occasionGroup(key) }) }}>
                {quickCards[key].label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="font-medium">To<Input className="mt-2 h-12 bg-white text-base" value={recipientName} maxLength={60}
              onChange={e => setRecipient(e.target.value)} placeholder="Their name" /></label>
            <label className="font-medium">From<Input className="mt-2 h-12 bg-white text-base" value={senderName} maxLength={60}
              onChange={e => setSender(e.target.value)} placeholder="Your name" /></label>
          </div>
          <label className="block font-medium">What they see first
            <Textarea className="mt-2 bg-white text-base font-normal" value={opening} maxLength={500}
              onChange={e => setDrafts({ ...drafts, [type]: { ...drafts[type], opening: e.target.value } })} />
          </label>
          <label className="block font-medium">The hidden line
            <Textarea className="mt-2 bg-white text-base font-normal" value={reveal} maxLength={300}
              onChange={e => setDrafts({ ...drafts, [type]: { ...drafts[type], reveal: e.target.value } })} />
          </label>
        </section>
        <div className="mx-auto w-full max-w-[400px] overflow-hidden rounded-2xl bg-white shadow-lg lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          {valid && <InteractiveCard content={editedContent} title="Try your card" />}
        </div>
        {valid ? <CardShare key={editedContent} originalCardId={`quick-${type}`} cardType={type}
          entry={entry} draft={{ recipientName, senderName, editedContent }} /> :
          <p role="status">Add a greeting and a hidden line to share your card.</p>}
      </div>
    </main>
  )
}
