import { build } from 'esbuild';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const out = '.blog-beta';
const files = ['index.html', 'demo.js', 'demo.css', '_headers', 'robots.txt'];
await mkdir(out, { recursive: true });
if ((await readdir(out)).some(name => !files.includes(name))) throw Error('Unexpected beta output file');
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
await build({
  entryPoints: ['tests/blog-beta/demo.jsx'], outfile: out + '/demo.js',
  bundle: true, minify: true, legalComments: 'inline',
  inject: [resolve('tests/blog-beta/transport.mjs')],
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{
    name: 'omit-real-selection',
    setup(build) {
      build.onLoad({ filter: /initial-selection\.json$/ }, () => ({ contents: '{"removed":[]}', loader: 'json' }));
    }
  }]
});
const html = await readFile('tests/blog-beta/index.html', 'utf8');
await writeFile(out + '/index.html', html.replace('CSP_POLICY', csp));
await writeFile(out + '/_headers', '/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: ' + csp + "; frame-ancestors 'none'\n");
await writeFile(out + '/robots.txt', 'User-agent: *\nDisallow: /\n');
