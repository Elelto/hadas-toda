import { preview } from 'vite';
import puppeteer from 'puppeteer';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Use Vite's loopback-only preview for the SPA shell. Do not replace index.html
// until all pages have rendered, so they all start from the same clean shell.
const { posts } = JSON.parse(await readFile('.blog-build/snapshot.json', 'utf8'));
const routes = ['/', '/online-therapy', '/bnei-brak', '/services', '/about', '/contact',
  '/blog', '/testimonials', ...posts.map(p => '/blog/' + p.slug)];
for (const topic of ['gimgum', 'kol', 'higuy', 'peh']) {
  for (const variant of ['a', 'b', 'c']) routes.push('/landing/' + topic + '/variant-' + variant);
}
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
try {
  browser = await puppeteer.launch({ headless: true });
  const rendered = new Map();
  async function render(route) {
    const page = await browser.newPage();
    try {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.setRequestInterception(true);
      page.on('request', req => req.url().startsWith(origin + '/') || req.url().startsWith('data:')
        ? req.continue() : req.abort());
      await page.evaluateOnNewDocument(() => {
        window.__PRERENDER_INJECTED = { useRepositoryContent: true };
        sessionStorage.setItem('siteNotice_closed', 'true');
      });
      await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('main h1:not(.skeleton-bg)')?.textContent.trim()
        && document.head.querySelector('link[rel="canonical"]'));
      if (errors.length) throw new Error(route + ' ' + errors.join(', '));
      rendered.set(route, await page.content());
    } finally {
      await page.close();
    }
  }
  for (let i = 0; i < routes.length; i += 4) await Promise.all(routes.slice(i, i + 4).map(render));
  for (const [route, html] of rendered) {
    const dir = path.join('dist', route);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'index.html'), html);
  }
} finally {
  await browser?.close();
  await server.close();
}
