import React, { useLayoutEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import GoogleAnalytics from './GoogleAnalytics';
import { releaseInitialContent } from './InitialContent';
import pageMeta from '../data/pageMeta.json';
import { pageSchema, SITE } from '../utils/schema';

// Main pages take their title and description from pageMeta.json. Articles and
// landing pages pass their own. `faqs` and `services` describe what the page shows.
const SEOHead = ({ canonicalUrl, ogImage = '/images/logo.png', article, faqs, services, noindex = false, ...own }) => {
  useLayoutEffect(releaseInitialContent, []);
  const meta = { ...own, ...pageMeta[canonicalUrl] };
  const title = meta.title.includes('הדס תודה') ? meta.title : `${meta.title} | הדס תודה, קלינאית תקשורת`;
  // Netlify serves each prerendered page at /route/ (301 from /route),
  // so the canonical must carry the trailing slash to match the final URL.
  const canonical = canonicalUrl && SITE + canonicalUrl.replace(/\/?$/, '/');
  const image = new URL(ogImage, SITE).href;
  const schema = canonical && pageSchema({ ...meta, title, url: canonical, faqs, services, article: article && { ...article, image } });

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={meta.description} />
        <meta name="author" content="הדס תודה" />
        {canonical && <link rel="canonical" href={canonical} />}
        {noindex && <meta name="robots" content="noindex, nofollow" />}

        <meta property="og:title" content={title} />
        <meta property="og:description" content={meta.description} />
        <meta property="og:type" content={article ? 'article' : 'website'} />
        {canonical && <meta property="og:url" content={canonical} />}
        <meta property="og:image" content={image} />
        <meta property="og:site_name" content="הדס תודה - קלינאית תקשורת" />
        <meta property="og:locale" content="he_IL" />
        <meta name="twitter:card" content="summary_large_image" />
      </Helmet>
      {/* Kept in the page body so that navigation removes it with the page. */}
      {schema && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }} />}
      <GoogleAnalytics />
    </>
  );
};

export default SEOHead;
