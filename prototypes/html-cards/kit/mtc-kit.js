/*
 * mtc-kit v0: the only script an HTML card runs.
 *
 * The model writes markup and CSS and declares behaviour with data attributes;
 * every behaviour lives here, so a card can be expressive without the model
 * writing JavaScript. Contract (also described in html-prompt.ts):
 *
 *   <html data-state="ready|live" [data-revealed] [data-still] [data-paused]>   --px --py --hold on :root
 *   [data-act=tap|hold|wipe|deck]        the recipient's touch; [data-done] when finished
 *   [data-act=sequence|count|type]       autoplay beats; sequence counts towards the reveal
 *   [data-split=chars|words]             wraps text in .mtc-w / .mtc-c spans with --i
 *   canvas[data-particles=kind]          ambient particles; data-from / data-until = reveal
 *   [data-burst=kind]                    a burst when that touch fires
 *   [data-hint]                          shown when the recipient has not found the touch yet
 */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var win = window;
  root.setAttribute('data-state', 'ready');

  var params = new URLSearchParams(location.search);
  var reduced = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var still = params.has('still') || reduced;
  var waitForParent = params.has('wait');
  var lowPower = (navigator.hardwareConcurrency || 8) <= 4;
  var card = doc.querySelector('main.card') || doc.body;
  // data-stage: wrap the card in a fixed 360×640 stage and scale that to the screen.
  var stage = null;
  if (card.hasAttribute && card.hasAttribute('data-stage')) {
    stage = doc.createElement('div');
    stage.className = 'mtc-stage';
    card.parentNode.insertBefore(stage, card);
    stage.appendChild(card);
  }
  function fitStage() {
    if (!stage) return;
    stage.style.scale = String(Math.min(innerWidth / 360, innerHeight / 640));
  }
  fitStage();
  var REQUIRED = { tap: 1, hold: 1, wipe: 1, deck: 1, sequence: 1 };
  var acts = [];
  var systems = [];
  var bursts = [];
  var timers = [];
  var state = { live: false, revealed: false, interacted: false, lastActivity: 0, t0: performance.now() };
  var metrics = (win.__mtc = { readyAt: 0, liveAt: 0, revealedAt: 0, revealedBy: '', errors: [] });

  // ---------------------------------------------------------------- helpers

  function num(value, fallback) {
    var n = parseFloat(value);
    return isFinite(n) ? n : fallback;
  }
  function later(ms, fn) {
    var id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }
  function post(type, detail) {
    if (win.parent === win) return;
    try { win.parent.postMessage({ source: 'mtc', type: type, detail: detail || null }, '*'); } catch (e) {}
  }
  var PATTERNS = { tap: [12], soft: [8], beat: [26, 110, 38], celebrate: [18, 40, 18, 40, 70] };
  function haptic(kind) {
    var pattern = PATTERNS[kind] || PATTERNS.tap;
    if (win.top === win) {
      if (navigator.vibrate) try { navigator.vibrate(pattern); } catch (e) {}
    } else {
      // Cross-origin frames cannot vibrate; the host page replays the pattern.
      post('haptic', pattern);
    }
  }
  function cssVar(name, fallback) {
    var v = getComputedStyle(root).getPropertyValue(name).trim();
    return v || fallback;
  }
  function palette(el) {
    var custom = el && el.getAttribute('data-colors');
    if (custom) return custom.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    return [cssVar('--accent', '#ffb347'), cssVar('--accent2', '#f78fb3'), cssVar('--ink', '#ffffff')];
  }
  function pick(list) {
    return list[(Math.random() * list.length) | 0];
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  // A touch is often an empty wrapper around absolutely placed art; its real
  // footprint is the union of everything inside it.
  function touchRect(el) {
    var r = el.getBoundingClientRect();
    if (r.width * r.height >= 400) return r;
    var box = r.width || r.height ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    Array.prototype.forEach.call(el.querySelectorAll('*'), function (c) {
      var cr = c.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      if (!box) box = { left: cr.left, top: cr.top, right: cr.right, bottom: cr.bottom };
      else { box.left = Math.min(box.left, cr.left); box.top = Math.min(box.top, cr.top); box.right = Math.max(box.right, cr.right); box.bottom = Math.max(box.bottom, cr.bottom); }
    });
    if (!box) return r;
    box.width = box.right - box.left;
    box.height = box.bottom - box.top;
    return box;
  }
  function centerOf(el) {
    var r = touchRect(el);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  var segmenter = win.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  function graphemes(text) {
    if (segmenter) return Array.from(segmenter.segment(text), function (s) { return s.segment; });
    return Array.from(text);
  }
  // Splitting Indic text into graphemes breaks conjunct shaping; fall back to words.
  var COMPLEX_SCRIPT = /[ऀ-෿฀-໿က-႟؀-ۿ]/;

  function markActivity() {
    state.lastActivity = performance.now();
  }
  function touched() {
    markActivity();
    if (!state.interacted) {
      state.interacted = true;
      hideHints();
    }
  }

  // ---------------------------------------------------------------- hints

  // data-hint="wipe the glass" on a touch: the kit draws a label and a pulsing ring
  // beside it. A [data-hint] element without a touch is a hint the card styled itself.
  var hints = [];
  function setupHints() {
    Array.prototype.forEach.call(doc.querySelectorAll('[data-act][data-hint]'), function (el) {
      var text = (el.getAttribute('data-hint') || '').trim();
      var ring = doc.createElement('div');
      ring.className = 'mtc-ring';
      ring.setAttribute('aria-hidden', 'true');
      card.appendChild(ring);
      var label = null;
      if (text && !hints.some(function (h) { return h.label; })) {
        label = doc.createElement('div');
        label.className = 'mtc-hint';
        label.setAttribute('role', 'status');
        label.textContent = text;
        card.appendChild(label);
      }
      hints.push({ el: el, ring: ring, label: label });
    });
  }
  function placeHints() {
    var cr = card.getBoundingClientRect();
    hints.forEach(function (h) {
      var r = touchRect(h.el);
      var pad = Math.max(4, Math.min(r.width, r.height) * 0.06);
      h.ring.style.left = (r.left - cr.left - pad) + 'px';
      h.ring.style.top = (r.top - cr.top - pad) + 'px';
      h.ring.style.width = (r.width + pad * 2) + 'px';
      h.ring.style.height = (r.height + pad * 2) + 'px';
      h.ring.style.borderRadius = Math.min(28, Math.min(r.width, r.height) / 2 + pad) + 'px';
      if (!h.label) return;
      var lw = h.label.offsetWidth, lh = h.label.offsetHeight, gap = 12;
      var x = Math.max(8, Math.min(cr.width - lw - 8, r.left - cr.left + r.width / 2 - lw / 2));
      var below = r.bottom - cr.top + gap, above = r.top - cr.top - gap - lh;
      var y = below + lh < cr.height - 8 ? below : above > 8 ? above : r.bottom - cr.top - lh - gap;
      h.label.style.left = x + 'px';
      h.label.style.top = y + 'px';
    });
  }
  function showHints() {
    var own = doc.querySelector('[data-hint]:not([data-act])');
    if (own) own.setAttribute('data-show', '');
    hints.forEach(function (h) {
      if (h.el.hasAttribute('data-done')) return;
      h.ring.setAttribute('data-show', '');
      if (h.label) h.label.setAttribute('data-show', '');
    });
    placeHints();
  }
  function hideHints() {
    var own = doc.querySelector('[data-hint]:not([data-act])');
    if (own) own.removeAttribute('data-show');
    hints.forEach(function (h) {
      h.ring.removeAttribute('data-show');
      if (h.label) h.label.removeAttribute('data-show');
    });
  }

  // ---------------------------------------------------------------- text

  function split(el, mode) {
    var text = el.textContent;
    if (!text.trim()) return [];
    if (mode === 'chars' && COMPLEX_SCRIPT.test(text)) mode = 'words';
    el.setAttribute('aria-label', text.replace(/\s+/g, ' ').trim());
    var frag = doc.createDocumentFragment();
    var units = [];
    var i = 0;
    text.split(/(\s+)/).forEach(function (part) {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        frag.appendChild(doc.createTextNode(part));
        return;
      }
      var word = doc.createElement('span');
      word.className = 'mtc-w';
      word.setAttribute('aria-hidden', 'true');
      if (mode === 'words') {
        word.style.setProperty('--i', i++);
        word.textContent = part;
        units.push(word);
      } else {
        graphemes(part).forEach(function (g) {
          var c = doc.createElement('span');
          c.className = 'mtc-c';
          c.style.setProperty('--i', i++);
          c.textContent = g;
          word.appendChild(c);
          units.push(c);
        });
      }
      frag.appendChild(word);
    });
    el.textContent = '';
    el.appendChild(frag);
    el.style.setProperty('--n', i);
    return units;
  }

  function setupType(el) {
    var units = [];
    var perChar = num(el.getAttribute('data-ms'), 42);
    var delay = num(el.getAttribute('data-delay'), 300);
    return {
      el: el, kind: 'type',
      // Split after the type has been fitted, so the measurement sees plain text.
      prepare: function () {
        units = split(el, 'chars');
        if (!still) units.forEach(function (u) { u.style.visibility = 'hidden'; });
      },
      live: function () {
        units.forEach(function (u, i) {
          later(delay + i * perChar, function () { u.style.visibility = ''; });
        });
      },
      still: function () { units.forEach(function (u) { u.style.visibility = ''; }); }
    };
  }

  function setupCount(el) {
    var original = el.textContent.trim();
    var m = original.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (!m) return null;
    var target = parseFloat(m[2].replace(/,/g, ''));
    var decimals = (m[2].split('.')[1] || '').length;
    var grouped = m[2].indexOf(',') >= 0 || target >= 10000;
    var from = num(el.getAttribute('data-from'), 0);
    var ms = num(el.getAttribute('data-ms'), 1800);
    var delay = num(el.getAttribute('data-delay'), 400);
    function fmt(n) {
      var s = n.toFixed(decimals);
      if (grouped) s = Number(s).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      return m[1] + s + m[3];
    }
    el.setAttribute('aria-label', original);
    el.textContent = fmt(from);
    return {
      el: el, kind: 'count',
      live: function () {
        later(delay, function () {
          var start = performance.now();
          (function step(now) {
            var t = Math.min(1, (now - start) / ms);
            var eased = 1 - Math.pow(1 - t, 3);
            el.textContent = fmt(from + (target - from) * eased);
            if (t < 1) requestAnimationFrame(step);
            else el.textContent = original;
          })(start);
        });
      },
      still: function () { el.textContent = original; }
    };
  }

  // ---------------------------------------------------------------- touches

  function finish(act, by) {
    if (act.done) return;
    act.done = true;
    act.el.setAttribute('data-done', '');
    hints.forEach(function (h) { if (h.el === act.el) { h.ring.removeAttribute('data-show'); if (h.label) h.label.removeAttribute('data-show'); } });
    post('act', { kind: act.kind, by: by || 'touch' });
    maybeReveal(by);
  }

  function setupTap(el) {
    var act = { el: el, kind: 'tap', done: false };
    var taps = 0;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    function fire(by) {
      taps++;
      el.setAttribute('data-taps', String(taps));
      // Restart any [data-pulse] animation the card attached to a tap.
      el.removeAttribute('data-pulse');
      void el.offsetWidth;
      el.setAttribute('data-pulse', '');
      var kind = el.getAttribute('data-burst');
      if (kind) burst(kind, centerOf(el), palette(el), taps > 1 ? 0.6 : 1);
      if (by !== 'auto') haptic(el.getAttribute('data-haptic') || 'tap');
      finish(act, by);
    }
    el.addEventListener('click', function () { if (!state.live) return; touched(); fire('touch'); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); touched(); fire('touch'); }
    });
    act.complete = function () { fire('auto'); };
    act.still = function () { el.setAttribute('data-done', ''); act.done = true; };
    return act;
  }

  function setupHold(el) {
    var act = { el: el, kind: 'hold', done: false };
    var ms = num(el.getAttribute('data-ms'), 1500);
    var value = 0;
    var holding = false;
    var running = false;
    var lastBeat = 0;
    var last = 0;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    function write() {
      var v = value.toFixed(3);
      el.style.setProperty('--hold', v);
      root.style.setProperty('--hold', v);
    }
    function loop(now) {
      var dt = Math.min(64, now - last);
      last = now;
      if (!act.done) value += holding ? dt / ms : -dt / (ms * 0.7);
      value = Math.max(0, Math.min(1, value));
      write();
      if (holding && !act.done && now - lastBeat > 860) {
        lastBeat = now;
        haptic(el.getAttribute('data-haptic') || 'beat');
      }
      if (value >= 1 && !act.done) {
        holding = false;
        el.removeAttribute('data-holding');
        var kind = el.getAttribute('data-burst');
        if (kind) burst(kind, centerOf(el), palette(el), 1);
        haptic('celebrate');
        finish(act, 'touch');
      }
      if ((holding || value > 0) && !act.done) requestAnimationFrame(loop);
      else running = false;
    }
    function start(e) {
      if (!state.live || act.done) return;
      if (e && e.pointerId !== undefined && el.setPointerCapture) try { el.setPointerCapture(e.pointerId); } catch (err) {}
      touched();
      holding = true;
      el.setAttribute('data-holding', '');
      if (!running) { running = true; last = performance.now(); lastBeat = 0; requestAnimationFrame(loop); }
    }
    function stop() {
      holding = false;
      el.removeAttribute('data-holding');
      markActivity();
    }
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('lostpointercapture', stop);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } });
    el.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') stop(); });
    act.complete = function () {
      var from = value;
      var begin = performance.now();
      (function ease(now) {
        var t = Math.min(1, (now - begin) / 900);
        value = from + (1 - from) * t;
        write();
        if (t < 1) requestAnimationFrame(ease);
        else finish(act, 'auto');
      })(begin);
    };
    act.still = function () { value = 1; write(); el.setAttribute('data-done', ''); act.done = true; };
    write();
    return act;
  }

  function paintCover(ctx, w, h, kind, color) {
    ctx.clearRect(0, 0, w, h);
    if (kind === 'foil') {
      var g = ctx.createLinearGradient(0, 0, w, h);
      var base = color || '#c8c6cf';
      g.addColorStop(0, base); g.addColorStop(0.45, '#f4f2f8'); g.addColorStop(0.55, base); g.addColorStop(1, '#9d9aa8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.18;
      for (var s = -h; s < w; s += 14) {
        ctx.fillStyle = s % 28 === 0 ? '#ffffff' : '#000000';
        ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(s + 6, 0); ctx.lineTo(s + 6 + h, h); ctx.lineTo(s + h, h); ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }
    var fill = color || (kind === 'dust' ? 'rgba(214,196,168,0.82)' : kind === 'frost' ? 'rgba(236,243,248,0.86)' : 'rgba(222,228,234,0.8)');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    // Soft clouds so the veil reads as fog or dust, not a flat sheet.
    for (var i = 0; i < 46; i++) {
      var x = Math.random() * w, y = Math.random() * h, r = rand(0.08, 0.26) * Math.max(w, h);
      var cg = ctx.createRadialGradient(x, y, 0, x, y, r);
      cg.addColorStop(0, 'rgba(255,255,255,' + rand(0.05, 0.16).toFixed(2) + ')');
      cg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (var d = 0; d < Math.round(w * h / 900); d++) {
      ctx.fillStyle = kind === 'dust' ? 'rgba(90,70,40,0.12)' : 'rgba(255,255,255,0.22)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    }
    if (kind === 'fog') {
      // Condensation already running down the glass.
      ctx.globalCompositeOperation = 'destination-out';
      for (var k = 0; k < 7; k++) {
        var dx = Math.random() * w, dy = Math.random() * h * 0.6, len = rand(0.12, 0.35) * h;
        var lg = ctx.createLinearGradient(dx, dy, dx, dy + len);
        lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(dx - 1.2, dy, 2.4, len);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (kind === 'frost') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 0.7;
      for (var f = 0; f < 60; f++) {
        var fx0 = Math.random() * w, fy0 = Math.random() * h, fl = rand(4, 14), fa = Math.random() * Math.PI;
        ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.lineTo(fx0 + Math.cos(fa) * fl, fy0 + Math.sin(fa) * fl); ctx.stroke();
      }
    }
  }

  function setupWipe(el) {
    var act = { el: el, kind: 'wipe', done: false };
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    var canvas = doc.createElement('canvas');
    canvas.className = 'mtc-cover';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var threshold = num(el.getAttribute('data-threshold'), 0.5);
    var kind = el.getAttribute('data-cover') || 'fog';
    var color = el.getAttribute('data-cover-color') || cssVar('--cover', '');
    var COLS = 18, ROWS = 28;
    var grid = new Uint8Array(COLS * ROWS);
    var cleared = 0;
    var w = 0, h = 0, brush = 0, lastPoint = null, painted = false;
    function size() {
      var r = el.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      canvas.width = w;
      canvas.height = h;
      brush = Math.max(16, Math.min(w, h) * 0.085);
      paintCover(ctx, w, h, kind, color);
      painted = true;
    }
    function mark(x, y) {
      var reach = brush * 0.9;
      for (var row = 0; row < ROWS; row++) {
        for (var col = 0; col < COLS; col++) {
          var idx = row * COLS + col;
          if (grid[idx]) continue;
          var cx = (col + 0.5) * w / COLS, cy = (row + 0.5) * h / ROWS;
          if ((cx - x) * (cx - x) + (cy - y) * (cy - y) < reach * reach) { grid[idx] = 1; cleared++; }
        }
      }
    }
    function erase(x, y) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, brush);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g;
      ctx.fillRect(x - brush, y - brush, brush * 2, brush * 2);
      ctx.globalCompositeOperation = 'source-over';
      mark(x, y);
    }
    function stroke(e) {
      var r = canvas.getBoundingClientRect();
      var p = { x: (e.clientX - r.left) * (w / r.width), y: (e.clientY - r.top) * (h / r.height) };
      if (lastPoint) {
        var dist = Math.hypot(p.x - lastPoint.x, p.y - lastPoint.y);
        var steps = Math.max(1, Math.ceil(dist / (brush / 3)));
        for (var s = 1; s <= steps; s++) erase(lastPoint.x + (p.x - lastPoint.x) * s / steps, lastPoint.y + (p.y - lastPoint.y) * s / steps);
      } else erase(p.x, p.y);
      lastPoint = p;
      el.style.setProperty('--wiped', (cleared / grid.length).toFixed(3));
      if (cleared / grid.length >= threshold) complete('touch');
    }
    var down = false;
    canvas.addEventListener('pointerdown', function (e) {
      if (!state.live || act.done) return;
      touched();
      down = true;
      lastPoint = null;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      haptic('soft');
      stroke(e);
    });
    canvas.addEventListener('pointermove', function (e) { if (down && !act.done) { markActivity(); stroke(e); } });
    function up() { down = false; lastPoint = null; }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    function complete(by) {
      if (act.done) return;
      canvas.style.opacity = '0';
      canvas.style.pointerEvents = 'none';
      later(950, function () { if (canvas.parentNode) canvas.parentNode.removeChild(canvas); });
      el.style.setProperty('--wiped', '1');
      if (by !== 'auto') haptic('celebrate');
      var kindBurst = el.getAttribute('data-burst');
      if (kindBurst) burst(kindBurst, centerOf(el), palette(el), 0.8);
      finish(act, by);
    }
    act.setup = size;
    act.complete = function () { complete('auto'); };
    act.still = function () {
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      el.style.setProperty('--wiped', '1');
      el.setAttribute('data-done', '');
      act.done = true;
    };
    act.resize = function () { if (!act.done && painted) { grid.fill(0); cleared = 0; size(); } };
    return act;
  }

  function setupDeck(el) {
    var act = { el: el, kind: 'deck', done: false };
    var items = Array.prototype.filter.call(el.children, function (c) { return !c.hasAttribute('data-hint') && c.tagName !== 'CANVAS'; });
    var index = 0;
    if (items.length < 2) return null;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    function layout() {
      el.setAttribute('data-index', String(index));
      items.forEach(function (item, i) {
        item.style.setProperty('--depth', String(i - index));
        item.style.setProperty('--i', String(i));
        item.style.zIndex = String(items.length - i);
        if (i === index) item.setAttribute('data-current', ''); else item.removeAttribute('data-current');
      });
    }
    function advance(dir, by) {
      if (index >= items.length - 1) return;
      items[index].setAttribute('data-gone', dir || 'left');
      index++;
      layout();
      if (by !== 'auto') haptic('tap');
      if (index === items.length - 1) {
        var kind = el.getAttribute('data-burst');
        if (kind) burst(kind, centerOf(el), palette(el), 0.8);
        finish(act, by);
      }
    }
    var startX = null;
    el.addEventListener('pointerdown', function (e) { if (state.live) { startX = e.clientX; touched(); } });
    el.addEventListener('pointerup', function (e) {
      if (!state.live || startX === null) return;
      var dx = e.clientX - startX;
      startX = null;
      advance(dx > 30 ? 'right' : 'left', 'touch');
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); touched(); advance('left', 'touch'); } });
    layout();
    el.style.setProperty('--n', String(items.length));
    act.complete = function () {
      (function next() {
        if (index < items.length - 1) { advance('left', 'auto'); later(380, next); }
      })();
    };
    act.still = function () { el.setAttribute('data-done', ''); act.done = true; };
    return act;
  }

  function setupSequence(el) {
    var act = { el: el, kind: 'sequence', done: false };
    var items = Array.prototype.filter.call(el.children, function (c) { return !c.hasAttribute('data-hint'); });
    // An empty thread must not hold the reveal hostage.
    if (!items.length) return null;
    var gap = num(el.getAttribute('data-gap'), 1100);
    var delay = num(el.getAttribute('data-delay'), 500);
    var typing = el.hasAttribute('data-typing');
    var typingMs = num(el.getAttribute('data-typing-ms'), 900);
    var cut = false;
    items.forEach(function (item, i) { item.style.setProperty('--i', String(i)); });
    function show(item) {
      item.setAttribute('data-shown', '');
      if (el.scrollHeight > el.clientHeight + 1) el.scrollTop = el.scrollHeight;
    }
    act.live = function () {
      var t = delay;
      items.forEach(function (item, i) {
        var bubble = null;
        if (typing) {
          later(t, function () {
            if (cut) return;
            bubble = doc.createElement('div');
            bubble.className = 'mtc-typing ' + item.className;
            bubble.setAttribute('aria-hidden', 'true');
            bubble.innerHTML = '<i></i><i></i><i></i>';
            el.insertBefore(bubble, item);
          });
          t += typingMs;
        }
        later(t, function () {
          if (bubble && bubble.parentNode) bubble.parentNode.removeChild(bubble);
          show(item);
          if (el.hasAttribute('data-haptic')) haptic('soft');
          if (i === items.length - 1) finish(act, 'auto');
        });
        t += gap;
      });
    };
    act.complete = function () {
      cut = true;
      Array.prototype.forEach.call(el.querySelectorAll('.mtc-typing'), function (b) { b.parentNode.removeChild(b); });
      items.forEach(show);
      finish(act, 'auto');
    };
    act.still = function () { items.forEach(function (item) { item.setAttribute('data-shown', ''); }); el.setAttribute('data-done', ''); act.done = true; };
    return act;
  }

  // ---------------------------------------------------------------- particles

  var fxCanvas = null, fxCtx = null, dpr = Math.min(win.devicePixelRatio || 1, 2);
  var DENSITY = { low: 16, mid: 34, high: 60 };

  function drawShape(ctx, kind, p) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    var s = p.size;
    switch (kind) {
      case 'hearts':
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.35, -s * 0.45, -s, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.45, -s, s, -s * 0.35, 0, s * 0.35);
        ctx.fill();
        break;
      case 'petals':
        ctx.scale(1, Math.abs(Math.cos(p.flip)) * 0.7 + 0.3);
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.45, s, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'confetti':
        ctx.scale(1, Math.cos(p.flip));
        ctx.fillRect(-s * 0.35, -s * 0.7, s * 0.7, s * 1.4);
        break;
      case 'rain':
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, s);
        ctx.stroke();
        break;
      case 'bubbles':
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, s, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'lanterns':
        var lg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 2.2);
        lg.addColorStop(0, p.color);
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha *= 0.35;
        ctx.fillStyle = lg;
        ctx.fillRect(-s * 2.2, -s * 2.2, s * 4.4, s * 4.4);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, -s * 0.7); ctx.lineTo(s * 0.5, -s * 0.7); ctx.lineTo(s * 0.4, s * 0.7); ctx.lineTo(-s * 0.4, s * 0.7);
        ctx.closePath();
        ctx.fill();
        break;
      case 'stars':
      case 'sparks':
        ctx.beginPath();
        for (var k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 4);
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.18, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.18, 0);
        }
        ctx.fill();
        break;
      default: // snow, dust, embers
        ctx.beginPath();
        ctx.arc(0, 0, s, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
  }

  function spawnAmbient(sys, fresh) {
    var w = sys.w, h = sys.h, k = sys.kind;
    var p = { x: rand(0, w), y: 0, vx: 0, vy: 0, rot: 0, vr: 0, flip: rand(0, 6), vf: rand(2, 5), size: 2, alpha: 1, age: 0, life: Infinity, sway: rand(0, 6), color: pick(sys.colors) };
    var top = fresh ? rand(0, h) : -12;
    var bottom = fresh ? rand(0, h) : h + 12;
    if (k === 'snow') { p.y = top; p.vy = rand(14, 34); p.size = rand(1.2, 3.2); p.alpha = rand(0.45, 0.9); }
    else if (k === 'dust') { p.y = rand(0, h); p.vx = rand(-4, 4); p.vy = rand(-5, 3); p.size = rand(0.6, 1.6); p.alpha = 0; p.life = rand(5, 10); }
    else if (k === 'embers') { p.y = bottom; p.vy = -rand(20, 52); p.size = rand(1, 2.4); p.life = rand(3, 7); }
    else if (k === 'petals') { p.y = top; p.vy = rand(22, 46); p.size = rand(4, 7.5); p.rot = rand(0, 6); p.vr = rand(-1.2, 1.2); }
    else if (k === 'hearts') { p.y = bottom; p.vy = -rand(16, 34); p.size = rand(5, 10); p.life = rand(6, 11); p.alpha = rand(0.5, 0.9); }
    else if (k === 'confetti') { p.y = top; p.vy = rand(40, 90); p.size = rand(4, 7); p.rot = rand(0, 6); p.vr = rand(-3, 3); }
    else if (k === 'rain') { p.y = fresh ? rand(0, h) : -30; p.vy = rand(420, 680); p.vx = -30; p.size = rand(10, 22); p.rot = 0.05; p.alpha = rand(0.25, 0.5); }
    else if (k === 'bubbles') { p.y = bottom; p.vy = -rand(18, 46); p.size = rand(2.5, 8); p.alpha = rand(0.35, 0.7); }
    else if (k === 'stars') { p.y = rand(0, h); p.size = rand(1.2, 3.4); p.life = Infinity; p.twinkle = rand(0.6, 2.2); }
    else if (k === 'lanterns') { p.y = bottom; p.vy = -rand(12, 26); p.size = rand(5, 9); p.life = rand(12, 20); }
    return p;
  }

  function setupParticles(el) {
    var kind = el.getAttribute('data-particles');
    var canvas = el;
    if (el.tagName !== 'CANVAS') {
      canvas = doc.createElement('canvas');
      canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      el.appendChild(canvas);
    }
    var sys = {
      kind: kind, canvas: canvas, ctx: canvas.getContext('2d'), parts: [], colors: palette(el),
      density: el.getAttribute('data-density') || 'mid',
      from: el.getAttribute('data-from') || 'live', until: el.getAttribute('data-until') || '',
      active: false, fade: 1, w: 0, h: 0, target: 0
    };
    sys.resize = function () {
      var r = canvas.getBoundingClientRect();
      sys.w = Math.max(1, r.width);
      sys.h = Math.max(1, r.height);
      canvas.width = Math.round(sys.w * dpr);
      canvas.height = Math.round(sys.h * dpr);
      var areaScale = Math.max(0.4, Math.min(1.6, (sys.w * sys.h) / (360 * 640)));
      sys.target = Math.round((DENSITY[sys.density] || DENSITY.mid) * areaScale * (lowPower ? 0.6 : 1));
      if (kind === 'rain') sys.target = Math.round(sys.target * 1.8);
    };
    sys.start = function () {
      if (sys.active) return;
      sys.active = true;
      for (var i = 0; i < sys.target; i++) sys.parts.push(spawnAmbient(sys, true));
    };
    systems.push(sys);
    return sys;
  }

  function stepAmbient(sys, dt, now) {
    if (!sys.active) return;
    var ctx = sys.ctx;
    // data-until="reveal": the weather stops — fewer drops, slower, then none.
    if (sys.until === 'reveal' && state.revealed) sys.fade = Math.max(0, sys.fade - dt / 2.6);
    var speed = sys.kind === 'rain' ? 0.25 + 0.75 * sys.fade : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sys.w, sys.h);
    for (var i = sys.parts.length - 1; i >= 0; i--) {
      var p = sys.parts[i];
      p.age += dt;
      p.x += (p.vx + Math.sin(now / 1000 * 1.3 + p.sway) * (sys.kind === 'rain' || sys.kind === 'stars' ? 0 : 9)) * dt * speed;
      p.y += p.vy * dt * speed;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      if (sys.kind === 'dust') p.alpha = Math.sin(Math.min(1, p.age / p.life) * Math.PI) * 0.8;
      if (sys.kind === 'embers') p.alpha = (1 - p.age / p.life) * (0.6 + 0.4 * Math.sin(now / 90 + p.sway));
      if (sys.kind === 'stars') p.alpha = 0.35 + 0.65 * Math.abs(Math.sin(now / 1000 * p.twinkle + p.sway));
      if (sys.kind === 'hearts' || sys.kind === 'lanterns') p.alpha = Math.min(0.9, (1 - p.age / p.life) * 1.2);
      var out = p.age > p.life || p.y > sys.h + 30 || p.y < -30 || p.x < -30 || p.x > sys.w + 30;
      if (out) {
        if (sys.parts.length <= sys.target * sys.fade + 0.5) sys.parts[i] = spawnAmbient(sys, false);
        else sys.parts.splice(i, 1);
        continue;
      }
      drawShape(ctx, sys.kind, p);
    }
  }

  function ensureFx() {
    if (fxCanvas) return;
    fxCanvas = doc.createElement('canvas');
    fxCanvas.className = 'mtc-fx';
    fxCanvas.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(fxCanvas);
    fxCtx = fxCanvas.getContext('2d');
    sizeFx();
  }
  function sizeFx() {
    if (!fxCanvas) return;
    fxCanvas.width = Math.round(innerWidth * dpr);
    fxCanvas.height = Math.round(innerHeight * dpr);
  }

  var BURST_KINDS = { confetti: 1, hearts: 1, petals: 1, sparks: 1, stars: 1, bubbles: 1, embers: 1 };
  function burst(kind, origin, colors, scale) {
    if (still || !BURST_KINDS[kind]) return;
    ensureFx();
    var count = Math.round(({ confetti: 70, hearts: 18, petals: 30, sparks: 34, stars: 20, bubbles: 22, embers: 30 }[kind]) * (scale || 1) * (lowPower ? 0.65 : 1));
    for (var i = 0; i < count; i++) {
      var angle = kind === 'hearts' || kind === 'bubbles' || kind === 'embers' ? rand(-Math.PI * 0.85, -Math.PI * 0.15) : rand(0, Math.PI * 2);
      var speed = kind === 'sparks' ? rand(160, 360) : kind === 'confetti' ? rand(140, 420) : rand(60, 200);
      bursts.push({
        kind: kind, x: origin.x, y: origin.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (kind === 'confetti' ? 120 : 0),
        rot: rand(0, 6), vr: rand(-6, 6), flip: rand(0, 6), vf: rand(4, 10),
        size: kind === 'sparks' ? rand(3, 6) : kind === 'hearts' ? rand(6, 12) : rand(3.5, 7),
        alpha: 1, age: 0, life: kind === 'sparks' ? rand(0.5, 0.9) : rand(1.4, 2.6), color: pick(colors), sway: rand(0, 6)
      });
    }
    startLoop();
  }
  function stepBursts(dt) {
    if (!fxCtx) return;
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.clearRect(0, 0, innerWidth, innerHeight);
    for (var i = bursts.length - 1; i >= 0; i--) {
      var p = bursts[i];
      p.age += dt;
      if (p.age > p.life) { bursts.splice(i, 1); continue; }
      var gravity = p.kind === 'hearts' || p.kind === 'bubbles' || p.kind === 'embers' ? -40 : p.kind === 'sparks' ? 0 : 260;
      var drag = p.kind === 'confetti' || p.kind === 'petals' ? 2.2 : 1.4;
      p.vx -= p.vx * drag * dt;
      p.vy += gravity * dt - p.vy * drag * dt * 0.6;
      p.x += p.vx * dt + Math.sin(p.age * 5 + p.sway) * (p.kind === 'petals' || p.kind === 'confetti' ? 0.6 : 0);
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      p.alpha = Math.min(1, (1 - p.age / p.life) * 1.6);
      drawShape(fxCtx, p.kind, p);
    }
  }

  // ---------------------------------------------------------------- loop

  var looping = false, lastFrame = 0;
  var pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  function startLoop() {
    if (looping || still || doc.hidden) return;
    looping = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    if (doc.hidden) { looping = false; return; }
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4);
    pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);
    root.style.setProperty('--px', pointer.x.toFixed(3));
    root.style.setProperty('--py', pointer.y.toFixed(3));
    for (var i = 0; i < systems.length; i++) stepAmbient(systems[i], dt, now);
    stepBursts(dt);
    requestAnimationFrame(frame);
  }
  win.addEventListener('pointermove', function (e) {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // ---------------------------------------------------------------- phases

  function required() {
    return acts.filter(function (a) { return REQUIRED[a.kind] && !a.el.hasAttribute('data-optional'); });
  }
  function maybeReveal(by) {
    if (state.revealed || !state.live) return;
    if (required().every(function (a) { return a.done; })) reveal(by);
  }
  function reveal(by) {
    if (state.revealed) return;
    state.revealed = true;
    root.setAttribute('data-revealed', '');
    hideHints();
    metrics.revealedAt = performance.now();
    metrics.revealedBy = by || 'auto';
    post('revealed', { by: metrics.revealedBy, ms: Math.round(metrics.revealedAt - metrics.liveAt) });
    var kind = card.getAttribute('data-reveal-burst');
    if (kind) burst(kind, centerOf(card), palette(card), 1);
    systems.forEach(function (s) { if (s.from === 'reveal') s.start(); });
  }

  function goLive() {
    if (state.live) return;
    state.live = true;
    root.setAttribute('data-state', 'live');
    metrics.liveAt = performance.now();
    markActivity();
    post('live');
    acts.forEach(function (a) { if (a.live) try { a.live(); } catch (e) { report(e); } });
    systems.forEach(function (s) { if (s.from !== 'reveal') s.start(); });
    startLoop();
    var needs = required();
    if (!needs.length) {
      later(num(card.getAttribute('data-reveal-after'), 2400), function () { reveal('auto'); });
    } else {
      later(num(card.getAttribute('data-hint-delay'), 1800), function () { if (!state.interacted && !state.revealed) showHints(); });
      // Nobody should miss the payoff: after a long idle (30s; reading a long apology
      // takes a while), finish the touches for them.
      (function idle() {
        later(1000, function () {
          if (state.revealed) return;
          if (performance.now() - state.lastActivity > num(card.getAttribute('data-idle-ms'), 30000)) {
            required().forEach(function (a) { if (!a.done && a.complete) a.complete(); });
          } else idle();
        });
      })();
    }
  }

  function goStill() {
    root.setAttribute('data-still', '');
    root.setAttribute('data-state', 'live');
    acts.forEach(function (a) { if (a.still) try { a.still(); } catch (e) { report(e); } });
    state.revealed = true;
    root.setAttribute('data-revealed', '');
    root.style.setProperty('--hold', '1');
    // One settled frame of the ambient layer, so the poster still has its weather.
    systems.forEach(function (s) {
      if (s.until === 'reveal') return;
      s.start();
      for (var t = 0; t < 40; t++) stepAmbient(s, 0.05, t * 50);
    });
  }

  function report(e) {
    metrics.errors.push(String(e && e.message || e));
  }

  function init() {
    var builders = { tap: setupTap, hold: setupHold, wipe: setupWipe, deck: setupDeck, sequence: setupSequence, count: setupCount, type: setupType };
    Array.prototype.forEach.call(doc.querySelectorAll('[data-act]'), function (el) {
      var build = builders[el.getAttribute('data-act')];
      if (!build) return;
      try {
        var act = build(el);
        if (act) acts.push(act);
      } catch (e) { report(e); }
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-particles]'), function (el) {
      try { setupParticles(el); } catch (e) { report(e); }
    });
    try { setupHints(); } catch (e) { report(e); }
  }

  function layoutAll() {
    try { fitText(); } catch (e) { report(e); }
    Array.prototype.forEach.call(doc.querySelectorAll('[data-split]'), function (el) {
      if (el.getAttribute('data-act') !== 'type') split(el, el.getAttribute('data-split'));
    });
    acts.forEach(function (a) { if (a.prepare) try { a.prepare(); } catch (e) { report(e); } });
    acts.forEach(function (a) { if (a.setup) try { a.setup(); } catch (e) { report(e); } });
    systems.forEach(function (s) { s.resize(); });
  }

  // ---------------------------------------------------------------- fit

  // The model sizes type by eye; the browser knows. In the finished state, shrink
  // any slot whose words break mid-word, spill out of the card or out of a
  // clipping box, then shrink every slot together while two of them collide.
  // Type only ever gets smaller, and never below 55% of the model's choice.
  function textRect(el) {
    var range = doc.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect();
  }
  function brokenWord(el) {
    if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) return false;
    var node = el.firstChild, re = /\S+/g, m, range = doc.createRange();
    while ((m = re.exec(node.data))) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      var rects = range.getClientRects(), lines = 0, lastTop = null;
      for (var i = 0; i < rects.length; i++) {
        if (rects[i].width < 0.5) continue;
        if (lastTop === null || Math.abs(rects[i].top - lastTop) > 2) { lines++; lastTop = rects[i].top; }
      }
      if (lines > 1) return true;
    }
    return false;
  }
  function spills(el, cr) {
    var r = textRect(el);
    if (!r.width) return false;
    if (r.left < cr.left - 1 || r.right > cr.right + 1 || r.top < cr.top - 1 || r.bottom > cr.bottom + 1) return true;
    for (var n = el.parentElement; n && n !== card; n = n.parentElement) {
      var o = getComputedStyle(n);
      if (/(hidden|clip|auto|scroll)/.test(o.overflowX + o.overflowY)) {
        var b = n.getBoundingClientRect();
        if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) return true;
      }
    }
    return false;
  }
  function collide(slots) {
    var rects = slots.map(textRect);
    for (var i = 0; i < rects.length; i++) for (var j = i + 1; j < rects.length; j++) {
      var a = rects[i], b = rects[j];
      var ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      var iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      var smaller = Math.min(a.width * a.height, b.width * b.height) || 1;
      if ((ix * iy) / smaller > 0.12) return true;
    }
    return false;
  }
  function fitText() {
    var slots = Array.prototype.slice.call(doc.querySelectorAll('main.card [data-slot]'));
    if (!slots.length) return;
    var hadStill = root.hasAttribute('data-still'), hadRevealed = root.hasAttribute('data-revealed');
    root.setAttribute('data-still', '');
    root.setAttribute('data-revealed', '');
    try {
      var cr = card.getBoundingClientRect();
      var base = slots.map(function (el) { el.style.fontSize = ''; return parseFloat(getComputedStyle(el).fontSize); });
      // Never below 60% of the model's size, nor below 13px for reading text.
      function floor(i) { return Math.max(base[i] * 0.6, Math.min(base[i], 13)); }
      function shrink(el, i) {
        var next = parseFloat(el.style.fontSize || base[i]) * 0.94;
        if (next < floor(i)) return false;
        el.style.fontSize = next.toFixed(2) + 'px';
        return true;
      }
      slots.forEach(function (el, i) {
        for (var k = 0; k < 14 && (brokenWord(el) || spills(el, cr)); k++) if (!shrink(el, i)) break;
        // A box measured in ch shrinks with its type; if shrinking did not help, a
        // broken word at full size reads better than an unbroken one at 8px.
        if (brokenWord(el) && !spills(el, cr)) el.style.fontSize = '';
      });
      for (var g = 0; g < 8 && collide(slots); g++) slots.forEach(shrink);
      metrics.fit = slots.map(function (el, i) {
        var now = parseFloat(el.style.fontSize || base[i]);
        return { slot: el.getAttribute('data-slot'), from: Math.round(base[i] * 10) / 10, to: Math.round(now * 10) / 10 };
      }).filter(function (f) { return f.to < f.from; });
      unblockTouches();
    } finally {
      if (!hadStill) root.removeAttribute('data-still');
      if (!hadRevealed) root.removeAttribute('data-revealed');
    }
  }

  // Decoration laid over a touch would swallow the finger. Anything that is not
  // itself a touch and sits on top of one stops taking pointer events.
  function unblockTouches() {
    var unblocked = [];
    Array.prototype.forEach.call(doc.querySelectorAll('[data-act="tap"],[data-act="hold"],[data-act="deck"],[data-act="wipe"]'), function (el) {
      var r = touchRect(el);
      [[0.5, 0.5], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3]].forEach(function (f) {
        for (var guard = 0; guard < 6; guard++) {
          var top = doc.elementFromPoint(r.left + r.width * f[0], r.top + r.height * f[1]);
          if (!top || top === el || el.contains(top) || top.closest('[data-act]') || top === doc.body || top === root || top === card) return;
          // Climb to the outermost ancestor that still does not contain the touch.
          var blocker = top;
          while (blocker.parentElement && blocker.parentElement !== card && !blocker.parentElement.contains(el)) blocker = blocker.parentElement;
          blocker.style.pointerEvents = 'none';
          unblocked.push(blocker.className || blocker.tagName);
        }
      });
    });
    if (unblocked.length) metrics.unblocked = unblocked;
  }

  var resizeTimer = 0;
  win.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      fitStage();
      sizeFx();
      systems.forEach(function (s) { s.resize(); });
      acts.forEach(function (a) { if (a.resize) a.resize(); });
      placeHints();
    }, 150);
  });
  doc.addEventListener('visibilitychange', function () {
    if (doc.hidden) root.setAttribute('data-paused', '');
    else { root.removeAttribute('data-paused'); startLoop(); }
  });
  win.addEventListener('message', function (e) {
    var data = e.data;
    if (!data || data.source !== 'mtc-host') return;
    if (data.type === 'play') goLive();
    if (data.type === 'still') goStill();
  });

  try {
    init();
  } catch (e) {
    report(e);
  }

  // The font stylesheet arrives as media="print" so a slow font CDN never blocks the
  // card; switch it on, wait for it (capped), then for the faces it declares (capped).
  function cap(promise, ms) {
    return Promise.race([promise, new Promise(function (r) { setTimeout(r, ms); })]);
  }
  var fontLink = doc.querySelector('link[data-mtc-fonts]');
  var sheetReady = Promise.resolve();
  if (fontLink) {
    sheetReady = fontLink.sheet ? Promise.resolve() : new Promise(function (r) {
      fontLink.addEventListener('load', r);
      fontLink.addEventListener('error', r);
    });
    fontLink.media = 'all';
  }
  cap(sheetReady, 2500).then(function () {
    return cap(doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve(), 1500);
  }).then(function () {
    // Layout is synchronous, so un-hiding first cannot flash an unfitted frame,
    // and hit-testing for covered touches needs the card visible.
    root.setAttribute('data-laid', '');
    try {
      layoutAll();
    } catch (e) { report(e); }
    metrics.readyAt = performance.now();
    post('ready');
    if (still) goStill();
    else if (!waitForParent) goLive();
  }).catch(function (e) {
    report(e);
    goStill();
  });
})();
