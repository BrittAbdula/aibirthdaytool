'use client'

import { useEffect, useRef, useState } from 'react'
import { drawnWords, hasWords, readDrawn, readWords, writeDrawn, writeWords, type Box } from '@/lib/card-text'

/** Where one piece of text stands on the card, in percent of the card. */
export interface Spot {
  index: number
  text: string
  left: number
  top: number
  width: number
  height: number
}

export type Edits = Record<number, string>

export interface Drawing {
  /** The card with every change in it. */
  svg: string
  /** What the card said before anything was changed, by the order of its texts. */
  words: string[]
  spots: Spot[]
  /** Texts that are still wider than the card at their smallest. */
  tight: number[]
}

interface Base {
  source: string
  words: string[]
  /** Room and ink of lettering that is drawn as shapes. */
  drawn: Record<number, { box: Box; ink: string }>
  spots: (Omit<Spot, 'text' | 'index'> | null)[]
  /** Shadows and outlines: the same words drawn again in the same place. */
  twins: number[][]
}

const SMALLEST = 0.55
/* The card may come from someone else. It is measured in a frame that runs no
   scripts and loads nothing, with every animation already at its end. */
const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<style>html,body{margin:0}svg{display:block}*{animation-delay:-60s!important;animation-play-state:paused!important;transition:none!important}</style><body></body>`

/** Texts first and drawn lettering after them, so that a number always means the same words. */
const wordsIn = (root: Element, known: string) => [...Array.from(root.querySelectorAll('text')), ...drawnWords(root, known)]
const isText = (element: Element) => element.localName === 'text'
const read = (element: Element) => isText(element) ? readWords(element) : readDrawn(element)
const pieces = (element: Element) => [...(isText(element) ? [element] : []), ...Array.from(element.querySelectorAll('text, tspan, textPath'))] as SVGElement[]

function sizeOf(root: Element): [number, number] {
  const box = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number)
  if (box.length === 4 && box[2] > 0 && box[3] > 0) return [box[2], box[3]]
  return [parseFloat(root.getAttribute('width') || '') || 480, parseFloat(root.getAttribute('height') || '') || 760]
}

export function parseDrawing(svg: string): Document | null {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  return doc.documentElement.localName === 'svg' && !doc.querySelector('parsererror') ? doc : null
}

/** Redraws a card with new words, and knows where each of them stands. `known` is what the card should say. */
export function useDrawing(source: string, edits: Edits, known: string): Drawing {
  const frame = useRef<HTMLIFrameElement | null>(null)
  const base = useRef<Base | null>(null)
  const [ready, setReady] = useState(false)
  const [drawing, setDrawing] = useState<Drawing>({ svg: source, words: [], spots: [], tight: [] })

  useEffect(() => {
    const node = document.createElement('iframe')
    node.setAttribute('sandbox', 'allow-same-origin')
    node.setAttribute('aria-hidden', 'true')
    node.tabIndex = -1
    node.style.cssText = 'position:fixed;left:-10000px;top:0;border:0;visibility:hidden;pointer-events:none'
    node.srcdoc = FRAME
    node.onload = () => setReady(true)
    document.body.appendChild(node)
    frame.current = node
    return () => { node.remove(); frame.current = null }
  }, [])

  useEffect(() => {
    const doc = source ? parseDrawing(source) : null
    if (!doc) { setDrawing({ svg: source, words: [], spots: [], tight: [] }); return }
    const sheet = ready ? frame.current?.contentDocument : null
    const [width, height] = sizeOf(doc.documentElement)

    const mount = (): SVGSVGElement | null => {
      if (!sheet || !frame.current) return null
      frame.current.style.width = `${width}px`
      frame.current.style.height = `${height}px`
      const copy = sheet.importNode(doc.documentElement, true) as unknown as SVGSVGElement
      copy.setAttribute('width', String(width))
      copy.setAttribute('height', String(height))
      sheet.body.replaceChildren(copy)
      return copy
    }
    const place = (text: Element) => {
      const box = text.getBoundingClientRect()
      if (box.width < 1 || box.height < 1 || box.right <= 0 || box.bottom <= 0 || box.left >= width || box.top >= height) return null
      return { left: (box.left / width) * 100, top: (box.top / height) * 100, width: (box.width / width) * 100, height: (box.height / height) * 100 }
    }

    const texts = wordsIn(doc.documentElement, known)
    if (base.current?.source !== source || (sheet && !base.current.spots.length)) {
      const words = texts.map(read)
      const sheetCopy = mount()
      const laid = sheetCopy ? wordsIn(sheetCopy, known) : []
      const spots = laid.map(place)
      const drawn: Base['drawn'] = {}
      laid.forEach((element, index) => {
        if (isText(element)) return
        const { x, y, width: wide, height: high } = (element as SVGGraphicsElement).getBBox()
        const style = sheet!.defaultView!.getComputedStyle(element.querySelector('path') || element)
        drawn[index] = { box: { x, y, width: wide, height: high }, ink: style.stroke !== 'none' ? style.stroke : style.fill }
      })
      const twins = words.map((word, index) => words.flatMap((other, twin) => {
        const [a, b] = [spots[index], spots[twin]]
        return twin !== index && word && other === word && a && b && Math.abs(a.left - b.left) < 2.5 && Math.abs(a.top - b.top) < 2.5 ? [twin] : []
      }))
      base.current = { source, words, spots, twins, drawn }
    }
    const { words, spots: before, twins, drawn } = base.current

    const changed = new Set<number>()
    for (const [key, text] of Object.entries(edits)) {
      const index = Number(key)
      if (!texts[index] || text === words[index]) continue
      if (!isText(texts[index]) && !drawn[index]) continue
      for (const target of [index, ...(twins[index] || [])]) {
        if (isText(texts[target])) writeWords(texts[target], text)
        else texts[target] = writeDrawn(texts[target], text, drawn[target].box, drawn[target].ink)
        changed.add(target)
      }
      // What a screen reader is told about the picture should say the same.
      if (words[index]) doc.querySelectorAll('title, desc').forEach(note => { note.textContent = (note.textContent || '').split(words[index]).join(text) })
    }

    // The same elements in the copy, found by position: their labels may have changed.
    const all = Array.from(doc.documentElement.querySelectorAll('*'))
    const copies = mount()?.querySelectorAll('*')
    const shown = copies ? texts.map(text => copies[all.indexOf(text)]) : []
    const tight: number[] = []
    for (const index of Array.from(changed)) {
      const text = shown[index]
      const old = before[index]
      if (!text || !old || !sheet?.defaultView) continue
      const from = Math.min(old.left, 3)
      const to = Math.max(old.left + old.width, 97)
      const fits = () => { const now = place(text); return !now || (now.left >= from - 0.5 && now.left + now.width <= to + 0.5) }
      if (fits()) continue
      const nodes = pieces(text)
      const sizes = nodes.map(node => parseFloat(sheet.defaultView!.getComputedStyle(node).fontSize) || 16)
      let scale = 1
      while (scale > SMALLEST && !fits()) {
        scale -= 0.05
        nodes.forEach((node, position) => { node.style.fontSize = `${(sizes[position] * scale).toFixed(2)}px` })
      }
      pieces(texts[index]).forEach((node, position) => { node.style.fontSize = `${(sizes[position] * scale).toFixed(2)}px` })
      if (!fits()) tight.push(index)
    }

    const spots = shown.flatMap((text, index): Spot[] => {
      // Of two identical texts the one drawn last is the one on top.
      if (!hasWords(words[index]) || (twins[index] || []).some(twin => twin > index)) return []
      const box = place(text) || (changed.has(index) ? before[index] : null)
      const now = edits[index] ?? edits[(twins[index] || []).find(twin => twin in edits) ?? -1] ?? words[index]
      return box ? [{ index, text: now, ...box }] : []
    })
    setDrawing({ svg: changed.size ? new XMLSerializer().serializeToString(doc) : source, words, spots, tight })
  }, [source, edits, ready, known])

  return drawing
}
