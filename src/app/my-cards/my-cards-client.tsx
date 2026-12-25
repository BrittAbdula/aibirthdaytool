'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import * as Tabs from '@radix-ui/react-tabs'
import { Check, MailOpen } from 'lucide-react'
import { CardPicture } from '@/components/CardPicture'
import LiveCard from '@/components/live-card/LiveCard'
import CardSheet, { type OpenCard } from '@/components/my-cards/CardSheet'
import MailEnvelope from '@/components/my-cards/MailEnvelope'
import OccasionDialog, { type Addressee } from '@/components/my-cards/OccasionDialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cardDate, cardSource, occasionWord, personKey } from '@/lib/my-cards'
import { getSeoCardTypeLabel, getSeoRelationshipLabel } from '@/lib/seo'
import { deleteGeneratedCards, deleteRecipientGroups, deleteSentCards } from './actions'
import type { ApiLogEntry, EditedCardEntry, RecipientRelationship } from './types'
import '@/components/gallery/gallery.css'
import '@/components/my-cards/my-cards.css'

interface MyCardsClientProps {
  initialGeneratedCards: ApiLogEntry[];
  initialSentCards: EditedCardEntry[];
  initialRecipientRelationships: RecipientRelationship[];
}

type View = 'recipients' | 'sent' | 'generated'

const plural = (amount: number, one: string) => `${amount} ${one}${amount === 1 ? '' : 's'}`

function Empty({ children, action }: { children: string; action: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-5 py-16 text-center">
      <span className="rack-card rack-fan !w-28" aria-hidden>
        {['thankyou', 'love', 'birthday'].map(type => <span key={type}><LiveCard id={`empty-${type}`} still cardType={type} /></span>)}
      </span>
      <p className="max-w-sm text-lg leading-7 text-[#525B70]">{children}</p>
      {action}
    </div>
  )
}

