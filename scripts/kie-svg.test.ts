import assert from 'node:assert/strict';
import { requestKieSvg, requestKieStructured } from '../src/lib/kie-svg';

const options = { model: 'gpt-6-luna', systemPrompt: 'Design an SVG', userPrompt: 'Happy birthday', apiKey: 'test-key' };
const success = () => new Response(JSON.stringify({
  status: 'completed',
  output: [{ type: 'message', content: [{ type: 'output_text', text: '<svg viewBox="0 0 480 760"><text>Hi</text></svg>' }] }],
  usage: { input_tokens: 10, output_tokens: 20 },
}));

async function main() {
  for (const [model, provider] of [['deepseek-v4-1-flash','openai'], ['gpt-6-2-sol','codex'], ['grok-4-6','grok'], ['gpt-6-sol','codex']]) {
    let calls = 0;
    const result = await requestKieSvg({ ...options, model }, async (url, init) => {
      calls++;
      assert.equal(url, `https://api.kie.ai/${provider}/v1/responses`);
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer test-key');
      assert.deepEqual(JSON.parse(init?.body as string), {
        model, input: [{ role: 'system', content: options.systemPrompt }, { role: 'user', content: options.userPrompt }],
        stream: false, reasoning: { effort: 'low' },
      });
      return success();
    });
    assert.equal(calls, 1);
    assert.equal(result.model, model);
    assert.equal(result.tokensUsed, 30);
    assert.match(result.svgContent, /xmlns=/);
  }

  const gemini = await requestKieSvg({ ...options, model: 'gemini-4-hydrogen-openai' }, async (url, init) => {
    assert.equal(url, 'https://api.kie.ai/gemini-4-hydrogen-openai/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.messages.map((message: { role: string }) => message.role), ['system', 'user']);
    assert.equal(body.reasoning_effort, 'low');
    return Response.json({ choices: [{ message: { content: '<svg viewBox="0 0 480 760"><text>Hi</text></svg>' } }],
      usage: { prompt_tokens: 5, completion_tokens: 10 } });
  });
  assert.equal(gemini.tokensUsed, 15);
  const failures: Array<typeof fetch> = [
    async () => new Response('', { status: 503 }),
    async () => { throw new TypeError('fetch failed'); },
    async () => new Response('not JSON'),
    async () => new Response(JSON.stringify({ error: { message: 'upstream failed' } })),
    async () => new Response(JSON.stringify({ status: 'incomplete' })),
    async () => new Response(JSON.stringify({ output: [] })),
    // A closing SVG tag alone does not make this malformed animation valid.
    async () => new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: '<svg viewBox="0 0 480 760"><text>Hi</text><animate on the text</svg>' }] }] })),
    async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }),
  ];
  for (const fail of failures) {
    const calls: string[] = [];
    const result = await requestKieSvg({ ...options, timeoutMs: 5 }, async (url, init) => {
      calls.push(String(url));
      if (calls.length === 1) return fail(url, init);
      assert.equal(JSON.parse(init?.body as string).model, 'grok-4-7');
      return success();
    });
    assert.deepEqual(calls, ['https://api.kie.ai/codex/v1/responses', 'https://api.kie.ai/grok/v1/responses']);
    assert.equal(result.model, 'grok-4-7');
  }
  let attempts = 0;
  await assert.rejects(requestKieSvg(options, async () => {
    attempts++;
    return new Response('', { status: 502 });
  }), /grok-4-7 error 502/);
  assert.equal(attempts, 2);
  attempts = 0;
  await assert.rejects(requestKieSvg(options, async () => {
    attempts++;
    return new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: '<svg viewBox="0 0 480 760"><g></svg>' }] }] }));
  }), /Invalid SVG/);
  assert.equal(attempts, 2, 'Invalid primary and fallback must fail, never report success');
  for (const status of [400, 401, 402, 403]) {
    let calls = 0;
    await assert.rejects(requestKieSvg(options, async () => {
      calls++;
      return new Response('', { status });
    }));
    assert.equal(calls, 1, `HTTP ${status} must not trigger another paid attempt`);
  }
  let envelopeAttempts = 0;
  await assert.rejects(requestKieSvg(options, async () => {
    envelopeAttempts++;
    return Response.json({ code: 402, msg: 'Insufficient credits' });
  }), /402: Insufficient credits/);
  assert.equal(envelopeAttempts, 1, 'A provider error in an HTTP 200 response must retain its billing semantics');
  let limitedAttempts = 0;
  await assert.rejects(requestKieSvg(options, async () => {
    limitedAttempts++;
    return new Response('', { status: 429 });
  }));
  assert.equal(limitedAttempts, 2, 'Rate limiting allows exactly one alternate-model attempt');
  let creditAttempts = 0;
  await assert.rejects(requestKieSvg(options, async () => {
    creditAttempts++;
    return new Response(JSON.stringify({ error: { message: 'Insufficient balance' } }));
  }));
  assert.equal(creditAttempts, 1);
  const deadlines: number[] = [];
  const originalTimeout = global.setTimeout;
  global.setTimeout = ((handler: (...args: any[]) => void, timeout?: number) => {
    deadlines.push(timeout!);
    return originalTimeout(handler, timeout === 180000 ? 5 : 10);
  }) as typeof setTimeout;
  try {
    let attempts = 0;
    await assert.rejects(requestKieStructured({ ...options, timeoutMs: 180000, fallbackTimeoutMs: 90000 }, text => text, async (_url, init) => {
      if (++attempts === 1) return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
      });
      return new Response('', { status: 500 });
    }), error => {
      assert.match(String(error), /gpt-6-luna timed out after 180000ms/);
      assert.match(String(error), /grok-4-7 error 500/);
      return true;
    });
    assert.deepEqual(deadlines, [180000, 90000], 'HTML deadline stays below the 300-second route budget, including fallback');
  } finally { global.setTimeout = originalTimeout; }
  console.log('Kie SVG primary and fallback tests passed');
}

main().catch(error => { console.error(error); process.exit(1); });
