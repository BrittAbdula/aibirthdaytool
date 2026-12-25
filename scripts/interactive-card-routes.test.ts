/** Exercise real route handlers with isolated storage/provider adapters; no live account or DB writes. */
import assert from 'node:assert/strict';
import Module from 'node:module';
import { INTERACTIVE_CARD_KIND, type InteractiveCardDocument } from '../src/lib/interactive-card/document';

import { quickDocument, quickCards, type QuickType } from '../src/lib/quick-card';
import { replyLabel } from '../src/lib/card-replies';
import { freeCard } from './interactive-card-fixture';
const document: InteractiveCardDocument = { ...freeCard, closing: 'Sam' };

const originals = new Map<string, any>();
const edited = new Map<string, any>();
const testModel = 'gpt-6-2-sol';
const reservations: any[] = [];
const queued: string[] = [];
const sampleEvents: any[] = [];
let userId: string | null = 'test-user';
let invalidProvider = false;
let providerCalls = 0;
const usageRows: any[] = [];
let wordingCount = 0;
const wordingSlots = new Set<string>();
const prisma = {
  monetizationEvent: {
    count: async () => wordingCount,
    createMany: async ({ data: [event] }: any) => {
      if (wordingSlots.has(event.id)) return { count: 0 };
      wordingSlots.add(event.id);
      return { count: 1 };
    },
  },
  modelCallUsage: { create: async ({ data }: any) => { usageRows.push(data); } },
  apiLog: { upsert: async ({ create }: any) => { originals.set(create.cardId, create); }, findUniqueOrThrow: async ({ where }: any) => originals.get(where.cardId), findUnique: async ({ where }: any) => {
    const card = originals.get(where.cardId);
    return card && (!where.userId || where.userId === card.userId) ? card : null;
  } },
  editedCard: {
    findUnique: async ({ where }: any) => edited.get(where.id) || null,
    findFirst: async ({ where }: any) => edited.get(where.OR[0].id),
    updateMany: async ({ where, data }: any) => {
      const previous = edited.get(where.id);
      assert.ok(where.momentResponse.equals);
      if (previous.momentResponse) return { count: 0 };
      Object.assign(previous, data);
      return { count: 1 };
    },
    create: async ({ data }: any) => { edited.set(data.id, data); return data; },
    update: async ({ where, data }: any) => { const value = { ...edited.get(where.id), ...data }; edited.set(where.id, value); return value; },
  },
};
const mocks: Record<string, unknown> = {
  '@/lib/monetization': { recordMonetizationEvent: async (event: any) => { sampleEvents.push(event); } },
  '@/auth': { auth: async () => userId ? { user: { id: userId } } : null },
  '@/lib/prisma': { prisma },
  './prisma': { prisma },
  '@/lib/pricing/entitlements': { getEntitlements: async () => ({ canUseVideo: false, quota: { totalRemaining: 1 } }) },
  '@/lib/card-entitlements': { hasPaidCardAccess: async () => false },
  '@/lib/generation-jobs': {
    generationRequestId: async (user: string, key: string) => `${user}-${key}`,
    enqueueGeneration: async (id: string) => { queued.push(id); },
    claimGeneration: async (id: string) => { const card = originals.get(id); if (card.status !== 'pending') return false; card.status = 'processing'; return true; },
  },
  '@/lib/generation-billing': {
    reserveGeneration: async (input: any) => {
      reservations.push(input);
      originals.set(input.cardId, { ...input, userInputs: input.inputs, status: 'pending', promptVersion: input.format, paidAccess: false, freeModelV2: testModel });
      return { paidAccess: false };
    },
    updateGeneration: async (id: string, data: any) => { originals.set(id, { ...originals.get(id), ...data }); return [{ cardId: id }]; },
  },
  '@/lib/r2': { uploadSvgToR2: async () => { throw new Error('HTML must never be uploaded as SVG'); } },
  '@/lib/image': { generateCardImage: async () => { throw new Error('Wrong format'); } },
  '@/lib/image-and-video': {},
  '@/lib/svg-generation': { generateCardSvg: async () => { throw new Error('Wrong format'); } },
  nanoid: { nanoid: () => `original-${originals.size + 1}` },
};
const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
const originalLoad = loader._load;
const originalFetch = global.fetch;
loader._load = function(request, ...args) { return Object.hasOwn(mocks, request) ? mocks[request] : originalLoad.call(this, request, ...args); };

