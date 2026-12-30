const fs = require('node:fs');
const path = require('node:path');
const { buildSnapshot } = require('./blog-source.cjs');

async function prepare() {
  const output = path.join(__dirname, '../.blog-build');
  fs.mkdirSync(output, { recursive: true });
  const file = path.join(output, 'snapshot.json');
  fs.rmSync(file, { force: true });
  const snapshot = await buildSnapshot(process.env);
  // Only a cover belonging to a selected public version may leave Firestore.
  const covers = path.join(output, 'covers');
  fs.rmSync(covers, { recursive: true, force: true });
  fs.mkdirSync(covers);
  for (const post of snapshot.posts) {
    if (!post.image.startsWith('data:image/jpeg;base64,')) continue;
    const name = post.slug + '-' + snapshot.revision + '.jpg';
    const bytes = Buffer.from(post.image.split(',')[1], 'base64');
    fs.writeFileSync(path.join(covers, name), bytes);
    post.image = '/blog-covers/' + name;
  }
  fs.writeFileSync(file, JSON.stringify(snapshot));
  console.log('Prepared blog:', snapshot.source, snapshot.revision, snapshot.posts.length, 'posts');
}

prepare().catch(() => {
  console.error('Cannot prepare a complete, validated blog. Check source, credentials, catalog and versions.');
  process.exitCode = 1;
});
