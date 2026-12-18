/* An Admin account's second way in (the owner, 9 October 2026: "the same master admin account, but have two
 * sign in methods one via password and one via SSO"). Signed in with the password, the Admin links their own
 * Badger Supports Connect account by one Connect round trip; from then on signing in with that Connect account
 * opens the Admin account. Linking needs the password session, in the same browser; the link is one-to-one;
 * the session ends when the Connect account is switched off, the link is removed or the Admin account is no
 * longer listed. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sql, cookieValue } from "./helpers.mjs";

const SITE = "http://localhost:8888";
const AUTH = "__Host-spill_auth", STAFF = "__Host-spill_staff";
const ADMIN = "fictional.admin@example.org", OTHER = "fictional.second@example.org";
const PASSWORD = "fictional-start-2";
// Connect lets an account sign in to SPILL only if it holds a SPILL role there (its spillSsoAuthorize), so the
// advisor's account holds one; linked, it opens the Admin account whatever that role is.
const ADVISOR = { sub: "sub_fx_advisor", email: "fictional.advisor@badgersupports.org", name: "Fictional Advisor", spillRoles: ["Associate Director of Badger SPILL"] };
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET", "INTRANET_SSO_SECRET", "INTRANET_CLIENT_ID",
  "SPILL_MASTER_ADMINS"];

let db, fake;
before(async () => {
  const secret = crypto.randomBytes(32).toString("hex"), sso = crypto.randomBytes(32).toString("hex");
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { "link-test": { secret } }, ssoSecret: sso,
    clients: { "badger-spill": { redirect: `${SITE}/api/auth/callback` } } });
  fake.state.addPerson({ ...ADVISOR });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: "link-test", INTRANET_SERVICE_SECRET: secret,
    INTRANET_SSO_SECRET: sso, INTRANET_CLIENT_ID: "badger-spill", SPILL_MASTER_ADMINS: `${ADMIN} ${OTHER}` });
  delete process.env.SPILL_TESTING_ALLOWED;
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ADMIN, PASSWORD);
  await seedMasterAccount(OTHER, PASSWORD);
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

/* Connect's half, for a member signed in there: a code for SPILL's callback. */
async function connectSignsIn(location, subject = ADVISOR.sub) {
  const q = new URLSearchParams(new URL(location).hash.slice(1));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject,
    client: q.get("client"), redirect: q.get("redirect"), state: q.get("state"), challenge: q.get("challenge"), nonce: q.get("nonce") }) }).then((x) => x.json());
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.redirect;
}

async function passwordSignIn(user) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const r = await api("auth.master", { user, password: PASSWORD });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, STAFF);
}

/* A whole Connect round trip: begun with `cookie` (an Admin session, to link) or none (to sign in). */
/* The browser coming back from Connect sends the state cookie (Lax) but not the Admin session cookie
 * (SameSite=Strict, and Connect is another site): finishing never sees `cookie`. `between` runs while the
 * member is on Connect; `otherBrowser` finishes without the state cookie. */
async function roundTrip({ link = false, cookie = "", subject = ADVISOR.sub, between, otherBrowser = false } = {}) {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
  const start = await go(`${SITE}/api/auth/login?${link ? "link=1" : "next=/portal/"}`, cookie);
  if (!start.location.startsWith(fake.url)) return { refusedAt: start.location };
  const back = await connectSignsIn(start.location, subject);
  if (between) await between();
  return go(back, otherBrowser ? "" : cookieValue(start.setCookies, AUTH));
}

const linkRow = async (user) => (await sql(`SELECT connect_subject, connect_label FROM master_accounts WHERE account = $1`, [user]))[0];

test("linking needs an Admin session opened with the password", async () => {
  const none = await roundTrip({ link: true });
  assert.equal(none.refusedAt, "/portal/#/account?connect=auth.link_signin", "nobody signed in");
  const RC = (await sql(`SELECT email FROM people WHERE account_kind = 'intranet' AND intranet_active LIMIT 1`))[0].email;
  const { sessionFor } = await import("./helpers.mjs");
  const staff = await roundTrip({ link: true, cookie: await sessionFor(RC) });
  assert.equal(staff.refusedAt, "/portal/#/account?connect=auth.link_signin", "a Connect person is no Admin");
});

