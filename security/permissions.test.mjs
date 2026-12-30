import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { getDoc, getDocs, setDoc, deleteDoc, doc, collection, setLogLevel } from 'firebase/firestore';
import { ref, uploadBytes, getMetadata, deleteObject, listAll } from 'firebase/storage';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8181');
assert.equal(process.env.FIREBASE_STORAGE_EMULATOR_HOST, '127.0.0.1:9299');
setLogLevel('silent');
const env = await initializeTestEnvironment({
  projectId: 'demo-hadas-toda',
  firestore: { host: '127.0.0.1', port: 8181 },
  storage: { host: '127.0.0.1', port: 9299 }
});
after(() => env.cleanup());
const actors = {
  guest: env.unauthenticatedContext(),
  member: env.authenticatedContext('member'),
  editor: env.authenticatedContext('editor', { blogEditor: true }),
  admin: env.authenticatedContext('admin', { siteAdmin: true })
};
const upload = (s, path, contentType = 'image/png', size = 4) =>
  uploadBytes(ref(s, path), new Uint8Array(size), { contentType });
const menu = { menu_items: [{ name: 'Home', path: '/' }] };
await env.withSecurityRulesDisabled(async ctx => {
  const db = ctx.firestore();
  await setDoc(doc(db, 'components/header'), menu);
  await setDoc(doc(db, 'blogPublishing/current'), { revision: 1 });
  await upload(ctx.storage(), 'uploads/existing.png');
  await upload(ctx.storage(), 'drafts/cover.png');
});
for (const [role, actor] of Object.entries(actors)) {
  test(role + ' reads only public site content', async () => {
    const db = actor.firestore();
    for (const path of ['components/header', 'components/footer', 'pages/home', 'pages/contact']) {
      await assertSucceeds(getDoc(doc(db, path)));
      if (role !== 'admin') await assertFails(setDoc(doc(db, path), menu));
      await assertFails(deleteDoc(doc(db, path)));
    }
    for (const path of ['blogPublishing/current', 'blogPublishing/current/articles/demo/versions/1',
      'blog/demo', 'pages/private', 'components/header/private/one', 'unknown/demo']) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), menu));
      await assertFails(deleteDoc(doc(db, path)));
    }
    for (const path of ['blogPublishing', 'blog', 'pages', 'blogPublishing/current/articles/demo/versions']) {
      await assertFails(getDocs(collection(db, path)));
    }
  });
  test(role + ' cannot access draft media or replace public assets', async () => {
    const s = actor.storage();
    await assertSucceeds(getMetadata(ref(s, 'uploads/existing.png')));
    await assertFails(listAll(ref(s, 'uploads')));
    await assertFails(getMetadata(ref(s, 'drafts/cover.png')));
    await assertFails(upload(s, 'drafts/new.png'));
    await assertFails(upload(s, 'uploads/existing.png'));
    await assertFails(deleteObject(ref(s, 'uploads/existing.png')));
    if (role !== 'admin') await assertFails(upload(s, 'uploads/new.png'));
  });
}
test('site admin can maintain pages and a nonempty menu only', async () => {
  const db = actors.admin.firestore();
  await assertSucceeds(setDoc(doc(db, 'pages/about'), { title: 'Test' }));
  await assertSucceeds(setDoc(doc(db, 'components/header'), menu));
  await assertFails(setDoc(doc(db, 'components/header'), { menu_items: [] }));
});
test('public media create checks role, size and type', async () => {
  const s = actors.admin.storage();
  await assertSucceeds(upload(s, 'uploads/new.png'));
  await assertSucceeds(upload(s, 'uploads/test.pdf', 'application/pdf'));
  await assertFails(upload(s, 'uploads/file.html', 'text/html'));
  await assertFails(upload(s, 'uploads/empty.png', 'image/png', 0));
  await assertFails(upload(s, 'uploads/large.png', 'image/png', 10485761));
});
