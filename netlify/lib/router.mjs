/* THE ROUTER — every request to /api passes through handle().
 *
 *   GET  /api/public/bundle | resources | asset/<id>   public, cacheable, no personal data
 *   GET  /api/auth/login | callback | dev                          intranet sign-in round trip
 *   GET  /api/health                                               liveness + schema version only
 *   GET  /api/status                                               the public status page's five broad parts (domain/public-status.mjs)
 *   POST /api            { action, ... }                           browser actions (public, staff, recipient, applicant)
 *   POST /api/service    { op, ... }                               signed server-to-server (Apps Script)
 *
 * In testing mode (lib/testing.mjs) every email an action queues is caught in the test mailbox as soon
 * as the action finishes.
 *
 * An action marked `previewMail: true` can be asked `{ preview: true }`: it runs with the same checks,
 * its emails are rendered and everything is rolled back (lib/mail/preview.mjs). One also marked `holdMail: true`
 * can be asked `{ hold: true }`: it runs for real, and every email it queues waits in the mail queue as held
 * until someone releases it (lib/mail/queue.mjs › holdWatch).
 *
 * An action marked `bulkSend: true` (its email goes to many people at once) runs for real only on a
 * fresh session — the holder proved it is them with the step-up passkey within the last 15 minutes
 * (lib/stepup.mjs). The refusal carries `reauthRequired`, and the portal answers it with the proof
 * pop-up, in place, then sends. Previews are never gated.
 *
 * Every action declares `auth` and, for staff actions, a capability. assertActions() runs at module
 * load and refuses to boot if any declaration is missing or names an unknown capability: a typo
 * stops the deploy instead of widening access. Authorisation is decided here and again inside the
 * domain functions (which re-check ownership, case state and flags under row locks).
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { withAfterCommit } from "./after-commit.mjs";
import { config } from "./config.mjs";
import { q, tx, viaPool, schemaVersion, SCHEMA_VERSION } from "./db.mjs";
import { migrationsBehind } from "./schema-check.mjs";
import { SpillError, errTag } from "./errors.mjs";
import { recordErrorReport, resolveTestOrigin, isServerErrorNumber } from "./error-reports.mjs";
import { ALL_CAPABILITIES } from "./roles.mjs";
import { json, text, redirect, readBody, readCookie, fromAnotherSite, hasPrototypeKey, requestId, clientIp, PLATFORM_COOKIE,
  STAFF_COOKIE, RECIPIENT_COOKIE, RIGHTS_COOKIE, JOIN_COOKIE, VIEWAS_COOKIE, UPLOAD_LIMIT, BODY_LIMIT, PORTAL_HINT, portalHintCookie } from "./http.mjs";
import { readStaffSession, readRecipientSession, readApplicantSession, readRightsSession } from "./sessions.mjs";
import { hit, networkKey } from "./ratelimit.mjs";
import { signedBy, verifyServiceRequest } from "./service-auth.mjs";
import { activity, markActivity, markClean, markPresence, nonce } from "./quiet.mjs";
import { recordCaller, cleanCallerId } from "./caller-log.mjs";
import { guardDbEpisode, guardedQuietReply } from "./db-awake-guard.mjs";
import { publicRoutes } from "../actions/public.mjs";
import { authRoutes, authActions } from "../actions/auth.mjs";
import { staffActions } from "../actions/staff.mjs";
import { coordinatorActions } from "../actions/coordinator.mjs";
import { adminActions } from "../actions/admin.mjs";
import { recipientActions } from "../actions/recipient.mjs";
import { rightsActions } from "../actions/rights.mjs";
import { masterActions } from "../actions/master.mjs";
import { localAuthActions } from "../actions/local-auth.mjs";
import { centralActions } from "../actions/central.mjs";
import { platformActions } from "../actions/platform.mjs";
import { rosterAdminActions } from "../actions/roster-admin.mjs";
import { setupActions } from "../actions/setup.mjs";
import { localResourceActions } from "../actions/local-resources.mjs";
import { localTrainingActions } from "../actions/local-training.mjs";
import { testingActions } from "../actions/testing.mjs";
import { feedbackActions } from "../actions/feedback.mjs";
import { recruitmentActions } from "../actions/recruitment.mjs";
import { applicationActions } from "../actions/applications.mjs";
import { applicantStaffActions } from "../actions/applicants.mjs";
import { workActions } from "../actions/work.mjs";
import { reminderActions } from "../actions/reminders.mjs";
import { bugActions } from "../actions/bugs.mjs";
import { notesActions } from "../actions/notes.mjs";
import { viewAsActions } from "../actions/viewas.mjs";
import { advancementActions } from "../actions/advancement.mjs";
import { stepupActions } from "../actions/stepup.mjs";
import { sessionFresh, stepupRequired } from "./stepup.mjs";
import { serviceOps } from "../actions/service.mjs";
import { testingOn, captureMail } from "./testing.mjs";
import { previewMail, approvalHashOf } from "./mail/preview.mjs";
import { cleanOneOff, applyOneOff } from "./mail/oneoff.mjs";
import { holdWatch, presserWatch, queuedWatch } from "./mail/queue.mjs";
import { recordRefusal } from "./access.mjs";
import { banFor, recordBanned } from "./signins.mjs";
import { alertsNow } from "./domain/alerts.mjs";
import { publicStatus, maintenanceStatus } from "./domain/public-status.mjs";
import { readPlatformSession, platformPrincipal, platformMayRead, recordPlatformRead } from "./domain/platform.mjs";
import { audit } from "./audit.mjs";
import { referenceFor } from "./refcode.mjs";

export const ACTIONS = { ...recipientActions, ...rightsActions, ...staffActions, ...coordinatorActions, ...adminActions, ...masterActions, ...localAuthActions, ...rosterAdminActions, ...setupActions, ...localResourceActions, ...localTrainingActions, ...authActions, ...testingActions, ...feedbackActions,
  ...recruitmentActions, ...applicationActions, ...applicantStaffActions, ...workActions, ...reminderActions, ...bugActions, ...viewAsActions, ...notesActions, ...centralActions, ...platformActions, ...advancementActions, ...stepupActions };

export function assertActions(actions = ACTIONS) {
  const caps = new Set(ALL_CAPABILITIES);
  for (const [name, a] of Object.entries(actions)) {
    if (!a || typeof a.run !== "function") throw new Error(`action ${name} has no handler`);
    if (!["public", "staff", "recipient", "applicant", "rights"].includes(a.auth)) throw new Error(`action ${name} has no valid auth`);
    if (a.auth === "staff") {
      const perms = Array.isArray(a.perm) ? a.perm : [a.perm];
      if (!a.perm || !perms.length || perms.some((p) => !caps.has(p))) throw new Error(`action ${name} names an unknown capability ${a.perm}`);
    } else if (a.perm) {
      throw new Error(`action ${name} is ${a.auth} but declares a capability`);
    }
    if (a.previewMail && (a.tx === false || a.write === false || a.auth !== "staff")) throw new Error(`action ${name} cannot be previewed: only a staff write in one transaction can`);
    if (a.holdMail && !a.previewMail) throw new Error(`action ${name} can hold its mail only if it can show it first (previewMail)`);
    if (a.bulkSend && !a.previewMail) throw new Error(`action ${name} sends in bulk only if it can show the mail first (previewMail)`);
    if (a.captcha && (a.auth !== "public" || !(a.rate || []).some((r) => r.endsWith(".global")))) throw new Error(`action ${name} is behind the CAPTCHA but has no site-wide bucket to hold back`);
  }
  for (const [op, o] of Object.entries(serviceOps)) {
    // A scope, or a list of scopes any one of which is enough (the mail ops take the live or the test transport's).
    const scopes = o && (Array.isArray(o.scope) ? o.scope : [o.scope]);
    if (!o || typeof o.run !== "function" || !scopes.length || scopes.some((s) => typeof s !== "string" || !s)) throw new Error(`service op ${op} needs a scope and a handler`);
  }
}
assertActions();

let schemaChecked = false;
async function ensureSchema() {
  if (schemaChecked) return;
  const v = await schemaVersion();
  if (v < SCHEMA_VERSION) throw new SpillError("maintenance", `database schema ${v} is older than ${SCHEMA_VERSION}`, { status: 503 });
  schemaChecked = true;
}

/* Every error body carries its reference (the error-reference scheme, adopted 4 December
 * 2026): the type's registry number (site/shared/error-registry.mjs) and this request's
 * incident code (lib/refcode.mjs), added here — the one place error bodies are made — so no
 * action can forget it. The reference stands after the message and any remedy the error
 * carries; the words themselves never change. */
