const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { article, catalog, changeArticle, publicSnapshot, BlogError } = require('./catalog.cjs');

let app;
function connect(credentials) {
  if (!app) {
    if (!credentials) throw new Error('Blog server credentials are missing');
    const account = JSON.parse(credentials);
    if (account.project_id !== 'hadas-toda') throw new Error('Unexpected blog project');
    app = initializeApp({ credential: cert(account), projectId: account.project_id }, 'blog');
  }
  return {
    db: getFirestore(app),
    verify: token => getAuth(app).verifyIdToken(token, true)
  };
}

const root = db => db.doc('blogPublishing/current');
const versionRef = (db, slug, number) => root(db).collection('articles').doc(slug)
  .collection('versions').doc(String(number));

async function readCatalog(db) {
  return catalog((await root(db).get()).data());
}

async function readSnapshot(db) {
  const data = await readCatalog(db);
  const refs = data.entries.filter(e => e.published !== null).map(e => versionRef(db, e.slug, e.published));
  const docs = refs.length ? await db.getAll(...refs) : [];
  return publicSnapshot(data, docs.map(doc => doc.data()));
}

async function readVersion(db, { slug, version }) {
  const entry = (await readCatalog(db)).entries.find(e => e.slug === slug);
  if (!entry || !Number.isSafeInteger(version) || version < 1 || version > entry.latest) {
    throw new BlogError(404, 'unknown-version');
  }
  const saved = (await versionRef(db, slug, version).get()).data();
  if (saved?.version !== version) throw new BlogError(503, 'missing-version');
  return article(saved.post, slug, true);
}

async function save(db, command) {
  // Firestore may retry this callback. Keep all network side effects outside it.
  return db.runTransaction(async tx => {
    const data = (await tx.get(root(db))).data();
    const { next, updated, version, rebuild } = changeArticle(data, command);
    if (version) tx.create(versionRef(db, next.slug, next.latest), { version: next.latest, post: version });
    tx.set(root(db), updated);
    return { data: updated, rebuild };
  });
}

module.exports = { connect, readCatalog, readSnapshot, readVersion, save, root, versionRef };
