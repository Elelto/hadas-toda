/**
 * inject-seo-meta.js
 * 
 * מריץ לאחר vite build ו-prerender.
 * מחליף את meta tags הגנריים בכל HTML סטטי ב-dist
 * עם meta tags ייעודיים לכל דף — כך גוגלבוט רואה תוכן מדויק.
 */

const fs = require('fs');
const path = require('path');
const onlineConsultation = require('../src/data/onlineConsultation.json');

const DIST = path.join(__dirname, '../dist');
const BASE_URL = 'https://hadas-toda.co.il';

// הגדרת meta tags לכל דף
const PAGE_META = {
  '/': {
    title: 'קלינאית תקשורת בני ברק | הדס תודה M.A - טיפולי קול, גמגום, היגוי',
    description: 'הדס תודה - קלינאית תקשורת מוסמכת (M.A) בבני ברק. טיפול מקצועי בגמגום, צרידות, בעיות קול, היגוי ועיכוב שפתי לילדים ומבוגרים. התקשרו: 050-679-6209',
    keywords: 'קלינאית תקשורת, הדס תודה, בני ברק, גמגום, צרידות, היגוי, עיכוב שפתי, בעיות קול',
    canonical: BASE_URL + '/',
    ogTitle: 'קלינאית תקשורת בני ברק | הדס תודה',
    ogDescription: 'קלינאית תקשורת מוסמכת (M.A) בבני ברק - טיפול בגמגום, צרידות, היגוי ועיכוב שפתי לילדים ומבוגרים',
  },
  '/online-therapy': {
    title: 'קלינאית תקשורת אונליין | הדס תודה M.A - טיפול מרחוק בגמגום, קול והיגוי',
    description: onlineConsultation.description,
    keywords: 'קלינאית תקשורת אונליין, הדס תודה אונליין, טיפול גמגום אונליין, קלינאית תקשורת זום, טיפול קול מרחוק, טיפול בצרידות אונליין, טיפול שפה מרחוק, קלינאית תקשורת ישראל, קלינאית תקשורת מרחוק',
    canonical: BASE_URL + '/online-therapy',
    ogTitle: 'קלינאית תקשורת אונליין | הדס תודה M.A',
    ogDescription: onlineConsultation.description,
    // React renders the service and its visible FAQ once per page.
  },
  '/bnei-brak': {
    title: 'קלינאית תקשורת בני ברק | הדס תודה M.A - מומחית לקול, גמגום והיגוי',
    description: 'הדס תודה - קלינאית תקשורת מוסמכת (M.A) בבני ברק. מומחית לטיפול בגמגום, צרידות, בעיות קול, היגוי ועיכוב שפתי. קליניקה בשיכון ג\' בני ברק. 050-679-6209',
    keywords: 'קלינאית תקשורת בני ברק, הדס תודה בני ברק, גמגום בני ברק, צרידות בני ברק, היגוי בני ברק, קלינאית תקשורת שיכון ג',
    canonical: BASE_URL + '/bnei-brak',
    ogTitle: 'קלינאית תקשורת בני ברק | הדס תודה M.A',
    ogDescription: 'קלינאית תקשורת מוסמכת בבני ברק - הדס תודה M.A. טיפול בגמגום, צרידות, היגוי ועיכוב שפתי בשיכון ג\'',
  },
  '/services': {
    title: 'שירותי קלינאות תקשורת | הדס תודה M.A - גמגום, קול, היגוי, תפקודי פה',
    description: 'שירותי קלינאות תקשורת מקצועיים עם הדס תודה M.A: טיפול בגמגום, צרידות וקול, שיבושי היגוי, תפקודי פה, עיכוב שפתי ומובנות דיבור. בני ברק ואונליין.',
    keywords: 'קלינאות תקשורת, טיפול גמגום, שיקום קולי, צרידות, היגוי, עיכוב שפתי, תפקודי פה, מובנות דיבור',
    canonical: BASE_URL + '/services',
    ogTitle: 'שירותי קלינאות תקשורת | הדס תודה M.A',
    ogDescription: 'טיפול מקצועי בגמגום, צרידות, היגוי, עיכוב שפתי ותפקודי פה - קלינאות תקשורת בבני ברק ואונליין',
  },
  '/about': {
    title: 'אודות הדס תודה | קלינאית תקשורת מוסמכת M.A - בני ברק',
    description: 'הדס תודה - קלינאית תקשורת מוסמכת (M.A) עם ניסיון עשיר בטיפול בגמגום, צרידות, היגוי ועיכוב שפתי. מחויבת לטיפול אישי, מקצועי וחם לכל מטופל.',
    keywords: 'הדס תודה, קלינאית תקשורת, M.A, בני ברק, אודות, ניסיון מקצועי',
    canonical: BASE_URL + '/about',
    ogTitle: 'אודות הדס תודה | קלינאית תקשורת M.A',
    ogDescription: 'קלינאית תקשורת מוסמכת (M.A) עם ניסיון עשיר בטיפול בגמגום, צרידות, היגוי ועיכוב שפתי בבני ברק',
  },
  '/contact': {
    title: 'צרו קשר | הדס תודה - קלינאית תקשורת בני ברק | 050-679-6209',
    description: 'צרו קשר עם הדס תודה, קלינאית תקשורת מוסמכת בבני ברק. טלפון: 050-679-6209 | ווטסאפ | אימייל. קליניקה בשיכון ג\', בני ברק.',
    keywords: 'קשר הדס תודה, קלינאית תקשורת בני ברק טלפון, 050-679-6209',
    canonical: BASE_URL + '/contact',
    ogTitle: 'צרו קשר | הדס תודה - קלינאית תקשורת',
    ogDescription: 'צרו קשר עם הדס תודה - קלינאית תקשורת בבני ברק. טל: 050-679-6209',
  },
  '/blog': {
    title: 'בלוג קלינאות תקשורת | הדס תודה - מאמרים וטיפים מקצועיים',
    description: 'מאמרים וטיפים מקצועיים בתחום קלינאות התקשורת: גמגום, צרידות, עיכוב שפתי, היגוי ובעיות קול - מאת הדס תודה, קלינאית תקשורת מוסמכת M.A.',
    keywords: 'בלוג קלינאות תקשורת, מאמרים גמגום, טיפים צרידות, עיכוב שפתי ילדים, הדס תודה',
    canonical: BASE_URL + '/blog',
    ogTitle: 'בלוג קלינאות תקשורת | הדס תודה M.A',
    ogDescription: 'מאמרים מקצועיים בקלינאות תקשורת: גמגום, צרידות, עיכוב שפתי והיגוי',
  },
  '/testimonials': {
    title: 'המלצות מטופלים | הדס תודה - קלינאית תקשורת בני ברק',
    description: 'המלצות אמיתיות מהמטופלים של הדס תודה, קלינאית תקשורת מוסמכת בבני ברק. קראו על חוויות הטיפול בגמגום, צרידות, היגוי ועוד.',
    keywords: 'המלצות קלינאית תקשורת, ביקורות הדס תודה, חוויות מטופלים, קלינאות תקשורת בני ברק',
    canonical: BASE_URL + '/testimonials',
    ogTitle: 'המלצות מטופלים | הדס תודה קלינאית תקשורת',
    ogDescription: 'המלצות אמיתיות מהמטופלים של הדס תודה - קלינאית תקשורת מוסמכת בבני ברק',
  },
};

