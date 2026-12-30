import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { handle } from '../server/blog/handler.mjs';
import store from '../server/blog/store.cjs';
import source from '../scripts/blog-source.cjs';
import migration from '../scripts/initialize-blog.cjs';
import fixture from './blog-fixture.cjs';

const { memoryStore, post, empty } = fixture;
const { readSnapshot, readCatalog, readVersion, save } = store;
const { slug } = post;
const publish = { action: 'publish', slug, expected: 0, post };
const production = { BLOG_SOURCE: 'firestore' };
const open = db => () => ({ db });

test('Firestore outage, missing credentials and uninitialized catalog fail closed even with local files', async () => {
  await assert.rejects(source.buildSnapshot(production), /credentials/);
  await assert.rejects(source.buildSnapshot(production, () => { throw new Error('offline'); }), /offline/);
  await assert.rejects(source.buildSnapshot(production, open(memoryStore(null))), /invalid-catalog/);
  await assert.rejects(source.buildSnapshot({ CONTEXT: 'production' }), /credentials/);
  assert.ok((await source.buildSnapshot({})).posts.length > 0);
});

test('partial result, missing article, duplicate reference and inconsistent catalog cannot become a release', async () => {
  const db = memoryStore();
  await save(db, publish);
  await save(db, { ...publish, slug: 'another', post: { ...post, slug: 'another' } });
  const data = await readCatalog(db);
  await assert.rejects(readSnapshot({ ...db, getAll: async () => [] }), /incomplete-release/);
  await assert.rejects(readSnapshot(memoryStore(data)), /missing-version/);
  await assert.rejects(readSnapshot(memoryStore({ ...data, count: 5 })), /invalid-catalog/);
  await assert.rejects(readSnapshot(memoryStore({ ...data, entries: Array(2).fill(data.entries[0]) })), /invalid-catalog/);
  db.rows.get(store.versionRef(db, slug, 1).path).post.slug = 'wrong-article';
  await assert.rejects(readSnapshot(db), /invalid-slug/);
});

test('draft never replaces published content, previous versions remain readable to the editor', async () => {
  const db = memoryStore();
  await save(db, publish);
  const previous = await readSnapshot(db);
  const draft = { ...post, title: 'טיוטה פרטית' };
  const result = await save(db, { ...publish, expected: 1, action: 'draft', post: draft });
  assert.equal(result.rebuild, false);
  assert.deepEqual(await readSnapshot(db), previous);
  assert.equal((await readVersion(db, { slug, version: 2 })).title, draft.title);
  await save(db, { ...publish, post: draft, expected: 2 });
  assert.equal((await readSnapshot(db)).posts[0].title, draft.title);
  assert.equal((await readVersion(db, { slug, version: 1 })).title, post.title);
});

for (const action of ['archive', 'delete']) {
  test(action + ' last article gives a valid empty blog, stale builds and implicit resurrection are rejected', async () => {
    const db = memoryStore();
    await save(db, publish);
    const before = await source.buildSnapshot(production, open(db));
    await source.verifyRevision(before, production, open(db));
    const result = await save(db, { action, slug, expected: 1 });
    assert.ok(result.rebuild);
    await assert.rejects(source.verifyRevision(before, production, open(db)), /changed/);
    await assert.rejects(save(db, publish), /conflict/);
    await assert.rejects(save(db, { ...publish, expected: 1 }), /conflict/);
    await assert.rejects(save(db, { ...publish, expected: 2 }), /restore-required/);
    assert.deepEqual((await source.buildSnapshot(production, open(db))).posts, []);
    assert.equal((await save(db, { action: 'restore', expected: 2, slug })).rebuild, false);
    assert.deepEqual((await readSnapshot(db)).posts, []);
    await save(db, { ...publish, expected: 3 });
    assert.equal((await readSnapshot(db)).posts.length, 1);
  });
}

test('stable slugs, version conflicts and invalid content leave the previous release intact', async () => {
  const db = memoryStore();
  await save(db, publish);
  await assert.rejects(save(db, publish), /conflict/);
  for (const invalid of [{ slug: 'changed' }, { title: '</script>' }, { date: '2025-02-29' },
    { content: '<script>bad()</script>' }, { image: 'javascript:alert(1)' }]) {
    await assert.rejects(save(db, { ...publish, expected: 1, post: { ...post, ...invalid } }));
  }
  assert.equal((await readCatalog(db)).revision, 2);
});

