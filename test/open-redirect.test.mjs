/* Open-redirect pass (13 November 2026): the Public website's staff sign-in could be bounced to an
 * outside address by a tampered link, because a visitor-supplied return value rode through its
 * sign-in flow unsettled. Nicholas: "Make sure this is checked across SPILL and Connect as well."
 *
 * SPILL's answer, surface by surface, lives in Admin/Handoffs/active/SPILL-OPEN-REDIRECT-HANDOFF-2026-11-13.md.
 * The settling rule itself (site/shared/return-path.mjs › safeNext) and the full Connect round trip
 * are already pinned by test/return-path.test.mjs; this file pins the hostile shapes that file does
 * not — backslash forms, CRLF, encoded forms, padding and control characters — at the unit, at the
 * login hop and through the whole sign-in, and proves the two surfaces that had no hostile case at
 * all: the development sign-in's `next` and join.connect_setup's refusal of a set-up address that
 * is not on the intranet's own origin. Fictional accounts and addresses only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { returnTo, safeNext } from "../site/shared/return-path.mjs";
import { safeHref } from "../site/shared/markup.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, sql, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID"];
const q = (s) => new URLSearchParams(s);

/* Hostile `next` values: every one must settle to the portal's front page. */
const HOSTILE_NEXT = [
  "/\\evil.example", "\\\\evil.example", "/portal/\\evil.example", "/portal//evil.example",
  "%2f%2fevil.example", "%5cevil.example", "/portal/%2e%2e/admin", "/portal/%2f%2fevil.example",
  "/portal/ok\r\nLocation: https://evil.example", "/portal/ok\n.evil", "/portal/ok\tevil",
  " /portal/#/x", "/portal/#/x ", "\t/portal/", "/portal/\x01x", "\x01/portal/",
  "java\tscript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)",
  "https:evil.example", "https:/\\evil.example",
  "/portal/#javascript:alert(1)", "/portal/#/x?next=https://evil.example",
];

test("safeNext refuses the backslash, CRLF, encoded and padded shapes, and keeps a real portal address exactly", () => {
  for (const bad of HOSTILE_NEXT) assert.equal(safeNext(bad), "/portal/", JSON.stringify(bad));
  for (const ok of ["/portal/#/case/abc-123?tab=notes", "/portal/#/ops/signins?days=7&outcome=refused"])
    assert.equal(safeNext(ok), ok, ok);
});

test("returnTo drops a hostile page path back to Today", () => {
  assert.equal(returnTo("/case\\evil", q("")), "/portal/#/");
  assert.equal(returnTo("//evil.example", q("")), "/portal/#/");
  assert.equal(returnTo("/../admin", q("")), "/portal/#/");
});

test("safeHref refuses the CRLF, encoded and padded shapes; an https link stays a link, by design", () => {
  for (const bad of ["https://example.org/\r\nSet-Cookie: x", "https://exa\tmple.org", "\x01https://example.org",
    "%2f%2fevil.example", "https%3a%2f%2fevil.example", "java\tscript:alert(1)", " javascript:alert(1)"])
    assert.equal(safeHref(bad), "", JSON.stringify(bad));
  // Trailing line breaks are trimmed before the rule reads the value, so what is used is the clean path.
  assert.equal(safeHref("/portal/ok\r\n"), "/portal/ok");
  // Content links out are the resources' purpose (rendered as links, new tab, noopener — never a
  // navigation the page performs): a complete https address is allowed, exactly as written.
  assert.equal(safeHref("https://evil.example/phish"), "https://evil.example/phish");
  assert.equal(safeHref("/portal/#/queue"), "/portal/#/queue");
});

let db, fake;
before(async () => {
  const secret = crypto.randomBytes(32).toString("hex"), sso = crypto.randomBytes(32).toString("hex");
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "return-test": { secret } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } } });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "return-test", INTRANET_SERVICE_SECRET: secret,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill" });
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  (await import("../netlify/lib/config.mjs")).resetConfig();
});

async function go(url, cookie = "") {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request(url, { headers: { cookie } }));
  return { status: res.status, location: res.headers.get("location") || "", setCookies: res.headers.getSetCookie() };
}

