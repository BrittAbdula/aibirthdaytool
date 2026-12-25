import { z } from 'zod'
import { trackMonetizationEvent } from './monetization-client'

export const CARD_EVENTS = [
  'generator_started', 'occasion_selected', 'emotion_selected', 'personal_detail_added',
  'generation_submitted', 'generation_completed', 'result_viewed', 'link_created',
  'share_sheet_opened', 'share_link_copied', 'whatsapp_clicked', 'recipient_opened',
  'surprise_revealed', 'reply_started', 'reply_completed', 'remix_started', 'remix_completed',
] as const

const id = z.string().regex(/^[\w-]{1,80}$/)
export const cardEventData = z.object({
  sessionId: z.string().uuid(),
  cardId: id.optional(),
  shareId: id.optional(),
  fromShareId: id.optional(),
  entry: z.enum(['generator', 'quick', 'editor', 'recipient', 'reply', 'remix']).optional(),
  writingMode: z.enum(['write', 'exact', 'polish']).optional(),
  format: z.enum(['html', 'svg', 'image', 'video']).optional(),
  goal: z.enum(['fun', 'loved', 'miss', 'surprise', 'heard', 'repair', 'comfort']).optional(),
  occasion: z.enum(['birthday', 'sorry', 'love', 'anniversary', 'thankyou', 'thinking', 'other']).optional(),
})

export function trackCard(eventType: typeof CARD_EVENTS[number], fields: Omit<z.input<typeof cardEventData>, 'sessionId'>) {
  try {
    let sessionId = sessionStorage.getItem('mtc_session')
    if (!sessionId) {
      sessionId = crypto.randomUUID()
      sessionStorage.setItem('mtc_session', sessionId)
    }
    const fromShareId = sessionStorage.getItem('mtc_source') || undefined
    const metadata = cardEventData.parse({ sessionId, fromShareId, ...fields })
    trackMonetizationEvent({ eventType, metadata })
  } catch { /* Storage and attribution are optional. */ }
}

export function trackSource(shareId: string) {
  try {
    sessionStorage.setItem('mtc_source', shareId)
    document.cookie = `mtc_ref=${encodeURIComponent(shareId)};path=/;max-age=2592000;samesite=lax`
  } catch { /* Continue without attribution. */ }
}