function errorBody(err, rid) {
  if (err instanceof SpillError) {
    const status = err.status || 200;
    return { status, body: { ok: false, code: err.code, message: err.message, ...err.extra, reference: referenceFor(err.code, status, rid) } };
  }
  console.error(rid, "unhandled:", errTag(err));
  return {
    status: 500,
    body: {
      ok: false, code: "server.error", reference: referenceFor("server.error", 500, rid),
      ...(err && err.scenario ? { scenario: String(err.scenario), scenarioName: String(err.scenarioName || "") } : {}),
    },
  };
}

/* One structured log line per error, and the same reference kept in the audit log — the
 * scheme's durable record: a maintainer searching either half (the type number or the
 * incident code) finds this exact request. The line names the number, the code, the action
 * and the status; never the error's message (a message can carry submitted text — the rule
 * test/logging.test.mjs pins). Keeping the record never changes the answer the person
 * gets: the database may be the very thing that failed, so a failed write is swallowed.
 * The audit row is skipped only for junk refused before anything was looked at (an unknown
 * address or action, an unsigned service call, a cross-site or malformed body: `record:
 * false`, or `err.junk` from handleAction's own checks). Those keep the log line, so the
 * reference still finds the occurrence, but a scanner walking made-up addresses under the
 * edge rate limit no longer writes a row — and wakes the database — on every turn
 * (burn hunt, 11 December 2026). */
function noteError(context, { rid, reference, code, status, path = "", action = "", roleClass = "public", origin = {}, record = true }) {
  const number = reference ? reference.split(" ")[0] : "";
  console.error(JSON.stringify({ event: "error", ref: rid, number, code: code || "", ...(action ? { action } : {}), path, status, at: new Date().toISOString() }));
  /* The Confidential Concern pathway is sealed in the audit log (test/concern-route.test.mjs:
   * the log is the Technical Coordinator's to read, and it must hold nothing about concerns —
   * not the action, not a pathway code, not even a pathway-specific number). Its errors keep
   * their reference and this log line; the audit row records only that the reference was
   * issued, and its status. */
  const sealed = (code || "").startsWith("concern") || (action || "").startsWith("concern.");
  const details = sealed ? { status } : { number, code: code || "", status, ...(action ? { action } : {}) };
  if (context && record) later(context, (async () => {
    await audit(viaPool(), { actorKind: "platform", action: "error.reference", targetType: "error", targetId: reference || rid,
      outcome: status >= 500 ? "error" : "refused", details });
  })().catch(() => {}));
  /* A server error (the E9xx class) also leaves an automatic error report (lib/error-reports.mjs):
   * the same generated facts — the number, the code, the action, the class of person who met it
   * and this request's incident code — folded into a group the morning summary carries to
   * Operations. Best effort, after the answer, like the audit row above; a failed write is
   * swallowed, and the concern sealing is applied again inside recordErrorReport. */
  const num = Number(String(number || "").replace(/^E/, ""));
  if (context && isServerErrorNumber(num)) {
    later(context, (async () => {
      const db = viaPool();
      /* Test activity is marked, never mixed with real errors (lib/error-reports.mjs): the
       * origin is resolved here, on the error path only, from the record's own marks. */
      const test = await resolveTestOrigin(db, { action, ...origin });
      await recordErrorReport(db, { number: num, code: code || "", action, roleClass, incident: rid, test });
    })().catch(() => {}));
  }
}

