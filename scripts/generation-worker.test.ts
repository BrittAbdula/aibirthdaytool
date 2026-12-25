import assert from 'node:assert/strict';
import Module from 'node:module';
const loader = Module as unknown as { _load: (name: string, ...args: any[]) => any };
const original = loader._load;
loader._load = function(name, ...args) { return name.endsWith('/.open-next/worker.js') ? { default: { fetch() {} } } : original.call(this, name, ...args); };
async function main() {
  const worker = (await import('../custom-worker')).default;
  let calls = 0, acked = 0, retries = 0, fail = false;
  const env = { AUTH_URL: 'https://example.test/', GENERATION_RECONCILE_SECRET: 'test-secret', WORKER_SELF_REFERENCE: {
    fetch: async (url: any, init: any) => {
      calls++;
      assert.equal(init.headers.authorization, 'Bearer test-secret');
      assert.match(String(url), /\/(?:process|reconcile)-generation(?:s)?\//);
      return new Response(JSON.stringify({ nextCursor: calls === 1 ? 10 : null }), { status: fail ? 503 : 200 });
    },
  } };
  const message = { body: { cardId: 'synthetic-card' }, ack: () => { acked++; }, retry: ({ delaySeconds }: any) => { assert.equal(delaySeconds, 60); retries++; } };
  await worker.queue({ messages: [message] }, env as any);
  assert.equal(acked, 1); assert.equal(retries, 0);
  fail = true;
  await worker.queue({ messages: [message] }, env as any);
  assert.equal(acked, 1); assert.equal(retries, 1);
  fail = false; calls = 0;
  await worker.scheduled({}, env as any);
  assert.equal(calls, 2, 'Cron drains all result pages');
  await assert.rejects(worker.scheduled({}, { ...env, GENERATION_RECONCILE_SECRET: '' } as any));
  console.log('Worker delivery, bounded retry, authenticated pagination, and missing-secret checks passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { loader._load = original; });
