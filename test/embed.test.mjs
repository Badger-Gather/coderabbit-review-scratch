/* The embed page (/embed): the SPILL form another site may frame. These pins hold the shape of
 * the offer — the page carries the form and nothing else, the framing headers open this one
 * route and no other, the words the build adds exist in the registry, and the page is on the
 * build's allowlist so it can ship at all. The behaviour itself (a framed submission landing
 * as a normal case, the confirmation line, the height messages) is pinned in
 * test/embed-browser.test.mjs. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { ALLOW } from "../ops/artifact.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

/* The [[headers]] block of netlify.toml whose `for` is exactly the given path. */
function headerBlock(toml, forPath) {
  const blocks = toml.split("[[headers]]").slice(1);
  for (const b of blocks) {
    const m = b.match(/for\s*=\s*"([^"]+)"/);
    if (m && m[1] === forPath) return b;
  }
  return "";
}

test("framing: only the embed route may be framed, and it is never cached", () => {
  const toml = read("netlify.toml");
  const global = headerBlock(toml, "/*");
  assert.match(global, /frame-ancestors 'none'/, "every other route still refuses framing");
  assert.match(global, /X-Frame-Options\s*=\s*"DENY"/, "every other route still sends DENY");
  for (const p of ["/embed", "/embed/*"]) {
    const block = headerBlock(toml, p);
    assert.ok(block, `a header block exists for ${p}`);
    assert.match(block, /frame-ancestors \*/, `${p} may be framed by any site`);
    assert.doesNotMatch(block, /frame-ancestors 'none'/, `${p} does not also refuse framing`);
    assert.match(block, /Cache-Control\s*=\s*"no-store"/, `${p} is never cached`);
    assert.doesNotMatch(block, /X-Frame-Options/, `${p} does not restate the frame option (frame-ancestors governs; see the note in netlify.toml)`);
  }
  const dev = read("ops/dev-server.mjs");
  assert.match(dev, /EMBED_CSP/, "the dev server mirrors the embed route's policy");
  assert.match(dev, /frame-ancestors \*/, "the dev server's embed policy allows framing");
});

test("the embed page is the form alone", () => {
  const page = read("site/embed/index.html");
  for (const marker of ['id="spill-form"', 'id="spill-email"', 'id="spill-message"', 'id="captcha"', 'data-surface="embed"', "/assets/js/home.js", "/assets/js/embed.js", 'id="panel"']) {
    assert.ok(page.includes(marker), `the embed page carries ${marker}`);
  }
  for (const absent of ["site-header", "site-nav", "site-footer", "home-hero", 'id="crisis"', "safety-exit", 'id="learn"', "signin-pop",
    "This website cannot see what you type", "Open this form on SPILL's own site"]) {
    assert.ok(!page.includes(absent), `the embed page has no ${absent}`);
  }
  const css = read("site/assets/css/embed.css");
  assert.match(css, /background:\s*transparent/, "the framed page has no background of its own — the host page shows around the card");
});

test("the embed page's immediate-support link leaves the frame for the resources page", () => {
  // The homepage's link jumps to its own crisis band (#crisis-heading); the embed page has no
  // crisis band, so there the same link points at the Campus Resources page instead and opens
  // in the full window (owner, 28 November 2026).
  const page = read("site/embed/index.html");
  const link = page.match(/<a [^>]*data-copy="home\.form\.immediateSupport"[^>]*>/);
  assert.ok(link, "the embed page carries the immediate-support link");
  assert.match(link[0], /href="\/resources\/"/, "in the frame the link points at the Campus Resources page");
  assert.match(link[0], /target="_top"/, "and opens it in the full window, not inside the frame");
  assert.ok(!page.includes('href="#crisis-heading"'), "the crisis-band anchor is not on the embed page - it has no target there");
  const home = read("site/index.html");
  const homeLink = home.match(/<a [^>]*data-copy="home\.form\.immediateSupport"[^>]*>/);
  assert.ok(homeLink, "the homepage carries the immediate-support link");
  assert.match(homeLink[0], /href="#crisis-heading"/, "on the homepage the link still jumps to the crisis band");
  assert.doesNotMatch(homeLink[0], /target=/, "and opens in the same window, as before");
});

test("the height messages carry a height and nothing else", () => {
  const js = read("site/assets/js/embed.js");
  assert.match(js, /spill:resize/, "the message type is the one the offered script listens for");
  assert.doesNotMatch(js, /spill-message|spill-email|state\./, "nothing from the form is read, let alone sent");
});

test("the embed words are registered copy, and the confirmation line is embed-only", () => {
  const copy = read("site/shared/copy/public.mjs");
  assert.ok(copy.includes('"home.form.success.embedVisit"'), "the confirmation line is a copy key");
  assert.ok(copy.includes("Visit [badgerspill.org](https://badgerspill.org) to see more of SPILL, including how it works and campus resources."),
    "the line is the owner's approved sentence, with the site's name as the link");
  for (const key of ["panel.involved.embed.heading", "panel.involved.embed.intro", "panel.involved.embed.copyIntro", "panel.involved.embed.copy",
    "panel.involved.embed.smallToggle", "panel.involved.embed.smallIntro", "panel.involved.embed.buttonIntro", "panel.involved.embed.buttonCopy",
    "panel.involved.embed.copied", "panel.involved.embed.styledIntro", "panel.involved.embed.button"]) {
    assert.ok(copy.includes(`"${key}"`), `the Get Involved section's ${key} is registered`);
  }
  const home = read("site/assets/js/home.js");
  assert.match(home, /if \(EMBED\) \{\s*\n\s*const visit/, "the line is added only on the embed page");
});

test("the embed page can ship: it is on the build allowlist", () => {
  assert.ok(ALLOW.some((a) => a.dir === "embed" && (a.names || []).includes("index.html")), "ops/artifact.mjs › ALLOW names site/embed/index.html");
});