test('only sanitized public fields leave the snapshot', async () => {
  const db = memoryStore();
  const body = '<p onclick="bad()">safe<script>bad()</script></p><a href="javascript:bad()">link</a>';
  await save(db, { ...publish, post: { ...post, content: body, private: 'secret' } });
  const result = JSON.stringify(await readSnapshot(db));
  assert.match(result, /safe/);
  assert.doesNotMatch(result, /bad|onclick|secret|javascript:/);
});

function endpoint(uid, send) {
  const db = memoryStore();
  const env = key => ({ BLOG_EDITOR_UIDS: 'editor', BLOG_BUILD_HOOK: 'https://api.netlify.com/build_hooks/test' })[key];
  const connect = () => ({ db, verify: async () => uid ? { uid } : Promise.reject(new Error('bad token')) });
  return {
    db,
    call: (command, token = 'Bearer demo') => handle(new Request('http://localhost/', {
      method: 'POST', headers: { authorization: token }, body: JSON.stringify(command)
    }), env, connect, send)
  };
}

test('authentication and UID authorization are checked for reads and writes', async () => {
  const { db, call } = endpoint('visitor', () => { throw new Error('unexpected hook'); });
  assert.equal((await call(publish, '')).status, 401);
  assert.equal((await endpoint(null).call(publish)).status, 401);
  assert.equal((await call({ action: 'list' })).status, 403);
  assert.equal((await call(publish)).status, 403);
  assert.deepEqual(await readCatalog(db), empty);
});

test('preview and draft never enqueue a deploy, an interrupted hook retries without a second write', async () => {
  let requests = 0;
  const { db, call } = endpoint('editor', async () => {
    requests++;
    if (requests === 1) throw new Error('interrupted');
    return { ok: true };
  });
  const preview = await call({ ...publish, action: 'preview' });
  assert.equal((await preview.json()).post.title, post.title);
  assert.deepEqual(await readCatalog(db), empty);
  assert.equal((await call({ ...publish, action: 'draft' })).status, 200);
  assert.equal(requests, 0);
  const result = await (await call({ ...publish, expected: 1 })).json();
  assert.equal(result.queued, false);
  assert.equal((await readSnapshot(db)).posts.length, 1);
  assert.equal((await (await call({ action: 'retry' })).json()).queued, true);
  assert.equal(requests, 2);
  assert.deepEqual(await readCatalog(db), result.data);
  assert.equal((await call({ action: 'delete', expected: 2, slug })).status, 200);
  assert.equal(requests, 3);
});

test('only the ten reviewed Firestore documents can initialize the blog, once', async () => {
  const posts = (await source.buildSnapshot({})).posts;
  const docs = posts.map(p => ({ id: p.slug, data: () => p }));
  const { active, removed } = JSON.parse(readFileSync('server/blog/initial-selection.json'));
  const inventory = { docs };
  assert.equal(docs.length, 10);
  assert.equal(removed.length, 7);
  assert.throws(() => migration.initialRelease({ docs: docs.slice(1) }));
  assert.throws(() => migration.initialRelease({ docs: [...docs, docs[0]] }));
  assert.throws(() => migration.initialRelease({ docs: [docs[1], ...docs.slice(1)] }));
  assert.throws(() => migration.initialRelease({ docs: [
    { id: docs[0].id, data: () => ({ ...posts[0], title: 'changed' }) }, ...docs.slice(1)
  ] }), /changed/);
  const db = memoryStore();
  db.rows.clear();
  db.collection = () => ({ get: async () => inventory });
  await migration.initialize(db);
  assert.deepEqual((await readSnapshot(db)).posts.map(p => p.slug).sort(), Object.keys(active).sort());
  for (const file of removed) {
    const old = file.slice(11, -3);
    await assert.rejects(save(db, { ...publish, slug: old, post: { ...post, slug: old } }), /invalid-slug/);
    assert.throws(() => migration.initialRelease({ docs: [{ id: old }, ...docs.slice(1)] }));
  }
  await save(db, { action: 'delete', slug: docs[0].id, expected: 1 });
  await assert.rejects(migration.initialize(db), /already initialized/);
  assert.equal((await readSnapshot(db)).posts.length, 9);
});

