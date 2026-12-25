import type { CSSProperties, ReactNode } from 'react'
import { handWidth, stationeryFor } from '@/lib/envelope'
import './my-cards.css'

interface MailEnvelopeProps {
  cardType: string
  /** Written on the front. */
  name: string
  /** Up to three cards standing in the envelope, the newest first. */
  cards: ReactNode[]
  reply?: string
}

/** The envelope the recipient got, seen from the sender's side: whose it is, what went in, what came back. */
export default function MailEnvelope({ cardType, name, cards, reply }: MailEnvelopeProps) {
  const kit = stationeryFor(cardType)
  const style = {
    '--paper': kit.paper, '--ink': kit.ink, '--liner': kit.liner, '--stamp': kit.wax,
    '--name': `${Math.min(17, 82 / Math.max(1, handWidth(name))).toFixed(1)}cqw`,
  } as CSSProperties
  return (
    <span className="mail" style={style} data-reply={reply ? '' : undefined}>
      <span className="mail-flap" />
      <span className="mail-cards">
        {cards.slice(0, 3).map((card, index) => <span key={index} className="mail-card">{card}</span>).reverse()}
      </span>
      <span className="mail-front">
        <i />
        <b>{name}</b>
      </span>
      {reply && <span className="mail-reply">{reply}</span>}
    </span>
  )
}
