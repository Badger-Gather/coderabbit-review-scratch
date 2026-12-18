/* FAKE INTRANET — development and tests only.
 *
 * A dependency-free HTTP server that implements the SAME wire contract as the real intranet patch
 * (docs/contracts/INTRANET-API.md; integrations/intranet/patch/new/netlify/actions/spill.mjs), so
 * SPILL's real sign-in round trip, account feed, status checks, readiness write-back and resource
 * export can run on a laptop with fictional people. It signs and verifies with SPILL's own helpers
 * (netlify/lib/service-auth.mjs, netlify/lib/crypto.mjs) so the format cannot drift between the two.
 *
 *   node ops/fake-intranet.mjs --port 8899
 *
 * It holds everything in memory, has no passwords (the sign-in page is a picker), and must never be
 * deployed: it refuses to start when SPILL_ENV=production.
 */

import http from "node:http";
import zlib from "node:zlib";
import { AI_POLICY } from "../site/shared/ai-policy.mjs";
import crypto from "node:crypto";
import url from "node:url";
import path from "node:path";
import { signatureBase, SKEW_SECONDS } from "../netlify/lib/service-auth.mjs";
import { canonicalJson, hmacB64u, safeEqual, sha256B64u, sha256Hex } from "../netlify/lib/crypto.mjs";
const FAKE_POLICY = { version: AI_POLICY.version, sha256: AI_POLICY.intranetSha256 };

const CODE_SECONDS = 60;
const ASSERTION_SECONDS = 300;
const UNKNOWN = { ok: false, error: "Unknown action." };

const lc = (s) => String(s || "").trim().toLowerCase();
const clone = (v) => JSON.parse(JSON.stringify(v));
// A member's Connect photo (contract §14): the picture and the opaque version that changes with it.
// A photo added as a link (§14, from 2026-10-17) is `{ url }`: its version is a hash of the link.
const photoOf = (dataUrl) => (!dataUrl ? null : typeof dataUrl === "object" && dataUrl.url
  ? { version: sha256Hex(`link:${dataUrl.url}`).slice(0, 16), url: String(dataUrl.url) }
  : { version: sha256Hex(String(dataUrl)).slice(0, 16), dataUrl: String(dataUrl) });

function normalizeClients(clients) {
  const out = {};
  for (const [id, v] of Object.entries(clients || {})) {
    const list = v && (Array.isArray(v.redirect) ? v.redirect : [v.redirect]);
    out[id] = (list || []).filter(Boolean).map(String);
  }
  return out;
}

/* ---------------------------------------------------------------- state */

