'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { buildLiveCard, nameWidth, type LiveCardInput, type LiveCardModel } from '@/lib/live-card'
import { cn } from '@/lib/utils'
import './live-card.css'

/* Sizes are in cqw: 1cqw is 1% of the card's width, so a thumbnail and a
   full-size card are the same drawing. The card is 100 wide and 140 tall. */

type Vars = CSSProperties & Record<`--${string}`, string | number>
const vary = (index: number, values: number[]) => values[index % values.length]

/* ————— Lettering: each letter is an object that carries its own decoration ————— */

function Letters({ card, max, decorate }: {
  card: LiveCardModel
  max: number
  decorate: (index: number) => ReactNode
}) {
  const whole = card.units.length === 1
  const size = Math.min(max, 86 / (whole ? Math.max(card.count * 0.84, 1.6) : nameWidth(card.units)))
  return (
    <div className="lc-letters" data-whole={whole || undefined} style={{ fontSize: `${size}cqw` }}>
      {card.units.map((letter, index) => letter.trim() ? (
        <span key={`${index}-${whole ? 'word' : letter}`} className="lc-letter">
          {whole
            ? Array.from({ length: card.count }, (_, spot) => (
              <span key={spot} className="lc-perch" style={{ left: `${((spot + 0.5) / card.count) * 100}%` }}>{decorate(spot)}</span>
            ))
            : <span className="lc-perch" style={{ left: '50%' }}>{decorate(index)}</span>}
          <b>{whole ? letter : letter.toUpperCase()}</b>
        </span>
      ) : <span key={index} className="lc-gap" />)}
    </div>
  )
}

function Words({ card, hand = false }: { card: LiveCardModel; hand?: boolean }) {
  const length = card.message.length
  // Sized so the longest text in each band still leaves room for the signature.
  const [size, lines] = length < 48 ? [6.4, 3] : length < 90 ? [5, 4] : length < 150 ? [4.2, 5] : [3.4, card.signed ? 5 : 6]
  return (
    <div className="lc-words">
      <p className={cn('lc-message', hand && 'lc-hand')} data-example={!card.hasMessage || undefined}
        style={{ fontSize: `${hand ? size * 1.3 : size}cqw`, WebkitLineClamp: lines }}>
        {card.message}
      </p>
      {card.signed && <p className="lc-signed" style={{ fontSize: `${Math.max(4.8, Math.min(hand ? 9.4 : 8.4, 170 / card.signed.length))}cqw` }}>{card.signed}</p>}
    </div>
  )
}

/* ————— Birthday: the letters are candles on a cake ————— */

function Candle({ index }: { index: number }) {
  const style: Vars = {
    height: `${vary(index, [17, 23, 19, 26, 15, 21])}cqw`,
    '--wax': `var(--lc-a${(index % 3) + 1})`,
    '--delay': `${-vary(index, [0, 0.7, 1.3, 0.4, 1.8, 1.1])}s`,
  }
  return (
    <span className="lc-candle" style={style}>
      <span className="lc-glow" />
      <svg className="lc-flame" viewBox="0 0 20 32"><path d="M10 0c5 8 9 12 9 19a9 9 0 0 1-18 0C1 12 6 9 10 0Z" fill="#F28A1E" /><path d="M10 11c3 5 5 7 5 11a5 5 0 0 1-10 0c0-4 3-6 5-11Z" fill="#FFEDB3" /></svg>
      <svg className="lc-smoke" viewBox="0 0 20 40"><path d="M10 38c-7-7 6-11 0-18s5-9 1-18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
    </span>
  )
}

