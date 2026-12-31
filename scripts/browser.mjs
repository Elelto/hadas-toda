import puppeteer from 'puppeteer';

// Netlify builds run in a container without Chrome's sandbox. Only pages from
// this build are opened, and every external request is blocked.
export function launchBrowser() {
  return puppeteer.launch({ args: process.env.NETLIFY === 'true' ? ['--no-sandbox'] : [] });
}
