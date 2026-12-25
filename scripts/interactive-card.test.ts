import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { INTERACTIVE_CARD_KIND, INTERACTIVE_STYLES, interactiveCardUrl, isInteractiveCardUrl, parseInteractiveCard, type InteractiveCardDocument } from '../src/lib/interactive-card/document';
import { renderInteractiveCard } from '../src/lib/interactive-card/render';
import { CARD_RUNTIME, CARD_RUNTIME_HASH } from '../src/lib/interactive-card/assets.generated';
import { generateInteractiveCard } from '../src/lib/interactive-card/generate';
import { getCardCost } from '../src/lib/pricing/quota';
import { getModelConfig } from '../src/lib/model-config';
import { buildPendingCardGeneration, parsePendingCardGeneration } from '../src/lib/pending-card-generation';

import { freeCard as card } from './interactive-card-fixture';
import { validateFreeDesign } from '../src/lib/interactive-card/design';

const success = (document: unknown) => new Response(JSON.stringify({ status: 'completed', output: [
  { type: 'message', content: [{ type: 'output_text', text: typeof document === 'string' ? document : JSON.stringify(document) }] },
], usage: { total_tokens: 100 } }));

async function main() {
  assert.equal(getCardCost('html'), getCardCost('svg'));
  assert.equal(getModelConfig('Free_HTML')?.credits, getModelConfig('Free_SVG')?.credits);
  assert.equal(getModelConfig('Free_HTML')?.format, 'html');
  const pending = buildPendingCardGeneration({ generatorCardType: 'birthday', cardType: 'birthday', formData: {}, customValues: {},
    selectedSize: 'portrait', selectedModelId: 'Free_HTML', selectedFormat: 'html', selectedStyleId: null,
    selectedTier: 'base', uploadedRefUrls: [], isPrivateCard: false, currentStep: 3 });
  assert.equal(parsePendingCardGeneration(JSON.stringify(pending))?.selectedFormat, 'html');
  assert.ok(isInteractiveCardUrl(interactiveCardUrl('a&b')));
  assert.ok(!isInteractiveCardUrl('javascript:alert(1)'));
  assert.equal(CARD_RUNTIME_HASH, createHash('sha256').update(CARD_RUNTIME).digest('base64'));
  for (const bad of [{ ...card, kind: INTERACTIVE_CARD_KIND, style: '__proto__' }, { ...card, reveal: '' }, { ...card, hint: '' }, { ...card, language: 'en" onload="alert(1)' }, { ...card, lines: ['x'.repeat(12001)] }]) {
    assert.equal(parseInteractiveCard(bad), null);
  }
  for (const style of INTERACTIVE_STYLES) {
    const html = renderInteractiveCard({ ...card, kind: INTERACTIVE_CARD_KIND, style, headline: '</style><script>alert(1)</script>', lines: ['<img src=x onerror=alert(1)>', '$& {{headline}} & 🌼'] });
    assert.equal((html.match(/data-act="(?:tap|hold)"/g) || []).length, 1, `${style} requires a real interaction`);
    assert.match(html, /class="touch-hint"/);
    assert.match(html, /class="replay"/);
    assert.match(html, /data-slot="reveal"/);
    assert.equal((html.match(/<script>/g) || []).length, 1, 'Only the trusted runtime may execute');
    assert.doesNotMatch(html, /<img src=x/);
    assert.match(html, /&lt;script&gt;alert/);
    assert.match(html, /\$&amp; \{\{headline\}\} &amp; 🌼/);
    assert.match(html, /prefers-reduced-motion/);
    assert.match(renderInteractiveCard({ ...card, kind: INTERACTIVE_CARD_KIND, style }, true), /data-still data-revealed/);
  }
  const original = renderInteractiveCard(card);
  assert.match(original, /Postmarked|class="plane"/);
  assert.match(original, /data-free-design/);
  assert.deepEqual(parseInteractiveCard(JSON.stringify(card)), card, 'Canonical design remains parseable after storage and edits');
  const wrongSlotTags = validateFreeDesign({ ...card.design, html: card.design!.html
    .replace('<h1 class="title" data-slot="headline"></h1>', '<p class="title" data-slot="headline"></p>')
    .replace('<div data-slot="lines"></div>', '<p data-slot="lines"></p>')
    .replace('<div data-slot="controls"></div>', '<footer data-slot="controls"></footer>') });
  assert.equal(wrongSlotTags.html, card.design!.html, 'Normalize semantic slot tags without losing the original design');
  const decorativeSibling = validateFreeDesign({ ...card.design,
    html: '<span class="star"><i class="spark"></i></span>' + card.design!.html });
  assert.match(decorativeSibling.html, /<button[^>]+>[\s\S]*<span class="star"><i class="spark"><\/i><\/span><\/button>/);
  assert.deepEqual(validateFreeDesign(decorativeSibling), decorativeSibling, 'Structural repairs are idempotent on storage/read');
  for (const addition of ['<script>alert(1)</script>', '<span onclick="bad()"></span>', '<img src="https://bad.test"/>', '<button data-act="tap"></button>']) {
    assert.throws(() => validateFreeDesign({ ...card.design, html: addition + card.design!.html }));
  }
  assert.throws(() => validateFreeDesign({ ...card.design, html: card.design!.html.replace('<div data-slot="controls"></div>', '') }), /requires/);
  for (const css of ['.design{background:url(https://evil.test)}', '.design + body{color:red}', '.design{color:red!important}', '@import "evil";', '.design::before{content:"extra words"}']) {
    assert.throws(() => validateFreeDesign({ ...card.design, css: css + card.design!.css }));
  }
  assert.throws(() => validateFreeDesign({ ...card.design, palette: { ground:'#eee', ink:'#fff', accent:'#abc' } }), /contrast/);
  assert.throws(() => validateFreeDesign({ ...card.design, html: card.design!.html.replace('data-act="tap"', 'onclick="alert(1)"') }));
  assert.throws(() => validateFreeDesign({ ...card.design, css: card.design!.css.replace('[data-revealed] ', '') }), /visually changes/);
  let attempts = 0;
  const generated = await generateInteractiveCard({ apiKey: 'test', brief: { message: card.lines[0], signed: 'Em' } }, async (_url, init) => {
    attempts++;
    if (attempts === 1) return success({ ...card, reveal: '' });
    const input = JSON.parse(init?.body as string).input;
    assert.match(input[1].content, /last response was rejected/);
    assert.equal(input[2].role, 'assistant');
    assert.equal(JSON.parse(input[2].content).reveal, '', 'Repair gets the rejected design, not just an error string');
    assert.match(input[3].content, /Keep its personal content and original artwork/);
    return success({ ...card, script: 'alert(1)' });
  });
  assert.equal(attempts, 2);
  assert.equal(generated.model, 'html-v2:grok-4-7');
  assert.deepEqual(generated.document, card);
  attempts = 0;
  const restored = await generateInteractiveCard({ apiKey: 'test', brief: { message: 'Do not lose these words.' } }, async () => {
    attempts++;
    return success(card);
  });
  assert.equal([restored.document.headline, ...restored.document.lines].join(' ').trim(), 'Do not lose these words.');
  assert.deepEqual(restored.document.design, card.design, 'Text restoration preserves the original illustration');
  assert.equal(attempts, 1, 'Sender wording is restored without another provider call');
  attempts = 0;
  await assert.rejects(generateInteractiveCard({ apiKey: 'test', brief: {} }, async () => {
    attempts++;
    return new Response('', { status: 402 });
  }));
  assert.equal(attempts, 1, 'No retry on exhausted provider funds');
  const revised = await generateInteractiveCard({ apiKey: 'test', brief: {}, previous: card, feedback: 'Make the surprise warmer.' }, async (_url, init) => {
    assert.deepEqual(JSON.parse(JSON.parse(init?.body as string).input[1].content).previous, card);
    return success({ ...card, reveal: 'Fresh cookies, just for you.' });
  });
  assert.equal(revised.document.reveal, 'Fresh cookies, just for you.');
  const repeated = await generateInteractiveCard({ apiKey: 'test', brief: { message: card.headline } }, async () => success({ ...card, lines: [card.headline] }));
  assert.deepEqual(repeated.document.lines, [], 'Do not set the same short message twice');
  const deliberate = await generateInteractiveCard({ apiKey: 'test', brief: { message: `${card.headline} ${card.headline}` } }, async () => success({ ...card, lines: [card.headline] }));
  assert.deepEqual(deliberate.document.lines, [card.headline], 'Preserve the sender\'s intentional repetition');
  const chinese = await generateInteractiveCard({ apiKey: 'test', brief: { message: '生日快乐！愿你自在。' } }, async () => success({ ...card, headline: '生日快乐！', lines: ['愿你自在。'], language: 'zh-CN' }));
  assert.deepEqual(chinese.document.lines, ['愿你自在。'], 'CJK paragraph boundaries are not missing text');
  const punctuation = await generateInteractiveCard({ apiKey: 'test', brief: { message: '小满，和你一起，把平凡的日子过成诗。' } }, async () => success({ ...card, headline: '小满，和你一起', lines: ['把平凡的日子过成诗。'], language: 'zh-CN' }));
  assert.equal(punctuation.document.headline + punctuation.document.lines.join(''), '小满，和你一起，把平凡的日子过成诗。', 'Restore exact sender punctuation across a design line break');
  const { html, css, ...metadata } = card.design!;
  const separated = `===CARD_JSON===\n${JSON.stringify({ ...card, design: metadata })}\n===CARD_HTML===\n${html}\n===CARD_CSS===\n${css}`;
  const unescaped = await generateInteractiveCard({ apiKey: 'test', brief: { signed: 'Em' } }, async () => success(separated));
  assert.deepEqual(unescaped.document, card, 'Literal HTML/CSS wire format avoids nested JSON escaping failures');
  console.log('Interactive cards passed: formats, quota parity, resume, validation/repair, text fidelity, safe rendering, and revisions.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
