import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const study = process.argv.includes('--free') ? 'free-design-study' : 'production-study';
const customDirectory = process.argv.find(arg => arg.startsWith('--directory='))?.slice('--directory='.length);
const directory = path.resolve(customDirectory || 'output/html-prototype/' + study);
const cardUrl = file => customDirectory ? pathToFileURL(path.join(directory, file)).href : `http://127.0.0.1:8765/${study}/${file}`;
const selected = process.argv.find(arg => arg.startsWith('--only='))?.split('=')[1].split(',');
const files = fs.readdirSync(directory).filter(name => /^(?:\d+|fixture-.+)\.html$/.test(name) && (!selected || selected.includes(name.replace('.html', ''))));
const browser = await chromium.launch({ headless: true });
const rows = [];
try {
  const offline = await browser.newPage();
  let releaseFonts;
  await offline.route('https://fonts.googleapis.com/**', route => new Promise(resolve => {
    releaseFonts = async () => { await route.abort(); resolve(); };
  }));
  await offline.goto(cardUrl(`${study === 'free-design-study' ? 'fixture-free' : 'fixture-playful'}.html`), { waitUntil:'domcontentloaded', timeout:2000 });
  await offline.locator('[data-act]').click({ timeout:1500 });
  assert.ok(await offline.evaluate(() => document.documentElement.hasAttribute('data-revealed')), 'Unresolved font stylesheet cannot block interaction');
  await releaseFonts?.();
  await offline.close();
  console.log('Unresolved font stylesheet: interaction ready without waiting for fonts');
  for (const file of files) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const checks = [];
    for (const [width, height] of [[320,568], [360,540], [360,640], [390,844]]) {
      await page.setViewportSize({ width, height });
      await page.goto(cardUrl(file));
      await page.evaluate(() => document.fonts.ready);
      await page.locator('[data-act]').waitFor({ state: 'visible' });
      await page.waitForTimeout(1400);
      const before = await page.evaluate(() => document.documentElement.hasAttribute('data-revealed'));
      assert.equal(await page.locator('[data-slot="reveal"]').evaluate(e => getComputedStyle(e).visibility), 'hidden', 'No surprise visible before touch');
      assert.equal(before, false, `${file}: must wait for an actual interaction`);
      const act = page.locator('[data-act]');
      const kind = await act.getAttribute('data-act');
      if (await page.locator('html').getAttribute('data-free-design') !== null) {
        assert.ok(await act.evaluate(button => {
          // Thin line art (e.g. a skateboard) may comprise several small shapes.
          const shapes = [...button.querySelectorAll('*')].filter(node => {
            const s = getComputedStyle(node), r = node.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0;
          }).map(node => node.getBoundingClientRect());
          return shapes.length > 0 && Math.max(...shapes.map(r => r.right)) - Math.min(...shapes.map(r => r.left)) >= 32
            && Math.max(...shapes.map(r => r.bottom)) - Math.min(...shapes.map(r => r.top)) >= 32;
        }), `${file}: preserve the illustrated object, including flex/grid and minimum height`);
      }
      if (kind === 'hold') {
        await act.scrollIntoViewIfNeeded();
        let rect = await act.boundingBox();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(100);
        await page.mouse.up();
        assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-revealed')), false, 'Short hold cancels');
        await page.mouse.down();
        await page.waitForTimeout(1250);
        await page.mouse.up();
      } else await act.click();
      assert.ok(await page.evaluate(() => document.documentElement.hasAttribute('data-revealed')), `${file}: real ${kind} reveal`);
      await page.waitForTimeout(100);
      const layout = await page.evaluate(() => {
        const rect = element => { const r = element.getBoundingClientRect(); return { x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom }; };
        const rgb = text => text.match(/[\d.]+/g).slice(0,3).map(Number);
        const luminance = c => c.map(n => { const v=n/255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4; }).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
        const ground = luminance(rgb(getComputedStyle(document.documentElement).backgroundColor));
        const free = document.documentElement.hasAttribute('data-free-design');
        const slots = [...document.querySelectorAll('[data-slot],.touch-hint,.replay')].filter(e=>!e.hidden).map(element => {
          const style = getComputedStyle(element); const ink = luminance(rgb(style.color));
          const paper = free ? luminance(rgb(getComputedStyle(element.closest('[data-slot]')).backgroundColor)) : ground;
          return { slot:element.dataset.slot || element.className, rect:rect(element), contrast:(Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05), size:parseFloat(style.fontSize), text:element.textContent };
        });
        return { quality:window.__cardQualityReport, width:innerWidth, scrollWidth:document.documentElement.scrollWidth, slots, act:rect(document.querySelector('[data-act]')), card:rect(document.querySelector('main')) };
      });
      assert.ok(layout.scrollWidth <= width, `${file}: no horizontal overflow at ${width}`);
      assert.ok(layout.act.width >= 44 && layout.act.height >= 44, `${file}: reachable touch target`);
      for (const slot of layout.slots) {
        assert.ok(slot.contrast >= 4.5, `${file}: ${slot.slot} contrast ${slot.contrast}`);
        assert.ok(slot.size >= 14, `${file}: legible lettering`);
        assert.ok(slot.rect.x >= 16 && slot.rect.right <= width - 16, `${file}: ${slot.slot} outside safe margins`);
        const overlap = Math.min(slot.rect.right,layout.act.right)-Math.max(slot.rect.x,layout.act.x)>1 && Math.min(slot.rect.bottom,layout.act.bottom)-Math.max(slot.rect.y,layout.act.y)>1;
        assert.ok(!overlap, `${file}: ${slot.slot} collides with the interaction`);
      }
      checks.push({ width,height,quality:layout.quality,minimumContrast:Math.min(...layout.slots.map(s=>s.contrast)), realInteraction:kind, scrollHeight:Math.round(layout.card.height) });
      if (width === 360 && height === 640) {
        await page.waitForTimeout(1400);
        await page.evaluate(() => scrollTo(0,0));
        await page.screenshot({ path:path.join(directory,file.replace('.html','.png')), fullPage:false });
      }
      await page.locator('.replay').click();
      assert.equal(await page.evaluate(() => document.documentElement.hasAttribute('data-revealed')), false);
      await act.focus();
      await page.keyboard.press('Enter');
      assert.ok(await page.evaluate(() => document.documentElement.hasAttribute('data-revealed')), 'Keyboard opens tap and hold cards');
    }
    await page.emulateMedia({ reducedMotion:'reduce' });
    await page.reload();
    const artwork = () => page.evaluate(() => [...document.querySelectorAll('[data-act],[data-act] *')].flatMap(e => [null, '::before', '::after'].map(pseudo => {
      const s = getComputedStyle(e, pseudo);
      return [s.transform,s.opacity,s.backgroundColor,s.backgroundImage,s.borderColor,s.clipPath,s.width,s.height,s.rotate,s.scale].join('|');
    })).join('\n'));
    const originalArt = await artwork();
    await page.locator('.touch-hint').click();
    assert.ok(await page.evaluate(() => document.documentElement.hasAttribute('data-revealed')));
    if (await page.locator('html').getAttribute('data-free-design') !== null) {
      assert.notEqual(await artwork(), originalArt, `${file}: touching changes the artwork, not only the text`);
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('[data-slot="lines"] p')].every(p => p.getBoundingClientRect().height > 0 && getComputedStyle(p).visibility === 'visible')), `${file}: no hidden body paragraphs`);
      const ranges = await page.evaluate(() => [...document.querySelectorAll('[data-slot]')].flatMap(slot => {
        const walker = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT); const bounds = [];
        while (walker.nextNode()) { const range = document.createRange(); range.selectNodeContents(walker.currentNode); bounds.push(...[...range.getClientRects()].map(r => ({left:r.left,right:r.right}))); }
        return bounds;
      }));
      assert.ok(ranges.every(r => r.left >= 15 && r.right <= 375), `${file}: actual text runs stay readable at 390px`);
    }
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('h1')).animationName), 'none');
    assert.deepEqual(errors, []);
    rows.push({ file,checks,keyboard:true,reducedMotion:true,errors });
    console.log(`${file}: 4 widths, touch, replay, keyboard, reduced motion passed`);
    await page.close();
  }
  const previous = selected && fs.existsSync(path.join(directory, 'checks.json')) ? JSON.parse(fs.readFileSync(path.join(directory, 'checks.json'), 'utf8')).filter(row => !rows.some(next => next.file === row.file)) : [];
  fs.writeFileSync(path.join(directory,'checks.json'),JSON.stringify([...previous, ...rows],null,2));
} finally { await browser.close(); }
