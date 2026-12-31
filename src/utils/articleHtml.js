import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: true, linkify: true });

// Left in the text by the clipboard when an article is pasted from another program.
const PASTE_MARKERS = /(?:<p>\s*)?(?:<|&lt;)!--(?:Start|End)Fragment--(?:>|&gt;)(?:\s*<\/p>)?/g;

// The editor accepts HTML or Markdown. Only block tags mean the text is already
// HTML, so a single inline tag does not turn Markdown rendering off.
export function articleHtml(content = '') {
  // The page title is the only main heading, so headings inside the text start at h2.
  return toHtml(content.replace(PASTE_MARKERS, '')).replace(/<(\/?)h1\b/gi, '<$1h2');
}

function toHtml(content) {
  if (/<(?:p|h[1-6]|ul|ol|div|table|blockquote|section|figure)[\s>]/i.test(content)) return content;
  return markdown.render(content.replace(/\\[ \t]*(\r?\n)/g, '$1'))
    .replaceAll('<table>', '<div class="fade-mask-wrapper"><div class="table-container"><table>')
    .replaceAll('</table>', '</table></div></div>');
}