async function main() {
  process.env.KIE_API_KEY = 'isolated-test-key';
  global.fetch = async () => {
    providerCalls++;
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text',
      text: JSON.stringify(invalidProvider ? { ...document, reveal: '' } : document),
    }] }] }));
  };
  const { runGeneration } = await import('../src/lib/run-generation');
  const deliver = async (id: string) => { const jobs = mocks['@/lib/generation-jobs'] as any; if (await jobs.claimGeneration(id)) await runGeneration(id); };
  const generation = await import('../src/app/api/generate-card/route');
  const saves = await import('../src/app/api/edited-cards/route');
  const cards = await import('../src/app/api/cards/[cardId]/route');
  assert.deepEqual(Object.keys(cards).filter(key => /^[A-Z]+$/.test(key)), ['GET'], 'Originals cannot be overwritten by card id');
  const html = await import('../src/app/api/interactive-cards/[cardId]/route');
  const post = (body: unknown) => new Request('https://example.test/api/generate-card', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const context = (cardId: string) => ({ params: Promise.resolve({ cardId }) });

  userId = null;
  assert.equal((await generation.POST(post({ cardType: 'thankyou', modelId: 'Free_HTML' }))).status, 401);
  assert.equal(reservations.length, 0);
  userId = 'test-user';
  const response = await generation.POST(post({ cardType: 'thankyou', modelId: 'Free_HTML', message: document.lines[0], signed: 'Sam', requestId: 'test-request-123456', sampleAttribution: { sampleId: 'quilt-thanks', surface: 'generator' } }));
  assert.equal(response.status, 200);
  const { cardId } = await response.json();
  assert.equal(reservations[0].format, 'html');
  assert.equal(reservations[0].cost, 1);
  assert.equal(reservations[0].legacyCredits, 2);
  assert.equal(originals.get(cardId).status, 'pending');
  assert.equal(providerCalls, 0, 'Request returns before provider work');
  const repeated = await generation.POST(post({ cardType: 'thankyou', modelId: 'Free_HTML', requestId: 'test-request-123456' }));
  assert.equal((await repeated.json()).cardId, cardId);
  assert.equal(reservations.length, 1, 'Retrying the HTTP request does not reserve again');
  await deliver(cardId);
  await deliver(cardId);
  assert.equal(providerCalls, 1, 'Duplicate delivery cannot generate twice');
  assert.equal(usageRows.length, 1, 'One provider request creates one usage row');
  assert.equal(sampleEvents.length, 1, 'Completion attributed only after successful settlement');
  assert.equal(sampleEvents[0].eventType, 'interactive_sample_generation_completed');
  assert.equal(originals.get(cardId).status, 'completed');
  assert.equal(originals.get(cardId).promptVersion, `html-v2:${testModel}`);
  const original = await (await cards.GET(new Request(`https://example.test/api/cards/${cardId}?cardType=thankyou`), context(cardId))).json();
  assert.deepEqual(JSON.parse(original.editedContent), document);
  assert.equal(original.r2Url, `/api/interactive-cards/${cardId}`);

  const changed = { ...document, reveal: 'Our flowers, still growing.' };
  const save = await saves.POST(post({ cardType: 'thankyou', originalCardId: cardId, editedContent: JSON.stringify(changed), isPublic: true }));
  assert.equal(save.status, 201);
  const sentId = (await save.json()).id;
  assert.equal(edited.get(sentId).r2Url, `/api/interactive-cards/${sentId}`);
  assert.equal(edited.get(sentId).model, `html-v2:${testModel}`);
  const cardResponse = await html.GET(new Request(`https://example.test/api/interactive-cards/${sentId}`), context(sentId));
  assert.equal(cardResponse.status, 200);
  assert.match(cardResponse.headers.get('content-type')!, /text\/html/);
  assert.match(cardResponse.headers.get('content-security-policy')!, /sandbox allow-scripts/);
  assert.doesNotMatch(cardResponse.headers.get('content-security-policy')!, /allow-same-origin/);
  assert.match(await cardResponse.text(), /Our flowers, still growing\./);
  const update = await saves.POST(post({ editedCardId: sentId, originalCardId: cardId, cardType: 'thankyou', editedContent: JSON.stringify({ ...changed, closing: 'Love, Sam' }) }));
  assert.equal(update.status, 200);
  assert.equal(JSON.parse(edited.get(sentId).editedContent).closing, 'Love, Sam');
  assert.equal((await saves.POST(post({ originalCardId: cardId, editedContent: '<script>alert(1)</script>' }))).status, 400);
  edited.get(sentId).deleted = true;
  assert.equal((await html.GET(new Request('https://example.test'), context(sentId))).status, 404);
  assert.equal((await html.GET(new Request('https://example.test'), context('missing'))).status, 404);

  const replies = await import('../src/app/api/moment-response/route');
  assert.equal(edited.get(sentId).isPublic, false, 'Legacy defaults must never publish a card');
  const share = await saves.POST(post({ shareOriginal: true, originalCardId: cardId, publishToGallery: true }));
  assert.equal(share.status, 201);
  const directId = (await share.json()).id;
  assert.equal(edited.get(directId).isPublic, false);
  assert.deepEqual(JSON.parse(edited.get(directId).editedContent), document);
  assert.equal((await replies.POST(post({ cardId: directId, answer: 'smile' }))).status, 403);
  userId = 'someone-else';
  assert.equal((await saves.POST(post({ shareOriginal: true, originalCardId: cardId }))).status, 404);
  const nonOwner = await (await cards.GET(new Request('https://example.test'), context(cardId))).json();
  assert.equal(nonOwner.message, '');
  assert.equal(nonOwner.senderName, '');
  assert.equal((await saves.POST(post({ editedCardId: directId, originalCardId: cardId, publishToGallery: true }))).status, 404);
  userId = null;
  const beforeQuick = providerCalls;
  for (const type of Object.keys(quickCards) as QuickType[]) {
    const result = await saves.POST(post({ cardType: type, originalCardId: 'quick-' + type, editedContent: JSON.stringify(quickDocument(type, 'Taylor')) }));
    assert.equal(result.status, 201);
    const id = (await result.json()).id;
    assert.equal(edited.get(id).isPublic, false);
    assert.doesNotMatch(originals.get('quick-' + type).responseContent, /Taylor/);
    assert.equal((await html.GET(new Request('https://example.test'), context(id))).status, 200);
    if (type === 'sorry') {
      assert.equal((await replies.POST(post({ cardId: id, answer: 'time' }))).status, 400, 'No inbox for guests');
      Object.assign(edited.get(id), { userId: 'sender' });
      for (const answer of ['yes', 'smile', 'arbitrary text']) assert.equal((await replies.POST(post({ cardId: id, answer }))).status, 400);
      const answers = await Promise.all(['time', 'talk'].map(async answer => (await replies.POST(post({ cardId: id, answer }))).json()));
      assert.equal(answers.filter(result => result.alreadyAnswered).length, 1);
      assert.equal(replyLabel(edited.get(id).momentResponse), 'I need some time');
      const remix = await (await cards.GET(new Request('https://example.test'), context(id))).json();
      assert.equal('momentResponse' in remix, false);
    }
  }
  assert.equal(providerCalls, beforeQuick);
  userId = 'test-user';
  const optIn = await saves.POST(post({ cardType: 'thankyou', originalCardId: cardId, editedContent: JSON.stringify(changed), publishToGallery: true }));
  assert.equal(edited.get((await optIn.json()).id).isPublic, true);
  assert.equal((await generation.POST(post({ cardType: 'birthday', modelId: 'Free_SVG', writingMode: 'exact', message: 'Hi' }))).status, 400);
  assert.equal((await generation.POST(post({ cardType: 'birthday', modelId: 'Free_HTML', writingMode: 'polish', message: ' ' }))).status, 400);
  const message = '生日快乐🎈\n  Thank you,  always. '.repeat(10).trim();
  const exact = await generation.POST(post({ cardType: 'birthday', modelId: 'Free_HTML', writingMode: 'exact', message }));
  const exactId = (await exact.json()).cardId;
  await deliver(exactId);
  const preserved = JSON.parse(originals.get(exactId).responseContent);
  assert.equal([preserved.headline, ...preserved.lines].join(''), message);
  const polish = await generation.POST(post({ cardType: 'birthday', modelId: 'Free_HTML', writingMode: 'polish', message: 'A rough draft' }));
  const polishId = (await polish.json()).cardId;
  await deliver(polishId);
  assert.deepEqual(JSON.parse(originals.get(polishId).responseContent).lines, document.lines, 'Polish must allow the suggested wording');
  const callsBefore = providerCalls;
  invalidProvider = true;
  const failed = await generation.POST(post({ cardType: 'birthday', modelId: 'Free_HTML', outputFormat: 'html' }));
  const failedId = (await failed.json()).cardId;
  await deliver(failedId);
  assert.equal(providerCalls - callsBefore, 2);
  assert.equal(originals.get(failedId).status, 'failed', 'Unrepairable generation enters the existing refund settlement');
  const wording = await import('../src/app/api/card-wording/route');
  const suggestion = () => wording.POST(post({ cardType: 'birthday', part: 'surprise', detail: 'cold fries' }));
  const beforeSuggestions = providerCalls;
  userId = null;
  assert.equal((await suggestion()).status, 401);
  userId = 'test-user';
  assert.equal((await wording.POST(post({ cardType: 'birthday', part: 'surprise', detail: 'a'.repeat(801) }))).status, 400);
  wordingCount = 10;
  assert.equal((await suggestion()).status, 429);
  assert.equal(providerCalls, beforeSuggestions);
  wordingCount = 0;
  const options = ['The last fry is yours.', 'I saved you the crispy ones.', 'This time I ordered two.'];
  global.fetch = async () => Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(options) }] }] });
  const alternatives = await suggestion();
  assert.deepEqual(await alternatives.json(), { options });
  assert.equal(usageRows.at(-1).stage, 'wording');
  wordingSlots.clear();
  options[1] = options[0];
  assert.equal((await suggestion()).status, 503, 'Repeated suggestions must not replace the original words');
  console.log('Interactive route integration passed: auth, dispatch, quota, persist, read, edit, recipient CSP, deletion and failed settlement.');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  loader._load = originalLoad; global.fetch = originalFetch;
});
