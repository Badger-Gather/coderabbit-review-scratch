/* INTRANET CONTRACT — SPILL's real intranet client (netlify/lib/intranet.mjs) against the fake
 * intranet (ops/fake-intranet.mjs), over real HTTP. No database. The same assertions, pointed at the
 * patched real intranet, live in patched-intranet.test.mjs. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet, fictionalPhoto } from "../../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../../ops/fixtures.mjs";

const KEY_ID = "contract-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const SSO = crypto.randomBytes(32).toString("hex");
const SITE = "http://localhost:8888";
const CALLBACK = `${SITE}/api/auth/callback`;

let fake, intranet, cfg, sa;

before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES,
    serviceKeys: { [KEY_ID]: { secret: SECRET } }, ssoSecret: SSO, clients: { "badger-spill": { redirect: CALLBACK } } });
  Object.assign(process.env, { SPILL_ENV: "test", SPILL_SITE_ORIGIN: SITE, INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID,
    INTRANET_SERVICE_SECRET: SECRET, INTRANET_SSO_SECRET: SSO, INTRANET_CLIENT_ID: "badger-spill" });
  cfg = await import("../../netlify/lib/config.mjs");
  cfg.resetConfig();
  intranet = await import("../../netlify/lib/intranet.mjs");
  sa = await import("../../netlify/lib/service-auth.mjs");
});
after(async () => { if (fake) await fake.close(); });

const b64u = (b) => b.toString("base64url");
function pkce() {
  const verifier = b64u(crypto.randomBytes(48));
  return { verifier, challenge: crypto.createHash("sha256").update(verifier).digest("base64url") };
}

/* The browser half: the fake's picker posts the subject (the real intranet uses the member's session). */
async function authorize(sub, { nonce = b64u(crypto.randomBytes(12)), redirect = CALLBACK } = {}) {
  const { verifier, challenge } = pkce();
  const state = b64u(crypto.randomBytes(18));
  const r = await fetch(`${fake.url}/api`, { method: "POST", body: JSON.stringify({ action: "spillSsoAuthorize", subject: sub, client: "badger-spill", redirect, state, challenge, nonce }) }).then((x) => x.json());
  const code = r.ok ? new URL(r.redirect).searchParams.get("code") : null;
  if (r.ok) assert.equal(new URL(r.redirect).searchParams.get("state"), state);
  return { r, code, verifier, nonce };
}

async function signedPost(body, { secret = SECRET, keyId = KEY_ID, now = Date.now(), headers: extra } = {}) {
  const raw = JSON.stringify(body);
  const headers = extra || sa.signHeaders({ keyId, secret, path: "/api", body: raw, now });
  return { headers, out: await fetch(`${fake.url}/api`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: raw }).then((x) => x.json()) };
}

test("SSO: authorize → token with PKCE yields a verified assertion", async () => {
  const { code, verifier, nonce } = await authorize("sub_fx_alex");
  const a = await intranet.exchangeCode({ code, verifier, nonce });
  assert.equal(a.sub, "sub_fx_alex");
  assert.equal(a.email, "alex.moreno@example.org");
  assert.deepEqual(a.spillRoles, ["SPILL Student Supporter"]);
  assert.equal(a.iss, fake.url);
});

test("SSO: a code works once; reuse is refused", async () => {
  const { code, verifier, nonce } = await authorize("sub_fx_blake");
  await intranet.exchangeCode({ code, verifier, nonce });
  await assert.rejects(() => intranet.exchangeCode({ code, verifier, nonce }), (e) => e.code === "auth.intranet_unavailable" && e.extra.refused === true);
});

test("SSO: a wrong PKCE verifier is refused", async () => {
  const { code, nonce } = await authorize("sub_fx_charlie");
  await assert.rejects(() => intranet.exchangeCode({ code, verifier: pkce().verifier, nonce }), (e) => e.extra && e.extra.refused === true);
});

test("SSO: a redirect not on the client's allowlist gets no code", async () => {
  const { r } = await authorize("sub_fx_alex", { redirect: "https://evil.example/api/auth/callback" });
  assert.equal(r.ok, false);
});

test("SSO: someone with no SPILL role gets no code", async () => {
  const { r } = await authorize("sub_fx_kai");
  assert.equal(r.ok, false);
  assert.equal(r.noSpillRole, true);
});