export function MyCardsClient({ initialGeneratedCards, initialSentCards, initialRecipientRelationships }: MyCardsClientProps) {
  const router = useRouter()
  const requested = useSearchParams().get('view')
  const [view, setView] = useState<View>(() =>
    requested === 'generated' || requested === 'sent' || requested === 'recipients' ? requested
      // Without a choice, start where there is something to see.
      : initialRecipientRelationships.length ? 'recipients' : initialSentCards.length ? 'sent' : initialGeneratedCards.length ? 'generated' : 'recipients')

  const [generatedCards, setGeneratedCards] = useState<ApiLogEntry[]>(initialGeneratedCards)
  const [sentCards, setSentCards] = useState<EditedCardEntry[]>(initialSentCards)
  const [people, setPeople] = useState<RecipientRelationship[]>(initialRecipientRelationships)
  useEffect(() => { setGeneratedCards(initialGeneratedCards) }, [initialGeneratedCards])
  useEffect(() => { setSentCards(initialSentCards) }, [initialSentCards])
  useEffect(() => { setPeople(initialRecipientRelationships) }, [initialRecipientRelationships])

  const pendingCardsRef = useRef(generatedCards);
  pendingCardsRef.current = generatedCards;
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refreshPending() {
      const pending = pendingCardsRef.current.filter(card => ['pending', 'processing'].includes(card.status));
      for (const card of pending) {
        if (stopped) break;
        try {
          const response = await fetch(`/api/card-status?cardId=${encodeURIComponent(card.cardId)}`, { cache: 'no-store' });
          if (!response.ok) continue;
          const result = await response.json();
          if (!stopped && ['completed', 'failed'].includes(result.status)) {
            setGeneratedCards(cards => cards.map(item => item.id === card.id ? { ...item, ...result } : item));
          }
        } catch { /* A network error leaves the saved task available for the next check. */ }
      }
      if (!stopped) timer = setTimeout(refreshPending, 15000);
    }
    void refreshPending();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);

  const [person, setPerson] = useState<RecipientRelationship | null>(null)
  const [openCard, setOpenCard] = useState<OpenCard | null>(null)
  const [addressee, setAddressee] = useState<Addressee | null>(null)

  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  // The scroll-to-top button makes room for the bar, but only looks when the page scrolls.
  useEffect(() => { window.dispatchEvent(new Event('scroll')) }, [selecting])

  const stopSelecting = () => { setSelecting(false); setSelected([]) }
  const toggle = (key: string) => setSelected(keys => keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key])

  const show = (next: View, only: RecipientRelationship | null = null) => {
    setView(next)
    setPerson(only)
    stopSelecting()
    window.history.replaceState(null, '', `?view=${next}`)
  }

  const askToDelete = (kind: View, keys: string[]) => {
    if (kind !== view) show(kind)
    setSelected(keys)
    setError('')
    setConfirming(true)
  }

  const remove = async () => {
    if (deleting) return
    setDeleting(true)
    setError('')
    const form = new FormData()
    if (view === 'recipients') selected.forEach(key => form.append('groups', key))
    else form.set('cardIds', selected.join(','))
    const action = view === 'recipients' ? deleteRecipientGroups : view === 'sent' ? deleteSentCards : deleteGeneratedCards
    try {
      const result = await action(null, form)
      if (!result.success) {
        setError(result.message || 'That didn’t work. Please try again.')
        return
      }
      if (view === 'generated') setGeneratedCards(cards => cards.filter(card => !selected.includes(String(card.id))))
      if (view === 'sent') setSentCards(cards => cards.filter(card => !selected.includes(card.id)))
      if (view === 'recipients') {
        setSentCards(cards => cards.filter(card => !selected.includes(personKey(card.relationship, card.recipientName))))
        setPeople(items => items.filter(item => !selected.includes(personKey(item.relationship, item.recipientName))))
      }
      setConfirming(false)
      setOpenCard(null)
      stopSelecting()
      router.refresh()
    } catch {
      setError('We couldn’t reach the server. Nothing was deleted that we know of, so please check and try again.')
    } finally {
      setDeleting(false)
    }
  }

  const cardsFor = (item: RecipientRelationship) => sentCards.filter(card => personKey(card.relationship, card.recipientName) === personKey(item.relationship, item.recipientName))
  const shownLinks = person ? cardsFor(person) : sentCards
  const replies = sentCards.filter(card => card.reply).sort((a, b) => (b.repliedAt || '').localeCompare(a.repliedAt || '')).slice(0, 4)
  const amounts: Record<View, number> = { recipients: people.length, sent: shownLinks.length, generated: generatedCards.length }

  const picture = (card: Pick<EditedCardEntry, 'id' | 'r2Url'>, eager = false) => card.r2Url
    ? <CardPicture key={card.id} src={card.r2Url} alt="" priority={eager} />
    : <span key={card.id} className="card-missing">Preview unavailable</span>

  const chosen = selected.length
  const question = view === 'recipients' ? {
    title: chosen === 1 ? `Delete everything for ${people.find(item => personKey(item.relationship, item.recipientName) === selected[0])?.recipientName ?? 'this person'}?` : `Delete everything for ${chosen} people?`,
    text: 'This deletes every link you made for them. Anyone who still has one won’t be able to open it.',
  } : view === 'sent' ? {
    title: `Delete ${chosen === 1 ? 'this link' : `${chosen} links`}?`,
    text: `Anyone who has ${chosen === 1 ? 'it' : 'one of them'} won’t be able to open the card any more.`,
  } : {
    title: `Delete ${chosen === 1 ? 'this card' : `${chosen} cards`}?`,
    text: 'Links you have already shared will keep working.',
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:px-8">
      {replies.length > 0 && (
        <section aria-labelledby="replies-title">
          <h2 id="replies-title" className="font-serif text-2xl font-semibold">They wrote back</h2>
          <ul className="mc-replies">
            {replies.map(card => (
              <li key={card.id}>
                <button type="button" className="mc-note" onClick={() => setOpenCard({ kind: 'link', card })}>
                  <q>{card.reply}</q>
                  <span><b>{card.recipientName || 'Someone'}</b>, about your {occasionWord(card.cardType)} card</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Tabs.Root value={view} onValueChange={value => show(value as View)}>
        <div className="shelf-bar">
          <Tabs.List className="shelf-tabs" aria-label="My cards">
            <Tabs.Trigger value="recipients">People {people.length}</Tabs.Trigger>
            <Tabs.Trigger value="sent">Links {sentCards.length}</Tabs.Trigger>
            <Tabs.Trigger value="generated">All cards {generatedCards.length}</Tabs.Trigger>
          </Tabs.List>
          {amounts[view] > 0 && (
            <button type="button" className="mc-link shrink-0 px-1" aria-pressed={selecting} onClick={() => selecting ? stopSelecting() : setSelecting(true)}>
              {selecting ? 'Done' : 'Select'}
            </button>
          )}
        </div>

        <Tabs.Content value="recipients" tabIndex={-1}>
          {people.length > 0 ? (
            <ul className="shelf">
              {people.map((item, index) => {
                const key = personKey(item.relationship, item.recipientName)
                const cards = cardsFor(item)
                const relationship = getSeoRelationshipLabel(item.relationship)
                return (
                  <li key={key} className="shelf-place mail-place">
                    <button type="button" className="mail-open" disabled={!selecting && !cards.length} aria-pressed={selecting ? selected.includes(key) : undefined}
                      aria-label={selecting ? `Select ${item.recipientName}` : `See the cards for ${item.recipientName}`}
                      onClick={() => selecting ? toggle(key) : show('sent', item)}>
                      <MailEnvelope cardType={cards[0]?.cardType || ''} name={item.recipientName} cards={cards.map(card => picture(card, index < 4))} reply={cards.find(card => card.reply)?.reply} />
                      {selecting && <span className="mc-tick"><Check size={17} strokeWidth={3} aria-hidden /></span>}
                    </button>
                    <span className="shelf-ledge" aria-hidden />
                    <div className="mail-label">
                      <p><strong>{relationship && relationship !== 'Other' ? `${relationship}, ` : ''}{plural(item.cardCount, 'card')}</strong></p>
                      <p>{item.cardCount > 1 ? 'Last one ' : ''}{cardDate(item.lastSentDate)}</p>
                      {!selecting && <button type="button" className="mc-link" onClick={() => setAddressee(item)}>Make another</button>}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : generatedCards.length > 0 ? (
            <Empty action={<button type="button" className="mc-button" onClick={() => show('generated')}>Choose a card to share</button>}>
              Nobody here yet. Share a card with a name on it and that person gets an envelope.
            </Empty>
          ) : (
            <Empty action={<Link href="/cards/" className="mc-button">Make your first card</Link>}>
              Nobody here yet. Make a card for someone and they get an envelope.
            </Empty>
          )}
        </Tabs.Content>

        <Tabs.Content value="sent" tabIndex={-1}>
          {person && (
            <p className="flex flex-wrap items-center gap-x-4 pt-2 text-lg">
              <span className="font-serif text-xl font-semibold">Cards for {person.recipientName}</span>
              <button type="button" className="mc-link text-base" onClick={() => show('sent')}>Show everyone’s</button>
            </p>
          )}
          {shownLinks.length > 0 ? (
            <ul className="shelf">
              {shownLinks.map((card, index) => (
                <li key={card.id} className="shelf-place mail-place">
                  <button type="button" className="mail-open" aria-pressed={selecting ? selected.includes(card.id) : undefined}
                    aria-label={`${selecting ? 'Select' : 'Open'} the ${occasionWord(card.cardType)} card${card.recipientName ? ` for ${card.recipientName}` : ''}`}
                    onClick={() => selecting ? toggle(card.id) : setOpenCard({ kind: 'link', card })}>
                    <MailEnvelope cardType={card.cardType || ''} name={card.recipientName?.trim() || 'For you'} cards={[picture(card, index < 4)]} reply={card.reply} />
                    {selecting && <span className="mc-tick"><Check size={17} strokeWidth={3} aria-hidden /></span>}
                  </button>
                  <span className="shelf-ledge" aria-hidden />
                  <div className="mail-label">
                    <p><strong>{getSeoCardTypeLabel(card.cardType)}</strong></p>
                    <p>{cardDate(card.createdAt)}</p>
                    {(card.opened || card.reply) && <p className="mail-news"><MailOpen size={15} aria-hidden /> {card.reply ? 'Wrote back' : 'Opened'}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <Empty action={generatedCards.length > 0
              ? <button type="button" className="mc-button" onClick={() => show('generated')}>Choose a card to share</button>
              : <Link href="/cards/" className="mc-button">Make a card</Link>}>
              No links yet. Share a card and you can follow it here.
            </Empty>
          )}
        </Tabs.Content>

        <Tabs.Content value="generated" tabIndex={-1}>
          {generatedCards.length > 0 ? (
            <ul className="shelf">
              {generatedCards.map((card, index) => {
                const key = String(card.id)
                const type = getSeoCardTypeLabel(card.cardType)
                const ready = card.status === 'completed'
                const src = cardSource(card)
                const title = `${type} card${card.recipientName ? ` for ${card.recipientName}` : ''}`
                return (
                  <li key={card.id} className="shelf-place">
                    <button type="button" className="shelf-card" disabled={!selecting && !ready} aria-pressed={selecting ? selected.includes(key) : undefined}
                      aria-label={selecting ? `Select ${title}` : ready ? `Open ${title}` : undefined}
                      onClick={() => selecting ? toggle(key) : setOpenCard({ kind: 'made', card })}>
                      {ready ? (src ? <CardPicture src={src} alt="" align="bottom" priority={index < 4} /> : <span className="card-missing">Preview unavailable</span>)
                        : card.status === 'failed' ? (
                          <span className="mc-lost"><strong>This one didn’t work</strong><span>Failed cards are now returned to your balance automatically.</span></span>
                        ) : (
                          <span className="mc-wait"><LiveCard id={`wait-${card.id}`} still cardType={card.cardType} recipientName={card.recipientName} /><p>Still being drawn</p></span>
                        )}
                      {selecting && <span className="mc-tick"><Check size={17} strokeWidth={3} aria-hidden /></span>}
                    </button>
                    <span className="shelf-ledge" aria-hidden />
                    <div className="mail-label">
                      <p><strong>{type}{card.recipientName ? ` for ${card.recipientName}` : ''}</strong></p>
                      <p>{ready ? `${cardDate(card.timestamp)}${card.shared ? '' : ', no link yet'}` : card.status === 'failed' ? cardDate(card.timestamp) : 'You can leave this page'}</p>
                      {card.status === 'failed' && !selecting && <Link href={`/${encodeURIComponent(card.cardType)}/#card-maker`} className="mc-link">Try again</Link>}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Empty action={<Link href="/cards/" className="mc-button">Make your first card</Link>}>
              Nothing here yet. Your first card is free.
            </Empty>
          )}
        </Tabs.Content>
      </Tabs.Root>

      {selecting && (
        <div className="mc-bar" data-bottom-bar="shown" role="group" aria-label="Selected">
          <p aria-live="polite">{chosen ? `${chosen} selected` : 'Tap what you want to delete'}</p>
          <button type="button" onClick={stopSelecting}>Cancel</button>
          <button type="button" disabled={!chosen} onClick={() => { setError(''); setConfirming(true) }}>Delete</button>
        </div>
      )}

      <CardSheet open={openCard} onClose={() => setOpenCard(null)}
        onMakeAnother={card => { setOpenCard(null); setAddressee({ recipientName: card.recipientName || '', relationship: card.relationship, senderName: card.senderName }) }}
        onDelete={({ kind, card }) => askToDelete(kind === 'link' ? 'sent' : 'generated', [String(card.id)])} />
      <OccasionDialog person={addressee} onClose={() => setAddressee(null)} />

      <Dialog open={confirming} onOpenChange={open => { if (!open && !deleting) { setConfirming(false); if (!selecting) setSelected([]) } }}>
        <DialogContent className="w-[calc(100vw-24px)] max-w-md rounded-[18px] border-0 bg-[#FFF8F6] p-7">
          <DialogTitle className="pr-8 font-serif text-2xl font-semibold leading-tight text-[#202A3D]">{question.title}</DialogTitle>
          <DialogDescription className="text-base leading-7 text-[#525B70]">{question.text}</DialogDescription>
          {error && <p role="alert" className="font-semibold text-[#A3203F]">{error}</p>}
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" className="mc-button flex-1" data-quiet="" disabled={deleting} onClick={() => { setConfirming(false); if (!selecting) setSelected([]) }}>Keep</button>
            <button type="button" className="mc-button flex-1" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Deleting…' : 'Delete'}</button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
