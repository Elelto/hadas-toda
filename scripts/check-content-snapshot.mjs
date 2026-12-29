// Offline only. Read a reviewed public-content snapshot from stdin, never credentials.
import { readFileSync, readdirSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { load, dump } from 'js-yaml';
import { processMarkdown } from '../src/utils/markdownProcessor.js';

const root = realpathSync('src/content');
const targets = {
  pages: ['home', 'about', 'services', 'contact', 'testimonials'],
  components: ['header', 'footer']
};
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);

export function compare(snapshot, output) {
  if (!isRecord(snapshot) || !Array.isArray(snapshot.blog) ||
      Object.keys(snapshot).sort().join() !== 'blog,components,pages') {
    throw Error('Expected pages, components and blog only');
  }
  const differences = [];
  const drafts = [];
  for (const [group, names] of Object.entries(targets)) {
    const documents = snapshot[group];
    if (!isRecord(documents) || !isDeepStrictEqual(Object.keys(documents).sort(), [...names].sort())) {
      throw Error('Incomplete or unexpected document set: ' + group);
    }
    for (const name of names) {
      const key = group + '/' + name;
      const remote = documents[name];
      // Explicit null indicates a missing document, for which the site uses YAML.
      if (remote === null) continue;
      if (!isRecord(remote)) throw Error('Invalid document: ' + key);
      const source = load(readFileSync(resolve(root, key + '.yml'), 'utf8'));
      if (!isDeepStrictEqual(source, remote)) {
        differences.push(key + ': changed');
        drafts.push([key, remote]);
      }
    }
  }

  // An empty collection uses the local blog. Otherwise it replaces the local list.
  if (snapshot.blog.length) {
    const articles = new Map();
    for (const file of readdirSync(resolve(root, 'blog')).filter(name => name.endsWith('.md'))) {
      const post = processMarkdown(readFileSync(resolve(root, 'blog', file), 'utf8'), file);
      if (articles.has(post.slug)) throw Error('Duplicate local slug');
      articles.set(post.slug, post);
    }
    const seen = new Set();
    for (const remote of snapshot.blog) {
      if (!isRecord(remote) || typeof remote.slug !== 'string' || !remote.slug || seen.has(remote.slug)) {
        throw Error('Invalid or repeated article slug');
      }
      seen.add(remote.slug);
      const article = articles.get(remote.slug);
      if (!article) {
        differences.push('blog: CMS-only article at index ' + (seen.size - 1));
        continue;
      }
      articles.delete(remote.slug);
      const fields = ['title', 'excerpt', 'categories', 'image', 'content', 'date'];
      const changed = fields.filter(field => !isDeepStrictEqual(article[field],
        field === 'date' ? remote.formattedDate || remote.date : remote[field]));
      if (changed.length) differences.push('blog/' + article.slug + ': ' + changed.join(', '));
    }
    for (const slug of articles.keys()) differences.push('blog/' + slug + ': repository only');
  }

  if (output && drafts.length) {
    const folder = resolve(realpathSync(dirname(resolve(output))), basename(resolve(output)));
    const project = realpathSync('.');
    if (folder === project || folder.startsWith(project + sep)) throw Error('Use a private folder outside the checkout');
    mkdirSync(folder, { mode: 0o700 }); // refuse to reuse a directory
    for (const [key, data] of drafts) {
      writeFileSync(resolve(folder, key.replace('/', '-') + '.yml'), dump(data, { noRefs: true }),
        { flag: 'wx', mode: 0o600 });
    }
  }
  return differences;
}

if (import.meta.main) {
  try {
    const differences = compare(JSON.parse(readFileSync(0, 'utf8')), process.argv[2]);
    console.log(differences.join('\n') || 'Public content matches repository fallbacks');
    if (differences.length) process.exitCode = 1;
  } catch {
    console.error('Check snapshot format, local content and optional new output directory.');
    process.exitCode = 2;
  }
}
