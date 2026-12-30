const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { memoryStore, post } = require('./blog-fixture.cjs');

// Local full-build regression. Only the two Node build scripts get a fake database.
// No test switch or credential fallback is available in the production app.
if (process.env.NETLIFY === 'true' || process.env.CONTEXT === 'production') {
  throw new Error('Run only in an isolated local checkout');
}
if (require.main === module) {
  for (const scenario of ['one', 'deleted']) {
    execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        NODE_OPTIONS: '--require="' + __filename.replaceAll('\\', '/') + '"',
        VITE_FIREBASE_PROJECT_ID: 'demo-hadas-toda',
        VITE_FIREBASE_API_KEY: 'demo-build-key',
        VITE_FIREBASE_STORAGE_BUCKET: 'demo-hadas-toda.appspot.com',
        BLOG_SOURCE: 'firestore', BLOG_TEST_CASE: scenario, BLOG_READER_CREDENTIALS: ''
      }
    });
    if (process.env.CHECK_NETLIFY_HTTP === '1') {
      execFileSync(process.execPath, ['tests/blog-http.cjs', '--fixture'], { stdio: 'inherit' });
    }
    const deleted = scenario === 'deleted';
    const files = fs.readdirSync('dist', { recursive: true }).filter(f => /\.(js|html|xml|json)$/.test(f));
    for (const file of files) {
      const text = fs.readFileSync(path.join('dist', file), 'utf8');
      assert(!text.includes('NEVER_PUBLIC_PRIVATE_DRAFT'), file);
      assert(!text.includes('word-retrieval-vs-stuttering'), file);
      if (deleted) assert(!text.includes(post.slug), file);
    }
    for (const file of ['index.html', 'blog/index.html', 'sitemap.xml']) {
      assert.equal(fs.readFileSync('dist/' + file, 'utf8').includes('/blog/' + post.slug), !deleted, file);
    }
    assert.equal(fs.existsSync('dist/blog/' + post.slug + '/index.html'), !deleted);
    assert.equal(fs.existsSync('dist/content/blog'), false);
    console.log('PASS release output scan', scenario, files.length, 'files');
  }
} else if (['update-blog-data.js', 'verify-blog.cjs'].includes(path.basename(process.argv[1] || ''))) {
  const store = require('../server/blog/store.cjs');
  const db = memoryStore();
  const deleted = process.env.BLOG_TEST_CASE === 'deleted';
  const entry = {
    slug: post.slug, title: post.title, change: deleted ? 3 : 2, latest: 2,
    published: deleted ? null : 1, hidden: deleted ? 'deleted' : null
  };
  const data = db.rows.get('blogPublishing/current');
  Object.assign(data, { count: 1, revision: deleted ? 3 : 2, entries: [entry] });
  db.rows.set(store.versionRef(db, post.slug, 1).path, { version: 1, post });
  db.rows.set(store.versionRef(db, post.slug, 2).path, {
    version: 2, post: { ...post, title: 'NEVER_PUBLIC_PRIVATE_DRAFT' }
  });
  store.connect = () => ({ db });
}