test('browser migration and public routes cannot reload the legacy collection', () => {
  for (const path of ['utils/migrateData.js', 'pages/Home.jsx', 'pages/Blog.jsx', 'pages/BlogPost.jsx']) {
    assert.doesNotMatch(readFileSync('src/' + path, 'utf8'), /loadFirebaseCollection|doc\(db, 'blog'|content\/blog/);
  }
});

import { forward } from '../netlify/functions/blog.mjs';
import { serve, publisher } from '../server/blog/service.mjs';
const cloud = {
  NETLIFY: 'true', BLOG_SERVICE_ORIGIN: 'https://demo.run.app',
  BLOG_SNAPSHOT_TOKEN: 'x'.repeat(32), BLOG_EDITOR_UIDS: 'editor'
};
const buildEnv = { ...cloud, BLOG_EDITOR_UIDS: undefined };

test('build identity can only read selected versions, including a deliberately empty catalog', async () => {
  const db = memoryStore();
  const send = (url, opts) => serve(new Request(url, opts), cloud, () => ({ db }));
  const build = (env = buildEnv) => source.buildSnapshot(env, undefined, send);
  assert.equal((await build()).posts.length, 0);
  await save(db, publish);
  await save(db, { ...publish, expected: 1, action: 'draft', post: { ...post, title: 'PRIVATE' } });
  const snap = await build();
  assert.equal(snap.posts[0].title, post.title);
  assert.doesNotMatch(JSON.stringify(snap), /PRIVATE|entries/);
  await assert.rejects(build({ ...buildEnv, BLOG_BUILD_HOOK: 'forbidden' }), /Remove server/);
  await assert.rejects(build({ ...buildEnv, BLOG_SNAPSHOT_TOKEN: 'z'.repeat(32) }), /unavailable/);
  await assert.rejects(build({ ...buildEnv, BLOG_SERVICE_ORIGIN: 'http://example.invalid' }), /Invalid service/);
  await assert.rejects(source.buildSnapshot(buildEnv, undefined, async () =>
    Response.json({ revision: 2, count: 1, posts: [] })), /Incomplete/);
  await save(db, { action: 'delete', expected: 2, slug });
  await assert.rejects(source.verifyRevision(snap, buildEnv, undefined, send), /changed/);
  assert.deepEqual((await build()).posts, []);
});

test('proxy forwards only editor requests, checks role on server and does not follow redirects', async () => {
  const db = memoryStore();
  const connect = () => ({ db, verify: async token => ({ uid: token }) });
  const send = (url, opts) => {
    assert.equal(url, cloud.BLOG_SERVICE_ORIGIN + '/editor');
    assert.equal(opts.redirect, 'error');
    return serve(new Request(url, opts), cloud, connect);
  };
  const call = token => forward(new Request('http://localhost/?path=/snapshot', {
    method: 'POST', headers: { authorization: 'Bearer ' + token }, body: JSON.stringify({ action: 'list' })
  }), k => cloud[k], send);
  assert.equal((await call(cloud.BLOG_SNAPSHOT_TOKEN)).status, 403);
  assert.equal((await call('visitor')).status, 403);
  assert.equal((await call('editor')).status, 200);
});

test('real loopback server adapter separates GET snapshot from POST editor', async () => {
  const db = memoryStore();
  const server = publisher(cloud, () => ({ db, verify: async () => ({ uid: 'editor' }) }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    assert.equal((await fetch(origin + '/snapshot')).status, 401);
    const resp = await fetch(origin + '/snapshot', { headers: { authorization: 'Bearer ' + cloud.BLOG_SNAPSHOT_TOKEN } });
    assert.deepEqual(await resp.json(), { revision: 1, count: 0, posts: [] });
    const editor = await fetch(origin + '/editor', {
      method: 'POST', headers: { authorization: 'Bearer demo' }, body: JSON.stringify({ action: 'list' })
    });
    assert.deepEqual((await editor.json()).data, empty);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
