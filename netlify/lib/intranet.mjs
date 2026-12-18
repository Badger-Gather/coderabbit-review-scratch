/* The intranet client (docs/contracts/INTRANET-API.md). Every call is a signed server-to-server
 * POST; nothing here uses a browser cookie, and no case data is ever sent. Failures throw with
 * code "intranet.unavailable" so callers can fail closed. */

import { config } from "./config.mjs";
import { signHeaders } from "./service-auth.mjs";
import { canonicalJson, hmacB64u, safeEqual, sha256B64u } from "./crypto.mjs";
import { SpillError } from "./errors.mjs";

let fetchImpl = (...a) => fetch(...a);
export function setIntranetFetch(fn) { fetchImpl = fn; }

async function call(action, payload = {}) {
  const c = config();
  if (!c.intranet.serviceKeyId || !c.intranet.serviceSecret) {
    throw new SpillError("config.missing", "intranet service credential missing", { status: 503 });
  }
  const body = JSON.stringify({ action, ...payload });
  const headers = {
    "content-type": "application/json",
    ...signHeaders({ keyId: c.intranet.serviceKeyId, secret: c.intranet.serviceSecret, path: c.intranet.apiPath, body }),
  };
  let res;
  try {
    res = await fetchImpl(c.intranet.origin + c.intranet.apiPath, {
      method: "POST", headers, body, signal: AbortSignal.timeout(c.intranet.timeoutMs),
    });
  } catch (e) {
    throw new SpillError("auth.intranet_unavailable", `intranet unreachable: ${e && e.name}`, { status: 503 });
  }
  let out = null;
  try { out = await res.json(); } catch { out = null; }
  if (!res.ok || !out) throw new SpillError("auth.intranet_unavailable", `intranet answered ${res.status}`, { status: 503 });
  if (out.ok !== true) throw new SpillError("auth.intranet_unavailable", `intranet refused ${action}`, { status: 503, extra: { refused: true } });
  return out;
}

export function pkcePair(verifier) {
  return { verifier, challenge: sha256B64u(verifier) };
}

/* `origin`: the SPILL address the round trip runs on (actions/auth.mjs), which the intranet must list for this
 * client in its SPILL_SSO_CLIENTS.
 * `provider=connect` delegates credential choice and session reuse to Connect. Explicit legacy Google/password
 * requests remain distinct for in-flight requests and Admin linking. The signed `method` is never "connect". */
export function ssoRedirectUrl({ state, challenge, nonce, origin = config().siteOrigin, provider = "connect", hint = "" }) {
  const c = config();
  const params = new URLSearchParams({
    client: c.intranet.clientId, state, challenge, nonce,
    redirect: origin + "/api/auth/callback",
    provider: ["connect", "google", "password"].includes(provider) ? provider : "password",
  });
  if (provider === "google" && hint) params.set("hint", hint);
  // Fragment, not query: the parameters never reach a server log on the intranet side.
  return `${c.intranet.origin}${c.intranet.ssoPage}#${params.toString()}`;
}

/* Exchange a one-time code for a signed assertion and verify it.
 *
 * H-S1 (the SPILL half of Connect's H-C1): the redemption is client-authenticated. The call goes
 * through call(), which signs it with SPILL's own service credential (lib/service-auth.mjs), and
 * Connect binds the code to the redeeming client, the redirect address named here and the PKCE
 * challenge behind `verifier` — a code on its own, or a redemption signed by anyone else, is
 * refused there. The credential is never optional: call() throws before fetching without one. */
export async function exchangeCode({ code, verifier, nonce, origin = config().siteOrigin, now = Date.now() }) {
  const c = config();
  const out = await call("spillSsoToken", { client: c.intranet.clientId, code, verifier, redirect: origin + "/api/auth/callback" });
  return verifyAssertion(out, { nonce, now });
}

/* H-S3 (the SPILL half of Connect's H-C6): the one signature algorithm this verifier accepts,
 * pinned — the same value Connect pins for what it signs (SSO_ASSERTION_ALG there). There is no
 * negotiation: the signature is recomputed as HMAC-SHA256 over the assertion's canonical JSON and
 * compared in constant time, so an answer claiming any other algorithm — in the envelope or in the
 * assertion — is refused before the comparison, and an unsigned ("none") answer can never match.
 * During a secret rotation both secrets are accepted (INTRANET_SSO_SECRET_PREVIOUS), so an
 * assertion signed just before the change still verifies until the overlap ends. */
