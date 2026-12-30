// Run after npm run build, with the same Chrome binary used for prerender.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const puppeteer = require('puppeteer');

const dist = path.resolve(__dirname, '../dist');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript' };

async function expectedRoutes() {
  const routes = ['/', '/about/', '/services/', '/contact/', '/blog/', '/testimonials/', '/online-therapy/', '/bnei-brak/'];
  const { posts } = require('../.blog-build/snapshot.json');
  for (const { slug } of posts) routes.push('/blog/' + slug + '/');
  for (const topic of ['gimgum', 'kol', 'higuy', 'peh']) {
    for (const variant of ['a', 'b', 'c']) routes.push('/landing/' + topic + '/variant-' + variant + '/');
  }
  return routes;
}

function inspectMain() {
  function visible(element) {
    if (!element || !element.getBoundingClientRect().height) return false;
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
    }
    return true;
  }
  const metadata = {};
  for (const selector of ['title', 'meta[name="description"]', 'link[rel="canonical"]',
    ...['title', 'description', 'url', 'image', 'type'].map(key => `meta[property="og:${key}"]`),
    ...['card', 'title', 'description', 'image'].map(key => `meta[name="twitter:${key}"]`)]) {
    metadata[selector] = Array.from(document.head.querySelectorAll(selector),
      node => (node.content || node.getAttribute('href') || node.textContent).trim());
  }
  const main = document.querySelector('main');
  const heading = main?.querySelector('h1');
  const text = Array.from(main?.querySelectorAll('p') || []).filter(visible).map(p => p.innerText.trim()).join(' ');
  return {
    metadata,
    faq: Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .filter(el => JSON.parse(el.textContent)['@type'] === 'FAQPage').length,
    heading: visible(heading) ? heading.innerText.trim() : '',
    bodyLength: text.length,
    blocked: !!main?.querySelector('.skeleton-page-wrapper') || visible(document.querySelector('.site-notice-overlay')),
  };
}

function checkMetadata(metadata, route) {
  for (const [selector, values] of Object.entries(metadata)) {
    assert.equal(values.length, 1, route + ' ' + selector + ' ' + JSON.stringify(values));
    assert.ok(values[0], route + ' empty ' + selector);
  }
  for (const selector of ['link[rel="canonical"]', 'meta[property="og:url"]']) {
    assert.equal(metadata[selector][0], 'https://hadas-toda.co.il' + route, route + ' ' + selector);
  }
}

async function run() {
  // Serve only real files so that a missing route cannot pass via an SPA fallback.
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = decodeURIComponent(url.pathname);
      const file = path.resolve(dist, '.' + pathname, pathname.endsWith('/') ? 'index.html' : '');
      if (!file.startsWith(dist + path.sep)) throw new Error('Outside dist');
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true);
    page.on('request', req => req.url().startsWith(origin + '/') || req.url().startsWith('data:') ? req.continue() : req.abort());
    const routes = await expectedRoutes();
    for (const width of [390, 1440]) {
      await page.setViewport({ width, height: 900 });
      for (const route of routes) {
        const response = await page.goto(origin + route);
        assert.equal(response.status(), 200, route);
        const result = await page.evaluate(inspectMain);
        checkMetadata(result.metadata, route);
        if (route === '/online-therapy/') assert.equal(result.faq, 1, 'Expected a single FAQ');
        if (route === '/about/') assert.equal(result.faq, 0);
        assert.ok(result.heading && result.bodyLength >= 50 && !result.blocked, width + ' ' + route + ' ' + JSON.stringify(result));
        console.log('PASS', width, route, result.heading, result.bodyLength);
      }
    }

    // Repeat key routes with the application running. Keep reads local and
    // wait for the live component, not just the pre-rendered heading.
    const live = await browser.newPage();
    await live.setRequestInterception(true);
    live.on('request', req => req.url().startsWith(origin + '/') || req.url().startsWith('data:') ? req.continue() : req.abort());
    const errors = [];
    live.on('pageerror', error => errors.push(error.message));
    await live.evaluateOnNewDocument(() => {
      if (self !== top) return;
      window.__PRERENDER_INJECTED = { useRepositoryContent: true };
      sessionStorage.setItem('siteNotice_closed', 'true');
      window.showedSkeleton = false;
      new MutationObserver(() => {
        window.showedSkeleton ||= !!document.querySelector('main .skeleton-page-wrapper');
      }).observe(document, { subtree: true, childList: true });
      document.addEventListener('DOMContentLoaded', () => { window.domReady = true; });
      const observer = new MutationObserver(() => {
        const main = document.querySelector('main');
        if (main) {
          window.staticMain = main;
          observer.disconnect();
        }
      });
      observer.observe(document, { subtree: true, childList: true });
    });
    for (const width of [390, 1440]) {
      await live.setViewport({ width, height: 900 });
      for (const route of ['/', '/about/', '/services/', '/blog/', '/contact/', '/online-therapy/',
        routes.find(path => path.startsWith('/blog/') && path !== '/blog/'), '/landing/kol/variant-b/'].filter(Boolean)) {
        await live.goto(origin + route);
        await live.waitForFunction(() => window.domReady && window.staticMain && !window.staticMain.isConnected &&
          document.querySelector('main h1') && !document.querySelector('main [inert]') && document.querySelector('header a'));
        // Paragraphs below the fold are revealed by AOS on scroll.
        await live.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
        // Entry animations can begin at opacity zero even after React commits.
        let result;
        for (let frame = 0; frame < 50; frame++) {
          result = await live.evaluate(inspectMain);
          if (result.heading && result.bodyLength >= 50) break;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        const state = await live.evaluate(() => [document.documentElement.dir, window.showedSkeleton]);
        assert.deepEqual(state, ['rtl', false], width + ' ' + route);
        assert.ok(result.heading && /[א-ת]/.test(result.heading) && result.bodyLength >= 50, route + JSON.stringify(result));
        checkMetadata(result.metadata, route);
        if (route === '/online-therapy/') assert.equal(result.faq, 1, 'Expected a single FAQ');
        if (route === '/about/') assert.equal(result.faq, 0);
        assert.deepEqual(errors, []);
        if (route === '/online-therapy/') {
          await live.evaluate(() => document.querySelector('header a[href="/about"]').click());
          await live.waitForFunction(() => document.querySelector('link[rel="canonical"]')?.href.endsWith('/about/'));
          assert.equal((await live.evaluate(inspectMain)).faq, 0, 'FAQ leaked into About');
          await live.goBack();
          await live.waitForFunction(() => document.querySelector('link[rel="canonical"]')?.href.endsWith('/online-therapy/'));
          assert.equal((await live.evaluate(inspectMain)).faq, 1, 'FAQ missing after back navigation');
        }
        console.log('LIVE', width, route);
      }
    }
  } finally {
    try { if (browser) await browser.close(); } finally { server.close(); }
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