function CandlesScene({ card }: { card: LiveCardModel }) {
  return <>
    <p className="lc-headline">{card.headline}</p>
    <div className="lc-stand"><Letters card={card} max={35} decorate={index => <Candle index={index} />} /></div>
    <div className="lc-slab">
      <svg className="lc-icing" viewBox="0 0 500 78" preserveAspectRatio="none">
        <path d="M0 0H500V26c0 20-26 20-26 2s-22-14-22 4v24c0 20-30 20-30 0V34c0-16-26-16-26 0s-28 18-28-2-24-16-24 4v32c0 14-32 14-32 0V38c0-18-28-18-28 0s-26 16-26-2-26-16-26 2v14c0 20-30 20-30 0V34c0-18-26-18-26 0s-26 16-26 0-24-16-24 2v26c0 18-30 18-30 0V36c0-18-28-16-28 0S0 48 0 30Z" fill="var(--lc-a2)" />
      </svg>
      <Words card={card} />
    </div>
  </>
}

/* ————— Thank you: every letter is planted, and blooms ————— */

function Bloom({ kind }: { kind: number }) {
  const color = `var(--lc-a${(kind % 3) + 1})`
  if (kind % 4 === 0) return <svg viewBox="-50 -50 100 100" className="lc-bloom">
    {Array.from({ length: 11 }, (_, i) => <ellipse key={i} cx="0" cy="-30" rx="9.5" ry="20" fill={color} transform={`rotate(${i * 32.73})`} />)}
    <circle r="14" fill="var(--lc-a2)" /><circle r="14" fill="none" stroke="var(--lc-name)" strokeOpacity=".3" strokeWidth="2.5" strokeDasharray="1 5" />
  </svg>
  if (kind % 4 === 1) return <svg viewBox="-50 -50 100 100" className="lc-bloom">
    <path d="M-30 -34C-20 -30 -14 -24 -10 -18 -8 -30 -4 -40 0 -47 4 -40 8 -30 10 -18 14 -24 20 -30 30 -34 38 0 26 40 0 42 -26 40 -38 0 -30 -34Z" fill={color} />
    <path d="M-10 -18C-14 6 -10 26 0 42 10 26 14 6 10 -18" fill="none" stroke="var(--lc-name)" strokeOpacity=".28" strokeWidth="3" />
  </svg>
  if (kind % 4 === 2) return <svg viewBox="-50 -50 100 100" className="lc-bloom">
    {Array.from({ length: 5 }, (_, i) => <circle key={i} cx="0" cy="-22" r="22" fill={color} transform={`rotate(${i * 72})`} />)}
    <circle r="12" fill="var(--lc-a1)" /><circle r="5" fill="var(--lc-name)" />
  </svg>
  return <svg viewBox="-50 -50 100 100" className="lc-bloom">
    {Array.from({ length: 16 }, (_, i) => <path key={i} d="M-3 0 -7 -40 0 -33 7 -40 3 0Z" fill={color} transform={`rotate(${i * 22.5})`} />)}
    <circle r="9" fill="var(--lc-a2)" />
  </svg>
}

function Flower({ index }: { index: number }) {
  const style: Vars = {
    height: `${vary(index, [21, 31, 17, 27, 23, 34, 19])}cqw`,
    '--bloom': `${vary(index, [15, 13, 16, 14, 17, 12])}cqw`,
    '--delay': `${-vary(index, [0, 1.4, 2.6, 0.8, 2])}s`,
    '--lean': `${vary(index, [-3, 2, 4, -2, 1])}deg`,
  }
  return <span className="lc-flower" style={style}><i /><i /><Bloom kind={index} /></span>
}

function GardenScene({ card }: { card: LiveCardModel }) {
  return <>
    <p className="lc-headline">{card.headline}</p>
    <div className="lc-stand"><Letters card={card} max={33} decorate={index => <Flower index={index} />} /></div>
    <div className="lc-slab">
      <svg className="lc-grass" viewBox="0 0 500 40" preserveAspectRatio="none">
        <path d={`M0 41V26${Array.from({ length: 46 }, (_, i) => `L${(i + 0.5) * 10.87} ${vary(i, [6, 14, 2, 10, 17, 5, 12])}L${(i + 1) * 10.87} ${vary(i, [27, 24, 29, 25])}`).join('')}V41Z`} fill="var(--lc-base)" />
      </svg>
      <Words card={card} />
    </div>
  </>
}

/* ————— Strings: bunting for wins, glass bulbs for holidays ————— */

