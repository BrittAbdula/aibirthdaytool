import { applyDownloadWatermark } from './watermark'

/** Long enough for any entrance to be over. */
const SETTLED_SECONDS = 60
const PRINT_SCALE = 2.5

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
const isSvg = (src: string) => src.startsWith('data:image/svg+xml')

function clock(value: string): number | null {
  const match = /^([+-]?\d*\.?\d+)(ms|s|min)?$/.exec(value.trim())
  if (!match) return null
  return Number(match[1]) * (match[2] === 'ms' ? 0.001 : match[2] === 'min' ? 60 : 1)
}

/**
 * Most drawn cards fade and slide their words in, so the first frame can be an
 * empty sheet. A picture is taken of the card once everything has arrived.
 */
export function settleSvg(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) return svg
  const style = doc.createElementNS('http://www.w3.org/2000/svg', 'style')
  style.textContent = `*, *::before, *::after { animation-delay: -${SETTLED_SECONDS}s !important; animation-play-state: paused !important; transition: none !important; }`
  root.appendChild(style)
  doc.querySelectorAll('animate, animateTransform, animateMotion, set').forEach(node => {
    const starts = (node.getAttribute('begin') || '0s').split(';').map(start => {
      const seconds = clock(start)
      return seconds === null ? start : `${seconds - SETTLED_SECONDS}s`
    })
    node.setAttribute('begin', starts.join(';'))
  })
  // Without a size of its own a drawing has none in some browsers, and prints blank.
  const box = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number)
  if (box.length === 4 && box[2] > 0 && box[3] > 0) {
    root.setAttribute('width', String(Math.round(box[2] * PRINT_SCALE)))
    root.setAttribute('height', String(Math.round(box[3] * PRINT_SCALE)))
  }
  return new XMLSerializer().serializeToString(doc)
}

function loadPicture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const picture = new Image()
    if (!src.startsWith('data:')) picture.crossOrigin = 'anonymous'
    picture.onload = () => resolve(picture)
    picture.onerror = () => reject(new Error('Could not load the card picture'))
    picture.src = src
  })
}

async function pngOf(src: string): Promise<string> {
  const picture = await loadPicture(isSvg(src) ? svgUrl(settleSvg(decodeURIComponent(src.slice(src.indexOf(',') + 1)))) : src)
  const canvas = document.createElement('canvas')
  canvas.width = picture.naturalWidth || picture.width
  canvas.height = picture.naturalHeight || picture.height
  const context = canvas.getContext('2d')
  if (!context || !canvas.width) throw new Error('Could not draw the card')
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

const blobOf = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load the card')
  return response.blob()
}

/** The card as a PNG, with our corner mark unless they have paid for a clean one. */
export async function cardPng(src: string, clean: boolean): Promise<Blob> {
  const png = await pngOf(src)
  return blobOf(clean ? png : await applyDownloadWatermark(png))
}

/** Asks for the picture inside the click itself; Safari refuses a copy that starts any later. */
export async function copyCard(src: string, clean: boolean): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': cardPng(src, clean) })])
}

export function fileName(cardType: string, recipientName: string, extension: string): string {
  const name = recipientName.trim().replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
  const type = cardType.replace(/[^\p{L}\p{N}]+/gu, '-')
  return `${type}-card${name ? `-for-${name.replace(/ /g, '-')}` : ''}.${extension}`
}

/** On an iPhone a download lands in Files; the share sheet is the way into Photos. */
const sharesToPhotos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** Resolves to false when they closed the share sheet without saving. */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type })
  if (sharesToPhotos() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      // Not allowed this long after the tap: fall back to an ordinary download.
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

interface SaveCard {
  src: string
  video: boolean
  clean: boolean
  cardType: string
  recipientName: string
}

export async function saveCard({ src, video, clean, cardType, recipientName }: SaveCard): Promise<boolean> {
  const blob = video ? await blobOf(src) : await cardPng(src, clean)
  return saveFile(blob, fileName(cardType, recipientName, video ? 'mp4' : 'png'))
}

/* ————— Handing a card to the download page ————— */

const GATE_PREFIX = 'mewtrucard_gate_'

export interface GatePayload {
  src: string
  intent: 'copy' | 'download'
  recipientName?: string
}

/** Opens the page in the same click, so no browser takes it for a pop-up. */
export function openDownloadPage(cardType: string, cardId: string, payload: GatePayload): boolean {
  try {
    const key = crypto.randomUUID()
    localStorage.setItem(GATE_PREFIX + key, JSON.stringify(payload))
    window.open(`/${cardType}/edit/${cardId}/download/?k=${key}`, '_blank', 'noopener,noreferrer')
    return true
  } catch {
    return false
  }
}

/** Taken out of shared storage once, then kept by that tab so a reload still works. */
export function readDownloadPage(key: string | null): GatePayload | null {
  if (!key) return null
  try {
    const shared = localStorage.getItem(GATE_PREFIX + key)
    if (shared) {
      sessionStorage.setItem(GATE_PREFIX + key, shared)
      localStorage.removeItem(GATE_PREFIX + key)
    }
    const payload = JSON.parse(shared || sessionStorage.getItem(GATE_PREFIX + key) || 'null')
    return typeof payload?.src === 'string' && payload.src ? payload : null
  } catch {
    return null
  }
}
