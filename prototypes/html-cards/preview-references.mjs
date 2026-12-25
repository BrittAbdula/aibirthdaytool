/** Build authored samples through the same sanitizer, runtime and QA as model cards. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'htmlparser2';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] || 'output/html-prototype/reference-study');
const raw = path.join(out, 'raw');
fs.mkdirSync(raw, { recursive: true });
const samples = [
  ['playful', 'playful-apology', 'sorry', '饼干和小小的歉意'],
  ['bold-poster', 'loud-celebration', 'birthday', '今天，全世界为你庆祝'],
  ['retro-zine', 'bestie-banter', 'birthday', '凌晨三点的厨房舞会'],
  ['vellum', 'quiet-devotion', 'anniversary', '平凡日子里，还是选你'],
  ['grove', 'grateful-glow', 'thank-you', '那些让我们长大的小事'],
  ['pink-script', 'gushing-love', 'love', '有你的地方就是家'],
];
for (const [index, [reference, register, cardType, label]] of samples.entries()) {
  const id = String(index + 1).padStart(2, '0');
  const html = fs.readFileSync(path.join(here, 'references', `${reference}.html`), 'utf8');
  const slots = {};
  const copy = [];
  function visit(node, inMain = false) {
    if (node.name === 'main') inMain = true;
    if (node.type === 'text' && inMain) copy.push(node.data);
    if (node.attribs?.['data-slot']) slots[node.attribs['data-slot']] = node.children.map((c) => c.data || '').join('');
    for (const child of node.children || []) visit(child, inMain);
  }
  visit(parseDocument(html));
  const meta = {
    id, label, cardType, variant: 'responsive',
    input: { message: copy.join(' ') },
    artDirection: { name: label, reference },
    direction: { register, source: 'authored-reference', script: 'latin',
      headline: slots.headline, lines: Object.entries(slots).filter(([key]) => key.startsWith('line-')).map(([, value]) => value), closing: slots.closing || null },
  };
  fs.writeFileSync(path.join(raw, `${id}.html.txt`), html);
  fs.writeFileSync(path.join(raw, `${id}.meta.json`), JSON.stringify(meta, null, 2));
}
console.log(`Reference samples prepared: ${out}\nNext: node prototypes/html-cards/build.mjs ${out}`);
