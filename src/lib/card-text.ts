/**
 * The words on a drawn card, read and rewritten without disturbing the drawing.
 *
 * Generated cards write text in every way SVG allows: one line per <tspan>, a
 * name set in its own face in the middle of a sentence, lines placed with x, y
 * or dy. So a change is made to the text inside the elements that are already
 * there, never by rebuilding them, and only in the <text> that was changed.
 */

const TEXT_NODE = 3
const ELEMENT_NODE = 1

interface Line {
  /** Positions the line: a <tspan>, or the <text> itself. */
  host: Element
  runs: Text[]
}

/** Collapses white space the way SVG does, across the pieces of one line. */
export function visibleRuns(pieces: string[]): string[] {
  let space = true
  const runs = pieces.map(piece => {
    let text = piece.replace(/\s+/g, ' ')
    if (space && text.startsWith(' ')) text = text.slice(1)
    if (text) space = text.endsWith(' ')
    return text
  })
  for (let i = runs.length - 1; i >= 0; i -= 1) {
    if (!runs[i]) continue
    runs[i] = runs[i].replace(/ $/, '')
    if (runs[i]) break
  }
  return runs
}

/** Puts new wording into the same pieces, so a name keeps its own lettering when only the name changes. */
export function retype(runs: string[], next: string): string[] {
  const pieces = runs.map(run => Array.from(run))
  const before = pieces.flat()
  const after = Array.from(next)
  const shortest = Math.min(before.length, after.length)
  let start = 0
  while (start < shortest && before[start] === after[start]) start += 1
  let tail = 0
  while (tail < shortest - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1
  const end = before.length - tail
  const typed = after.slice(start, after.length - tail)

  let offset = 0
  let placed = false
  return pieces.map((piece, index) => {
    const from = offset
    const to = offset + piece.length
    offset = to
    const kept = piece.slice(0, Math.max(0, start - from))
    const rest = piece.slice(Math.max(0, end - from))
    const holdsChange = start === end ? to >= start && (piece.length > 0 || index === pieces.length - 1) : to > start
    if (placed || !holdsChange) return [...kept, ...rest].join('')
    placed = true
    return [...kept, ...typed, ...rest].join('')
  })
}

function linesOf(element: Element): Line[] {
  const lines: Line[] = [{ host: element, runs: [] }]
  const walk = (parent: Element) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === TEXT_NODE) lines[lines.length - 1].runs.push(child as Text)
      if (child.nodeType !== ELEMENT_NODE) continue
      const piece = child as Element
      if (['x', 'y', 'dy'].some(name => piece.hasAttribute(name))) lines.push({ host: piece, runs: [] })
      walk(piece)
    }
  }
  walk(element)
  return lines.filter(line => line.runs.some(run => run.data.trim()))
}

const lineText = (line: Line) => visibleRuns(line.runs.map(run => run.data)).join('')

/** One entry per line as it stands on the card, joined with line breaks. */
export function readWords(element: Element): string {
  return linesOf(element).map(lineText).join('\n')
}

/** How far down the next line goes, in whatever unit this text already uses. */
function lineGap(lines: Line[]): string {
  const last = lines[lines.length - 1]?.host
  const dy = last?.getAttribute('dy')
  if (dy && parseFloat(dy) > 0) return dy
  const tops = lines.map(line => parseFloat(line.host.getAttribute('y') || ''))
  const gap = tops[tops.length - 1] - tops[tops.length - 2]
  return gap > 0 ? String(gap) : '1.2em'
}

export function writeWords(element: Element, words: string) {
  const lines = linesOf(element)
  if (!lines.length || words === readWords(element)) return
  const typed = words.split('\n')
  const curved = !!element.querySelector('textPath')
  if (curved && typed.length > lines.length) typed.splice(lines.length - 1, typed.length, typed.slice(lines.length - 1).join(' '))
  const gap = lineGap(lines)

  lines.forEach((line, index) => {
    const next = typed[index] ?? ''
    if (next === lineText(line)) return
    const runs = retype(visibleRuns(line.runs.map(run => run.data)), next)
    line.runs.forEach((run, position) => { run.data = runs[position] })
  })

  const last = lines[lines.length - 1].host
  for (const extra of typed.slice(lines.length)) {
    const line = element.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'tspan')
    line.setAttribute('x', last.getAttribute('x') || element.getAttribute('x') || '0')
    line.setAttribute('dy', gap)
    // An empty line has no height of its own, and would swallow the step down.
    line.textContent = extra || '\u00A0'
    element.appendChild(line)
  }
  if (element.hasAttribute('aria-label')) element.setAttribute('aria-label', words.replace(/\n/g, ' '))
}

