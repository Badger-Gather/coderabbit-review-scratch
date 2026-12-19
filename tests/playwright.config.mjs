// Playwright harness for the kit gallery (the test fixture).
// Pinned environment: this machine's Chromium (playwright 1.65) — baselines
// are generated here and only here; a baseline from another platform will
// differ and must not be committed (see tests/README.md).
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.mjs",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:8931", viewport: { width: 1280, height: 900 } },
  webServer: {
    command: "python3 -m http.server 8931 --directory ..",
    url: "http://127.0.0.1:8931/gallery/index.html",
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
