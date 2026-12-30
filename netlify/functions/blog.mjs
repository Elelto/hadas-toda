import { publisherUrl } from '../../server/blog/url.mjs';

const headers = { 'Cache-Control': 'private, no-store', 'Content-Type': 'application/json' };
const fail = (status, error) => Response.json({ error }, { status, headers });

// This deploy has no Firebase Admin dependency, write key, hook or UID list.
export async function forward(request, get, send = fetch) {
  if (request.method !== 'POST') return fail(405, 'method');
  const authorization = request.headers.get('authorization');
  if (!/^Bearer \S+$/.test(authorization || '')) return fail(401, 'unauthorized');
  try {
    const url = publisherUrl(get('BLOG_SERVICE_ORIGIN'), '/editor');
    const body = await request.arrayBuffer();
    if (body.byteLength > 2000000) return fail(413, 'too-large');
    const response = await send(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25000),
      headers: { authorization, 'content-type': 'application/json' }, body
    });
    if (!response.headers.get('content-type')?.startsWith('application/json')) return fail(503, 'unavailable');
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return fail(503, 'unavailable');
  }
}

export default request => forward(request, key => Netlify.env.get(key));