/* An error answered directly rather than through errorBody (an unknown path, a refused
 * service call): the same body shape, the same reference, the same record. */
function errorReply(context, { rid, code, status, path = "", extra = {}, record = true }) {
  const reference = referenceFor(code, status, rid);
  noteError(context, { rid, reference, code, status, path, record });
  return json({ ok: false, code, ...extra, reference }, { status, rid });
}

/* A refusal the browser is redirected to the sign-in page for (a banned network address, a
 * throttled sign-in): the reference rides the URL, so the sign-in page can show it under
 * the error, and the error is recorded like any other before the browser leaves. */
function signinErrorRedirect(context, rid, path, code, status) {
  const reference = referenceFor(code, status, rid);
  noteError(context, { rid, reference, code, status, path });
  return redirect(`/portal/#/signin?error=${encodeURIComponent(code)}&ref=${encodeURIComponent(reference)}`, { rid });
}

/* Every answer to a request that carried a validated session names the publish that gave it (Netlify's
 * deploy id), so an open portal tab can tell that SPILL was published again and offer a reload
 * (site/assets/js/lib/api.js). Answers to anyone else — the public bundle, the health and status
 * checks, a refused sign-in — carry no build name at all: the exact build a deployment runs is not
 * public information (exposure fixes, 30 November 2026; the decision of 10 October 2026 stands for
 * signed-in answers, whose tabs are the ones that need the reload offer). No deploy id (tests, the
 * dev server without one): no header. `flags.authed` is set where a session is validated below. */
const buildOf = (context) => (context && context.deploy && context.deploy.id) || process.env.DEPLOY_ID || "";

/* Work that needn't hold up the answer: handed to Netlify to finish after it, or awaited where there is no Netlify. */
const later = (context, p) => (context && typeof context.waitUntil === "function" ? context.waitUntil(p) : p);

export async function handle(req, context = {}) {
  const flags = {};
  const res = await route(req, context, flags);
  const build = buildOf(context);
  if (build && flags.authed && res && res.headers) {
    try { res.headers.set("x-spill-build", String(build).slice(0, 64)); } catch { /* a response with fixed headers keeps them */ }
  }
  return res;
}

/* One auth route, GET or the callback's POST (H-S2): a throttled browser on this leg of the round
 * trip lands on the sign-in page, which says to wait and try again, rather than on a page of JSON
 * (abuse audit, 25 October 2026). */
async function dispatchAuthRoute(fn, req, { url, path, rid, context }) {
  // A sign-in can add a person or a session: the timed calls look again (lib/quiet.mjs).
  try {
    const res = await fn(req, { url, path, rid, context });
    /* A sign-in failure on this leg answers with a redirect to the sign-in page, not an
     * error body (the handlers build it, actions/auth.mjs › errorTo): record it here, from
     * the reference the handler put on the URL, so it is logged like every other error. */
    const loc = res && res.headers && typeof res.headers.get === "function" ? res.headers.get("location") : null;
    if (loc && loc.includes("/signin?error=")) {
      const q = new URLSearchParams(loc.split("?")[1] || "");
      noteError(context, { rid, reference: q.get("ref") || "", code: q.get("error") || "", status: res.status, path });
    }
    return res;
  }
  catch (e) {
    if (!(e instanceof SpillError && e.status === 429)) throw e;
    const r = signinErrorRedirect(context, rid, path, "rate.limited", 429);
    if (e.extra && e.extra.retryAfter) r.headers.set("retry-after", String(e.extra.retryAfter));
    return r;
  } finally { await markActivity("sign-in"); }
}

