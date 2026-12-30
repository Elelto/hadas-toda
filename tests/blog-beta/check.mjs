import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { readFile } from 'node:fs/promises';

const browser = await puppeteer.launch({ headless: true });
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('dialog', dialog => dialog.accept());
    await page.setViewport({ width, height: 920 });
    await page.setRequestInterception(true);
    const allowed = new Map([['/', 'text/html; charset=utf-8'], ['/demo.css', 'text/css'], ['/demo.js', 'text/javascript']]);
    page.on('request', async req => {
      const url = new URL(req.url());
      if (url.protocol === 'data:') return req.continue();
      if (url.origin !== 'http://127.0.0.1' || !allowed.has(url.pathname) || url.search || req.method() !== 'GET') {
        errors.push('Unexpected network request');
        return req.abort();
      }
      const file = url.pathname === '/' ? '/index.html' : url.pathname;
      return req.respond({ contentType: allowed.get(url.pathname), body: await readFile('.blog-beta' + file) });
    });
    await page.goto('http://127.0.0.1/');
    const wait = text => page.waitForFunction(value => !document.querySelector('fieldset:disabled') &&
      document.body.innerText.includes(value), { timeout: 5000 }, text);
    async function click(label) {
      await wait(label);
      await page.evaluate(value => [...document.querySelectorAll('button')].find(b => b.innerText === value).click(), label);
    }
    async function checkLayout() {
      assert.equal(await page.evaluate(() => document.dir === 'rtl' &&
        document.documentElement.scrollWidth <= innerWidth), true);
    }
    await wait('גרסה באתר 1');
    await checkLayout();
    await click('עריכה');
    await page.waitForSelector('form textarea');
    await checkLayout();
    await page.type('input[maxlength="250"]', ' בגינה');
    await click('תצוגה מקדימה');
    await page.waitForSelector('form article strong', { timeout: 5000 });
    await click('שמירת טיוטה');
    await wait('החתול בגינה');
    assert.equal(await page.$('aside article'), null);
    await click('עריכה');
    await click('פרסום באתר');
    await wait('גרסה באתר 2');
    assert.match(await page.$eval('aside h3', el => el.innerText), /החתול בגינה/);
    await checkLayout();
    await click('עריכה');
    await page.type('input[maxlength="250"]', ' טיוטה פרטית');
    await click('שמירת טיוטה');
    await wait('טיוטה חדשה');
    assert.doesNotMatch(await page.$eval('aside', el => el.innerText), /טיוטה פרטית/);
    await click('מחיקה');
    await wait('בסל המחזור');
    assert.equal(await page.$('aside article'), null);
    await click('שחזור כטיוטה');
    await wait('עריכה');
    assert.equal(await page.$('aside article'), null);
    await page.reload();
    await wait('גרסה באתר 1');
    assert.doesNotMatch(await page.$eval('main', el => el.innerText), /בגינה/);
    assert.deepEqual(errors, []);
    await page.close();
    console.log('PASS offline editor, reader view, reset and RTL at ' + width + 'px');
  }
} finally {
  await browser.close();
}
