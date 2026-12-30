// Supply @netlify/zip-it-and-ship-it via NODE_PATH, never to the isolated child.
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { zipFunctions } = require('@netlify/zip-it-and-ship-it');

async function check() {
  const dest = mkdtempSync(path.join(tmpdir(), 'blog-zip-'));
  try {
    const root = process.cwd();
    const result = await zipFunctions('netlify/functions', dest, { basePath: root, repositoryRoot: root });
    const archive = result.find(f => f.name === 'blog');
    execFileSync('unzip', ['-q', archive.path, '-d', dest]);
    const entry = readFileSync(path.join(dest, '___netlify-entry-point.mjs'), 'utf8')
      .match(/getLambdaHandler\(['"](.+?)['"]/)[1];
    const url = pathToFileURL(path.join(dest, entry)).href;
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict';
      import blog, { forward } from '${url}';
      const url = 'http://localhost/';
      assert.equal((await blog(new Request(url, {method:'POST'}))).status, 401);
      const response = await forward(new Request(url, {method:'POST', headers:{Authorization:'Bearer demo'}, body:'{}'}),
        () => 'https://demo.run.app', async dest => {
          assert.equal(dest,'https://demo.run.app/editor');
          return Response.json({error:'forbidden'}, {status:403});
        });
      assert.equal(response.status, 403);
      console.log('PASS isolated function ZIP, 401 and fake upstream 403');
    `], { cwd: dest, env: {}, stdio: 'inherit' });
  } finally {
    rmSync(dest, { recursive: true, force: true });
  }
}
check().catch(e => { console.error(e); process.exitCode = 1; });
