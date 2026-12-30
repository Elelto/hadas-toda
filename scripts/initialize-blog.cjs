const { createHash } = require('node:crypto');
const { article, catalog } = require('../server/blog/catalog.cjs');
const { connect, root, versionRef } = require('../server/blog/store.cjs');
const { active } = require('../server/blog/initial-selection.json');

// A single reviewed cutover. Never reconstruct missing documents from Git.
// Recheck the complete legacy collection inside the write transaction.
function initialRelease(snapshot) {
  const expected = new Map(Object.entries(active));
  if (expected.size !== 10 || snapshot.docs.length !== expected.size) throw new Error('Unexpected blog inventory');
  const entries = [];
  const versions = [];
  for (const doc of snapshot.docs) {
    const slug = doc.id;
    if (!expected.has(slug)) throw new Error('Unexpected or duplicate article');
    const post = article(doc.data(), slug);
    const fingerprint = createHash('sha256').update(JSON.stringify(post)).digest('hex');
    if (fingerprint !== expected.get(slug)) throw new Error('Article changed since review: ' + slug);
    expected.delete(slug);
    versions.push({ version: 1, post });
    entries.push({ slug, title: post.title, change: 1, latest: 1, published: 1, hidden: null });
  }
  return { versions, data: catalog({ schema: 1, revision: 1, count: entries.length, entries }) };
}

async function initialize(db) {
  return db.runTransaction(async tx => {
    if ((await tx.get(root(db))).exists) throw new Error('Blog already initialized');
    const { versions, data } = initialRelease(await tx.get(db.collection('blog')));
    for (const saved of versions) tx.create(versionRef(db, saved.post.slug, 1), saved);
    tx.create(root(db), data);
  });
}

async function main() {
  if (process.argv.length === 3 && process.argv[2] === '--initialize-reviewed') {
    const { db } = connect(process.env.BLOG_INITIALIZER_CREDENTIALS);
    await initialize(db);
    console.log('Created initial blog catalog. No deployment requested.');
    return;
  }
  const { db } = connect(process.env.BLOG_READER_CREDENTIALS);
  const { data } = initialRelease(await db.collection('blog').get());
  console.log('Verified Firestore articles, no writes:', data.entries.map(entry => entry.slug));
}

if (require.main === module) main().catch(error => {
  console.error('Initialization stopped:', error.message);
  process.exitCode = 1;
});
module.exports = { initialRelease, initialize };