function makeState({ people = [], resources = [] }) {
  let clock = 0;
  const stamp = () => {
    const t = Math.max(Date.now(), clock + 1);
    clock = t;
    return new Date(t).toISOString();
  };
  const state = {
    people: new Map(),          // sub -> person
    tombstones: new Map(),      // sub -> {sub, email, deletedAt}
    exported: new Set(),        // subs SPILL has been told about
    resources: new Map(),       // id -> {record, hidden}
    publication: { approvedIds: [], version: 1, updatedAt: stamp(), updatedBy: "Fixture" },
    codes: new Map(),           // codeHash -> {...}
    nonces: new Map(),          // `${keyId}:${nonce}` -> seenAt ms
    readiness: new Map(),       // sub -> spillStatus value
    formsSummaries: new Map(),  // sub -> bounded own-person metadata, never a public person field
    made: new Set(),            // subs of accounts SPILL made for applicants
    passwordSet: new Set(),     // of those, the ones whose person chose a password
    setupLinks: new Map(),      // token -> {sub, next, expires}
    spillSuspended: new Map(),  // sub -> when SPILL asked for the suspension it holds (§13)
    policy: new Map(),          // sub -> { version, sha256, acceptedAt, origin }: agreements to spill-ai-use, from either site (§12)
    policyRevisions: new Map(), // sha256 -> { version, body, mintedAt, material }: every policy document held (§12, policy-revisions-v1)
    policyEvidence: new Map(),  // `${sub}|${ref}` -> { version, sha256, acceptedAt }: recorded-evidence agreements (§12)
    policyDoc: null,            // { epoch, sequence, revision }: the current pointer, set below
    calls: [],                  // action names received (for tests)
    refuse: new Set(),          // action names answered as a Connect without them answers (for tests)
    stamp,
  };
  for (const p of people) {
    state.people.set(p.sub, {
      sub: p.sub, email: lc(p.email), aliases: (p.aliases || []).map(lc), name: p.name || "", preferredName: p.preferredName || "",
      pronouns: p.pronouns || "", active: p.active !== false, mustChange: !!p.mustChange, spillRoles: [...(p.spillRoles || [])], updatedAt: stamp(),
      profile: { ...(p.profile || {}) }, photo: photoOf(p.photo),
    });
  }
  // The policy document the fake publishes (§12, policy-revisions-v1): a fixture body in Connect's
  // format whose words stand for the version SPILL's file carries. Its hash is computed, never typed.
  const fixtureBody = JSON.stringify({ docId: "spill-ai-use", version: FAKE_POLICY.version, sections: AI_POLICY.sections.map((x) => ({ id: x.id, heading: x.heading, html: x.html })) });
  state.policyRevisions.set(sha256Hex(fixtureBody), { version: FAKE_POLICY.version, body: fixtureBody, mintedAt: null, material: null });
  state.policyDoc = { epoch: "0123456789abcdef0123456789abcdef", sequence: 0, revision: sha256Hex(fixtureBody) };
  for (const r of resources) state.resources.set(String(r.id), { record: clone(r), hidden: false });
  state.publication.approvedIds = [...state.resources.keys()];

  /* ---- helpers tests and the dev server use ---- */
  const get = (sub) => { const p = state.people.get(sub); if (!p) throw new Error(`fake intranet: no person ${sub}`); return p; };
  Object.assign(state, {
    person: (sub) => clone(get(sub)),
    deactivate(sub) { const p = get(sub); p.active = false; p.updatedAt = stamp(); },
    activate(sub) { const p = get(sub); p.active = true; p.updatedAt = stamp(); },
    /* An address change on the intranet: same person, same subject, new address. The old one is
       kept as an alias unless told otherwise — the way the intranet's merge keeps it working. */
    changeEmail(sub, email, { keepOldAsAlias = true } = {}) {
      const p = get(sub);
      if (keepOldAsAlias && !p.aliases.includes(p.email)) p.aliases.push(p.email);
      p.email = lc(email); p.aliases = p.aliases.filter((a) => a !== p.email); p.updatedAt = stamp();
    },
    setRoles(sub, roles) { const p = get(sub); p.spillRoles = [...roles]; p.updatedAt = stamp(); },
    setName(sub, name, preferredName) { const p = get(sub); p.name = name; if (preferredName !== undefined) p.preferredName = preferredName; p.updatedAt = stamp(); },
    /* A member uploading or removing their Connect photo (null), or giving it as a link ({ url }): the feed carries the new version. */
    setPhoto(sub, dataUrl) { const p = get(sub); p.photo = photoOf(dataUrl); p.updatedAt = stamp(); },
    /* A member agreeing to the Badger SPILL AI Policy on Connect's own button (§12): the feed carries it. Another version
       or hash stands for an agreement to a version that is no longer current. */
    agreeOnConnect(sub, { version = FAKE_POLICY.version, sha256 = FAKE_POLICY.sha256, at = new Date().toISOString() } = {}) {
      const p = get(sub); state.policy.set(sub, { version, sha256, acceptedAt: at, origin: "connect" }); p.updatedAt = stamp();
    },
    /* Connect publishes new policy words (§12, policy-revisions-v1): a new immutable revision, and the
       source order advances by one, the way a save there does. */
    publishPolicy({ version, body, material = null } = {}) {
      const text = String(body || "");
      const revision = sha256Hex(text);
      state.policyRevisions.set(revision, { version: String(version || ""), body: text, mintedAt: new Date().toISOString(), material });
      state.policyDoc = { epoch: state.policyDoc.epoch, sequence: state.policyDoc.sequence + 1, revision };
      return { version: String(version || ""), revision };
    },
    addPerson(p) {
      state.people.set(p.sub, { sub: p.sub, email: lc(p.email), aliases: (p.aliases || []).map(lc), name: p.name || "", preferredName: p.preferredName || "",
        pronouns: p.pronouns || "", active: p.active !== false, mustChange: !!p.mustChange, spillRoles: [...(p.spillRoles || [])], updatedAt: stamp(),
        profile: { ...(p.profile || {}) }, photo: photoOf(p.photo) });
    },
    deletePerson(sub) {
      const p = get(sub);
      state.people.delete(sub);
      if (state.exported.has(sub)) state.tombstones.set(sub, { sub, email: p.email, deletedAt: stamp() });
    },
    editResource(id, patch) { const r = state.resources.get(String(id)); if (!r) throw new Error(`fake intranet: no resource ${id}`); Object.assign(r.record, patch); },
    addResource(record) { state.resources.set(String(record.id), { record: clone(record), hidden: false }); },
    withdrawResource(id) { state.resources.delete(String(id)); },
    hideResource(id, hidden = true) { const r = state.resources.get(String(id)); if (r) r.hidden = !!hidden; },
    setPublication(ids) { state.publication = { approvedIds: [...ids].map(String), version: state.publication.version + 1, updatedAt: stamp(), updatedBy: "Fake director" }; },
  });
  return state;
}

/* The document answer (§12, policy-revisions-v1): one body, its hash, and the current pointer. */
function policyDocumentAnswer(state, doc, revision) {
  const cur = state.policyRevisions.get(state.policyDoc.revision);
  return { ok: true, schema: 1, capability: "policy-revisions-v1", bodyFormat: "connect-notice-json-v1",
    docId: "spill-ai-use", revisionId: revision, version: doc.version, body: doc.body, sha256: revision,
    mintedAt: doc.mintedAt || null, material: doc.material == null ? null : !!doc.material,
    current: { version: cur.version, sha256: state.policyDoc.revision,
      sourceOrder: { epoch: state.policyDoc.epoch, sequence: state.policyDoc.sequence } },
    adoption: { status: "unknown" } };
}

/* One recorded-evidence item (§12): dedupe by person, document and SPILL's ref; a reused ref with
 * different facts is refused, never overwritten. */
