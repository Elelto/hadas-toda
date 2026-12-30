const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { verifyRevision } = require('./blog-source.cjs');

async function verify() {
  const snapshot = require('../.blog-build/snapshot.json');
  const dist = path.resolve(__dirname, '../dist');
  // A reused workspace may still contain raw Markdown from an older checkout.
  // Never ship them, including when the last article has been removed.
  fs.rmSync(path.join(dist, 'content/blog'), { recursive: true, force: true });
  const expected = snapshot.posts.map(p => p.slug).sort();
  const pages = fs.readdirSync(path.join(dist, 'blog'), { withFileTypes: true })
    .filter(d => d.isDirectory()).map(d => d.name).sort();
  const xml = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  const sitemap = [...xml.matchAll(/<loc>https:\/\/hadas-toda\.co\.il\/blog\/([^/]+)\/<\/loc>/g)];
  assert.deepEqual(pages, expected, 'Stale or missing blog route');
  assert.deepEqual(sitemap.map(match => match[1]).sort(), expected, 'Stale or missing sitemap link');
  const coverDir = path.join(dist, 'blog-covers');
  fs.rmSync(coverDir, { recursive: true, force: true });
  fs.cpSync(path.join(__dirname, '../.blog-build/covers'), coverDir, { recursive: true });

  // Explicit existing routes must precede the forced 404. Never enumerate drafts.
  const rules = ['/blog', ...expected.map(slug => '/blog/' + slug)]
    .flatMap(route => [route + ' ' + route + '/index.html 200!', route + '/index.html ' + route + '/ 301!']);
  rules.push('/blog/* /blog-missing.html 404!');
  fs.writeFileSync(path.join(dist, '_redirects'), rules.join('\n') + '\n', { flag: 'wx' });
  await verifyRevision(snapshot, process.env);
  const { source, revision } = snapshot;
  fs.writeFileSync(path.join(dist, 'blog-release.json'), JSON.stringify({ source, revision }));
  console.log('PASS blog release:', source, revision, expected.length, 'articles');
}

verify().catch(error => {
  console.error('Blog release rejected:', error.name);
  process.exitCode = 1;
});
