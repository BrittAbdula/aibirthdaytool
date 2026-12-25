'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { Copy, Download } from 'lucide-react'
import InteractiveCard from '@/components/InteractiveCard'
import WordingOptions from '@/components/WordingOptions'
import CardOnDesk, { PictureOnDesk } from '@/components/editor/CardOnDesk'
import EnvelopeFields from '@/components/editor/EnvelopeFields'
import LetterField from '@/components/editor/LetterField'
import QuestionFields, { fromQuestion, toQuestion, type Question } from '@/components/editor/QuestionFields'
import SendDialog, { type SavedCard } from '@/components/editor/SendDialog'
import SongPicker, { type Song } from '@/components/editor/SongPicker'
import { parseDrawing, useDrawing, type Edits } from '@/components/editor/useDrawing'
import { isVideoUrl } from '@/components/CardPicture'
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'
import { useCardEntitlements } from '@/hooks/useCardEntitlements'
import { recordUserAction } from '@/lib/action'
import { trackCard } from '@/lib/card-events'
import { copyCard, openDownloadPage, saveCard, svgUrl } from '@/lib/card-file'
import { hasWords, mentions, replaceName } from '@/lib/card-text'
import { stationeryFor } from '@/lib/envelope'
import { interactiveCardUrl, parseInteractiveCard, type InteractiveCardDocument } from '@/lib/interactive-card/document'
import { getDefaultMomentConfig, parseMomentConfig } from '@/lib/moment-config'
import { getSeoCardTypeLabel } from '@/lib/seo'
import { readStudioDraft } from '@/lib/studio-draft'
import { fetchSvgContent } from '@/lib/utils'
import '@/components/my-cards/my-cards.css'
import '@/components/editor/editor.css'

/** What the page was opened with. Changes are kept apart from it, so each can be undone. */
interface OpenedCard {
  kind: 'drawing' | 'interactive' | 'picture' | 'video'
  svg: string
  document: InteractiveCardDocument | null
  url: string
  originalCardId: string
  relationship: string
  requirements: string
  /** The names it was made with, which may be somebody else's. */
  madeFor: string
  madeBy: string
  /** Everything we know it should say, to tell drawn lettering from pictures. */
  said: string
  /** A link of their own that people may already have. */
  link: { id: string; customUrl: string; isPublic: boolean; keepsMoment: boolean } | null
}

interface Written {
  to: string
  from: string
  letter: string
  edits: Edits
  /** Words of an interactive card. */
  parts: { headline: string; letter: string; closing: string; surprise: string }
}

const NOTHING_WRITTEN: Written = { to: '', from: '', letter: '', edits: {}, parts: { headline: '', letter: '', closing: '', surprise: '' } }

/** Reloading or going back must not lose a letter. */
const keepKey = (cardId: string) => `mewtrucard.edit.${cardId}`
function readKept(cardId: string): Written | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(keepKey(cardId)) || 'null')
    return typeof kept?.letter === 'string' && kept.edits && kept.parts ? { ...NOTHING_WRITTEN, ...kept } : null
  } catch { return null }
}
function keep(cardId: string, written: Written | null) {
  try {
    if (written) sessionStorage.setItem(keepKey(cardId), JSON.stringify(written))
    else sessionStorage.removeItem(keepKey(cardId))
  } catch { /* Storage is optional in private browsing. */ }
}

const partsOf = (document: InteractiveCardDocument): Written['parts'] => ({
  headline: document.headline, letter: document.lines.join('\n\n'), closing: document.closing, surprise: document.reveal,
})

/** The old editor offered this as "Happy Birthday Song"; on Spotify it plays something else entirely. */
const WRONG_BIRTHDAY_SONG = '5cF0dROlMOK5uNZtivgu50'

/** Only what a web address can hold, as it is typed. */
const asAddress = (value: string) => value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').slice(0, 60)

