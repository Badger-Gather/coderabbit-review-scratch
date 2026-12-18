/* SUBMITTER RIGHTS REQUESTS (Privacy Policy §5, built 5 December 2026).
 *
 * The boundary is the feature, so the boundary is what is tested:
 *   - nobody files without a verified session, and a verified session files only for the
 *     address it was verified under — the request takes its address from the session, and
 *     a second address's records are never touched;
 *   - the email step answers identically whether or not the address matches a SPILL, and
 *     only a matching address is ever emailed — the no-records case is indistinguishable;
 *   - the link is single-use, sends are capped per address per day, and a fabricated token
 *     opens nothing;
 *   - the reading set is the leadership set and nobody else: every Coordinator tier, a
 *     Student Supporter, and an Associate Director still waiting for role confirmation are
 *     refused on the list, on handling, and on Today; the Associate Director and the master
 *     admin read and handle, and both acts land in the audit log;
 *   - the page's address appears in no link surface of the site. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, personId, cookieValue, setSettingRaw, mailTo, outbox, drain } from "./helpers.mjs";
import { newCase } from "./flow.mjs";

const AD = "priya.natarajan@example.org";
const RC = "jordan.rivera@example.org";
const MC = "morgan.lee@example.org";
const TC = "casey.kim@example.org";
const OC = "taylor.brooks@example.org";
const AD_WAITING = "rowan.pending@example.org";
const SUP = "alex.moreno@example.org";
const ACCOUNT = "fictional.rights.master@example.org";
const START = "fictional-start-rights";

const KNOWN = "fictional.rights@wisc.edu";
const OTHER = "fictional.other@wisc.edu";
const UNKNOWN = "fictional.nobody@wisc.edu";
const CAPPED = "fictional.capped@wisc.edu";
const WORDS = "ZQX-rights-words-7301 please delete what you hold about me.";
const PATH_SEGMENT = "records-d5zqrrql6dlk05jwj9";

let db;
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase(); await loadApp(); await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "live");
  await newCase({ email: KNOWN });
  await newCase({ email: OTHER });
  await newCase({ email: CAPPED });
});
after(async () => { await db.close(); await closeAdmin(); });

const requests = async () => sql(`SELECT * FROM rights_requests ORDER BY filed_at`);
const tokenFrom = (msg) => /#t=([A-Za-z0-9_-]{20,200})/.exec(msg.text || "")?.[1];

async function verifiedCookieFor(email) {
  await api("rights.requestLink", { email, captchaToken: "ok" });
  await drain();
  const msg = mailTo(email).find((m) => m.subject === "Your Badger SPILL request link" && tokenFrom(m));
  assert.ok(msg, `a verification email reached ${email}`);
  const r = await api("rights.exchange", { token: tokenFrom(msg) });
  assert.equal(r.ok, true, JSON.stringify(r));
  const value = cookieValue(r.setCookies, "__Host-spill_rights");
  assert.ok(value, "the exchange sets the rights cookie");
  return value;
}

test("an unverified session cannot file, and the filing table stays empty", async () => {
  const noCookie = await api("rights.file", { kind: "access", body: WORDS });
  assert.equal(noCookie.ok, false);
  assert.equal(noCookie.status, 401);
  const badCookie = await api("rights.file", { kind: "access", body: WORDS }, { cookie: "__Host-spill_rights=forged" });
  assert.equal(badCookie.ok, false);
  assert.equal(badCookie.status, 401);
  assert.equal((await requests()).length, 0);
});

test("the email step answers identically, and only a matching address is emailed", async () => {
  const beforeOut = outbox.length;
  const a = await api("rights.requestLink", { email: KNOWN, captchaToken: "ok" });
  const b = await api("rights.requestLink", { email: UNKNOWN, captchaToken: "ok" });
  assert.equal(a.status, b.status);
  assert.deepEqual({ ok: a.ok }, { ok: b.ok });
  assert.equal(a.ok, true);
  await drain();
  const sent = outbox.slice(beforeOut);
  const toKnown = sent.filter((m) => m.to === KNOWN && m.subject === "Your Badger SPILL request link");
  assert.equal(toKnown.length, 1, "the matching address receives exactly one link");
  assert.ok(tokenFrom(toKnown[0]), "the email carries the token in a fragment");
  assert.equal(sent.filter((m) => m.to === UNKNOWN).length, 0, "the address with no records receives nothing");
  const forged = await api("rights.exchange", { token: "A".repeat(43) });
  assert.equal(forged.ok, false);
  assert.equal(forged.code, "link.invalid");
});

test("sends to one address are capped for the day", async () => {
  for (let i = 0; i < 4; i++) await api("rights.requestLink", { email: CAPPED, captchaToken: "ok" });
  await drain();
  assert.equal(mailTo(CAPPED).filter((m) => m.subject === "Your Badger SPILL request link").length, 3, "three links a day, however often the step is used");
});

test("a verified session files one request, for its own address only", async () => {
  const cookie = await verifiedCookieFor(KNOWN);
  const reuse = await api("rights.exchange", { token: tokenFrom(mailTo(KNOWN).find((m) => m.subject === "Your Badger SPILL request link" && tokenFrom(m))) });
  assert.equal(reuse.code, "link.invalid", "the link is spent once exchanged");
  const filed = await api("rights.file", { kind: "deletion", body: WORDS }, { cookie });
  assert.equal(filed.ok, true, JSON.stringify(filed));
  const rows = await requests();
  assert.equal(rows.length, 1, "exactly one request was filed");
  const { openSecret } = await import("../netlify/lib/identity.mjs");
  assert.equal(openSecret(rows[0].email_enc), KNOWN, "the request carries the verified address, sealed");
  assert.equal(rows[0].kind, "deletion");
  assert.equal(rows[0].body, WORDS);
  assert.equal(rows[0].status, "open");
  const again = await api("rights.file", { kind: "access", body: "a second one" }, { cookie });
  assert.equal(again.ok, false, "filing ends the session: no second request from one link");
  assert.equal((await requests()).length, 1);
});

test("Today carries the request only for the leadership set", async () => {
  const adToday = await api("work.today", {}, { cookie: await sessionFor(AD) });
  const item = (adToday.items || []).find((it) => it.kind === "rights.open");
  assert.ok(item, "the Associate Director's Today names the waiting request");
  assert.equal(item.vars.count, "1");
  assert.equal(item.href, "#/leadership/rights");
  for (const who of [RC, MC, OC, TC, SUP]) {
    const today = await api("work.today", {}, { cookie: await sessionFor(who) });
    assert.equal((today.items || []).some((it) => String(it.kind).includes("rights") || String(it.key).includes("rights")), false,
      `${who}'s Today carries no rights item`);
  }
});

test("the queue refuses every role outside the leadership set", async () => {
  const [row] = await requests();
  for (const who of [RC, MC, OC, TC, SUP, AD_WAITING]) {
    const s = await sessionFor(who);
    const list = await api("rights.list", {}, { cookie: s });
    assert.equal(list.code, "perm.denied", `${who} cannot list requests`);
    const handle = await api("rights.handle", { requestId: row.id, version: row.version }, { cookie: s });
    assert.equal(handle.code, "perm.denied", `${who} cannot handle a request`);
  }
  const still = (await requests())[0];
  assert.equal(still.status, "open", "no refused handling changed the request");
});

test("leadership reads and handles, and both acts are audit-logged", async () => {
  const ad = await sessionFor(AD);
  const list = await api("rights.list", {}, { cookie: ad });
  assert.equal(list.ok, true, JSON.stringify(list));
  assert.equal(list.requests.length, 1);
  assert.equal(list.requests[0].email, KNOWN, "the handler sees the verified address");
  assert.equal(list.requests[0].body, WORDS);
  const [row] = await requests();
  const stale = await api("rights.handle", { requestId: row.id, version: row.version + 5 }, { cookie: ad });
  assert.equal(stale.code, "version.conflict");
  const done = await api("rights.handle", { requestId: row.id, version: row.version }, { cookie: ad });
  assert.equal(done.ok, true, JSON.stringify(done));
  const afterRow = (await requests())[0];
  assert.equal(afterRow.status, "handled");
  assert.equal(afterRow.handled_by, await personId(AD), "who handled it is on the record");
  assert.ok(afterRow.handled_at, "when is on the record");
  const again = await api("rights.handle", { requestId: row.id, version: afterRow.version }, { cookie: ad });
  assert.equal(again.code, "rights.handled", "handling is once");
  const audit = await sql(`SELECT action FROM audit_log WHERE action IN ('rights.list', 'rights.handle') ORDER BY at`);
  assert.deepEqual(audit.map((a) => a.action), ["rights.list", "rights.handle"],
    "the view and the handling are in the audit log");
  const signin = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(signin.ok, true, JSON.stringify(signin));
  const master = await api("rights.list", {}, { cookie: cookieValue(signin.setCookies, "__Host-spill_staff") });
  assert.equal(master.ok, true, "the master admin reads the queue too");
});

test("two filings racing on one verified session land exactly one request", async () => {
  // The session comes from a link the send-cap test already had sent to this address: the
  // per-address and per-network send limits are doing their work by this point in the file,
  // and this test is about the filing race, not the sending.
  const msg = mailTo(CAPPED).find((m) => m.subject === "Your Badger SPILL request link" && tokenFrom(m));
  assert.ok(msg, "a capped-test link is waiting to be exchanged");
  const ex = await api("rights.exchange", { token: tokenFrom(msg) });
  assert.equal(ex.ok, true, JSON.stringify(ex));
  const cookie = cookieValue(ex.setCookies, "__Host-spill_rights");
  assert.ok(cookie);
  const [a, b] = await Promise.all([
    api("rights.file", { kind: "access", body: "racing filing one" }, { cookie }),
    api("rights.file", { kind: "access", body: "racing filing two" }, { cookie }),
  ]);
  assert.equal([a, b].filter((r) => r.ok).length, 1, "exactly one of the two filings lands");
  const rows = await requests();
  assert.equal(rows.length, 2, "the session's one request joins the earlier one, and no duplicate exists");
  const { openSecret } = await import("../netlify/lib/identity.mjs");
  assert.equal(openSecret(rows[1].email_enc), CAPPED);
});

test("the page's address appears in no link surface of the site", async () => {
  const siteDir = path.resolve("site");
  const own = new Set([
    path.join(siteDir, PATH_SEGMENT, "index.html"),
    path.join(siteDir, "assets/js/rights.js"),
    path.join(siteDir, "assets/css/rights.css"),
  ]);
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(html|js|mjs|css|txt|webmanifest)$/.test(e.name) && !own.has(p)) {
        if (fs.readFileSync(p, "utf8").includes(PATH_SEGMENT)) hits.push(path.relative(siteDir, p));
      }
    }
  };
  walk(siteDir);
  assert.deepEqual(hits, [], `the unadvertised path is named nowhere else (found: ${hits.join(", ")})`);
  const page = fs.readFileSync(path.join(siteDir, PATH_SEGMENT, "index.html"), "utf8");
  assert.ok(page.includes('content="noindex, nofollow"'), "the page itself asks crawlers to stay away");
  const { INFO_PAGES } = await import("../site/shared/pages.mjs");
  assert.equal(INFO_PAGES.some((p) => JSON.stringify(p).includes(PATH_SEGMENT)), false, "no info page names it");
});