test("SSO: tampered, wrong-nonce, expired and inactive assertions are refused", async () => {
  const get = async (sub) => {
    const { code, verifier, nonce } = await authorize(sub);
    const { out } = await signedPost({ action: "spillSsoToken", client: "badger-spill", code, verifier, redirect: CALLBACK });
    assert.equal(out.ok, true);
    return { out, nonce };
  };
  const { out, nonce } = await get("sub_fx_dana");
  assert.equal(intranet.verifyAssertion(out, { nonce }).sub, "sub_fx_dana");
  const tampered = { ...out, assertion: { ...out.assertion, email: "someone.else@example.org" } };
  assert.throws(() => intranet.verifyAssertion(tampered, { nonce }), (e) => e.code === "auth.state_mismatch");
  assert.throws(() => intranet.verifyAssertion(out, { nonce: "not-the-nonce" }), (e) => e.code === "auth.state_mismatch");
  assert.throws(() => intranet.verifyAssertion(out, { nonce, now: Date.now() + 10 * 60 * 1000 }), (e) => e.code === "auth.expired");
  // Deactivated between authorize and token: the intranet still signs, with active:false, and SPILL refuses.
  const { code, verifier, nonce: n2 } = await authorize("sub_fx_emery");
  fake.state.deactivate("sub_fx_emery");
  await assert.rejects(() => intranet.exchangeCode({ code, verifier, nonce: n2 }), (e) => e.code === "auth.inactive");
  fake.state.activate("sub_fx_emery");
});

test("account status: active, deactivated and unknown subjects", async () => {
  fake.state.deactivate("sub_fx_finley");
  const people = await intranet.accountStatus(["sub_fx_gray", "sub_fx_finley", "sub_nobody"]);
  const by = Object.fromEntries(people.map((p) => [p.sub, p]));
  assert.equal(by.sub_fx_gray.active, true);
  assert.deepEqual(by.sub_fx_gray.spillRoles, ["SPILL Student Supporter"]);
  assert.equal(by.sub_fx_finley.active, false);
  assert.equal(by.sub_nobody.gone, true);
  fake.state.activate("sub_fx_finley");
});

const PERSON_KEYS = new Set(["sub", "email", "aliases", "name", "preferredName", "pronouns", "active", "spillRoles", "updatedAt", "removedFromSpill", "gone", "photoVersion", "spillAiPolicy", "spillAiPolicyRevision"]);

async function drainFeed(cursor, limit = 4) {
  const seen = [];
  let pages = 0;
  for (;;) {
    const out = await intranet.accountFeed(cursor, limit);
    pages++;
    seen.push(...out.people);
    cursor = out.cursor;
    if (!out.more) break;
    assert.ok(pages < 50, "feed must terminate");
  }
  return { seen, cursor, pages };
}

test("account feed: pages cover every SPILL person once, with only the allowlisted fields", async () => {
  const { seen, cursor, pages } = await drainFeed(null, 4);
  assert.ok(pages > 1, "paging was exercised");
  const subs = seen.map((p) => p.sub);
  assert.equal(new Set(subs).size, subs.length, "no person repeated across pages");
  const withRoles = FIXTURE_PEOPLE.filter((p) => p.spillRoles.length).map((p) => p.sub).sort();
  assert.deepEqual([...subs].sort(), withRoles, "everyone with a SPILL role, nobody without one");
  for (const p of seen) for (const k of Object.keys(p)) assert.ok(PERSON_KEYS.has(k), `unexpected field ${k} crossed the boundary`);

  // An address change arrives as the same subject with a new address and the old one as an alias.
  fake.state.changeEmail("sub_fx_alex", "alex.new-address@example.org");
  // Losing every SPILL role, being deactivated, and being deleted all reach SPILL.
  fake.state.setRoles("sub_fx_gray", []);
  fake.state.deactivate("sub_fx_hollis");
  fake.state.deletePerson("sub_fx_jules");
  const next = await drainFeed(cursor, 2);
  const by = Object.fromEntries(next.seen.map((p) => [p.sub, p]));
  assert.equal(by.sub_fx_alex.email, "alex.new-address@example.org");
  assert.ok(by.sub_fx_alex.aliases.includes("alex.moreno@example.org"));
  assert.equal(by.sub_fx_gray.removedFromSpill, true);
  assert.equal(by.sub_fx_hollis.active, false);
  assert.equal(by.sub_fx_jules.gone, true);
  assert.equal(next.seen.length, 4, "only the four people who changed");
  const again = await intranet.accountFeed(next.cursor, 10);
  assert.equal(again.people.length, 0);
  assert.equal(again.more, false);
});