export default function EditCardClient({ params }: { params: { cardId: string; cardType: string } }) {
  const { cardId, cardType } = params
  const { data: session } = useSession()
  const { toast } = useToast()
  const { paidAccess, isLoading: isCheckingAccess } = useCardEntitlements(cardId)

  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading')
  const [card, setCard] = useState<OpenedCard | null>(null)
  const [opened, setOpened] = useState<Written>(NOTHING_WRITTEN)
  const [written, setWritten] = useState<Written>(NOTHING_WRITTEN)
  const [restored, setRestored] = useState(false)
  const [songOn, setSongOn] = useState(false)
  const [song, setSong] = useState<Song | null>(null)
  const [questionOn, setQuestionOn] = useState(false)
  const [question, setQuestion] = useState<Question | null>(null)
  const [addressOn, setAddressOn] = useState(false)
  const [address, setAddress] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [publicTouched, setPublicTouched] = useState(false)
  const [busy, setBusy] = useState<'save' | 'copy' | 'download' | null>(null)
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState<SavedCard | null>(null)
  const [sending, setSending] = useState(false)
  const lastSaved = useRef('')

  const label = getSeoCardTypeLabel(cardType).toLowerCase()
  const name = written.to.trim()
  const write = useCallback((change: Partial<Written>) => { setProblem(''); setWritten(current => ({ ...current, ...change })) }, [])

  /* ————— Opening the card ————— */

  const load = useCallback(async () => {
    setStatus('loading')
    const start = (next: OpenedCard, text: Omit<Written, 'edits' | 'parts'>) => {
      const fresh: Written = { ...text, edits: {}, parts: next.document ? partsOf(next.document) : NOTHING_WRITTEN.parts }
      const kept = readKept(cardId)
      setCard(next)
      setOpened(fresh)
      setWritten(kept || fresh)
      setRestored(!!kept)
      setStatus('ready')
    }
    try {
      const defaults = getDefaultMomentConfig(cardType)
      setQuestion(defaults && toQuestion(defaults))

      // The blank template of an occasion.
      if (cardId === '1') {
        const svg = await fetchSvgContent(`https://store.celeprime.com/${cardType}.svg`)
        if (!svg || !parseDrawing(svg)) { setStatus('missing'); return }
        start({ kind: 'drawing', svg, document: null, url: '', originalCardId: '1', relationship: '', requirements: '', madeFor: '', madeBy: '', said: '', link: null },
          { to: readStudioDraft().recipientName || '', from: '', letter: '' })
        return
      }

      const response = await fetch(`/api/cards/${encodeURIComponent(cardId)}/?cardType=${encodeURIComponent(cardType)}`)
      if (response.status === 404) { setStatus('missing'); return }
      if (!response.ok) throw new Error('Could not load the card')
      const data = await response.json()
      if (!data.originalCardId) { setStatus('missing'); return }

      const content: string = data.editedContent || ''
      const document = parseInteractiveCard(content)
      const drawing = !document && !!content && !!parseDrawing(content)
      const url: string = data.r2Url || ''
      if (!document && !drawing && !url) { setStatus('missing'); return }

      const mine = data.mine === true
      const savedMoment = parseMomentConfig(data.momentConfig)
      const askable = savedMoment?.type === 'will-you' && !!defaults
      if (askable) { setQuestion(toQuestion(savedMoment)); setQuestionOn(true) }
      if (data.spotifyTrackId && data.spotifyTrackId !== WRONG_BIRTHDAY_SONG) { setSong({ id: data.spotifyTrackId }); setSongOn(true) }
      const link = mine && data.id ? { id: data.id, customUrl: data.customUrl || '', isPublic: data.isPublic === true, keepsMoment: !!savedMoment && !askable } : null
      if (link) {
        setIsPublic(link.isPublic)
        setAddress(link.customUrl)
        setAddressOn(!!link.customUrl)
      }
      const madeFor: string = data.recipientName || ''
      const madeBy: string = data.senderName || ''
      start({
        kind: document ? 'interactive' : drawing ? 'drawing' : isVideoUrl(url) ? 'video' : 'picture',
        svg: drawing ? content : '', document, url, originalCardId: data.originalCardId,
        relationship: data.relationship || '', requirements: data.requirements || '', madeFor, madeBy, link,
        said: [madeFor, madeBy, data.message || ''].join('\n'),
      }, {
        // Somebody else's card keeps its words, but it is not for their people or from them.
        to: mine ? madeFor : readStudioDraft().recipientName || '',
        from: mine ? madeBy : '',
        letter: document ? '' : data.message || '',
      })
    } catch (error) {
      console.error('Error loading card:', error)
      setStatus('failed')
    }
  }, [cardId, cardType])

  useEffect(() => { void load() }, [load])

  const dirty = JSON.stringify(written) !== JSON.stringify(opened)
  useEffect(() => {
    if (status !== 'ready') return
    const timer = setTimeout(() => keep(cardId, dirty ? written : null), 400)
    return () => clearTimeout(timer)
  }, [cardId, status, dirty, written])

  /* ————— What the card looks like now ————— */

  const drawing = useDrawing(card?.svg || '', written.edits, card?.said || '')
  const document = useMemo((): InteractiveCardDocument | null => card?.document ? {
    ...card.document, headline: written.parts.headline, closing: written.parts.closing, reveal: written.parts.surprise,
    lines: written.parts.letter.split(/\n\n+/),
  } : null, [card, written.parts])

  // The preview is a small page of its own and starts over with every change, so it waits for a pause.
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!document) return
    const next = JSON.stringify(document)
    const timer = setTimeout(() => setPreview(next), preview ? 600 : 0)
    return () => clearTimeout(timer)
  }, [document, preview])

  const picture = card?.kind === 'drawing' ? svgUrl(drawing.svg) : card?.url || ''
  const alt = `${getSeoCardTypeLabel(cardType)} card${name ? ` for ${name}` : ''}`

  // A borrowed card usually has other names drawn on it. Say so before it is sent.
  const said = [written.letter, ...(card?.kind === 'drawing' ? drawing.words.map((word, index) => written.edits[index] ?? word)
    : card?.kind === 'interactive' ? Object.values(written.parts) : [])]
  const stale = card && [[card.madeFor.trim(), name], [card.madeBy.trim(), written.from.trim()]]
    .find(([old, now]) => old && now && old.toLowerCase() !== now.toLowerCase() && said.some(text => mentions(text, old)))

  const swapName = ([old, now]: string[]) => {
    const swap = (text: string) => replaceName(text, old, now)
    const edits = { ...written.edits }
    drawing.words.forEach((word, index) => { const text = edits[index] ?? word; if (swap(text) !== text) edits[index] = swap(text) })
    const { headline, letter, closing, surprise } = written.parts
    write({ edits, letter: swap(written.letter), parts: { headline: swap(headline), letter: swap(letter), closing: swap(closing), surprise: swap(surprise) } })
  }

  /* ————— Taking the picture ————— */

  const take = async (intent: 'copy' | 'download') => {
    if (isCheckingAccess || busy || !picture) return
    const video = card?.kind === 'video'
    if (!paidAccess) {
      if (!openDownloadPage(cardType, cardId, { src: picture, intent, recipientName: name })) {
        toast({ variant: 'destructive', description: 'Your browser is blocking storage, so the download page can’t open.' })
      }
      return
    }
    setBusy(intent)
    try {
      if (intent === 'copy') {
        await (video ? navigator.clipboard.writeText(picture) : copyCard(picture, true))
        toast({ description: video ? 'Video link copied' : 'Picture copied' })
      } else if (!await saveCard({ src: picture, video, clean: true, cardType, recipientName: name })) return
      void recordUserAction(cardId, intent).catch(() => {})
    } catch (error) {
      console.error(`Could not ${intent} card:`, error)
      toast({ variant: 'destructive', description: intent === 'copy' ? 'Copying didn’t work. Try downloading it instead.' : 'The download didn’t work. Please try again.' })
    } finally {
      setBusy(null)
    }
  }

  /* ————— Making the link ————— */

  const moment = questionOn && question ? fromQuestion(question) : null
  const ownLink = saved?.id || card?.link?.id
  const save = async (as: 'update' | 'new') => {
    if (busy || !card) return
    const fail = (text: string) => { setProblem(text) }
    if (questionOn && !moment) return fail('Fill in the question, at least one line for the shy button, and what comes after yes.')
    if (addressOn && address && address.length < 3) return fail('The end of the link needs at least three letters.')
    if (document && !parseInteractiveCard(document)) return fail('The front of the card and the surprise can’t be empty.')

    // Guests cannot prove a link is theirs, so theirs is always saved as a new card.
    const target = as === 'update' && session?.user?.id ? ownLink : undefined
    const existing = card.link && target === card.link.id ? card.link : null
    const wanted = addressOn ? address : ''
    const draft = {
      cardType, originalCardId: card.originalCardId,
      editedContent: document ? JSON.stringify(document) : card.kind === 'drawing' ? drawing.svg : '',
      r2Url: card.url,
      spotifyTrackId: songOn && song ? song.id : null,
      // Two cards cannot share an address: a copy leaves the first one its own.
      customUrl: target ? wanted || null : wanted && wanted !== card.link?.customUrl ? wanted : null,
      relationship: card.relationship, recipientName: name, senderName: written.from.trim(),
      message: document ? null : written.letter,
      requirements: card.requirements,
      publishToGallery: publicTouched ? isPublic : existing ? undefined : saved ? saved.isPublic : false,
      momentConfig: existing?.keepsMoment && !questionOn ? undefined : moment,
      editedCardId: target,
    }
    const snapshot = JSON.stringify({ ...draft, editedCardId: undefined })
    if (saved && as === 'update' && lastSaved.current === snapshot) {
      trackCard('share_sheet_opened', { entry: 'editor', shareId: saved.id })
      setSending(true)
      return
    }

    setBusy('save')
    setProblem('')
    try {
      const response = await fetch('/api/edited-cards/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.id) throw new Error(result?.error || 'Your card wasn’t saved. Please try again.')
      if (result.id !== target) {
        trackCard('link_created', { entry: 'editor', shareId: result.id, cardId: card.originalCardId })
        // Best effort: a failed count must not turn a saved card into a failed one.
        void recordUserAction(card.originalCardId || cardId, 'send').catch(() => {})
      }
      trackCard('share_sheet_opened', { entry: 'editor', shareId: result.id })
      setSaved({
        id: result.id, url: `${window.location.origin}/to/${result.customUrl || result.id}/`,
        updated: result.id === target, isPublic: draft.publishToGallery ?? isPublic,
      })
      lastSaved.current = snapshot
      setOpened(written)
      setRestored(false)
      setSending(true)
    } catch (error) {
      console.error('Error saving card:', error)
      fail(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Your card wasn’t saved. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  if (status === 'missing' || status === 'failed') return (
    <main className="ed-lost">
      <h1>{status === 'missing' ? 'This card isn’t here any more' : 'The card didn’t load'}</h1>
      <p>{status === 'missing' ? 'It may have been deleted, or the link may be incomplete.' : 'Check your connection, then try again.'}</p>
      {status === 'missing'
        ? <Link href={`/${encodeURIComponent(cardType)}/`} className="ed-button">Make a {label} card</Link>
        : <button type="button" onClick={() => void load()} className="ed-button">Try again</button>}
    </main>
  )

  const lines = drawing.words.map((word, index) => ({ index, word })).filter(({ word }) => hasWords(word))
  const updates = !!session?.user?.id && !!ownLink
  const part = (key: keyof Written['parts'], text: string) => write({ parts: { ...written.parts, [key]: text } })

  return (
    <main className="ed" style={{ '--desk': stationeryFor(cardType).desk } as CSSProperties}>
      <section className="ed-stage" aria-label="Your card">
        <div className="ed-card" data-kind={card?.kind}>
          {!card ? <div className="ed-blank" role="status"><span className="sr-only">Opening your card</span></div>
            : card.kind === 'drawing' ? <CardOnDesk drawing={drawing} alt={alt} onEdit={(index, text) => write({ edits: { ...written.edits, [index]: text } })} />
            : card.kind === 'interactive' ? <div className="ed-play">{preview && <InteractiveCard content={preview} title="Try your card" className="h-full max-h-none" />}</div>
            : <PictureOnDesk src={card.url} alt={alt} />}
        </div>
        {card && (
          <div className="ed-under">
            <p>{card.kind === 'drawing' ? (drawing.spots.length ? 'Tap any words to change them' : '') : card.kind === 'interactive' ? 'Tap the card to try it' : `The words in this ${card.kind} can’t be changed`}</p>
            {card.kind !== 'interactive' && (
              <div>
                <button type="button" onClick={() => void take('download')} disabled={!!busy || isCheckingAccess}><Download size={16} aria-hidden /> {busy === 'download' ? 'Preparing…' : 'Download'}</button>
                <button type="button" onClick={() => void take('copy')} disabled={!!busy || isCheckingAccess}><Copy size={16} aria-hidden /> {busy === 'copy' ? 'Copying…' : card.kind === 'video' ? 'Copy video link' : 'Copy picture'}</button>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="ed-panel">
        <header>
          <h1>{name ? `${name}’s ${label} card` : `Your ${label} card`}</h1>
          {restored && (
            <p className="ed-kept">Your changes from last time are still here. <button type="button" onClick={() => { setWritten(opened); setRestored(false) }}>Start over</button></p>
          )}
        </header>

        <fieldset disabled={!card} className="ed-fields">
          <section>
            <h2>The envelope</h2>
            <EnvelopeFields cardType={cardType} to={written.to} from={written.from} onTo={to => write({ to })} onFrom={from => write({ from })} />
          </section>

          {card?.kind === 'interactive' ? (
            <section className="ed-parts">
              <h2>The words</h2>
              <label>On the front<textarea rows={2} maxLength={400} value={written.parts.headline} onChange={event => part('headline', event.target.value)} className="ed-input" /></label>
              <label>Inside<textarea rows={6} maxLength={4000} value={written.parts.letter} onChange={event => part('letter', event.target.value)} className="ed-input" /></label>
              <label>Last line<textarea rows={2} maxLength={500} value={written.parts.closing} onChange={event => part('closing', event.target.value)} className="ed-input" /></label>
              <label>The surprise, once they tap<textarea rows={3} maxLength={300} value={written.parts.surprise} onChange={event => part('surprise', event.target.value)} className="ed-input" /></label>
              {session && <WordingOptions
                context={{ part: 'surprise', cardType, message: [written.parts.headline, written.parts.letter].join(' ').slice(0, 3000), detail: written.parts.surprise }}
                onChoose={text => part('surprise', text)} />}
            </section>
          ) : (
            <section>
              <h2>Your letter</h2>
              <p className="ed-hint">They unfold it after they’ve seen the card. You can leave it out.</p>
              <LetterField value={written.letter} to={written.to} from={written.from} onChange={letter => write({ letter })} />
            </section>
          )}

          <section className="ed-extras">
            <h2>If you like</h2>
            <div className="ed-extra">
              <label htmlFor="ed-song"><b>Play a song</b><span>It’s there to play when they open the card</span></label>
              <Switch id="ed-song" checked={songOn} onCheckedChange={setSongOn} />
              {songOn && <SongPicker cardType={cardType} song={song} onChange={setSong} />}
            </div>
            {question && card?.kind !== 'interactive' && (
              <div className="ed-extra">
                <label htmlFor="ed-question"><b>Ask them a question</b><span>The “no” button runs away when they reach for it</span></label>
                <Switch id="ed-question" checked={questionOn} onCheckedChange={next => { setProblem(''); setQuestionOn(next) }} />
                {questionOn && <QuestionFields question={question} onChange={next => { setProblem(''); setQuestion(next) }}
                  context={{ cardType, recipientName: name, message: written.letter, context: card?.requirements || '' }} />}
              </div>
            )}
            <div className="ed-extra">
              <label htmlFor="ed-address"><b>Name the link</b><span>End it with words instead of a code</span></label>
              <Switch id="ed-address" checked={addressOn} onCheckedChange={next => { setProblem(''); setAddressOn(next) }} />
              {addressOn && (
                <div className="ed-address">
                  <label><span>mewtrucard.com/to/</span><input value={address} onChange={event => { setProblem(''); setAddress(asAddress(event.target.value)) }} aria-label="End of the link" placeholder="for-mia" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
                  <p className="ed-hint">Pick something nobody else would. If another card takes the same name later, the link opens that one.</p>
                </div>
              )}
            </div>
            <div className="ed-extra">
              <label htmlFor="ed-public"><b>Show it in the gallery</b><span>{isPublic ? 'Anyone can see and reuse this card, names and all' : 'Only people with the link can open it'}</span></label>
              <Switch id="ed-public" checked={isPublic} onCheckedChange={next => { setIsPublic(next); setPublicTouched(true) }} />
            </div>
          </section>

          {lines.length > 0 && (
            <details className="ed-lines">
              <summary>See the card’s words as a list</summary>
              {lines.map(({ index, word }) => {
                const text = written.edits[index] ?? word
                return <textarea key={index} aria-label={`Words on the card: ${word.replace(/\n/g, ' ')}`} value={text} rows={text.split('\n').length} className="ed-input"
                  onChange={event => write({ edits: { ...written.edits, [index]: event.target.value } })} />
              })}
            </details>
          )}
        </fieldset>

        <div className="ed-bar" data-bottom-bar="shown">
          {stale && <p className="ed-name"><span>It still says {stale[0]}.</span><button type="button" onClick={() => swapName(stale)}>Change to {stale[1]}</button></p>}
          {problem && <p role="alert" className="ed-problem">{problem}</p>}
          <div>
            <button type="button" onClick={() => void save('update')} disabled={!card || !!busy} className="ed-button">
              {busy === 'save' ? 'Saving…' : updates ? (saved && !dirty ? 'Send it' : 'Update the link') : 'Get the link'}
            </button>
            {updates && !saved && <button type="button" onClick={() => void save('new')} disabled={!!busy} className="ed-button" data-quiet="">Save as new</button>}
          </div>
        </div>
      </div>

      <SendDialog saved={saved} open={sending} onClose={() => setSending(false)} cardType={cardType} recipientName={name}
        picture={card?.kind === 'interactive' && saved ? interactiveCardUrl(saved.id) : picture} />
    </main>
  )
}
