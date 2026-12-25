import type { CSSProperties } from 'react'
import LiveCard from '@/components/live-card/LiveCard'
import './pricing.css'

/** Paper and ink, ordered so that neighbours in the fan never look alike. */
const PAPERS: [string, string][] = [
  ['#F7C9CF', '#7A1C3C'], ['#28503F', '#FBF1DF'], ['#FFC93C', '#7A1A10'], ['#2C4FA3', '#FBEBCF'], ['#F8E0C6', '#7C2F1B'],
  ['#C4283F', '#FFEFEA'], ['#CBD6DE', '#2B3A63'], ['#7A4B36', '#FCF3E4'], ['#BFE0DA', '#1C4C4A'], ['#A82C54', '#FFF1E8'],
  ['#F9EBD3', '#23376F'], ['#17324A', '#FBEBC8'], ['#FBE4E1', '#8E1F33'],
]

/** Short ones, so they fit the strip of card that shows. */
const NAMES = [
  'Dad', 'Priya', 'Noah', 'Gran', 'Kenji', 'Lucía', 'Sam', 'Bea', 'Theo', 'Okon',
  'Ana', 'Leo', 'Inga', 'Omar', 'Mum', 'Hugo', 'Yuki', 'Rosa', 'Eli', 'June',
  'Ben', 'Zoë', 'Amir', 'Nan', 'Ivy', 'Raj', 'Clara', 'Finn', 'Mei', 'Otis',
  'Lena', 'Max', 'Joe', 'Tess', 'Ravi', 'Nora', 'Gus', 'Aisha', 'Jack', 'Pia',
  'Luca', 'Wren', 'Dee', 'Marta', 'Cole', 'Suki', 'Abe', 'Fay', 'Nico',
]

interface FanCard { angle: number; lift: number }

/** Two rings for the larger pack: the outer one stands a little further out so its names still show. */
function fanFor(count: number): FanCard[] {
  const front = Math.min(count - 1, 20)
  const back = count - 1 - front
  const cards: FanCard[] = []
  for (let i = 0; i < back; i += 1) cards.push({ angle: -84 + (168 * i) / Math.max(1, back - 1), lift: 48 })
  const inner: FanCard[] = []
  for (let i = 0; i < front; i += 1) {
    const step = Math.floor(i / 2) + 1
    inner.push({ angle: (i % 2 ? -1 : 1) * step * (back ? 6 : 5.4), lift: 0 })
  }
  // The outermost card lies at the bottom, the middle one on top.
  const byAngle = (a: FanCard, b: FanCard) => Math.abs(b.angle) - Math.abs(a.angle)
  return [...cards.sort(byAngle), ...inner.sort(byAngle)]
}

interface PackFanProps {
  count: number
  /** The card on top, drawn in full. */
  cardType: string
  name: string
}

/** A pack drawn card by card: twenty means twenty, and each one is for somebody. */
export default function PackFan({ count, cardType, name }: PackFanProps) {
  const cards = fanFor(count)
  const reach = count > 21 ? 200 : count > 1 ? 146 : 56
  const top = count > 21 ? 192 : 144
  const width = reach * 2
  const height = top + 48
  return (
    <div className="pk-fan" style={{ '--w': width, '--h': height } as CSSProperties} aria-hidden>
      {cards.length > 0 && (
        <svg viewBox={`0 0 ${width} ${height}`}>
          {cards.map(({ angle, lift }, index) => {
            const [paper, ink] = PAPERS[(index * 5) % PAPERS.length]
            const middle = Math.abs(angle) < 1
            const left = angle < 0
            return (
              <g key={index} className="pk-card" style={{ '--a': `${angle}deg`, '--l': `${-lift}px`, transformOrigin: `${reach}px ${top}px` } as CSSProperties}>
                <rect x={reach - 50} y={top - 140} width="100" height="140" rx="4.5" fill={paper} />
                <text
                  fill={ink}
                  textAnchor={middle ? 'middle' : left ? 'end' : 'start'}
                  transform={middle ? `translate(${reach} ${top - 119})` : `translate(${reach + (left ? -38.5 : 38.5)} ${top - 134}) rotate(${left ? -90 : 90})`}
                >
                  {NAMES[index % NAMES.length]}
                </text>
              </g>
            )
          })}
        </svg>
      )}
      <div className="pk-top" style={{ left: `${((reach - 50) / width) * 100}%`, top: `${((top - 140) / height) * 100}%`, width: `${(100 / width) * 100}%` }}>
        <LiveCard id={`pack-${count}`} still cardType={cardType} recipientName={name} />
      </div>
    </div>
  )
}
