/* The portal footer no longer surfaces the changelog (the owner, 12 November 2026): the
 * /changelog/ page and its route stay exactly as they were — only the portal shell's footer
 * stops linking to it. The rest of the footer's links are untouched. Source-level, so it
 * holds whether or not a browser is installed. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("the portal footer's links carry no changelog link, and the other links remain", () => {
  const html = read("site/portal/index.html");
  const footer = html.slice(html.indexOf('<footer class="portal-footer">'), html.indexOf("</footer>"));
  assert.ok(footer.length > 0, "the portal footer is found");
  assert.doesNotMatch(footer, /\/changelog\//, "no link to the changelog in the portal footer");
  assert.doesNotMatch(footer, /home\.footer\.changelog/, "the footer's changelog copy key is not referenced");
  assert.doesNotMatch(footer, /Version History/, "the words are gone from the portal footer");
  for (const kept of ["/privacy/", "/terms/", "/accessibility/", "/status/", "#report-bug"]) {
    assert.ok(footer.includes(kept), `the ${kept} link stays`);
  }
});

test("the changelog page itself is untouched: its route registration stays", () => {
  const pages = read("site/shared/pages.mjs");
  assert.match(pages, /id: "changelog", path: "\/changelog\/"/, "the /changelog/ page is still registered");
});

test("the public shells' footers carry no changelog link either, and the other links remain", () => {
  /* Extended by the owner's ruling later on 12 November 2026: the public/intake shells
   * (home, apply, join, response, status, info) drop the link too. Each shell carries its
   * own copy of the footer — there is no shared partial — so each is checked by name. */
  const shells = [
    "site/index.html",
    "site/apply/index.html",
    "site/join/index.html",
    "site/response/index.html",
    "site/status/index.html",
    "site/info/index.html",
  ];
  for (const shell of shells) {
    const html = read(shell);
    const footer = html.slice(html.indexOf("<footer"), html.indexOf("</footer>"));
    assert.ok(footer.length > 0, `the footer is found in ${shell}`);
    assert.doesNotMatch(footer, /\/changelog\//, `no link to the changelog in the ${shell} footer`);
    assert.doesNotMatch(footer, /home\.footer\.changelog/, `the changelog copy key is not referenced in ${shell}`);
    assert.doesNotMatch(footer, /Version History/, `the words are gone from the ${shell} footer`);
    const kept = ["/privacy/", "/terms/", "/accessibility/", "/status/"];
    if (shell !== "site/status/index.html") kept.push("#report-bug"); // the status footer's own set never carried it
    for (const link of kept) {
      assert.ok(footer.includes(link), `the ${link} link stays in ${shell}`);
    }
  }
});