async function route(req, context, flags = {}) {
  const rid = requestId();
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  try {
    // The public status page asks first, so it can say "maintenance" (or "down") rather than fail.
    if ((req.method === "GET" || req.method === "HEAD") && path === "/api/status") return await statusRoute(req, rid);
    if (config().maintenance) throw new SpillError("maintenance", "maintenance", { status: 503 });
    if (req.method === "GET" || req.method === "HEAD") {
      if (path === "/api/health") {
        // Who is checking, by caller ID when they send one (lib/caller-log.mjs): Blobs only.
        await recordCaller({ action: "health", callerId: req.headers.get("x-badger-caller-id") || "unknown",
          token: req.headers.get("authorization") || "", userAgent: req.headers.get("user-agent") || "", verified: false });
        // Health tells the truth about the database (audit stage 04, F2). schemaVersion()
        // answers 0 when its read fails, and a migrated database never reads 0 (migration
        // 001 sets the counter to 1), so a 0 — or a behind read that throws — is a database
        // this answer must not call well; nor may it when the counter stands behind
        // SCHEMA_VERSION, or when any migration's tables or columns are missing. `behind`:
        // migrations the database lacks a table or column of (lib/schema-check.mjs), by name only.
        let v = 0, behind = [], unread = false;
        try {
          v = await schemaVersion();
          behind = (await migrationsBehind(viaPool())).map((b) => b.migration);
          if (!v) unread = true;
        } catch { unread = true; }
        const ok = !unread && v >= SCHEMA_VERSION && behind.length === 0;
        return json({ ok, schema: v, expected: SCHEMA_VERSION, behind, mode: config().mode }, { status: ok ? 200 : 503, rid });
      }
      /* Only the asset, open-picture and wave routes carry a suffix; every other
       * public/auth route is exact. A made-up suffix (/api/public/bundle/x) used
       * to run the handler past the CDN copy, limiter or none, on every turn —
       * now it is the unknown address it is, answered before anything is read
       * (burn hunt round 3, 11 December 2026). */
      const SUFFIXED = ["/api/public/asset", "/api/public/open", "/api/public/wave"];
      const matches = (prefix) => path === prefix || (SUFFIXED.includes(prefix) && path.startsWith(prefix + "/"));
      const known = path === "/api/health/alerts" || path.startsWith("/api/portal/")
        || [...Object.keys(publicRoutes), ...Object.keys(authRoutes)].some(matches);
      if (!known) return errorReply(context, { rid, code: "not_found", status: 404, path, record: false });
      await ensureSchema();
      // For an uptime monitor outside SPILL (lib/domain/alerts.mjs): 503 while any alert lasts, naming only their kinds,
      // so someone hears even when SPILL's own mail can't reach them. The CDN answers repeats for a minute.
      if (path === "/api/health/alerts") {
        await hit(viaPool(), "api.ip", networkKey(clientIp(req)));
        const kinds = (await alertsNow(viaPool())).map((a) => a.kind);
        return json({ ok: !kinds.length, alerts: kinds }, { status: kinds.length ? 503 : 200, rid,
          headers: { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=60", "netlify-vary": "query=spill_cache" } });
      }
      // A banned network address can't begin or finish a portal sign-in (lib/signins.mjs).
      if (Object.keys(authRoutes).some((p) => path === p) && await banFor(viaPool(), clientIp(req))) {
        await recordBanned(viaPool(), { method: path.endsWith("/dev") ? "dev" : "connect", ip: clientIp(req), req });
        return signinErrorRedirect(context, rid, path, "auth.banned", 403);
      }
      // The portal's own code, served only to a validated staff or platform session (fix 3, below).
      if (path.startsWith("/api/portal/")) return await portalAssetRoute(req, { path, rid, flags });
      for (const [prefix, fn] of Object.entries(publicRoutes)) {
        if (matches(prefix)) return await fn(req, { url, path, rid, context });
      }
      for (const [prefix, fn] of Object.entries(authRoutes)) {
        if (path !== prefix) continue;
        return await dispatchAuthRoute(fn, req, { url, path, rid, context });
      }
      return errorReply(context, { rid, code: "not_found", status: 404, path });
    }
    if (req.method !== "POST") return errorReply(context, { rid, code: "request.invalid", status: 405, path, record: false });
    // H-S2: Connect returns the sign-in code by POST (form_post), so the callback — only the
    // callback — is also dispatched on POST, under the same ban check as its GET form. Every
    // other auth path stays GET-only; a POST anywhere else keeps the answers below.
    if (path === "/api/auth/callback") {
      if (await banFor(viaPool(), clientIp(req))) {
        await recordBanned(viaPool(), { method: "connect", ip: clientIp(req), req });
        return signinErrorRedirect(context, rid, path, "auth.banned", 403);
      }
      await ensureSchema();
      return await dispatchAuthRoute(authRoutes[path], req, { url, path, rid, context });
    }
    // Before the schema check: a timed call with nothing to do answers without waking the database (lib/quiet.mjs).
    if (path === "/api/service") return await handleService(req, { rid, context });
    if (path !== "/api") return errorReply(context, { rid, code: "not_found", status: 404, path, record: false });
    return await handleAction(req, { rid, context, flags });
  } catch (err) {
    const { status, body } = errorBody(err, rid);
    /* Junk refused before a lookup keeps no audit row (above). The same holds
     * for a known action refused before any session was validated — no/invalid
     * session, banned, throttled: a scanner replaying one at a steady cadence
     * otherwise writes an audit row (and wakes the database) every turn. The
     * log line and reference stand; a person who met a form error, and every
     * signed-in error, keeps the row (burn hunt round 3, 11 December 2026). */
    const unauthJunk = !flags.authed && [401, 403, 429].includes(status)
      && /^(auth\.|recipient\.session|applicant\.session|rights\.session|rate\.limited|request\.cross_site)/.test(body.code || "");
    noteError(context, { rid, reference: body.reference, code: body.code, status, path, action: flags.action || "", roleClass: flags.roleClass || "public", origin: flags.origin || {}, record: !(err && err.junk) && !unauthJunk });
    // A throttled answer says when to try again in the header browsers and clients read, as well as in its body.
    return json(body, { status, rid, headers: status === 429 && body.retryAfter ? { "retry-after": String(body.retryAfter) } : {} });
  }
}

/* GET /api/status: answered from the CDN for a minute, so a crowd refreshing the page costs one check a minute. Every
 * answer is 200 with the parts' states; a check that can't reach the database says so in them. */
async function statusRoute(req, rid) {
  const headers = { "cache-control": "public, max-age=0, must-revalidate", "netlify-cdn-cache-control": "public, durable, s-maxage=60, stale-while-revalidate=60", "netlify-vary": "query=spill_cache" };
  if (config().maintenance) return json({ ok: true, ...maintenanceStatus() }, { rid, headers });
  try { await hit(viaPool(), "api.ip", networkKey(clientIp(req))); } catch (e) { if (e instanceof SpillError && e.status === 429) throw e; }
  return json({ ok: true, ...(await publicStatus(viaPool())) }, { rid, headers });
}

/* What a banned network address may not do (lib/signins.mjs): sign in to the portal, use it, or open an
 * applicant's onboarding page. The public SPILL form, the application and a SPILLer's private response page
 * stay open to every address (the owner's ruling, 11 October 2026). */
const BANNED_PUBLIC = new Set(["auth.master", "auth.local", "auth.local.set", "auth.google", "central.disable", "central.status", "central.distribution", "central.reinstate", "platform.request", "platform.exchange", "join.exchange", "join.renew", "join.lost"]);
const guarded = (name, action) => action.auth === "staff" || action.auth === "applicant" || BANNED_PUBLIC.has(name);

/* The portal's code, behind sign-in (exposure fix 3, 30 November 2026). The build writes the portal's
 * fingerprinted modules to netlify/portal-assets/ instead of the published site (ops/artifact.mjs);
 * this route is their only way out, and it answers only a request whose staff session — or a platform
 * session standing in for one, as in handleAction — the server has just validated. Anything else,
 * and any name that is not a file in the package, is the same 404 an unknown action gets, so the
 * route confirms nothing to a caller without a session. The bytes are the build's own, identical for
 * every signed-in caller, so a browser may keep them as long as the name lasts (the name is a hash of
 * the bytes). */
const PORTAL_ASSETS_DIR = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..", "portal-assets");
async function portalAssetRoute(req, { path: p, rid, flags }) {
  /* The session is validated before the name is looked at, so a malformed name costs the
   * same work as a well-formed one and the two 404 answers stay indistinguishable
   * (exposure fix 3, completed 30 November 2026). */
  let ok = false;
  try {
    await readStaffSession(viaPool(), readCookie(req, STAFF_COOKIE), { viewAsToken: readCookie(req, VIEWAS_COOKIE) });
    ok = true;
  } catch {
    try { ok = !!(await readPlatformSession(viaPool(), readCookie(req, PLATFORM_COOKIE))); } catch { ok = false; }
  }
  if (!ok) return json({ ok: false, code: "not_found" }, { status: 404, rid });
  flags.authed = true;
  const rel = p.slice("/api/portal/".length);
  if (!/^[a-z0-9][a-z0-9._/-]*\.js$/i.test(rel) || rel.split("/").includes("..")) return json({ ok: false, code: "not_found" }, { status: 404, rid });
  const file = path.join(PORTAL_ASSETS_DIR, rel);
  if (!file.startsWith(PORTAL_ASSETS_DIR + path.sep) || !fs.existsSync(file)) return json({ ok: false, code: "not_found" }, { status: 404, rid });
  /* The name must match the package's own spelling exactly, segment by segment: a
   * case-insensitive filesystem would otherwise serve a case-varied name the build never
   * wrote, where a case-sensitive one answers 404 (exposure fix 3, completed
   * 30 November 2026). */
  let dir = PORTAL_ASSETS_DIR;
  for (const seg of rel.split("/")) {
    let entries;
    try { entries = fs.readdirSync(dir); } catch { entries = []; }
    if (!entries.includes(seg)) return json({ ok: false, code: "not_found" }, { status: 404, rid });
    dir = path.join(dir, seg);
  }
  const bytes = req.method === "HEAD" ? null : fs.readFileSync(file);
  return new Response(bytes, {
    status: 200,
    headers: {
      "content-type": "text/javascript; charset=utf-8",
      "cache-control": "private, max-age=31536000, immutable",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

async function handleAction(req, { rid, context, flags = {} }) {
  /* Junk refused before a known action is even named: the log line stands, the audit row
   * does not (noteError) — a made-up action at a steady cadence must not write, or wake
   * the database, on every turn. */
  const junk = (code, message, status) => { const e = new SpillError(code, message, { status }); e.junk = true; throw e; };
  if (fromAnotherSite(req)) junk("request.cross_site", "cross-site", 403);
  if (req.headers.get("x-spill-request") !== "1") junk("request.cross_site", "missing request header", 403);
  const ctype = String(req.headers.get("content-type") || "");
  if (!ctype.startsWith("application/json")) junk("request.invalid", "JSON only", 415);
  const raw = await readBody(req, UPLOAD_LIMIT);
  if (raw.tooLarge) junk("request.too_large", "too large", 413);
  let body;
  try { body = JSON.parse(raw.text || "{}"); } catch { junk("request.invalid", "bad JSON", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || hasPrototypeKey(body)) junk("request.invalid", "bad body", 400);
  const name = String(body.action || "");
  flags.action = name;   // the router's error record names the action that was refused
  const action = Object.prototype.hasOwnProperty.call(ACTIONS, name) ? ACTIONS[name] : null;
  if (!action) junk("not_found", "unknown action", 404);
  if (!action.upload && Buffer.byteLength(raw.text || "", "utf8") > BODY_LIMIT) junk("request.too_large", "too large", 413);
  /* The schema check stands after the junk checks, so a cold instance answers made-up
   * actions without its one SELECT too; every known action still meets it before the
   * ban list, the limiter or a session read. */
  await ensureSchema();

  if (guarded(name, action) && await banFor(viaPool(), clientIp(req))) {
    if (name === "auth.master") await recordBanned(viaPool(), { method: "admin", ip: clientIp(req), req });
    throw new SpillError("auth.banned", "this network address is banned", { status: 403 });
  }
  await hit(viaPool(), "api.ip", networkKey(clientIp(req)));
  const cookies = [];
  const ctx = { body, req, rid, ip: clientIp(req), cookies, setCookie: (c) => cookies.push(c), principal: null, session: null, recipient: null, applicant: null, rights: null };
  // Work the answer must not wait for (the lost-link forms): after the reply on Netlify, before it where there's no waitUntil.
  // Its own after-commit jobs run when it commits; a failure is logged, as the answer has gone.
  ctx.defer = (what, job) => later(context, withAfterCommit(job, { rid }).catch((e) => console.error(rid, `${what}:`, errTag(e))));

  if (action.auth === "staff") {
    let s = null;
    try {
      s = await readStaffSession(viaPool(), readCookie(req, STAFF_COOKIE), { viewAsToken: readCookie(req, VIEWAS_COOKIE) });
    } catch (e) {
      // A platform session (Phase 2, W8) stands in only when no staff session does:
      // aggregate information only — the read-only actions named in
      // PLATFORM_AGGREGATE_ACTIONS (lib/domain/platform.mjs), and nothing else.
      const p = await readPlatformSession(viaPool(), readCookie(req, PLATFORM_COOKIE));
      if (!p) {
        /* The public pages ask `me` to confirm the portal hint cookie before believing it; when the
         * answer is no, the stale hint dies with this answer too, not only in the page, so a browser
         * whose pages never run that check still loses it (the stale-hint fix, 5 December 2026). */
        if (name === "me" && readCookie(req, PORTAL_HINT)) {
          const { status, body } = errorBody(e, rid);
          return json(body, { status, rid, cookies: [portalHintCookie(false)] });
        }
        throw e;
      }
      if (action.write !== false) throw new SpillError("perm.denied", "platform admins can look, not change", { status: 403 });
      // Confidential concerns (lib/domain/concerns.mjs) are the one read this door does not
      // open: the pathway's documents name leadership as the only audience, so a platform
      // session is refused here — the centre operator who needs a concern uses their own
      // account on the instance, where the read is theirs and recorded like anyone's.
      const actionPerms = Array.isArray(action.perm) ? action.perm : [action.perm];
      if (actionPerms.includes("concern.read") || actionPerms.includes("concern.act")) {
        throw new SpillError("perm.denied", "concern reports are read by leadership on this instance only", { status: 403 });
      }
      // Submitter rights requests (lib/domain/rights.mjs) are the same: the verified address
      // and the requester's words are leadership's on this instance, so this door refuses too.
      if (actionPerms.includes("rights.read") || actionPerms.includes("rights.act")) {
        throw new SpillError("perm.denied", "submitter requests are read by leadership on this instance only", { status: 403 });
      }
      // Aggregate information only (Nicholas's ruling, 7 December 2026, on
      // confidentiality finding F-1): past the two sealed families above, a platform
      // session runs only the reads named in PLATFORM_AGGREGATE_ACTIONS — counts,
      // totals and service figures at instance level. A read that returns a record
      // about a person or a case stops here, as does any read added later that has
      // not been named there.
      if (!platformMayRead(name)) {
        throw new SpillError("perm.denied", "platform sessions read instance totals only", { status: 403 });
      }
      // Per-read record (Nicholas's amendment, 7 December 2026): the read is
      // recorded in the audit log as it is let through, before it runs — a read
      // the log cannot record does not run.
      await recordPlatformRead(viaPool(), p, name);
      s = { principal: platformPrincipal(p), session: { platform: true }, platform: p };
    }
    ctx.principal = s.principal;
    ctx.session = s.session;
    flags.roleClass = s.platform ? "platform" : "staff";   // the error report's class of person (noteError)
    flags.origin = { personId: s.principal ? s.principal.personId : null };   // its test-origin evidence, resolved in noteError
    if (s.platform) ctx.platform = s.platform;
    /* A session has been validated: this request's answers may name the build from here,
     * even when the permission check, the view-as refusal or the staff rate limit below
     * refuses the action itself (exposure fix 4, completed 30 November 2026). */
    flags.authed = true;
    const perms = Array.isArray(action.perm) ? action.perm : [action.perm];
    if (!perms.some((p) => s.principal.has(p))) {
      // Counted for Roles & Permissions › Refused recently (access.mjs); a failure to count never changes the refusal.
      try { await recordRefusal(viaPool(), { personId: s.principal.personId, action: name, needs: perms }); }
      catch (e) { console.error(rid, "refusal not counted:", errTag(e)); }
      throw new SpillError("perm.denied", "permission denied", { status: 403, extra: { needs: perms } });
    }
    // View as is read-only: while an Admin is viewing as a member, every state-changing action is
    // refused here, whoever the member's roles allow it to — the one exception ends the view.
    if (s.session.view_as && action.write !== false && name !== "admin.viewas.end") {
      throw new SpillError("viewas.read_only", "viewing as someone else is read-only", { status: 403 });
    }
    await hit(viaPool(), action.write !== false ? "staff.write" : "staff.read", s.platform ? `platform:${s.platform.email}` : s.principal.personId);
  } else if (action.auth === "recipient") {
    ctx.recipient = await readRecipientSession(viaPool(), readCookie(req, RECIPIENT_COOKIE));
    flags.roleClass = "recipient";
    flags.origin = { caseId: ctx.recipient ? ctx.recipient.case_id : null };
  } else if (action.auth === "rights") {
    ctx.rights = await readRightsSession(viaPool(), readCookie(req, RIGHTS_COOKIE));
  } else if (action.auth === "applicant") {
    ctx.applicant = await readApplicantSession(viaPool(), readCookie(req, JOIN_COOKIE));
    flags.roleClass = "applicant";
    flags.origin = { direct: !!(ctx.applicant && ctx.applicant.is_test) };
  }
  // A session was validated above (staff, platform, recipient or applicant): this request's answers
  // may name the build (handle(), above) and may be served the portal's code.
  if (ctx.session || ctx.recipient || ctx.applicant || ctx.rights || ctx.platform) flags.authed = true;
  // Charged in the order listed, stopping at the first that refuses: an action lists its per-network buckets before its
  // site-wide one, so a network over its own limit never spends what the rest of the site shares (security audit run 1).
  // An action behind the CAPTCHA (`captcha: true`) spends its site-wide bucket only once the CAPTCHA has passed, when it
  // calls ctx.passedCheck(): otherwise requests that never solve it, from enough addresses, would fill the bucket and
  // refuse every real person (abuse audit, 25 October 2026).
  const shared = action.captcha ? (action.rate || []).filter((r) => r.endsWith(".global")) : [];
  if (action.rate) for (const r of action.rate) if (!shared.includes(r)) await hit(viaPool(), r, r.endsWith(".global") ? "all" : networkKey(ctx.ip));
  ctx.passedCheck = async () => { for (const r of shared.splice(0)) await hit(viaPool(), r, "all"); };
  // Someone is signed in and using SPILL: the Connect sync may run again (functions/sync.mjs).
  if ((action.auth === "staff" || action.auth === "recipient" || action.auth === "applicant" || action.auth === "rights") && !ctx.platform) await later(context, markPresence());

  // Every portal action counts as a write for the timed calls, however it ends
  // (lib/quiet.mjs) — except the two read-only checks that run on a cadence or
  // on every public page: the minute counts poll and `me`. Neither creates
  // work for a timed call, yet each spoiled every clean mark, the settings
  // mirror and the worker's due note, so while a portal tab stood open the
  // timer doors went live on every call and the worker ran in full every
  // five minutes (burn hunt round 3, 11 December 2026). Presence (above)
  // still marks, so the Connect sync gate is unchanged.
  try {
    const out = await runAction(req, { rid, name, action, body, ctx, cookies });
    // A platform admin's view of a case's content is audited under their own name
    // (Phase 2, W8): the case, the admin, and the action — never what was read.
    if (ctx.platform && body.caseId && (Array.isArray(action.perm) ? action.perm : [action.perm]).includes("case.read")) {
      // A failed audit write never changes the answer, but it is logged: a platform view that
      // could not be recorded must be visible somewhere, never silently unrecorded.
      await audit(viaPool(), { actorKind: "platform", action: "platform.case_viewed", targetType: "case", targetId: String(body.caseId),
        details: { name: ctx.platform.name, email: ctx.platform.email, via: name } })
        .catch((e) => console.error(rid, "platform case view not audited:", errTag(e)));
    }
    return out;
  } finally {
    if (name !== "notify.summary" && name !== "me") await later(context, markActivity(name));
  }
}

async function runAction(req, { rid, name, action, body, ctx, cookies }) {
  // A one-off (lib/mail/oneoff.mjs): the sender's own wording instead of the template's, for
  // this send only. Only an action that can be previewed can send one — the wording is laid
  // over exactly the emails the preview showed, after their fingerprint checks out.
  const oneOff = body.oneOff != null ? cleanOneOff(body.oneOff) : null;
  if (oneOff && !action.previewMail) throw new SpillError("request.invalid", "this action can't send a one-off email", { status: 400 });
  if (body.preview === true) {
    if (!action.previewMail) throw new SpillError("request.invalid", "this action has no preview", { status: 400 });
    // canEditTemplate: the pop-up's Edit Template control shows only for whoever already
    // holds content.edit, the capability that governs the template editor (lib/mail/oneoff.mjs).
    return json({ ok: true, ...(await previewMail((db) => action.run({ ...ctx, db }), { oneOff, principal: ctx.principal })), canEditTemplate: !!(ctx.principal && ctx.principal.has("content.edit")) }, { rid });
  }
  // A bulk send (bulkSend: the email goes to many people at once) runs only on a fresh session:
  // its holder proved it is them, with the step-up passkey, within the last 15 minutes (the
  // owner's split ruling, 23 November 2026 — bulk sends get the proof; Publish does not). The
  // preview above is never gated: the sender looks first, and the proof is asked at the send
  // press. A hold queues the same bulk mail, so it is gated the same way.
  if (action.bulkSend && !sessionFresh(ctx.session)) throw stepupRequired("Verify your identity before this email sends.");
  if (body.hold === true && !action.holdMail) throw new SpillError("request.invalid", "this action's mail can't be held", { status: 400 });
  // Sent with the fingerprint of the preview approved (mail/preview.mjs › approvalHash): what it queues now must be what
  // was shown, or nothing is queued and the coordinator is asked to look again (P S3, 25 October 2026).
  const bound = action.previewMail && typeof body.previewHash === "string";
  const run = () => (action.tx === false ? action.run({ ...ctx, db: viaPool() }) : tx(async (db) => {
    if (!bound && !oneOff) return action.run({ ...ctx, db });
    const ids = [];
    const out = await queuedWatch.run(ids, () => action.run({ ...ctx, db }));
    if (bound && (await approvalHashOf(db, ids)) !== body.previewHash) throw new SpillError("mail.preview_changed", "the emails changed since the preview", { status: 409 });
    if (oneOff) await applyOneOff(db, ctx.principal, ids, oneOff);
    return out;
  }));
  // What the action asked to do once it commits (lib/after-commit.mjs) runs before the answer goes back, outside any
  // hold: mail it queues is the system's own, as it would be from the worker.
  // Who pressed, for the test mailbox's presser copies (mail/queue.mjs, presserWatch): the master
  // admin behind an Act As session, else the person themselves. A platform session (look, not
  // change) and the recipient/applicant doors have no presser, and neither do the testing-mode
  // tools themselves: loading the fictional world queues its mail as the world's own, not as mail
  // anyone pressed send on. After-commit jobs run outside this scope, as they run outside
  // holdWatch: mail they queue is the system's own.
  const presserId = !name.startsWith("testing.") && ctx.session && !ctx.session.platform && ctx.principal ? (ctx.session.acting_for || ctx.principal.personId) : null;
  // A hold is a hold in testing mode too (Nicholas, 4 December 2026 — audit fix F-02, reversing
  // the testing-mode exception of 25 November 2026): a send pressed with { hold: true } queues
  // its mail as held, exactly as it does with testing off, so the sender's own confirmation copy
  // — the emails "will wait in Held Mail" — is true in both worlds. Held rows are never claimed,
  // so the test mailbox never catches a held send and no presser copy is made from one; the mail
  // waits in Held Mail until a person releases it, when every pre-send check runs as usual. The
  // fictional world's seeded held mail (ops/scenarios.mjs, SC-33) arrives the same way it always
  // did — queued under the hold store directly — so Held Mail itself can still be tested. The
  // presser's own copy for an UNHELD send (the other half of the 25 November ruling) is untouched.
  const holdIt = body.hold === true;
  const result = await withAfterCommit(() => {
    const go = () => (holdIt ? holdWatch.run({ by: ctx.principal.personId }, run) : run());
    return presserId ? presserWatch.run({ by: presserId }, go) : go();
  }, { rid });
  if (action.write !== false && name !== "testing.mailbox") await catchTestMail(rid);
  if (result instanceof Response) return result;
  return json({ ok: true, ...(result || {}) }, { rid, cookies });
}

/* Testing mode: whatever an action queued lands in the test mailbox straight away, so the master admin
 * sees it without waiting for the worker. Best effort; the mailbox catches up when it is opened. */
async function catchTestMail(rid) {
  try {
    if (await testingOn(viaPool())) await captureMail();
  } catch (e) {
    console.error(rid, "test mailbox:", errTag(e));
  }
}

/* A signed call. One with nothing to do answers from lib/quiet.mjs and never opens the database; the rest go to it as
 * before. An op that isn't `calm`, or changed a row, or failed, spoils every clean mark; a calm one that found nothing
 * leaves a clean mark for next time (actions/service.mjs). */
async function handleService(req, { rid, context }) {
  const raw = await readBody(req, 2 * 1024 * 1024);
  if (raw.tooLarge) throw new SpillError("request.too_large", "too large", { status: 413 });
  const keys = config().serviceKeys;
  if (!Object.keys(keys).length) throw new SpillError("config.missing", "service keys not configured", { status: 503 });
  const request = { headers: req.headers, method: "POST", path: "/api/service", body: raw.text, keys };
  const who = signedBy(request);
  let body;
  try { body = JSON.parse(raw.text || "{}"); } catch { body = null; }
  // Caller identification (lib/caller-log.mjs), signed or not: the script ID the caller
  // presents, else the project its signed scope proves, else unknown. Blobs only, so a
  // quiet answer stays quiet; an unsigned caller is flagged unknown in the owner's view.
  const scopeCaller = !who ? "unknown"
    : who.scopes.some((x) => x.startsWith("mail:")) ? "mail-transport"
    : who.scopes.includes("identity:sync") ? "identity-sync"
    : who.scopes.some((x) => ["ops:sync", "ops:files", "ops:readiness", "practice:command", "membership:command"].includes(x)) ? "workbook-sync"
    : cleanCallerId(body?.project) || "unknown";
  await recordCaller({ action: body && typeof body.op === "string" ? body.op : "service.invalid",
    callerId: req.headers.get("x-badger-caller-id") || body?.callerId || body?.caller_id || scopeCaller,
    token: who?.keyId || req.headers.get("x-spill-key-id") || "", userAgent: req.headers.get("user-agent") || "", verified: !!who });
  if (!who) return errorReply(context, { rid, code: "service.unauthorized", status: 401, path: "/api/service", record: false });
  if (!body) throw new SpillError("request.invalid", "bad JSON", { status: 400 });
  if (typeof body !== "object" || hasPrototypeKey(body)) throw new SpillError("request.invalid", "bad body", { status: 400 });
  const op = Object.prototype.hasOwnProperty.call(serviceOps, String(body.op)) ? serviceOps[String(body.op)] : null;
  if (!op) return errorReply(context, { rid, code: "service.unauthorized", status: 401, path: "/api/service", record: false });
  const needs = Array.isArray(op.scope) ? op.scope : [op.scope];
  if (!needs.includes("*") && !needs.some((s) => who.scopes.includes(s))) return errorReply(context, { rid, code: "service.unauthorized", status: 401, path: "/api/service", record: false });
  const service = { keyId: who.keyId, scopes: who.scopes };
  const seen = await nonce(who.keyId, who.nonce, who.ts);
  if (seen === "repeat") return errorReply(context, { rid, code: "service.unauthorized", status: 401, path: "/api/service", record: false });
  const deploy = buildOf(context);
  if (seen === "fresh" && op.quiet) {
    const reply = await op.quiet({ body, service, deploy });
    if (reply) return json({ ok: true, ...reply }, { rid });
  }

  /* The database-awake guard (lib/db-awake-guard.mjs): this call is about to reach
   * the database — the schema check below is its first statement — so its episode
   * is counted here, Blobs only, before any statement runs. The guarded caller is
   * the one its signed scope proves (scopeCaller), never a name a caller merely
   * presents. Over budget, the door answers quiet, the refusal is recorded in the
   * Caller Log, and the database is never touched. A quiet answer above never
   * reaches here: it woke nothing, so it counts no episode. Signed-in people's
   * requests never pass this guard — handleAction has no guard call. */
  const guard = await guardDbEpisode(scopeCaller);
  if (!guard.allowed) {
    await recordCaller({ action: "db-awake-guard.refused", callerId: scopeCaller,
      token: who.keyId, userAgent: req.headers.get("user-agent") || "", verified: true });
    return json({ ok: true, ...guardedQuietReply(String(body.op), body) }, { rid });
  }

  await ensureSchema();
  if (!(await verifyServiceRequest(viaPool(), request))) return errorReply(context, { rid, code: "service.unauthorized", status: 401, path: "/api/service", record: false });
  const token = await activity();
  const after = {};
  let result;
  try {
    result = op.tx === false ? await op.run({ body, service, db: viaPool(), rid, after }) : await tx((db) => op.run({ body, service, db, rid, after }));
  } catch (err) {
    await markActivity(String(body.op));
    throw err;
  }
  if (!op.calm || after.touched > 0) await markActivity(String(body.op));
  else if (after.clean) await markClean(String(body.op), who.keyId, token, deploy, after.clean);
  return json({ ok: true, ...(result || {}) }, { rid });
}

export { q };
