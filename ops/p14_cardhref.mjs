/* What a directorate card is allowed to put in an href — the renderer, RUN, not read.
 *
 * WHY THIS EXISTS. SEC-007, 28 August 2026: `adminSaveArea` stored a card's `url` with no
 * scheme test and `areaCardHTML()` wrote it straight into `href`, so a director could plant
 * `javascript:alert(document.cookie)` on their directorate page. The store now refuses that
 * scheme — and this file is the OTHER half, because the store is not the only way a value
 * arrives: rows saved before 28 August 2026 are already in the database, and `areaContent` is
 * tier `user`, so whatever is in there is handed to every member's browser and rendered.
 *
 * WHY IT EXECUTES THE SOURCE RATHER THAN GREPPING IT. A grep for `safeCardHref` would pass
 * against a `safeCardHref` that returned its argument. This lifts the three functions out of
 * repo/assets/js/app.js and runs them, so what is asserted is what the browser would paint.
 *
 * WHY NOT A BROWSER CHECK. `AREA_OWN_CARDS = false` — his ruling of 24 August 2026 hid the card
 * feature across every directorate, so `paintAreaOwn` returns before it renders anything and no
 * walk of the site can reach this renderer at all. Hidden is not deleted: the comment above
 * that constant says putting the feature back is deleting four lines. A guard that only works
 * while the feature is off is not a guard, so this one does not depend on the flag.
 *
 * NO SERVER, NO BROWSER, NO DATABASE — it belongs in the source pass that runs on every change.
 */

import fs from "node:fs";
import { APP_JS } from "./where.mjs";

