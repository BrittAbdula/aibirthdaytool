import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setContent('<iframe sandbox="allow-scripts" style="width:390px;height:844px"></iframe>');
  await page.evaluate(() => {
    window.events = [];
    window.addEventListener('message', event => {
      if (event.source === document.querySelector('iframe').contentWindow && event.data?.type === 'mewtru-interactive') window.events.push(event.data);
    });
  });
  for (const fixture of ['fixture-free', 'fixture-hold', 'fixture-repair']) {
    const html = fs.readFileSync(`output/html-prototype/free-design-study/${fixture}.html`, 'utf8');
    await page.evaluate(html => { window.events = []; document.querySelector('iframe').srcdoc = html; }, html);
    await page.waitForFunction(() => window.events.some(event => event.event === 'ready'));
    const frame = page.frameLocator('iframe');
    assert.equal(await frame.locator('html').getAttribute('data-revealed'), null);
    await page.evaluate(() => document.querySelector('iframe').contentWindow.postMessage('mewtru-interactive-ready', '*'));
    await page.waitForFunction(() => window.events.filter(event => event.event === 'ready').length === 2);
    await frame.locator('.touch-hint').click();
    await page.waitForFunction(() => window.events.filter(event => event.event === 'reveal').length === 1);
    await frame.locator('[data-act]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.events.filter(event => event.event === 'reveal').length), 1, 'Repeated open is not another reveal');
    await frame.locator('.replay').click();
    await page.waitForFunction(() => window.events.some(event => event.event === 'replay'));
    assert.equal(await frame.locator('html').getAttribute('data-revealed'), null);
    if (fixture === 'fixture-repair') assert.deepEqual(new Set(await page.evaluate(() => window.events[0].corrections)), new Set(['contrast', 'layout']));
    await page.evaluate(html => { window.events = []; document.querySelector('iframe').srcdoc = html.replace('<html ', '<html data-still '); }, html);
    await frame.locator('html[data-revealed]').waitFor();
    assert.equal(await page.evaluate(() => window.events.length), 0, 'Still previews never emit recipient events');
    console.log(`${fixture}: sandbox ready handshake, reveal, repeated click, replay, quality signals and preview isolation passed`);
  }
} finally { await browser.close(); }
