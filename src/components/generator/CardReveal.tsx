'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { WaxSeal } from '@/components/home/card-art'
import './studio.css'

/**
 * The finished card arrives face down and turns itself over. The card is mounted
 * from the start, so it finishes loading behind its own back.
 */
export function CardReveal({ recipientName, colors, celebrate, children }: {
  recipientName: string
  colors: string[]
  /** Confetti suits a birthday, not an apology. */
  celebrate: boolean
  children: ReactNode
}) {
  const [stage, setStage] = useState<'back' | 'turning' | 'front'>('back')
  const turn = useCallback(() => setStage(current => current === 'back' ? 'turning' : current), [])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (stage === 'back') {
      const timer = setTimeout(turn, reduced ? 0 : 1700)
      return () => clearTimeout(timer)
    }
    if (stage === 'turning') {
      const timer = setTimeout(() => {
        setStage('front')
        if (celebrate && !reduced) {
          confetti({ particleCount: 70, spread: 80, startVelocity: 38, gravity: .7, ticks: 240, scalar: .9, origin: { x: .5, y: .6 }, colors, disableForReducedMotion: true })
        }
      }, reduced ? 0 : 620)
      return () => clearTimeout(timer)
    }
  }, [stage, turn, celebrate, colors])

  return (
    <div className="reveal" data-stage={stage}>
      <div className="reveal-front" aria-hidden={stage !== 'front' || undefined}>{children}</div>
      {stage !== 'front' && (
        <button type="button" onClick={turn} className="reveal-back" aria-label="Turn the card over">
          <span className="font-hand text-3xl text-[#8C2247]">{recipientName ? `For ${recipientName}` : 'For you'}</span>
          <WaxSeal className="reveal-seal w-20" />
          <span className="text-sm font-semibold text-[#7A3A50]">Turn it over</span>
        </button>
      )}
    </div>
  )
}
