import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { handle } from './handler.mjs';
import store from './store.cjs';

const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function serve(request, env, connect, send = fetch) {
  try {
    const path = new URL(request.url).pathname;
    if (path === '/editor') return await handle(request, key => env[key], connect, send);
    if (path !== '/snapshot' || request.method !== 'GET') return reply(404, { error: 'unknown' });
    const token = env.BLOG_SNAPSHOT_TOKEN;
    if (!token || token.length < 32) return reply(503, { error: 'unavailable' });
    const expected = Buffer.from('Bearer ' + token);
    const given = Buffer.from(request.headers.get('authorization') || '');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return reply(401, { error: 'unauthorized' });
    const { revision, posts } = await store.readSnapshot(connect().db);
    return reply(200, { revision, count: posts.length, posts });
  } catch {
    return reply(503, { error: 'unavailable' });
  }
}

export function publisher(env, connect) {
  return createServer(async (req, res) => {
    try {
      let length = 0;
      const chunks = [];
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 2000000) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const request = new Request('http://localhost' + req.url, {
        method: req.method, headers: { authorization: req.headers.authorization || '' },
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined
      });
      const result = await serve(request, env, connect);
      res.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text());
    } catch {
      res.writeHead(503).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const projectId = process.env.BLOG_PROJECT_ID;
  if (projectId !== 'hadas-toda' && !/^demo-[a-z0-9-]+$/.test(projectId || '')) {
    throw new Error('Unexpected publisher project');
  }
  const app = initializeApp({ projectId, credential: applicationDefault() });
  publisher(process.env, () => ({
    db: getFirestore(app), verify: token => getAuth(app).verifyIdToken(token, true)
  })).listen(Number(process.env.PORT || 8080));
}
