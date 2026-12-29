import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare } from './check-content-snapshot.mjs';

const fallback = {
  pages: { home: null, contact: null, services: null, testimonials: null, about: null },
  components: { header: null, footer: null },
  blog: []
};

test('missing CMS documents and empty collection use local fallbacks', () => {
  assert.deepEqual(compare(fallback), []);
  assert.throws(() => compare({ ...fallback, components: {} }));
  assert.throws(() => compare({ ...fallback, users: [] }));
});

test('report differences without logging content or overwriting files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'content-test-'));
  try {
    const output = join(dir, 'draft');
    const sample = { ...fallback, pages: { ...fallback.pages, contact: { title: 'דוגמה' } } };
    assert.deepEqual(compare(sample, output), ['pages/contact: changed']);
    assert.match(readFileSync(join(output, 'pages-contact.yml'), 'utf8'), /דוגמה/);
    assert.throws(() => compare(sample, output));
    assert.throws(() => compare(sample, 'new-drafts'));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test('compare blog collection in both directions', () => {
  const results = compare({ ...fallback, blog: [{ slug: 'test-only' }, { slug: 'bilingual-language-development' }] });
  assert.ok(results.some(message => message.includes('CMS-only')));
  assert.ok(results.some(message => message.includes('repository only')));
  assert.ok(results.some(message => message.includes('bilingual-language-development: title')));
});
