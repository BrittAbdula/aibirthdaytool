'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import Script from 'next/script'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { Check, Copy, Download } from 'lucide-react'
import { CardPicture, isVideoUrl } from '@/components/CardPicture'
import { Paywall } from '@/components/paywall/Paywall'
import { useCardEntitlements } from '@/hooks/useCardEntitlements'
import { recordUserAction } from '@/lib/action'
import { cardPng, fileName, readDownloadPage, saveCard, saveFile, type GatePayload } from '@/lib/card-file'
import { stationeryFor } from '@/lib/envelope'
import { getSeoCardTypeLabel } from '@/lib/seo'
import '@/components/editor/editor.css'

/** Where free downloads happen. What is on show is the very file they get. */
export default function DownloadPage() {
  const { cardId, cardType } = useParams<{ cardId: string; cardType: string }>()
  const key = useSearchParams().get('k')
  const router = useRouter()
  const { paidAccess: clean, isLoading: isCheckingAccess } = useCardEntitlements(cardId)
  const [card, setCard] = useState<GatePayload | null | undefined>(undefined)
  const [file, setFile] = useState<{ blob: Blob; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; done: boolean } | null>(null)
  const [offering, setOffering] = useState(false)

  const video = isVideoUrl(card?.src)
  const name = card?.recipientName?.trim() || ''
  const label = getSeoCardTypeLabel(cardType).toLowerCase()
  const editor = `/${encodeURIComponent(cardType)}/edit/${encodeURIComponent(cardId)}/`

  useEffect(() => setCard(readDownloadPage(key)), [key])

  // Made as soon as we know whether it carries our mark, so a tap has nothing left to wait for.
  useEffect(() => {
    if (!card || video || isCheckingAccess) return
    let active = true
    let url = ''
    setFailed(false)
    cardPng(card.src, clean).then(blob => {
      if (!active) return
      url = URL.createObjectURL(blob)
      setFile({ blob, url })
    }).catch(error => {
      console.error('Could not prepare the picture:', error)
      if (active) setFailed(true)
    })
    return () => { active = false; setFile(null); if (url) URL.revokeObjectURL(url) }
  }, [card, clean, isCheckingAccess, video])

  const finish = (action: 'copy' | 'download', text: string) => {
    setNote({ text, done: true })
    void recordUserAction(cardId, action).catch(() => {})
  }
  const download = async () => {
    if (!card) return
    setBusy(true)
    setNote(null)
    try {
      const saved = video
        ? await saveCard({ src: card.src, video, clean, cardType, recipientName: name })
        : await saveFile(file!.blob, fileName(cardType, name, 'png'))
      if (saved) finish('download', video ? 'Video saved' : 'Picture saved')
    } catch (error) {
      console.error('Could not download card:', error)
      setNote({ text: 'The download didn’t work. Please try again.', done: false })
    } finally {
      setBusy(false)
    }
  }
  const copy = async () => {
    if (!card) return
    setNote(null)
    try {
      await (video ? navigator.clipboard.writeText(card.src) : navigator.clipboard.write([new ClipboardItem({ 'image/png': file!.blob })]))
      finish('copy', video ? 'Video link copied' : 'Picture copied')
    } catch (error) {
      console.error('Could not copy card:', error)
      setNote({ text: 'Copying didn’t work. Try downloading it instead.', done: false })
    }
  }
  /** This page opens in its own tab, next to the one with their edits in it. */
  const back = () => {
    window.close()
    setTimeout(() => router.push(editor), 200)
  }

  const waiting = card === undefined || busy || (!video && !file)
  const copyFirst = card?.intent === 'copy'
  const actions = [
    <button key="download" type="button" onClick={() => void download()} disabled={waiting} className="ed-button" data-quiet={copyFirst ? '' : undefined}>
      <Download size={18} aria-hidden /> {busy ? 'Saving…' : video ? 'Download video' : 'Download'}
    </button>,
    <button key="copy" type="button" onClick={() => void copy()} disabled={waiting} className="ed-button" data-quiet={copyFirst ? undefined : ''}>
      <Copy size={18} aria-hidden /> {video ? 'Copy link' : 'Copy picture'}
    </button>,
  ]

  return (
    <main className="dl" style={{ '--desk': stationeryFor(cardType).desk } as CSSProperties}>
      <Script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1555702340859042" crossOrigin="anonymous" strategy="afterInteractive" />
      {card === null ? (
        <div className="ed-lost">
          <h1>There’s no card here yet</h1>
          <p>Open your card and choose Download again.</p>
          <Link href={editor} className="ed-button">Open the card</Link>
        </div>
      ) : (
        <div className="dl-desk">
          <div className="dl-picture">
            {card && <CardPicture key={file?.url || card.src} src={file?.url || card.src} alt={`${getSeoCardTypeLabel(cardType)} card${name ? ` for ${name}` : ''}`} controls={video} priority />}
          </div>
          <div className="dl-side">
            <h1>{name ? `${name}’s ${label} card` : `Your ${label} card`}</h1>
            {failed && card ? (
              <>
                {/* Browsers refuse to open a data URL, and a drawn card is one. */}
                <p>We couldn’t turn this one into a file. {card.src.startsWith('data:') ? 'Go back and try again, or send the link instead.' : 'Open the picture, then press and hold or right-click it to save it.'}</p>
                {!card.src.startsWith('data:') && <a href={card.src} target="_blank" rel="noopener noreferrer" className="ed-button">Open the picture</a>}
              </>
            ) : (
              <>
                {!video && !isCheckingAccess && (clean
                  ? <p>This is the clean version, ready to print or post.</p>
                  : <p>Free downloads have our name in the corner. <button type="button" onClick={() => setOffering(true)}>Take it off</button></p>)}
                <div className="dl-actions">{copyFirst ? actions.reverse() : actions}</div>
                <p role="status" className="dl-note" data-problem={note && !note.done ? '' : undefined}>{note && <>{note.done && <Check size={17} aria-hidden />}{note.text}</>}</p>
              </>
            )}
            <button type="button" onClick={back} className="ed-link">Back to editing</button>
          </div>
        </div>
      )}
      <Paywall isOpen={offering} onOpenChange={setOffering} intent="download" card={{ cardType, recipientName: name }} source={`download_gate_${card?.intent || 'unknown'}`} cardPreviewUrl={video ? undefined : card?.src} />
    </main>
  )
}
