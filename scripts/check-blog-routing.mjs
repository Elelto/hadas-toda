// Run from the repository root. No Firebase SDK, credentials or external requests.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

async function check(test, fixture) {
  const server = await createServer({
    configFile: false, envFile: false, logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false },
    optimizeDeps: { exclude: ['firebase'] },
    plugins: [{
      name: 'local-fixtures',
      enforce: 'pre',
      resolveId(id) {
        if (id.startsWith('firebase/') || id.endsWith('/services/firebase')) return '\0mock';
        if (id.endsWith('/utils/pdfToImage')) return '\0pdf';
      },
      load(id) {
        if (id === '\0mock') return fixture;
        if (id === '\0pdf') return 'export const convertPdfToImage = () => {}';
      }
    }]
  });
  let browser;
  try {
    await server.listen();
    const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
    browser = await puppeteer.launch();
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', req => req.url().startsWith(origin + '/') || req.url().startsWith('data:') ? req.continue() : req.abort());
    await page.evaluateOnNewDocument(() => sessionStorage.setItem('siteNotice_closed', 'true'));
    await test(page, origin);
    assert.deepEqual(errors, []);
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}

await check(async (page, origin) => {
  for (const slug of ['remote-only', 'missing', 'bilingual-language-development']) {
    await page.goto(origin + '/blog/' + slug);
    await page.waitForFunction(() => !!window.finishLookup);
    if (slug === 'bilingual-language-development') {
      await page.waitForSelector('.blog-post-header');
    } else {
      await page.waitForSelector('main [role=status]');
    }
    assert.equal(page.url(), origin + '/blog/' + slug);
    await page.evaluate(() => window.finishLookup());
    if (slug === 'missing') {
      await page.waitForSelector('.blog-hero');
      assert.equal(page.url(), origin + '/blog');
    } else {
      await page.waitForSelector('.blog-post-header');
      if (slug === 'remote-only') assert.equal(await page.$eval('main h1', el => el.textContent), 'מאמר חדש');
    }
    console.log('PASS', slug);
  }
}, `
export const db = {}, auth = {}, storage = {};
export const doc = (_, group, key) => group + '/' + key;
export const collection = (_, group) => group;
export const query = group => group;
export const orderBy = () => {};
export const signInWithEmailAndPassword = () => {};
export const onAuthStateChanged = (_, fn) => { fn({}); return () => {}; };
export const signOut = () => {};
export const ref = () => {};
export const uploadBytes = () => {};
export const getDownloadURL = () => {};
export const deleteDoc = () => { throw Error('Unexpected delete'); };
export const getDoc = async () => ({ exists: () => false });
export const setDoc = async () => { throw Error('Unexpected write'); };
export const getDocs = async () => {
  await new Promise(resolve => window.finishLookup = resolve);
  if (location.pathname.endsWith('/bilingual-language-development')) return [];
  return [{ id: 'remote-only', data: () => ({
    slug: 'remote-only', title: 'מאמר חדש', content: '<p>תוכן</p>', date: '2026-01-01'
  }) }];
};
`);
