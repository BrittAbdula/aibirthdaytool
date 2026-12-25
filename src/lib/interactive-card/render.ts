import { CARD_TEMPLATES, CARD_RUNTIME, CARD_RUNTIME_HASH } from './assets.generated';
import { escapeCardText, FREE_CARD_KIND, parseInteractiveCard, type InteractiveCardDocument } from './document';

export const INTERACTIVE_CSP = `default-src 'none'; script-src 'sha256-${CARD_RUNTIME_HASH}'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'none'; object-src 'none'`;

const FONTS: Record<InteractiveCardDocument['style'], string> = {
  playful: 'Bricolage+Grotesque:wght@400;700;800&family=Caveat:wght@500',
  'bold-poster': 'Shrikhand&family=Space+Grotesk:wght@400;500;600',
  'retro-zine': 'Bricolage+Grotesque:wght@700&family=Courier+Prime',
  vellum: 'Instrument+Serif&family=Manrope:wght@400;500',
  grove: 'Playfair+Display:ital,wght@0,400;1,400&family=Manrope:wght@400;500',
  'pink-script': 'DM+Serif+Display&family=Manrope:wght@400;500',
};

// All lettering is on the opaque ground, in the template's tested ink colour.
// Long letters grow in normal flow instead of being cropped or shrunk to unreadable type.
const BASE = `
*{box-sizing:border-box}html{background:var(--ground);color:var(--ink);container-type:inline-size}body{margin:0}
main.card{position:relative;isolation:isolate;width:100%;max-width:500px;min-height:100svh;margin:0 auto;overflow:hidden;padding-bottom:max(24px,env(safe-area-inset-bottom))}
[data-slot]{color:var(--ink);overflow-wrap:anywhere;white-space:pre-wrap;flex-shrink:0}h1[data-slot]{transform:none}
.letter{max-width:100%;font-size:17px;line-height:1.55}.closing{font-size:16px}.spark,.postscript{color:var(--ink);opacity:1;transform:none;font-size:20px}
html[data-pending] [data-slot="reveal"]{visibility:hidden}button{font:inherit}button:focus-visible{outline:2px dashed var(--ink);outline-offset:5px}
.touch-controls{min-height:44px;text-align:center;flex-shrink:0}.touch-hint,.replay{border:0;border-bottom:1px solid var(--ink);background:transparent;color:var(--ink);min-height:44px;padding:8px 12px;font-size:14px;cursor:pointer}
[hidden]{display:none!important}.dense h1{font-size:32px;line-height:1.15}.dense.card{gap:14px}.dense .letter{font-size:17px;line-height:1.55}
:lang(zh) h1,:lang(ja) h1,:lang(ko) h1{font-family:serif;line-height:1.35}:lang(ar) .card,:lang(he) .card{direction:rtl}
html[data-still] *,html[data-still] *:before,html[data-still] *:after{animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important;transition:none!important}}
@media(max-height:600px){main.card{gap:12px;padding-top:22px}.card h1{font-size:34px}.card .letter{font-size:16px;line-height:1.45}.touch-controls{min-height:44px}}
@media(max-height:600px){.card>div:not(.touch-controls){min-height:110px}.card [data-act]{scale:.78;margin:-18px 0}}
:lang(zh) h1,:lang(ja) h1,:lang(ko) h1{font-size:clamp(26px,8cqw,38px);letter-spacing:0}
`;

export function renderInteractiveCard(input: InteractiveCardDocument, still = false): string {
  const card = parseInteractiveCard(input);
  if (!card) throw new Error('Invalid interactive card');
  if (card.kind === FREE_CARD_KIND) return renderFreeCard(card, still);
  const dense = [card.headline, ...card.lines, card.closing, card.reveal].join('').length > 280 || card.lines.length > 2;
  const replacements: Record<string, string> = {
    headline: escapeCardText(card.headline), closing: escapeCardText(card.closing),
    reveal: escapeCardText(card.reveal), hint: escapeCardText(card.hint),
    lines: card.lines.map((line, i) => `<p class="letter" data-slot="line-${i + 1}">${escapeCardText(line)}</p>`).join(''),
  };
  const content = CARD_TEMPLATES[card.style as keyof typeof CARD_TEMPLATES].replace(/\{\{(\w+)\}\}/g, (_, key: string) => replacements[key])
    .replace('class="card"', `class="card${dense ? ' dense' : ''}"`)
    .replace('<p class="spark"', () => `<div class="touch-controls"><button type="button" class="touch-hint">${replacements.hint}</button><button type="button" class="replay" hidden>${escapeCardText(card.replay)}</button></div><p class="spark"`)
    .replace('<p class="postscript"', () => `<div class="touch-controls"><button type="button" class="touch-hint">${replacements.hint}</button><button type="button" class="replay" hidden>${escapeCardText(card.replay)}</button></div><p class="postscript"`);
  return `<!doctype html><html lang="${escapeCardText(card.language)}"${still ? ' data-still data-revealed' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="${escapeCardText(INTERACTIVE_CSP)}"><title>${replacements.headline}</title><link id="card-fonts" rel="stylesheet" media="print" href="https://fonts.googleapis.com/css2?family=${FONTS[card.style]}&display=swap"></head><body>${content}<style>${BASE}</style><script>${CARD_RUNTIME}</script></body></html>`;
}

