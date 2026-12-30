const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { article, catalog } = require('../server/blog/catalog.cjs');
const { connect, root, versionRef } = require('../server/blog/store.cjs');
const repositoryPosts = require('./repository-blog.cjs');

function inventory(cloud, local, historical) {
  const candidates = new Map();
  for (const slug of historical) candidates.set(slug, {});
  for (const [source, posts] of [['cloud', cloud], ['local', local]]) {
    for (const post of posts) {
      const { slug } = post;
      const row = candidates.get(slug) || {};
      if (row[source]) throw new Error('Duplicate slug in ' + source);
      row[source] = article(post, slug, true);
      candidates.set(slug, row);
    }
  }
  return [...candidates].sort(([a], [b]) => a.localeCompare(b)).map(([slug, row]) => ({
    slug, row, fingerprint: createHash('sha256').update(JSON.stringify(row)).digest('hex')
  }));
}

function initialRelease(candidates, review) {
  const decisions = new Map(review.map(item => [item.slug, item]));
  if (!candidates.length || candidates.length !== review.length || decisions.size !== review.length) {
    throw new Error('Review every source before initialization');
  }
  const versions = [];
  const entries = [];
  for (const { slug, fingerprint, row } of candidates) {
    const choice = decisions.get(slug);
    if (fingerprint !== choice?.fingerprint) throw new Error('Source changed since review');
    if (choice.decision === 'exclude') continue;
    const match = /^(draft|publish):(cloud|local)$/.exec(choice.decision);
    if (!match || !row[match[2]]) throw new Error('Explicit decision required for ' + slug);
    const published = match[1] === 'publish' ? 1 : null;
    const post = article(row[match[2]], slug, !published);
    versions.push({ version: 1, post });
    entries.push({ slug, title: post.title, change: 1, latest: 1, published, hidden: null });
  }
  return { versions, data: catalog({ schema: 1, revision: 1, count: entries.length, entries }) };
}

async function initialize(db, load, review) {
  return db.runTransaction(async tx => {
    if ((await tx.get(root(db))).exists) throw new Error('Blog already initialized');
    const candidates = load(await tx.get(db.collection('blog')));
    const { versions, data } = initialRelease(candidates, review);
    for (const saved of versions) tx.create(versionRef(db, saved.post.slug, 1), saved);
    tx.create(root(db), data);
  });
}

async function main() {
  const apply = process.argv.length === 3 && process.argv[2] === '--initialize-reviewed';
  const file = path.resolve(__dirname, '../.blog-build/review.json');
  const local = repositoryPosts();
  const historical = fs.readdirSync(path.resolve(__dirname, '../public/content/blog'))
    .filter(name => name.endsWith('.md')).map(name => name.replace(/^\d{4}-\d\d-\d\d-/, '').slice(0, -3));
  const load = snapshot => inventory(snapshot.docs.map(doc => {
    const post = doc.data();
    if (post.slug !== doc.id) throw new Error('Resolve inconsistent legacy document IDs first');
    return post;
  }), local, historical);
  if (apply) {
    const review = JSON.parse(fs.readFileSync(file, 'utf8'));
    const { db } = connect(process.env.BLOG_INITIALIZER_CREDENTIALS);
    await initialize(db, load, review);
    console.log('Created initial blog catalog. No deployment requested.');
    return;
  }
  const { db } = connect(process.env.BLOG_READER_CREDENTIALS);
  const candidates = load(await db.collection('blog').get());
  const plan = candidates.map(({ slug, row, fingerprint }) => ({
    slug, sources: Object.keys(row), fingerprint, decision: ''
  }));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(plan, null, 2), { flag: 'wx' });
  console.log('Review .blog-build/review.json privately. No Firestore writes.');
}

if (require.main === module) main().catch(error => {
  console.error('Initialization stopped:', error.message);
  process.exitCode = 1;
});
module.exports = { inventory, initialRelease, initialize };