function recordedEvidence(state, x, ref, sub) {
  if (!ref) return { ref, outcome: "refused", reason: "ref-missing" };
  if (x.docId !== "spill-ai-use") return { ref, outcome: "refused", reason: "version-invalid" };
  if (!state.people.has(sub)) return { ref, outcome: "unknown" };
  const at = Date.parse(String(x.acceptedAt || ""));
  if (!Number.isFinite(at)) return { ref, outcome: "refused", reason: "accepted-at-invalid" };
  if (at > Date.now() + 300 * 1000) return { ref, outcome: "refused", reason: "accepted-at-future" };
  const heldDoc = state.policyRevisions.get(String(x.sha256 || ""));
  if (!heldDoc || heldDoc.version !== String(x.version || "")) return { ref, outcome: "unknown-revision" };
  const key = `${sub}|${ref}`;
  const prev = state.policyEvidence.get(key);
  const facts = { version: String(x.version), sha256: String(x.sha256), acceptedAt: new Date(at).toISOString() };
  if (prev) {
    return prev.version === facts.version && prev.sha256 === facts.sha256 && prev.acceptedAt === facts.acceptedAt
      ? { ref, outcome: "existing" } : { ref, outcome: "refused", reason: "ref-reused" };
  }
  state.policyEvidence.set(key, facts);
  const newest = state.policy.get(sub);
  if (!newest || String(facts.acceptedAt) >= String(newest.acceptedAt || "")) state.policy.set(sub, { ...facts, origin: "badger-spill" });
  return { ref, outcome: "recorded" };
}

/* ---------------------------------------------------------------- projections (the contract's shapes) */

/* An applicant's profile answers (contract §8): only the roster's own-words fields, plain text, written
 * where the person's field is still blank. Nothing already there is overwritten. */
const PROFILE_KEYS = ["phone", "expectedGrad", "tshirt", "majors", "favProgram", "funFact", "bio", "instagram", "linkedin"];
function fillBlankProfile(p, given) {
  if (!given || typeof given !== "object") return;
  for (const k of PROFILE_KEYS) {
    const v = String(given[k] ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, "").trim().slice(0, 2000);
    if (v && !String(p.profile[k] || "").trim()) p.profile[k] = v;
  }
}

function personOut(p, state, { policyRevision = false } = {}) {
  const out = { sub: p.sub, email: p.email, aliases: [...p.aliases], name: p.name, preferredName: p.preferredName, pronouns: p.pronouns,
    active: p.active, spillRoles: [...p.spillRoles], updatedAt: p.updatedAt, removedFromSpill: p.spillRoles.length === 0,
    photoVersion: p.photo ? p.photo.version : null, spillAiPolicy: aiPolicyOut(state, p.sub) };
  if (policyRevision) out.spillAiPolicyRevision = aiPolicyRevisionOut(state, p.sub);
  return out;
}

/* Contract §12, policy-revisions-v1: the member's newest stored agreement as recorded — its own
 * version, hash and time, never the current hash substituted — and whether it satisfies the current
 * words under the same-version rule. Only a feed that asks for the capability carries it. */
function aiPolicyRevisionOut(state, sub) {
  const a = state && state.policy && state.policy.get(sub);
  if (!a) return null;
  const doc = state.policyRevisions.get(state.policyDoc.revision);
  return {
    evidence: { docId: "spill-ai-use", acceptedVersion: a.version, acceptedSha256: a.sha256 || null, acceptedAt: a.acceptedAt,
      provenance: a.origin === "badger-spill" ? "badger-spill" : "connect" },
    current: { satisfiesCurrent: a.version === (doc && doc.version), evaluatedVersion: doc && doc.version,
      evaluatedSha256: state.policyDoc.revision, sourceOrder: { epoch: state.policyDoc.epoch, sequence: state.policyDoc.sequence },
      rule: "same-version" },
  };
}

/* Contract §12, the other way: the member's agreement to the current version of spill-ai-use, made on either site, or null. */
function aiPolicyOut(state, sub) {
  const a = state && state.policy && state.policy.get(sub);
  return a && a.version === FAKE_POLICY.version && a.sha256 === FAKE_POLICY.sha256 ? { version: a.version, sha256: a.sha256, acceptedAt: a.acceptedAt } : null;
}

