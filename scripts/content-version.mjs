// Which documents the site is built from, and a short mark of their exact state.
// Shared by the build and by netlify/functions/publish.mjs.
import { createHash } from 'node:crypto';

export const PAGES = ['home', 'about', 'services', 'contact', 'testimonials'];
export const COMPONENTS = ['header', 'footer'];

export const documentsUrl = project =>
  `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;

// Changes when any document is saved, added or deleted.
export function versionOf(documents) {
  const lines = documents.map(({ name, updateTime }) => {
    if (!name || !updateTime) throw new Error('Document without a name or an update time');
    return `${name} ${updateTime}`;
  });
  return createHash('sha256').update(lines.sort().join('\n')).digest('hex');
}

// Reads only names and times, not the content itself.
export async function readVersion(project, send = fetch) {
  if (!project) throw new Error('Missing project');
  const base = documentsUrl(project);
  async function call(url) {
    const response = await send(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`Firestore read failed: ${response.status}`);
    return response.json();
  }
  async function articles() {
    const documents = [];
    let token = '';
    do {
      const page = await call(`${base}/blog?pageSize=100&mask.fieldPaths=slug&pageToken=${token}`);
      documents.push(...(page.documents ?? []));
      token = encodeURIComponent(page.nextPageToken ?? '');
    } while (token);
    return documents;
  }
  const single = [...PAGES.map(name => 'pages/' + name), ...COMPONENTS.map(name => 'components/' + name)];
  const [blog, ...others] = await Promise.all([
    articles(), ...single.map(path => call(`${base}/${path}?mask.fieldPaths=title`))
  ]);
  return versionOf([...others, ...blog]);
}
