// Runs on the actual recipient viewport, including after font swaps and reveals.
// The model controls art direction; this layer protects readable, reachable content.
(() => {
  if (!document.documentElement.hasAttribute('data-free-design')) return;
  const root = document.querySelector('.design');
  const corrections = new Set();
  const force = (node, styles) => Object.entries(styles).forEach(([key, value]) => node.style.setProperty(key, value, 'important'));
  const rgba = value => {
    if (!/^rgba?\(/.test(value)) return null;
    const values = value.match(/[\d.]+/g)?.map(Number);
    return values && values.length >= 3 ? [...values.slice(0, 3), values[3] ?? 1] : null;
  };
  const luminance = color => color.slice(0, 3).map(n => n / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);
  const readable = { 'box-sizing': 'border-box', opacity: '1', visibility: 'visible', filter: 'none', 'mix-blend-mode': 'normal',
    transform: 'none', scale: 'none', rotate: 'none', translate: 'none', animation: 'none', transition: 'none',
    'clip-path': 'none', mask: 'none', 'box-shadow': 'none', 'text-shadow': 'none', '-webkit-text-stroke': '0', 'text-indent': '0',
    'white-space': 'pre-wrap', 'overflow-wrap': 'anywhere', 'word-break': 'normal', 'writing-mode': 'horizontal-tb' };
  function protect() {
    force(root, { ...readable, display: getComputedStyle(root).display === 'grid' ? 'grid' : 'flex', position: 'relative',
      width: '100%', 'max-width': '500px', 'min-width': '0', height: 'auto', 'max-height': 'none', 'min-height': '100svh',
      margin: '0 auto', overflow: 'clip', 'flex-direction': 'column' });
    const ground = getComputedStyle(document.documentElement).backgroundColor;
    const slots = [...root.querySelectorAll(':scope > [data-slot]')];
    const textNodes = [];
    for (const slot of slots) {
      const appearance = { ...readable, visibility: slot.dataset.slot === 'reveal' && document.documentElement.hasAttribute('data-pending') ? 'hidden' : 'visible' };
      const style = getComputedStyle(slot);
      const own = rgba(style.backgroundColor);
      const paper = own?.[3] === 1 ? style.backgroundColor : ground;
      force(slot, { ...appearance, position: 'relative', inset: 'auto', 'z-index': '2', display: 'block',
        'min-width': '0', 'max-width': '100%', height: 'auto', 'min-height': '0', 'max-height': 'none', overflow: 'visible',
        'flex-shrink': '0', background: paper,
        ...Object.fromEntries(['top', 'right', 'bottom', 'left'].map(side => [`padding-${side}`, Math.min(32, parseFloat(style.getPropertyValue(`padding-${side}`))) + 'px'])) });
      const nodes = [slot, ...slot.querySelectorAll('p,button')];
      for (const node of nodes) {
        const computed = getComputedStyle(node);
        const ink = rgba(computed.color);
        const bg = rgba(paper);
        const actual = ink ? ink.slice(0, 3).map((v, i) => v * ink[3] + bg[i] * (1 - ink[3])) : [0, 0, 0];
        const good = ratio(actual, bg) >= 4.5;
        const chosen = good ? actual : ratio([0, 0, 0], bg) > ratio([255, 255, 255], bg) ? [0, 0, 0] : [255, 255, 255];
        if (!good) corrections.add('contrast');
        const floor = slot.dataset.slot === 'headline' ? 26 : slot.dataset.slot === 'controls' ? 14 : 16;
        const size = Math.max(floor, Math.min(slot.dataset.slot === 'headline' ? 80 : 28, parseFloat(computed.fontSize)));
        const color = `rgb(${chosen.join(',')})`;
        force(node, { ...appearance, color, '-webkit-text-fill-color': color, 'font-size': size + 'px',
          'line-height': slot.dataset.slot === 'headline' ? (/^(zh|ja|ko)/.test(document.documentElement.lang) ? '1.35' : '1.15') : '1.5', 'letter-spacing': 'normal',
          'word-spacing': 'normal', ...(node !== slot ? { background: 'transparent', position: 'relative', inset: 'auto', height: 'auto', 'max-height': 'none', overflow: 'visible' } : {}),
          ...(node.tagName === 'P' && node !== slot ? { display: 'block', width: 'auto', 'max-width': '100%', 'min-width': '0', padding: '0', margin: '0 0 .7em' } : {}) });
        if (node.tagName === 'BUTTON') force(node, { display: node.hidden ? 'none' : 'inline-block', 'min-width': '44px', 'min-height': '44px', 'pointer-events': 'auto' });
        if (node.textContent.trim() && !node.hidden) textNodes.push({ node, contrast: ratio(chosen, bg) });
      }
    }
    const action = root.querySelector('[data-act]');
    const actionStyle = getComputedStyle(action);
    force(action, { position: 'relative', inset: 'auto', transform: 'none', scale: 'none', rotate: 'none', translate: 'none',
      'z-index': '1', display: ['none', 'contents'].includes(actionStyle.display) ? 'block' : actionStyle.display,
      visibility: 'visible', opacity: '1', 'pointer-events': 'auto',
      'min-width': Math.max(44, parseFloat(actionStyle.minWidth) || 0) + 'px',
      'min-height': Math.max(44, parseFloat(actionStyle.minHeight) || 0) + 'px',
      'max-width': '100%', 'flex-shrink': '0', overflow: 'hidden' });
    const blocks = [...slots.filter(slot => slot.textContent.trim()), action];
    const rects = blocks.map(node => node.getBoundingClientRect());
    const outside = rects.some(r => r.left < 16 || r.right > innerWidth - 16 || r.width < 1 || r.top + scrollY < 0);
    const collision = rects.some((a, i) => rects.some((b, j) => i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
    if (outside || collision) {
      corrections.add('layout');
      force(root, { display: 'flex', 'flex-direction': 'column', gap: '18px', padding: '24px', 'align-items': 'stretch', 'justify-content': 'flex-start' });
      for (const block of blocks) force(block, { width: 'auto', 'min-width': '0', 'max-width': '100%', margin: '0', 'flex-shrink': '0', order: '0', 'align-self': 'stretch' });
      force(action, { width: '100%', height: '220px' });
    }
    document.documentElement.dataset.quality = corrections.size ? 'repaired' : 'passed';
    window.__cardQualityReport = { corrections: [...corrections], minimumContrast: Math.min(...textNodes.map(item => item.contrast)) };
  }
  window.__protectCard = protect;
  protect();
  let frame;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(protect); };
  addEventListener('resize', schedule);
  document.fonts?.addEventListener('loadingdone', schedule);
})();
