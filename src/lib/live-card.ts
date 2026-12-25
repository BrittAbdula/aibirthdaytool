import { occasionGroup, starters } from './card-intent'

/**
 * The live card: a sketch that draws itself from whatever the sender has typed
 * so far. The recipient's name is the artwork — every letter lights a candle,
 * grows a flower or hangs a flag — so the first keystroke already feels personal.
 *
 * Everything here is pure, so the same brief always draws the same card.
 */
export type LiveScene = 'candles' | 'heart' | 'drafts' | 'garden' | 'bunting' | 'mug' | 'rings' | 'lights'

export interface LivePalette {
  /** Card stock. */
  bg: string
  /** The solid the message sits on: cake, soil, table, snow. */
  base: string
  /** Text on `bg`. */
  ink: string
  /** Text on `base`. */
  text: string
  /** The name itself. */
  name: string
  accents: [string, string, string]
}

export interface LiveCardInput {
  cardType: string
  recipientName?: unknown
  signed?: unknown
  message?: unknown
  sharedMemory?: unknown
  goal?: unknown
  age?: unknown
  yearsTogether?: unknown
}

export interface LiveCardModel {
  scene: LiveScene
  palette: LivePalette
  headline: string
  /** What the artwork spells. Falls back to a placeholder word. */
  name: string
  hasName: boolean
  /** One entry per drawn letter; a single entry when the script must not be split. */
  units: string[]
  /** How many candles / flowers / flags to draw. */
  count: number
  message: string
  hasMessage: boolean
  signed: string
  rings: number
}

const SCENE_BY_TYPE: Record<string, LiveScene> = {
  birthday: 'candles',
  love: 'heart',
  valentine: 'heart',
  anniversary: 'rings',
  wedding: 'rings',
  sorry: 'drafts',
  thankyou: 'garden',
  'thank-you': 'garden',
  mothersday: 'garden',
  womensday: 'garden',
  easter: 'garden',
  teacher: 'garden',
  congratulations: 'bunting',
  graduation: 'bunting',
  baby: 'bunting',
  goodluck: 'bunting',
  'get-well': 'mug',
  getwell: 'mug',
  thinking: 'mug',
  sympathy: 'mug',
  goodmorning: 'mug',
  goodnight: 'lights',
  holiday: 'lights',
  christmas: 'lights',
  newyear: 'lights',
  chinesenewyear: 'lights',
}

const HEADLINES: Record<string, string> = {
  birthday: 'Happy birthday',
  love: 'All my love',
  valentine: 'Be my Valentine',
  anniversary: 'Happy anniversary',
  wedding: 'Here’s to you both',
  sorry: 'I’m sorry',
  thankyou: 'Thank you',
  'thank-you': 'Thank you',
  mothersday: 'Happy Mother’s Day',
  womensday: 'Happy Women’s Day',
  easter: 'Happy Easter',
  teacher: 'Thank you, teacher',
  congratulations: 'You did it',
  graduation: 'You did it',
  baby: 'Hello, little one',
  goodluck: 'Good luck',
  'get-well': 'Get well soon',
  getwell: 'Get well soon',
  thinking: 'Thinking of you',
  sympathy: 'I’m here',
  goodmorning: 'Good morning',
  goodnight: 'Good night',
  holiday: 'Happy holidays',
  christmas: 'Merry Christmas',
  newyear: 'Happy new year',
  chinesenewyear: 'Happy new year',
  eidmubarak: 'Eid Mubarak',
}

type Mood = 'warm' | 'fun' | 'miss' | 'surprise'

