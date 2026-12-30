const { publicSnapshot } = require('../server/blog/catalog.cjs');
const { connect, readSnapshot, readCatalog } = require('../server/blog/store.cjs');

function production(env) {
  return env.NETLIFY === 'true' || env.CONTEXT === 'production' || env.BLOG_SOURCE === 'firestore';
}

async function buildSnapshot(env, open = connect) {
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

async function verifyRevision(snapshot, env, open = connect) {
  if (!production(env) && snapshot.source === 'local') return;
  const { db } = open(env.BLOG_READER_CREDENTIALS);
  if (snapshot.source !== 'firestore' || snapshot.revision !== (await readCatalog(db)).revision) {
    throw new Error('Publication changed during build. Discard this build and retry the latest revision.');
  }
}

module.exports = { buildSnapshot, verifyRevision };
