import assert from 'node:assert/strict';
import Module from 'node:module';

const documentTarget = Object.assign(new EventTarget(), { visibilityState: 'visible' });
const windowTarget = new EventTarget();
let status = 'unauthenticated';
let refreshCount = 0;
let effect: (() => void | (() => void)) | undefined;
const update = async () => { refreshCount++; };

const loader = Module as unknown as { _load: (request: string, ...args: any[]) => any };
const originalLoad = loader._load;
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
loader._load = function(request, ...args) {
  if (request === 'react') return { useEffect: (callback: typeof effect) => { effect = callback; } };
  if (request === 'next-auth/react') return { useSession: () => ({ status, update }) };
  return originalLoad.call(this, request, ...args);
};
Object.defineProperty(globalThis, 'document', { configurable: true, value: documentTarget });
Object.defineProperty(globalThis, 'window', { configurable: true, value: windowTarget });

try {
  const { SessionSync } = require('../src/components/SessionSync');

  SessionSync();
  const cleanup = effect!();
  assert.equal(refreshCount, 0, 'mount must not retry anonymous sessions in a loop');

  documentTarget.visibilityState = 'hidden';
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  windowTarget.dispatchEvent(new Event('online'));
  assert.equal(refreshCount, 0, 'background tabs should not refresh');

  documentTarget.visibilityState = 'visible';
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  assert.equal(refreshCount, 1, 'returning to a signed-out tab must recheck a potentially stale session');

  windowTarget.dispatchEvent(new Event('online'));
  assert.equal(refreshCount, 2, 'reconnecting must recover a failed initial session request');

  cleanup!();
  documentTarget.dispatchEvent(new Event('visibilitychange'));
  windowTarget.dispatchEvent(new Event('online'));
  assert.equal(refreshCount, 2, 'unmount must remove both listeners');

  for (const nextStatus of ['loading', 'authenticated']) {
    status = nextStatus;
    SessionSync();
    assert.equal(effect!(), undefined);
    documentTarget.dispatchEvent(new Event('visibilitychange'));
    windowTarget.dispatchEvent(new Event('online'));
  }
  assert.equal(refreshCount, 2, 'leave loading and authenticated refreshes to NextAuth');
  console.log('session sync checks passed');
} finally {
  loader._load = originalLoad;
  for (const [key, descriptor] of [['document', originalDocument], ['window', originalWindow]] as const) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
}
