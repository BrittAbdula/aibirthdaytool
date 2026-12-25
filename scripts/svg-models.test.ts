import assert from 'node:assert/strict';

import {
  FREE_SVG_MODEL, freeExperimentModel, FREE_MODEL_GROUPS,
  PREMIUM_SVG_MODEL,
  getSvgGenerationModel,
} from '../src/lib/svg-models';

assert.equal(FREE_SVG_MODEL, 'gpt-6-2-sol');
assert.equal(PREMIUM_SVG_MODEL, 'gpt-6-sol');
assert.equal(getSvgGenerationModel('FREE'), 'gpt-6-2-sol');
assert.equal(getSvgGenerationModel('PREMIUM'), 'gpt-6-sol');
assert.equal(getSvgGenerationModel('HM'), 'gpt-6-2-sol');

console.log('svg model helpers passed');

async function checkAllocation() {
  assert.deepEqual(FREE_MODEL_GROUPS.map(group => [group.model, group.percent]), [
    ['gpt-6-2-sol', 80], ['gemini-4-hydrogen-openai', 20],
  ]);
  assert.equal(await freeExperimentModel('returning-0'), 'gpt-6-2-sol', 'former DeepSeek bucket 31');
  assert.equal(await freeExperimentModel('returning-4'), 'gpt-6-2-sol', 'existing GPT bucket 69');
  assert.equal(await freeExperimentModel('returning-2'), 'gemini-4-hydrogen-openai', 'existing Gemini bucket 94');
  const counts = new Map<string, number>();
  for (let i = 0; i < 5000; i++) {
    const id = 'member-' + i;
    const model = await freeExperimentModel(id);
    assert.equal(await freeExperimentModel(id), model);
    counts.set(model, (counts.get(model) ?? 0) + 1);
  }
  for (const { model, percent } of FREE_MODEL_GROUPS) {
    assert.ok(Math.abs((counts.get(model) ?? 0) / 50 - percent) < 2);
  }
}
checkAllocation().catch(error => { console.error(error); process.exitCode = 1; });