test("an Admin links their Connect account; signing in with it then opens the Admin account, password still works", async () => {
  const admin = await passwordSignIn(ADMIN);
  // Finished in another browser, nothing is linked.
  const elsewhere = await roundTrip({ link: true, cookie: admin, otherBrowser: true });
  assert.match(elsewhere.location, /^\/portal\/#\/signin\?error=auth\.state_mismatch&ref=E117%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
  // Signed out of the Admin account while on Connect: nothing is linked.
  const spare = await passwordSignIn(ADMIN);
  const out = await roundTrip({ link: true, cookie: spare, between: async () => assert.equal((await api("auth.signout", {}, { cookie: spare })).ok, true) });
  assert.equal(out.location, "/portal/#/account?connect=auth.link_session");
  assert.equal((await linkRow(ADMIN)).connect_subject, null);

  const linked = await roundTrip({ link: true, cookie: admin });
  assert.equal(linked.location, "/portal/#/account?connect=linked");
  assert.equal(cookieValue(linked.setCookies, STAFF), "", "linking signs nobody in or out");
  assert.deepEqual(await linkRow(ADMIN), { connect_subject: ADVISOR.sub, connect_label: ADVISOR.email });
  const me = await api("me", {}, { cookie: admin });
  assert.deepEqual([me.master, me.connect.linked, me.connect.label, me.connect.viaConnect], [true, true, ADVISOR.email, false]);
  const shadow = (await sql(`SELECT id, profile_version FROM people WHERE intranet_subject = $1`, [ADVISOR.sub]))[0];
  assert.ok(shadow && Number.isFinite(Date.parse(shadow.profile_version)), "trusted link assertion supplies source-version shadow");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM supporters WHERE person_id=$1`,[shadow.id]))[0].n,0,"link creates no supporter");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { formSummaryFor, summaryShadow } = await import("../netlify/lib/domain/form-summary.mjs");
  const summary = await tx(async(t)=>formSummaryFor(t,await summaryShadow(t,shadow.id),{revision:"1"}));
  assert.equal(summary.access,"restricted","actual master principal wins over ordinary role and has no forms.own");
  assert.deepEqual(summary.forms,[]);
  assert.equal(summary.accountVersion,new Date(shadow.profile_version).toISOString());
  const masterId=(await sql(`SELECT id FROM people WHERE master_user=$1`,[ADMIN]))[0].id;
  assert.equal((await tx(t=>summaryShadow(t,masterId))).id,shadow.id,"master evidence refresh maps to linked source subject");
  assert.ok((await sql(`SELECT 1 FROM sync_outbox WHERE topic='membership_report' AND record_key=$1`,[String(shadow.id)])).length);

  const viaConnect = await roundTrip();
  assert.equal(viaConnect.location, "/portal/");
  const cookie = cookieValue(viaConnect.setCookies, STAFF);
  const as = await api("me", {}, { cookie });
  // The same Admin account, showing the Connect account's name (the owner, 17 October 2026: "my name on Badger Supports
  // Connect is not syncing down it still only says" the account name).
  assert.deepEqual([as.master, as.person.name, as.connect.viaConnect], [true, ADVISOR.name, true], "the same Admin account");
  assert.equal(me.person.name, ADVISOR.name, "taken when the link is made");
  const again = await passwordSignIn(ADMIN);
  assert.ok(again, "the password still signs in");
  assert.equal((await api("me", {}, { cookie: again })).person.name, ADVISOR.name, "and keeps the Connect name while linked");
  const audits = (await sql(`SELECT action, details FROM audit_log WHERE action IN ('auth.master_connect_link', 'auth.signin') ORDER BY at`)).map((a) => a.details.method || a.action);
  assert.ok(audits.includes("auth.master_connect_link") && audits.includes("master-connect"));

  // A session that came through Connect can't link (or relink) anything: linking proves the password.
  const relink = await roundTrip({ link: true, cookie });
  assert.equal(relink.refusedAt, "/portal/#/account?connect=auth.link_signin");
});

test("the feed carries a new Connect name, pronouns and photo to the linked Admin account", async () => {
  const { TASKS } = await import("../netlify/lib/domain/worker.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const { fictionalPhoto } = await import("../ops/fake-intranet.mjs");
  fake.state.setName(ADVISOR.sub, "Fictional Advisor Renamed", "Advisor");
  fake.state.people.get(ADVISOR.sub).pronouns = "they/them";
  fake.state.setPhoto(ADVISOR.sub, fictionalPhoto(3));
  await tx((t) => TASKS.accounts(t));
  const admin = await passwordSignIn(ADMIN);
  const me = await api("me", {}, { cookie: admin });
  assert.deepEqual([me.person.name, me.person.preferredName, me.person.pronouns], ["Fictional Advisor Renamed", "Advisor", "they/them"]);
  await tx((t) => TASKS.photos(t));
  const own = await api("people.photos", { ids: [me.person.id] }, { cookie: admin });
  assert.equal(own.photos.length, 1, "the Connect photo, fetched by the Connect account's subject");
  assert.equal(own.photos[0].src, fictionalPhoto(3));
});

test("one Connect account opens one Admin account", async () => {
  const other = await passwordSignIn(OTHER);
  const r = await roundTrip({ link: true, cookie: other });
  assert.equal(r.location, "/portal/#/account?connect=auth.link_taken");
  assert.equal((await linkRow(OTHER)).connect_subject, null);
});

test("the Connect session ends when the Connect account is switched off, and sign-in through it is refused", async () => {
  const cookie = cookieValue((await roundTrip()).setCookies, STAFF);
  assert.equal((await api("me", {}, { cookie })).ok, true);
  fake.state.deactivate(ADVISOR.sub);
  try {
    await sql(`UPDATE staff_sessions SET validated_at = NOW() - INTERVAL '1 day' WHERE via_connect_subject IS NOT NULL`);
    const after = await api("me", {}, { cookie });
    assert.equal(after.code, "auth.inactive", "revalidated with Connect, and ended");
    // Connect itself refuses a switched-off account a sign-in code; SPILL's own check (below) is the second line.
    await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.%'`);
    const start = await go(`${SITE}/api/auth/login?next=/portal/`);
    const q = new URLSearchParams(new URL(start.location).hash.slice(1));
    const refused = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: ADVISOR.sub,
      client: q.get("client"), redirect: q.get("redirect"), state: q.get("state"), challenge: q.get("challenge"), nonce: q.get("nonce") }) }).then((x) => x.json());
    assert.equal(refused.ok, false);
  } finally {
    fake.state.people.get(ADVISOR.sub).active = true;
  }
});

