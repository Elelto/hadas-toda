import { mkdir, rm, writeFile } from 'node:fs/promises';
import { readFirestore, readRepository } from './content-source.mjs';

const live = process.env.NETLIFY === 'true' || process.env.CONTENT_SOURCE === 'firestore';
await rm('.content-build', { recursive: true, force: true });
const { posts, version = 'repository', ...site } = live
  ? await readFirestore(process.env.VITE_FIREBASE_PROJECT_ID)
  : await readRepository();
await mkdir('.content-build');
await writeFile('.content-build/posts.json', JSON.stringify(posts));
await writeFile('.content-build/site.json', JSON.stringify(site));
await writeFile('.content-build/version.json', JSON.stringify({ project: process.env.VITE_FIREBASE_PROJECT_ID, version }));
console.log(`Content ready from ${live ? 'Firestore' : 'the repository'}: ${posts.length} articles`);
