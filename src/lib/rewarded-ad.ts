import { REWARD_MINIMUM_WAIT_MS } from './pricing/quota';

// The three-second card is funded by us, independently of Google's reward event.
interface RewardedSlot { }
interface RewardedEvent { slot: RewardedSlot; isEmpty?: boolean; makeRewardedVisible?: () => boolean }
interface PublisherAds {
  addEventListener(name: string, listener: (event: RewardedEvent) => void): void;
  removeEventListener(name: string, listener: (event: RewardedEvent) => void): void;
}
interface GoogleTag {
  cmd: { push(callback: () => void): void };
  enums: { OutOfPageFormat: { REWARDED: unknown } };
  defineOutOfPageSlot(path: string, format: unknown): (RewardedSlot & { addService(service: PublisherAds): void }) | null;
  pubads(): PublisherAds;
  enableServices(): void;
  display(slot: RewardedSlot): void;
  destroySlots(slots: RewardedSlot[]): void;
}
let scriptPromise: Promise<void> | undefined;
function loadTag(): Promise<void> {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<void>((resolve, reject) => {
    const win = window as unknown as { googletag: GoogleTag };
    win.googletag = win.googletag || { cmd: [] } as unknown as GoogleTag;
    const script = document.createElement('script');
    script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    script.async = true;
    const timer = setTimeout(() => { script.remove(); reject(new Error('Ads could not load. Please try again later.')); }, 15000);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Ads are unavailable. Please try again later.')); };
    document.head.appendChild(script);
  }).catch(error => { scriptPromise = undefined; throw error; });
  return scriptPromise;
}

export interface PreparedRewardedAd {
  show(): Promise<void>;
  dispose(): void;
}

/** Loading never displays an ad. Only an explicit call to show opts the user in. */
export async function prepareRewardedAd(
  adUnit: string, signal: AbortSignal, onUnavailable: () => void,
): Promise<PreparedRewardedAd> {
  await loadTag();
  return new Promise((resolve, reject) => {
    const tag = (window as unknown as { googletag: GoogleTag }).googletag;
    let slot: RewardedSlot | null = null;
    let service: PublisherAds | undefined;
    let shownAt: number | undefined;
    let ready = false;
    let settled = false;
    let resolveViewing: (() => void) | undefined;
    let rejectViewing: ((error: Error) => void) | undefined;
    const listeners: [string, (event: RewardedEvent) => void][] = [];
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      for (const [name, listener] of listeners) service?.removeEventListener(name, listener);
      if (slot) tag.destroySlots([slot]);
      onUnavailable();
      if (!ready) reject(error || new Error('No ad is available right now.'));
      if (error) rejectViewing?.(error);
      else resolveViewing?.();
    };
    const abort = () => finish(new Error('The ad session was canceled.'));
    let timer = setTimeout(() => finish(new Error('No ad is available right now.')), 20000);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) { abort(); return; }
    tag.cmd.push(() => {
      if (settled) return;
      try {
        const rewarded = tag.defineOutOfPageSlot(adUnit, tag.enums.OutOfPageFormat.REWARDED);
        if (!rewarded) { finish(new Error('Rewarded ads are unavailable on this device.')); return; }
        slot = rewarded;
        service = tag.pubads();
        const on = (name: string, listener: (event: RewardedEvent) => void) => {
          const matching = (event: RewardedEvent) => { if (event.slot === slot) listener(event); };
          listeners.push([name, matching]);
          service!.addEventListener(name, matching);
        };
        on('rewardedSlotReady', event => {
          if (ready) return;
          if (!event.makeRewardedVisible) { finish(new Error('No ad is available right now.')); return; }
          ready = true;
          clearTimeout(timer);
          timer = setTimeout(() => finish(new Error('The ad session expired. Please try again.')), 300000);
          resolve({
            dispose: abort,
            show: () => {
              if (settled || shownAt !== undefined) return Promise.reject(new Error('This ad is no longer available.'));
              return new Promise<void>((resolve, reject) => {
                resolveViewing = resolve;
                rejectViewing = reject;
                try {
                  // Count from opening the actual ad, never from preloading or clicking.
                  shownAt = performance.now();
                  if (!event.makeRewardedVisible?.()) {
                    finish(new Error('The ad could not be opened. Please try again.'));
                    return;
                  }
                  clearTimeout(timer);
                  timer = setTimeout(() => finish(new Error('The ad session expired. Please try again.')), 300000);
                } catch { finish(new Error('The ad could not be opened. Please try again.')); }
              });
            },
          });
        });
        on('slotRenderEnded', event => { if (event.isEmpty) finish(new Error('No ad is available right now.')); });
        on('rewardedSlotClosed', () => finish(
          shownAt !== undefined && performance.now() - shownAt >= REWARD_MINIMUM_WAIT_MS
            ? undefined : new Error('View the ad for at least 3 seconds before closing it. No card was added.'),
        ));
        rewarded.addService(service);
        tag.enableServices();
        tag.display(rewarded);
      } catch { finish(new Error('The ad could not be shown. Please try again later.')); }
    });
  });
}
