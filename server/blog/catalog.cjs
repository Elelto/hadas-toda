const sanitize = require('sanitize-html');
const markdown = require('markdown-it')({ html: false, breaks: true });

class BlogError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function check(condition, code = 'invalid-article') {
  if (!condition) throw new BlogError(400, code);
}
const positive = n => Number.isSafeInteger(n) && n > 0;
// Keep intentionally removed addresses reserved without retaining the article bodies.
const removed = new Set(require('./initial-selection.json').removed.map(file => file.slice(11, -3)));
const validSlug = s => !removed.has(s) && typeof s === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length <= 128;
const plain = (s, length) => typeof s === 'string' && s.length <= length && !/[<>\u0000]/.test(s);

// Allow-list only fields intended for readers. Neither admin metadata nor raw HTML
// from an older import may pass straight through to the public bundle.
function article(input, slug, draft = false) {
  check(validSlug(slug) && input?.slug === slug, 'invalid-slug');
  const { title, date, excerpt = '', image = '', categories = [], content } = input;
  check(plain(title, 250) && title.trim() && plain(excerpt, 1500));
  check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date));
  check(Array.isArray(categories) && categories.length <= 25 && categories.every(v => plain(v, 60) && v.trim()));
  if (typeof image === 'string' && image.startsWith('data:')) {
    // Keep even the largest allowed article and its cover below the document limit.
    check(image.length <= 350000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image));
    const bytes = Buffer.from(image.split(',')[1], 'base64');
    check(bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
      bytes.at(-2) === 255 && bytes.at(-1) === 217, 'invalid-cover');
  } else {
    check(plain(image, 3000) && (!image || /^(?:\/(?!\/)|https:\/\/)[^\s\\"]+$/i.test(image)));
    if (image) check(URL.canParse(image, 'https://hadas-toda.co.il'), 'invalid-article');
  }
  check(typeof content === 'string' && Buffer.byteLength(content) <= 450000);
  const html = sanitize(/<[a-z][^>]*>/i.test(content) ? content : markdown.render(content), {
    allowedTags: [...sanitize.defaults.allowedTags, 'img', 'picture', 'source'],
    allowedAttributes: {
      a: ['href', 'title'], img: ['src', 'alt', 'width', 'height', 'loading'],
      source: ['srcset', 'type'], td: ['colspan', 'rowspan'], th: ['scope', 'colspan', 'rowspan']
    },
    allowedClasses: { div: ['table-container'] },
    allowedSchemes: ['https', 'http', 'mailto', 'tel'],
    allowProtocolRelative: false
  });
  check(Buffer.byteLength(html) <= 450000);
  check(draft || sanitize(html, { allowedTags: [] }).replace(/&nbsp;|\s/g, ''), 'empty-article');
  return { slug, title: title.trim(), date, excerpt: excerpt.trim(), image, categories, content: html };
}

// A missing catalog is never an empty blog. Every published version is addressed
// explicitly, so missing documents and incomplete reads fail the entire release.
function catalog(data) {
  const valid = data?.schema === 1 && positive(data.revision) && Array.isArray(data.entries) &&
    data.count === data.entries.length && new Set(data.entries.map(e => e?.slug)).size === data.count &&
    data.entries.every(e => validSlug(e?.slug) && positive(e.change) && positive(e.latest) &&
      plain(e.title, 250) && e.title.trim() && [null, 'deleted', 'archived'].includes(e.hidden) &&
      (e.published === null || (e.hidden === null && positive(e.published) && e.published <= e.latest)));
  if (!valid) throw new BlogError(503, 'invalid-catalog');
  return data;
}

function changeArticle(data, command) {
  const { action, slug, expected, post } = command;
  check(validSlug(slug), 'invalid-slug');
  const before = catalog(data);
  const current = before.entries.find(e => e.slug === slug);
  if (expected !== (current?.change ?? 0)) throw new BlogError(409, 'conflict');
  const next = current ? { ...current } : { slug, change: 0, latest: 0, published: null, hidden: null };
  let version;
  if (action === 'draft' || action === 'publish') {
    check(!next.hidden, 'restore-required');
    version = article(post, slug, action === 'draft');
    next.title = version.title;
    next.latest++;
    if (action === 'publish') next.published = next.latest;
  } else if (action === 'restore') {
    check(next.hidden, 'not-hidden');
    next.hidden = null; // Never republishes automatically.
  } else {
    check(current && !next.hidden && ['archive', 'delete'].includes(action), 'invalid-action');
    next.hidden = action === 'delete' ? 'deleted' : 'archived';
    next.published = null;
  }
  next.change++;
  const rebuild = next.published !== (current?.published ?? null);
  const entries = current ? before.entries.map(e => e === current ? next : e) : [...before.entries, next];
  const updated = catalog({ schema: 1, count: entries.length, entries, revision: before.revision + Number(rebuild) });
  return { updated, next, version, rebuild };
}

function publicSnapshot(data, versions) {
  const { entries, revision } = catalog(data);
  const visible = entries.filter(e => e.published !== null);
  check(versions.length === visible.length, 'incomplete-release');
  const posts = visible.map(({ slug, published }, i) => {
    const saved = versions[i];
    check(saved?.version === published, 'missing-version');
    const post = article(saved.post, slug);
    const formattedDate = new Intl.DateTimeFormat('he-IL', { dateStyle: 'long', timeZone: 'UTC' })
      .format(new Date(post.date));
    return { ...post, id: slug, formattedDate };
  });
  posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return { revision, posts };
}

module.exports = { article, catalog, changeArticle, publicSnapshot, BlogError };
