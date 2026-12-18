/* THE REAL INTRANET, PATCHED — integrations/intranet/ applied to a scratch copy of the intranet and
 * driven through its own router on its own local database (PGlite, BSI_LOCAL_DB=1). SPILL's real
 * signer (netlify/lib/service-auth.mjs) and real assertion verifier (netlify/lib/intranet.mjs) are
 * used on this side, so a pass means the two halves interoperate, not just that each half agrees
 * with itself.
 *
 *   INTRANET_PATCHED_DIR=/path/to/patched/intranet node --test test/intranet/patched-intranet.test.mjs
 *
 * Skipped, saying so, when INTRANET_PATCHED_DIR is unset — the intranet is a separate repository and
 * is never modified from here. integrations/intranet/README.md says how to build the scratch copy.
 */

import test, { before } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import path from "node:path";
import { pathToFileURL } from "node:url";

const DIR = process.env.INTRANET_PATCHED_DIR || "";
const ORIGIN = "https://home.badgersupports.org";
const CALLBACK = "https://badgerspill.org/api/auth/callback";
const KEY_ID = "spill-2026a";
const SECRET = crypto.randomBytes(32).toString("hex");
const SSO = crypto.randomBytes(32).toString("hex");
const skip = DIR ? false : "INTRANET_PATCHED_DIR is not set — build the patched scratch copy (integrations/intranet/README.md §Verify) to run these";

let handler, sql, createSession, ROUTES, mod, signHeaders, verifyAssertion;
let cursorAfterFirstDrain = null;