test("SPILL refuses a linked Connect account its own record shows switched off, even if Connect sent a code", async () => {
  const start = await go(`${SITE}/api/auth/login?next=/portal/`);
  const back = await connectSignsIn(start.location);
  fake.state.deactivate(ADVISOR.sub);      // switched off between the code and its exchange
  try {
    const done = await go(back, cookieValue(start.setCookies, AUTH));
    assert.match(done.location, /^\/portal\/#\/signin\?error=auth\./, done.location);
    assert.equal(cookieValue(done.setCookies, STAFF), "", "nobody signed in");
  } finally {
    fake.state.people.get(ADVISOR.sub).active = true;
  }
});

test("an Admin account no longer listed can't be opened through Connect", async () => {
  process.env.SPILL_MASTER_ADMINS = OTHER;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  try {
    const r = await roundTrip();
    assert.match(r.location, /^\/portal\/#\/signin\?error=auth\.inactive&ref=E106%20%C2%B7%20[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/, "the redirect names the error and carries its reference (the error-reference scheme, 4 December 2026)");
  } finally {
    process.env.SPILL_MASTER_ADMINS = `${ADMIN} ${OTHER}`;
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("unlinking ends every session that came through Connect at once; the Connect account then signs in as itself", async () => {
  const viaConnect = cookieValue((await roundTrip()).setCookies, STAFF);
  const admin = await passwordSignIn(ADMIN);
  const shadow=(await sql(`SELECT id FROM people WHERE intranet_subject=$1`,[ADVISOR.sub]))[0];
  const before=Number((await sql(`SELECT MAX(seq) AS n FROM sync_outbox WHERE topic='membership_report' AND record_key=$1`,[String(shadow.id)]))[0].n);
  const r = await api("auth.master.connect.unlink", {}, { cookie: admin });
  assert.equal(r.ok, true, JSON.stringify(r));
  const afterSeq=Number((await sql(`SELECT MAX(seq) AS n FROM sync_outbox WHERE topic='membership_report' AND record_key=$1`,[String(shadow.id)]))[0].n);
  assert.ok(afterSeq>before,"unlink replaces old linked-master metadata on existing worker channel");
  const { tx }=await import("../netlify/lib/db.mjs");const {formSummaryFor,summaryShadow}=await import("../netlify/lib/domain/form-summary.mjs");
  assert.equal((await tx(async(t)=>formSummaryFor(t,await summaryShadow(t,shadow.id),{revision:String(afterSeq)}))).access,"available","ordinary principal resumes after unlink");
  assert.equal((await linkRow(ADMIN)).connect_subject, null);
  assert.equal((await api("me", {}, { cookie: viaConnect })).code, "auth.expired", "ended at once");
  const after = await api("me", {}, { cookie: admin });
  assert.equal(after.connect.linked, false, "the password session stays");
  assert.deepEqual([after.person.name, after.person.pronouns, after.person.photo], [ADMIN, "", null], "the Admin account's own name again");
  const own = await roundTrip();
  const ownCookie = cookieValue(own.setCookies, STAFF);
  if (ownCookie) {
    const me = await api("me", {}, { cookie: ownCookie });
    assert.equal(me.master, false, "now the Connect account's own person, not the Admin account");
    assert.equal((await api("auth.master.connect.unlink", {}, { cookie: ownCookie })).ok, false, "only an Admin unlinks");
  } else {
    assert.match(own.location, /^\/portal\/#\/signin\?error=/, "not the Admin account");
  }
});
