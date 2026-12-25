import { INTERACTIVE_CARD_KIND, type InteractiveCardDocument } from './interactive-card/document'
import { occasionGroup } from './card-intent'

export const quickCards = {
  birthday: {
    label: 'Birthday', style: 'bold-poster', title: 'Happy birthday',
    opening: 'I tried to fit everything I love about you onto this card.',
    reveal: 'I’m going to need a lot more paper.',
  },
  love: {
    label: 'Love', style: 'pink-script', title: 'For you',
    opening: 'I could write about all our big moments.',
    reveal: 'But it’s the ordinary Tuesdays with you I want more of.',
  },
  sorry: {
    label: 'Sorry', style: 'vellum', title: 'I’m sorry',
    opening: 'I should have listened. I’m sorry I hurt you.',
    reveal: 'Take the time you need. I’ll listen when you’re ready.',
  },
  thankyou: {
    label: 'Thank you', style: 'grove', title: 'Thank you',
    opening: 'You made a little space in your day for me.',
    reveal: 'And it changed the whole shape of mine.',
  },
  thinking: {
    label: 'Thinking of you', style: 'retro-zine', title: 'Thinking of you',
    opening: 'I wanted to send a little sign that you’re on my mind.',
    reveal: 'No need to reply. Just know I’m here.',
  },
}

export type QuickType = keyof typeof quickCards
export function quickType(type: string): QuickType {
  if (Object.hasOwn(quickCards, type)) return type as QuickType
  const group = occasionGroup(type)
  if (group === 'anniversary') return 'love'
  if (group === 'other') return 'thinking'
  return group
}

export function quickDocument(type: QuickType, recipient = '', sender = '',
  opening = quickCards[type].opening, reveal = quickCards[type].reveal): InteractiveCardDocument {
  const preset = quickCards[type]
  return {
    kind: INTERACTIVE_CARD_KIND, style: preset.style,
    headline: recipient.trim() ? preset.title + ', ' + recipient.trim() : preset.title,
    lines: [opening.trim()], closing: sender.trim(), reveal: reveal.trim(),
    hint: type === 'love' ? 'Hold the envelope or tap here' : 'Tap for one more line',
    replay: 'Replay', language: 'en',
  }
}
