import React, { useLayoutEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import GoogleAnalytics from './GoogleAnalytics';
import { releaseInitialContent } from './InitialContent';
import { Schema } from './StructuredData';
import pageMeta from '../data/pageMeta.json';

const SEOHead = ({
  title,
  description,
  keywords,
  canonicalUrl,
  ogImage,
  ogType = 'website',
  structuredData,
  noindex = false
}) => {
  useLayoutEffect(releaseInitialContent, []);
  const siteUrl = 'https://hadas-toda.co.il';
  const defaultImage = `${siteUrl}/images/logo.png`;

  // Main pages take their texts from pageMeta.json, so the static HTML and the
  // running application always show the same title and description.
  const meta = {
    title: title ? `${title} | הדס תודה - קלינאית תקשורת` : 'הדס תודה | קלינאית תקשורת מוסמכת',
    description,
    keywords,
    ...pageMeta[canonicalUrl]
  };
  const { ogTitle = meta.title, ogDescription = meta.description } = meta;
  // Netlify serves each prerendered page at /route/ (301 from /route),
  // so the canonical must carry the trailing slash to match the final URL.
  const canonical = canonicalUrl && siteUrl + canonicalUrl.replace(/\/?$/, '/');
  const imageUrl = ogImage ? new URL(ogImage, siteUrl).href : defaultImage;

  return (
    <>
      <Helmet>
        {/* Basic Meta Tags */}
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        {meta.keywords && <meta name="keywords" content={meta.keywords} />}
        {canonical && <link rel="canonical" href={canonical} />}

        {/* Robots */}
        {noindex && <meta name="robots" content="noindex, nofollow" />}

        {/* Open Graph */}
        <meta property="og:title" content={ogTitle} />
        <meta property="og:description" content={ogDescription} />
        <meta property="og:type" content={ogType} />
        {canonical && <meta property="og:url" content={canonical} />}
        <meta property="og:image" content={imageUrl} />
        <meta property="og:site_name" content="הדס תודה - קלינאית תקשורת" />
        <meta property="og:locale" content="he_IL" />

        {/* Twitter Cards */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={ogTitle} />
        <meta name="twitter:description" content={ogDescription} />
        <meta name="twitter:image" content={imageUrl} />

        {/* Additional SEO */}
        <meta name="author" content="הדס תודה" />
        <meta name="language" content="Hebrew" />
        <meta name="geo.region" content="IL-M" />
        <meta name="geo.placename" content="בני ברק, ישראל" />
        <meta name="geo.position" content="32.0851;34.8255" />
        <meta name="ICBM" content="32.0851, 34.8255" />
        <meta name="business:contact_data:locality" content="בני ברק" />
        <meta name="business:contact_data:region" content="מחוז המרכז" />
        <meta name="business:contact_data:country_name" content="ישראל" />
      </Helmet>
      {structuredData && <Schema value={structuredData} />}

      {/* Google Analytics */}
      <GoogleAnalytics />
    </>
  );
};

export default SEOHead;