/* ————— Lettering drawn as shapes ————— */

export interface Box { x: number; y: number; width: number; height: number }

/** The handwriting each system comes with; a card is a picture and cannot load a font. */
const HAND = "'Snell Roundhand', 'Segoe Script', 'Bradley Hand', 'Dancing Script', cursive"

/**
 * Some names are drawn as pen strokes and only labelled with what they say.
 * A label counts as wording when it repeats something the card is known to say:
 * the other labels describe pictures.
 */
export function drawnWords(root: Element, known: string): Element[] {
  const said = [known, root.getAttribute('aria-label') || '', root.querySelector('title')?.textContent || ''].join('\n')
  return Array.from(root.querySelectorAll('g[aria-label], path[aria-label]'))
    .filter(shape => !shape.querySelector('text, image') && mentions(said, shape.getAttribute('aria-label')!))
}

export const readDrawn = (shape: Element) => shape.getAttribute('aria-label') || ''

/** Strokes cannot be retyped, so new words are written where the old ones were drawn. */
export function writeDrawn(shape: Element, words: string, box: Box, ink: string): Element {
  const doc = shape.ownerDocument
  const group = doc.createElementNS('http://www.w3.org/2000/svg', 'g')
  const place = shape.getAttribute('transform')
  if (place) group.setAttribute('transform', place)
  group.setAttribute('aria-label', words.replace(/\n/g, ' '))
  const lines = words.split('\n')
  const size = Math.min(box.height, box.height / lines.length * 1.3)
  const middle = String(box.x + box.width / 2)
  const text = doc.createElementNS('http://www.w3.org/2000/svg', 'text')
  text.setAttribute('x', middle)
  text.setAttribute('y', String(box.y + box.height / 2 + size * (.32 - (lines.length - 1) * .55)))
  text.setAttribute('style', `font-family: ${HAND}; font-size: ${size.toFixed(2)}px; text-anchor: middle; fill: ${ink}; stroke: none`)
  lines.forEach((line, index) => {
    const piece = doc.createElementNS('http://www.w3.org/2000/svg', 'tspan')
    piece.setAttribute('x', middle)
    if (index) piece.setAttribute('dy', '1.1em')
    piece.textContent = line || '\u00A0'
    text.appendChild(piece)
  })
  group.appendChild(text)
  shape.replaceWith(group)
  return group
}

/** Hearts and stars are drawn as text too, but they are not something to reword. */
export const hasWords = (text: string) => /[\p{L}\p{N}]/u.test(text)

/* ————— Names ————— */

/** Scripts written without spaces, where a name can sit anywhere in the line. */
const UNSPACED = /[\u0E00-\u0EFF\u1000-\u109F\u1780-\u17FF\u3040-\u30FF\u3400-\u9FFF]/

function nameIn(name: string): RegExp | null {
  const wanted = name.trim()
  if (!wanted) return null
  const letters = wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  return UNSPACED.test(wanted) ? new RegExp(letters, 'giu') : new RegExp(`(?<![\\p{L}\\p{N}])${letters}(?![\\p{L}\\p{N}])`, 'giu')
}

/** Many cards are made for "Friend" or "Husband"; "my best friend" further down is not that name. */
const isName = (found: string, name: string) => found !== found.toLowerCase() || found === found.toUpperCase() || name === name.toLowerCase()

export function mentions(text: string, name: string): boolean {
  const pattern = nameIn(name)
  return !!pattern && Array.from(text.matchAll(pattern)).some(([found]) => isName(found, name.trim()))
}

/** Swaps one name for another, keeping capitals where the card shouts it. */
export function replaceName(text: string, from: string, to: string): string {
  const pattern = nameIn(from)
  if (!pattern) return text
  return text.replace(pattern, found => {
    if (!isName(found, from.trim())) return found
    return found.length > 1 && found === found.toUpperCase() && found !== found.toLowerCase() ? to.toUpperCase() : to
  })
}
