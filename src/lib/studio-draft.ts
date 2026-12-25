/** Hands what someone typed on another page to the generator, without putting names in a URL. */
const KEY = 'mewtrucard.studioDraft'
const MAX_AGE_MS = 5 * 60 * 1000

/** Known when the card is for somebody the sender has written to before. */
export interface StudioDraftDetails {
  relationship?: string | null
  signed?: string | null
}

export function saveStudioDraft(recipientName: string, { relationship, signed }: StudioDraftDetails = {}) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({
      recipientName: recipientName.trim().slice(0, 60),
      ...(relationship ? { relationship: relationship.trim().slice(0, 60) } : {}),
      ...(signed ? { signed: signed.trim().slice(0, 60) } : {}),
      createdAt: Date.now(),
    }))
  } catch { /* Storage is optional in private browsing. */ }
}

/** Saved cards hold "friend", "Friend" or "best_friend"; the generator's choices are written "Best Friend". */
const asChoice = (value: string) => value.split(/[-_\s]+/).filter(Boolean).map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ')

/** Uses the generator's own field names, so the result can be spread into its form. */
export function readStudioDraft(): { recipientName?: string; to?: string; relationship?: string; signed?: string; senderName?: string } {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (typeof draft?.recipientName !== 'string' || !draft.recipientName) return {}
    if (typeof draft.createdAt !== 'number' || Date.now() - draft.createdAt > MAX_AGE_MS) return {}
    const relationship = typeof draft.relationship === 'string' ? asChoice(draft.relationship) : ''
    return {
      recipientName: draft.recipientName,
      ...(relationship ? { to: relationship, relationship } : {}),
      ...(typeof draft.signed === 'string' && draft.signed ? { signed: draft.signed, senderName: draft.signed } : {}),
    }
  } catch {
    return {}
  }
}
