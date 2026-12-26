/**
 * An in-memory Postgres that answers like Neon does, over HTTP and WebSocket, so
 * tests can run the app's real Prisma client and really write. Nothing leaves the
 * machine: any other request fails.
 */
import { execFileSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { neonConfig } from '@neondatabase/serverless';

const OIDS = Array.from({ length: 5000 }, (_, oid) => oid);
const asText = Object.fromEntries(OIDS.map(oid => [oid, (value: unknown) => typeof value === 'string' ? value : String(value)]));

function message(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(5);
  head.write(type);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
}

function int32(value: number): Buffer {
  const buffer = Buffer.alloc(4);
  buffer.writeInt32BE(value);
  return buffer;
}

export async function startFakeNeon(): Promise<PGlite> {
  process.env.TZ = 'UTC';
  process.env.DATABASE_URL = 'postgresql://test:test@fake.neon.tech/test';
  const schema = execFileSync('node_modules/.bin/prisma',
    ['migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma', '--script'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const db = new PGlite();
  await db.exec(`SET TIME ZONE 'UTC'; ${schema}`);

  globalThis.fetch = async (input, init) => {
    if (!String(input).includes('neon.tech')) throw new Error(`Unexpected request to ${input}`);
    const { query, params } = JSON.parse(String(init?.body));
    try {
      const result = await db.query(query, params, { rowMode: 'array', parsers: asText, serializers: asText });
      return Response.json({
        command: query.trim().split(/\s/)[0], rowCount: result.affectedRows || result.rows.length, rowAsArray: true, rows: result.rows,
        fields: result.fields.map(field => ({ ...field, tableID: 0, columnID: 0, dataTypeSize: -1, dataTypeModifier: -1, format: 'text' })),
      });
    } catch (error) {
      const { message: text, code } = error as { message: string; code?: string };
      return Response.json({ message: text, code, severity: 'ERROR' }, { status: 400 });
    }
  };

  class FakeSocket extends EventTarget {
    readyState = 0;
    binaryType = 'arraybuffer';
    private received = Buffer.alloc(0);
    private step: 'startup' | 'password' | 'ready' = 'startup';
    private queue = Promise.resolve();

    constructor() {
      super();
      setTimeout(() => { this.readyState = 1; this.dispatchEvent(new Event('open')); }, 0);
    }

    send(data: Uint8Array) {
      this.received = Buffer.concat([this.received, Buffer.from(data)]);
      this.queue = this.queue.then(() => this.answer());
    }

    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      setTimeout(() => this.dispatchEvent(new Event('close')), 0);
    }

    private emit(data: Uint8Array) {
      this.dispatchEvent(Object.assign(new Event('message'), { data: new Uint8Array(data).buffer }));
    }

    /** One whole message, or nothing until the rest of it arrives. */
    private take(offset: number): Buffer | null {
      if (this.received.length < offset + 4) return null;
      const length = offset + this.received.readInt32BE(offset);
      if (this.received.length < length) return null;
      const next = this.received.subarray(0, length);
      this.received = this.received.subarray(length);
      return next;
    }

    private async answer() {
      if (this.step === 'startup') {
        if (!this.take(0)) return;
        this.step = 'password';
        this.emit(message('R', int32(3)));
      }
      if (this.step === 'password') {
        if (!this.take(1)) return;
        this.step = 'ready';
        this.emit(Buffer.concat([message('R', int32(0)), message('K', Buffer.concat([int32(1), int32(1)])), message('Z', Buffer.from('I'))]));
      }
      for (let next = this.take(1); next; next = this.take(1)) {
        if (String.fromCharCode(next[0]) === 'X') return this.close();
        const reply = await db.execProtocolRaw(new Uint8Array(next));
        if (reply.length) this.emit(reply);
      }
    }
  }
  neonConfig.webSocketConstructor = FakeSocket;
  return db;
}