function splitRows(card: LiveCardModel): string[][] {
  if (card.units.length === 1) return [card.units]
  const space = card.units.findIndex(unit => !unit.trim())
  if (space > 0) return [card.units.slice(0, space), card.units.slice(space + 1).filter(unit => unit.trim())].filter(row => row.length)
  if (card.units.length > 8) {
    const half = Math.ceil(card.units.length / 2)
    return [card.units.slice(0, half), card.units.slice(half)]
  }
  return [card.units]
}

function Strung({ card, piece, className }: { card: LiveCardModel; className: string; piece: (letter: string, index: number) => ReactNode }) {
  const rows = splitRows(card)
  return (
    <div className={cn('lc-strings', className)} data-rows={rows.length}>
      {rows.map((row, rowIndex) => {
        const whole = row.length === 1 && card.units.length === 1 && card.count > 1
        const width = whole ? Math.min(74, 13 * card.count) : Math.min(rows.length > 1 ? 17 : 21, 90 / row.length)
        const sag = 8
        return (
          <div className="lc-string" key={rowIndex}>
            <svg viewBox="0 0 100 20" preserveAspectRatio="none"><path d={`M-2 1Q50 ${sag * 2 + 1} 102 1`} fill="none" stroke="var(--lc-ink)" strokeWidth=".7" vectorEffect="non-scaling-stroke" /></svg>
            {row.map((letter, index) => {
              const x = 50 + (index - (row.length - 1) / 2) * width
              const t = x / 100
              const style: Vars = {
                left: `${x}cqw`, top: `${1 + 4 * sag * t * (1 - t)}cqw`, width: `${width * 0.94}cqw`,
                '--turn': `${(1 - 2 * t) * sag * 1.9}deg`, '--delay': `${-(index * 0.45 + rowIndex)}s`,
                '--tone': `var(--lc-a${((index + rowIndex) % 3) + 1})`,
              }
              return <span key={`${rowIndex}-${index}-${letter}`} className="lc-hung" style={style}>{piece(letter, index)}</span>
            })}
          </div>
        )
      })}
    </div>
  )
}

const CONFETTI = [[8, 47, 20], [19, 92, -30], [30, 60, 50], [88, 52, 15], [77, 93, -20], [93, 78, 60], [6, 74, -50], [67, 57, 30], [50, 97, 10], [38, 90, 70], [60, 46, -40], [84, 68, 35]]

function BuntingScene({ card }: { card: LiveCardModel }) {
  return <>
    <div className="lc-confetti">{CONFETTI.map(([x, y, turn], index) => (
      <i key={index} style={{ left: `${x}cqw`, top: `${y}cqw`, '--turn': `${turn}deg`, '--delay': `${-index * 0.6}s`, background: `var(--lc-a${(index % 3) + 1})` } as Vars} />
    ))}</div>
    <Strung card={card} className="lc-flags" piece={letter => <span className="lc-flag"><b>{card.units.length === 1 ? letter : letter.toUpperCase()}</b></span>} />
    <p className="lc-shout">{card.headline}</p>
    <div className="lc-slab lc-slab-low">
      <svg className="lc-scallop" viewBox="0 0 500 26" preserveAspectRatio="none">
        <path d={`M0 27V22${Array.from({ length: 12 }, (_, i) => `Q${i * 41.67 + 20.8} -14 ${(i + 1) * 41.67} 22`).join('')}V27Z`} fill="var(--lc-base)" />
      </svg>
      <Words card={card} />
    </div>
  </>
}

const SNOW = [[6, 8], [16, 62], [27, 24], [38, 79], [49, 12], [58, 55], [69, 33], [79, 71], [88, 18], [95, 48], [11, 38], [33, 50], [63, 88], [84, 92], [44, 36], [73, 4]]

function Pine({ x, size }: { x: number; size: number }) {
  return <g transform={`translate(${x} 100) scale(${size})`} fill="var(--lc-dusk)">
    <path d="M0-96 20-62H10L30-34H15L38-4H-38L-15-34H-30L-10-62H-20Z" /><rect x="-5" y="-6" width="10" height="16" />
  </g>
}