// טעינת בלוגים דינמית
function loadBlogMeta() {
  const { posts } = require('../.blog-build/snapshot.json');
  posts.forEach(data => {
    const { slug } = data;
    const route = `/blog/${slug}`;

    const title = data.title ? `${data.title} | הדס תודה` : 'בלוג קלינאות תקשורת | הדס תודה';
    const description = data.excerpt || data.title;
    const keywords = data.categories ? data.categories.join(', ') : 'קלינאות תקשורת, הדס תודה';
    const ogImage = data.image ? new URL(data.image, BASE_URL).href : `${BASE_URL}/images/logo.png`;

    PAGE_META[route] = {
      title,
      description,
      keywords,
      canonical: `${BASE_URL}${route}`,
      ogTitle: title,
      ogDescription: description,
      ogImage: ogImage
    };
  });
}
loadBlogMeta();

// Netlify מגיש כל דף prerendered בכתובת עם לוכסן סופי (301 מ-/route אל /route/),
// לכן ה-canonical חייב להתאים לכתובת הסופית — אחרת גוגל רואה לולאת הפניות.
Object.values(PAGE_META).forEach(meta => {
  if (meta.canonical && !meta.canonical.endsWith('/')) meta.canonical += '/';
});

// Titles and descriptions may include quotes or ampersands from article front matter.
function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function injectMetaToFile(filePath, meta) {
  let html = fs.readFileSync(filePath, 'utf8');
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  if (!heading.replace(/<[^>]+>|&nbsp;|&#160;/gi, '').trim()) {
    throw new Error(`Prerender produced an empty page heading in ${filePath}`);
  }

  // החלפת title
  html = html.replace(
    /<title>[^<]*<\/title>/,
    () => `<title>${escapeHtml(meta.title)}</title>`
  );

  // החלפת description
  html = html.replace(
    /<meta name="description" content="[^"]*">/,
    () => `<meta name="description" content="${escapeHtml(meta.description)}">`
  );

  // החלפת keywords
  if (meta.keywords) {
    html = html.replace(
      /<meta name="keywords" content="[^"]*">/,
      () => `<meta name="keywords" content="${escapeHtml(meta.keywords)}">`
    );
  }

  // החלפת canonical
  html = html.replace(
    /<link rel="canonical" href="[^"]*">/,
    () => `<link rel="canonical" href="${escapeHtml(meta.canonical)}">`
  );

  // החלפת OG title
  html = html.replace(
    /<meta property="og:title" content="[^"]*">/,
    () => `<meta property="og:title" content="${escapeHtml(meta.ogTitle)}">`
  );

  // החלפת OG description
  html = html.replace(
    /<meta property="og:description" content="[^"]*">/,
    () => `<meta property="og:description" content="${escapeHtml(meta.ogDescription)}">`
  );

  // החלפת OG URL
  html = html.replace(
    /<meta property="og:url" content="[^"]*">/,
    () => `<meta property="og:url" content="${escapeHtml(meta.canonical)}">`
  );

  // החלפת Twitter title
  html = html.replace(
    /<meta name="twitter:title" content="[^"]*">/,
    () => `<meta name="twitter:title" content="${escapeHtml(meta.ogTitle)}">`
  );

  // החלפת Twitter description
  html = html.replace(
    /<meta name="twitter:description" content="[^"]*">/,
    () => `<meta name="twitter:description" content="${escapeHtml(meta.ogDescription)}">`
  );

  // החלפת תמונות (אם הוגדר)
  if (meta.ogImage) {
    html = html.replace(
      /<meta property="og:image" content="[^"]*">/,
      () => `<meta property="og:image" content="${escapeHtml(meta.ogImage)}">`
    );
    html = html.replace(
      /<meta name="twitter:image" content="[^"]*">/,
      () => `<meta name="twitter:image" content="${escapeHtml(meta.ogImage)}">`
    );
  }

  fs.writeFileSync(filePath, html, 'utf8');
  console.log(`✅ Injected SEO meta: ${filePath}`);
}

// עבור כל דף ב-PAGE_META
Object.entries(PAGE_META).forEach(([route, meta]) => {
  const dirName = route === '/' ? '' : route.slice(1);
  const filePath = path.join(DIST, dirName, 'index.html');

  if (fs.existsSync(filePath)) {
    injectMetaToFile(filePath, meta);
  } else {
    throw new Error(`Missing prerendered page: ${filePath}`);
  }
});

console.log('\n🎉 SEO meta injection complete!');