function renderFreeCard(card: InteractiveCardDocument, still: boolean): string {
  const design = card.design!;
  const values: Record<string, string> = {
    headline: escapeCardText(card.headline), lines: card.lines.map(line => `<p>${escapeCardText(line)}</p>`).join(''),
    closing: escapeCardText(card.closing), reveal: escapeCardText(card.reveal),
    controls: `<button type="button" class="touch-hint">${escapeCardText(card.hint)}</button><button type="button" class="replay" hidden>${escapeCardText(card.replay)}</button>`,
  };
  const html = design.html.replace(/<([a-z0-9]+)([^>]*data-slot="([a-z]+)"[^>]*)><\/\1>/g,
    (_, tag: string, attrs: string, slot: string) => `<${tag}${attrs}${slot === 'reveal' ? ' id="surprise" aria-live="polite"' : ''}>${values[slot]}</${tag}>`)
    .replace(/<button([^>]*data-act="(?:tap|hold)"[^>]*)>/, (_, attrs: string) => `<button${attrs} type="button" aria-controls="surprise" aria-label="${escapeCardText(card.hint)}">`);
  const fonts = design.fonts.map(font => `family=${encodeURIComponent(font)}`).join('&');
  return `<!doctype html><html lang="${escapeCardText(card.language)}" data-free-design${still ? ' data-still data-revealed' : ' data-pending'}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="${escapeCardText(INTERACTIVE_CSP)}"><title>${values.headline}</title>${fonts ? `<link id="card-fonts" rel="stylesheet" media="print" href="https://fonts.googleapis.com/css2?${fonts}&display=swap">` : ''}<style>
:root{--ground:${design.palette.ground};--ink:${design.palette.ink};--accent:${design.palette.accent};background:var(--ground);color:var(--ink)}
*{box-sizing:border-box}body{margin:0}main.design{isolation:isolate;position:relative;width:100%;max-width:500px;min-height:100svh;margin:auto;padding:24px;display:flex;flex-direction:column;gap:18px;background:var(--ground);font:17px/1.5 ${design.fonts[1] ? `'${design.fonts[1]}',` : ''}system-ui,sans-serif}
[data-slot]{white-space:pre-wrap;overflow-wrap:anywhere;flex-shrink:0}h1{font-size:42px;line-height:1.1;margin:0}p{margin:0 0 .7em}[data-slot="closing"]{font-size:16px}[data-slot="reveal"]{font-size:20px}[data-slot="controls"]{text-align:center}
[data-act]{cursor:pointer;touch-action:manipulation;flex-shrink:0;border:0;background:transparent;color:inherit;min-height:44px;min-width:44px;padding:0}
.touch-hint,.replay{font:inherit;font-size:14px;background:transparent;border:0;border-bottom:1px solid currentColor;color:inherit;min-height:44px;padding:8px 12px;cursor:pointer}button:focus-visible{outline:2px dashed currentColor;outline-offset:4px}
</style><style>${design.css}</style><style>
[hidden]{display:none!important}html[data-pending] [data-slot="reveal"]{visibility:hidden!important}
.design>[data-slot]{position:relative;z-index:2}.design>[data-act]{position:relative;z-index:1}.design::before,.design::after{pointer-events:none!important;z-index:0!important}
[data-slot]::before,[data-slot]::after,[data-slot] *::before,[data-slot] *::after{content:none!important}
:lang(zh) [data-slot="headline"],:lang(ja) [data-slot="headline"]{line-height:1.35;letter-spacing:0}
:lang(ar) .design,:lang(he) .design{direction:rtl}
html[data-still] *,html[data-still] *::before,html[data-still] *::after{animation:none!important;transition:none!important}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style></head><body><main class="design">${html}</main><script>${CARD_RUNTIME}</script></body></html>`;
}
