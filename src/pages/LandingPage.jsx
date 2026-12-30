import React from 'react';
import { useParams } from 'react-router-dom';
import NotFound from './NotFound';
import LandingLayout from '../components/LandingLayout';
import { landingPagesData } from '../data/landingPagesData';

const LandingPage = () => {
  const { problemSlug, variant } = useParams();
  
  const pageData = landingPagesData[problemSlug];
  
  if (!pageData) {
    return <NotFound />;
  }

  // At /landing/<topic> the server picks a version and remembers it in a cookie.
  let normalizedVariant = document.cookie.match(`(?:^|; )ab_${problemSlug}=([ABC])`)?.[1] ?? 'A';
  if (variant) {
    // Strip "variant-" prefix and ".html" suffix, then convert to uppercase
    normalizedVariant = variant.toLowerCase().replace('variant-', '').replace('.html', '').toUpperCase();
  }

  return (
    <>
      <LandingLayout pageData={pageData} variant={normalizedVariant} />
    </>
  );
};

export default LandingPage;
