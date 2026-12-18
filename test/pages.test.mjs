/* The information pages: every address in site/shared/pages.mjs is served by the one template on
 * Netlify (netlify.toml) and by the dev server, and every word and icon those pages draw is an
 * editable key in the content registry. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { INFO_PAGES, infoPageForPath, infoPath } from "../site/shared/pages.mjs";
import { FIELD_BY_KEY, validateField } from "../site/shared/registry.mjs";
import { ICON_KEYS } from "../site/shared/icons.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("Netlify serves the one template at every page's address, with and without the trailing slash", () => {
  const toml = read("netlify.toml");
  const rules = [...toml.matchAll(/\[\[redirects\]\]\s*from = "([^"]+)"\s*to = "([^"]+)"\s*status = (\d+)/g)].map((m) => ({ from: m[1], to: m[2], status: m[3] }));
  for (const p of INFO_PAGES) {
    const base = p.path.replace(/\/$/, "");
    for (const from of [base, `${base}/*`]) {
      const r = rules.find((x) => x.from === from);
      assert.ok(r, `netlify.toml rewrites ${from}`);
      assert.equal(r.to, "/info/index.html");
      assert.equal(r.status, "200", `${from} is a rewrite, not a redirect`);
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, "site/info/index.html")));
  // The short address for How It Works is a permanent redirect to the real one, never a second copy of the page.
  for (const from of ["/how", "/how/*"]) assert.deepEqual(rules.find((x) => x.from === from), { from, to: "/how-it-works/", status: "301" }, from);
  assert.equal(infoPageForPath("/how/"), null);
  // No real folder may shadow a page's address.
  for (const p of INFO_PAGES) assert.ok(!fs.existsSync(path.join(ROOT, "site", p.path)), `site${p.path} would shadow the template`);
});

test("addresses map to pages; an unknown address is no page", () => {
  for (const p of INFO_PAGES) {
    for (const a of [p.path, p.path.replace(/\/$/, ""), `${p.path}index.html`]) assert.equal(infoPageForPath(a).id, p.id, a);
    assert.equal(infoPath(p.id), p.path);
  }
  for (const a of ["/", "/info/", "/portal/", "/about/team/", "/abouts/"]) assert.equal(infoPageForPath(a), null, a);
});

test("every page's heading, icon and card is editable text, and every default passes its own rules", () => {
  const keys = ["panel.page.skip", "panel.page.meta.title", "panel.page.cta.heading", "panel.page.cta.button", "panel.testimonials.all", "home.learn.lede",
    "panel.policy.effective", "panel.policy.about.heading", "panel.policy.about.body", "panel.privacy.sections", "panel.terms.sections", "panel.accessibility.statement"];
  for (const p of INFO_PAGES) {
    keys.push(`panel.${p.id}.title`, `panel.${p.id}.icon`);
    if (!p.policy) keys.push(`home.learn.${p.id}.title`, `home.learn.${p.id}.text`, ...(p.nav === false ? [] : [`home.nav.${p.id}.label`]));
    else keys.push(`panel.${p.id}.heading`, `home.footer.${p.id}`);
    assert.ok(ICON_KEYS.includes(p.icon), `${p.id}: built-in icon ${p.icon}`);
    assert.ok(ICON_KEYS.includes(FIELD_BY_KEY[`panel.${p.id}.icon`].default), `${p.id}: the editable icon's default is a real icon`);
  }
  for (const k of keys) {
    assert.ok(FIELD_BY_KEY[k], `${k} is in the registry`);
    assert.deepEqual(validateField(FIELD_BY_KEY[k], FIELD_BY_KEY[k].default), [], k);
  }
});

test("the pages' own words come from the registry: every data-copy key in the template exists", () => {
  const html = read("site/info/index.html");
  const used = [...html.matchAll(/data-(?:copy|md|aria-label|title|img)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 10);
  for (const k of used) assert.ok(FIELD_BY_KEY[k], `${k} is in the registry`);
});

test("no page links to an old pop-up address any more", () => {
  for (const f of ["site/index.html", "site/info/index.html", "site/apply/index.html", "site/join/index.html", "site/response/index.html", "site/portal/index.html"]) {
    assert.doesNotMatch(read(f), /href="\/#(privacy|terms|accessibility|how|confidential|testimonials|resources|involved|about)"/, f);
    assert.doesNotMatch(read(f), /data-panel=/, f);
  }
  // Defaults link to the pages themselves (lists included); "#privacy" in published text still works, but new text shouldn't need it.
  for (const [k, f] of Object.entries(FIELD_BY_KEY)) {
    assert.doesNotMatch(JSON.stringify(f.default ?? ""), /\]\(#(privacy|terms|accessibility|how|confidential|testimonials|resources|involved|about)\)/, k);
  }
});

test("every page's footer acknowledges ASM funding, editably, and none says when its words last changed", () => {
  assert.equal(FIELD_BY_KEY["home.footer.funding"]?.default, "Badger Supports is funded in part by the Associated Students of Madison");
  assert.equal(FIELD_BY_KEY["home.updated"], undefined, "the timing line is gone from the registry");
  const pages = ["index.html", "info/index.html", "response/index.html", "apply/index.html", "join/index.html", "status/index.html", "portal/index.html"];
  for (const p of pages) {
    const html = read(`site/${p}`);
    const footer = html.slice(html.indexOf("<footer"), html.indexOf("</footer>"));
    assert.match(footer, /data-copy="home\.footer\.funding">Badger Supports is funded in part by the Associated Students of Madison</, p);
  }
  for (const js of ["site/assets/js/lib/info-pages.js", "site/assets/js/home.js", "site/assets/js/info.js"]) {
    assert.doesNotMatch(read(js), /t\("home\.updated"/, js);
  }
});