function exportRecords(state) {
  const approved = new Set(state.publication.approvedIds);
  const out = [];
  for (const [id, r] of state.resources) {
    if (!approved.has(id) || r.hidden) continue;
    const rec = clone(r.record);
    delete rec.revision;
    rec.revision = sha256Hex(canonicalJson(rec));
    out.push(rec);
  }
  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

/* ---------------------------------------------------------------- the server */

/* `signin` (G1): what spillSigninQuotes answers — Connect's shared quote list and whether its Google route is available.
 * A test may change state.signin while the fake runs. */
export async function startFakeIntranet({ port = 0, host = "127.0.0.1", people = [], resources = [], training = [], serviceKeys = {}, ssoSecret = "", clients = {}, signin = { quotes: [], google: false } } = {}) {
  if (process.env.SPILL_ENV === "production") throw new Error("the fake intranet is refused in production");
  const state = makeState({ people, resources });
  state.signin = { quotes: [], google: false, ...(signin || {}) };
  const allowed = normalizeClients(clients);
  let origin = "";

  function verify(req, raw) {
    const h = (k) => String(req.headers[k] || "");
    const keyId = h("x-spill-key-id"), ts = h("x-spill-timestamp"), nonce = h("x-spill-nonce"), sig = h("x-spill-signature");
    const key = Object.prototype.hasOwnProperty.call(serviceKeys, keyId) ? serviceKeys[keyId] : null;
    if (!key || !key.secret || !/^\d{9,11}$/.test(ts) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce) || !sig) return false;
    if (Math.abs(Date.now() / 1000 - Number(ts)) > SKEW_SECONDS) return false;
    const pathname = new URL(req.url, "http://fake").pathname;
    if (!safeEqual(hmacB64u(key.secret, signatureBase(ts, nonce, "POST", pathname, raw)), sig)) return false;
    const k = `${keyId}:${nonce}`;
    if (state.nonces.has(k)) return false;
    state.nonces.set(k, Date.now());
    for (const [n, at] of state.nonces) if (Date.now() - at > 3600 * 1000) state.nonces.delete(n);
    return true;
  }

  const actions = {
    /* Cookie-less development stand-in for the member's session: the picker posts the subject. */
    spillSsoAuthorize(body) {
      const client = String(body.client || ""), redirect = String(body.redirect || "");
      if (!ssoSecret || !allowed[client]) return { ok: false, error: "Badger SPILL sign-in isn't set up on the intranet yet." };
      if (!allowed[client].includes(redirect)) return { ok: false, error: "That sign-in link is incomplete." };
      const st = String(body.state || ""), challenge = String(body.challenge || ""), nonce = String(body.nonce || "");
      if (!/^[A-Za-z0-9_-]{16,200}$/.test(st) || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || (nonce && !/^[A-Za-z0-9_-]{8,128}$/.test(nonce))) {
        return { ok: false, error: "That sign-in link is incomplete." };
      }
      const p = state.people.get(String(body.subject || ""));
      if (!p || !p.active) return { ok: false, error: "That sign-in could not be completed." };
      /* G1 — `method` stands in for how the member's Connect session was opened ("google", "passkey" or
         "password"); the real Connect takes it from the session and carries a passkey method through to the
         assertion, like Google's (Connect's CF-4). A Google or passkey one skips the password-only gate, as
         Connect's does: the must-change gate is the password route's alone. */
      const method = body.method === "google" ? "google" : body.method === "passkey" ? "passkey" : "password";
      if (method === "google" && !["google","connect"].includes(body.provider)) return { ok:false, auth:true, password:true };
      if (method === "google" && !state.signin.google) return { ok:false, error:"Google sign-in is off on Connect." };
      if (p.mustChange && method === "password") return { ok: false, error: "Set your own intranet password first.", mustChange: true };
      if (!p.spillRoles.length) return { ok: false, error: "Your intranet account doesn't have a Badger SPILL role.", noSpillRole: true };
      const code = crypto.randomBytes(32).toString("base64url");
      state.codes.set(sha256Hex(`spill-sso:${code}`), { sub: p.sub, client, redirect, challenge, nonce, expiresAt: Date.now() + CODE_SECONDS * 1000, usedAt: null, method });
      const sep = redirect.includes("?") ? "&" : "?";
      return { ok: true, redirect: `${redirect}${sep}code=${encodeURIComponent(code)}&state=${encodeURIComponent(st)}` };
    },

    spillSsoToken(body, signed) {
      if (!signed || !ssoSecret) return UNKNOWN;
      const c = state.codes.get(sha256Hex(`spill-sso:${String(body.code || "")}`));
      const verifier = String(body.verifier || "");
      if (!c || c.usedAt || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) return { ok: false, error: "That sign-in could not be completed." };
      c.usedAt = Date.now();
      if (c.expiresAt < Date.now() || c.client !== String(body.client || "") || c.redirect !== String(body.redirect || "") || sha256B64u(verifier) !== c.challenge) {
        return { ok: false, error: "That sign-in could not be completed." };
      }
      if (c.method === "google" && !state.signin.google) return { ok:false, error:"Google sign-in is off on Connect." };
      const p = state.people.get(c.sub);
      if (!p) return { ok: false, error: "That sign-in could not be completed." };
      const iat = Math.floor(Date.now() / 1000);
      const assertion = { v: 1, iss: origin, aud: c.client, iat, exp: iat + ASSERTION_SECONDS, nonce: c.nonce || "",
        sub: p.sub, email: p.email, aliases: [...p.aliases], name: p.name, preferredName: p.preferredName, pronouns: p.pronouns,
        active: p.active, spillRoles: [...p.spillRoles], profileVersion: p.updatedAt, photoVersion: p.photo ? p.photo.version : null,
        spillAiPolicy: aiPolicyOut(state, p.sub), method: c.method || "password" };
      if (p.spillRoles.length) state.exported.add(p.sub);
      return { ok: true, assertion, sig: hmacB64u(ssoSecret, canonicalJson(assertion)) };
    },

    /* G1 — Connect's shared sign-in quotes and whether its Google route is available (contract §2a). */
    spillSigninQuotes(body, signed) {
      if (!signed) return UNKNOWN;
      return { ok: true, quotes: [...(state.signin.quotes || [])], google: state.signin.google === true };
    },

    spillAccountStatus(body, signed) {
      if (!signed) return UNKNOWN;
      const subs = [...new Set((Array.isArray(body.subjects) ? body.subjects : []).map(String))].slice(0, 200);
      return { ok: true, asOf: new Date().toISOString(), people: subs.map((s) => {
        const p = state.people.get(s);
        if (!p) return { sub: s, active: false, gone: true, removedFromSpill: true, spillRoles: [] };
        const o = personOut(p, state);
        return { sub: o.sub, active: o.active, email: o.email, aliases: o.aliases, name: o.name, preferredName: o.preferredName,
          pronouns: o.pronouns, spillRoles: o.spillRoles, removedFromSpill: o.removedFromSpill, profileVersion: o.updatedAt, photoVersion: o.photoVersion,
          spillAiPolicy: o.spillAiPolicy };
      }) };
    },

    spillAccountFeed(body, signed) {
      if (!signed) return UNKNOWN;
      const limit = Math.min(500, Math.max(1, Number(body.limit) || 500));
      const m = /^(.+)\|([pt]:.+)$/.exec(String(body.since || ""));
      const cur = m ? { ts: m[1], key: m[2] } : { ts: "", key: "" };
      const after = (ts, key) => ts > cur.ts || (ts === cur.ts && key > cur.key);
      const rows = [];
      for (const p of state.people.values()) {
        if (!p.spillRoles.length && !state.exported.has(p.sub)) continue;
        if (after(p.updatedAt, `p:${p.sub}`)) rows.push({ ts: p.updatedAt, key: `p:${p.sub}`, out: personOut(p, state, { policyRevision: Array.isArray(body.capabilities) && body.capabilities.includes("policy-revisions-v1") }), sub: p.sub, roles: p.spillRoles.length });
      }
      for (const t of state.tombstones.values()) {
        if (after(t.deletedAt, `t:${t.sub}`)) rows.push({ ts: t.deletedAt, key: `t:${t.sub}`, out: { sub: t.sub, email: t.email, aliases: [], name: "", preferredName: "", pronouns: "",
          active: false, gone: true, spillRoles: [], updatedAt: t.deletedAt, removedFromSpill: true } });
      }
      rows.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      const page = rows.slice(0, limit);
      for (const r of page) if (r.roles) state.exported.add(r.sub);
      const last = page[page.length - 1];
      return { ok: true, schema: 1, cursor: last ? `${last.ts}|${last.key}` : String(body.since || ""), more: rows.length > limit, people: page.map((r) => r.out) };
    },

    /* Contract §14: the pictures behind photoVersion, for active accounts holding a SPILL role. Anyone else, or no photo: nulls. */
    spillProfilePhoto(body, signed) {
      if (!signed) return UNKNOWN;
      const subs = [...new Set((Array.isArray(body.subs) ? body.subs : []).map(String))].slice(0, 50);
      return { ok: true, photos: subs.map((sub) => {
        const p = state.people.get(sub);
        const photo = p && p.active && p.spillRoles.length ? p.photo : null;
        return { sub, version: photo ? photo.version : null, dataUrl: photo && photo.dataUrl ? photo.dataUrl : null, url: photo && photo.url ? photo.url : null };
      }) };
    },

    /* §14, from 2026-10-17: a photo a member uploaded on SPILL becomes their Connect photo, by the rule Connect's own
     * upload follows (a JPEG, PNG or WebP data URL of at most 24,000 characters). Only for an active SPILL-label holder. */
    spillSetProfilePhoto(body, signed) {
      if (!signed) return UNKNOWN;
      const results = [];
      for (const x of (Array.isArray(body.photos) ? body.photos : []).slice(0, 10)) {
        const ref = String((x && x.ref) || ""), sub = String((x && x.sub) || "");
        const p = state.people.get(sub);
        const dataUrl = String((x && x.dataUrl) || "");
        let outcome, photoVersion = null;
        if (!p || !p.active || !p.spillRoles.length) outcome = "notOurs";
        else if (dataUrl.length > 24000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) outcome = "refused";
        else { p.photo = photoOf(dataUrl); p.updatedAt = state.stamp(); outcome = "saved"; photoVersion = p.photo.version; }
        results.push({ ref, outcome, photoVersion });
      }
      return { ok: true, results };
    },

    spillReadinessUpdate(body, signed) {
      if (!signed) return UNKNOWN;
      let applied = 0;
      const unknown = [];
      for (const u of (Array.isArray(body.updates) ? body.updates : []).slice(0, 500)) {
        const sub = String((u && u.sub) || "");
        if (!sub || !state.people.has(sub) || !/^[a-z_]{1,40}$/.test(String(u.status || ""))) { if (sub) unknown.push(sub); continue; }
        state.readiness.set(sub, { status: String(u.status), label: String(u.label || "").slice(0, 120),
          programYear: /^\d{4}-\d{2}$/.test(String(u.programYear || "")) ? String(u.programYear) : "",
          ssid: /^#\d{4,6}$/.test(String(u.ssid || "")) ? String(u.ssid) : null, updatedAt: String(u.updatedAt || new Date().toISOString()) });
        if (u.formsSummary) state.formsSummaries.set(sub, clone(u.formsSummary));
        applied++;
      }
      return { ok: true, applied, unknown };
    },

    /* Contract §12, policy-revisions-v1: the policy document itself, by hash or as it currently
     * stands. The body crosses exactly as stored; its SHA-256 is the revision id. */
    spillPolicyDocument(body, signed) {
      if (!signed) return UNKNOWN;
      if (body.docId != null && body.docId !== "spill-ai-use") return { ok: false, error: "Another document." };
      if (body.revision != null) {
        if (!/^[0-9a-f]{64}$/.test(String(body.revision))) return { ok: false, error: "A revision is a hash." };
        const heldDoc = state.policyRevisions.get(String(body.revision));
        if (!heldDoc) return { ok: false, unknownRevision: true, error: "Connect does not hold that revision." };
        return policyDocumentAnswer(state, heldDoc, String(body.revision));
      }
      const cur = state.policyRevisions.get(state.policyDoc.revision);
      return policyDocumentAnswer(state, cur, state.policyDoc.revision);
    },

    // Contract §12 as SPILL asks the intranet to build it: the current version and hash only, one document only.
    // An item with kind "recorded-evidence" (policy-revisions-v1) is recorded with its original
    // version, hash and time when that pair names a revision Connect holds, however late it arrives.
    spillPolicyAcceptance(body, signed) {
      if (!signed) return UNKNOWN;
      const results = [];
      for (const x of (Array.isArray(body.acceptances) ? body.acceptances : []).slice(0, 200)) {
        const ref = String((x && x.ref) || "");
        const sub = String((x && x.sub) || "");
        if (x && x.kind === "recorded-evidence") { results.push(recordedEvidence(state, x, ref, sub)); continue; }
        let outcome;
        if (x.docId !== "spill-ai-use") outcome = "refused";
        else if (!state.people.has(sub)) outcome = "unknown";
        else if (x.version !== FAKE_POLICY.version || x.sha256 !== FAKE_POLICY.sha256) outcome = "stale";
        else if (aiPolicyOut(state, sub)) outcome = "existing";
        else { state.policy.set(sub, { version: x.version, sha256: x.sha256, acceptedAt: String(x.acceptedAt || ""), origin: "badger-spill" }); outcome = "recorded"; }
        results.push({ ref, outcome });
      }
      return { ok: true, results };
    },

    /* §13: SPILL suspends or lifts its own suspension. A lift never switches on an account SPILL didn't switch off. */
    spillSuspendAccount(body, signed) {
      if (!signed) return UNKNOWN;
      const results = [];
      for (const x of (Array.isArray(body.changes) ? body.changes : []).slice(0, 100)) {
        const ref = String((x && x.ref) || ""), sub = String((x && x.sub) || "");
        const p = state.people.get(sub);
        let outcome;
        if (!p) outcome = "unknown";
        else if (x.suspended === true) {
          if (state.spillSuspended.has(sub) || !p.active) outcome = "existing";
          else { state.spillSuspended.set(sub, String(x.at || "")); p.active = false; p.updatedAt = state.stamp(); outcome = "recorded"; }
        } else if (x.suspended === false) {
          if (!state.spillSuspended.has(sub)) outcome = "existing";
          else { state.spillSuspended.delete(sub); p.active = true; p.updatedAt = state.stamp(); outcome = "recorded"; }
        } else outcome = "refused";
        results.push({ ref, outcome });
      }
      return { ok: true, results };
    },

    spillResourceExport(body, signed) {
      if (!signed) return UNKNOWN;
      const resources = exportRecords(state);
      const catalogVersion = sha256Hex(canonicalJson(resources));
      const unchanged = !!body.since && String(body.since) === catalogVersion;
      return { ok: true, schema: 1, catalogVersion, sourceUpdatedAt: state.publication.updatedAt,
        publication: { version: state.publication.version, updatedAt: state.publication.updatedAt, updatedBy: state.publication.updatedBy,
          count: resources.length, approved: state.publication.approvedIds.length },
        unchanged, ...(unchanged ? {} : { resources }) };
    },

    /* Accounts for applicants (contract §8–§10). No passwords here: "setting" one only marks it set. */
    spillApplicantAccount(body, signed) {
      if (!signed) return UNKNOWN;
      const email = lc(body.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "That is not an address an account can be made for." };
      let p = [...state.people.values()].find((x) => x.email === email || x.aliases.includes(email));
      if (p && !p.active) return { ok: true, outcome: "inactive" };
      if (p) {
        // The intranet gives a new applicant SPILL Student Supporter (owner, 9 October 2026); SPILL reads that as a trainee until activated.
        if (!p.spillRoles.length) { p.spillRoles = ["SPILL Student Supporter"]; p.updatedAt = state.stamp(); }
        fillBlankProfile(p, body.profile);
        state.exported.add(p.sub);
        return { ok: true, outcome: "existing", person: personOut(p, state) };
      }
      const sub = `sub_fx_made_${crypto.randomBytes(6).toString("hex")}`;
      const name = String(body.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120);
      state.addPerson({ sub, email, name, preferredName: name.split(" ")[0] || "", pronouns: String(body.pronouns || "").slice(0, 40), mustChange: true, spillRoles: ["SPILL Student Supporter"] });
      fillBlankProfile(state.people.get(sub), body.profile);
      state.made.add(sub);
      state.exported.add(sub);
      return { ok: true, outcome: "created", person: personOut(state.people.get(sub), state) };
    },
    spillAccountSetupLink(body, signed) {
      if (!signed) return UNKNOWN;
      const p = state.people.get(String(body.sub || ""));
      if (!p || !p.active || !state.made.has(p.sub)) return { ok: true, notOurs: true };
      if (state.passwordSet.has(p.sub)) return { ok: true, ready: true };
      const token = crypto.randomBytes(32).toString("base64url");
      let next = "";
      try { const u = new URL(String(body.returnTo || "")); if (Object.values(allowed).flat().some((r) => new URL(r).origin === u.origin)) next = `${u.origin}/portal/`; } catch { /* none */ }
      state.setupLinks.set(token, { sub: p.sub, next, expires: Date.now() + 2 * 3600 * 1000 });
      return { ok: true, url: `${origin}/spill-welcome.html#t=${token}`, expiresAt: new Date(Date.now() + 2 * 3600 * 1000).toISOString() };
    },
    spillAccountSetup(body) {
      const l = state.setupLinks.get(String(body.token || ""));
      const p = l && state.people.get(l.sub);
      if (!l || !p || l.expires < Date.now() || state.passwordSet.has(p.sub)) return { ok: false, error: "This set-up link has expired or was already used." };
      if (body.password === undefined) return { ok: true, email: p.email, name: p.name, next: l.next };
      if (String(body.password).length < 8) return { ok: false, error: "Passwords must be at least 8 characters." };
      state.passwordSet.add(p.sub);
      p.mustChange = false;
      for (const [t, x] of state.setupLinks) if (x.sub === p.sub) state.setupLinks.delete(t);
      return { ok: true, next: l.next };
    },

    spillTrainingEvents(body, signed) {
      if (!signed) return UNKNOWN;
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const events = (typeof training === "function" ? training() : training).filter((e) => (e.endDate || e.date) >= today);
      const version = sha256Hex(canonicalJson(events));
      const unchanged = !!body.since && String(body.since) === version;
      return { ok: true, schema: 1, version, tz: "America/Chicago", today, unchanged, ...(unchanged ? {} : { events }) };
    },
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://fake");
    if (req.method === "GET" && u.pathname === "/spill-welcome.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
      res.end(welcomePage());
      return;
    }
    if (req.method === "GET" && (u.pathname === "/spill-sso.html" || u.pathname === "/")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
      res.end(pickerPage(state));
      return;
    }
    if (req.method !== "POST" || u.pathname !== "/api") { res.writeHead(404, { "content-type": "application/json" }); res.end(JSON.stringify(UNKNOWN)); return; }
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    const raw = Buffer.concat(chunks).toString("utf8");
    let body;
    try { body = JSON.parse(raw || "{}"); } catch { body = {}; }
    const name = String(body.action || "");
    state.calls.push(name);
    const fn = Object.prototype.hasOwnProperty.call(actions, name) && !state.refuse.has(name) ? actions[name] : null;
    const out = fn ? fn(body, name === "spillSsoAuthorize" || name === "spillAccountSetup" ? false : verify(req, raw)) : UNKNOWN;
    res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(out));
  });
  await new Promise((resolve) => server.listen(port, host, resolve));
  origin = `http://${host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host}:${server.address().port}`;
  return {
    url: origin,
    state,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/* The development sign-in page: a picker standing in for the intranet's password form. */
function pickerPage(state) {
  const people = [...state.people.values()].filter((p) => p.active && p.spillRoles.length)
    .map((p) => ({ sub: p.sub, name: p.name, email: p.email, roles: p.spillRoles.join(", ") }));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fake intranet — development only</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:4vh auto;padding:0 1rem;color:#2a374b;background:#fff8e6}
.banner{background:#a1262b;color:#fff;padding:.6rem .9rem;border-radius:8px;font-weight:700}
button{display:block;width:100%;text-align:left;margin:.4rem 0;padding:.6rem .8rem;border:1px solid #2a374b;border-radius:10px;background:#fff;font:inherit;cursor:pointer}
button:focus{outline:3px solid #1f5a80;outline-offset:2px}.muted{color:#4a5568;font-size:.9rem}</style></head><body>
<p class="banner" role="note">Fake intranet — development only. No real accounts, no passwords.</p>
<h1>Choose a fictional account</h1>
<p class="muted">This page stands in for the Badger Supports Connect sign-in so Badger SPILL's real sign-in round trip can run locally.</p>
<div id="list">${people.map((p) => `<button type="button" data-sub="${esc(p.sub)}">${esc(p.name)} <span class="muted">· ${esc(p.email)} · ${esc(p.roles)}</span></button>`).join("")}</div>
<p id="msg" role="alert"></p>
<script>
(function(){
  var q = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  var req = { client: q.get("client")||"", state: q.get("state")||"", challenge: q.get("challenge")||"", redirect: q.get("redirect")||"", nonce: q.get("nonce")||"" };
  var msg = document.getElementById("msg");
  if (!req.client || !req.state || !req.challenge || !req.redirect) { msg.textContent = "Open this page from Badger SPILL's Student Supporter Login."; }
  document.getElementById("list").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    fetch("/api", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify(Object.assign({ action: "spillSsoAuthorize", subject: b.getAttribute("data-sub") }, req)) })
      .then(function (r) { return r.json(); })
      .then(function (r) { if (r.ok && r.redirect.indexOf(req.redirect + "?") === 0) location.replace(r.redirect); else msg.textContent = r.error || "Sign-in failed."; })
      .catch(function () { msg.textContent = "The fake intranet did not answer."; });
  });
})();
</script></body></html>`;
}

/* The development stand-in for the intranet's set-up page (repo/spill-welcome.html in the patch). */
function welcomePage() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fake intranet — set up your account</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:4vh auto;padding:0 1rem;color:#2a374b;background:#fff8e6}
.banner{background:#a1262b;color:#fff;padding:.6rem .9rem;border-radius:8px;font-weight:700}label{display:block;margin-top:.8rem;font-weight:600}
input{width:100%;font:inherit;padding:.5rem}button{margin-top:1rem;font:inherit;padding:.6rem 1rem}</style></head><body>
<p class="banner" role="note">Fake intranet — development only. Nothing typed here is kept.</p>
<h1 id="t">Set up your account</h1><p id="s">One moment…</p>
<form id="f" hidden><label for="p">New password (at least 8 characters)</label><input id="p" type="password" autocomplete="new-password"><button>Set my password</button></form>
<p id="n" hidden><a id="go" href="/">Continue to Badger SPILL</a></p>
<script>
(function(){
  var m = /t=([A-Za-z0-9_-]+)/.exec(location.hash); var token = m ? m[1] : ""; history.replaceState(null, "", location.pathname);
  function post(b){ return fetch("/api",{method:"POST",body:JSON.stringify(b)}).then(function(r){return r.json();}); }
  post({action:"spillAccountSetup",token:token}).then(function(r){
    if(!r.ok){ document.getElementById("s").textContent = r.error; return; }
    document.getElementById("s").textContent = "Account: " + r.email; document.getElementById("f").hidden = false;
  });
  document.getElementById("f").addEventListener("submit", function(e){ e.preventDefault();
    post({action:"spillAccountSetup",token:token,password:document.getElementById("p").value}).then(function(r){
      if(!r.ok){ document.getElementById("s").textContent = r.error; return; }
      document.getElementById("f").hidden = true; document.getElementById("s").textContent = "Your account is ready.";
      if (r.next) document.getElementById("go").href = r.next; document.getElementById("n").hidden = false;
    });
  });
})();
</script></body></html>`;
}

/* ---------------------------------------------------------------- CLI */

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(url.fileURLToPath(import.meta.url))) {
  const arg = (name, d) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : d; };
  const { FIXTURE_PEOPLE, FIXTURE_RESOURCES, fixtureTrainingEvents } = await import("./fixtures.mjs");
  const keyId = process.env.INTRANET_SERVICE_KEY_ID || "dev-intranet";
  const secret = process.env.INTRANET_SERVICE_SECRET || "dev-intranet-service-secret-not-for-production-use-0001";
  const sso = process.env.INTRANET_SSO_SECRET || "dev-intranet-sso-secret-not-for-production-use-000001";
  const spill = process.env.SPILL_SITE_ORIGIN || "http://localhost:8888";
  const f = await startFakeIntranet({
    port: Number(arg("--port", 8899)), people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, training: fixtureTrainingEvents,
    serviceKeys: { [keyId]: { secret } }, ssoSecret: sso, clients: { "badger-spill": { redirect: `${spill}/api/auth/callback` } },
  });
  console.log(`fake intranet (development only) listening at ${f.url}`);
  console.log(`  set in SPILL: INTRANET_ORIGIN=${f.url} INTRANET_SERVICE_KEY_ID=${keyId} INTRANET_SERVICE_SECRET=<the dev secret> INTRANET_SSO_SECRET=<the dev sso secret>`);
}

