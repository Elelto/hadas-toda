// Turns dist/ into real HTML pages: one file per public route, plus an empty
// application shell for the editor and for addresses that do not exist.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dump } from 'js-yaml';
import { launchBrowser } from './browser.mjs';
import { preview } from 'vite';
import { PAGES, publicRoutes, readPosts, SHELL_ROUTES } from './routes.mjs';

async function writePage(route, html) {
  const dir = path.join('dist', route);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html);
}

// The YAML files are the browser's fallback when Firestore is unreachable.
// Ship the content of this build, not an older copy from the repository.
const site = JSON.parse(await readFile('.content-build/site.json', 'utf8'));
await rm('dist/content', { recursive: true, force: true });
for (const [group, documents] of Object.entries(site)) {
  await mkdir(path.join('dist/content', group), { recursive: true });
  for (const [name, document] of Object.entries(documents)) {
    await writeFile(path.join('dist/content', group, name + '.yml'), dump(document));
  }
}

const shell = (await readFile('dist/index.html', 'utf8'))
  .replace('</head>', '  <title>הדס תודה | קלינאית תקשורת</title>\n  <meta name="robots" content="noindex" />\n</head>');
const routes = await publicRoutes();
const rendered = new Map();
const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;

async function render(route) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.setRequestInterception(true);
    page.on('request', request => {
      const local = request.url().startsWith(origin + '/') || request.url().startsWith('data:');
      return local ? request.continue() : request.abort();
    });
    await page.evaluateOnNewDocument(() => {
      window.__PRERENDER_INJECTED = { builtContent: true };
      sessionStorage.setItem('siteNotice_closed', 'true');
    });
    await page.goto(origin + route, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => document.querySelector('main h1:not(.skeleton-bg)')?.textContent.trim()
      && document.head.querySelector('link[rel="canonical"]'));
    if (errors.length) throw new Error(errors.join(', '));
    rendered.set(route, await page.content());
  } catch (error) {
    throw new Error(`Cannot render ${route}: ${[error.message, ...errors].join(', ')}`);
  } finally {
    await page.close();
  }
}

try {
  browser = await launchBrowser();
  // Files are replaced only after every page rendered from the same clean shell.
  for (let i = 0; i < routes.length; i += 4) await Promise.all(routes.slice(i, i + 4).map(render));
} finally {
  await browser?.close();
  await server.close();
}
// Link straight to the final address, without the redirect from /about to /about/.
const direct = html => html.replace(/(<a [^>]*href=")(\/[^"#?]*[^"#?/])(?=["#?])/g,
  (match, start, href) => rendered.has(href + '/') ? start + href + '/' : match);
for (const [route, html] of rendered) await writePage(route, direct(html));
for (const route of SHELL_ROUTES) await writePage(route, shell);
await writeFile('dist/404.html', shell);

// Lets the publish button see which content is already on the site.
await writeFile('dist/content-version.json', await readFile('.content-build/version.json', 'utf8'));

// Only articles carry a date: a build is not a content change on every page.
const urls = [...PAGES.map(route => ({ route })), ...(await readPosts()).map(({ slug, date }) => ({ route: `/blog/${slug}/`, date }))];
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(({ route, date }) => `  <url><loc>https://hadas-toda.co.il${route}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`);
console.log(`Rendered ${rendered.size} pages`);
