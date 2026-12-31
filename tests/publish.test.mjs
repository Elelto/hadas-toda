import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { readVersion, versionOf } from '../scripts/content-version.mjs';
import { publish, signedIn } from '../scripts/publish-request.mjs';

const google = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const now = Date.now();
const claims = { aud: 'demo', iss: 'https://securetoken.google.com/demo', sub: 'user', exp: now / 1000 + 600 };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function token(change = {}, head = {}, key = google.privateKey) {
  const text = `${encode({ alg: 'RS256', kid: 'k', ...head })}.${encode({ ...claims, ...change })}`;
  return `${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
}
const keys = async () => Response.json({ keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'k' }] });
const check = value => signedIn(value, 'demo', { send: keys, now });

test('only a current sign-in to this project may publish', async () => {
  assert.equal(await check(token()), true);
  const [head, , signature] = token().split('.');
  const bad = {
    expired: token({ exp: now / 1000 - 1 }), 'no expiry': token({ exp: undefined }), 'other project': token({ aud: 'x' }),
    'other issuer': token({ iss: 'https://securetoken.google.com/x' }), 'no user': token({ sub: '' }),
    'other key': token({}, {}, stranger.privateKey), 'unknown key': token({}, { kid: 'z' }), 'no algorithm': token({}, { alg: 'none' }),
    'changed content': `${head}.${encode({ ...claims, sub: 'other' })}.${signature}`, garbage: 'x', empty: ''
  };
  for (const [name, value] of Object.entries(bad)) assert.equal(await check(value), false, name);
  assert.equal(await signedIn(token(), 'demo', { send: async () => { throw new Error('offline'); }, now }), false);
});

function setup(change = {}, { published = { project: 'demo', version: 'old' }, hookStatus = 200 } = {}) {
  let builds = 0;
  return {
    builds: () => builds,
    options: {
      token: 'token', hook: 'https://hook.test/secret', site: 'https://site.test', check: async value => value === 'token',
      readVersion: async () => 'new',
      send: async (url, init) => {
        if (init.method !== 'POST') return Response.json(published);
        builds += 1;
        return new Response('', { status: hookStatus });
      },
      ...change
    }
  };
}

test('asks for one build only when signed in and the content changed', async () => {
  const good = setup();
  assert.deepEqual(await publish(good.options), { status: 200, state: 'building', before: 'old' });
  assert.equal(good.builds(), 1);
  for (const [status, change, more] of [
    [401, { token: undefined }], [401, { token: 'bad' }], [503, { hook: undefined }],
    [200, { readVersion: async () => 'old' }], [502, {}, { published: {} }]
  ]) {
    const { options, builds } = setup(change, more);
    assert.equal((await publish(options)).status, status);
    assert.equal(builds(), 0);
  }
  const refused = await publish(setup({}, { hookStatus: 500 }).options);
  assert.equal(refused.status, 502);
  assert.ok(!JSON.stringify(refused).includes('secret'));
});

test('the version follows every save, addition and deletion, in any order', async () => {
  const docs = [{ name: 'a', updateTime: '1' }, { name: 'b', updateTime: '2' }];
  assert.equal(versionOf(docs), versionOf([...docs].reverse()));
  const others = [[docs[0]], [...docs, { name: 'c', updateTime: '1' }], [docs[0], { name: 'b', updateTime: '3' }]];
  assert.equal(new Set([docs, ...others].map(versionOf)).size, 4);
  assert.throws(() => versionOf([{}]));
  const seen = [];
  await readVersion('demo', async url => {
    const path = url.split('/documents/')[1];
    seen.push(path);
    if (!path.startsWith('blog')) return Response.json({ name: path, updateTime: '1' });
    return Response.json({ documents: [{ name: path, updateTime: '1' }], ...(!path.endsWith('=n') && { nextPageToken: 'n' }) });
  });
  assert.equal(seen.length, 9);
  await assert.rejects(readVersion('demo', async () => new Response('', { status: 503 })), /503/);
});