function LightsScene({ card }: { card: LiveCardModel }) {
  return <>
    <div className="lc-snow">{SNOW.map(([x, y], index) => (
      <i key={index} style={{ left: `${x}cqw`, '--from': `${y}cqw`, '--size': `${vary(index, [1.4, 0.9, 1.9, 1.1])}cqw`, '--speed': `${vary(index, [11, 15, 9, 13])}s`, '--delay': `${-index * 1.3}s` } as Vars} />
    ))}</div>
    <Strung card={card} className="lc-bulbs" piece={letter => <span className="lc-bulb"><b>{card.units.length === 1 ? letter : letter.toUpperCase()}</b></span>} />
    <p className="lc-shout lc-shout-soft">{card.headline}</p>
    <div className="lc-slab lc-slab-low">
      <svg className="lc-village" viewBox="0 0 500 130" preserveAspectRatio="none">
        <Pine x={62} size={0.86} /><Pine x={112} size={0.58} /><Pine x={446} size={0.96} /><Pine x={396} size={0.52} />
        <g transform="translate(300 102)"><path d="M-36 6V-32L0-62 36-32V6Z" fill="var(--lc-dusk)" /><path d="M-46-28 0-66 46-28" fill="none" stroke="var(--lc-base)" strokeWidth="9" strokeLinejoin="round" /><rect className="lc-window" x="-9" y="-26" width="18" height="17" fill="var(--lc-a1)" /></g>
        <path d="M0 131V104Q110 74 230 100T500 92V131Z" fill="var(--lc-base)" />
      </svg>
      <Words card={card} />
    </div>
  </>
}

/* ————— Love: a heart written full of one name ————— */

const HEART = 'M250 448C96 338 34 258 34 164 34 88 92 36 160 36c42 0 74 22 90 56 16-34 48-56 90-56 68 0 126 52 126 128 0 94-62 174-216 284Z'

function HeartScene({ card, uid }: { card: LiveCardModel; uid: string }) {
  const repeat = Math.max(2, Math.ceil(840 / (card.name.length * 27 + 26)))
  return <>
    <p className="lc-headline">{card.headline}</p>
    <svg className="lc-heart" viewBox="0 0 500 480">
      <clipPath id={`${uid}-heart`}><path d={HEART} /></clipPath>
      <path d={HEART} fill="var(--lc-a1)" />
      <g clipPath={`url(#${uid}-heart)`}>
        <g transform="rotate(-9 250 250)">
          {Array.from({ length: 10 }, (_, row) => (
            <text key={row} className="lc-heart-row" x={-90 - (row % 3) * 46} y={34 + row * 51} style={{ '--delay': `${-row * 1.7}s`, '--drift': row % 2 ? '16px' : '-16px' } as Vars}>
              {Array.from({ length: repeat }, () => card.name).join('  ')}
            </text>
          ))}
        </g>
      </g>
    </svg>
    <div className="lc-foot"><Words card={card} /></div>
  </>
}

/* ————— Sorry: the drafts nobody sends, crossed out ————— */

const DRAFTS = ['Look, I was tired and', 'You know I didn’t mean', 'It’s not that big a']
const SCRIBBLES = [
  'M2 14C40 6 84 20 128 10S214 16 298 8M10 20C80 14 150 22 288 15',
  'M4 10C60 20 110 4 170 14S260 8 296 16M12 17C90 8 180 20 292 11',
  'M3 16C50 6 98 18 150 9S250 18 297 10M8 11C70 20 170 8 290 17',
]

function DraftsScene({ card }: { card: LiveCardModel }) {
  const apology = card.headline === 'I’m sorry'
  return <>
    <span className="lc-tape" />
    <div className="lc-page">
      {DRAFTS.map((draft, index) => (
        <p className="lc-draft" key={draft}>
          <span>{draft}<svg viewBox="0 0 300 26" preserveAspectRatio="none"><path d={SCRIBBLES[index]} pathLength={1} style={{ '--delay': `${0.3 + index * 0.35}s` } as Vars} /></svg></span>
        </p>
      ))}
      <p className="lc-dear"><span key={card.name}>{card.hasName ? `${card.name},` : 'Hey,'}</span></p>
      <p className="lc-sorry">{apology ? 'I’m sorry.' : card.headline}</p>
      <Words card={card} hand />
    </div>
  </>
}