/** Every pairing of text and ground here is checked at 4.5:1 in live-card.test.ts. */
export const LIVE_PALETTES: Record<LiveScene, Record<Mood, LivePalette>> = {
  candles: {
    warm: { bg: '#F7C9CF', base: '#A82C54', ink: '#7A1C3C', text: '#FFF4EC', name: '#A82C54', accents: ['#E0A21B', '#FFF7EF', '#3F6F8F'] },
    fun: { bg: '#FFC93C', base: '#D93A26', ink: '#7A1A10', text: '#FFFFFF', name: '#D93A26', accents: ['#1F5FBF', '#FFF7EF', '#0E8A6A'] },
    miss: { bg: '#23345C', base: '#F2D9C2', ink: '#FBE6D2', text: '#23345C', name: '#F5B48A', accents: ['#F5B48A', '#FBE6D2', '#8FB4D9'] },
    surprise: { bg: '#171C2C', base: '#E9B93F', ink: '#F6DC97', text: '#171C2C', name: '#E9B93F', accents: ['#E4577E', '#F7EBD0', '#5FB6A8'] },
  },
  heart: {
    warm: { bg: '#FBE4E1', base: '#FBE4E1', ink: '#8E1F33', text: '#6E1B2C', name: '#FFDCD8', accents: ['#C4283F', '#E9A24B', '#8E1F33'] },
    fun: { bg: '#FFD9A8', base: '#FFD9A8', ink: '#8C2A12', text: '#6F2412', name: '#FFE9D2', accents: ['#E0452B', '#1F6F8B', '#8C2A12'] },
    miss: { bg: '#1D2646', base: '#1D2646', ink: '#F6CFC8', text: '#F6E3DC', name: '#3A1626', accents: ['#EE9A94', '#F3D08B', '#F6CFC8'] },
    surprise: { bg: '#F1E3C6', base: '#F1E3C6', ink: '#23222F', text: '#23222F', name: '#F1E3C6', accents: ['#23222F', '#D8472F', '#A8781C'] },
  },
  drafts: {
    warm: { bg: '#F8F3E4', base: '#F8F3E4', ink: '#2B3A63', text: '#2B3A63', name: '#2B3A63', accents: ['#D98A8A', '#B9C7DE', '#B8472F'] },
    fun: { bg: '#F8F3E4', base: '#F8F3E4', ink: '#2B3A63', text: '#2B3A63', name: '#2B3A63', accents: ['#D98A8A', '#B9C7DE', '#B8472F'] },
    miss: { bg: '#E9EFE6', base: '#E9EFE6', ink: '#2C4638', text: '#2C4638', name: '#2C4638', accents: ['#D59B84', '#B7CBB9', '#A3522F'] },
    surprise: { bg: '#E8EEF5', base: '#E8EEF5', ink: '#243B5C', text: '#243B5C', name: '#243B5C', accents: ['#D98A8A', '#B4C6DD', '#A8452F'] },
  },
  garden: {
    warm: { bg: '#F8E0C6', base: '#28503F', ink: '#7C2F1B', text: '#FBF1DF', name: '#28503F', accents: ['#D9502F', '#E7A327', '#F4F0E4'] },
    fun: { bg: '#FFD75A', base: '#17634F', ink: '#7A2412', text: '#FFFDF2', name: '#17634F', accents: ['#E8452E', '#FFFFFF', '#E46A9B'] },
    miss: { bg: '#C7D9EA', base: '#2E4A5E', ink: '#23405A', text: '#F3F7F8', name: '#2E4A5E', accents: ['#F1F4EC', '#6C7FC4', '#E59B8B'] },
    surprise: { bg: '#1C3A33', base: '#F0DFB9', ink: '#F0DFB9', text: '#1C3A33', name: '#F0DFB9', accents: ['#EF7F5F', '#F2BE4A', '#EFE9DA'] },
  },
  bunting: {
    warm: { bg: '#2C4FA3', base: '#F9EBD3', ink: '#FBEBCF', text: '#23376F', name: '#23376F', accents: ['#F6C141', '#F9EBD3', '#F08A6B'] },
    fun: { bg: '#C4371F', base: '#FFF0D4', ink: '#FFF6E6', text: '#7A1F12', name: '#7A1F12', accents: ['#FFC93C', '#FFF0D4', '#8FD0C4'] },
    miss: { bg: '#3E5C5A', base: '#F1E7D3', ink: '#F5EBD6', text: '#2B4442', name: '#2B4442', accents: ['#E8B98A', '#F1E7D3', '#A9C9BE'] },
    surprise: { bg: '#191D2B', base: '#EFBF3E', ink: '#F7DE9A', text: '#191D2B', name: '#191D2B', accents: ['#EFBF3E', '#F4E8CB', '#EE7E98'] },
  },
  mug: {
    warm: { bg: '#EBDCC5', base: '#7A4B36', ink: '#5B3325', text: '#FCF3E4', name: '#FCF3E4', accents: ['#C0552F', '#F6EBD6', '#7E9B86'] },
    fun: { bg: '#BFE0DA', base: '#1F5D5B', ink: '#1C4C4A', text: '#F4FBF7', name: '#FFF6E8', accents: ['#C7482C', '#F6EBD6', '#EFB63E'] },
    miss: { bg: '#2B3654', base: '#EAD9C0', ink: '#F2E2CB', text: '#2B3654', name: '#FFF4E6', accents: ['#A85238', '#F6EBD6', '#8FA8CF'] },
    surprise: { bg: '#F4D9A6', base: '#3A2F4F', ink: '#3A2F4F', text: '#FBEFD9', name: '#FBEFD9', accents: ['#5A4A7C', '#FBEFD9', '#D9672F'] },
  },
  rings: {
    warm: { bg: '#F4E6CF', base: '#F4E6CF', ink: '#6B2E1D', text: '#5A2A1C', name: '#6B2E1D', accents: ['#B4602F', '#D79A55', '#6B2E1D'] },
    fun: { bg: '#F9D3C2', base: '#F9D3C2', ink: '#7D2231', text: '#6A1E2B', name: '#7D2231', accents: ['#C73E4A', '#F0A13C', '#7D2231'] },
    miss: { bg: '#22334B', base: '#22334B', ink: '#F0D9B5', text: '#F3E6D0', name: '#F0D9B5', accents: ['#D9A25F', '#8FA9C6', '#F0D9B5'] },
    surprise: { bg: '#1D2A26', base: '#1D2A26', ink: '#EBC46A', text: '#F2E7CC', name: '#EBC46A', accents: ['#EBC46A', '#7FA593', '#F2E7CC'] },
  },
  lights: {
    warm: { bg: '#17324A', base: '#F3F1EA', ink: '#FBEBC8', text: '#17324A', name: '#3A2412', accents: ['#FFC94D', '#FF8A5C', '#8FD1B8'] },
    fun: { bg: '#A3262E', base: '#FFF6E6', ink: '#FFEFD2', text: '#7C1A21', name: '#4A2208', accents: ['#FFD25C', '#9FDBC0', '#FFB089'] },
    miss: { bg: '#2A2750', base: '#EFE9F2', ink: '#F1E4F3', text: '#2A2750', name: '#33205A', accents: ['#FFD98A', '#C9B4F0', '#F5A9B8'] },
    surprise: { bg: '#103A34', base: '#F6EEDB', ink: '#F5DFA5', text: '#103A34', name: '#3A2412', accents: ['#F7C64B', '#EF7B5E', '#EFE3C4'] },
  },
}