before(async () => {
  if (!DIR) return;
  Object.assign(process.env, {
    BSI_LOCAL_DB: "1",
    SPILL_SERVICE_KEYS: JSON.stringify({ [KEY_ID]: { secret: SECRET } }),
    SPILL_SSO_SECRET: SSO,
    SPILL_SSO_CLIENTS: JSON.stringify({ "badger-spill": { redirect: [CALLBACK] } }),
    SPILL_SSO_ISSUER: ORIGIN,
    // SPILL's side, for its verifier:
    SPILL_ENV: "test", INTRANET_ORIGIN: ORIGIN, INTRANET_CLIENT_ID: "badger-spill", INTRANET_SSO_SECRET: SSO,
  });
  const imp = (p) => import(pathToFileURL(path.join(DIR, p)).href);
  mod = await imp("netlify/functions/api.mjs");
  handler = mod.default;
  ROUTES = mod.ROUTES;
  ({ sql } = await imp("netlify/lib/db.mjs"));
  ({ createSession } = await imp("netlify/lib/auth.mjs"));
  ({ signHeaders } = await import("../../netlify/lib/service-auth.mjs"));
  (await import("../../netlify/lib/config.mjs")).resetConfig();
  ({ verifyAssertion } = await import("../../netlify/lib/intranet.mjs"));

  const person = async (username, { name, tier = "member", active = true, mustChange = false, profile = {} }) => {
    await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
              VALUES (${username}, ${name}, ${tier}, ${active}, ${mustChange}, ${JSON.stringify(profile)}::jsonb)`;
  };
  const roster = { phone: "608-555-0199", payrollSlot: "10I PF", workdayId: "W123", tshirt: "M", expectedGrad: "Spring 2028", directorate: "Wellness & Support", pronouns: "they/them" };
  // Alice, Fay, Gus and Hal hold labels saved before 9 October 2026, when the intranet's list still
  // had them; everyone else holds one of SPILL's six roles as the intranet names them now.
  await person("alice@wisc.edu", { name: "Alice (Ally) Example", profile: { ...roster, spillRole: "Student Supporter" } });
  await person("bob@wisc.edu", { name: "Bob Norole", profile: { ...roster } });
  await person("cara@wisc.edu", { name: "Cara Coordinator", tier: "director", profile: { ...roster, spillRole: "SPILL Response Coordinator, Associate Director of Badger SPILL" } });
  await person("dev@wisc.edu", { name: "Dev Starter", mustChange: true, profile: { spillRole: "SPILL Student Supporter" } });
  await person("erin@wisc.edu", { name: "Erin Supporter", profile: { spillRole: "SPILL Student Supporter" } });
  await person("fay@wisc.edu", { name: "Fay Supporter", profile: { spillRole: "Student Supporter" } });
  await person("gus@wisc.edu", { name: "Gus Trainee", profile: { spillRole: "Trainee" } });
  await person("hal@wisc.edu", { name: "Hal Earlier", profile: { spillRole: "Response Coordinator, Leadership Reviewer" } });
  // Ivy holds only the general Coordinator, and her title names one of the six: neither is a SPILL role.
  await person("ivy@wisc.edu", { name: "Ivy General", profile: { spillRole: "Coordinator", internalTitle: "SPILL Operations Coordinator" } });
  await person("super@wisc.edu", { name: "Sam Super", tier: "super", profile: {} });
});

const cookies = new Map();
async function sessionFor(username) {
  if (cookies.has(username)) return cookies.get(username);
  const tier = (await sql`SELECT tier FROM people WHERE username = ${username}`)[0].tier;
  const token = await createSession(username, tier);
  const c = `bsi_sess=${token}`;
  cookies.set(username, c);
  const a = await call({ action: "acceptNotice" }, { cookie: c });
  assert.equal(a.ok, true, `privacy notice accepted for ${username}: ${JSON.stringify(a)}`);
  return c;
}

async function call(body, { cookie = "", signed = false, signOpts = {}, headers: override } = {}) {
  const raw = JSON.stringify(body);
  const headers = { "content-type": "text/plain;charset=UTF-8" };
  if (cookie) headers.cookie = cookie;
  if (signed) Object.assign(headers, override || signHeaders({ keyId: KEY_ID, secret: SECRET, path: "/api", body: raw, ...signOpts }));
  const res = await handler(new Request(`${ORIGIN}/api`, { method: "POST", headers, body: raw }));
  return res.json();
}
const signed = (body, o = {}) => call(body, { signed: true, ...o });

const b64u = (b) => b.toString("base64url");
function pkce() { const verifier = b64u(crypto.randomBytes(48)); return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") }; }

async function authorize(username, extra = {}) {
  const c = await sessionFor(username);
  const { verifier, challenge } = pkce();
  const state = b64u(crypto.randomBytes(18));
  const nonce = b64u(crypto.randomBytes(12));
  const r = await call({ action: "spillSsoAuthorize", client: "badger-spill", redirect: CALLBACK, state, challenge, nonce, ...extra }, { cookie: c });
  const code = r.ok ? new URL(r.redirect).searchParams.get("code") : null;
  return { r, code, verifier, nonce, state };
}

test("boot: the twelve SPILL actions are registered with their tiers and the router's own assertions still pass", { skip }, () => {
  const want = { spillOwnForms: "user", spillSsoAuthorize: "user", spillSsoToken: "public", spillAccountStatus: "public", spillAccountFeed: "public",
    spillReadinessUpdate: "public", spillResourceExport: "public", spillTrainingEvents: "public", adminSpillPublication: "admin", adminSaveSpillPublication: "admin",
    spillApplicantAccount: "public", spillAccountSetupLink: "public", spillAccountSetup: "public" };
  for (const [k, t] of Object.entries(want)) assert.equal(ROUTES[k] && ROUTES[k].tier, t, k);
  assert.ok(mod.ROUTES_TIER_REPORT.total >= Object.keys(want).length);
  assert.ok(mod.GRANTS_REPORT && mod.BOOT_REPORT);
});

test("SSO: authorize → token with PKCE → SPILL's own verifier accepts the assertion", { skip }, async () => {
  const { r, code, verifier, nonce, state } = await authorize("alice@wisc.edu");
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.redirect.startsWith(`${CALLBACK}?code=`));
  assert.equal(new URL(r.redirect).searchParams.get("state"), state);
  const out = await signed({ action: "spillSsoToken", client: "badger-spill", code, verifier, redirect: CALLBACK });
  assert.equal(out.ok, true, JSON.stringify(out));
  const a = verifyAssertion(out, { nonce });
  assert.equal(a.email, "alice@wisc.edu");
  assert.equal(a.name, "Ally Example");
  assert.equal(a.preferredName, "Ally");
  assert.equal(a.pronouns, "they/them");
  assert.deepEqual(a.spillRoles, ["SPILL Student Supporter"], "a label saved before 9 October 2026 crosses as its role");
  assert.match(a.sub, /^sub_[0-9a-f]{32}$/);
  for (const k of Object.keys(a)) assert.ok(["v", "iss", "aud", "iat", "exp", "nonce", "sub", "email", "aliases", "name", "preferredName", "pronouns", "active", "spillRoles", "profileVersion", "photoVersion", "spillAiPolicy", "method"].includes(k), `unexpected assertion field ${k}`);
  assert.equal(a.method, "password", "a code minted from an ordinary Connect session says so (INTRANET-API, `method`)");
  aiPolicyShape(a.spillAiPolicy);
  const row = (await sql`SELECT spill_exported_at FROM people WHERE username = 'alice@wisc.edu'`)[0];
  assert.ok(row.spill_exported_at, "SPILL now knows this person");
  // The code is spent: a second exchange is refused.
  const again = await signed({ action: "spillSsoToken", client: "badger-spill", code, verifier, redirect: CALLBACK });
  assert.equal(again.ok, false);
});

test("SSO: wrong verifier, wrong redirect, no role, must-change and not-agreed are all refused", { skip }, async () => {
  const w = await authorize("erin@wisc.edu");
  const bad = await signed({ action: "spillSsoToken", client: "badger-spill", code: w.code, verifier: pkce().verifier, redirect: CALLBACK });
  assert.equal(bad.ok, false);
  const redirect = await authorize("erin@wisc.edu", { redirect: "https://evil.example/api/auth/callback" });
  assert.equal(redirect.r.ok, false);
  const norole = await authorize("bob@wisc.edu");
  assert.equal(norole.r.ok, false);
  assert.equal(norole.r.noSpillRole, true);
  const starter = await authorize("dev@wisc.edu");
  assert.equal(starter.r.ok, false);
  assert.equal(starter.r.mustChange, true);
  // Signed in but has not agreed to the privacy notice: the router's own gate answers first.
  const token = await createSession("gus@wisc.edu", "member");
  const { challenge } = pkce();
  const r = await call({ action: "spillSsoAuthorize", client: "badger-spill", redirect: CALLBACK, state: b64u(crypto.randomBytes(18)), challenge }, { cookie: `bsi_sess=${token}` });
  assert.equal(r.ok, false);
  assert.equal(r.accept, true);
});

test("SSO: an account deactivated between authorize and token yields an inactive assertion SPILL refuses", { skip }, async () => {
  const { code, verifier, nonce } = await authorize("fay@wisc.edu");
  await sql`UPDATE people SET active = FALSE, updated_at = NOW() WHERE username = 'fay@wisc.edu'`;
  const out = await signed({ action: "spillSsoToken", client: "badger-spill", code, verifier, redirect: CALLBACK });
  assert.equal(out.ok, true);
  assert.equal(out.assertion.active, false);
  assert.throws(() => verifyAssertion(out, { nonce }), (e) => e.code === "auth.inactive");
  const status = await signed({ action: "spillAccountStatus", subjects: [out.assertion.sub, "sub_nobody"] });
  assert.equal(status.people[0].active, false);
  assert.equal(status.people[1].gone, true);
  await sql`UPDATE people SET active = TRUE, updated_at = NOW() WHERE username = 'fay@wisc.edu'`;
});

const PERSON_KEYS = ["sub", "email", "aliases", "name", "preferredName", "pronouns", "active", "spillRoles", "removedFromSpill", "updatedAt", "gone", "photoVersion",
  "spillAiPolicy"];
/* Contract §12, the other way (from 2026-10-17): absent (an intranet that doesn't send it yet), null, or exactly
 * { version, sha256, acceptedAt } for the member's agreement to the current version of spill-ai-use. */
function aiPolicyShape(v) {
  if (v === undefined || v === null) return;
  assert.deepEqual(Object.keys(v).sort(), ["acceptedAt", "sha256", "version"], "only these cross");
  assert.equal(typeof v.version, "string");
  assert.match(v.sha256, /^[0-9a-f]{64}$/);
  assert.ok(Number.isFinite(Date.parse(v.acceptedAt)), "an ISO time");
}
async function drain(since, limit) {
  const people = [];
  let cursor = since, pages = 0;
  for (;;) {
    const out = await signed({ action: "spillAccountFeed", since: cursor, limit });
    assert.equal(out.ok, true, JSON.stringify(out));
    people.push(...out.people);
    cursor = out.cursor;
    pages++;
    if (!out.more) break;
    assert.ok(pages < 50);
  }
  return { people, cursor, pages };
}

test("feed: SPILL people only, allowlisted fields only, paged without loss or repeats", { skip }, async () => {
  const { people, cursor, pages } = await drain(null, 2);
  assert.ok(pages >= 2);
  const emails = people.map((p) => p.email).sort();
  assert.deepEqual(emails, ["alice@wisc.edu", "cara@wisc.edu", "dev@wisc.edu", "erin@wisc.edu", "fay@wisc.edu", "gus@wisc.edu", "hal@wisc.edu"],
    "Ivy's general Coordinator names no SPILL role, and SPILL has never been told about her");
  for (const p of people) for (const k of Object.keys(p)) assert.ok(PERSON_KEYS.includes(k), `field ${k} must not cross`);
  for (const p of people) aiPolicyShape(p.spillAiPolicy);
  const raw = JSON.stringify(people);
  for (const leak of ["608-555-0199", "10I PF", "W123", "Wellness", "director", "Spring 2028"]) assert.ok(!raw.includes(leak), `${leak} leaked`);
  const cara = people.find((p) => p.email === "cara@wisc.edu");
  assert.deepEqual(cara.spillRoles, ["Associate Director of Badger SPILL", "SPILL Response Coordinator"], "in the roster's order");
  const quiet = await signed({ action: "spillAccountFeed", since: cursor, limit: 10 });
  assert.equal(quiet.people.length, 0);
  cursorAfterFirstDrain = cursor;
});

/* The owner's rulings of 9 October 2026: SPILL has exactly six roles, and they are the only labels the
   intranet holds and sends. Its older labels read as their roles (Student Supporter and Trainee as SPILL
   Student Supporter, Response Coordinator as SPILL Response Coordinator); the general Coordinator and
   SPILL's retired permission types (Leadership Reviewer and the rest) give none. */
test("roles: only SPILL's six labels cross, the intranet's list is SPILL's, and an older label reads as its role", { skip }, async () => {
  const { SPILL_LABELS, rolesFromLabels } = await import("../../netlify/lib/roles.mjs");
  const { SPILL_ROLES } = await import(pathToFileURL(path.join(DIR, "netlify/lib/store.mjs")).href);
  assert.deepEqual(SPILL_ROLES, [...SPILL_LABELS], "the intranet's closed list is SPILL's six labels, spelled and ordered alike");

  const { people } = await drain(null, 500);
  for (const p of people) for (const r of p.spillRoles) assert.ok(SPILL_LABELS.includes(r), `${p.email} sent ${r}`);
  const by = (email) => people.find((p) => p.email === email);
  assert.deepEqual(by("fay@wisc.edu").spillRoles, ["SPILL Student Supporter"]);
  assert.deepEqual(by("gus@wisc.edu").spillRoles, ["SPILL Student Supporter"], "a trainee is a Student Supporter not yet activated");
  assert.deepEqual(by("hal@wisc.edu").spillRoles, ["SPILL Response Coordinator"], "Leadership Reviewer gives nothing");
  assert.deepEqual(rolesFromLabels(by("cara@wisc.edu").spillRoles), ["associate_director", "response_coordinator"], "SPILL reads every label it is sent");
  assert.equal(by("ivy@wisc.edu"), undefined);

  const { code, verifier, nonce } = await authorize("hal@wisc.edu");
  const out = await signed({ action: "spillSsoToken", client: "badger-spill", code, verifier, redirect: CALLBACK });
  assert.deepEqual(verifyAssertion(out, { nonce }).spillRoles, ["SPILL Response Coordinator"]);
  const general = await authorize("ivy@wisc.edu");
  assert.equal(general.r.ok, false);
  assert.equal(general.r.noSpillRole, true, "the general Coordinator alone is no way into SPILL, whatever her title says");

  // The correction of 9 October 2026: a director may edit a title, but only a super admin may give a SPILL
  // role, by ticking one of the six on the person's page. Until then she has none.
  const tick = { action: "adminSavePerson", username: "ivy@wisc.edu", roles: { spillRole: { add: ["SPILL Operations Coordinator"] } } };
  const byDirector = await call(tick, { cookie: await sessionFor("cara@wisc.edu") });
  assert.deepEqual([byDirector.ok, byDirector.changed, byDirector.ignored], [true, [], ["SPILL role"]],
    `a director's tick is dropped and named, never saved: ${JSON.stringify(byDirector)}`);
  const stillNone = await authorize("ivy@wisc.edu");
  assert.equal(stillNone.r.noSpillRole, true, "a director's tick gives no role");
  const bySuper = await call(tick, { cookie: await sessionFor("super@wisc.edu") });
  assert.equal(bySuper.ok, true, JSON.stringify(bySuper));
  const ticked = await authorize("ivy@wisc.edu");
  assert.equal(ticked.r.ok, true, JSON.stringify(ticked.r));
  const out2 = await signed({ action: "spillSsoToken", client: "badger-spill", code: ticked.code, verifier: ticked.verifier, redirect: CALLBACK });
  const roles = verifyAssertion(out2, { nonce: ticked.nonce }).spillRoles;
  assert.deepEqual(roles, ["SPILL Operations Coordinator"], "the role the super admin ticked, and only it");
  assert.deepEqual(rolesFromLabels(roles), ["operations_coordinator"]);
});

test("subject: immutable to a direct update; a merge carries it to the kept account", { skip }, async () => {
  const before = (await sql`SELECT subject FROM people WHERE username = 'alice@wisc.edu'`)[0].subject;
  await assert.rejects(() => sql`UPDATE people SET subject = 'sub_forged' WHERE username = 'alice@wisc.edu'`, /permanent/);
  // Alice gets a new address: a new intranet account absorbs the old one (the intranet's merge path).
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES ('alice.new@badgersupports.org', 'Alice (Ally) Example', 'member', TRUE, FALSE, '{}'::jsonb)`;
  const su = await sessionFor("super@wisc.edu");
  const merged = await call({ action: "adminMergePeople", keep: "alice.new@badgersupports.org", absorb: "alice@wisc.edu" }, { cookie: su });
  assert.equal(merged.ok, true, JSON.stringify(merged));
  const kept = (await sql`SELECT subject, profile FROM people WHERE username = 'alice.new@badgersupports.org'`)[0];
  assert.equal(kept.subject, before, "same person, same subject");
  assert.equal(kept.profile.spillRole, "SPILL Student Supporter", "the role came across with the merge, under its name today");
  const moves = await sql`SELECT * FROM spill_subject_moves WHERE subject = ${before}`;
  assert.equal(moves.length, 1);
  const status = await signed({ action: "spillAccountStatus", subjects: [before] });
  assert.equal(status.people[0].email, "alice.new@badgersupports.org");
  assert.ok(status.people[0].aliases.includes("alice@wisc.edu"));
  // Two SPILL-linked accounts are not merged here.
  const both = await call({ action: "adminMergePeople", keep: "erin@wisc.edu", absorb: "fay@wisc.edu" }, { cookie: su });
  assert.equal(both.ok, false);
  assert.match(both.error, /Badger SPILL/);
});

test("feed: an address change, a lost role and a deletion all reach SPILL", { skip }, async () => {
  const start = cursorAfterFirstDrain;
  await sql`UPDATE people SET profile = profile - 'spillRole', updated_at = NOW() WHERE username = 'erin@wisc.edu'`;
  await sql`DELETE FROM people WHERE username = 'gus@wisc.edu'`;
  const { people } = await drain(start, 3);
  const by = (pred) => people.filter(pred);
  const alice = by((p) => p.email === "alice.new@badgersupports.org");
  assert.equal(alice.length, 1);
  assert.ok(alice[0].aliases.includes("alice@wisc.edu"));
  assert.equal(by((p) => p.email === "alice@wisc.edu" && p.gone).length, 0, "the merge did not report Alice as deleted");
  assert.equal(by((p) => p.email === "erin@wisc.edu")[0].removedFromSpill, true);
  assert.equal(by((p) => p.email === "gus@wisc.edu")[0].gone, true);
});

const RESOURCE_KEYS = ["id", "name", "aka", "summary", "bestFor", "nextStep", "limitations", "action", "url", "contact", "location", "hours", "afterHours",
  "cost", "eligibility", "languages", "accessibility", "categories", "primaryCategory", "modality", "audience", "availability", "verifiedAt", "revision"];

test("resources: only approved, visible records, allowlisted fields, runtime replacement wins, `unchanged` on repeat", { skip }, async () => {
  const empty = await signed({ action: "spillResourceExport", since: null });
  assert.equal(empty.ok, true);
  assert.equal(empty.resources.length, 0, "nothing is exported until something is approved");
  assert.equal(empty.publication.count, 0);

  const admin = await sessionFor("cara@wisc.edu");
  const unknownId = await call({ action: "adminSaveSpillPublication", approvedIds: ["no-such-resource"], expectedVersion: 0 }, { cookie: admin });
  assert.equal(unknownId.ok, false);
  const ids = ["mental-health-services", "osas", "mhs-let-s-talk"];
  const saved = await call({ action: "adminSaveSpillPublication", approvedIds: ids, expectedVersion: 0 }, { cookie: admin });
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const stale = await call({ action: "adminSaveSpillPublication", approvedIds: ids, expectedVersion: 0 }, { cookie: admin });
  assert.equal(stale.ok, false, "a second editor working from the old version is stopped");

  const shipped = await signed({ action: "spillResourceExport", since: null });
  assert.deepEqual(shipped.resources.map((r) => r.id).sort(), [...ids].sort());
  for (const r of shipped.resources) assert.deepEqual(Object.keys(r).sort(), [...RESOURCE_KEYS].sort());
  const mhs = shipped.resources.find((r) => r.id === "mental-health-services");
  assert.equal(mhs.summary.length > 10, true);
  assert.ok(!("terms" in mhs) && !("tags" in mhs) && !("rank" in mhs) && !("hidden" in mhs));
  const repeat = await signed({ action: "spillResourceExport", since: shipped.catalogVersion });
  assert.equal(repeat.unchanged, true);
  assert.equal(repeat.resources, undefined);

  // A director's runtime replacement: one record edited, one hidden. The export follows it.
  const base = (await import(pathToFileURL(path.join(DIR, "netlify/lib/builtin-resources.mjs")).href)).BUILTIN_RESOURCES;
  const items = base.items.map((it) => (it.id === "osas" ? { ...it, hidden: 1 } : it.id === "mental-health-services" ? { ...it, name: "Mental Health Services (edited)" } : it));
  await sql`INSERT INTO kv (key, value, updated_at) VALUES ('resources', ${JSON.stringify({ items })}::jsonb, NOW())
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`;
  const runtime = await signed({ action: "spillResourceExport", since: shipped.catalogVersion });
  assert.equal(runtime.unchanged, false);
  const rIds = runtime.resources.map((r) => r.id).sort();
  assert.deepEqual(rIds, ["mental-health-services", "mhs-let-s-talk"], "hidden is excluded even though approved");
  assert.equal(runtime.resources.find((r) => r.id === "mental-health-services").name, "Mental Health Services (edited)");
  assert.notEqual(runtime.resources.find((r) => r.id === "mental-health-services").revision, mhs.revision);
  assert.equal(runtime.publication.count, 2);
  assert.equal(runtime.publication.approved, 3);
});

const TRAINING_KEYS = ["id", "name", "date", "endDate", "start", "end", "startUtc", "endUtc", "location", "whoFor", "description", "signupUrl", "full"];

test("training: only published SPILL sessions that haven't ended, allowlisted fields, the event's own sign-up link, `unchanged` on repeat", { skip }, async () => {
  const { saveEvent } = await import(pathToFileURL(path.join(DIR, "netlify/lib/evstore.mjs")).href);
  const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const base = { status: "published", start: "18:00", end: "20:00", location: "Fictional Hall 101", whoFor: "New Student Supporters",
    description: "<p>Fictional <strong>training</strong>.</p>", signupUrl: "https://forms.example.org/fictional-training", contact: "cara@wisc.edu", rsvps: ["alice@wisc.edu"] };
  await saveEvent({ ...base, id: "ev-spill-next", name: "Fictional SPILL training", date: day(7), spill: true });
  await saveEvent({ ...base, id: "ev-spill-past", name: "Past SPILL training", date: day(-7), spill: true });
  await saveEvent({ ...base, id: "ev-spill-draft", name: "Draft SPILL training", date: day(9), spill: true, status: "draft" });
  await saveEvent({ ...base, id: "ev-other", name: "Not a SPILL event", date: day(8), spill: false });

  const out = await signed({ action: "spillTrainingEvents", since: null });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual(out.events.map((e) => e.id), ["ev-spill-next"], "past, draft and non-SPILL events stay behind");
  const e = out.events[0];
  assert.deepEqual(Object.keys(e).sort(), [...TRAINING_KEYS].sort(), "nothing else crosses: no contact, no sign-ups");
  assert.equal(e.signupUrl, base.signupUrl);
  assert.equal(e.description, "Fictional training.");
  assert.equal(JSON.stringify(out).includes("@wisc.edu"), false);
  const again = await signed({ action: "spillTrainingEvents", since: out.version });
  assert.deepEqual([again.unchanged, again.events], [true, undefined]);
  const unsigned = await call({ action: "spillTrainingEvents", since: null });
  const unknown = await call({ action: "noSuchActionAtAll" });
  assert.deepEqual(unsigned, unknown, "unsigned, it answers exactly like an unknown action");
});

test("readiness write-back: one display field, no other change, no feed churn", { skip }, async () => {
  const row = (await sql`SELECT subject, profile, updated_at FROM people WHERE username = 'cara@wisc.edu'`)[0];
  const out = await signed({ action: "spillReadinessUpdate", updates: [
    { sub: row.subject, status: "active", label: "Student Supporter · active 2026-27", programYear: "2026-27", updatedAt: new Date().toISOString() },
    { sub: "sub_nobody", status: "active", label: "x", programYear: "2026-27", updatedAt: new Date().toISOString() },
  ] });
  assert.equal(out.ok, true);
  assert.equal(out.applied, 1);
  assert.deepEqual(out.unknown, ["sub_nobody"]);
  const after = (await sql`SELECT profile, updated_at FROM people WHERE username = 'cara@wisc.edu'`)[0];
  assert.equal(after.profile.spillStatus.status, "active");
  const { spillStatus, ...rest } = after.profile;
  const { spillStatus: _ignored, ...restBefore } = row.profile;
  assert.deepEqual(rest, restBefore, "no other profile key changed");
  assert.equal(new Date(after.updated_at).getTime(), new Date(row.updated_at).getTime(), "updated_at untouched");
});

test("the lock: bad signature, replay and stale timestamp answer exactly like an unknown action", { skip }, async () => {
  const unknown = await call({ action: "noSuchActionAtAll" });
  const body = { action: "spillAccountStatus", subjects: ["sub_nobody"] };
  assert.deepEqual(await call(body, { signed: true, signOpts: { secret: "y".repeat(64) } }), unknown);
  const raw = JSON.stringify(body);
  const h = signHeaders({ keyId: KEY_ID, secret: SECRET, path: "/api", body: raw });
  assert.equal((await call(body, { signed: true, headers: h })).ok, true);
  assert.deepEqual(await call(body, { signed: true, headers: h }), unknown, "a replayed nonce");
  assert.deepEqual(await call(body, { signed: true, signOpts: { now: Date.now() - 10 * 60 * 1000 } }), unknown, "a stale timestamp");
  assert.deepEqual(await call(body), unknown, "no signature at all");
});

/* ---------------------------------------------------------------- accounts SPILL makes (8 October 2026) */

const SPILL_PORTAL = "https://badgerspill.org/portal/";

test("applicant account: made once as a password-less SPILL Student Supporter, found again by address or alias, never for a switched-off account", { skip }, async () => {
  const unknown = await call({ action: "noSuchActionAtAll" });
  assert.deepEqual(await call({ action: "spillApplicantAccount", email: "new.one@wisc.edu" }), unknown, "unsigned: like an unknown action");
  assert.equal((await signed({ action: "spillApplicantAccount", email: "not an address" })).ok, false);

  const made = await signed({ action: "spillApplicantAccount", email: "New.One@wisc.edu", name: "Nova <b>New</b>", pronouns: "she/her", applicant: "AP-FX000001" });
  assert.equal(made.ok, true, JSON.stringify(made));
  assert.equal(made.outcome, "created");
  assert.deepEqual([made.person.email, made.person.name, made.person.pronouns, made.person.spillRoles, made.person.active], ["new.one@wisc.edu", "Nova bNew/b", "she/her", ["SPILL Student Supporter"], true]);
  for (const k of Object.keys(made.person)) assert.ok(PERSON_KEYS.includes(k), `unexpected person field ${k}`);
  const row = (await sql`SELECT tier, active, must_change, spill_exported_at FROM people WHERE username = 'new.one@wisc.edu'`)[0];
  assert.deepEqual([row.tier, row.active, row.must_change, !!row.spill_exported_at], ["member", true, true, true]);
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM credentials WHERE username = 'new.one@wisc.edu'`)[0].n, 0, "no password of any kind");
  assert.equal((await sql`SELECT applicant FROM spill_accounts_made WHERE username = 'new.one@wisc.edu'`)[0].applicant, "AP-FX000001");

  const again = await signed({ action: "spillApplicantAccount", email: "new.one@wisc.edu", name: "Someone Else" });
  assert.deepEqual([again.outcome, again.person.sub, again.person.name], ["existing", made.person.sub, "Nova bNew/b"], "asked twice: one account, unchanged");

  // An existing member with no SPILL role gains SPILL Student Supporter and nothing else; one with a role keeps theirs.
  await sql`INSERT INTO person_alias (alias, username, note) VALUES ('bob.alias@wisc.edu', 'bob@wisc.edu', 'fixture')`;
  const bob = await signed({ action: "spillApplicantAccount", email: "bob.alias@wisc.edu", name: "Bob" });
  assert.deepEqual([bob.outcome, bob.person.email, bob.person.spillRoles], ["existing", "bob@wisc.edu", ["SPILL Student Supporter"]]);
  const bobRow = (await sql`SELECT name, profile FROM people WHERE username = 'bob@wisc.edu'`)[0];
  assert.deepEqual([bobRow.name, bobRow.profile.phone], ["Bob Norole", "608-555-0199"], "no other field touched");
  const cara = await signed({ action: "spillApplicantAccount", email: "cara@wisc.edu" });
  assert.deepEqual(cara.person.spillRoles, ["Associate Director of Badger SPILL", "SPILL Response Coordinator"]);

  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES ('gone.member@wisc.edu', 'Gone Member', 'member', FALSE, FALSE, '{}'::jsonb)`;
  const off = await signed({ action: "spillApplicantAccount", email: "gone.member@wisc.edu" });
  assert.deepEqual(off, { ok: true, outcome: "inactive" }, "a director decides; nothing about the person crosses");
  assert.equal((await sql`SELECT active FROM people WHERE username = 'gone.member@wisc.edu'`)[0].active, false);

  // The new account is in the feed like every SPILL person.
  const { people: feed } = await drain(null, 500);
  assert.ok(feed.some((p) => p.email === "new.one@wisc.edu" && p.spillRoles.includes("SPILL Student Supporter")));
});

test("set-up link: only for an account SPILL made with no password yet; the page sets it once, then the person signs in normally", { skip }, async () => {
  const sub = (await sql`SELECT subject FROM people WHERE username = 'new.one@wisc.edu'`)[0].subject;
  const bobSub = (await sql`SELECT subject FROM people WHERE username = 'bob@wisc.edu'`)[0].subject;
  assert.deepEqual(await signed({ action: "spillAccountSetupLink", sub: bobSub }), { ok: true, notOurs: true }, "SPILL didn't make Bob's account");
  assert.deepEqual(await signed({ action: "spillAccountSetupLink", sub: "sub_nobody" }), { ok: true, notOurs: true });

  const link = await signed({ action: "spillAccountSetupLink", sub, returnTo: "https://badgerspill.org/join/" });
  assert.equal(link.ok, true, JSON.stringify(link));
  assert.ok(link.url.startsWith(`${ORIGIN}/spill-welcome.html#t=`), link.url);
  const token = new URL(link.url).hash.slice(3);
  const evil = new URL((await signed({ action: "spillAccountSetupLink", sub, returnTo: "https://evil.example/portal/" })).url).hash.slice(3);

  const peek = await call({ action: "spillAccountSetup", token });
  assert.deepEqual(peek, { ok: true, email: "new.one@wisc.edu", name: "Nova bNew/b", next: SPILL_PORTAL });
  assert.equal((await call({ action: "spillAccountSetup", token: evil })).next, "", "never sends anyone to a site it doesn't trust");
  assert.equal((await call({ action: "spillAccountSetup", token: "x".repeat(43) })).ok, false);
  assert.equal((await call({ action: "spillAccountSetup", token, password: "short" })).ok, false);

  const set = await call({ action: "spillAccountSetup", token, password: "a fictional passphrase" });
  assert.deepEqual(set, { ok: true, next: SPILL_PORTAL });
  const row = (await sql`SELECT must_change FROM people WHERE username = 'new.one@wisc.edu'`)[0];
  assert.equal(row.must_change, false);
  assert.deepEqual((await sql`SELECT kind FROM credentials WHERE username = 'new.one@wisc.edu'`).map((r) => r.kind), ["own"]);
  assert.equal((await call({ action: "spillAccountSetup", token, password: "another fictional one" })).ok, false, "spent");
  assert.equal((await call({ action: "spillAccountSetup", token: evil })).ok, false, "every other link for them is spent too");
  assert.deepEqual(await signed({ action: "spillAccountSetupLink", sub }), { ok: true, ready: true });

  // Then the ordinary sign-in works, and SPILL sign-in no longer says "set your password first".
  const login = await call({ action: "login", username: "new.one@wisc.edu", password: "a fictional passphrase", geo: "US" });
  assert.equal(login.ok, true, JSON.stringify(login));
  const sso = await authorize("new.one@wisc.edu");
  assert.equal(sso.r.ok, true, JSON.stringify(sso.r));
});