export const SSO_ASSERTION_ALG = "HS256";

export function verifyAssertion(out, { nonce, now = Date.now() }) {
  const c = config();
  if (!c.intranet.ssoSecret) throw new SpillError("config.missing", "intranet SSO secret missing", { status: 503 });
  const a = out && out.assertion;
  if (!a || typeof a !== "object") throw new SpillError("auth.state_mismatch", "no assertion");
  if ((out.alg !== undefined && out.alg !== SSO_ASSERTION_ALG) || (a.alg !== undefined && a.alg !== SSO_ASSERTION_ALG)) {
    throw new SpillError("auth.state_mismatch", "assertion algorithm");
  }
  const sig = String(out.sig || "");
  const signed = canonicalJson(a);
  const secrets = [c.intranet.ssoSecret, c.intranet.ssoSecretPrevious].filter(Boolean);
  if (!secrets.some((s) => safeEqual(hmacB64u(s, signed), sig))) throw new SpillError("auth.state_mismatch", "assertion signature invalid");
  if (a.v !== 1 || a.aud !== c.intranet.clientId || a.iss !== c.intranet.origin) throw new SpillError("auth.state_mismatch", "assertion audience");
  if (!Number.isFinite(a.exp) || a.exp * 1000 < now) throw new SpillError("auth.expired", "assertion expired");
  if (!nonce || a.nonce !== nonce) throw new SpillError("auth.state_mismatch", "assertion nonce");
  if (!a.sub || !a.email) throw new SpillError("auth.state_mismatch", "assertion incomplete");
  if (a.active !== true) throw new SpillError("auth.inactive", "intranet account inactive");
  if (!["password", "google", "passkey"].includes(a.method)) throw new SpillError("auth.state_mismatch", "assertion method");
  return a;
}

/* The shared sign-in quotes (contract §2a, G1): { quotes }. Provider choice is Connect's now, so the
 * answer's Google-availability half is no longer requested or returned (WF-39).
 * Read for the portal's sign-in page and kept for five minutes in this instance; any failure answers no quotes
 * — it never blocks sign-in. Nothing about anyone is sent or received. */
let quoteCache = { until: 0, value: null };
export function resetSigninQuoteCache() { quoteCache = { until: 0, value: null }; }
export async function signinQuotes(now = Date.now()) {
  if (quoteCache.value && now < quoteCache.until) return quoteCache.value;
  let value = { quotes: [] };
  try {
    const out = await call("spillSigninQuotes", {});
    const quotes = (Array.isArray(out.quotes) ? out.quotes : []).filter((q) => typeof q === "string" && q && q.length <= 300).slice(0, 500);
    value = { quotes };
    quoteCache = { until: now + 5 * 60 * 1000, value };
  } catch {
    /* Connect unreachable or refusing: no quote, passwords. Kept for a minute, so a sign-in page opened again and again
       while Connect is down does not ask it each time. */
    quoteCache = { until: now + 60 * 1000, value };
  }
  return value;
}

export async function accountStatus(subjects) {
  const out = await call("spillAccountStatus", { subjects });
  return Array.isArray(out.people) ? out.people : [];
}

export async function accountFeed(since, limit = 500, capabilities = []) {
  return call("spillAccountFeed", { since: since || null, limit, ...(capabilities.length ? { capabilities } : {}) });
}

/* The Badger SPILL AI Policy as Connect currently publishes it (contract §12, policy-revisions-v1):
 * the document's exact stored bytes, their SHA-256 (also the revision id), its version and Connect's
 * source order. Leave `revision` out for the current words; name one to be answered by its hash. The
 * answer is verified before it is believed (lib/policy-documents.mjs). */
export async function policyDocument(revision) {
  return call("spillPolicyDocument", { ...(revision ? { revision } : {}), docId: "spill-ai-use" });
}

export async function resourceExport(since) {
  return call("spillResourceExport", { since: since || null });
}

export async function readinessUpdate(updates) {
  return call("spillReadinessUpdate", { updates });
}

/* Agreements to the Badger SPILL AI Policy (contract §12), so the intranet's own requirement clears:
 * [{ ref, sub, docId, version, sha256, acceptedAt }] → { results: [{ ref, outcome }] }. Since
 * policy-revisions-v1 each item also carries kind: "recorded-evidence": Connect then records the
 * agreement with its original version, hash and time even when it arrives after the words moved on,
 * instead of answering stale (domain/ai-policy.mjs › pushToIntranet). */
