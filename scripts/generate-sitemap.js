const fs = require('fs');
const path = require('path');

const DOMAIN = 'https://hadas-toda.co.il';

console.log('🗺️  Generating sitemap...');

// Define static pages with their priorities and changefreq
const staticPages = [
    { url: '/', priority: '1.0', changefreq: 'weekly' },
    { url: '/bnei-brak', priority: '0.9', changefreq: 'monthly' },
    { url: '/online-therapy', priority: '0.9', changefreq: 'monthly' },
    { url: '/services', priority: '0.9', changefreq: 'monthly' },
    { url: '/blog', priority: '0.8', changefreq: 'weekly' },
    { url: '/about', priority: '0.8', changefreq: 'monthly' },
    { url: '/contact', priority: '0.8', changefreq: 'monthly' },
    { url: '/testimonials', priority: '0.7', changefreq: 'monthly' },
];

function generateSitemap() {
    const { posts } = require('../.blog-build/snapshot.json');
    const today = new Date().toISOString().split('T')[0];

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;

    // Add static pages (trailing slash — Netlify 301s /route to /route/)
    staticPages.forEach(page => {
        const loc = page.url === '/' ? `${DOMAIN}/` : `${DOMAIN}${page.url}/`;
        xml += `
  <url>
    <loc>${loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`;
    });

    // Add blog posts
    posts.forEach(post => {
        // Format date to ISO format YYYY-MM-DD
        let lastmod = today;
        try {
            if (post.date) {
                lastmod = new Date(post.date).toISOString().split('T')[0];
            }
        } catch (e) {
            console.warn(`Invalid date for post ${post.slug}`);
        }

        xml += `
  <url>
    <loc>${DOMAIN}/blog/${post.slug}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`;
    });

    xml += `
</urlset>`;

    const outputPath = path.join(__dirname, '../public/sitemap.xml');
    fs.writeFileSync(outputPath, xml);
    console.log(`✅ Sitemap generated with ${staticPages.length} pages and ${posts.length} blog posts.`);
}

generateSitemap();
