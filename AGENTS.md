# Working on Hadas Toda

This repository serves the Hebrew RTL site at hadas-toda.co.il. Confirm the remote is Elelto/hadas-toda and check git status -sb and git log -1 before editing. The production Firebase project is hadas-toda. Use a demo project or local doubles for tests.

## Getting started

Use Git, Node 24, npm 11 and Chrome or Chromium for prerender and browser checks. Install from the lockfile with `npm ci --legacy-peer-deps`. Use a clean checkout for a full build. Local .env files, browser profiles, credentials and machine-specific launchers stay on the developer’s computer.

On the maintained Windows checkout, start-local.cmd starts the isolated site at localhost:15173. A fresh clone does not include this launcher. Before running the app from a fresh clone, configure dummy VITE_FIREBASE_* values (including a dummy API key and demo project ID), isolate external requests and use test doubles or the Firebase emulator for data mutations. Use a clean browser profile. Forms, analytics and production Firebase are outside the local smoke test.

## Changes and verification

- Give each task a branch from the latest main and a draft PR. One agent writes to a branch at a time. Another can review. Before taking over, read the latest commit, the PR description and unresolved review comments.
- Explain the user-visible problem or failure before describing a code change. Include the affected path, the intended behavior, how to reproduce or verify it locally, the test environment and actual results.
- Push focused checkpoints to the task branch when authorized. Update the draft with the last completed step, known failures and the next command or check. Keep it in draft while a required check is failing. Merge after independent code review.
- Before a push or PR under a no-deploy instruction, verify Netlify branch deploys and Deploy Previews are disabled for the task, and check repository workflows. Publishing, changing live data and enabling deploys require an explicit request.
- Run `npm audit` for dependency changes. Report remaining findings and breaking upgrade requirements. Review generated sitemap, blog data and optimized images before staging a build.
- The full build is `npm run build`. It regenerates blog data, sitemap and images, then renders routes and injects metadata. If necessary point PUPPETEER_EXECUTABLE_PATH at local Chromium. Supply demo Firebase settings and block outbound application traffic during local tests.
- Check Hebrew, RTL, navigation and main content at 390px and 1440px on /, /about, /services, /blog and /contact. For SEO changes, serve dist as static files, verify each expected HTML file has the route’s title, h1 and body copy, and inspect it in a fresh browser context with JavaScript disabled.
- Non-blog content reads Firestore with a local YAML fallback. Source YAML lives in src/content. Run `node scripts/sync-content.js` after edits. For menu changes, verify a public page makes zero writes and that one explicit admin save persists the edited menu. Use a local data store.
- Share only repository-relative paths and reproducible instructions in the PR. Keep account emails, local folder names, real records and credentials out of public handoffs.

## Blog ownership and intentional deletions

- The owner considers every blog deletion intentional. Never restore, reimport or republish a deleted article from Git, Markdown, backups, build output or a previous deploy. Restoration requires an explicit owner request. Restore to a draft first.
- Firestore is authoritative. During an outage retain the last successful deployment. Missing or partial data must stop the build. A valid catalog with zero public articles is allowed.
- The ten reviewed documents and seven retired addresses in server/blog/initial-selection.json describe the one-time cutover. Do not use the initial list as a permanent limit on new articles. Do not run the write mode of the initializer without separate approval.
- Follow docs/blog-publishing.md for local tests. Check deleted page URLs and raw files for HTTP 404 and confirm active pages still serve their own content. Keep production credentials, live records and generated build artifacts out of commits.

## Publishing review handoff

- See the [isolated beta guide](docs/publishing-beta-he.md) for the editor demo and local Auth + Firestore integration tests. Keep the static demo separate from the site build.

- Start with [the authorized operator checklist](docs/firebase-handoff-he.md) and [local checks](docs/blog-publishing.md). Production login, billing, role assignment, data migration and deployment are separate from code review.
- The candidate rules are in [draft #13](https://github.com/Elelto/hadas-toda/pull/13). Never use them as an unreviewed replacement for active rules. No safety check should require a write against production.
- Keep the editor service separate from Netlify. Never add a Firebase service key, editor list, initializer credentials or build hook to the site build. A release must fail without an authenticated, complete snapshot. The public site and server are not enabled by this branch.
