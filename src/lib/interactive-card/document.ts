import { validateFreeDesign, type FreeCardDesign } from './design';

export const INTERACTIVE_CARD_KIND = 'mewtru-interactive-v1';
export const FREE_CARD_KIND = 'mewtru-interactive-v2';
export const INTERACTIVE_STYLES = ['playful', 'bold-poster', 'retro-zine', 'vellum', 'grove', 'pink-script'] as const;
export interface InteractiveCardDocument {
  kind: typeof INTERACTIVE_CARD_KIND | typeof FREE_CARD_KIND;
  style: string;
  design?: FreeCardDesign;
  headline: string;
  lines: string[];
  closing: string;
  reveal: string;
  hint: string;
  replay: string;
  language: string;
}

/** Legacy templates remain readable; new designs carry validated HTML/CSS, never model scripts. */
export function parseInteractiveCard(value: unknown): InteractiveCardDocument | null {
  try {
    const raw = typeof value === 'string' ? JSON.parse(value) : value;
    if (!raw || ![INTERACTIVE_CARD_KIND, FREE_CARD_KIND].includes(raw.kind)) return null;
    if (raw.kind === INTERACTIVE_CARD_KIND ? !INTERACTIVE_STYLES.includes(raw.style) :
        typeof raw.style !== 'string' || !raw.style.trim() || raw.style.length > 100) return null;
    const text = (key: string, max: number, required = true) =>
      typeof raw[key] === 'string' && raw[key].length <= max && (!required || raw[key].trim().length > 0);
    if (!text('headline', 400) || !text('closing', 500, false) || !text('reveal', 300) ||
        !text('hint', 100) || !text('replay', 50) || !text('language', 35) ||
        !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(raw.language)) return null;
    if (!Array.isArray(raw.lines) || raw.lines.length > 30 ||
        raw.lines.some((line: unknown) => typeof line !== 'string' || line.length > 4000) ||
        raw.lines.join('').length > 12000) return null;
    return { kind: raw.kind, style: raw.style, headline: raw.headline,
      ...(raw.kind === FREE_CARD_KIND ? { design: validateFreeDesign(raw.design) } : {}),
      lines: [...raw.lines], closing: raw.closing, reveal: raw.reveal,
      hint: raw.hint, replay: raw.replay, language: raw.language };
  } catch { return null; }
}

export function interactiveCardUrl(cardId: string): string {
  return `/api/interactive-cards/${encodeURIComponent(cardId)}`;
}

export function isInteractiveCardUrl(url?: string | null): boolean {
  if (!url) return false;
  try { return /^\/api\/interactive-cards\/[^/]+\/?$/.test(new URL(url, 'https://mewtrucard.com').pathname); }
  catch { return false; }
}

export function escapeCardText(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
