import { SaxesParser } from 'saxes';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';

export interface FreeCardDesign {
  intent: string;
  html: string;
  css: string;
  fonts: string[];
  palette: { ground: string; ink: string; accent: string };
}

export const DESIGN_FONTS = ['Bricolage Grotesque', 'Fraunces', 'Instrument Serif', 'DM Serif Display',
  'Playfair Display', 'Space Grotesk', 'Space Mono', 'Courier Prime', 'Manrope', 'Nunito', 'Fredoka',
  'Caveat', 'Shrikhand', 'Syne', 'Cormorant Garamond', 'Noto Serif SC', 'Noto Sans SC', 'Kalam', 'Mukta'];

export function colorContrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const full = hex.length === 4 ? hex.slice(1).split('').map(c => c + c).join('') : hex.slice(1);
    const values = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
      .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return values[0] * .2126 + values[1] * .7152 + values[2] * .0722;
  };
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
}

const tags = new Set(['div', 'section', 'header', 'footer', 'h1', 'p', 'span', 'i', 'b', 'em', 'strong', 'button']);
const slots = ['headline', 'lines', 'closing', 'reveal', 'controls'];
const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Parse, validate and reserialize. Never insert the model's raw markup into a document. */
function markup(source: string): { html: string; inlineCss: string } {
  const parser = new SaxesParser({ fragment: true });
  const found = new Set<string>();
  const stack: Array<{ slot?: string; action: boolean; ignored?: boolean; tag?: string; decorationStart?: number }> = [];
  const decorations: string[] = [];
  let output = '', inlineCss = '', elements = 0, actions = 0, artwork = 0;
  parser.on('error', error => { throw new Error(`Design HTML must be well formed: ${error.message}`); });
  parser.on('opentag', node => {
    if (stack.some(parent => parent.slot || parent.ignored)) { stack.push({ action: false, ignored: true }); return; }
    if (!tags.has(node.name) || ++elements > 220 || stack.length > 16) throw new Error('Unsupported HTML element or excessive design complexity');
    const supplied = node.attributes as Record<string, string>;
    if (Object.keys(supplied).some(key => /^on|^(?:src|href|srcdoc|formaction)$/i.test(key))) throw new Error('Event handlers and external attributes are not allowed');
    const attrs = Object.fromEntries(Object.entries(supplied).filter(([key]) => ['class', 'data-slot', 'data-act'].includes(key)));
    if (supplied.style) {
      const name = `card-inline-${elements}`;
      attrs.class = [attrs.class, name].filter(Boolean).join(' ');
      inlineCss += `.design .${name}{${supplied.style}}`;
    }
    if (attrs.class && !/^[a-zA-Z][\w -]{0,200}$/.test(attrs.class)) throw new Error('Use simple CSS class names');
    const slot = attrs['data-slot'];
    let tag = node.name;
    if (slot) {
      if (stack.length || !slots.includes(slot) || found.has(slot) || node.name === 'button') throw new Error('Each text/control slot must occur once, at the top level');
      // Slot semantics are owned by the renderer. A model choosing p/footer instead
      // of div must not reject an otherwise complete card or create invalid nested p.
      if (slot === 'headline') tag = 'h1';
      else if (['lines', 'controls'].includes(slot) && !['div', 'section'].includes(tag)) tag = 'div';
      found.add(slot);
    }
    const action = !!attrs['data-act'];
    if (node.name === 'button' && (!action || stack.length)) throw new Error('Use one top-level button with data-act="tap" or "hold"');
    if (action && (slot || node.name !== 'button' || !['tap', 'hold'].includes(attrs['data-act']) || ++actions > 1)) throw new Error('Exactly one tap/hold button is required');
    if (stack.some(parent => parent.action)) artwork++;
    // Harmless decorative siblings belong to the illustrated action, not the text
    // flow. Retain their classes/styles and move them; never invent missing hooks.
    const decorationStart = !stack.length && !slot && !action ? output.length : undefined;
    output += `<${tag}${Object.entries(attrs).map(([key, value]) => ` ${key}="${escape(value)}"`).join('')}>`;
    stack.push({ slot, action, tag, decorationStart });
  });
  parser.on('closetag', () => {
    const node = stack.pop()!;
    if (node.ignored) return;
    output += `</${node.tag}>`;
    if (node.decorationStart !== undefined) {
      decorations.push(output.slice(node.decorationStart));
      output = output.slice(0, node.decorationStart);
    }
  });
  // Text is always reinserted from validated editable fields, never from illustration markup.
  parser.on('text', () => {});
  parser.on('cdata', () => { throw new Error('CDATA is not allowed'); });
  parser.on('processinginstruction', () => { throw new Error('Processing instructions are not allowed'); });
  parser.on('doctype', () => { throw new Error('DOCTYPE is not allowed'); });
  parser.write(source).close();
  if (found.size !== slots.length || actions !== 1) throw new Error('Design requires headline, lines, closing, reveal, controls slots and one interaction button');
  if (!artwork && !decorations.length) throw new Error('Design the personal visual object inside the interaction button');
  if (decorations.length) output = output.replace('</button>', () => decorations.join('') + '</button>');
  return { html: output, inlineCss };
}

