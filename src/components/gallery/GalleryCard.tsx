'use client'

import { Heart, Play } from 'lucide-react'
import { CardPicture, isVideoUrl } from '@/components/CardPicture'
import type { Card } from '@/lib/cards'
import { buildCardPreviewAlt, buildCardPreviewTitle, forRecipient, getSeoCardTypeLabel } from '@/lib/seo'
import { cn } from '@/lib/utils'
import './gallery.css'

/**
 * Cards stand on the shelves of a card shop. Every place on a shelf has the same
 * size and keeps it before the picture loads, so appending cards never shifts the
 * rows; the card itself keeps its own proportions.
 */
export const GALLERY_GRID_CLASS = 'shelf'

interface GalleryCardProps {
  card: Card
  priority?: boolean
  liked: boolean
  likeCount: number
  /** Leaves out what every card on the page already has in common. */
  hideType?: boolean
  hideRecipient?: boolean
  onToggleLike: (cardId: string) => void
  onOpen: (card: Card) => void
}

export function GalleryCard({ card, priority, liked, likeCount, hideType, hideRecipient, onToggleLike, onOpen }: GalleryCardProps) {
  const type = getSeoCardTypeLabel(card.cardType)
  const recipient = hideRecipient ? '' : forRecipient(card.relationship)

  return (
    <article className="shelf-place">
      <button type="button" className="shelf-card" onClick={() => onOpen(card)}
        aria-label={`Preview: ${buildCardPreviewTitle(card.cardType, card.relationship)}`}>
        {card.r2Url
          ? <CardPicture src={card.r2Url} alt={buildCardPreviewAlt(card.cardType, card.relationship)} align="bottom" priority={priority} />
          : <span className="card-missing">Preview unavailable</span>}
      </button>
      <span className="shelf-ledge" aria-hidden />
      <div className="shelf-label">
        <p>
          <strong className="first-letter:uppercase">{hideType && recipient ? recipient : type}</strong>
          {!hideType && recipient && <span>{recipient}</span>}
          {(card.premium || isVideoUrl(card.r2Url)) && (
            <span className="shelf-tags">
              {isVideoUrl(card.r2Url) && <><Play size={11} className="fill-current" aria-hidden /> Video</>}
              {card.premium && <b>Pro</b>}
            </span>
          )}
        </p>
        <button type="button" onClick={() => onToggleLike(card.id)} aria-pressed={liked}
          aria-label={liked ? 'Remove like' : 'Like this card'} className="shelf-like">
          <Heart className={cn('h-4 w-4', liked && 'fill-current')} aria-hidden />
          {likeCount > 0 && <span>{likeCount}</span>}
        </button>
      </div>
    </article>
  )
}

export function GallerySkeletonCard() {
  return (
    <div className="shelf-place" aria-hidden>
      <div className="shelf-card"><div className="shelf-blank" /></div>
      <span className="shelf-ledge" />
      <div className="shelf-label"><i /></div>
    </div>
  )
}
