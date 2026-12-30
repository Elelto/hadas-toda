import store from '../../server/blog/store.cjs';
import model from '../../server/blog/catalog.cjs';

const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' }
});

// A hook acknowledgement means queued, never that a new build is live.
async function queueBuild(hook, send) {
  try {
    if (!/^https:\/\/api\.netlify\.com\/build_hooks\/[a-zA-Z0-9_-]+$/.test(hook)) return false;
    const result = await send(hook, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000) });
    return result.ok;
  } catch {
    return false;
  }
}

export async function handle(request, env, connect = store.connect, send = fetch) {
  if (request.method !== 'POST') return reply({ error: 'method' }, 405);
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return reply({ error: 'unauthorized' }, 401);
  try {
    const { verify, db } = connect(env('BLOG_EDITOR_CREDENTIALS'));
    const identity = await verify(token).catch(() => null);
    if (!identity) return reply({ error: 'unauthorized' }, 401);
    const allowed = (env('BLOG_EDITOR_UIDS') || '').split(',').map(v => v.trim()).filter(Boolean);
    if (!allowed.includes(identity.uid)) return reply({ error: 'forbidden' }, 403);
    const command = await request.json().catch(() => null);
    if (!command?.action) return reply({ error: 'invalid-request' }, 400);
    if (command.action === 'list') return reply({ data: await store.readCatalog(db) });
    if (command.action === 'version') return reply({ post: await store.readVersion(db, command) });
    if (command.action === 'preview') {
      return reply({ post: model.article(command.post, command.slug, true) });
    }
    const { data, rebuild } = command.action === 'retry'
      ? { data: await store.readCatalog(db), rebuild: true }
      : await store.save(db, command);
    const queued = rebuild ? await queueBuild(env('BLOG_BUILD_HOOK'), send) : null;
    return reply({ data, queued });
  } catch (err) {
    if (err instanceof model.BlogError) return reply({ error: err.message }, err.status);
    return reply({ error: 'unavailable' }, 503);
  }
}

export default async request => handle(request, key => Netlify.env.get(key));
