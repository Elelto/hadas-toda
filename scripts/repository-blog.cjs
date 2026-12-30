const fs = require('fs');
const path = require('path');
const matter = require('gray-matter');
const MarkdownIt = require('markdown-it');

const markdownRenderer = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: false,
  breaks: false
});

function normalizeMarkdown(markdown = '') {
  return String(markdown).replace(/\\[ \t]*(\r?\n)/g, '$1');
}

function markdownToHtml(markdown = '') {
  const html = markdownRenderer.render(normalizeMarkdown(markdown));
  return html
    .replace(/<table>/g, '<div class="table-container"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<img\s+src="([^"]+)\.(jpg|jpeg|png)"([^>]*)>/gi, (match, path, ext, attrs) => {
      const isLocal = path.startsWith('/');
      if (!isLocal) return match;
      const webpPath = `${path}.webp`;
      const originalSrc = `${path}.${ext}`;
      return `<picture><source srcset="${webpPath}" type="image/webp"><img src="${originalSrc}"${attrs}></picture>`;
    });
}

function extractSlugFromFilename(fileName) {
  const match = fileName.match(/^\d{4}-\d{2}-\d{2}-(.+)\.md$/);

  if (match && match[1]) {
    return match[1];
  }

  return fileName.replace(/\.md$/, '');
}

function getAllBlogPosts() {
  const blogDir = path.join(__dirname, '..', 'src', 'content', 'blog');
  const fileNames = fs.readdirSync(blogDir);


  const allPostsData = fileNames
    .filter(fileName => fileName.endsWith('.md'))
    .map(fileName => {
      const slug = extractSlugFromFilename(fileName);
      const fullPath = path.join(blogDir, fileName);
      const fileContents = fs.readFileSync(fullPath, 'utf8');
      const matterResult = matter(fileContents);
      const rawDate = matterResult.data.date;

      return {
        title: matterResult.data.title,
        slug,
        date: new Date(rawDate).toISOString().slice(0, 10),
        excerpt: matterResult.data.excerpt || '',
        image: matterResult.data.image || '',
        categories: matterResult.data.categories || [],
        content: markdownToHtml(matterResult.content)
      };
    });

  return allPostsData;
}

module.exports = getAllBlogPosts;
