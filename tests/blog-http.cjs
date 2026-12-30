const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { active, removed } = require('../server/blog/initial-selection.json');

// Run against dist after the ten-article build, with @netlify/dev in a separate test directory.
async function run() {
  const { pathToFileURL } = require('node:url');
  const entry = require.resolve('@netlify/dev').replace(/main[.]cjs$/, 'main.js');
  const { NetlifyDev } = await import(pathToFileURL(entry));
  const off = { enabled: false };
  const dev = new NetlifyDev({
    apiToken: 'offline-test', apiURL: 'http://127.0.0.1:1',
    projectRoot: process.cwd(), skipGitignore: true,
    blobs: off, database: off, edgeFunctions: off, environmentVariables: off, functions: off,
    server: off, geolocation: off, images: off, aiGateway: off,
    redirects: { enabled: true }, staticFiles: { enabled: true, directories: ['dist'] }
  });
  await dev.start();
  const server = createServer(async (req, res) => {
    try {
      const result = await dev.handle(new Request('http://localhost' + req.url));
      if (!result) return res.writeHead(502).end('unhandled');
      res.writeHead(result.status, Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end(error.message);
    }
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    async function check(path, expected, marker) {
      const response = await fetch('http://127.0.0.1:' + server.address().port + path, { redirect: 'manual' });
      const body = await response.text();
      assert.equal(response.status, expected, path + ' ' + body.slice(0, 70));
      // Forced 404s in Netlify Dev have a plain text body. The status is the contract.
      if (expected === 200) assert.ok(body.includes(marker), path);
      else assert.ok(!body.includes('blog-post-content'), path);
      console.log('PASS', response.status, path);
    }
    for (const file of removed) {
      const route = '/blog/' + file.slice(11, -3);
      for (const path of [route, route + '/', '/content/blog/' + file]) {
        await check(path, 404);
      }
    }
    await check('/blog/', 200, 'הבלוג המקצועי');
    const { posts } = require('../.blog-build/snapshot.json');
    const expected = process.argv.includes('--fixture') ? posts.map(p => p.slug) : Object.keys(active);
    for (const slug of expected) {
      for (const end of ['', '/']) await check('/blog/' + slug + end, 200, 'blog-post-content');
    }
    for (const slug of ['missing-article', 'test-post'].filter(s => !expected.includes(s))) {
      for (const end of ['', '/', '/index.html']) await check('/blog/' + slug + end, 404);
    }
  } finally {
    server.close();
    await dev.stop();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
