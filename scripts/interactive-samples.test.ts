import assert from 'node:assert/strict';
import fs from 'node:fs';
import { INTERACTIVE_SAMPLES, sampleAttribution, sampleForOccasion } from '../src/lib/interactive-samples';
import { parseInteractiveCard, FREE_CARD_KIND } from '../src/lib/interactive-card/document';
for (const sample of INTERACTIVE_SAMPLES) {
  const document = parseInteractiveCard(JSON.parse(fs.readFileSync(`src/data/interactive-samples/${sample.id}.json`, 'utf8')));
  assert.equal(document?.kind, FREE_CARD_KIND);
  const html = fs.readFileSync(`public/samples/interactive/${sample.id}.html`, 'utf8');
  assert.match(html, /data-pending/);
  assert.doesNotMatch(html, /data-still data-revealed|tokensUsed|gpt-6|durationMs/);
  assert.ok(fs.statSync(`public/samples/interactive/${sample.id}.jpg`).size < 60000);
}
assert.equal(sampleForOccasion('thank-you').id, 'quilt-thanks');
assert.equal(sampleForOccasion('anniversary').id, 'constellation-love');
assert.equal(sampleAttribution({sampleId:'private-card',surface:'homepage'}), null);
assert.equal(sampleAttribution({sampleId:'skate-birthday',surface:'recipient'}), null);
assert.deepEqual(sampleAttribution({sampleId:'skate-birthday',surface:'homepage',message:'discard me'}), {sampleId:'skate-birthday',surface:'homepage'});
console.log('Six original samples validated: hidden surprise, bounded covers, occasion matching, and public attribution allowlist.');