test("set-up link: an expired one is refused; the password floor is the intranet's own", { skip }, async () => {
  const made = await signed({ action: "spillApplicantAccount", email: "late.one@wisc.edu", name: "Late One", applicant: "AP-FX000002" });
  const link = await signed({ action: "spillAccountSetupLink", sub: made.person.sub });
  const token = new URL(link.url).hash.slice(3);
  await sql`UPDATE spill_setup_links SET expires_at = NOW() - INTERVAL '1 second'`;
  assert.equal((await call({ action: "spillAccountSetup", token })).ok, false);
  const fs = await import("node:fs");
  const api = fs.readFileSync(path.join(DIR, "netlify/functions/api.mjs"), "utf8");
  const spill = await import(pathToFileURL(path.join(DIR, "netlify/actions/spill.mjs")).href);
  assert.equal(spill.MIN_PASSWORD_LEN, Number(/const MIN_PASSWORD_LEN = (\d+);/.exec(api)[1]));
});


/* ---------------------------------------------------------------- contract 2026-10-09.2: the SSID and the profile */
// The intranet's half of 2026-10-09.2, asked of it on 9 October 2026. Until its branch keeps `ssid` and
// `profile`, these two fail: they are the acceptance checks for that change.

test("readiness write-back keeps the SSID for display, and stores anything that isn't one as null", { skip }, async () => {
  const row = (await sql`SELECT subject FROM people WHERE username = 'cara@wisc.edu'`)[0];
  const send = (ssid) => signed({ action: "spillReadinessUpdate", updates: [
    { sub: row.subject, status: "active", label: "Student Supporter · active 2026-27", programYear: "2026-27", ssid, updatedAt: new Date().toISOString() }] });
  const ssidNow = async () => (await sql`SELECT profile FROM people WHERE username = 'cara@wisc.edu'`)[0].profile.spillStatus.ssid;
  assert.equal((await send("#4101")).applied, 1);
  assert.equal(await ssidNow(), "#4101");
  await send("4101<b>");
  assert.equal(await ssidNow(), null);
  await send("#4101");
  await send(null);
  assert.equal(await ssidNow(), null, "an update without an ID clears it");
});

