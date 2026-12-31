// Builds the site once, when the signed-in editor asks for it.
// BUILD_HOOK_URL is kept only in Netlify. Never write that address here: the repository is public.
import { readVersion } from '../../scripts/content-version.mjs';
import { publish } from '../../scripts/publish-request.mjs';

export default async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  try {
    const { status, ...result } = await publish({
      token: request.headers.get('authorization')?.replace(/^Bearer /, ''),
      hook: process.env.BUILD_HOOK_URL,
      site: process.env.URL,
      readVersion
    });
    return Response.json(result, { status });
  } catch (error) {
    console.error('Publish failed:', error.name);
    return Response.json({ error: 'failed' }, { status: 500 });
  }
};
