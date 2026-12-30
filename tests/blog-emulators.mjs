import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Firestore } from 'firebase-admin/firestore';
import { exerciseEditor } from './blog-admin.mjs';
import { forward } from '../netlify/functions/blog.mjs';
import { publisher } from '../server/blog/service.mjs';
import source from '../scripts/blog-source.cjs';
import fixture from './blog-fixture.cjs';

const projectId = 'demo-hadas-toda';
assert.equal(process.env.GCLOUD_PROJECT, projectId);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8181');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9191');

async function identity() {
  const result = await fetch('http://127.0.0.1:9191/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}'
  });
  assert.equal(result.status, 200);
  const { idToken, localId } = await result.json();
  assert.ok(idToken && localId);
  return { token: idToken, uid: localId };
}

const editor = await identity();
const visitor = await identity();
const app = initializeApp({ projectId, credential: {
  getAccessToken: async () => ({ access_token: 'owner', expires_in: 3600 })
} });
const db = new Firestore({ projectId });
const auth = getAuth(app);
const build = {
  BLOG_SERVICE_ORIGIN: 'https://demo.run.app', BLOG_SOURCE: 'publisher',
  BLOG_SNAPSHOT_TOKEN: randomBytes(32).toString('hex')
};
// Deliberately omit the hook. A successful commit cannot imply a successful deployment.
const service = publisher({ BLOG_SNAPSHOT_TOKEN: build.BLOG_SNAPSHOT_TOKEN, BLOG_EDITOR_UIDS: editor.uid },
  () => ({ db, verify: token => auth.verifyIdToken(token, true) }));
service.listen(0, '127.0.0.1');
await once(service, 'listening');
const origin = 'http://127.0.0.1:' + service.address().port;
const local = (url, init) => {
  assert.equal(new URL(url).origin, build.BLOG_SERVICE_ORIGIN);
  return fetch(origin + new URL(url).pathname, init);
};
const snapshot = () => source.buildSnapshot(build, undefined, local);
async function request(command, token = editor.token) {
  return forward(new Request(origin + '/.netlify/functions/blog', {
    method: 'POST', body: JSON.stringify(command), headers: { Authorization: 'Bearer ' + token }
  }), key => build[key], local);
}
async function run(command) {
  const response = await request(command);
  const result = await response.json();
  assert.equal(response.status, 200, result.error);
  return result;
}

try {
  const { post, empty } = fixture;
  const { slug } = post;
  const list = { action: 'list' };
  assert.equal((await request(list, 'invalid')).status, 401);
  assert.equal((await request(list, visitor.token)).status, 403);
  assert.equal((await request(list, build.BLOG_SNAPSHOT_TOKEN)).status, 401);
  assert.equal((await fetch(origin + '/snapshot', { headers: { Authorization: 'Bearer ' + editor.token } })).status, 401);
  const catalog = db.doc('blogPublishing/current');
  // Only seed a fresh emulator. Never replace a catalog from another test.
  await assert.rejects(snapshot(), /Snapshot service unavailable/);
  await catalog.create(empty);
  assert.deepEqual((await run(list)).data, empty);
  assert.equal((await run({ action: 'preview', post, slug })).post.title, post.title);
  assert.deepEqual((await run(list)).data, empty);
  // Substitute only the session token at the browser boundary. Keep the real request body.
  await exerciseEditor(req => {
    req.headers.set('Authorization', 'Bearer ' + editor.token);
    return forward(req, key => build[key], local);
  }, snapshot);
  assert.equal((await run({ action: 'draft', slug, post, expected: 0 })).queued, null);
  assert.deepEqual((await snapshot()).posts, []);
  const published = await run({ action: 'publish', post, slug, expected: 1 });
  assert.equal(published.queued, false);
  const live = await snapshot();
  assert.equal(live.posts.length, 1);
  assert.equal(live.posts[0].title, post.title);
  const results = await Promise.all(['א', 'ב'].map(title =>
    request({ action: 'draft', post: { ...post, title }, slug, expected: 2 })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.deepEqual(await snapshot(), live);
  await source.verifyRevision(live, build, undefined, local);
  assert.equal((await run({ action: 'version', slug, version: 2 })).post.title, post.title);
  await run({ action: 'delete', slug, expected: 3 });
  await assert.rejects(source.verifyRevision(live, build, undefined, local), /Publication changed/);
  assert.deepEqual((await snapshot()).posts, []);
  await run({ action: 'restore', slug, expected: 4 });
  assert.deepEqual((await snapshot()).posts, []);
  await auth.updateUser(editor.uid, { disabled: true });
  assert.equal((await request(list)).status, 401);
  console.log('PASS Auth + Firestore, proxy, publisher, draft isolation, conflict, stale release, deletion, disabled account');
} finally {
  service.close();
  await db.terminate();
  await deleteApp(app);
}
