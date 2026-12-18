/* Bounded public refresh (P S2; the owner, 24 October 2026: "Ordinary public content may take up to 30 minutes to
 * appear; include a concise timing notice and last successful update, plus immediate Refresh now for authorized
 * editors/directors … This is not a 30-minute authorization, case-update or private-data cache policy").
 *   · the public bundle says when its words last changed, and a Save moves that time;
 *   · every public answer is cached for at most 30 minutes across the browser and the CDN together (stale-while-
 *     revalidate counted), and a publish purges the CDN's copies;
 *   · Refresh Now is for whoever may publish (the Technical Coordinator, an Associate Director): it purges and fetches
 *     Connect's resources; anyone else is refused;
 *   · sign-in, case and private answers are never stored (`no-store`), in the function and in netlify.toml.
 * The purge goes to a stand-in (lib/cdn.mjs › setPurge): nothing here reaches a real site. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, api, get, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

const purges = [];
let db;
before(async () => {
  db = await freshDatabase(); await loadApp(); await seed();
  (await import("../netlify/lib/cdn.mjs")).setPurge(async (opts) => { purges.push(opts); });
});
after(async () => { (await import("../netlify/lib/cdn.mjs")).setPurge(null); await db.close(); await closeAdmin(); });

const MAX = 30 * 60;
const seconds = (header, name) => { const m = new RegExp(`${name}=(\\d+)`).exec(header || ""); return m ? Number(m[1]) : 0; };
/* The longest a copy of this answer can be shown after it changed: the browser's max-age plus the CDN's s-maxage and
 * stale-while-revalidate (a stale copy is served while it is fetched again). */
const staleness = (res) => {
  const cc = res.headers.get("cache-control") || "";
  if (/no-store/.test(cc) && !res.headers.get("netlify-cdn-cache-control")) return 0;
  const cdn = res.headers.get("netlify-cdn-cache-control") || "";
  return (/no-store|no-cache/.test(cc) ? 0 : seconds(cc, "max-age")) + seconds(cdn, "s-maxage") + seconds(cdn, "stale-while-revalidate");
};

test("the public bundle says when its words last changed, and a Save moves that time", async () => {
  const before = await (await get("/api/public/bundle")).json();
  assert.ok(before.updatedAt && !Number.isNaN(Date.parse(before.updatedAt)), JSON.stringify(before.updatedAt));
  const editor = await sessionFor("casey.kim@example.org");
  const { digest } = await import("../netlify/lib/content.mjs");
  const st = await api("editor.state", { scope: "site" }, { cookie: editor });
  await new Promise((r) => setTimeout(r, 20));
  purges.length = 0;
  const r = await api("editor.save", { scope: "site", changes: { "panel.about.body": { value: "Fictional About text for the refresh test.", base: digest(st.published.data["panel.about.body"] ?? null) } } }, { cookie: editor });
  assert.equal(r.published, true, JSON.stringify(r));
  const after = await (await get("/api/public/bundle")).json();
  assert.ok(Date.parse(after.updatedAt) > Date.parse(before.updatedAt), `${after.updatedAt} > ${before.updatedAt}`);
  assert.deepEqual(purges, [{ tags: ["spill-public"] }], "the publish purged the CDN's copies");
});

test("every public answer is shown at most 30 minutes after it changes, browser and CDN together", async () => {
  for (const p of ["/api/public/bundle", "/api/public/resources", "/api/public/training", "/api/public/alumni", "/api/status", "/api/public/apply"]) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    assert.ok(staleness(res) <= MAX, `${p}: ${staleness(res)} s (cache-control: ${res.headers.get("cache-control")}; cdn: ${res.headers.get("netlify-cdn-cache-control")})`);
  }
});

test("the application read carries the bundle's CDN cache (deep credit audit S-F2; Nicholas, 14 December 2026)", async () => {
  const res = await get("/api/public/apply");
  assert.equal(res.status, 200);
  const cdn = res.headers.get("netlify-cdn-cache-control") || "";
  assert.match(cdn, /s-maxage=60/, cdn);
  assert.match(cdn, /stale-while-revalidate=300/, cdn);
  assert.equal(res.headers.get("cache-tag"), "spill-public");
  assert.equal(res.headers.get("cache-control"), "no-store", "the browser never stores it; only the CDN holds the copy");
});

