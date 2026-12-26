import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import Module from 'node:module';

const requests = new AsyncLocalStorage<{ ctx: object }>();
let created = 0;
const neonConfig: { fetchFunction?: typeof fetch } = {};
class FakePrismaClient {
  readonly id = ++created;
  user = { findUnique: async () => this.id };
  async $queryRaw() { return this.id; }
}
const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
const originalLoad = loader._load;
const originalDatabaseUrl = process.env.DATABASE_URL;
process.env.DATABASE_URL = 'postgresql://test:test@example.test/test';
loader._load = function(request, ...args) {
  if (request === '@prisma/client') return { PrismaClient: FakePrismaClient };
  if (request === '@prisma/adapter-neon') return { PrismaNeon: class {}, PrismaNeonHttp: class {} };
  if (request === '@neondatabase/serverless') return { neonConfig };
  if (request === '@opennextjs/cloudflare') return { getCloudflareContext() {
    const context = requests.getStore();
    if (!context) throw new Error('Outside Worker');
    return context;
  } };
  return originalLoad.call(this, request, ...args);
};

async function main() {
  try {
    const { prisma } = require('../src/lib/prisma');
    const first = {};
    const second = {};
    const [a, b] = await Promise.all([first, second].map(ctx => requests.run({ ctx }, async () => {
      const before = await prisma.user.findUnique();
      await new Promise(resolve => setTimeout(resolve, 5));
      assert.equal(await prisma.$queryRaw(), before, 'all queries in one request must use the same client');
      return before;
    })));
    assert.notEqual(a, b, 'concurrent requests must not share Prisma initialization or connection state');
    assert.equal(await requests.run({ ctx: first }, () => prisma.$queryRaw()), a, 'reuse within the originating context');
    const nodeClient = await prisma.$queryRaw();
    assert.equal(await prisma.$queryRaw(), nodeClient, 'Node scripts may reuse a process client');
    assert.notEqual(nodeClient, a, 'build-time clients must not leak into Worker requests');
    const originalFetch = globalThis.fetch;
    const originalTimeout = AbortSignal.timeout;
    const signals: AbortSignal[] = [];
    const deadlines: number[] = [];
    AbortSignal.timeout = (ms: number) => { deadlines.push(ms); return originalTimeout(5); };
    globalThis.fetch = async (_input, init) => {
      const signal = init!.signal!;
      signals.push(signal);
      return new Promise<Response>((_resolve, reject) => {
        if (signal.aborted) reject(signal.reason);
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    };
    try {
      // Keep Node alive while its unref'ed AbortSignal timeout is pending.
      const keepAlive = setInterval(() => {}, 1000);
      try {
        await assert.rejects(neonConfig.fetchFunction!('https://example.test/query'), { name: 'TimeoutError' });
        await assert.rejects(neonConfig.fetchFunction!('https://example.test/query'), { name: 'TimeoutError' });
        assert.notEqual(signals[0], signals[1], 'each query needs a fresh deadline');
        assert.deepEqual(deadlines, [15000, 15000]);
        const upstream = new AbortController();
        upstream.abort(new Error('request canceled'));
        await assert.rejects(neonConfig.fetchFunction!('https://example.test/query', { signal: upstream.signal }), /request canceled/);
      } finally { clearInterval(keepAlive); }
    } finally {
      globalThis.fetch = originalFetch;
      AbortSignal.timeout = originalTimeout;
    }
    console.log('Prisma request isolation and database deadline checks passed');
  } finally {
    loader._load = originalLoad;
    if (originalDatabaseUrl === undefined) Reflect.deleteProperty(process.env, 'DATABASE_URL');
    else process.env.DATABASE_URL = originalDatabaseUrl;
  }
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
