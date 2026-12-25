import assert from 'node:assert/strict';
import { prepareRewardedAd } from '../src/lib/rewarded-ad';

async function main() {
  const handlers = new Map<string, (event: any) => void>();
  let activeSlot: object = {};
  let supported = true;
  let destroyed = 0;
  let opened = 0;
  let now = 0;
  let unavailable = 0;
  const service = {
    addEventListener: (name: string, handler: (event: any) => void) => handlers.set(name, handler),
    removeEventListener: (name: string) => handlers.delete(name),
  };
  const tag = {
    cmd: { push: (fn: () => void) => fn() },
    enums: { OutOfPageFormat: { REWARDED: 3 } },
    defineOutOfPageSlot: () => { activeSlot = { addService: () => undefined }; return supported ? activeSlot : null; },
    pubads: () => service, enableServices: () => undefined, display: () => undefined,
    destroySlots: () => destroyed++,
  };
  Object.assign(globalThis, {
    window: { googletag: tag },
    document: { createElement: () => ({ remove: () => undefined }), head: { appendChild: (script: any) => queueMicrotask(() => script.onload()) } },
  });
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const emit = (name: string, extra = {}) => handlers.get(name)?.({ slot: activeSlot, ...extra });
  const prepare = (controller = new AbortController()) => prepareRewardedAd('/123/test', controller.signal, () => unavailable++);
  const ready = (canOpen = true) => emit('rewardedSlotReady', { makeRewardedVisible: () => { opened++; return canOpen; } });

  let isReady = false;
  const loading = prepare().then(ad => { isReady = true; return ad; });
  await tick();
  assert.equal(isReady, false, 'Loading cannot expose an ad entry');
  emit('rewardedSlotReady', { slot: {}, makeRewardedVisible: () => true });
  await tick();
  assert.equal(isReady, false, 'Ignore another slot becoming ready');
  ready();
  const ad = await loading;
  assert.equal(opened, 0, 'Preloading does not display an ad without opt-in');
  now = 10000;
  let finished = false;
  const viewing = ad.show().then(() => { finished = true; });
  assert.equal(opened, 1);
  await assert.rejects(ad.show(), /no longer available/);
  now = 13000;
  emit('rewardedSlotClosed', { slot: {} });
  await tick();
  assert.equal(finished, false, 'Another ad closing cannot grant a card');
  emit('rewardedSlotClosed');
  await viewing;
  assert.equal(destroyed, 1);
  assert.equal(unavailable, 1);
  assert.equal(handlers.size, 0, 'All listeners are cleaned up');
  ad.dispose();
  assert.equal(destroyed, 1, 'Cleanup is idempotent');

  const earlyLoading = prepare();
  await tick(); ready();
  const early = await earlyLoading;
  now = 50000; // Waiting before opening must not qualify.
  const earlyRejected = assert.rejects(early.show(), /at least 3 seconds/);
  now += 2999;
  emit('rewardedSlotGranted'); // Google grant does not bypass the site's three-second rule.
  emit('rewardedSlotClosed');
  await earlyRejected;

  const empty = assert.rejects(prepare(), /No ad is available/);
  await tick(); emit('slotRenderEnded', { isEmpty: true }); await empty;
  supported = false;
  await assert.rejects(prepare(), /unavailable on this device/);
  supported = true;
  const cannotOpen = prepare();
  await tick(); ready(false);
  await assert.rejects((await cannotOpen).show(), /could not be opened/);

  const controller = new AbortController();
  const canceled = assert.rejects(prepare(controller), /canceled/);
  controller.abort();
  await canceled;
  const queued: (() => void)[] = [];
  tag.cmd.push = fn => { queued.push(fn); };
  const queuedController = new AbortController();
  const queuedCanceled = assert.rejects(prepare(queuedController), /canceled/);
  await tick(); queuedController.abort(); await queuedCanceled;
  const destroyedBeforeQueue = destroyed;
  queued.forEach(fn => fn());
  assert.equal(destroyed, destroyedBeforeQueue, 'Aborted loads never create a late slot');
  tag.cmd.push = fn => fn();

  const disposable = prepare();
  await tick(); ready();
  const disposed = await disposable;
  disposed.dispose();
  await assert.rejects(disposed.show(), /no longer available/);
  const active = prepare();
  await tick(); ready();
  const activeAd = await active;
  const activeRejected = assert.rejects(activeAd.show(), /canceled/);
  activeAd.dispose();
  await activeRejected;
  assert.equal(handlers.size, 0);
  console.log('Rewarded ad tests passed: ready-only entry, opt-in, 3-second boundary, no fill, early close, failed display, foreign slots, duplicate use, cancellation and cleanup');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
