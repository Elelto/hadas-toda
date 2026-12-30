import React, { useLayoutEffect, useRef } from 'react';

// createRoot replaces the static DOM. Keep the first page readable until its
// lazy module and data are ready, never showing the homepage on an SPA fallback.
const canonical = document.head.querySelector('link[rel="canonical"]');
const path = location.pathname.replace(/\/?$/, '/');
let initialNodes = canonical && new URL(canonical.href).pathname === path
  ? Array.from(document.querySelector('#root main')?.childNodes ?? [])
  : [];

// Only remove tags present before React started, never tags from later routes.
const staticTags = Array.from(document.head.querySelectorAll([
  'title', 'link[rel="canonical"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]',
  'meta[name="description"]', 'meta[name="keywords"]', 'meta[name="author"]',
  'meta[name="language"]', 'meta[name^="geo."]', 'meta[name="ICBM"]', 'meta[name^="business:"]'
].join(',')));

export function releaseInitialContent() {
  initialNodes = [];
  for (const tag of staticTags.splice(0)) tag.remove();
}

export default function InitialContent({ children }) {
  const frame = useRef(null);
  const showSnapshot = initialNodes.length > 0 && location.pathname.replace(/\/?$/, '/') === path;
  useLayoutEffect(() => {
    if (frame.current) frame.current.replaceChildren(...initialNodes);
  }, []);
  // The old form has no event handlers. Only the live React form may submit.
  return showSnapshot
    ? <div ref={frame} style={{ display: 'contents' }} aria-busy="true" inert />
    : children;
}