function stylesheet(source: string): string {
  // CSS escapes are unnecessary in this contract and can disguise network or selector tokens.
  if (/[\\<]/.test(source) || /\b(?:url|expression)\s*\(|@import|@font-face|javascript:|behavior\s*:/i.test(source)) throw new Error('CSS must be self-contained, without URLs, escapes, imports or markup');
  const root = postcss.parse(source);
  root.walkComments(node => { node.remove(); });
  root.walkAtRules(rule => {
    if (rule.name === 'media') {
      if (!/^(?:\s*(?:and|or|not|screen)|[\s():.,\d-]|(?:min|max)-(?:width|height)|prefers-reduced-motion|reduce|no-preference|px|em|rem)+$/.test(rule.params)) throw new Error('Use only size or reduced-motion media queries');
    } else if (rule.name === 'keyframes') {
      if (!/^[a-z][\w-]{0,60}$/i.test(rule.params)) throw new Error('Invalid animation name');
    } else throw new Error(`Unsupported CSS rule @${rule.name}`);
  });
  root.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && rule.parent.name === 'keyframes') {
      if (!/^(?:(?:from|to|\d+(?:\.\d+)?%)[,\s]*)+$/.test(rule.selector)) throw new Error('Invalid keyframe');
      return;
    }
    rule.selector = selectorParser(selectors => {
      selectors.each(selector => {
        let scoped = false;
        const rootIndex = selector.nodes.findIndex(node => node.type === 'class' && node.value === 'design');
        const firstStep = selector.nodes.slice(rootIndex + 1).find(node => node.type === 'combinator');
        if (firstStep && !['', '>'].includes(firstStep.value.trim())) throw new Error('Selectors cannot target siblings outside .design');
        selector.walk(node => {
          if (node.type === 'class' && node.value === 'design') scoped = true;
          if (!['selector', 'class', 'tag', 'attribute', 'pseudo', 'combinator', 'universal'].includes(node.type)) throw new Error('Unsupported CSS selector');
          if (node.type === 'attribute' && !/^(?:data-[a-z-]+|class|type|aria-hidden|aria-expanded)$/.test(node.attribute)) throw new Error('Unsupported CSS attribute selector');
          if (node.type === 'pseudo' && !['::before', '::after', ':before', ':after', ':hover', ':active', ':focus', ':focus-visible', ':first-child', ':last-child', ':nth-child', ':nth-of-type', ':not'].includes(node.value)) throw new Error('Unsupported CSS pseudo selector');
        });
        if (!scoped || !/^(?:\[data-revealed\]\s+)?\.design(?:[\s.:[>]|$)/.test(selector.toString().trim())) throw new Error(`Scope selector to .design: ${selector.toString().slice(0, 100)}`);
      });
    }).processSync(rule.selectors.map(selector => {
      let scoped = selector.trim().replace(/^html\[data-revealed\]/, '[data-revealed]')
        .replace(/^(?::root|html|body|main)(?=[\s.:[>]|$)/, '.design');
      if (/^\[data-revealed\]\s+/.test(scoped)) {
        if (!/^\[data-revealed\]\s+\.design(?:[\s.:[>]|$)/.test(scoped)) scoped = scoped.replace(/^\[data-revealed\]\s+/, '[data-revealed] .design ');
      } else if (!/^\.design(?:[\s.:[>]|$)/.test(scoped)) scoped = '.design ' + scoped;
      return scoped;
    }).join(','));
  });
  root.walkDecls(decl => {
    if (decl.important) throw new Error('Do not use !important; the accessibility layer owns overrides');
    if (['position'].includes(decl.prop) && /fixed|sticky/i.test(decl.value)) throw new Error('Use flow layout; fixed/sticky positions are not supported');
    if (decl.prop === 'content' && !/^(['"])\1$/.test(decl.value.trim())) throw new Error('Pseudo-elements may draw shapes, not add text');
    if (/^(?:all|contain|content-visibility|zoom|counter|scroll|view-transition|behavior|-moz-binding)/i.test(decl.prop)) throw new Error(`Unsupported CSS property ${decl.prop}`);
  });
  return root.toString();
}

export function validateFreeDesign(value: unknown): FreeCardDesign {
  const raw = value as FreeCardDesign;
  if (!raw || typeof raw.intent !== 'string' || raw.intent.length < 10 || raw.intent.length > 800 ||
      typeof raw.html !== 'string' || raw.html.length > 16000 || typeof raw.css !== 'string' || raw.css.length < 120 || raw.css.length > 28000) throw new Error('Provide an original design intent, HTML fragment and CSS stylesheet');
  if (!raw.palette || !['ground', 'ink', 'accent'].every(key => /^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(raw.palette[key as keyof typeof raw.palette]))) throw new Error('Palette colors must be opaque hex colors');
  if (colorContrast(raw.palette.ground, raw.palette.ink) < 4.5) throw new Error('Ground/ink contrast must be at least 4.5:1');
  if (!Array.isArray(raw.fonts) || raw.fonts.length > 2 || raw.fonts.some(font => !DESIGN_FONTS.includes(font))) throw new Error('Choose at most two fonts from the supported catalog');
  const { html, inlineCss } = markup(raw.html), css = stylesheet(raw.css + inlineCss);
  const artwork = html.match(/<button[\s\S]*?<\/button>/)?.[0] || '';
  const classes = new Set([...artwork.matchAll(/class="([^"]*)"/g)].flatMap(match => match[1].split(' ')));
  let reacts = false;
  postcss.parse(css).walkRules(rule => {
    if (!rule.selector.includes('[data-revealed]')) return;
    const targetsArtwork = [...rule.selector.matchAll(/\.([\w-]+)/g)].some(match => classes.has(match[1]));
    if (targetsArtwork && rule.nodes.some(node => node.type === 'decl' && /^(?:transform|rotate|scale|translate|opacity|background|color|border|height|width|clip-path|box-shadow|animation)/.test(node.prop))) reacts = true;
  });
  if (!reacts) throw new Error('Add a [data-revealed] .design CSS rule that visually changes an existing artwork class');
  return { intent: raw.intent, html, css, fonts: [...new Set(raw.fonts)],
    palette: { ground: raw.palette.ground, ink: raw.palette.ink, accent: raw.palette.accent } };
}