test("resource export: approved and visible only, version-stable, `unchanged` on a repeat", async () => {
  const first = await intranet.resourceExport(null);
  assert.equal(first.schema, 1);
  assert.equal(first.resources.length, FIXTURE_RESOURCES.length);
  assert.equal(first.publication.count, FIXTURE_RESOURCES.length);
  for (const r of first.resources) assert.match(r.revision, /^[0-9a-f]{64}$/);
  const repeat = await intranet.resourceExport(first.catalogVersion);
  assert.equal(repeat.unchanged, true);
  assert.equal(repeat.resources, undefined);

  fake.state.hideResource("osas");
  fake.state.withdrawResource("greater-university-tutoring-service");
  fake.state.setPublication(FIXTURE_RESOURCES.map((r) => r.id).filter((id) => id !== "mhs-let-s-talk"));
  const after = await intranet.resourceExport(first.catalogVersion);
  assert.equal(after.unchanged, false);
  const ids = after.resources.map((r) => r.id);
  assert.ok(!ids.includes("osas"), "hidden is excluded");
  assert.ok(!ids.includes("greater-university-tutoring-service"), "withdrawn is excluded");
  assert.ok(!ids.includes("mhs-let-s-talk"), "unlisted is excluded");
  assert.equal(after.publication.count, ids.length);

  fake.state.editResource("mental-health-services", { hours: "Weekdays 8:30–5" });
  const edited = await intranet.resourceExport(after.catalogVersion);
  const before = after.resources.find((r) => r.id === "mental-health-services");
  const now = edited.resources.find((r) => r.id === "mental-health-services");
  assert.notEqual(before.revision, now.revision, "a central edit changes the revision");
});

test("readiness write-back: applied and unknown subjects; the SSID is kept when it is one, null otherwise", async () => {
  const out = await intranet.readinessUpdate([
    { sub: "sub_fx_harper", status: "awaiting_activation", label: "Practice approved · awaiting activation", programYear: "2026-27", ssid: null, updatedAt: new Date().toISOString() },
    { sub: "sub_fx_alex", status: "active", label: "Student Supporter · active 2026-27", programYear: "2026-27", ssid: "#9001", updatedAt: new Date().toISOString() },
    { sub: "sub_fx_blake", status: "active", label: "Student Supporter · active 2026-27", programYear: "2026-27", ssid: "9002<b>", updatedAt: new Date().toISOString() },
    { sub: "sub_nobody", status: "active", label: "x", programYear: "2026-27", ssid: "#9999", updatedAt: new Date().toISOString() },
  ]);
  assert.equal(out.applied, 3);
  assert.deepEqual(out.unknown, ["sub_nobody"]);
  assert.deepEqual([fake.state.readiness.get("sub_fx_harper").status, fake.state.readiness.get("sub_fx_harper").ssid], ["awaiting_activation", null]);
  assert.equal(fake.state.readiness.get("sub_fx_alex").ssid, "#9001");
  assert.equal(fake.state.readiness.get("sub_fx_blake").ssid, null, "anything but # and four to six digits is dropped");
});

test("the lock: bad signature, replayed nonce and stale timestamp all look like an unknown action", async () => {
  const body = { action: "spillAccountStatus", subjects: ["sub_fx_alex"] };
  const bad = await signedPost(body, { secret: "x".repeat(64) });
  assert.deepEqual(bad.out, { ok: false, error: "Unknown action." });
  const good = await signedPost(body);
  assert.equal(good.out.ok, true);
  const replay = await signedPost(body, { headers: good.headers });
  assert.deepEqual(replay.out, { ok: false, error: "Unknown action." });
  const stale = await signedPost(body, { now: Date.now() - 10 * 60 * 1000 });
  assert.deepEqual(stale.out, { ok: false, error: "Unknown action." });
  const unknownAction = await signedPost({ action: "noSuchAction" });
  assert.deepEqual(unknownAction.out, bad.out);
});

test("profile photos (§14): the feed carries a version, spillProfilePhoto the picture, only for SPILL's people", async () => {
  const pic = fictionalPhoto(3);
  fake.state.setPhoto("sub_fx_sam", pic);
  const v = fake.state.person("sub_fx_sam").photo.version;
  const { seen } = await drainFeed(null, 500);
  assert.equal(seen.find((p) => p.sub === "sub_fx_sam").photoVersion, v);
  assert.equal(seen.find((p) => p.sub === "sub_fx_jordan").photoVersion, null, "no photo: null");
  fake.state.setPhoto("sub_fx_kai", fictionalPhoto(5));   // on Connect, with no SPILL role
  const photos = await intranet.profilePhotos(["sub_fx_sam", "sub_fx_kai", "sub_nobody"]);
  assert.deepEqual(photos.map((p) => Object.keys(p).sort()), [["dataUrl", "sub", "url", "version"], ["dataUrl", "sub", "url", "version"], ["dataUrl", "sub", "url", "version"]]);
  const by = Object.fromEntries(photos.map((p) => [p.sub, p]));
  assert.deepEqual(by.sub_fx_sam, { sub: "sub_fx_sam", version: v, dataUrl: pic, url: null });
  assert.deepEqual(by.sub_fx_kai, { sub: "sub_fx_kai", version: null, dataUrl: null, url: null }, "never someone outside the feed");
  assert.deepEqual(by.sub_nobody, { sub: "sub_nobody", version: null, dataUrl: null, url: null });
  fake.state.setPhoto("sub_fx_sam", null);
  fake.state.setPhoto("sub_fx_kai", null);
});

