// Preview branch only. Never promote the resulting artifact to production.
const { execFileSync } = require('node:child_process');
const { writeFileSync, mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const chromium = require('@sparticuz/chromium');

async function build() {
  if (!['deploy-preview', 'branch-deploy', 'local-beta'].includes(process.env.CONTEXT)) {
    throw Error('Beta builds are restricted to previews');
  }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('VITE_')) delete process.env[key];
  }
  const wrapper = join(mkdtempSync(join(tmpdir(), 'beta-')), 'chrome');
  writeFileSync(wrapper, '#!/bin/sh\nexec "' + await chromium.executablePath() +
    '" --no-sandbox --disable-dev-shm-usage --disable-gpu --disable-background-networking --proxy-server=http://127.0.0.1:1 "$@"\n', { mode: 0o700 });
  Object.assign(process.env, {
    PUPPETEER_EXECUTABLE_PATH: wrapper,
    VITE_FIREBASE_API_KEY: 'demo-build-key',
    VITE_FIREBASE_PROJECT_ID: 'demo-hadas-toda',
    VITE_FIREBASE_STORAGE_BUCKET: 'demo-hadas-toda.appspot.com'
  });
  execFileSync('npm', ['run','build'], { stdio: 'inherit' });
  rmSync('dist/CNAME', { force: true });
  writeFileSync('dist/robots.txt', 'User-agent: *\nDisallow: /\n');
}
build().catch(error => { console.error(error.message); process.exitCode = 1; });
