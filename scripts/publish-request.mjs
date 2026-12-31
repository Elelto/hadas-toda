// The work behind the "publish" button of the editor (netlify/functions/publish.mjs).
import { createPublicKey, verify } from 'node:crypto';

const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const timeout = () => ({ signal: AbortSignal.timeout(6000) });

// Accepts only a current sign-in to this Firebase project, signed by Google.
export async function signedIn(token, project, { send = fetch, now = Date.now() } = {}) {
  try {
    const [head, body, signature] = token.split('.');
    const read = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    const { alg, kid } = read(head);
    const { aud, iss, sub, exp } = read(body);
    if (alg !== 'RS256' || aud !== project || iss !== 'https://securetoken.google.com/' + project) return false;
    if (!sub || !(exp * 1000 > now)) return false;
    const { keys } = await (await send(KEYS, timeout())).json();
    const key = keys.find(item => item.kid === kid);
    return Boolean(key) && verify('RSA-SHA256', Buffer.from(`${head}.${body}`),
      createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

export async function publish({ token, hook, site, readVersion, check = signedIn, send = fetch }) {
  const response = await send(`${site}/content-version.json?t=${Date.now()}`, timeout());
  if (!response.ok) return { status: 502, error: 'version' };
  const { project, version } = await response.json();
  if (!project || !version) return { status: 502, error: 'version' };
  if (!token || !await check(token, project, { send })) return { status: 401, error: 'sign-in' };
  if (!hook) return { status: 503, error: 'not configured' };
  // Every production deploy costs credits, so the same content is not built twice.
  if (await readVersion(project) === version) return { status: 200, state: 'up to date' };
  const answer = await send(hook, { method: 'POST', body: '{}', ...timeout() });
  return answer.ok ? { status: 200, state: 'building', before: version } : { status: 502, error: 'build' };
}
