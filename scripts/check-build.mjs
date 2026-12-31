// Runs after every build. Any failure stops the deploy.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { launchBrowser } from './browser.mjs';
import { publicRoutes, readPosts, SHELL_ROUTES } from './routes.mjs';

const dist = path.resolve('dist');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.svg': 'image/svg+xml' };
const { pages } = JSON.parse(await readFile('.content-build/site.json', 'utf8'));
const posts = await readPosts();
const routes = await publicRoutes();

// Behaves like Netlify: real files, or 404.html with status 404.
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const file = path.join(dist, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
  try {
    if (!file.startsWith(dist)) throw new Error('Outside dist');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': mime['.html'] }).end(await readFile(path.join(dist, '404.html')));
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;

function inspect() {
  const read = selector => Array.from(document.head.querySelectorAll(selector),
    node => (node.content || node.getAttribute('href') || node.textContent).trim());
  const main = document.querySelector('main');
  const shown = element => element?.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  return {
    head: Object.fromEntries(['title', 'meta[name="description"]', 'link[rel="canonical"]', 'meta[property="og:title"]',
      'meta[property="og:url"]', 'meta[property="og:image"]'].map(selector => [selector, read(selector)])),
    noindex: read('meta[name="robots"]').some(value => value.includes('noindex')),
    headings: Array.from(document.querySelectorAll('h1')).filter(shown).map(h1 => h1.innerText.trim()),
    text: Array.from(main?.querySelectorAll('p') ?? []).filter(shown).map(p => p.innerText.trim()).join(' '),
    loading: !!main?.querySelector('.skeleton-page-wrapper'),
    schemas: Array.from(document.querySelectorAll('script[type="application/ld+json"]'), node => JSON.parse(node.textContent)['@graph']),
    links: Array.from(document.querySelectorAll('a[href^="/"]'), a => new URL(a.href).pathname),
    menu: document.querySelectorAll('header a').length
  };
}

function checkPage(result, route) {
  for (const [selector, values] of Object.entries(result.head)) {
    assert.equal(values.length, 1, `${route} ${selector} ${JSON.stringify(values)}`);
    assert.ok(values[0], `${route} empty ${selector}`);
  }
  for (const selector of ['link[rel="canonical"]', 'meta[property="og:url"]']) {
    // The versions of a landing page share one address.
    assert.equal(result.head[selector][0], 'https://hadas-toda.co.il' + route.replace(/variant-[abc]\/$/, ''));
  }
  assert.equal(result.headings.length, 1, `${route} headings ${JSON.stringify(result.headings)}`);
  assert.ok(result.headings[0] && result.text.length >= 50 && !result.loading, `${route} has no content`);
  assert.ok(!result.noindex, `${route} is hidden from search`);
  assert.ok(result.menu > 0, `${route} has no header links`);
  assert.equal(result.schemas.length, 1, `${route} structured data`);
  const graph = result.schemas[0];
  const ids = graph.map(item => item['@id']);
  assert.equal(new Set(ids).size, ids.length, `${route} describes the same thing twice`);
  JSON.stringify(graph, (key, value) => {
    const target = value?.['@id'];
    if (target && Object.keys(value).length === 1) assert.ok(ids.includes(target), `${route} points to missing ${target}`);
    return value;
  });
}

const browser = await launchBrowser();
try {
  async function open(javascript) {
    const page = await browser.newPage();
    await page.setJavaScriptEnabled(javascript);
    await page.setRequestInterception(true);
    page.on('request', request => request.url().startsWith(origin + '/') || request.url().startsWith('data:')
      ? request.continue() : request.abort());
    page.errors = [];
    page.on('pageerror', error => page.errors.push(error.message));
    await page.evaluateOnNewDocument(() => {
      window.__PRERENDER_INJECTED = { builtContent: true };
      sessionStorage.setItem('siteNotice_closed', 'true');
    });
    return page;
  }

  // 1. What search engines and AI crawlers receive: no JavaScript at all.
  const reader = await open(false);
  const titles = new Map();
  const linked = new Set();
  for (const width of [390, 1440]) {
    await reader.setViewport({ width, height: 900 });
    for (const route of routes) {
      assert.equal((await reader.goto(origin + route)).status(), 200, route);
      const result = await reader.evaluate(inspect);
      checkPage(result, route);
      for (const link of result.links) {
        assert.ok(routes.includes(link), `${route} links to ${link}`);
        if (link !== route) linked.add(link);
      }
      titles.set(route, result.head.title[0]);
    }
  }
  const contentRoutes = routes.filter(route => !route.startsWith('/landing/'));
  assert.equal(new Set(contentRoutes.map(route => titles.get(route))).size, contentRoutes.length, 'Duplicate page titles');
  assert.deepEqual(contentRoutes.filter(route => !linked.has(route)), [], 'No page links here');

  // 2. The application takes over without changing the title or losing the content.
  const live = await open(true);
  for (const width of [390, 1440]) {
    await live.setViewport({ width, height: 900 });
    for (const route of ['/', '/about/', '/contact/', '/online-therapy/', ...(posts.length ? [`/blog/${posts[0].slug}/`] : [])]) {
      await live.goto(origin + route, { waitUntil: 'networkidle0' });
      await live.waitForFunction(() => document.querySelector('main h1') && !document.querySelector('main [inert]'));
      await new Promise(resolve => setTimeout(resolve, 1000));
      const result = await live.evaluate(inspect);
      assert.equal(result.head.title.length, 1, `${route} titles`);
      assert.equal(result.head.title[0], titles.get(route), route + ' title changed');
      assert.equal(result.headings.length, 1, `${route} live headings`);
    }
  }
  assert.deepEqual(live.errors, []);

  // 3. Unknown and removed addresses answer 404 and stay out of the index.
  for (const route of ['/no-such-page/', '/blog/no-such-article/']) {
    assert.equal((await live.goto(origin + route, { waitUntil: 'networkidle0' })).status(), 404);
    await live.waitForFunction(() => document.querySelector('main h1')?.innerText.includes('לא נמצא'));
    assert.ok((await live.evaluate(inspect)).noindex, route);
  }
} finally {
  await browser.close();
  server.close();
}

// 4. The files match the content of this build, and nothing else is published.
const html = route => readFile(path.join(dist, route, 'index.html'), 'utf8');
const decode = text => text.replaceAll('&quot;', '"').replaceAll('&amp;', '&');
for (const post of posts) assert.ok(decode(await html(`/blog/${post.slug}/`)).includes(post.title), post.slug);
const about = decode(await html('/about/'));
for (const { name, image } of pages.about.courses) {
  assert.ok(about.includes(name), 'Missing course: ' + name);
  if (image) assert.ok(about.includes(image), 'Missing certificate: ' + name);
}
const contact = decode(await html('/contact/'));
for (const { question } of pages.contact.faq_items) assert.ok(contact.includes(question), 'Missing question: ' + question);
const articles = (await readdir(path.join(dist, 'blog'), { withFileTypes: true })).filter(entry => entry.isDirectory());
assert.deepEqual(articles.map(entry => entry.name).sort(), posts.map(post => post.slug).sort());
assert.ok(!existsSync(path.join(dist, 'content/blog')), 'Raw articles are published');
const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
for (const route of routes) {
  assert.equal(sitemap.includes(`<loc>https://hadas-toda.co.il${route}</loc>`), !route.startsWith('/landing/'), 'Sitemap: ' + route);
}
assert.ok(JSON.parse(await readFile(path.join(dist, 'content-version.json'), 'utf8')).version, 'Missing content version');
for (const route of SHELL_ROUTES) assert.match(await html(route), /noindex/);
console.log(`PASS: ${routes.length} pages, ${posts.length} articles, 404 and sitemap`);
