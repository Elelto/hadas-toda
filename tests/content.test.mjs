import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COMPONENTS, PAGES, cleanPost, readFirestore, readRepository } from '../scripts/content-source.mjs';
import { articleHtml } from '../src/utils/articleHtml.js';
import { pageSchema, SITE } from '../src/utils/schema.js';
import { phoneError } from '../src/utils/phone.js';

const text = stringValue => ({ stringValue });
const article = slug => ({
  name: 'x/blog/' + slug,
  updateTime: '2026-01-02T00:00:00Z',
  fields: { slug: text(slug), title: text('כותרת'), date: text('2026-01-02'), content: text('<p>תוכן</p>') }
});
const menu = { menu_items: { arrayValue: { values: [{ mapValue: { fields: { path: text('/') } } }] } } };

// A complete fake of the Firestore answers. Each test breaks one of them.
function fake(change = () => undefined) {
  return async url => {
    const answer = change(url) ?? (
      url.includes(':runAggregationQuery') ? [{ result: { aggregateFields: { total: { integerValue: '2' } } } }]
        : url.includes('/blog?') ? { documents: [article(url.includes('pageToken=next') ? 'b' : 'a')],
          ...(!url.includes('pageToken=next') && { nextPageToken: 'next' }) }
          : { name: url, updateTime: '2026-01-01T00:00:00Z', fields: url.includes('/header') ? menu : { title: text('x') } });
    return answer instanceof Response ? answer : Response.json(answer);
  };
}

test('reads every page, component and article page by page', async () => {
  const { pages, components, posts } = await readFirestore('demo', fake());
  assert.deepEqual([Object.keys(pages), Object.keys(components)], [PAGES, COMPONENTS]);
  assert.deepEqual(posts.map(post => post.slug), ['a', 'b']);
  assert.deepEqual(components.header.menu_items, [{ path: '/' }]);
});

const failures = {
  'a server error': url => url.includes('pages/about') && new Response('', { status: 500 }),
  'a missing page': url => url.includes('pages/home') && new Response('', { status: 404 }),
  'an empty page': url => url.includes('pages/home') && {},
  'an empty menu': url => url.includes('/header') && { fields: { menu_items: { arrayValue: {} } } },
  'a partial article list': url => url.includes('/blog?') && { documents: [article('a')] },
  'an empty article list': url => url.includes('/blog?') && {},
  'an article without content': url => url.includes('pageToken=next') &&
    { documents: [{ ...article('b'), fields: { ...article('b').fields, content: text('') } }] }
};
for (const [name, change] of Object.entries(failures)) {
  test('stops the build on ' + name, () => assert.rejects(readFirestore('demo', fake(url => change(url) || undefined))));
}
test('stops the build without a project', () => assert.rejects(readFirestore(undefined, fake())));

test('the repository copy is valid', async () => assert.ok((await readRepository()).posts.length > 0));
test('an article must match its address', () => assert.throws(() => cleanPost({ slug: 'a' }, 'b')));

test('Markdown renders even with an inline tag, and HTML is kept', () => {
  assert.match(articleHtml('# כותרת\n\nטקסט **מודגש** ו<strong>עוד</strong>'), /<h2>כותרת<\/h2>[\s\S]*<strong>מודגש<\/strong>/);
  assert.equal(articleHtml('<h1 id="a">א</h1><p>**x**</p>'), '<h2 id="a">א</h2><p>**x**</p>');
});

test('clipboard markers are not shown to readers', () => {
  assert.equal(articleHtml('<p>&lt;!--StartFragment--&gt;</p><p>א</p>&lt;!--EndFragment--&gt;'), '<p>א</p>');
  assert.equal(articleHtml('<!--StartFragment-->\n\nא').trim(), '<p>א</p>');
});

test('phone numbers', () => {
  for (const valid of ['050-679-6209', '03-1234567', '+972 50-679-6209', '+1 (202) 555-0123', '+44 20 7946 0958']) {
    assert.equal(phoneError(valid), '', valid);
  }
  for (const invalid of ['', '12345', '050-123', '+972 50', '2025550123', 'abc']) assert.ok(phoneError(invalid), invalid);
});

test('an article names its author, its publisher and its place in the site', () => {
  const url = SITE + '/blog/a/';
  const graph = pageSchema({ url, title: 'כותרת | הדס תודה', description: 'תיאור', article: { title: 'כותרת', date: '2026-01-02', sections: [] } })['@graph'];
  const find = type => graph.find(item => item['@type'] === type);
  const article = find('BlogPosting');
  assert.equal(find('Person')['@id'], article.author['@id']);
  assert.deepEqual([article.headline, article.datePublished, 'articleSection' in article], ['כותרת', '2026-01-02', false]);
  assert.deepEqual(find('BreadcrumbList').itemListElement.map(item => item.item), [SITE + '/', SITE + '/blog/', url]);
  assert.equal(find('FAQPage'), undefined);
});
