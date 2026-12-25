import { getSeoCardTypeLabel } from '@/lib/seo'
import type { ApiLogEntry, EditedCardEntry, RecipientRelationship } from '@/app/my-cards/types'

/** One person in the address book. The same string selects them and names them in the delete form. */
export function personKey(relationship: string | null | undefined, recipientName: string | null | undefined): string {
  return `${relationship ?? ''}::${recipientName ?? ''}`
}

/** Reads the delete form. A name may hold a comma or a colon, so each person arrives in a field of their own. */
export function parsePeople(values: unknown[]): { relationship: string; recipientName: string }[] {
  return values.flatMap(value => {
    if (typeof value !== 'string') return []
    const cut = value.indexOf('::')
    const relationship = value.slice(0, Math.max(0, cut))
    const recipientName = value.slice(cut + 2)
    return cut > 0 && recipientName ? [{ relationship, recipientName }] : []
  })
}

interface PersonRow {
  relationship: string | null
  recipientName: string | null
  senderName: string | null
  createdAt: Date
}

/** Everybody a card was made for, the most recent first. */
export function groupPeople(rows: PersonRow[]): RecipientRelationship[] {
  const people = new Map<string, RecipientRelationship>()
  for (const { relationship, recipientName, senderName, createdAt } of rows) {
    if (!relationship || !recipientName) continue
    const key = personKey(relationship, recipientName)
    const person = people.get(key)
    if (!person) {
      people.set(key, { relationship, recipientName, senderName, lastSentDate: createdAt, cardCount: 1 })
      continue
    }
    person.cardCount += 1
    if (createdAt > person.lastSentDate) {
      person.lastSentDate = createdAt
      person.senderName = senderName
    }
  }
  return Array.from(people.values()).sort((a, b) => b.lastSentDate.getTime() - a.lastSentDate.getTime())
}

/** The picture of a card; older ones were kept as markup and never uploaded. */
export function cardSource({ r2Url, responseContent }: Pick<ApiLogEntry, 'r2Url' | 'responseContent'>): string {
  if (r2Url) return r2Url
  return responseContent?.trimStart().startsWith('<') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(responseContent)}` : ''
}

export function sharePath(card: Pick<EditedCardEntry, 'id' | 'customUrl'>): string {
  return `/to/${encodeURIComponent(card.customUrl || card.id)}/`
}

const PROPER_NAMES = new Set(['christmas', 'easter', 'valentine', 'newyear', 'eidmubarak', 'mothersday', 'womensday'])

/** The occasion inside a sentence: "your birthday card", but "your Christmas card". */
export function occasionWord(cardType: string | null | undefined): string {
  const label = getSeoCardTypeLabel(cardType)
  return PROPER_NAMES.has((cardType || '').toLowerCase()) ? label : label.toLowerCase()
}

/** "Dec 3", with the year once it is over. UTC, so the server and the browser print the same day. */
export function cardDate(date: Date, now = new Date()): string {
  const thisYear = date.getUTCFullYear() === now.getUTCFullYear()
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(thisYear ? {} : { year: 'numeric' }) }).format(date)
}

const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`

/** What happened to the cards, in a sentence. Links opened before opens were recorded are not counted as unopened. */
export function mailSummary(people: number, cards: Pick<EditedCardEntry, 'opened' | 'reply'>[]): string {
  const replies = cards.filter(card => card.reply).length
  const opened = cards.filter(card => card.opened || card.reply).length
  if (!people && !opened) return 'Everything you make is kept here, along with the replies that come back.'
  const news = opened ? `${count(opened, 'link has', 'links have')} been opened${replies ? `, and ${count(replies, 'reply', 'replies')} came back` : ''}.` : ''
  return [people ? `You’ve made cards for ${count(people, 'person', 'people')}.` : '', news].filter(Boolean).join(' ')
}
