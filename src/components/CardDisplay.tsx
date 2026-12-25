'use client'

import InteractiveCard from './InteractiveCard'
import { CardPicture } from './CardPicture'
import Envelope from './recipient/Envelope'
import { isInteractiveCardUrl, parseInteractiveCard } from '@/lib/interactive-card/document'

interface CardDisplayProps {
  card: {
    cardId?: string
    cardType: string
    r2Url?: string
    svgContent?: string
  }
  recipientName?: string | null
}

/** Lets a sender rehearse the opening inside a dialog. The recipient's page is RecipientStage. */
export default function CardDisplay({ card, recipientName }: CardDisplayProps) {
  if (isInteractiveCardUrl(card.r2Url) || parseInteractiveCard(card.svgContent)) {
    return <InteractiveCard src={card.r2Url} content={card.svgContent} />
  }
  const src = card.svgContent ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(card.svgContent)}` : card.r2Url
  if (!src) return null
  return (
    <div className="w-full [--stage-h:min(58svh,520px)]">
      <Envelope cardType={card.cardType} recipientName={recipientName}>
        <div className="h-[min(50svh,470px)] w-full"><CardPicture src={src} alt={`${card.cardType} card`} controls priority /></div>
      </Envelope>
    </div>
  )
}