/* ————— Comfort: a mug with their name on it ————— */

function MugScene({ card }: { card: LiveCardModel }) {
  const size = Math.min(74, 280 / (card.units.length === 1 ? card.count : nameWidth(card.units)))
  return <>
    <p className="lc-headline">{card.headline}</p>
    <svg className="lc-mug" viewBox="0 0 400 330">
      <g className="lc-steam" fill="none" stroke="var(--lc-ink)" strokeWidth="7" strokeLinecap="round">
        <path d="M140 96c-22-22 18-34 0-60" /><path d="M186 92c-24-26 22-42 0-78" /><path d="M232 96c-22-22 18-34 0-60" />
      </g>
      <path d="M296 156h26c30 0 46 20 46 46s-18 46-48 46h-30" fill="none" stroke="var(--lc-a1)" strokeWidth="21" />
      <path d="M70 118H302V244c0 40-26 62-62 62H132c-36 0-62-22-62-62Z" fill="var(--lc-a1)" />
      <path d="M70 118H104V250c0 26 8 44 24 56-34-2-58-24-58-62Z" fill="#000" opacity=".1" />
      <ellipse cx="186" cy="118" rx="116" ry="17" fill="var(--lc-a2)" /><ellipse cx="186" cy="121" rx="101" ry="11.5" fill="#5A3322" />
      <text key={card.name} className="lc-mug-name" x="190" y={214 + size * 0.24} textAnchor="middle" style={{ fontSize: `${size}px` }}>{card.name}</text>
    </svg>
    <div className="lc-slab"><Words card={card} /></div>
  </>
}

/* ————— Anniversary: one tree ring for every year ————— */