/* A fictional profile photo for development: a plain head-and-shoulders silhouette on a coloured ground, drawn here as
 * a small PNG so no picture of anyone is involved. The same seed always draws the same picture. */
const PALETTE = [["#c5050c", "#f6d5c8"], ["#2f6f8f", "#d6ebf2"], ["#5a7d2a", "#e3efcf"], ["#7a4a9e", "#eadcf5"], ["#b86a00", "#fbe6c6"], ["#2b5c4f", "#d3ece4"]];
export function fictionalPhoto(seed = 0, size = 96) {
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [ground, figure] = PALETTE[Math.abs(seed) % PALETTE.length].map(hex);
  const inside = (x, y) => {
    const u = x / size, v = y / size;
    const head = (u - 0.5) ** 2 + (v - 0.4) ** 2 < 0.035;
    const body = ((u - 0.5) / 0.34) ** 2 + ((v - 1.02) / 0.3) ** 2 < 1;
    return head || body;
  };
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++) {
      let n = 0;   // four samples a pixel, so the edges are smooth
      for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) if (inside(x + dx, y + dy)) n++;
      for (let c = 0; c < 3; c++) row[1 + x * 3 + c] = Math.round(ground[c] + (figure[c] - ground[c]) * (n / 4));
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;   // 8-bit RGB
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString("base64")}`;
}
