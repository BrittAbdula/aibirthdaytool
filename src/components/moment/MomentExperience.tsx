'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { renderResolutionText, type MomentConfig, type MomentResponse } from '@/lib/moment-config'

// The interactive layer of a shared card: the sender's words type out,
// then a playful ask appears ("Will you be mine?") whose "no" button dodges away.
// RecipientStage mounts it once the envelope is open.

interface MomentExperienceProps {
  editedCardId: string
  recipientName?: string | null
  message?: string | null
  config: MomentConfig
  existingResponse: MomentResponse | null
  accent: string
}

type Phase = 'typing' | 'ask' | 'resolved'

const TYPE_INTERVAL_MS = 45
// Taps the "no" button tolerates in place before it starts fleeing
const INLINE_TAPS = 2

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function MomentExperience({
  editedCardId,
  recipientName,
  message,
  config,
  existingResponse,
  accent,
}: MomentExperienceProps) {
  const [typedChars, setTypedChars] = useState(0)
  const [noClicks, setNoClicks] = useState(0)
  const [noPos, setNoPos] = useState<{ x: number; y: number } | null>(null)
  const noButtonRef = useRef<HTMLButtonElement>(null)
  const askRef = useRef<HTMLDivElement>(null)

  const fullMessage = message?.trim() || ''
  const [phase, setPhase] = useState<Phase>(existingResponse ? 'resolved' : fullMessage ? 'typing' : 'ask')

  // Type the sender's words line by line
  useEffect(() => {
    if (phase !== 'typing') return
    if (prefersReducedMotion()) {
      setTypedChars(fullMessage.length)
      const t = window.setTimeout(() => setPhase('ask'), 900)
      return () => window.clearTimeout(t)
    }
    if (typedChars >= fullMessage.length) {
      const t = window.setTimeout(() => setPhase('ask'), 700)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => setTypedChars((c) => c + 1), TYPE_INTERVAL_MS)
    return () => window.clearTimeout(t)
  }, [phase, typedChars, fullMessage])

  // Bring the ask into view when it appears
  useEffect(() => {
    if (phase === 'ask') {
      askRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [phase])

  const computeNextPosition = useCallback((): { x: number; y: number } => {
    const btn = noButtonRef.current
    const w = btn?.offsetWidth ?? 120
    const h = btn?.offsetHeight ?? 48
    const margin = 24
    const maxX = Math.max(margin, window.innerWidth - w - margin)
    const maxY = Math.max(margin, window.innerHeight - h - margin)
    return {
      x: margin + Math.random() * (maxX - margin),
      y: margin + Math.random() * (maxY - margin),
    }
  }, [])

  const dodge = useCallback(() => {
    setNoClicks((clicks) => {
      const next = clicks + 1
      if (next > INLINE_TAPS && !prefersReducedMotion()) {
        setNoPos(computeNextPosition())
      }
      return next
    })
  }, [computeNextPosition])

  const recordAnswer = useCallback(
    (attempts: number) => {
      fetch('/api/moment-response', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId: editedCardId, answer: 'yes', attempts }),
      }).catch(() => {
        // the recipient's moment matters more than our bookkeeping
      })
    },
    [editedCardId]
  )

  const handleYes = useCallback(() => {
    setPhase('resolved')
    setNoPos(null)
    recordAnswer(noClicks)
    confetti({
      particleCount: 90,
      spread: 100,
      origin: { x: 0.5, y: 0.55 },
      colors: [accent, '#ffffff', '#e5b72e', '#f8b7c7'],
      scalar: 0.9,
      ticks: 240,
    })
  }, [noClicks, recordAnswer, accent])

  const yesScale = 1 + Math.min(noClicks, 8) * 0.12
  const noScale = Math.max(0.45, 1 - noClicks * 0.08)
  const dodgePhrase = config.dodgePhrases[Math.min(Math.max(noClicks - 1, 0), config.dodgePhrases.length - 1)]
  const resolution = renderResolutionText(config, recipientName)

  return (
    <div className="rc-moment">
      {fullMessage && (
        <article className="rc-letter" data-long={fullMessage.length > 280 || undefined}>
          {/* The untyped rest is laid out but invisible, so the page does not grow as it types. */}
          <p className="rc-body" aria-label={fullMessage}>
            {phase === 'typing' ? <>{fullMessage.slice(0, typedChars)}<span className="opacity-0">{fullMessage.slice(typedChars)}</span></> : fullMessage}
          </p>
        </article>
      )}

      {phase === 'ask' && (
        <div ref={askRef} className="rc-ask">
          <h2>{config.askText}</h2>
          <div>
            <button type="button" onClick={handleYes} className="rc-yes" style={{ transform: `scale(${yesScale})` }}>{config.yesLabel}</button>
            <button
              type="button"
              ref={noButtonRef}
              onClick={dodge}
              onMouseEnter={noClicks > INLINE_TAPS ? dodge : undefined}
              onTouchStart={noClicks > INLINE_TAPS ? dodge : undefined}
              className="rc-no"
              style={{ transform: `scale(${noScale})`, ...(noPos ? { position: 'fixed', left: noPos.x, top: noPos.y, zIndex: 50 } : {}) }}
            >
              {noClicks === 0 ? config.noLabel : dodgePhrase}
            </button>
          </div>
        </div>
      )}

      {phase === 'resolved' && (
        <div className="rc-ask">
          <h2>{resolution}</h2>
          {existingResponse && <p>Answered {new Date(existingResponse.answeredAt).toLocaleDateString()}</p>}
        </div>
      )}
    </div>
  )
}