/* A whole Connect sign-in begun with `next`, for a fictional member signed in on Connect: where it ends. */
async function signInFrom(next) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const start = await go(`${SITE}/api/auth/login?next=${encodeURIComponent(next)}`);
  assert.ok(start.location.startsWith(fake.url), start.location);
  const h = new URLSearchParams(new URL(start.location).hash.slice(1));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: "sub_fx_priya",
    client: h.get("client"), redirect: h.get("redirect"), state: h.get("state"), challenge: h.get("challenge"), nonce: h.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  const done = await go(r.redirect, cookieValue(start.setCookies, AUTH));
  assert.ok(cookieValue(done.setCookies, STAFF), "signed in");
  return done.location;
}

test("a Connect sign-in begun with a hostile next ends on the portal's front page", async () => {
  for (const bad of ["/portal/\\evil.example", "%2f%2fevil.example", "/portal/%2e%2e/admin",
    "/portal/ok%0d%0aLocation:%20https://evil.example", "/portal/\r\n.evil.example"])
    assert.equal(await signInFrom(bad), "/portal/", JSON.stringify(bad));
  assert.equal(await signInFrom("/portal/#/membership?tab=alumni"), "/portal/#/membership?tab=alumni");
});

test("the login hop to the site's own address carries the settled next, never the raw one", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const hostile = await go(`http://spill.example.org/api/auth/login?next=${encodeURIComponent("https://evil.example/")}`);
  assert.equal(hostile.status, 303);
  assert.equal(hostile.location, `${SITE}/api/auth/login?hop=1&next=${encodeURIComponent("/portal/")}`);
  const good = await go(`http://spill.example.org/api/auth/login?next=${encodeURIComponent("/portal/#/membership")}`);
  assert.equal(good.location, `${SITE}/api/auth/login?hop=1&next=${encodeURIComponent("/portal/#/membership")}`);
});

test("join.connect_setup refuses a set-up address that is not on the intranet origin", async () => {
  const { connectSetup } = await import("../netlify/lib/domain/applicants.mjs");
  const { setIntranetFetch } = await import("../netlify/lib/intranet.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const year = (await sql(`SELECT label FROM program_years WHERE is_current`))[0].label;
  const person = (await sql(`INSERT INTO people (email, name, account_kind, intranet_subject)
    VALUES ('fictional.setup@example.org', 'Fictional Setup', 'intranet', 'sub_fx_setup') RETURNING id`))[0];
  const applicant = (await sql(`INSERT INTO applicants (ref, program_year, email, name, status, person_id, connect_status)
    VALUES ('AP-SETUP01', $1, 'fictional.setup@example.org', 'Fictional Setup', 'invited', $2, 'created') RETURNING id`, [year, person.id]))[0];
  const answer = (url) => async () => ({ ok: true, json: async () => ({ ok: true, url }) });
  try {
    for (const bad of ["https://evil.example/phish", "//evil.example/phish", "javascript:alert(1)",
      `${fake.url}.evil.example/welcome`, `${fake.url}@evil.example/welcome`]) {
      setIntranetFetch(answer(bad));
      await assert.rejects(tx((d) => connectSetup(d, { id: applicant.id })),
        (e) => e && e.code === "auth.intranet_unavailable", bad);
    }
    setIntranetFetch(answer(`${fake.url}/spill-welcome.html#t=fictional`));
    const out = await tx((d) => connectSetup(d, { id: applicant.id }));
    assert.equal(out.url, `${fake.url}/spill-welcome.html#t=fictional`);
  } finally { setIntranetFetch((...a) => fetch(...a)); }
});

test("the development sign-in settles next the same way", async () => {
  process.env.SPILL_ENV = "development";
  process.env.SPILL_DEV_LOGIN = "1";
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  resetConfig();
  try {
    const as = "as=priya.natarajan@example.org";
    const good = await go(`${SITE}/api/auth/dev?${as}&next=${encodeURIComponent("/portal/#/membership?tab=alumni")}`);
    assert.equal(good.location, "/portal/#/membership?tab=alumni");
    assert.ok(cookieValue(good.setCookies, STAFF), "signed in");
    for (const bad of ["https://evil.example/", "//evil.example/", "/portal/\\evil.example", "%2f%2fevil.example"])
      assert.equal((await go(`${SITE}/api/auth/dev?${as}&next=${encodeURIComponent(bad)}`)).location, "/portal/", bad);
  } finally {
    process.env.SPILL_ENV = "test";
    delete process.env.SPILL_DEV_LOGIN;
    resetConfig();
  }
});