test("an account SPILL makes starts with the applicant's profile answers; an existing one keeps every field it has", { skip }, async () => {
  const profile = { phone: "608-555-0142", expectedGrad: "Spring 2029", tshirt: "M", majors: "Fictional Studies", favProgram: "Badger SPILL",
    funFact: "Has a fictional fun fact.", bio: "A fictional biography.", instagram: "@fictional.profile", linkedin: "https://www.linkedin.com/in/fictional-profile" };
  const made = await signed({ action: "spillApplicantAccount", email: "profile.one@wisc.edu", name: "Pat Profile", pronouns: "they/them", applicant: "AP-FX000003", profile });
  assert.equal(made.outcome, "created", JSON.stringify(made));
  for (const k of Object.keys(made.person)) assert.ok(PERSON_KEYS.includes(k), `unexpected person field ${k}: the profile never crosses back`);
  const p = (await sql`SELECT profile FROM people WHERE username = 'profile.one@wisc.edu'`)[0].profile;
  for (const k of ["expectedGrad", "tshirt", "majors", "favProgram", "funFact", "bio", "instagram", "linkedin"]) assert.equal(p[k], profile[k], k);
  assert.equal(String(p.phone || "").replace(/\D/g, ""), "6085550142", "the phone, in the roster's own format");

  const before = (await sql`SELECT profile FROM people WHERE username = 'bob@wisc.edu'`)[0].profile;
  const bob = await signed({ action: "spillApplicantAccount", email: "bob@wisc.edu", profile: { ...profile, phone: "608-555-0000", tshirt: "XL", expectedGrad: "Fall 2030" } });
  assert.equal(bob.outcome, "existing");
  const after = (await sql`SELECT profile FROM people WHERE username = 'bob@wisc.edu'`)[0].profile;
  assert.deepEqual([after.phone, after.tshirt, after.expectedGrad, after.payrollSlot], [before.phone, before.tshirt, before.expectedGrad, before.payrollSlot], "what the roster holds stays");
  assert.equal(after.majors, "Fictional Studies", "a blank field is filled");

  assert.deepEqual(await signed({ action: "spillApplicantAccount", email: "gone.member@wisc.edu", profile }), { ok: true, outcome: "inactive" });
  assert.equal((await sql`SELECT profile FROM people WHERE username = 'gone.member@wisc.edu'`)[0].profile.majors, undefined, "nothing is written for a switched-off account");
});


