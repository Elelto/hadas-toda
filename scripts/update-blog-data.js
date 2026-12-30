const fs = require('node:fs');
const path = require('node:path');
const { buildSnapshot } = require('./blog-source.cjs');

async function prepare() {
  const output = path.join(__dirname, '../.blog-build');
  fs.mkdirSync(output, { recursive: true });
  const file = path.join(output, 'snapshot.json');
  fs.rmSync(file, { force: true });
  const snapshot = await buildSnapshot(process.env);
  fs.writeFileSync(file, JSON.stringify(snapshot));
  console.log('Prepared blog:', snapshot.source, snapshot.revision, snapshot.posts.length, 'posts');
}

prepare().catch(() => {
  console.error('Cannot prepare a complete, validated blog. Check source, credentials, catalog and versions.');
  process.exitCode = 1;
});
