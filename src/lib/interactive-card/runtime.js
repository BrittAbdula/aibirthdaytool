// Trusted, finite interaction shared by every generated card. No model scripts.
(() => {
  // A slow font stylesheet must never block the interaction script.
  const fonts = document.getElementById('card-fonts');
  if (fonts) {
    const enableFonts = () => { fonts.media = 'all'; requestAnimationFrame(() => window.__protectCard?.()); };
    fonts.addEventListener('load', enableFonts, { once: true });
    if (fonts.sheet) enableFonts();
  }
  const root = document.documentElement;
  const action = document.querySelector('[data-act]');
  const reveal = document.querySelector('[data-slot="reveal"]');
  const hint = document.querySelector('.touch-hint');
  const replay = document.querySelector('.replay');
  const still = root.hasAttribute('data-still');
  let timer = 0;
  let frame = 0;
  let started = 0;
  function report(event) {
    if (!still && window.parent !== window) window.parent.postMessage({
      type: 'mewtru-interactive', event, corrections: window.__cardQualityReport?.corrections || [],
    }, '*');
  }
  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    action.style.setProperty('--hold', '0');
  }
  function open() {
    const alreadyOpen = root.hasAttribute('data-revealed');
    cancel();
    root.removeAttribute('data-pending');
    root.setAttribute('data-revealed', '');
    action.setAttribute('data-done', '');
    action.setAttribute('aria-expanded', 'true');
    reveal.removeAttribute('aria-hidden');
    hint.hidden = true;
    replay.hidden = still;
    window.__protectCard?.();
    if (!alreadyOpen) report('reveal');
  }
  function reset() {
    cancel();
    root.removeAttribute('data-revealed');
    root.setAttribute('data-pending', '');
    action.removeAttribute('data-done');
    action.setAttribute('aria-expanded', 'false');
    reveal.setAttribute('aria-hidden', 'true');
    hint.hidden = false;
    replay.hidden = true;
    window.__protectCard?.();
  }
  if (still) { open(); return; }
  reset();
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data === 'mewtru-interactive-ready') report('ready');
  });
  report('ready');
  // Sandboxed iframe key events do not bubble to a preview dialog's close handler.
  document.addEventListener('keydown', event => { if (event.key === 'Escape') { cancel(); report('dismiss'); } });
  action.addEventListener('click', e => {
    // Native keyboard/assistive clicks open immediately, including hold cards.
    if (action.dataset.act === 'tap' || e.detail === 0) open();
  });
  if (action.dataset.act === 'hold') {
    action.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      cancel();
      action.setPointerCapture(e.pointerId);
      started = performance.now();
      const tick = () => {
        action.style.setProperty('--hold', String(Math.min(1, (performance.now() - started) / 1100)));
        frame = requestAnimationFrame(tick);
      };
      tick();
      timer = setTimeout(open, 1100);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(event => action.addEventListener(event, cancel));
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  }
  // The visible hint doubles as a tap alternative for people who cannot hold.
  hint.addEventListener('click', open);
  replay.addEventListener('click', () => { reset(); report('replay'); action.focus(); });
})();
