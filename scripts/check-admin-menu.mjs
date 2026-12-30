// Run from the repository root. No Firebase SDK, credentials or external requests.
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from './browser.mjs';

async function check(test, fixture) {
  const server = await createServer({
    configFile: false, envFile: false, logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, hmr: false },
    optimizeDeps: { exclude: ['firebase'] },
    plugins: [{
      name: 'local-fixtures',
      enforce: 'pre',
      resolveId(id) {
        if (id.startsWith('firebase/') || /\/services\/firebase(Admin)?$/.test(id)) return '\0mock';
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
    browser = await launchBrowser();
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
  await page.goto(origin + '/admin');
  await page.waitForSelector('.sidebar-item-btn');
  await page.evaluate(() => {
    window.delayRead = true;
    [...document.querySelectorAll('.sidebar-item-btn')].find(b => b.innerText.includes('תפריטים')).click();
  });
  await page.waitForSelector('.panel-card [role=status]');
  await page.evaluate(() => window.releaseRead());
  const name = '[placeholder="שם הקישור"]';
  await page.waitForSelector(name);
  assert.equal(await page.$eval(name, input => input.value), 'ישן');
  assert.equal(await page.evaluate(() => window.writes), 0);
  await page.focus(name);
  await page.keyboard.press('End');
  await page.keyboard.type('2');
  await page.click('.btn-save');
  await page.waitForFunction(() => window.writes === 1);
  await page.waitForSelector('.btn-remove-item');
  await page.click('.btn-remove-item');
  assert.ok(await page.$eval('.btn-save', button => button.disabled));
  await page.$eval('form', form => form.requestSubmit());
  await page.click('.btn-add-item');
  await page.waitForFunction(() => document.querySelectorAll('.list-editor-item').length > 1);
  assert.equal(await page.evaluate(() => window.writes), 1);
  await page.goto(origin + '/');
  await page.waitForFunction(() => document.querySelector('header')?.textContent.includes('ישן2'));
  assert.equal(await page.evaluate(() => window.writes), 0);
  assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.menu).other), 123);
  await page.evaluate(() => { sessionStorage.menu = '{"menu_items":[]}'; });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('header')?.textContent.includes('טיפול אונליין'));
  assert.equal(await page.evaluate(() => window.writes), 0);
  await page.goto(origin + '/admin');
  await page.waitForSelector('.sidebar-item-btn');
  await page.evaluate(() => {
    window.failRead = true;
    [...document.querySelectorAll('.sidebar-item-btn')].find(b => b.innerText.includes('תפריטים')).click();
  });
  await page.waitForSelector('.panel-card [role=alert]');
  assert.equal(await page.$('.panel-card .btn-save'), null);
  assert.equal(await page.evaluate(() => window.writes), 0);
  console.log('PASS: legacy read, loading, save, empty guard, defaults, public reload');
}, `
export const app = {}, db = {}, auth = {}, storage = {};
export const getFirestore = () => db;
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
window.writes = 0;
sessionStorage.menu ??= JSON.stringify({other: 123, navigation: {items: [{label:'ישן',path:'/about'}]}});
export const getDoc = async key => {
  if (key !== 'components/header') return { exists: () => false };
  if (window.failRead) throw Error('Simulated read error');
  if (window.delayRead) await new Promise(resolve => window.releaseRead = resolve);
  return { exists: () => true, data: () => JSON.parse(sessionStorage.menu) };
};
export const getDocs = async () => [];
export const setDoc = async (key, data, options) => {
  window.writes++;
  if (key !== 'components/header' || !options?.merge) throw Error('Unexpected write');
  sessionStorage.menu = JSON.stringify({...JSON.parse(sessionStorage.menu), ...data});
};
`);
