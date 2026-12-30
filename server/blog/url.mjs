// One HTTPS Cloud Run service. Never accept a destination from a browser request.
export function publisherUrl(origin, path) {
  if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app$/.test(origin)) throw new Error('Invalid service origin');
  return origin + path;
}
