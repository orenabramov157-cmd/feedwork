Run from the repository root with Node.js and the Playwright installation in ~/feedwork-teams.
Restore axe-core if needed with `npm ci --prefix tools`.
Run `node tools/site-check.mjs` to check the live sitemap at 390×844 and 1440×900.
Run `node tools/site-check.mjs http://localhost:3000` for a preview with live canonical URLs.
The console and tools/last-report.txt show PASS (exit 0) or FAIL n (n grouped findings, exit 1).
