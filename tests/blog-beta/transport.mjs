// Only the beta bundle gets this fetch implementation. No fallback to the network.
import model from '../../server/blog/catalog.cjs';
import fixture from '../blog-fixture.cjs';
export { Buffer } from 'buffer/';

let data = fixture.empty;
const versions = new Map();
const key = (slug, version) => slug + ':' + version;
function apply(command) {
  const { next, updated, version, rebuild } = model.changeArticle(data, command);
  if (version) versions.set(key(next.slug, next.latest), { version: next.latest, post: version });
  data = updated;
  return rebuild;
}
apply({ action: 'draft', expected: 0, slug: 'first-story', post: {
  ...fixture.post, slug: 'first-story', title: 'הסיפור של נועה והחתול',
  excerpt: 'מאמר לדוגמה שאפשר לערוך ולפרסם בסביבת התרגול.',
  content: 'בדרך מהגן נועה שמעה יללה חלשה. ליד השער, בין עציצי הנענע, הציץ חתול קטן.\n\n**מה קרה אחר כך?** אפשר להוסיף כאן סוף משלכם לסיפור.'
} });

export function readers() {
  return model.publicSnapshot(data, data.entries.filter(e => e.published !== null)
    .map(e => versions.get(key(e.slug, e.published))));
}

export async function fetch(path, init) {
  if (path === '/blog-release.json') return Response.json({ revision: data.revision, source: 'firestore' });
  if (path !== '/.netlify/functions/blog' || init?.method !== 'POST') throw Error('Offline');
  try {
    const command = JSON.parse(init.body);
    const { action, slug, post, version } = command;
    if (action === 'list') return Response.json({ data });
    if (action === 'version') return Response.json({ post: versions.get(key(slug, version)).post });
    if (action === 'preview') return Response.json({ post: model.article(post, slug, true) });
    const queued = action === 'retry' || apply(command);
    if (queued) window.dispatchEvent(new Event('demo-publication'));
    return Response.json({ data, queued: queued || null });
  } catch (err) {
    return Response.json({ error: err.message }, { status: err.status || 400 });
  }
}