const MOOD_BY_GOAL: Record<string, Mood> = {
  loved: 'warm',
  heard: 'warm',
  fun: 'fun',
  miss: 'miss',
  comfort: 'miss',
  surprise: 'surprise',
  repair: 'surprise',
}

/** Scripts whose letters join or stack; drawing them one at a time breaks the word. */
const JOINED_SCRIPT = /[\u0590-\u08FF\u0900-\u109F\u1780-\u17FF\uFB1D-\uFEFF]/

/** A name field sometimes holds a whole sentence. The artwork keeps the first words that fit. */
const MAX_LETTERS = 13

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function graphemes(value: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value), part => part.segment)
  }
  return Array.from(value)
}

export function displayName(value: string): string {
  const words = value.replace(/\s+/g, ' ').trim().split(' ')
  let result = ''
  for (const word of words) {
    const next = result ? `${result} ${word}` : word
    if (graphemes(next).length > MAX_LETTERS) break
    result = next
  }
  return result.replace(/[\s,&+]+$/, '') || graphemes(words[0]).slice(0, MAX_LETTERS).join('')
}

export function ordinal(value: number): string {
  const tens = value % 100
  if (tens >= 11 && tens <= 13) return `${value}th`
  return `${value}${['th', 'st', 'nd', 'rd'][value % 10] || 'th'}`
}

