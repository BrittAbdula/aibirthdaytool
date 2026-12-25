import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const origin = process.env.CARD_TEST_ORIGIN || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route('**/api/auth/session*', route => route.fulfill({ json: {
    user: { id: 'isolated-format-test', name: 'Test', plan: 'FREE' }, expires: '2099-01-01T00:00:00Z',
  } }));
  await page.route('**/api/quota*', route => route.fulfill({ json: {
    signedIn: true, hasPaidAccess: false, unlimited: false, cardsRemaining: 1, trialRemaining: 1,
    packRemaining: 0, adRemaining: 0, canEarnAdReward: false, dailyAllowance: 1, label: '1 card',
  } }));
  // Every generation is intercepted: the test never writes a card or spends credits.
  let payload;
  await page.route('**/api/generate-card*', async route => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 400, json: { error: 'Isolated dispatch check complete' } });
  });
  // The server-rendered form is visible before its event handlers hydrate.
  const sessionReady = page.waitForResponse(response => response.url().includes('/api/auth/session') && response.status() === 200, { timeout: 60000 });
  await page.goto(`${origin}/birthday/`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await sessionReady;
  const generator = page.getByRole('region', { name: 'Birthday Card generator', exact: true });
  await generator.getByRole('combobox').nth(1).click();
  await page.getByRole('option', { name: 'Friend', exact: true }).click();
  await generator.getByPlaceholder("Recipient's Name").fill('Alex');
  await generator.getByRole('button', { name: 'Continue', exact: true }).click();
  await generator.getByRole('heading', { name: 'Message & personal touch', exact: true }).waitFor();
  await generator.getByRole('button', { name: 'Continue', exact: true }).click();
  await generator.getByRole('tab', { name: 'Animated', exact: true }).waitFor();
  assert.deepEqual(await generator.getByRole('tab').allTextContents(), ['Animated', 'Image', 'Video']);
  const interactive = generator.getByRole('button', { name: /^Interactive Tap or hold/ });
  const basic = generator.getByRole('button', { name: /^Basic Animated An animated/ });
  assert.equal(await basic.getAttribute('aria-pressed'), 'true');
  await interactive.click();
  assert.equal(await generator.getByRole('tab', { name: 'Animated', exact: true }).getAttribute('aria-selected'), 'true');
  assert.equal(await interactive.getAttribute('aria-pressed'), 'true');
  assert.equal(await basic.getAttribute('aria-pressed'), 'false');
  assert.match(await interactive.innerText(), /1 card per creation/);
  assert.match(await basic.innerText(), /1 card per creation/);
  await generator.getByRole('tab', { name: 'Image', exact: true }).click();
  assert.equal(await interactive.count(), 0);
  await generator.getByRole('tab', { name: 'Animated', exact: true }).click();
  assert.equal(await basic.getAttribute('aria-pressed'), 'true');
  await interactive.click();
  await generator.getByRole('tablist').scrollIntoViewIfNeeded();
  fs.mkdirSync('output/playwright', { recursive: true });
  await page.screenshot({ path: 'output/playwright/animated-interactive-options.png', animations: 'disabled' });
  await generator.getByRole('button', { name: 'Generate card', exact: true }).click();
  for (let attempt = 0; !payload && attempt < 20; attempt++) await page.waitForTimeout(100);
  assert.equal(payload?.modelId, 'Free_HTML');
  assert.equal(payload?.outputFormat, 'html', 'Animated grouping must still dispatch independent HTML generation');
  console.log('Format UI passed: three tabs, peer Animated options, quota parity, switching and HTML API dispatch. No live generation requested.');
} finally { await browser.close(); }
