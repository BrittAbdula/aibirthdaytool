'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import LiveCard, { type LiveCardProps } from '@/components/live-card/LiveCard'
import type { LiveScene } from '@/lib/live-card'
import { cn } from '@/lib/utils'
import './studio.css'

const PLAY_HINT: Record<LiveScene, string> = {
  candles: 'Tap to blow out the candles', garden: 'Tap to shake the flowers', bunting: 'Tap to throw confetti', lights: 'Tap to dim the lights',
  heart: 'Tap to make it beat', drafts: 'Tap to cross it all out again', mug: 'Tap to nudge the mug', rings: 'Tap to grow the rings again',
}
export const playHint = (scene: LiveScene) => PLAY_HINT[scene]

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/**
 * The wait. It reports only what we actually know: whether the request is
 * saved, how long it has been, and how long this format normally takes.
 */
export function CardMaking({ card, scene, saved, usualTime }: {
  card: LiveCardProps
  scene: LiveScene
  saved: boolean
  usualTime: string
}) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const started = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    const title = document.title
    document.title = 'Making your card… | MewTruCard'
    return () => { clearInterval(timer); document.title = title }
  }, [])

  const name = typeof card.recipientName === 'string' ? card.recipientName.trim() : ''
  const quote = [card.message, card.sharedMemory].map(value => typeof value === 'string' ? value.trim() : '').find(Boolean)
  const slow = seconds > 180

  return (
    <div className="grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_.8fr] lg:gap-14">
      <div className="order-2 lg:order-1">
        <p className="font-hand text-2xl text-primary">{name ? `For ${name}` : 'For someone special'}</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold leading-[1.05] text-[#202A3D] sm:text-5xl">Your card is being made.</h2>
        {quote && (
          <blockquote className="mt-6 max-w-md border-l-2 border-primary/50 pl-4">
            <p className="line-clamp-4 whitespace-pre-line break-words font-serif text-lg italic leading-7 text-[#3A4560]">{quote}</p>
            <footer className="mt-2 text-sm text-[#525B70]">Your words, going into the design.</footer>
          </blockquote>
        )}
        <ul className="mt-8 space-y-3 text-[#202A3D]">
          <li className="flex items-center gap-3">
            <span className={cn('grid h-7 w-7 place-items-center rounded-full transition-colors', saved ? 'bg-[#2F6B4F] text-white' : 'making-dot bg-[#F6DDE3]')}>{saved && <Check size={16} strokeWidth={3} />}</span>
            <span>{saved ? 'Request saved to My Cards' : 'Saving your request. Keep this tab open.'}</span>
          </li>
          <li className={cn('flex items-center gap-3 transition-opacity', !saved && 'opacity-50')}>
            <span className={cn('grid h-7 w-7 place-items-center rounded-full bg-[#F6DDE3]', saved && 'making-dot')} />
            <span>Drawing the original <span className="tabular-nums text-[#525B70]" aria-hidden>· {clock(seconds)}</span></span>
          </li>
        </ul>
        <p role="status" className="mt-6 max-w-md text-sm leading-6 text-[#525B70]">
          {slow ? 'This one is taking longer than usual, but it is still going. ' : `${usualTime}. `}
          {saved && <>You can leave this page. The finished card will be waiting in <Link className="font-semibold text-primary underline underline-offset-4" href="/my-cards/?view=generated">My Cards</Link>.</>}
        </p>
      </div>
      <div className="order-1 mx-auto w-full max-w-[250px] sm:max-w-[320px] lg:order-2 lg:max-w-[360px]">
        <div className="making-card relative">
          <LiveCard {...card} id="making" playful />
          <span aria-hidden className="making-sweep" />
        </div>
        <p className="mt-5 text-center font-hand text-xl text-[#6B5560]">{playHint(scene)}</p>
      </div>
    </div>
  )
}
