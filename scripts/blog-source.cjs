const { publicSnapshot } = require('../server/blog/catalog.cjs');
const { connect, readSnapshot, readCatalog } = require('../server/blog/store.cjs');

function remote(env) {
  return env.NETLIFY === 'true' || env.CONTEXT === 'production' || env.BLOG_SOURCE === 'publisher';
}

// The build token can read only selected public content, never drafts or the editor API.
async function selected(env, send = fetch) {
  const { publisherUrl } = await import('../server/blog/url.mjs');
  if (env.BLOG_EDITOR_CREDENTIALS || env.BLOG_INITIALIZER_CREDENTIALS || env.BLOG_BUILD_HOOK ||
      env.BLOG_READER_CREDENTIALS || env.BLOG_EDITOR_UIDS) throw new Error('Remove server credentials from the site');
  const token = env.BLOG_SNAPSHOT_TOKEN;
  if (!token || token.length < 32) throw new Error('Missing snapshot credentials');
  const response = await send(publisherUrl(env.BLOG_SERVICE_ORIGIN, '/snapshot'), {
    redirect: 'error', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error('Snapshot service unavailable');
  const { revision, count, posts } = await response.json();
  if (!Array.isArray(posts) || posts.length !== count) throw new Error('Incomplete snapshot');
  const entries = posts.map(({ slug, title }) => ({ slug, title, latest: 1, published: 1, change: 1, hidden: null }));
  const clean = publicSnapshot({ schema: 1, revision, count, entries }, posts.map(post => ({ version: 1, post })));
  return { source: 'firestore', ...clean };
}

function production(env) {
  return remote(env) || env.BLOG_SOURCE === 'firestore';
}

async function buildSnapshot(env, open = connect, send = fetch) {
  if (remote(env)) return selected(env, send);
  if (production(env)) {
    const { db } = open(env.BLOG_READER_CREDENTIALS);
    return { source: 'firestore', ...await readSnapshot(db) };
  }
  // Explicitly local fixture. A failed Firestore read can never reach this branch.
  const posts = require('./repository-blog.cjs')();
  const entries = posts.map(({ slug, title }) => ({ slug, title, change: 1, latest: 1, published: 1, hidden: null }));
  const data = { schema: 1, revision: 1, count: entries.length, entries };
  return { source: 'local', ...publicSnapshot(data, posts.map(post => ({ version: 1, post }))) };
}

async function verifyRevision(snapshot, env, open = connect, send = fetch) {
  if (!production(env) && snapshot.source === 'local') return;
  const current = remote(env) ? await selected(env, send)
    : await readCatalog(open(env.BLOG_READER_CREDENTIALS).db);
  if (snapshot.source !== 'firestore' || snapshot.revision !== current.revision) {
    throw new Error('Publication changed during build. Discard this build and retry the latest revision.');
  }
}

module.exports = { buildSnapshot, verifyRevision };