test("a photo uploaded on SPILL (§14): spillSetProfilePhoto makes it the member's Connect photo, only for SPILL's people", async () => {
  const pic = fictionalPhoto(6);
  const out = await intranet.setProfilePhotos([
    { ref: "a", sub: "sub_fx_sam", dataUrl: pic },
    { ref: "b", sub: "sub_fx_kai", dataUrl: pic },                       // on Connect, with no SPILL role
    { ref: "c", sub: "sub_fx_jordan", dataUrl: "data:image/svg+xml;base64,PHN2Zy8+" },
  ]);
  const by = Object.fromEntries(out.results.map((r) => [r.ref, r]));
  assert.deepEqual([by.a.outcome, by.b.outcome, by.c.outcome], ["saved", "notOurs", "refused"]);
  assert.equal(by.a.photoVersion, fake.state.person("sub_fx_sam").photo.version, "the version the feed will carry");
  assert.equal(fake.state.person("sub_fx_sam").photo.dataUrl, pic);
  assert.equal(fake.state.person("sub_fx_kai").photo, null, "never someone outside the feed");
  const [answer] = await intranet.profilePhotos(["sub_fx_sam"]);
  assert.deepEqual([answer.version, answer.dataUrl], [by.a.photoVersion, pic], "and spillProfilePhoto answers with it");
  fake.state.setPhoto("sub_fx_sam", null);
});

/* Contract §12, policy-revisions-v1 (from 2026-11-09): the document itself, recorded evidence, and
 * the capability-gated feed field — SPILL's real client against the fake, over real HTTP. */
test("policy document (§12, policy-revisions-v1): the current words, verified before they are believed", async () => {
  const docs = await import("../../netlify/lib/policy-documents.mjs");
  const out = await intranet.policyDocument();
  const v = docs.verifyDocumentAnswer(out);
  assert.equal(v.ok, true, JSON.stringify(v));
  assert.equal(v.doc.body, out.body, "the exact bytes");
  const byHash = await intranet.policyDocument(out.sha256);
  assert.equal(byHash.body, out.body, "answered by its hash, the same words");
  await assert.rejects(() => intranet.policyDocument("0".repeat(64)), (e) => e.extra && e.extra.refused === true,
    "a revision Connect does not hold is refused");
});

test("recorded evidence (§12): an earlier agreement is recorded with its original facts", async () => {
  const doc = await intranet.policyDocument();
  const item = { kind: "recorded-evidence", ref: "ct-rev-1", sub: "sub_fx_alex", docId: "spill-ai-use",
    version: doc.version, sha256: doc.sha256, acceptedAt: new Date().toISOString() };
  let out = await intranet.policyAcceptance([item]);
  assert.equal(out.results[0].outcome, "recorded");
  out = await intranet.policyAcceptance([item]);
  assert.equal(out.results[0].outcome, "existing", "the same ref with the same facts");
  out = await intranet.policyAcceptance([{ ...item, acceptedAt: new Date(Date.now() - 60000).toISOString() }]);
  assert.equal(out.results[0].outcome, "refused");
  assert.equal(out.results[0].reason, "ref-reused", "a reused ref with other facts is never overwritten");
  out = await intranet.policyAcceptance([{ ...item, ref: "ct-rev-2", sha256: "0".repeat(64) }]);
  assert.equal(out.results[0].outcome, "unknown-revision");
  out = await intranet.policyAcceptance([{ ...item, ref: "" }]);
  assert.equal(out.results[0].reason, "ref-missing");
});

test("feed with the capability (§12): people carry their recorded evidence, and only then", async () => {
  const doc = await intranet.policyDocument();
  const out = await intranet.accountFeed(null, 500, ["policy-revisions-v1"]);
  const alex = out.people.find((p) => p.sub === "sub_fx_alex");
  assert.ok(alex && alex.spillAiPolicyRevision, "the field crosses when asked for");
  assert.equal(alex.spillAiPolicyRevision.evidence.acceptedSha256, doc.sha256);
  assert.equal(alex.spillAiPolicyRevision.evidence.provenance, "badger-spill");
  assert.equal(alex.spillAiPolicyRevision.current.rule, "same-version");
  const plain = await intranet.accountFeed(null, 500);
  assert.ok(!("spillAiPolicyRevision" in plain.people[0]), "and not without the capability");
});
