/**
 * Turn a model's answer into a safe, self-contained card document.
 *
 * Allowlist sanitising is defence in depth; the real wall is the sandboxed,
 * opaque-origin iframe plus the CSP below (no network, no scripts but the kit).
 * In production this maps onto Cloudflare's HTMLRewriter.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'htmlparser2';
import { Text } from 'domhandler';
import render from 'dom-serializer';

const here = path.dirname(fileURLToPath(import.meta.url));
export const KIT_JS = fs.readFileSync(path.join(here, 'kit', 'mtc-kit.js'), 'utf8');
export const KIT_CSS = fs.readFileSync(path.join(here, 'kit', 'mtc-base.css'), 'utf8');
export const FONTS = JSON.parse(fs.readFileSync(path.join(here, 'fonts.json'), 'utf8'));
const KIT_HASH = `sha256-${crypto.createHash('sha256').update(KIT_JS).digest('base64')}`;

const HTML_TAGS = new Set('main div section article aside header footer nav figure figcaption p span h1 h2 h3 h4 h5 h6 small strong em b i u s br hr ul ol li blockquote q time mark sup sub abbr cite code pre del ins canvas button'.split(' '));
const SVG_TAGS = new Set('svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textpath lineargradient radialgradient stop pattern clippath mask filter fegaussianblur feoffset femerge femergenode fecolormatrix feturbulence fedisplacementmap fecomposite feflood feblend femorphology fespecularlighting fediffuselighting fedistantlight fepointlight fecomponenttransfer fefunca fefuncr fefuncg fefuncb fedropshadow feimage animate animatetransform animatemotion mpath set title desc marker'.split(' '));
const DROP_WITH_CONTENT = new Set('script iframe object embed form input textarea select option link meta base frame frameset noscript template video audio source img picture foreignobject head'.split(' '));
const DROP_ATTRS = new Set('src srcset srcdoc action formaction ping background poster data http-equiv autofocus target rel form is manifest download'.split(' '));

// Models sometimes wrap the whole stylesheet in an always-true container query
// ("@container card (min-width: 1px) { … }"), which matches nothing. Unwrap it.
export function unwrapTrivialQueries(css) {
  const opener = /@(?:container|media)\s+[\w-]*\s*\(\s*min-width\s*:\s*[01](?:px)?\s*\)\s*\{/i;
  let out = css;
  for (let guard = 0; guard < 20; guard++) {
    const m = opener.exec(out);
    if (!m) break;
    let depth = 1, i = m.index + m[0].length;
    for (; i < out.length && depth; i++) {
      if (out[i] === '{') depth++;
      else if (out[i] === '}') depth--;
    }
    out = out.slice(0, m.index) + out.slice(m.index + m[0].length, i - 1) + out.slice(i);
  }
  return out;
}

export function sanitizeCss(css) {
  return unwrapTrivialQueries(css)
    .replace(/@import[^;]*;?/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(/expression\s*\(/gi, 'none(')
    .replace(/javascript:/gi, '')
    .replace(/behavior\s*:/gi, 'x-behavior:')
    .replace(/-moz-binding/gi, 'x-binding')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (whole, _q, url) =>
      url.startsWith('#') || /^data:image\/(svg\+xml|png|gif|webp)/i.test(url) ? whole : 'none')
    .replace(/<\/(style)/gi, '<\\/$1');
}

function stripFences(text) {
  const fenced = text.match(/```(?:html|xml)?\s*([\s\S]*?)```/i);
  return (fenced && /<main\b/i.test(fenced[1]) ? fenced[1] : text).trim();
}

function textOf(node) {
  if (node.type === 'text') return node.data;
  return (node.children || []).map(textOf).join('');
}

/**
 * @param {string} answer   raw model text
 * @param {{headline: string, lines: string[], closing: string|null}} direction
 */
