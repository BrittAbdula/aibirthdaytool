'use client'

import { useEffect, useRef, useState } from 'react'
import { parseInteractiveCard } from '@/lib/interactive-card/document'
import { renderInteractiveCard } from '@/lib/interactive-card/render'
import { trackCard } from '@/lib/card-events'
import { cn } from '@/lib/utils'
import { recordUserAction, type UserActionType } from '@/lib/action'

interface InteractiveCardProps {
  src?: string
  content?: string
  title?: string
  still?: boolean
  className?: string
  /** Only recipient pages supply this; previews never write analytics. */
  trackingShareId?: string
  trackingCardId?: string
  onInteraction?: (event: 'ready' | 'reveal' | 'replay') => void
  onDismiss?: () => void
}

export default function InteractiveCard({ src, content, title = 'Interactive greeting card', still = false, className, trackingCardId, trackingShareId, onInteraction, onDismiss }: InteractiveCardProps) {
  const wrapper = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [scale, setScale] = useState(1)
  const document = parseInteractiveCard(content)
  useEffect(() => {
    if (still || (!trackingCardId && !onInteraction)) return
    const recorded = new Set<string>()
    const track = (action: UserActionType) => {
      if (!trackingCardId) return
      if (recorded.has(action)) return
      recorded.add(action)
      const key = `mtc_${trackingShareId || trackingCardId}_${action}`
      try {
        if (sessionStorage.getItem(key)) return
        sessionStorage.setItem(key, '1')
      } catch { /* Storage is optional in private browsing. */ }
      if (trackingShareId && action === 'interactive_reveal') {
        trackCard('surprise_revealed', { shareId: trackingShareId, entry: 'recipient', format: 'html' })
      }
      recordUserAction(trackingCardId, action).catch(() => {})
    }
    const receive = (event: MessageEvent) => {
      // Sandboxed documents have an opaque origin; verify the exact source window.
      if (event.source !== frame.current?.contentWindow || event.data?.type !== 'mewtru-interactive') return
      if (event.data.event === 'dismiss') { onDismiss?.(); return }
      const actions: Record<string, UserActionType> = { ready: 'interactive_ready', reveal: 'interactive_reveal', replay: 'interactive_replay' }
      const action = Object.hasOwn(actions, event.data.event) ? actions[event.data.event] : undefined
      if (!action) return
      onInteraction?.(event.data.event)
      track(action)
      if (Array.isArray(event.data.corrections)) {
        if (event.data.corrections.includes('contrast')) track('interactive_contrast_repaired')
        if (event.data.corrections.includes('layout')) track('interactive_layout_repaired')
      }
    }
    window.addEventListener('message', receive)
    // Also request readiness if the iframe loaded before React attached the listener.
    frame.current?.contentWindow?.postMessage('mewtru-interactive-ready', '*')
    return () => window.removeEventListener('message', receive)
  }, [still, trackingCardId, trackingShareId, src, content, onInteraction, onDismiss])
  useEffect(() => {
    if (!still || !wrapper.current) return
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / 360))
    observer.observe(wrapper.current)
    return () => observer.disconnect()
  }, [still])
  if (content && !document) return <p className="p-6 text-sm text-[#5c4a50]">Add a greeting and a surprise to preview your card.</p>
  const url = src ? `${src}${src.includes('?') ? '&' : '?'}still=${still ? '1' : '0'}` : undefined
  return (
    <div ref={wrapper} className={cn('relative w-full overflow-hidden', still ? 'aspect-[9/16] pointer-events-none' : 'h-[640px] max-h-[85svh]', className)}>
      <iframe
        ref={frame}
        onLoad={() => { if ((trackingCardId || onInteraction) && !still) frame.current?.contentWindow?.postMessage('mewtru-interactive-ready', '*') }}
        title={title}
        src={document ? undefined : url}
        srcDoc={document ? renderInteractiveCard(document, still) : undefined}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        loading={still ? 'lazy' : 'eager'}
        tabIndex={still ? -1 : 0}
        aria-hidden={still || undefined}
        className="block border-0"
        style={still ? { width: 360, height: 640, transform: `scale(${scale})`, transformOrigin: 'top left' } : { width: '100%', height: '100%' }}
      />
    </div>
  )
}
