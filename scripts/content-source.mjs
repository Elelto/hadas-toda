// Reads everything the public site shows from one moment in time. On Netlify the
// source is always Firestore. Any missing, empty or partial read throws, so the
// build fails and the previous deploy stays online.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { load } from 'js-yaml';
import { COMPONENTS, PAGES, documentsUrl, versionOf } from './content-version.mjs';

export { COMPONENTS, PAGES };

function decode(value) {
  if ('integerValue' in value) return Number(value.integerValue);
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields);
  return Object.values(value)[0];
}

function decodeFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

export function cleanPost(post, id) {
  const fail = reason => { throw new Error(`Article ${id}: ${reason}`); };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || post.slug !== id) fail('invalid slug');
  for (const field of ['title', 'content']) {
    if (typeof post[field] !== 'string' || !post[field].trim()) fail('missing ' + field);
  }
  if (!/^\d{4}-\d\d-\d\d$/.test(post.date) || Number.isNaN(Date.parse(post.date))) fail('invalid date');
  const { slug, title, date, content, excerpt = '', image = '', categories = [] } = post;
  const formattedDate = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
  return { slug, title, date, formattedDate, excerpt, image, categories, content };
}

export function validate({ pages, components, posts }) {
  for (const [group, names, docs] of [['pages', PAGES, pages], ['components', COMPONENTS, components]]) {
    for (const name of names) {
      if (!Object.keys(docs[name] ?? {}).length) throw new Error(`Empty document: ${group}/${name}`);
    }
  }
  const menu = components.header.menu_items ?? components.header.navigation?.items;
  if (!menu?.length) throw new Error('Empty menu');
  if (new Set(posts.map(post => post.slug)).size !== posts.length) throw new Error('Duplicate article');
  posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return { pages, components, posts };
}

export async function readFirestore(project, send = fetch) {
  if (!project) throw new Error('Missing VITE_FIREBASE_PROJECT_ID');
  const base = documentsUrl(project);
  const readTime = new Date(Date.now() - 2000).toISOString();

  async function call(url, init) {
    const response = await send(url, { ...init, signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Firestore read failed: ${response.status}`);
    return response.json();
  }
  const read = [];
  async function readGroup(group, names) {
    const docs = await Promise.all(names.map(name => call(`${base}/${group}/${name}?readTime=${readTime}`)));
    read.push(...docs);
    return Object.fromEntries(names.map((name, i) => [name, decodeFields(docs[i].fields)]));
  }
  async function listPosts() {
    const documents = [];
    let token = '';
    do {
      const page = await call(`${base}/blog?pageSize=100&readTime=${readTime}&pageToken=${token}`);
      documents.push(...(page.documents ?? []));
      token = encodeURIComponent(page.nextPageToken ?? '');
    } while (token);
    return documents;
  }
  async function countPosts() {
    const [{ result }] = await call(base + ':runAggregationQuery', {
      method: 'POST',
      body: JSON.stringify({
        readTime,
        structuredAggregationQuery: {
          structuredQuery: { from: [{ collectionId: 'blog' }] },
          aggregations: [{ alias: 'total', count: {} }]
        }
      })
    });
    return Number(result.aggregateFields.total.integerValue);
  }

  const [pages, components, documents, total] = await Promise.all([
    readGroup('pages', PAGES), readGroup('components', COMPONENTS), listPosts(), countPosts()
  ]);
  if (documents.length !== total) throw new Error(`Partial article list: ${documents.length} of ${total}`);
  const posts = documents.map(doc => cleanPost(decodeFields(doc.fields), doc.name.split('/').pop()));
  return { ...validate({ pages, components, posts }), version: versionOf([...read, ...documents]) };
}

// Offline copy for local development and tests. Never used on Netlify.
export async function readRepository(root = 'src/content') {
  async function readGroup(group, names) {
    const docs = await Promise.all(names.map(name => readFile(path.join(root, group, name + '.yml'), 'utf8')));
    return Object.fromEntries(names.map((name, i) => [name, load(docs[i])]));
  }
  const files = (await readdir(path.join(root, 'blog'))).filter(file => file.endsWith('.md'));
  const posts = await Promise.all(files.map(async file => {
    const { data, content } = matter(await readFile(path.join(root, 'blog', file), 'utf8'));
    const slug = file.replace(/^\d{4}-\d\d-\d\d-|\.md$/g, '');
    return cleanPost({ ...data, slug, content, date: new Date(data.date).toISOString().slice(0, 10) }, slug);
  }));
  return validate({
    pages: await readGroup('pages', PAGES), components: await readGroup('components', COMPONENTS), posts
  });
}