function wholeNumber(value: unknown, max: number): number {
  const parsed = Number.parseInt(text(value), 10)
  return Number.isFinite(parsed) && parsed > 0 && parsed <= max ? parsed : 0
}

export function sceneFor(cardType: string): LiveScene {
  const type = cardType.toLowerCase()
  if (SCENE_BY_TYPE[type]) return SCENE_BY_TYPE[type]
  const byGroup: Partial<Record<ReturnType<typeof occasionGroup>, LiveScene>> = {
    birthday: 'candles', sorry: 'drafts', love: 'heart', anniversary: 'rings', thankyou: 'garden', thinking: 'mug',
  }
  return byGroup[occasionGroup(type)] || 'garden'
}

/** Shown until they write something, for occasions the shared starters don't cover. */
const EXAMPLE_LINES: Record<string, string> = {
  sorry: 'I should have listened instead of explaining.',
  congratulations: 'I never doubted it for a second.',
  graduation: 'I never doubted it for a second.',
  baby: 'The world just got a little better.',
  goodluck: 'I’m in your corner.',
  goodnight: 'Sleep well. Tomorrow can wait.',
  christmas: 'Save me a seat near the lights.',
  holiday: 'Save me a seat near the lights.',
  newyear: 'Here’s to whatever comes next.',
  chinesenewyear: 'Good food, good fortune, all of us.',
}

function headlineFor(cardType: string, age: number, years: number): string {
  const type = cardType.toLowerCase()
  if (type === 'birthday' && age) return `Happy ${ordinal(age)} birthday`
  if (type === 'anniversary' && years) return `${years} ${years === 1 ? 'year' : 'years'} together`
  if (HEADLINES[type]) return HEADLINES[type]
  const group = occasionGroup(type)
  if (HEADLINES[group]) return HEADLINES[group]
  const label = type.replace(/[-_]+/g, ' ').trim()
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : 'For you'
}

export function buildLiveCard(input: LiveCardInput): LiveCardModel {
  const scene = sceneFor(input.cardType)
  const age = wholeNumber(input.age, 120)
  const years = wholeNumber(input.yearsTogether, 80)
  const typedName = text(input.recipientName)
  const name = typedName ? displayName(typedName) : scene === 'heart' ? 'you' : 'You'
  const joined = JOINED_SCRIPT.test(name)
  const letters = graphemes(name)
  const visible = letters.filter(letter => letter.trim())
  const message = text(input.message)
  const memory = text(input.sharedMemory)

  return {
    scene,
    palette: LIVE_PALETTES[scene][MOOD_BY_GOAL[text(input.goal)] || 'warm'],
    headline: headlineFor(input.cardType, age, years),
    name,
    hasName: !!typedName,
    units: joined ? [name] : letters,
    count: Math.max(1, Math.min(visible.length, MAX_LETTERS)),
    message: message || memory || EXAMPLE_LINES[input.cardType.toLowerCase()] || starters(input.cardType)[0],
    hasMessage: !!(message || memory),
    signed: text(input.signed),
    rings: years ? Math.min(years, 40) : 9,
  }
}

/** Advance widths, in em, for the display face's capitals. Close enough to fit a word to a line. */
const WIDE = /[MW@%]/
const NARROW = /[IJ1.,'’!|\-\s]/

export function nameWidth(units: string[]): number {
  return units.join('').split('').reduce((total, letter) => {
    if (/[\u1100-\u11FF\u2E80-\uD7FF\uF900-\uFAFF]/.test(letter)) return total + 1.02
    if (WIDE.test(letter)) return total + 1.06
    if (NARROW.test(letter)) return total + 0.46
    return total + 0.79
  }, 0) || 1
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/** The room a card sits in. Dark stock would tint it grey, so those borrow the card's warmest light. */
export function stageColor({ bg, base, accents }: LivePalette): string {
  return [bg, base, ...accents].find(color => luminance(color) > 0.28) || accents[0]
}