export function sanitizeCard(answer, direction, briefText = '') {
  const report = { removed: [], unwrapped: [], droppedAttrs: 0, slots: {}, missingSlots: [], extraSlots: [], extraWords: 0, elements: 0, fonts: [], tooManyFonts: false };
  const dom = parseDocument(stripFences(answer), { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true, decodeEntities: true });

  const css = [];
  let main = null;
  const expected = new Map();
  if (direction.headline) expected.set('headline', direction.headline);
  direction.lines.forEach((line, i) => expected.set(`line-${i + 1}`, line));
  if (direction.closing) expected.set('closing', direction.closing);
  const optional = new Map(direction.recipientName ? [['recipient', direction.recipientName]] : []);

  function walk(node, inSvg) {
    const children = [...(node.children || [])];
    for (const child of children) {
      if (child.type === 'comment' || child.type === 'directive') { remove(child); continue; }
      if (child.type === 'style') { css.push(textOf(child)); remove(child); continue; }
      if (child.type === 'script') { report.removed.push('script'); remove(child); continue; }
      if (child.type !== 'tag') continue;
      const name = child.name.toLowerCase();
      const svgContext = inSvg || name === 'svg';
      if (DROP_WITH_CONTENT.has(name) || (name === 'title' && !inSvg)) { report.removed.push(name); remove(child); continue; }
      const allowed = svgContext ? SVG_TAGS.has(name) : HTML_TAGS.has(name);
      if (!allowed && name !== 'html' && name !== 'body') report.unwrapped.push(name);
      cleanAttributes(child);
      walk(child, svgContext);
      if (!allowed) unwrap(child);
      else {
        report.elements++;
        if (name === 'main' && !main) main = child;
        if (name === 'button') child.attribs.type = 'button';
      }
    }
  }

  function cleanAttributes(el) {
    for (const key of Object.keys(el.attribs)) {
      const lower = key.toLowerCase();
      const value = el.attribs[key];
      const bad = lower.startsWith('on') || DROP_ATTRS.has(lower) || /javascript:/i.test(value) ||
        ((lower === 'href' || lower === 'xlink:href') && !value.startsWith('#'));
      if (bad) { delete el.attribs[key]; report.droppedAttrs++; continue; }
      if (lower === 'style') el.attribs[key] = sanitizeCss(value);
    }
  }

  function remove(node) {
    const siblings = node.parent ? node.parent.children : dom.children;
    siblings.splice(siblings.indexOf(node), 1);
  }

  function unwrap(node) {
    const siblings = node.parent ? node.parent.children : dom.children;
    const index = siblings.indexOf(node);
    for (const c of node.children) c.parent = node.parent;
    siblings.splice(index, 1, ...node.children);
  }

  walk(dom, false);
  if (!main) throw new Error('No <main> element in the answer');

  // Slots: the sender's exact words go back in, replacing whatever the model typed.
  const seen = new Set();
  const slotNodes = [];
  (function findSlots(node) {
    for (const child of node.children || []) {
      if (child.type !== 'tag') continue;
      if (child.attribs['data-slot'] !== undefined) slotNodes.push(child);
      findSlots(child);
    }
  })(main);
  for (const el of slotNodes) {
    const slot = el.attribs['data-slot'];
    if ((!expected.has(slot) && !optional.has(slot)) || seen.has(slot)) {
      report.extraSlots.push(slot);
      remove(el);
      continue;
    }
    seen.add(slot);
    const exact = expected.get(slot) ?? optional.get(slot);
    report.slots[slot] = { modelText: textOf(el).trim(), exact, matched: textOf(el).trim() === exact.trim() };
    const text = new Text(exact);
    text.parent = el;
    el.children = [text];
  }
  report.missingSlots = [...expected.keys()].filter((slot) => !seen.has(slot));

  // Words the model added outside the slots (labels, timestamps); the contract allows six.
  // Verbatim quotes from the brief (the inside joke as the spark) do not count.
  const corpus = briefText.toLowerCase().replace(/\s+/g, ' ');
  report.extraWords = (function countOutside(node) {
    let words = 0;
    for (const child of node.children || []) {
      if (child.type === 'text') {
        const chunk = child.data.trim().toLowerCase().replace(/\s+/g, ' ');
        if (chunk && !(chunk.length > 3 && corpus.includes(chunk))) words += chunk.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      }
      else if (child.type === 'tag' && child.attribs['data-slot'] === undefined && !['title', 'desc', 'style'].includes(child.name.toLowerCase())) words += countOutside(child);
    }
    return words;
  })(main);

  const cardCss = sanitizeCss(css.join('\n'));
  const allCss = cardCss + ' ' + render(main);
  report.fonts = FONTS.filter((f) => new RegExp(`(['"]|\\b)${f.family.replace(/ /g, '\\s+')}\\1(?![\\w-])`, 'i').test(allCss)).map((f) => f.family);
  if (report.fonts.length > 3) { report.tooManyFonts = true; report.fonts = report.fonts.slice(0, 3); }

  return { css: cardCss, markup: render(main, { encodeEntities: 'utf8' }), report };
}

export function fontsHref(families, validated = {}) {
  if (!families.length) return '';
  const params = families.map((family) => {
    const entry = FONTS.find((f) => f.family === family);
    const spec = validated[family] === false ? '' : entry?.spec;
    return `family=${family.replace(/ /g, '+')}${spec ? `:${spec}` : ''}`;
  });
  return `https://fonts.googleapis.com/css2?${params.join('&')}&display=swap`;
}

export function wrapCard({ css, markup, fonts, lang = 'en', title = 'A card for you' }) {
  const csp = [
    "default-src 'none'",
    `script-src '${KIT_HASH}'`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    'img-src data:',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
${fonts ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${fonts}" media="print" data-mtc-fonts>` : ''}
<style>${KIT_CSS}</style>
<style>${css}</style>
</head>
<body>
${markup}
<script>${KIT_JS}</script>
</body>
</html>
`;
}
