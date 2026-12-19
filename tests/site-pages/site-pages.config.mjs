// Playwright harness for the site-page rendered proof (site-pages.tests.mjs
// — named .tests.mjs so the gallery harness's "*.spec.mjs" match, which
// reaches subfolders, never picks it up).
// Separate from the gallery harness: it serves ONE consumer site's own
// folder, named by KIT_SITE_ROOT, and reads the site's page manifest from
// KIT_SITE_PAGES_MANIFEST. Baselines are generated in the same pinned
// environment as the gallery's (this machine's Playwright Chromium).
//
//   KIT_SITE_ROOT=/path/to/site \
//   KIT_SITE_PAGES_MANIFEST=/path/to/site/site-pages.json \
//   npx playwright test -c tests/site-pages/site-pages.config.mjs
import { defineConfig } from "@playwright/test";

const root = process.env.KIT_SITE_ROOT;
if (!root) throw new Error("KIT_SITE_ROOT is not set — the consumer site folder to serve. See tests/site-pages/README.md.");
if (!process.env.KIT_SITE_PAGES_MANIFEST) throw new Error("KIT_SITE_PAGES_MANIFEST is not set — the site's site-pages.json. See tests/site-pages/README.md.");

export default defineConfig({
  testDir: ".",
  testMatch: "site-pages.tests.mjs",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:8941", viewport: { width: 1280, height: 900 } },
  webServer: {
    command: `python3 -m http.server 8941 --directory "${root}"`,
    url: "http://127.0.0.1:8941/",
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
