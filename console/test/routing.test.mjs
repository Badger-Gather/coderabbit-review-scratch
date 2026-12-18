/* The deployed console's routing (found live 21 November 2026). The app
 * serves its own text lines at /texts.js from inside its handler — the
 * page's CSP refuses inline script — but on the console's Netlify site a
 * path reaches the function only where netlify.toml routes it there.
 * /api was routed; /texts.js was not, so the deployed page loaded, signed
 * in and worked, showing every label as its raw text key. The loopback
 * server passes every path to the app, which is why no local proof saw
 * it. These tests hold the routing file to the paths the app serves. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TOML = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "netlify.toml"), "utf8");

function redirectFor(from) {
  const blocks = TOML.split("[[redirects]]").slice(1);
  for (const block of blocks) {
    const head = block.split("[[")[0];
    const get = (k) => { const m = head.match(new RegExp(`${k}\\s*=\\s*"?([^"\\n]+)"?`)); return m ? m[1].trim() : null; };
    if (get("from") === from) return { to: get("to"), status: get("status"), force: get("force") };
  }
  return null;
}

test("/api is routed to the console function", () => {
  assert.deepEqual(redirectFor("/api"), { to: "/.netlify/functions/api", status: "200", force: "true" });
});

test("/texts.js is routed to the console function, like /api", () => {
  assert.deepEqual(redirectFor("/texts.js"), { to: "/.netlify/functions/api", status: "200", force: "true" });
});
