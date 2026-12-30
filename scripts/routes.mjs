import { readFile } from 'node:fs/promises';

export const PAGES = ['/', '/online-therapy/', '/bnei-brak/', '/services/', '/about/', '/contact/', '/blog/', '/testimonials/'];
export const LANDING_PAGES = ['gimgum', 'kol', 'higuy', 'peh']
  .flatMap(topic => ['a', 'b', 'c'].map(variant => `/landing/${topic}/variant-${variant}/`));
// Working screens that need the application but must stay out of search results.
export const SHELL_ROUTES = ['/admin/', '/dashboard/', '/ai-assessment/'];

export async function readPosts() {
  return JSON.parse(await readFile('.content-build/posts.json', 'utf8'));
}

export async function publicRoutes() {
  return [...PAGES, ...(await readPosts()).map(post => `/blog/${post.slug}/`), ...LANDING_PAGES];
}