const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nWhat a directorate card may put in an href\n${"=".repeat(64)}`);

/* Lift a named function out of the file by brace-matching from its declaration. Counting braces
   rather than matching a regex to the closing line, because `areaCardHTML` contains `{` inside
   string literals and a lazy regex stops at the first one. */
function lift(name) {
  const at = app.indexOf(`function ${name}(`);
  if (at < 0) return null;
  let depth = 0, started = false;
  for (let i = at; i < app.length; i++) {
    const ch = app[i];
    if (ch === "{") { depth++; started = true; }
    else if (ch === "}") { depth--; if (started && depth === 0) return app.slice(at, i + 1); }
  }
  return null;
}

const parts = ["esc", "safeCardHref", "areaCardHTML"].map((n) => [n, lift(n)]);
for (const [n, src] of parts) check(`the site still defines ${n}()`, !!src, "not found in app.js");
if (parts.some(([, src]) => !src)) {
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(0);
}

/* `edt` is the copy-override hook and `icon` draws the external-link glyph; neither has anything
   to do with the address, so they are stubbed with what they return in a build with no overrides. */
const render = new Function(
  "var edt = function (k, d) { return d; };\n" +
  "var icon = function () { return '<svg></svg>'; };\n" +
  parts.map(([, src]) => src).join("\n") +
  "\nreturn areaCardHTML;")();

/* THE STORED VALUE IS THE HOSTILE ONE — this is the row that is already in the database, not a
   row anybody could save today. Every scheme a browser will execute, and the casing and
   whitespace tricks that get past a test anchored on the literal string. */
const HOSTILE = [
  "javascript:alert(document.cookie)",
  "JaVaScRiPt:alert(1)",
  "  javascript:alert(1)",
  "java\tscript:alert(1)",
  "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
];
for (const url of HOSTILE) {
  const html = render({ id: "c1", title: "Payroll", desc: "Open payroll", url, tone: "", tab: "" });
  const painted = !/href=/.test(html)
    && !/javascript/i.test(html) && !/vbscript/i.test(html) && !/data:/i.test(html) && !/file:/i.test(html);
  check(`a card stored with ${JSON.stringify(url).slice(0, 42)} paints no link at all`,
        painted, html.slice(0, 220));
  /* AND IT STILL PAINTS. A renderer that threw, or returned "", would satisfy the line above
     and lose the card's title off the page — the member would see a hole, not a plain card. */
  check(`…and the card is still on the page, as plain text`,
        /Payroll/.test(html) && /acard/.test(html), html.slice(0, 220));
}

/* W01-6, 29 August 2026 — AN ADDRESS THAT IS NOT A SCHEME AND NOT AN ADDRESS INSIDE THIS SITE.
   The header above says this list is "deliberately the same allow-list as `safeHref` in
   netlify/lib/sanitize.mjs". It was not. That function allows `#/…` and exactly `#`; this one
   allowed ANY value whose first character is `#` or `/` — so `//evil.com` and `/\evil.com`,
   which every browser reads as a protocol-relative address to another host, painted as live
   SAME-TAB links (`ext` is false for them, so no `target="_blank"` and no `rel="noopener"`),
   and a member clicking a directorate card left the site without a sign that they had.

   `/help` is in this list rather than the one below for the same reason and a second one: the
   store refuses to save a root-relative address now, so a case asserting that one "is still a
   link" was asserting the renderer must keep accepting what nothing can produce. */
const NOT_A_LINK = [
  ["//evil.com", "a protocol-relative address to another host"],
  ["//evil.com/path", "the same with a path"],
  ["/\\evil.com", "a backslash the browser folds to a second slash"],
  ["/help", "a root-relative address the store no longer accepts"],
  ["/", "a bare slash"],
  ["#nav", "a fragment that is not one of this site's addresses"],
];
for (const [url, what] of NOT_A_LINK) {
  const html = render({ id: "c1", title: "Handbook", desc: "", url, tone: "", tab: "" });
  check(`a card stored with ${JSON.stringify(url)} — ${what} — paints no link`,
        !/href=/.test(html), html.slice(0, 220));
  check(`…and the card is still on the page, as plain text`,
        /Handbook/.test(html) && /acard/.test(html), html.slice(0, 220));
}

/* THE NEGATIVE CASES, which keep every assertion above honest: a `safeCardHref` that returned ""
   for everything would score full marks on all of them and silently unlink every real card. */
const REAL = [
  ["https://example.org/handbook", true],
  ["http://example.org/handbook", true],
  ["#/training", false],
  ["#", false],
  ["mailto:hello@badgersupports.org", false],
];
for (const [url, external] of REAL) {
  const html = render({ id: "c1", title: "Handbook", desc: "", url, tone: "", tab: "" });
  check(`a card stored with ${url} is still a link`,
        html.includes(`href="${url}"`), html.slice(0, 220));
  /* An address that leaves the site opens in a new tab and drops the opener; an address inside
     it does not. Asserted because the rewrite moved the test that decides this. */
  check(`…and ${external ? "leaves the site" : "stays inside the site"}`,
        /target="_blank"/.test(html) === external, html.slice(0, 220));
}

/* The store's rule and the renderer's rule are two guards, not one written twice — the store
   refuses so nobody saves it, the renderer refuses so what is already saved cannot fire. This
   asserts the renderer actually uses its own answer; `esc(c.url)` was the shipped line, and
   `esc()` makes a string safe INSIDE an attribute while saying nothing about whether the
   attribute should exist at all. */
const body = lift("areaCardHTML");
check("the renderer writes the checked address, not the stored one",
      body.includes("esc(href)") && !body.includes("esc(c.url)"),
      body.slice(0, 300));

/* ---- and the SAVE rule, in the half a browser runs ----
   This one is a source assertion and says so. `gates/parity.mjs` compares the two halves'
   action names, shapes and tiers — it cannot see a REFUSAL that exists on one side and not the
   other, which is precisely how SEC-007 survived: the Mock refused `javascript:` and the server
   did not, so the demo taught that the site was safe. There is no browser route to this editor
   either (AREA_OWN_CARDS is false), so a run is not available; what is available is proving the
   two halves still carry the same rule, and that is worth more than nothing. */
/* THE BLOCK, BOUNDED BY WHERE THE NEXT HANDLER STARTS, not by a character count. This read
   `app.slice(mockAt, mockAt + 3000)` and the Mock's adminSaveArea is longer than that, so both
   checks below had been reading a window that stopped before the address rule they name and had
   been reporting FAIL against working code — measured 16 September 2026 on the pristine tree
   (`BSI_ROOT=<base> node ops/p14_cardhref.mjs` -> 40 passed, 2 failed). A fixed window is wrong
   in both directions: too short and the check sees nothing, too long and it runs into a
   neighbour and passes on somebody else's code. gates/parity.mjs makes the same cut the same
   way and says so. */
const mockAt = app.indexOf('action === "adminSaveArea"');
const nextAt = mockAt < 0 ? -1 : app.slice(mockAt + 10).search(/action\s*===\s*["'][a-zA-Z_]/);
const mockBlock = mockAt < 0 ? "" : app.slice(mockAt, nextAt === -1 ? app.length : mockAt + 10 + nextAt);
/* AND THE POPULATION IT CUT, asserted rather than assumed: a bound that collapses to nothing
   makes both checks below fail for a reason that has nothing to do with the rule. */
check("the Mock's adminSaveArea block was found whole",
      mockBlock.length > 1000 && /return done\(/.test(mockBlock),
      `cut ${mockBlock.length} characters starting at ${mockAt}`);
check("the demo half still runs a card address through the same address rule",
      mockAt >= 0 && /normWebUrl\(c\.url\)/.test(mockBlock),
      mockAt < 0 ? "the Mock's adminSaveArea was not found" : mockBlock.slice(0, 300));
check("…and still refuses one it will not open, in the same words as the server",
      /u\.problem \|\|/.test(mockBlock)
        && /needs a link that starts with https:\/\/ or #\./.test(mockBlock),
      mockBlock.slice(0, 400));

console.log(`\n${pass} passed, ${fail} failed\n`);
