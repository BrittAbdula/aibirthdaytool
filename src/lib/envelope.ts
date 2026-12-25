import { sceneFor, type LiveScene } from './live-card'

/**
 * The stationery a card arrives in. One set per live-card scene, so the envelope,
 * its stamp and the reply it suggests all belong to the same occasion.
 */
export interface Stationery {
  /** The surface the envelope lies on. Always light: dark text sits on it. */
  desk: string
  /** Envelope paper, and the ink the name is written in. */
  paper: string
  ink: string
  /** The lining, printed with the recipient's name. */
  liner: string
  linerInk: string
  /** Sealing wax, and the initial pressed into it. */
  wax: string
  waxInk: string
  /** Buttons and links on the desk. Carries white text. */
  accent: string
  confetti: string[]
}

export const STATIONERY: Record<LiveScene, Stationery> = {
  candles: { desk: '#F9E6E4', paper: '#A82C54', ink: '#FFF1E8', liner: '#FFEBD3', linerInk: '#D9496F', wax: '#E3AE2E', waxInk: '#5E3B05', accent: '#A82C54', confetti: ['#E0A21B', '#FFF7EF', '#3F6F8F', '#A82C54'] },
  heart: { desk: '#FBE6E2', paper: '#C4283F', ink: '#FFEFEA', liner: '#FFE3DE', linerInk: '#D8485C', wax: '#F2C9BD', waxInk: '#7A1A2B', accent: '#B0223A', confetti: ['#C4283F', '#F2B7AE', '#E9A24B', '#FFF1EC'] },
  drafts: { desk: '#EEF0EA', paper: '#CBD6DE', ink: '#2B3A63', liner: '#F8F3E4', linerInk: '#94A5BF', wax: '#2B3A63', waxInk: '#E4EAF3', accent: '#2B3A63', confetti: [] },
  garden: { desk: '#EFEBD9', paper: '#28503F', ink: '#FBF1DF', liner: '#F8E0C6', linerInk: '#CE5533', wax: '#B93F20', waxInk: '#FFF1E2', accent: '#28503F', confetti: ['#D9502F', '#E7A327', '#F4F0E4', '#28503F'] },
  bunting: { desk: '#E4E9F3', paper: '#2C4FA3', ink: '#FBEBCF', liner: '#F9EBD3', linerInk: '#D9643F', wax: '#F0B83B', waxInk: '#5C3D04', accent: '#2C4FA3', confetti: ['#F6C141', '#F9EBD3', '#F08A6B', '#2C4FA3'] },
  mug: { desk: '#F1E8DA', paper: '#7A4B36', ink: '#FCF3E4', liner: '#F6EBD6', linerInk: '#B65C38', wax: '#6F8F7A', waxInk: '#101D15', accent: '#7A4B36', confetti: [] },
  rings: { desk: '#F3E9D8', paper: '#6B2E1D', ink: '#F9E8CC', liner: '#F4E6CF', linerInk: '#B4602F', wax: '#D79A55', waxInk: '#4A1D10', accent: '#6B2E1D', confetti: ['#D79A55', '#F4E6CF', '#B4602F', '#FFF9EE'] },
  lights: { desk: '#E3E9EC', paper: '#17324A', ink: '#FBEBC8', liner: '#F3F1EA', linerInk: '#B9702B', wax: '#E8A93A', waxInk: '#4A2F05', accent: '#17324A', confetti: ['#FFC94D', '#FF8A5C', '#8FD1B8', '#F3F1EA'] },
}

export function stationeryFor(cardType: string): Stationery {
  return STATIONERY[sceneFor(cardType)]
}

/** An apology or a hard day is opened in the reader's own time: no countdown, no confetti. */
export function isQuiet(cardType: string): boolean {
  const scene = sceneFor(cardType)
  return scene === 'drafts' || scene === 'mug'
}

/** Rough advance width in em for the handwriting face; full-width scripts take a whole em. */
export function handWidth(value: string): number {
  return Array.from(value).reduce((sum, letter) => sum + (letter.codePointAt(0)! > 0x2e7f ? 1 : 0.46), 0)
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

export function postmark(date: Date | null | undefined): string {
  return date ? `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}` : ''
}

/** Skips our "June," when the sender already wrote their own greeting, and the same for the sign-off. */
export function letterParts(message: string, recipientName?: string | null, senderName?: string | null) {
  const body = message.trim()
  const name = recipientName?.trim() || ''
  const sender = senderName?.trim() || ''
  const opening = body.slice(0, 40).toLowerCase()
  const greeted = /^(dear|hey|hi|hello|to|my)\b/.test(opening) || (!!name && opening.includes(name.toLowerCase()))
  const signedOff = !!sender && body.slice(-(sender.length + 12)).toLowerCase().includes(sender.toLowerCase())
  return { greeting: name && !greeted ? `${name},` : '', body, signature: sender && !signedOff ? sender : '' }
}