function ringPath(radius: number, seed: number): string {
  const points = Array.from({ length: 40 }, (_, step) => {
    const angle = (step / 40) * Math.PI * 2
    const wobble = 1 + 0.035 * Math.sin(angle * 2 + 0.6) + 0.02 * Math.sin(angle * 3 + seed * 0.18) + 0.007 * Math.sin(angle * 7 + seed)
    return `${(200 + Math.cos(angle) * radius * wobble).toFixed(1)} ${(200 + Math.sin(angle) * radius * wobble * 0.97).toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}

function RingsScene({ card }: { card: LiveCardModel }) {
  const inner = 46
  const gap = (176 - inner) / card.rings
  const initial = (value: string) => Array.from(value.trim())[0]?.toUpperCase() || ''
  return <>
    <p className="lc-headline">{card.headline}</p>
    <svg className="lc-rings" viewBox="0 0 400 400">
      <path d={ringPath(188, 3)} fill="var(--lc-a2)" fillOpacity=".34" stroke="var(--lc-a3)" strokeWidth="9" strokeLinejoin="round" />
      {Array.from({ length: card.rings }, (_, index) => (
        <path key={`${card.rings}-${index}`} className="lc-ring" d={ringPath(inner + gap * index, index)} pathLength={1} fill="none"
          stroke={`var(--lc-a${index % 4 === 3 ? 3 : 1})`} strokeWidth={Math.min(5.5, Math.max(1.3, gap * 0.36))}
          style={{ '--delay': `${Math.min(index * 0.07, 1.6)}s` } as Vars} />
      ))}
      <text x="200" y="214" textAnchor="middle" className="lc-carved">
        {card.hasName && card.signed ? `${initial(card.name)}+${initial(card.signed)}` : card.hasName ? initial(card.name) : '♥'}
      </text>
    </svg>
    <div className="lc-foot lc-foot-rings">
      {card.hasName && <p className="lc-names" style={{ fontSize: `${Math.min(12, 118 / Math.max(card.name.length, 1))}cqw` }}>{card.name}</p>}
      <Words card={card} />
    </div>
  </>
}

function Scene({ card, uid }: { card: LiveCardModel; uid: string }) {
  switch (card.scene) {
    case 'candles': return <CandlesScene card={card} />
    case 'garden': return <GardenScene card={card} />
    case 'bunting': return <BuntingScene card={card} />
    case 'lights': return <LightsScene card={card} />
    case 'heart': return <HeartScene card={card} uid={uid} />
    case 'drafts': return <DraftsScene card={card} />
    case 'mug': return <MugScene card={card} />
    case 'rings': return <RingsScene card={card} />
  }
}

const TAP_LABEL: Record<LiveCardModel['scene'], string> = {
  candles: 'Blow out the candles', garden: 'Shake the flowers', bunting: 'Throw confetti', lights: 'Dim the lights',
  heart: 'Make the heart beat', drafts: 'Scribble again', mug: 'Stir the mug', rings: 'Grow the rings again',
}

export interface LiveCardProps extends LiveCardInput {
  /** Lets people play with the sketch: tilt on hover, tap to blow out the candles. */
  playful?: boolean
  /** Freezes ambient motion for thumbnails and long lists. */
  still?: boolean
  className?: string
  id?: string
}

export default function LiveCard({ playful = false, still = false, className, id = 'live', ...input }: LiveCardProps) {
  const { cardType, recipientName, signed, message, sharedMemory, goal, age, yearsTogether } = input
  const card = useMemo(
    () => buildLiveCard({ cardType, recipientName, signed, message, sharedMemory, goal, age, yearsTogether }),
    [cardType, recipientName, signed, message, sharedMemory, goal, age, yearsTogether],
  )
  const root = useRef<HTMLDivElement>(null)
  const [taps, setTaps] = useState(0)
  // The first drawing is visible immediately; only later changes of scene fade in.
  const [firstScene] = useState(card.scene)
  const [tapped, setTapped] = useState(false)

  useEffect(() => {
    if (!tapped) return
    const timer = setTimeout(() => setTapped(false), 2600)
    return () => clearTimeout(timer)
  }, [tapped, taps])

  const tilt = (event: React.PointerEvent) => {
    if (event.pointerType !== 'mouse' || !root.current) return
    const box = event.currentTarget.getBoundingClientRect()
    root.current.style.setProperty('--tilt-x', `${(0.5 - (event.clientY - box.top) / box.height) * 7}deg`)
    root.current.style.setProperty('--tilt-y', `${((event.clientX - box.left) / box.width - 0.5) * 9}deg`)
  }
  const settle = () => {
    root.current?.style.removeProperty('--tilt-x')
    root.current?.style.removeProperty('--tilt-y')
  }

  const { palette } = card
  const style: Vars = {
    '--lc-bg': palette.bg, '--lc-base': palette.base, '--lc-ink': palette.ink, '--lc-text': palette.text, '--lc-name': palette.name,
    '--lc-a1': palette.accents[0], '--lc-a2': palette.accents[1], '--lc-a3': palette.accents[2],
  }

  return (
    <div className={cn('lc-root', className)} onPointerMove={playful ? tilt : undefined} onPointerLeave={playful ? settle : undefined}>
      <div ref={root} className="lc" data-scene={card.scene} data-still={still || undefined} data-tapped={tapped || undefined} style={style}>
        <div key={`${card.scene}-${card.scene === 'rings' || card.scene === 'drafts' ? taps : ''}`} className="lc-art" data-enter={card.scene !== firstScene || undefined} role="img"
          aria-label={`${card.headline}${card.hasName ? `, ${card.name}` : ''}. ${card.message}${card.signed ? ` From ${card.signed}.` : ''}`}>
          <Scene card={card} uid={id} />
        </div>
        <span className="lc-grain" />
        {playful && <button type="button" className="lc-tap" aria-label={TAP_LABEL[card.scene]}
          onClick={() => { setTaps(count => count + 1); setTapped(true) }} />}
      </div>
    </div>
  )
}
