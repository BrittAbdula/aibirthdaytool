'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import LiveCard from '@/components/live-card/LiveCard'
import { WaxSeal } from '@/components/home/card-art'
import { handWidth, isQuiet, stationeryFor } from '@/lib/envelope'
import './envelope.css'

/**
 * A letter with your name on it. Tap once to turn it over, again to break the
 * seal; the card then slides out and grows to full size as one continuous object.
 */
type Phase = 'front' | 'turning' | 'back' | 'breaking' | 'opening' | 'rising' | 'open'

const NEXT: Partial<Record<Phase, [Phase, number]>> = {
  turning: ['back', 800],
  back: ['breaking', 2800],
  breaking: ['opening', 560],
  opening: ['rising', 900],
  rising: ['open', 1600],
}

interface EnvelopeProps {
  cardType: string
  recipientName?: string | null
  senderName?: string | null
  /** Already formatted, e.g. "24 DEC 2026". */
  postmark?: string
  /** The card fills the stage instead of keeping its own size. */
  fill?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The lining: their name, printed all over. */
function Lining({ name, id }: { name: string; id: string }) {
  const width = handWidth(name) * 26 + 20
  return (
    <svg width="100%" height="100%" aria-hidden>
      <pattern id={id} width={width} height="62" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
        <text x="0" y="24">{name}</text>
        <text x={-width / 2} y="55">{name}</text>
        <text x={width / 2} y="55">{name}</text>
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

function Postmark({ date, id }: { date: string; id: string }) {
  const [day, month, year] = date.split(' ')
  return (
    <svg viewBox="0 0 150 60" className="env-postmark" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M2 16q9-7 18 0t18 0 18 0 18 0M2 26q9-7 18 0t18 0 18 0 18 0M2 36q9-7 18 0t18 0 18 0 18 0M2 46q9-7 18 0t18 0 18 0 18 0" />
      <circle cx="112" cy="30" r="27" />
      <circle cx="112" cy="30" r="16.5" strokeWidth="1" />
      <path id={id} d="M91.4 30a20.6 20.6 0 0 1 41.2 0" stroke="none" />
      <g fill="currentColor" stroke="none" textAnchor="middle">
        <text fontSize="7.4" letterSpacing=".9"><textPath href={`#${id}`} startOffset="50%">MEWTRUCARD</textPath></text>
        <text x="112" y="29" fontSize="9" fontWeight="700">{day} {month}</text>
        <text x="112" y="38" fontSize="8">{year}</text>
      </g>
    </svg>
  )
}

export default function Envelope({ cardType, recipientName, senderName, postmark, fill, onOpenChange, children }: EnvelopeProps) {
  const [phase, setPhase] = useState<Phase>('front')
  const stage = useRef<HTMLDivElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const uid = useId().replace(/\W/g, '')
  const kit = stationeryFor(cardType)
  const quiet = isQuiet(cardType)
  const name = recipientName?.trim() || ''
  const sender = senderName?.trim() || ''
  const open = phase === 'open'
  const sealed = phase === 'front' || phase === 'turning' || phase === 'back'

  // A quiet card waits for its reader to break the seal.
  useEffect(() => {
    const step = phase === 'back' && quiet ? undefined : NEXT[phase]
    if (!step) return
    const timer = setTimeout(() => setPhase(step[0]), step[1])
    return () => clearTimeout(timer)
  }, [phase, quiet])

  // The card is one element throughout, so it needs to know how small it must be to fit inside.
  useLayoutEffect(() => {
    const card = holder.current?.querySelector<HTMLElement>('[data-card-face]')
    const root = stage.current
    if (!card || !root) return
    if (phase === 'opening') {
      const envelope = root.querySelector<HTMLElement>('.env-inside')
      if (!envelope) return
      const scale = Math.min((envelope.offsetHeight * 0.86) / card.offsetHeight, (envelope.offsetWidth * 0.9) / card.offsetWidth)
      const tall = card.offsetHeight * scale
      root.style.setProperty('--packed', String(scale))
      root.style.setProperty('--packed-y', `${(envelope.offsetHeight - tall) / 2 - envelope.offsetHeight * 0.04}px`)
      root.style.setProperty('--lifted-y', `${-(envelope.offsetHeight * 0.36 + tall / 2)}px`)
    }
    if (phase === 'open') {
      const fit = () => root.style.setProperty('--card-h', `${card.offsetHeight}px`)
      fit()
      const observer = new ResizeObserver(fit)
      observer.observe(card)
      return () => observer.disconnect()
    }
  }, [phase])

  useEffect(() => {
    onOpenChange?.(open)
    if (!open) return
    holder.current?.focus({ preventScroll: true })
    if (!quiet && !prefersStill()) {
      confetti({ particleCount: 80, spread: 88, startVelocity: 36, gravity: 0.65, ticks: 260, scalar: 0.9, origin: { x: 0.5, y: 0.55 }, colors: kit.confetti })
    }
  }, [open, onOpenChange, quiet, kit])

  const tap = () => setPhase(current => {
    if (prefersStill()) return 'open'
    return current === 'front' ? 'turning' : current === 'back' ? 'breaking' : current
  })

  const label = name || 'For you'
  const seal = <WaxSeal letter={sender ? Array.from(sender)[0].toUpperCase() : 'M'} className="w-full" />

  return (
    <div ref={stage} className="env" data-phase={phase} data-fill={fill || undefined} style={{
      '--paper': kit.paper, '--ink': kit.ink, '--liner': kit.liner, '--liner-ink': kit.linerInk, '--wax': kit.wax, '--wax-ink': kit.waxInk,
    } as CSSProperties}>
      <div className="env-stage">
        {!open && phase !== 'front' && (
          <div className="env-layer env-inside" aria-hidden>
            <div className="env-lining"><Lining name={name || 'For you'} id={`${uid}a`} /></div>
            {!sealed && phase !== 'breaking' && <div className="env-flap-inside"><Lining name={name || 'For you'} id={`${uid}b`} /></div>}
          </div>
        )}

        <div ref={holder} className="env-card" tabIndex={-1} aria-hidden={!open || undefined}>{children}</div>

        {!open && phase !== 'front' && (
          <div className="env-layer env-pocket" aria-hidden>
            <svg viewBox="0 0 100 70" preserveAspectRatio="none">
              <path className="env-side-left" d="M0 0 50 42 0 70Z" />
              <path className="env-side-right" d="M100 0 50 42 100 70Z" />
              <path className="env-bottom" d="M0 70 47.6 40.4q2.4-1.6 4.8 0L100 70Z" />
            </svg>
            <span className="lc-grain" />
            <div className="env-flap">
              <svg viewBox="0 0 100 42" preserveAspectRatio="none"><path d="M0 0H100L52.4 40.4q-2.4 1.9-4.8 0Z" /></svg>
            </div>
            <div className="env-seal">
              {sealed ? seal : <>
                <i className="env-half">{seal}</i><i className="env-half">{seal}</i>
                {[...Array(6)].map((_, index) => <b key={index} style={{ '--turn': `${index * 60 + 20}deg` } as CSSProperties} />)}
              </>}
            </div>
          </div>
        )}

        {(phase === 'front' || phase === 'turning') && (
          <div className="env-layer env-front" aria-hidden>
            <div className="env-address">
              {sender && <p className="env-from">from {sender}</p>}
              <p className="env-name" style={{ '--fit': `${Math.min(19, 74 / handWidth(label))}cqw` } as CSSProperties}>{label}</p>
              <svg className="env-stroke" viewBox="0 0 200 12" preserveAspectRatio="none"><path pathLength="1" d="M3 8C48 2 92 3 128 6s50 2 69-3" /></svg>
              {postmark && <Postmark date={postmark} id={`${uid}p`} />}
              <div className="env-stamp"><LiveCard id={`${uid}s`} cardType={cardType} recipientName={name} still /></div>
              <span className="lc-grain" />
            </div>
          </div>
        )}

        {sealed && (
          <button type="button" className="env-tap" onClick={tap}
            aria-label={phase === 'back' ? 'Break the seal and open your card' : `A letter for ${name || 'you'}${sender ? ` from ${sender}` : ''}. Turn it over to open it`} />
        )}
        {(phase === 'front' || phase === 'back') && (
          <p key={phase} className="env-hint" aria-hidden>
            {phase === 'back' ? 'Break the seal' : quiet ? 'Open it whenever you’re ready' : 'Tap to turn it over'}
          </p>
        )}
      </div>
      <p role="status" className="sr-only">{open ? 'Your card is open.' : ''}</p>
      {open && !fill && <button type="button" className="env-again" onClick={() => setPhase('front')}>Seal it and open it again</button>}
    </div>
  )
}
