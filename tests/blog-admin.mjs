import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import puppeteer from 'puppeteer';
import fixture from './blog-fixture.cjs';
import { handle } from '../server/blog/handler.mjs';
import store from '../server/blog/store.cjs';

// Mount the actual editor, without loading the site's Firebase client or production accounts.
const bundle = buildSync({
  stdin: {
    resolveDir: fileURLToPath(new URL('../', import.meta.url)), loader: 'jsx',
    contents: [
      "import React from 'react';",
      "import {createRoot} from 'react-dom/client';",
      "import BlogManager from './src/components/admin/BlogManager.jsx';",
      "const user = {getIdToken: async () => 'test'};",
      "createRoot(document.getElementById('root')).render(<BlogManager user={user} />);"
    ].join('\n')
  },
  loader: { '.css': 'empty' }, bundle: true, write: false,
  define: { 'process.env.NODE_ENV': '"production"' }
}).outputFiles[0].text;

export async function exerciseEditor(submit, snapshot) {
  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let dismissed = 0;
    page.on('dialog', dialog => {
      if (dialog.message().includes('שינויים שלא נשמרו')) {
        dismissed++;
        return dialog.dismiss();
      }
      return dialog.accept();
    });
    await page.setRequestInterception(true);
    page.on('request', async request => {
      const url = new URL(request.url());
      if (url.origin !== 'http://127.0.0.1') return request.abort();
      if (url.pathname === '/') return request.respond({
        contentType: 'text/html', body: '<!doctype html><html lang="he" dir="rtl"><body><div id="root"></div></body></html>'
      });
      if (url.pathname === '/blog-release.json') return request.respond({
        contentType: 'application/json', body: JSON.stringify({ source: 'firestore', revision: 1 })
      });
      if (url.pathname !== '/.netlify/functions/blog') return request.abort();
      const response = await submit(new Request(url, {
        method: 'POST', headers: request.headers(), body: request.postData()
      }));
      return request.respond({ status: response.status, contentType: 'application/json', body: await response.text() });
    });
    await page.goto('http://127.0.0.1/');
    await page.addScriptTag({ content: bundle });
    const waitFor = text => page.waitForFunction(value => document.body.innerText.includes(value) &&
      !document.querySelector('fieldset:disabled'), { timeout: 5000 }, text);
    async function click(text) {
      await waitFor(text);
      await page.evaluate(value => [...document.querySelectorAll('button')].find(b => b.innerText === value).click(), text);
    }
    await click('מאמר חדש');
    await page.waitForSelector('form input');
    await page.type('input[maxlength="250"]', 'מאמר בדיקה');
    await page.type('input[dir="ltr"]', 'local-check');
    await page.type('textarea[rows="14"]', '**תוכן לבדיקה**');
    await click('חזרה לרשימה');
    assert.equal(dismissed, 1);
    assert.equal(await page.$eval('textarea[rows="14"]', e => e.value), '**תוכן לבדיקה**');
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      const data = new DataTransfer();
      data.items.add(new File([blob], 'test.png', { type: 'image/png' }));
      const field = document.querySelector('input[type=file]');
      field.files = data.files;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForSelector('img[src^="data:image/jpeg"]', { timeout: 5000 });
    await click('תצוגה מקדימה');
    await page.waitForSelector('article strong', { timeout: 5000 });
    await click('שמירת טיוטה');
    await waitFor('טיוטה');
    assert.deepEqual((await snapshot()).posts, []);
    await click('עריכה');
    await click('פרסום באתר');
    await waitFor('גרסה מבוקשת 2');
    assert.equal((await snapshot()).posts[0].slug, 'local-check');
    await click('מחיקה');
    await waitFor('בסל המחזור');
    await click('שחזור כטיוטה');
    await waitFor('עריכה');
    assert.deepEqual((await snapshot()).posts, []);
    assert.deepEqual(errors, []);
    console.log('PASS editor preview, draft, publish, pending status, delete and restore to draft');
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = fixture.memoryStore();
  const connect = () => ({ db, verify: async () => ({ uid: 'demo' }) });
  let hooks = 0;
  const env = key => ({ BLOG_EDITOR_UIDS: 'demo', BLOG_BUILD_HOOK: 'https://api.netlify.com/build_hooks/demo' })[key];
  await exerciseEditor(
    req => handle(req, env, connect, async () => { hooks++; return { ok: true }; }),
    () => store.readSnapshot(db)
  );
  assert.equal(hooks, 2);
}
