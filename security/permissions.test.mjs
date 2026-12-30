import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, setLogLevel } from 'firebase/firestore';
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';

// Emulators only. Never point this file at a real project.
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8282');
assert.equal(process.env.FIREBASE_STORAGE_EMULATOR_HOST, '127.0.0.1:9399');
setLogLevel('silent');
const env = await initializeTestEnvironment({
  projectId: 'demo-hadas-toda',
  firestore: { host: '127.0.0.1', port: 8282 },
  storage: { host: '127.0.0.1', port: 9399 }
});
after(() => env.cleanup());

const owner = env.authenticatedContext('OWNER_UID');
const others = { guest: env.unauthenticatedContext(), 'another signed-in user': env.authenticatedContext('stranger') };
const menu = { menu_items: [{ name: 'Home', path: '/' }] };
const upload = (context, name, contentType = 'image/png', size = 4) =>
  uploadBytes(ref(context.storage(), name), new Uint8Array(size), { contentType });
let existingLink;
await env.withSecurityRulesDisabled(async admin => {
  for (const path of ['pages/about', 'blog/a', 'drafts/a']) await setDoc(doc(admin.firestore(), path), { title: 'x', date: '2026-01-01' });
  await setDoc(doc(admin.firestore(), 'components/header'), menu);
  await upload(admin, 'uploads/old.png');
  await upload(admin, 'private/old.png');
  existingLink = await getDownloadURL(ref(admin.storage(), 'uploads/old.png'));
});

for (const [name, context] of Object.entries(others)) {
  test(name + ' can read the site and change nothing', async () => {
    const db = context.firestore();
    for (const path of ['pages/about', 'components/header', 'blog/a']) {
      await assertSucceeds(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), menu));
      await assertFails(deleteDoc(doc(db, path)));
    }
    await assertSucceeds(getDocs(query(collection(db, 'blog'), orderBy('date', 'desc'))));
    await assertFails(getDoc(doc(db, 'drafts/a')));
    await assertFails(getDocs(collection(db, 'drafts')));
    await assertFails(setDoc(doc(db, 'anything/new'), menu));
    await assertFails(upload(context, 'uploads/new.png'));
    await assertFails(deleteObject(ref(context.storage(), 'uploads/old.png')));
    await assertFails(listAll(ref(context.storage(), 'uploads')));
    await assertFails(getDownloadURL(ref(context.storage(), 'private/old.png')));
  });
}

test('the owner can do everything the editor does', async () => {
  const db = owner.firestore();
  await assertSucceeds(setDoc(doc(db, 'pages/about'), { title: 'new' }));
  await assertSucceeds(setDoc(doc(db, 'components/header'), menu, { merge: true }));
  await assertSucceeds(setDoc(doc(db, 'components/footer'), { copyright: 'x' }));
  await assertSucceeds(setDoc(doc(db, 'blog/b'), { title: 'x' }));
  await assertSucceeds(deleteDoc(doc(db, 'blog/b')));
  await assertSucceeds(upload(owner, 'uploads/new.jpg', 'image/jpeg'));
  await assertSucceeds(getDownloadURL(ref(owner.storage(), 'uploads/new.jpg')));
  await assertSucceeds(upload(owner, 'uploads/new.pdf', 'application/pdf'));
});

test('mistakes that would damage the site are blocked for the owner too', async () => {
  const db = owner.firestore();
  await assertFails(setDoc(doc(db, 'components/header'), { menu_items: [] }));
  await assertFails(deleteDoc(doc(db, 'pages/about')));
  await assertFails(upload(owner, 'uploads/old.png'));
  await assertFails(upload(owner, 'uploads/page.html', 'text/html'));
  await assertFails(upload(owner, 'uploads/image.svg', 'image/svg+xml'));
  await assertFails(upload(owner, 'uploads/large.png', 'image/png', 10 * 1024 * 1024 + 1));
});

test('existing image links keep working', async () => assert.equal((await fetch(existingLink)).status, 200));
