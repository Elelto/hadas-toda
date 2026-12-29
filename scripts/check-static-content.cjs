// Run after npm run build, with the same Chrome binary used for prerender.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');
const puppeteer = require('puppeteer');

const dist = path.resolve(__dirname, '../dist');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript' };

async function expectedRoutes() {
  const routes = ['/', '/about/', '/services/', '/contact/', '/blog/', '/testimonials/', '/online-therapy/', '/bnei-brak/'];
  const posts = await readdir(path.resolve(__dirname, '../src/content/blog'));
  for (const file of posts.filter(name => name.endsWith('.md'))) {
    routes.push('/blog/' + file.replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/\.md$/, '') + '/');
  }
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
  const main = document.querySelector('main');
  const heading = main?.querySelector('h1');
  const text = Array.from(main?.querySelectorAll('p') || []).filter(visible).map(p => p.innerText.trim()).join(' ');
  return {
    heading: visible(heading) ? heading.innerText.trim() : '',
    bodyLength: text.length,
    blocked: !!main?.querySelector('.skeleton-page-wrapper') || visible(document.querySelector('.site-notice-overlay')),
  };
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
        assert.ok(result.heading && result.bodyLength >= 50 && !result.blocked, width + ' ' + route + ' ' + JSON.stringify(result));
        console.log('PASS', width, route, result.heading, result.bodyLength);
      }
    }
  } finally {
    try { if (browser) await browser.close(); } finally { server.close(); }
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
