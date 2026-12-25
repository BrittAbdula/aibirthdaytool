/**
 * Phase 0 build: sanitise + wrap every HTML answer, then render both formats in
 * Chromium to check what Phase 1 would gate on — slots present and on-canvas at
 * 2:3, 9:16 and 9:20, no errors, the touch reveals, frame rate at 4× CPU
 * throttle — and write posters plus a side-by-side page.
 *
 * Usage: node prototypes/html-cards/build.mjs <runDir> [--skip-render]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { sanitizeCard, wrapCard, fontsHref, FONTS } from './sanitize.mjs';
import { renderDesignGallery } from './design-gallery.mjs';

const runDir = path.resolve(process.argv[2] || '');
const skipRender = process.argv.includes('--skip-render');
// --index-only: redraw the comparison page from an existing report.json.
if (process.argv.includes('--index-only')) {
  const saved = JSON.parse(fs.readFileSync(path.join(runDir, 'report.json'), 'utf8'));
  fs.writeFileSync(path.join(runDir, 'index.html'), renderIndex(saved));
  if (saved.some((r) => r.artDirection)) fs.writeFileSync(path.join(runDir, 'designs.html'), renderDesignGallery(saved));
  console.log(path.join(runDir, 'index.html'));
  process.exit(0);
}
if (!fs.existsSync(path.join(runDir, 'raw'))) throw new Error(`No raw/ in ${runDir}`);
for (const dir of ['cards', 'posters']) fs.mkdirSync(path.join(runDir, dir), { recursive: true });

const VIEWPORTS = { '9:16': { width: 360, height: 640 }, '2:3': { width: 360, height: 540 }, '9:20': { width: 360, height: 800 } };

// ------------------------------------------------------------ fonts

const fontCheckFile = path.join(runDir, 'fonts-check.json');
const fontCheck = fs.existsSync(fontCheckFile) ? JSON.parse(fs.readFileSync(fontCheckFile, 'utf8')) : {};
async function validateFonts(families) {
  for (const family of families) {
    if (family in fontCheck) continue;
    try {
      const res = await fetch(fontsHref([family]));
      fontCheck[family] = res.ok;
    } catch {
      fontCheck[family] = null;
    }
  }
  fs.writeFileSync(fontCheckFile, JSON.stringify(fontCheck, null, 2));
}

// ------------------------------------------------------------ build cards

const metas = fs.readdirSync(path.join(runDir, 'raw')).filter((f) => f.endsWith('.meta.json')).sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(runDir, 'raw', f), 'utf8')));

const results = [];
for (const meta of metas) {
  const r = { id: meta.id, label: meta.label, variant: meta.variant || 'responsive', register: meta.direction.register, source: meta.direction.source, script: meta.direction.script,
    headline: meta.direction.headline, artDirection: meta.artDirection, svgGen: meta.svg, htmlGen: meta.html, qa: {}, perf: {} };
  const svgPath = path.join(runDir, 'raw', `${meta.id}.svg`);
  if (fs.existsSync(svgPath)) {
    fs.copyFileSync(svgPath, path.join(runDir, 'cards', `${meta.id}.svg`));
    r.svgFile = `cards/${meta.id}.svg`;
    r.svgGzip = zlib.gzipSync(fs.readFileSync(svgPath)).length;
  }
  const htmlRaw = path.join(runDir, 'raw', `${meta.id}.html.txt`);
  if (fs.existsSync(htmlRaw)) {
    try {
      const briefText = Object.values(meta.input).flat().join(' ');
      const { css, markup, report } = sanitizeCard(fs.readFileSync(htmlRaw, 'utf8'), { ...meta.direction, recipientName: meta.input.recipientName }, briefText);
      await validateFonts(report.fonts);
      const lang = /devanagari/i.test(meta.direction.script || '') ? 'hi' : /tamil/i.test(meta.direction.script || '') ? 'ta' : 'en';
      const doc = wrapCard({ css, markup, fonts: fontsHref(report.fonts, fontCheck), lang, title: `${meta.cardType} card` });
      fs.writeFileSync(path.join(runDir, 'cards', `${meta.id}.html`), doc);
      r.htmlFile = `cards/${meta.id}.html`;
      r.sanitize = report;
      r.htmlBytes = Buffer.byteLength(doc);
      r.htmlGzip = zlib.gzipSync(doc).length;
      r.cardBytes = Buffer.byteLength(css + markup);
      r.cardGzip = zlib.gzipSync(css + markup).length;
      r.acts = [...markup.matchAll(/data-act="([a-z]+)"/g)].map((m) => m[1]);
      r.particles = [...markup.matchAll(/data-particles="([a-z]+)"/g)].map((m) => m[1]);
    } catch (error) {
      r.sanitizeError = error.message;
    }
  }
  results.push(r);
}

// ------------------------------------------------------------ render checks

function serve(dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const SLOT_CHECK = () => {
  const card = document.querySelector('main.card');
  const cr = card.getBoundingClientRect();
  const slots = [...document.querySelectorAll('[data-slot]')].map((el) => {
    let opacity = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      opacity *= parseFloat(s.opacity);
      if (s.visibility === 'hidden' || s.display === 'none') opacity = 0;
    }
    const range = document.createRange();
    range.selectNodeContents(el);
    const tr = range.getBoundingClientRect();
    const cs = getComputedStyle(el);
    let broken = false;
    if (el.childNodes.length === 1 && el.firstChild.nodeType === 3) {
      const node = el.firstChild, re = /\S+/g, wr = document.createRange();
      let m;
      while ((m = re.exec(node.data)) && !broken) {
        wr.setStart(node, m.index); wr.setEnd(node, m.index + m[0].length);
        const tops = new Set([...wr.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top / 3)));
        if (tops.size > 1) broken = true;
      }
    }
    const clipText = /text/.test(cs.backgroundClip || cs.webkitBackgroundClip || '');
    return {
      slot: el.getAttribute('data-slot'), broken, color: cs.color, clipText, shadow: cs.textShadow !== 'none', fontSize: Math.round(parseFloat(cs.fontSize) * 10) / 10, font: cs.fontFamily.split(',')[0].replace(/"/g, ''),
      opacity: Math.round(opacity * 100) / 100,
      rect: { x: Math.round(tr.left), y: Math.round(tr.top), w: Math.round(tr.width), h: Math.round(tr.height) },
      inside: tr.width > 0 && tr.left >= cr.left - 1 && tr.right <= cr.right + 1 && tr.top >= cr.top - 1 && tr.bottom <= cr.bottom + 1,
    };
  });
  const overlaps = [];
  for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) {
    const a = slots[i].rect, b = slots[j].rect;
    const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
    const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const smaller = Math.min(a.w * a.h, b.w * b.h) || 1;
    if ((ix * iy) / smaller > 0.15) overlaps.push(`${slots[i].slot}×${slots[j].slot}`);
  }
  const touches = [...document.querySelectorAll('[data-act="tap"],[data-act="hold"],[data-act="deck"]')].map((t) => ({ el: t, r: t.getBoundingClientRect() }));
  const covered = [];
  document.querySelectorAll('[data-slot]').forEach((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const s = range.getBoundingClientRect();
    for (const t of touches) {
      if (t.el.contains(el)) continue;
      const ix = Math.max(0, Math.min(s.right, t.r.right) - Math.max(s.left, t.r.left));
      const iy = Math.max(0, Math.min(s.bottom, t.r.bottom) - Math.max(s.top, t.r.top));
      if ((ix * iy) / ((s.width * s.height) || 1) > 0.1) covered.push(el.getAttribute('data-slot'));
    }
  });
  const loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, ''));
  return { slots, overlaps, covered: [...new Set(covered)], fit: window.__mtc?.fit || [], fontsLoaded: [...new Set(loaded)], kitErrors: window.__mtc?.errors || [], elements: document.querySelectorAll('main.card *').length };
};

// WCAG contrast of each slot's text colour against what is actually behind it:
// hide the text, screenshot, and take the 10th-percentile ratio over the slot box.
function luminance([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
async function measureContrast(page, slots) {
  await page.addStyleTag({ content: '[data-slot],[data-slot] *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;-webkit-text-stroke:0!important}.mtc-hint,.mtc-ring{display:none!important}' });
  const png = PNG.sync.read(await page.screenshot({ timeout: 15000 }));
  const scale = png.width / 360;
  for (const s of slots) {
    const rgba = s.color.match(/[\d.]+/g)?.map(Number) || [];
    if (s.clipText || rgba.length < 3 || (rgba.length > 3 && rgba[3] < 0.5) || !s.rect.w) { s.contrast = null; continue; }
    const lt = luminance(rgba);
    const ratios = [];
    for (let gy = 0; gy < 10; gy++) for (let gx = 0; gx < 24; gx++) {
      const x = Math.round((s.rect.x + (gx + 0.5) * s.rect.w / 24) * scale), y = Math.round((s.rect.y + (gy + 0.5) * s.rect.h / 10) * scale);
      if (x < 0 || y < 0 || x >= png.width || y >= png.height) continue;
      const i = (y * png.width + x) * 4;
      const lb = luminance([png.data[i], png.data[i + 1], png.data[i + 2]]);
      ratios.push((Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05));
    }
    ratios.sort((a, b) => a - b);
    s.contrast = ratios.length ? Math.round(ratios[Math.floor(ratios.length * 0.1)] * 10) / 10 : null;
  }
}

// A screenshot occasionally stalls behind a slow font fetch; one retry, then move on.
async function shoot(page, file) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try { await page.screenshot({ path: file, timeout: 15000 }); return true; } catch { await page.waitForTimeout(1000); }
  }
  return false;
}

async function measureFrames(page, ms) {
  return page.evaluate((duration) => new Promise((resolve) => {
    const deltas = [];
    let last = performance.now();
    const end = last + duration;
    (function tick(now) {
      deltas.push(now - last);
      last = now;
      if (now < end) requestAnimationFrame(tick);
      else {
        const frames = deltas.length;
        resolve({ fps: Math.round(frames / (duration / 1000)), longFrames: deltas.filter((d) => d > 50).length, worstMs: Math.round(Math.max(...deltas)) });
      }
    })(last);
  }), ms);
}

async function performTouches(page) {
  const acts = await page.$$eval('[data-act]', (els) => els.map((el) => {
    let r = el.getBoundingClientRect();
    if (r.width * r.height < 400) {
      const rects = [r, ...[...el.querySelectorAll('*')].map((c) => c.getBoundingClientRect())].filter((x) => x.width && x.height);
      if (rects.length) {
        const left = Math.min(...rects.map((x) => x.left)), top = Math.min(...rects.map((x) => x.top));
        const right = Math.max(...rects.map((x) => x.right)), bottom = Math.max(...rects.map((x) => x.bottom));
        r = { left, top, width: right - left, height: bottom - top };
      }
    }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy);
    return { act: el.getAttribute('data-act'), optional: el.hasAttribute('data-optional'), x: cx, y: cy, left: r.left, top: r.top, w: r.width, h: r.height,
      children: el.children.length, ms: parseFloat(el.getAttribute('data-ms')) || 0, reachable: !!top && (el === top || el.contains(top) || top.classList.contains('mtc-cover')) };
  }));
  const log = [];
  for (const a of acts) {
    if (a.optional) continue;
    if (a.act === 'tap') { await page.mouse.click(a.x, a.y); log.push(`tap${a.reachable ? '' : ' (covered!)'}`); await page.waitForTimeout(250); }
    if (a.act === 'hold') {
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      await page.waitForTimeout((a.ms || 1500) * 1.5 + 500); await page.mouse.up();
      log.push(`hold ${a.ms || 1500}ms${a.reachable ? '' : ' (covered!)'}`);
    }
    if (a.act === 'wipe') {
      for (let row = 0.12; row < 0.95; row += 0.11) {
        await page.mouse.move(a.left + a.w * 0.06, a.top + a.h * row); await page.mouse.down();
        for (let s = 0; s <= 12; s++) await page.mouse.move(a.left + a.w * (0.06 + 0.88 * s / 12), a.top + a.h * row);
        await page.mouse.up();
      }
      log.push('wipe');
    }
    if (a.act === 'deck') {
      for (let k = 0; k < a.children; k++) { await page.mouse.click(a.x, a.y); await page.waitForTimeout(450); }
      log.push(`deck ×${a.children}`);
    }
  }
  return log;
}

if (!skipRender) {
  const server = await serve(runDir);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  for (const r of results) {
    try {
    if (r.htmlFile) {
      const qa = {};
      for (const [ratio, viewport] of Object.entries(VIEWPORTS)) {
        const context = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const page = await context.newPage();
        const errors = [];
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
        page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
        await page.goto(`${base}/${r.htmlFile}?still`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.__mtc && window.__mtc.readyAt > 0, null, { timeout: 12000 }).catch(() => errors.push('kit never became ready'));
        await page.waitForTimeout(300);
        qa[ratio] = { ...(await page.evaluate(SLOT_CHECK)), errors };
        await shoot(page, path.join(runDir, 'posters', `${r.id}-${ratio.replace(':', 'x')}.png`));
        if (ratio === '9:16') await measureContrast(page, qa[ratio].slots).catch((e) => errors.push(`contrast: ${e.message.slice(0, 80)}`));
        await context.close();
      }
      r.qa = qa;

      // Live: open, let arrival play, do the touch, time the reveal, 4× slower CPU.
      const context = await browser.newContext({ viewport: VIEWPORTS['9:16'], deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
      page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const t0 = Date.now();
      await page.goto(`${base}/${r.htmlFile}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__mtc && window.__mtc.liveAt > 0, null, { timeout: 10000 }).catch(() => errors.push('never went live'));
      const timing = await page.evaluate(() => ({ ready: Math.round(window.__mtc.readyAt), live: Math.round(window.__mtc.liveAt), fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0) }));
      const arrival = await measureFrames(page, 2500);
      await shoot(page, path.join(runDir, 'posters', `${r.id}-arrival.png`));
      const touches = await performTouches(page);
      const revealed = await page.waitForFunction(() => document.documentElement.hasAttribute('data-revealed'), null, { timeout: 15000 }).then(() => true).catch(() => false);
      const after = await measureFrames(page, 2500);
      await shoot(page, path.join(runDir, 'posters', `${r.id}-revealed.png`));
      const mtc = await page.evaluate(() => ({ revealedBy: window.__mtc.revealedBy, errors: window.__mtc.errors, unblocked: window.__mtc.unblocked || [] }));
      r.perf = { wallMs: Date.now() - t0, ...timing, arrival, after };
      r.live = { touches, revealed, revealedBy: mtc.revealedBy, unblocked: mtc.unblocked, errors: [...errors, ...mtc.errors] };
      await context.close();
    }

    if (r.svgFile) {
      const context = await browser.newContext({ viewport: { width: 360, height: 570 }, deviceScaleFactor: 2, isMobile: true });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#111"><img src="${base}/${r.svgFile}" style="width:360px;height:570px;display:block"></body>`, { waitUntil: 'load' });
      const svgFrames = await measureFrames(page, 2500);
      await page.waitForTimeout(1500);
      await shoot(page, path.join(runDir, 'posters', `${r.id}-svg.png`));
      r.svgPerf = svgFrames;
      await context.close();
    }
    } catch (error) {
      r.renderError = error.message.split('\n')[0];
      console.error(`[${r.id}] render failed: ${r.renderError}`);
    }
    console.log(`[${r.id}] ${r.register}: html ${r.htmlFile ? `${r.live?.revealed ? 'revealed' : 'NOT revealed'} (${r.live?.revealedBy}) ${r.perf?.arrival?.fps}fps` : r.sanitizeError || 'missing'} · svg ${r.svgFile ? `${r.svgPerf?.fps}fps` : 'missing'}`);
  }
  await browser.close();
  server.close();
}

fs.writeFileSync(path.join(runDir, 'report.json'), JSON.stringify(results, null, 2));
fs.writeFileSync(path.join(runDir, 'index.html'), renderIndex(results));
if (results.some((r) => r.artDirection)) fs.writeFileSync(path.join(runDir, 'designs.html'), renderDesignGallery(results));
console.log(`\n${path.join(runDir, 'index.html')}`);

// ------------------------------------------------------------ comparison page

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function slotIssues(r) {
  const out = [];
  if (r.sanitizeError) return [r.sanitizeError];
  if (r.htmlFile && !r.acts?.some(a => ['tap', 'hold', 'wipe', 'deck', 'sequence'].includes(a))) out.push('missing interaction');
  if (r.live && (!r.live.revealed || r.live.revealedBy !== 'touch')) out.push('interaction did not reveal the surprise');
  if (r.sanitize?.missingSlots.length) out.push(`missing ${r.sanitize.missingSlots.join(', ')}`);
  if (r.sanitize?.extraSlots.length) out.push(`extra ${r.sanitize.extraSlots.join(', ')}`);
  for (const [ratio, q] of Object.entries(r.qa || {})) {
    const off = q.slots.filter((s) => !s.inside || s.opacity < 0.5).map((s) => s.slot);
    if (off.length) out.push(`${ratio}: ${off.join(', ')} off-card/hidden`);
    if (q.overlaps.length) out.push(`${ratio}: overlap ${q.overlaps.join(', ')}`);
    const broken = q.slots.filter((s) => s.broken).map((s) => s.slot);
    if (broken.length) out.push(`${ratio}: word broken in ${broken.join(', ')}`);
    if (q.covered?.length) out.push(`${ratio}: touch covers ${q.covered.join(', ')}`);
    const low = q.slots.filter((s) => s.contrast != null && s.contrast < (s.fontSize >= 24 ? 3 : 4.5)).map((s) => `${s.slot} ${s.contrast}:1`);
    if (low.length) out.push(`${ratio}: low contrast ${low.join(', ')}`);
  }
  return out;
}

function avg(list) {
  const xs = list.filter((x) => typeof x === 'number' && isFinite(x));
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

function renderIndex(rows) {
  const svgOk = rows.filter((r) => r.svgGen?.ok);
  const htmlOk = rows.filter((r) => r.htmlGen?.ok);
  const summary = {
    svgOut: avg(svgOk.map((r) => r.svgGen.outputTokens)), htmlOut: avg(htmlOk.map((r) => r.htmlGen.outputTokens)),
    svgIn: avg(svgOk.map((r) => r.svgGen.inputTokens)), htmlIn: avg(htmlOk.map((r) => r.htmlGen.inputTokens)),
    svgMs: avg(svgOk.map((r) => r.svgGen.ms)), htmlMs: avg(htmlOk.map((r) => r.htmlGen.ms)),
    svgGz: avg(rows.map((r) => r.svgGzip)), htmlGz: avg(rows.map((r) => r.cardGzip)),
    svgFps: avg(rows.map((r) => r.svgPerf?.fps)), htmlFps: avg(rows.map((r) => r.perf?.arrival?.fps)),
    revealed: rows.filter((r) => r.live?.revealed && r.live?.revealedBy === 'touch').length, clean: rows.filter((r) => r.htmlFile && !slotIssues(r).length).length,
  };
  const n = rows.length;
  const cards = rows.map((r) => {
    const issues = slotIssues(r);
    const touch = r.acts?.filter((a) => ['tap', 'hold', 'wipe', 'deck', 'sequence'].includes(a));
    return `
  <section class="case" id="c${r.id}">
    <header class="case-head">
      <span class="num">${r.id}</span>
      <div>
        <h2>${esc(r.label)}</h2>
        <p class="meta">${esc(r.register)} · read: ${esc(r.source)} · script: ${esc(r.script)} · headline «${esc(r.headline)}»</p>
      </div>
    </header>
    <div class="pair">
      <figure class="frame">
        <figcaption>SVG today <span>${r.svgGen?.ok ? `${(r.svgGen.ms / 1000).toFixed(0)}s · ${r.svgGen.outputTokens} out · ${(r.svgGzip / 1024).toFixed(1)} KB gz · ${r.svgPerf?.fps ?? '–'} fps` : `failed: ${esc(r.svgGen?.error)}`}</span></figcaption>
        ${r.svgFile ? `<div class="phone svg"><img src="${r.svgFile}" alt="SVG card ${r.id}" loading="lazy"></div>` : '<div class="phone empty">no SVG</div>'}
      </figure>
      <figure class="frame">
        <figcaption>HTML + kit <span>${r.htmlGen?.ok ? `${(r.htmlGen.ms / 1000).toFixed(0)}s · ${r.htmlGen.outputTokens} out · ${(r.cardGzip / 1024).toFixed(1)} KB gz · ${r.perf?.arrival?.fps ?? '–'} fps` : `failed: ${esc(r.htmlGen?.error)}`}</span></figcaption>
        ${r.htmlFile ? `<div class="phone html"><iframe data-src="${r.htmlFile}?wait" sandbox="allow-scripts" title="HTML card ${r.id}" loading="lazy"></iframe></div>
        <div class="controls"><button data-replay>Replay</button><button data-still>Still</button><a href="${r.htmlFile}" target="_blank" rel="noopener">Open full screen</a><output></output></div>` : '<div class="phone empty">no HTML</div>'}
      </figure>
      <aside class="facts">
        <dl>
          <dt>Touch</dt><dd>${touch?.length ? esc([...new Set(touch)].join(' + ')) : 'none'}${r.particles?.length ? ` · weather: ${esc(r.particles.join(', '))}` : ''}</dd>
          <dt>Fonts</dt><dd>${esc(r.sanitize?.fonts.join(', ') || 'system')}</dd>
          <dt>Reveal in test</dt><dd>${r.live ? (r.live.revealed ? `yes, by ${esc(r.live.revealedBy)} (${esc(r.live.touches.join(', ') || 'no touch')})` : `<b class="bad">no</b> (${esc(r.live.touches.join(', '))})`) : '–'}</dd>
          <dt>Slots</dt><dd>${issues.length ? `<b class="bad">${esc(issues.join('; '))}</b>` : 'all present, on-card at 2:3, 9:16, 9:20'}</dd>
          <dt>Kit fitted type</dt><dd>${(() => { const f = Object.entries(r.qa || {}).flatMap(([k, q]) => (q.fit || []).map((x) => `${k} ${x.slot} ${x.from}→${x.to}px`)); return f.length ? esc(f.join('; ')) : 'no change needed'; })()}</dd>
          <dt>Contrast (9:16)</dt><dd>${esc((r.qa?.['9:16']?.slots || []).map((s) => `${s.slot} ${s.contrast ?? 'n/a'}`).join(' · ') || '–')}</dd>
          <dt>Model's own words</dt><dd>${r.sanitize?.extraWords ?? '–'}${r.sanitize?.extraWords > 6 ? ' <b class="bad">(over 6)</b>' : ''}</dd>
          <dt>Errors</dt><dd>${r.live?.errors.length ? `<b class="bad">${esc(r.live.errors.slice(0, 3).join(' | '))}</b>` : 'none'}</dd>
          <dt>Slow phone (4× CPU)</dt><dd>${r.perf?.arrival ? `ready in ${r.perf.ready} ms, ${r.perf.arrival.fps} fps arrival, ${r.perf.after.fps} fps after touch, worst frame ${Math.max(r.perf.arrival.worstMs, r.perf.after.worstMs)} ms` : esc(r.renderError || '–')}</dd>
        </dl>
        <div class="posters">
          ${['2x3', '9x16', '9x20'].map((p) => `<figure><img src="posters/${r.id}-${p}.png" alt="${p} poster" loading="lazy"><figcaption>${p.replace('x', ':')}</figcaption></figure>`).join('')}
        </div>
      </aside>
    </div>
  </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SVG vs HTML Cards</title>
<style>
:root{--bg:#f4f1ec;--surface:#fffdf9;--ink:#1d1b19;--muted:#6d665e;--line:#e2dbd1;--accent:#b4375f;--bad:#b42318;--good:#1f7a4d}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#141312;--surface:#1d1c1a;--ink:#f1ede7;--muted:#a59d93;--line:#34312d;--accent:#e2799b;--bad:#ff8a7a;--good:#6fd39e}}
:root[data-theme="dark"]{--bg:#141312;--surface:#1d1c1a;--ink:#f1ede7;--muted:#a59d93;--line:#34312d;--accent:#e2799b;--bad:#ff8a7a;--good:#6fd39e}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1240px;margin:0 auto;padding:32px 16px 80px}
h1{font-size:28px;margin:0 0 6px;letter-spacing:-.01em}
.lede{color:var(--muted);margin:0 0 24px;max-width:70ch}
.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:40px}
.stat{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px}
.stat b{display:block;font-size:22px;font-variant-numeric:tabular-nums}
.stat span{color:var(--muted);font-size:13px}
.case{border-top:1px solid var(--line);padding:28px 0}
.case-head{display:flex;gap:14px;align-items:baseline;margin-bottom:16px}
.num{font:600 13px/1 ui-monospace,monospace;color:var(--accent)}
h2{font-size:19px;margin:0}
.meta{margin:2px 0 0;color:var(--muted);font-size:13px;overflow-wrap:anywhere}
.pair{display:grid;grid-template-columns:360px 360px minmax(240px,1fr);gap:24px;align-items:start}
.frame{margin:0}
.frame figcaption{font-weight:600;margin-bottom:8px;display:flex;flex-direction:column}
.frame figcaption span{font-weight:400;color:var(--muted);font-size:12.5px;font-variant-numeric:tabular-nums}
.phone{width:360px;border-radius:22px;overflow:hidden;background:#000;box-shadow:0 1px 0 var(--line),0 18px 40px -24px rgba(0,0,0,.45)}
.phone.svg{height:570px}.phone.svg img{width:100%;height:100%;display:block}
.phone.html{height:640px}.phone.html iframe{width:100%;height:100%;border:0;display:block}
.phone.empty{height:200px;display:grid;place-items:center;color:var(--muted);background:var(--surface)}
.controls{display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap}
.controls button,.controls a{font:inherit;font-size:13px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;text-decoration:none}
.controls output{font-size:12.5px;color:var(--muted)}
.facts dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:13.5px}
.facts dt{color:var(--muted)}
.facts dd{margin:0;overflow-wrap:anywhere}
.bad{color:var(--bad);font-weight:600}
.posters{display:flex;gap:10px;margin-top:18px;align-items:flex-end}
.posters figure{margin:0;flex:1}
.posters img{width:100%;border-radius:8px;display:block;border:1px solid var(--line)}
.posters figcaption{font-size:12px;color:var(--muted);text-align:center}
@media (max-width:1100px){.pair{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}.phone{width:100%;max-width:360px}.phone.svg{height:auto;aspect-ratio:480/760}.phone.html{height:auto;aspect-ratio:9/16}}
</style>
</head>
<body>
<main>
  <h1>SVG vs HTML Cards</h1>
  <p class="lede">Phase 0 · HTML variant: <b>${rows[0]?.variant === 'stage' ? 'fixed 360×640 stage, scaled to fit' : 'responsive, 2:3 to 9:20'}</b>. Same brief, same read (${esc(rows[0]?.source || 'heuristic')}), same model (${esc(rows.find((r) => r.htmlGen?.model)?.htmlGen.model || '')}). Left: today's animated SVG. Right: HTML + CSS from the model, behaviour only from mtc-kit, in a sandboxed iframe with no network. Each HTML card plays when it scrolls into view; try the touch.</p>
  <div class="summary">
    <div class="stat"><b>${summary.htmlOut ?? '–'} / ${summary.svgOut ?? '–'}</b><span>output tokens, HTML / SVG (avg)</span></div>
    <div class="stat"><b>${summary.htmlIn ?? '–'} / ${summary.svgIn ?? '–'}</b><span>input tokens, HTML / SVG (avg, cacheable)</span></div>
    <div class="stat"><b>${summary.htmlMs ? (summary.htmlMs / 1000).toFixed(0) : '–'}s / ${summary.svgMs ? (summary.svgMs / 1000).toFixed(0) : '–'}s</b><span>generation time, HTML / SVG (avg)</span></div>
    <div class="stat"><b>${summary.htmlGz ? (summary.htmlGz / 1024).toFixed(1) : '–'} / ${summary.svgGz ? (summary.svgGz / 1024).toFixed(1) : '–'} KB</b><span>card gzip, HTML / SVG (kit +${(zlib.gzipSync(fs.readFileSync(new URL('./kit/mtc-kit.js', import.meta.url))).length / 1024).toFixed(1)} KB, shared)</span></div>
    <div class="stat"><b>${summary.htmlFps ?? '–'} / ${summary.svgFps ?? '–'}</b><span>fps at 4× slower CPU, HTML / SVG</span></div>
    <div class="stat"><b>${summary.revealed}/${n} · ${summary.clean}/${n}</b><span>touch revealed in test · slots clean at all ratios</span></div>
  </div>
  ${cards}
</main>
<script>
const frames = [...document.querySelectorAll('iframe[data-src]')];
function load(frame, mode) {
  const src = frame.dataset.src.replace('?wait', mode === 'still' ? '?still' : '?wait');
  frame.onload = () => { if (mode !== 'still') setTimeout(() => frame.contentWindow.postMessage({ source: 'mtc-host', type: 'play' }, '*'), 150); };
  frame.src = src;
  frame.closest('figure').querySelector('output').textContent = mode === 'still' ? 'poster frame' : 'playing';
}
const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (e.isIntersecting && !e.target.src) { load(e.target); seen.unobserve(e.target); }
}), { threshold: 0.35 });
frames.forEach((f) => seen.observe(f));
document.addEventListener('click', (e) => {
  const fig = e.target.closest('figure');
  if (!fig) return;
  const frame = fig.querySelector('iframe');
  if (e.target.matches('[data-replay]')) load(frame);
  if (e.target.matches('[data-still]')) load(frame, 'still');
});
// The cards run in opaque-origin frames: the host forwards vibration and logs the beats.
window.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.source !== 'mtc') return;
  const frame = frames.find((f) => f.contentWindow === e.source);
  const out = frame && frame.closest('figure').querySelector('output');
  if (d.type === 'haptic' && Array.isArray(d.detail) && navigator.vibrate) navigator.vibrate(d.detail.slice(0, 8).map((n) => Math.min(200, Math.max(0, +n || 0))));
  if (out && d.type === 'revealed') out.textContent = 'revealed by ' + d.detail.by + ' after ' + (d.detail.ms / 1000).toFixed(1) + 's';
  if (out && d.type === 'live') out.textContent = 'playing';
});
</script>
</body>
</html>`;
}