test("own forms: actual SPILL producer signs metadata for the real private Connect consumer", { skip }, async () => {
  const h = await import("../helpers.mjs");
  const source = await h.freshDatabase();
  try {
    await h.loadApp(); await h.seed();
    Object.assign(process.env, { SPILL_SERVICE_KEYS: JSON.stringify({ [KEY_ID]: { secret: SECRET } }),
      INTRANET_ORIGIN: ORIGIN, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
    (await import("../../netlify/lib/config.mjs")).resetConfig();
    const target = (await sql`SELECT subject, updated_at FROM people WHERE username = 'cara@wisc.edu'`)[0];
    const sourceId = await h.personId("morgan.lee@example.org");
    await h.sql(`UPDATE people SET account_kind = 'intranet', intranet_subject = $2, profile_version = $3 WHERE id = $1`,
      [sourceId, target.subject, new Date(target.updated_at).toISOString()]);
    await h.setSettingRaw("membership.new_requirements", {});
    const { ingestEvents } = await import("../../netlify/lib/domain/readiness.mjs");
    const { tx: sourceTx } = await import("../../netlify/lib/db.mjs");
    await sourceTx((db) => ingestEvents(db, [{sourceEventId:"summary:optional-e2e",email:"morgan.lee@example.org",kind:"resource_form",value:true,occurredAt:new Date().toISOString()}]));
    const { setIntranetFetch } = await import("../../netlify/lib/intranet.mjs");
    setIntranetFetch((url, opts) => handler(new Request(url, opts)));
    const { tx } = await import("../../netlify/lib/db.mjs");
    const { readinessWriteBack } = await import("../../netlify/lib/domain/worker.mjs");
    await tx((db) => readinessWriteBack(db));
    const mine = await call({ action: "spillOwnForms" }, { cookie: await sessionFor("cara@wisc.edu") });
    assert.equal(mine.state, "available", JSON.stringify(mine));
    assert.equal(mine.summary.forms.length, 3);
    assert.deepEqual(mine.summary.forms.map((f)=>[f.key,f.required,f.completed]),[["topic_form",false,false],["resource_form",false,true],["onboarding_form",false,false]],"actual optional source evidence survives the signed seam");
    assert.equal((await sql`SELECT profile->'spillStatus'->>'status' AS status FROM people WHERE username = 'cara@wisc.edu'`)[0].status, "none");
    assert.equal(JSON.stringify(mine).includes("morgan.lee"), false);
    assert.equal(/"(answers|files|uploads|responseId|email|sub|subject)"/.test(JSON.stringify(mine)), false);
  } finally { await source.close(); await h.closeAdmin(); }
});

test("own forms: two users, forbidden selectors and all general projections remain isolated", { skip }, async () => {
  const own = await call({ action: "spillOwnForms" }, { cookie: await sessionFor("cara@wisc.edu") });
  assert.equal(own.state, "available");
  const transport = await call({ action: "spillOwnForms", token: "cookie-session" }, { cookie: await sessionFor("cara@wisc.edu") });
  assert.equal(transport.state, "available", "real client token transport is accepted");
  const other = await call({ action: "spillOwnForms" }, { cookie: await sessionFor("bob@wisc.edu") });
  assert.equal(other.state, "missing"); assert.equal(other.summary, null);
  for (const selector of [{ username: "cara@wisc.edu" }, { sub: "other" }, { subject: "other" }, { email: "cara@wisc.edu" }, { personId: "other" }]) {
    const out = await call({ action: "spillOwnForms", ...selector }, { cookie: await sessionFor("bob@wisc.edu") });
    assert.equal(out.ok, false, JSON.stringify(out)); assert.equal(out.summary, undefined);
  }
  const before = await sql`SELECT profile FROM people WHERE username = 'cara@wisc.edu'`;
  for (const action of ["directory", "me"]) {
    const out = await call({ action }, { cookie: await sessionFor("cara@wisc.edu") });
    assert.equal(JSON.stringify(out).includes('"formsSummary"'), false);
    assert.equal(JSON.stringify(out).includes('"formsVersion"'), false);
  }
  const admin = await call({ action: "adminPerson", username: "cara@wisc.edu" }, { cookie: await sessionFor("super@wisc.edu") });
  assert.equal(JSON.stringify(admin).includes('"formsVersion"'), false);
  assert.deepEqual(await sql`SELECT profile FROM people WHERE username = 'cara@wisc.edu'`, before, "own reads and denied selectors never write profiles");
});

test("own forms: payload allowlist, stale account binding, replay and checked-time ordering fail closed", { skip }, async () => {
  const p = (await sql`SELECT subject, updated_at FROM people WHERE username = 'cara@wisc.edu'`)[0];
  const cache = (await sql`SELECT summary FROM spill_own_forms WHERE subject = ${p.subject}`)[0].summary;
  const send = (formsSummary, opts = {}) => signed({ action: "spillReadinessUpdate", updates: [{ sub: p.subject,
    status: "none", label: "", programYear: cache.programYear, updatedAt: new Date().toISOString(), formsSummary }] }, opts);
  const checkAt = new Date(Date.now() + 1000).toISOString();
  const valid = { ...cache, revision: "1", checkedAt: checkAt };
  assert.equal((await send(valid)).forms.applied, 1, "a rebuilt source with a smaller seq is accepted when newly checked");
  assert.equal((await send({ ...cache, revision: "99999999" })).forms.older, 1, "older checkedAt cannot win with a higher sequence");
  assert.equal((await send(valid)).forms.older, 1, "same delivery cannot overwrite");
  for (const patch of [{ answers: {} }, { uploads: [] }, { accountVersion: null }, { checkedAt: null }, { revision: 1 },
    { checkedAt: new Date(Date.now() + 600000).toISOString() }, { checkedAt: "2020-01-01T00:00:00.000Z" },
    { forms: valid.forms.map((f, i) => i ? f : { ...f, path: "/portal/#/cases/private" }) },
    { forms: valid.forms.map((f, i) => i ? f : { ...f, answers: {} }) }]) {
    const out = await send({ ...valid, ...patch }); assert.equal(out.forms.refused, 1, JSON.stringify(out));
  }
  await sql`UPDATE people SET updated_at = updated_at + INTERVAL '1 second' WHERE username = 'cara@wisc.edu'`;
  assert.equal((await send({ ...valid, checkedAt: new Date(Date.now() + 2000).toISOString() })).forms.stale, 1, "a delayed source account version is rejected");
  assert.equal((await call({ action: "spillOwnForms" }, { cookie: await sessionFor("cara@wisc.edu") })).state, "stale");
  const raw = JSON.stringify({ action: "spillReadinessUpdate", updates: [] });
  const headers = signHeaders({ keyId: KEY_ID, secret: SECRET, path: "/api", body: raw });
  assert.equal((await call(JSON.parse(raw), { signed: true, headers })).ok, true);
  assert.deepEqual(await call(JSON.parse(raw), { signed: true, headers }), await call({ action: "noSuchActionAtAll" }));
});

test("own forms: private cache follows a carried subject across merge", { skip }, async () => {
  await sql`INSERT INTO people (username,name,tier,profile) VALUES ('own-keep@example.org','Own Keep','member','{}'::jsonb)`;
  await sql`INSERT INTO people (username,name,tier,profile,spill_exported_at) VALUES ('own-absorbed@example.org','Own Absorbed','member','{}'::jsonb,NOW())`;
  const absorbed = (await sql`SELECT subject,updated_at FROM people WHERE username = 'own-absorbed@example.org'`)[0];
  const y = (await import(pathToFileURL(path.join(DIR,"netlify/lib/store.mjs")).href)).acadYear();
  const s = { schema:1,revision:"1",programYear:`${y}-${String(y+1).slice(-2)}`,formsVersion:1,
    accountVersion:new Date(absorbed.updated_at).toISOString(),checkedAt:new Date().toISOString(),access:"restricted",basis:null,forms:[] };
  await signed({ action:"spillReadinessUpdate",updates:[{sub:absorbed.subject,status:"none",formsSummary:s}] });
  const r = await call({ action:"adminMergePeople",keep:"own-keep@example.org",absorb:"own-absorbed@example.org" },{cookie:await sessionFor("super@wisc.edu")});
  assert.equal(r.ok,true,JSON.stringify(r));
  assert.equal((await sql`SELECT subject FROM people WHERE username = 'own-keep@example.org'`)[0].subject,absorbed.subject);
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM spill_own_forms WHERE subject = ${absorbed.subject}`)[0].n,1);
});


test("own forms: source year survives early/late rollover; expired and revoked access stay unavailable", {skip},async()=>{
  const {ownFormSummary}=await import(pathToFileURL(path.join(DIR,"netlify/lib/spill-form-summary.mjs")).href);
  const p=(await sql`SELECT subject,updated_at FROM people WHERE username='cara@wisc.edu'`)[0];
  const held=(await sql`SELECT summary FROM spill_own_forms WHERE subject=${p.subject}`)[0].summary;
  const put=async(s)=>sql`UPDATE spill_own_forms SET summary=${JSON.stringify(s)}::jsonb WHERE subject=${p.subject}`;
  // Source program year may change early, or remain the prior year across Connect's training boundary.
  for(const [at,year] of [["2027-06-30T12:00:00.000Z","2027-28"],["2027-07-01T04:59:59.000Z","2026-27"],["2027-07-01T05:00:01.000Z","2026-27"]]){
    const value={...held,accountVersion:new Date(p.updated_at).toISOString(),checkedAt:at,programYear:year};await put(value);
    assert.equal((await ownFormSummary("cara@wisc.edu",{now:Date.parse(at)})).state,"available",`${year} at ${at}`);
  }
  const now=Date.now();await put({...held,forms:held.forms.map((f)=>({...f,completedAt:null})),accountVersion:new Date(p.updated_at).toISOString(),checkedAt:new Date(now-37*3600000).toISOString()});
  assert.equal((await ownFormSummary("cara@wisc.edu",{now})).state,"stale");
  await put({...held,accountVersion:new Date(p.updated_at).toISOString(),checkedAt:new Date(now).toISOString()});
  await sql`UPDATE people SET active=FALSE WHERE username='cara@wisc.edu'`;
  assert.equal((await ownFormSummary("cara@wisc.edu")).state,"restricted");
  await sql`UPDATE people SET active=TRUE WHERE username='cara@wisc.edu'`;
});

test("own forms: full backup excludes cache, dry run retains it and actual restore invalidates it",{skip},async()=>{
  const cookie=await sessionFor("super@wisc.edu");
  let part=await call({action:"adminSiteBackup"},{cookie});assert.equal(part.ok,true,JSON.stringify(part));
  let text=part.text;
  for(let i=1;i<part.parts;i++)text+=(await call({action:"adminSiteBackup",id:part.id,part:i},{cookie})).text;
  assert.equal(text.includes('"formsVersion"'),false,"private summary is not a profile or backup row");
  assert.equal(text.includes('"spill_own_forms"'),false);
  const start=await call({action:"adminRestoreBegin",bytes:text.length},{cookie});assert.equal(start.ok,true);
  const parts=Math.ceil(text.length/start.partChars);
  for(let i=0;i<parts;i++)assert.equal((await call({action:"adminRestorePart",id:start.id,seq:i,of:parts,text:text.slice(i*start.partChars,(i+1)*start.partChars)},{cookie})).ok,true);
  const count=async()=>Number((await sql`SELECT COUNT(*) AS n FROM spill_own_forms`)[0].n);
  const before=await count();assert.ok(before>0);
  const dry=await call({action:"adminRestoreBackup",upload:start.id},{cookie});assert.equal(dry.ok,true,JSON.stringify(dry));assert.equal(await count(),before);
  const applied=await call({action:"adminRestoreBackup",upload:start.id,apply:true},{cookie});assert.equal(applied.ok,true,JSON.stringify(applied));assert.equal(await count(),0);
  const resumed=await call({action:"adminRestoreBackup",upload:start.id,apply:true},{cookie});assert.equal(resumed.ok,true,JSON.stringify(resumed));assert.equal(await count(),0);
});
