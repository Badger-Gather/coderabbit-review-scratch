/* Does the new backend answer everything the site asks for?
 *
 * This is the check whose absence broke the site: the phase shipped five actions while the
 * client calls fifty-odd, and nothing compared the two lists. It reads the client's own source
 * for every api("...") call site and reports anything the router does not implement.
 *
 * The repo's parity gate harvests literal first arguments only, so it misses
 * api(making ? "complete" : "uncomplete", ...). Both names are added by hand below, with the
 * line that hides them, rather than left to be rediscovered.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const { REPO } = await import("./where.mjs");

const appJs = fs.readFileSync(path.join(REPO, "assets/js/app.js"), "utf8");
/* SWP-19 (GATES-12), 6 Oct 2026 — the Apps Script comparison is gone. That backend was deleted on
   20 August 2026, so its file was missing on every run since and "every action the old backend had
   is answered" passed vacuously. The comparison that matters is the client against ROUTES. */

const called = new Set();
for (const m of appJs.matchAll(/\bapi\(\s*["']([a-zA-Z_][\w]*)["']/g)) called.add(m[1]);
/* app.js:4378 — api(making ? "complete" : "uncomplete", …). Invisible to a literal-argument
   harvest, and it is how every training tick is written. */
called.add("complete"); called.add("uncomplete");

const { ROUTES } = await import("../netlify/functions/api.mjs");
const served = new Set(Object.keys(ROUTES));

const missingForClient = [...called].filter((a) => !served.has(a)).sort();
const extra = [...served].filter((a) => !called.has(a)).sort();

const tiers = {};
for (const [name, r] of Object.entries(ROUTES)) (tiers[r.tier] ||= []).push(name);

console.log(`\nAction coverage\n${"=".repeat(58)}`);
console.log(`  the site calls        : ${called.size}`);
console.log(`  this backend answers  : ${served.size}`);
console.log("");
for (const t of ["public", "user", "admin", "super", "area"]) {
  console.log(`  ${t.padEnd(7)}: ${(tiers[t] || []).length}`);
}
console.log("");
console.log(missingForClient.length
  ? ` FAIL  the site calls ${missingForClient.length} action(s) this backend does not answer:\n        ${missingForClient.join(", ")}`
  : "  ok   every action the site calls is answered");
console.log(extra.length
  ? `  note  ${extra.length} action(s) exist here that neither calls: ${extra.join(", ")}`
  : "  ok   no actions here that nothing calls");
console.log("");
