'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { CardPicture } from '@/components/CardPicture'
import { settleSvg, svgUrl } from '@/lib/card-file'
import type { Drawing, Spot } from './useDrawing'

interface CardOnDeskProps {
  drawing: Drawing
  alt: string
  onEdit: (index: number, text: string) => void
}

/** How far from the words a tap may land, in percent of the card's width. */
const REACH = 9

/** The spot under the pointer: the smallest that contains it, or else the closest one in reach. */
function spotAt(spots: Spot[], x: number, y: number, ratio: number): Spot | undefined {
  const away = (spot: Spot) => Math.hypot(
    Math.max(spot.left - x, 0, x - spot.left - spot.width),
    Math.max(spot.top - y, 0, y - spot.top - spot.height) / ratio,
  )
  return spots.filter(spot => away(spot) <= REACH)
    .sort((a, b) => away(a) - away(b) || a.width * a.height - b.width * b.height)[0]
}

/** The card itself, lying on the desk. The words on it are where you change them. */
export default function CardOnDesk({ drawing, alt, onEdit }: CardOnDeskProps) {
  const { svg, spots, words, tight } = drawing
  const [open, setOpen] = useState<number | null>(null)
  const [near, setNear] = useState<number | null>(null)
  const [ratio, setRatio] = useState(480 / 760)
  const face = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const spot = spots.find(item => item.index === open)
  // The card makes its entrance once. A new picture would start it again with every letter typed.
  const [still, setStill] = useState(false)
  const src = useMemo(() => svgUrl(still ? settleSvg(svg) : svg), [still, svg])
  const first = useRef(svg)
  useEffect(() => { if (open !== null || svg !== first.current) setStill(true) }, [open, svg])

  useEffect(() => {
    if (open === null) return
    const input = field.current
    input?.focus({ preventScroll: true })
    input?.setSelectionRange(input.value.length, input.value.length)
    input?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const outside = (event: globalThis.PointerEvent) => { if (!face.current?.contains(event.target as Node)) setOpen(null) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  const locate = (event: MouseEvent | PointerEvent) => {
    const box = face.current!.getBoundingClientRect()
    return spotAt(spots, ((event.clientX - box.left) / box.width) * 100, ((event.clientY - box.top) / box.height) * 100, box.width / box.height)
  }
  const close = () => {
    face.current?.querySelector<HTMLElement>(`[data-spot='${open}']`)?.focus({ preventScroll: true })
    setOpen(null)
  }
  const changed = spot && spot.text !== words[spot.index]
  const above = spot && spot.top + spot.height > 62

  return (
    <div ref={face} className="cd" style={{ '--ratio': ratio } as CSSProperties} data-open={spot ? '' : undefined}>
      {/* A data URL that changes with every letter; there is nothing for next/image to optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="cd-picture"
        onLoad={event => { const { naturalWidth, naturalHeight } = event.currentTarget; if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight) }} />
      <div className="cd-spots" data-near={near !== null || undefined}
        onPointerMove={event => { if (event.pointerType === 'mouse') setNear(locate(event)?.index ?? null) }}
        onPointerLeave={() => setNear(null)}
        onClick={event => {
          const target = (event.target as HTMLElement).closest<HTMLElement>('[data-spot]')
          // A key press has no position, so it opens the words that have focus.
          setOpen((event.detail === 0 && target ? Number(target.dataset.spot) : locate(event)?.index) ?? null)
        }}>
        {spots.map(item => (
          <button key={item.index} type="button" data-spot={item.index} data-near={near === item.index || undefined} data-on={open === item.index || undefined}
            data-empty={!item.text.trim() || undefined} aria-label={item.text.trim() ? `Change “${item.text.replace(/\n/g, ' ')}”` : `Put “${words[item.index].replace(/\n/g, ' ')}” back or write something new`}
            style={{ left: `${item.left}%`, top: `${item.top}%`, width: `${item.width}%`, height: `${item.height}%` }} />
        ))}
      </div>
      {spot && (
        <div className="cd-strip" data-above={above || undefined}
          style={above ? { bottom: `calc(${100 - spot.top}% + 10px)` } : { top: `calc(${spot.top + spot.height}% + 10px)` }}
          onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); close() } }}>
          <textarea ref={field} aria-label="Words on the card" value={spot.text} onChange={event => onEdit(spot.index, event.target.value)}
            rows={Math.min(6, Math.max(1, spot.text.split('\n').length))} maxLength={600} />
          <div>
            <p role="status">{tight.includes(spot.index) ? 'Too long for one line. Press return to start a new one.' : ''}</p>
            {changed && <button type="button" onClick={() => { onEdit(spot.index, words[spot.index]); field.current?.focus() }}>Undo</button>}
            <button type="button" onClick={close}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Photos and videos: nothing on them can be reworded, so they are only shown. */
export function PictureOnDesk({ src, alt }: { src: string; alt: string }) {
  return <div className="cd-still"><CardPicture src={src} alt={alt} controls priority /></div>
}
