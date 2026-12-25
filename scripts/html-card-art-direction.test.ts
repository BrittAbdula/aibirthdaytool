import assert from 'node:assert/strict';
import { buildPersonalizationBrief } from '../src/lib/card-brief';
import { inferDirectionHeuristically } from '../src/lib/emotion-director';
import { EMOTION_REGISTERS } from '../src/lib/emotion-registers';
import { buildArtDirectionPrompt, getCardArtDirection } from '../prototypes/html-cards/art-direction';
import { buildHtmlSystemPrompt, buildHtmlUserPrompt } from '../prototypes/html-cards/html-prompt';

const birthday = inferDirectionHeuristically(buildPersonalizationBrief({
  cardType: 'birthday', recipientName: 'Luna', message: 'HAPPY BIRTHDAY LUNA!!! 🎉🎉🎉',
}, 'birthday'), 2);
const original = JSON.stringify(birthday);

// Every existing emotional register gets a usable reference; birthday styling
// may specialize gushing love without turning a serious apology into a party.
for (const register of Object.values(EMOTION_REGISTERS)) {
  const direction = { ...birthday, register: register.id };
  assert.ok(getCardArtDirection('birthday', direction).reference);
  assert.ok(buildHtmlSystemPrompt('birthday', direction).includes('ART DIRECTION'));
}
assert.equal(getCardArtDirection('birthday', { ...birthday, register: 'gushing-love' }).reference, 'bold-poster');
assert.equal(getCardArtDirection('love', { ...birthday, register: 'gushing-love' }).reference, 'pink-script');
assert.equal(getCardArtDirection('sorry', { ...birthday, register: 'pleading-apology' }).reference, 'vellum');
assert.equal(getCardArtDirection('birthday', { ...birthday, register: 'sacred-blessing' }).reference, 'grove');

// Actual text density takes priority over poster-sized decoration, including
// long unbroken words and many short lines. Selection never edits the read.
assert.match(buildArtDirectionPrompt('birthday', birthday), /POSTER COMPOSITION/);
assert.match(buildArtDirectionPrompt('anniversary', { ...birthday, lines: ['x'.repeat(300)] }), /LETTER COMPOSITION/);
assert.match(buildArtDirectionPrompt('anniversary', { ...birthday, lines: ['one', 'two', 'three', 'four'] }), /LETTER COMPOSITION/);
assert.equal(JSON.stringify(birthday), original);

// Art direction preserves both stage variants and the original script/slot
// contract. Reference decks must not bring external CSS, scripts or branding.
const hindi = { ...birthday, register: 'sacred-blessing' as const, script: 'devanagari', headline: 'जन्मदिन की शुभकामनाएं' };
const system = buildHtmlSystemPrompt('birthday', hindi);
assert.match(system, /Yatra One/);
assert.match(system, /text is in devanagari script/);
assert.match(system, /Exactly one slot per headline/);
assert.match(system, /from 2:3/);
assert.doesNotMatch(system, /<link\s|<script\s|https?:\/\//);
const fixed = buildHtmlSystemPrompt('birthday', birthday, { stage: true });
assert.match(fixed, /fixed stage of exactly 360 × 640/);
assert.doesNotMatch(fixed, /anywhere from 2:3/);
assert.equal(buildHtmlUserPrompt('Keep my words 💗\nReturn only the SVG.'), 'Keep my words 💗\nReturn only the <style> block and the <main class="card"> element.');

const sharedPrompt = 'THE BRIEF\nComposition: my literal words\nTHE READ (art direction)\nWorld: our kitchen\nType: outlined SVG lettering\nComposition: a sticker collage\nTexture: photo strip\nPalette: keep these colours\nTEXT TO SET\nComposition: keep this literal line too\nReturn only the SVG.';
const htmlRead = buildHtmlUserPrompt(sharedPrompt, birthday);
assert.doesNotMatch(htmlRead, /outlined SVG lettering|a sticker collage|photo strip/);
assert.match(htmlRead, /World: our kitchen/);
assert.match(htmlRead, /Palette: keep these colours/);
assert.match(htmlRead, /Composition: my literal words/);
assert.match(htmlRead, /Composition: keep this literal line too/);
assert.match(buildHtmlUserPrompt(sharedPrompt, { ...birthday, source: 'director' }), /outlined SVG lettering/);

console.log('html card art direction passed');