export async function policyAcceptance(acceptances) {
  return call("spillPolicyAcceptance", { acceptances });
}

/* An applicant's own profile answers, sent AGAIN when a form is finished or corrected after their
 * Connect account exists (the onboarding sync, 23 November 2026, Nicholas's ruling): the same answers
 * account creation carries (contract §8), Wiscard included, plus pronouns beside them. Creation fills
 * blanks and never replaces; this door is the opposite — the person's newer answer replaces the older
 * one in Connect, except a link the member set themselves there. Items:
 * [{ ref, sub, email, pronouns, profile }] → { results: [{ ref, outcome }] }
 * (netlify/lib/domain/connect-sync.mjs is the caller). */
export async function profileUpdate(updates) {
  return call("spillProfileUpdate", { updates });
}

/* Agreements to the Badger Supports Volunteer Agreement, made here, recorded in Connect as dated
 * acceptances (the onboarding sync, 23 November 2026, Nicholas's ruling: every agreement is recorded
 * in Connect). SPILL's portal owns the agreement's words, so the item carries the forms version the
 * person agreed under and the SHA-256 of the words as SPILL showed them; Connect records exactly
 * that, under its own document id, with the response's ref as the origin ref — the same ref with
 * the same facts answers `existing`, with different facts `refused`.
 * [{ ref, sub, email, version, sha256, acceptedAt }] → { results: [{ ref, outcome }] }. */
export async function agreementAcceptance(acceptances) {
  return call("spillAgreementAcceptance", { acceptances });
}

/* Suspensions made on SPILL, and their lifting (contract §13, from 11 October 2026, needs the intranet):
 * { results: [ { ref, outcome } ] }. Until the intranet answers for the action, it refuses and they wait. */
export async function suspendAccounts(changes) {
  return call("spillSuspendAccount", { changes });
}

/* Upcoming Student Supporter Training sessions (contract §7), for the homepage's Get involved panel. */
export async function trainingEvents(since) {
  return call("spillTrainingEvents", { since: since || null });
}

/* An account for an applicant who finished onboarding (contract §8). The intranet decides: it makes a
 * password-less member with the role SPILL Student Supporter (a trainee here until activated), finds the
 * account the address already has, or answers `inactive`. `profile` holds the applicant's own answers for
 * the roster's profile fields, which the intranet writes only where a field is still blank. */
export async function applicantAccount({ email, name, pronouns, applicant, profile = {} }) {
  const out = await call("spillApplicantAccount", { email, name, pronouns, applicant, profile });
  if (!["created", "existing", "inactive"].includes(out.outcome)) throw new SpillError("auth.intranet_unavailable", "intranet answered an unknown outcome", { status: 503 });
  return out;
}

/* A one-time link for that person to choose their first password (contract §9): { url } for an account
 * SPILL made that has no password yet, { ready: true } once it has one, { notOurs: true } otherwise. */
export async function accountSetupLink(sub, returnTo) {
  return call("spillAccountSetupLink", { sub, returnTo });
}

/* Connect profile photos (contract §14, from 16 October 2026, needs the intranet): up to 50 subjects →
 * [{ sub, version, dataUrl }], dataUrl null for no photo. Asked only for photos whose version the feed moved. */
export async function profilePhotos(subs) {
  const out = await call("spillProfilePhoto", { subs });
  return Array.isArray(out.photos) ? out.photos : [];
}

/* Photos members uploaded on SPILL, for their Connect profile (contract §14, from 17 October 2026, needs the intranet):
 * [{ ref, sub, dataUrl }], at most 10 → { results: [{ ref, outcome, photoVersion }] }, outcome saved, refused or notOurs.
 * Until the intranet answers for the action it refuses, and the photos wait on SPILL (domain/photos.mjs › pushUploads). */
export async function setProfilePhotos(photos) {
  return call("spillSetProfilePhoto", { photos });
}

/* Leadership appointments SPILL confirmed, for the person's Connect record (contract §16,
 * from 21 November 2026, needs the intranet): [{ ref, sub, title, area, roles, appointment, at }],
 * at most 100 → { results: [{ ref, outcome, reason? }] }, outcome applied, existing, unknown,
 * refused or stale. The action is idempotent per ref, so re-sending the same update is the
 * retry (domain/advancement-sync.mjs › pushAppointments). Until the intranet answers for the
 * action it refuses, and the appointments wait on SPILL. */
export async function appointmentUpdate(updates) {
  return call("spillAppointmentUpdate", { updates });
}
