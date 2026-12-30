import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.SPIN_LAB_URL ?? 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const activeAt = (x, y) => page.waitForFunction(([x,y]) => {
    const canvas = document.querySelector('#arena > canvas');
    const p = canvas.getContext('2d').getImageData(x*32+16,y*32+16,1,1).data;
    return p[0]===190 && p[1]===118 && p[2]===255;
  }, [x,y], { timeout: 3000 });
  const result = text => page.waitForFunction(text => document.querySelector('#result').textContent.includes(text), text, { timeout: 3000 });
  const shot = () => page.locator('#arena > canvas').evaluate(c => c.toDataURL());
  await activeAt(5,0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'arena');
  const initial = await shot();
  await page.keyboard.press('ArrowLeft');
  await activeAt(2,0); // left end of the T shifted exactly one column from x=3
  await page.keyboard.press('x');
  await page.keyboard.down('ArrowDown');
  await activeAt(3,18);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('x');
  await page.keyboard.press('Space');
  await result('Pass — Full T-Spin · Double');
  console.log(`Chromium ${browser.version()} (headless), ${url}: keyboard full Double passed`);
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.press('r');
  await result('In play');
  await activeAt(5,0);
  await page.waitForTimeout(280); // More than the horizontal repeat delay.
  assert.equal(await shot(), initial, 'retry redraws identical board and does not inherit the held arrow');
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await activeAt(2,0);
  await page.keyboard.press('Space');
  await result('Not a pass');
  await page.keyboard.press('r');
  await result('In play');
  await activeAt(5,0);
  assert.equal(await shot(), initial);
  assert.deepEqual(errors, []);
  console.log('Keyboard retry after pass and failure restored the initial Canvas; held arrow did not carry across retry; zero page errors.');
} finally {
  await browser.close();
}
