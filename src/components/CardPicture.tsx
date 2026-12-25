'use client'

import { useCallback, useState, type CSSProperties } from 'react'
import InteractiveCard from '@/components/InteractiveCard'
import { isInteractiveCardUrl } from '@/lib/interactive-card/document'
import { cn } from '@/lib/utils'
import './card-picture.css'

export function isVideoUrl(url?: string | null) {
  if (!url) return false
  const lowered = url.toLowerCase()
  return ['.mp4', '.mov', '.webm', '.ogg'].some((extension) => lowered.includes(extension))
}

interface CardPictureProps {
  src: string
  alt: string
  /** Cards on a shelf stand on its edge; anywhere else they sit in the middle. */
  align?: 'center' | 'bottom'
  priority?: boolean
  /** Shows video controls. */
  controls?: boolean
  className?: string
}

/**
 * A card at its own proportions, as large as the box around it allows. The box
 * never changes size, so nothing on the page moves when the picture arrives.
 */
export function CardPicture({ src, alt, align = 'center', priority, controls, className }: CardPictureProps) {
  const interactive = isInteractiveCardUrl(src)
  const video = isVideoUrl(src)
  const [ratio, setRatio] = useState(interactive ? 9 / 16 : 0)
  const [failed, setFailed] = useState(false)
  const measure = (width: number, height: number) => { if (width && height) setRatio(width / height) }
  // Server-rendered pictures can finish loading before React attaches onLoad.
  const picture = useCallback((node: HTMLImageElement | null) => {
    if (!node?.complete) return
    if (node.naturalWidth) measure(node.naturalWidth, node.naturalHeight)
    else setFailed(true)
  }, [])

  return (
    <div className={cn('card-box', className)} data-align={align}>
      <div data-card-face className="card-face" data-ready={ratio > 0 || undefined} data-interactive={interactive || undefined} data-eager={priority || undefined} style={{ '--ratio': ratio || 5 / 7 } as CSSProperties}>
        {failed ? <p className="card-missing">Preview unavailable</p>
          : interactive ? <InteractiveCard src={src} title={alt} still />
          : video ? (
            <video src={src} aria-label={alt} controls={controls} muted loop playsInline autoPlay preload={priority ? 'auto' : 'metadata'}
              ref={node => { if (node?.videoWidth) measure(node.videoWidth, node.videoHeight) }}
              onLoadedMetadata={event => measure(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
              onError={() => setFailed(true)} />
          ) : (
            /* Card images come from several storage hosts, so next/image is not used here. */
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={picture} src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding={priority ? 'sync' : 'async'}
              onLoad={event => measure(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
              onError={() => setFailed(true)} />
          )}
      </div>
    </div>
  )
}