test("netlify.toml: private pages are never stored; public caching stays within 30 minutes except files that change only with a deploy", () => {
  const toml = fs.readFileSync(path.resolve(import.meta.dirname, "../netlify.toml"), "utf8");
  const rules = [...toml.matchAll(/\[\[headers\]\]\s*\n\s*for = "([^"]+)"([\s\S]*?)(?=\n\[\[|\n# ----|$)/g)].map((m) => ({ for: m[1], cc: (/Cache-Control = "([^"]+)"/.exec(m[2]) || [])[1] || "" }));
  const ccOf = (f) => (rules.find((r) => r.for === f) || {}).cc;
  for (const f of ["/portal/*", "/response/*", "/join/*"]) assert.match(ccOf(f) || "", /no-store/, `${f} is never stored`);
  // Fonts, the site's own images and robots.txt change only with a deploy, which replaces the CDN's copies; an uploaded
  // picture has a new address each time (/api/public/asset/<its hash>). Scripts and styles are the same kind since
  // 25 November 2026: the build gives each a fingerprinted name (ops/artifact.mjs), so a change is a new address too.
  // None of them is text an editor publishes.
  const DEPLOY_ONLY = new Set(["/assets/fonts/*", "/assets/img/*", "/robots.txt", "/assets/js/*", "/assets/css/*", "/shared/*"]);
  for (const r of rules) {
    if (!r.cc || DEPLOY_ONLY.has(r.for) || /no-store|no-cache/.test(r.cc)) continue;
    assert.ok(seconds(r.cc, "max-age") <= MAX, `${r.for}: ${r.cc}`);
  }
});

test("sign-in, case and private answers carry no-store", async () => {
  await setSettingRaw("intake.enabled", true);
  const { caseId } = await newCase({ email: "fictional.nostore@wisc.edu" });
  const { handle } = await import("../netlify/lib/router.mjs");
  const ORIGIN = "http://localhost:8888";
  const post = async (action, body, cookie = "") => handle(new Request(`${ORIGIN}/api`, { method: "POST", body: JSON.stringify({ action, ...body }),
    headers: { "content-type": "application/json", "x-spill-request": "1", origin: ORIGIN, "sec-fetch-site": "same-origin", cookie } }));
  const rc = await sessionFor("jordan.rivera@example.org");
  const checks = [
    ["a case", await post("coord.case", { caseId }, rc)],
    ["who is signed in", await post("me", {}, rc)],
    ["a private response link", await post("recipient.exchange", { token: "fictional-not-a-token" })],
    ["the onboarding link", await post("join.exchange", { token: "fictional-not-a-token" })],
    ["the sign-in leg", await get("/api/auth/callback?state=x&code=y")],
  ];
  for (const [what, res] of checks) assert.match(res.headers.get("cache-control") || "", /no-store/, what);
});

test("Refresh Now: the Technical Coordinator, an Associate Director and a Response Coordinator may; an Operations Coordinator and a supporter may not", async () => {
  // The Response Coordinator joined the may list in the sunset fold of 6 December 2026, which
  // gave that role the website area (content.publish, this action's permission).
  for (const who of ["casey.kim@example.org", "priya.natarajan@example.org", "jordan.rivera@example.org"]) {
    purges.length = 0;
    const r = await api("public.refresh", {}, { cookie: await sessionFor(who) });
    assert.equal(r.ok, true, `${who}: ${JSON.stringify(r)}`);
    assert.equal(r.purged, true);
    assert.equal(r.resources, "skipped", "Connect isn't configured in tests: nothing was fetched, and it says so");
    assert.deepEqual(purges, [{ tags: ["spill-public"] }]);
  }
  for (const who of ["taylor.brooks@example.org", "alex.moreno@example.org"]) {
    purges.length = 0;
    const r = await api("public.refresh", {}, { cookie: await sessionFor(who) });
    assert.equal(r.status, 403, who);
    assert.equal(r.code, "perm.denied");
    assert.deepEqual(purges, [], "no purge for a refusal");
  }
  assert.ok((await sql(`SELECT 1 FROM audit_log WHERE action = 'content.refresh'`)).length >= 2, "audited");
});
