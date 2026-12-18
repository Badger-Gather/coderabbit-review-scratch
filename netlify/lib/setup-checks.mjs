/* Post-setup verification checks (multi-campus Phase 3, W4).
 *
 * Seven automated checks, run from the setup wizard's go-live step and shown
 * there — and on the same page after opening — in plain language. Every check
 * is required: a failure blocks go-live (lib/setup.mjs › openInstance), and
 * after go-live a failure is a visible fact on the page, never a silent pass.
 * The go-live audit records the results it saw, so a check whose evidence is
 * later cleaned away (the test SPILL, when testing mode ends) still reads as
 * completed-at-go-live rather than failing forever.
 *
 * The checks read evidence, not settings: configuration present, a test email
 * delivered, a real sign-in recorded, a test SPILL completed, the centre's
 * disable drill applied, a platform admin's visit logged, and the two doors a
 * live instance needs — intake and sending — enabled in its environment.
 *
 * The mail check counts only a delivery through the transport: the transport's
 * confirmation records its own message id, while testing mode's capture records
 * a synthetic one (lib/testing.mjs). A captured copy proves the words render;
 * it does not prove mail can leave, so it never satisfies this check.
 */

import { CAMPUS } from "../../site/shared/campus.generated.mjs";
import { config, missingFor } from "./config.mjs";
import { getSetting } from "./settings.mjs";
import { safetyState, mailRoute, instanceOpen } from "./setup.mjs";

const when = (d) => (d ? `${new Date(d).toLocaleString("en-US", { timeZone: CAMPUS.timeZone })} (${CAMPUS.campus.timeZoneLabel})` : "");

async function checkConfig(db) {
  const missing = [...missingFor("identity"), ...missingFor("master")];
  const safety = await safetyState(db);
  const unchanged = safety.filter((x) => !x.changed).map((x) => x.key);
  if (missing.length) return { ok: false, detail: `configuration is missing: ${missing.join(", ")}` };
  if (unchanged.length) return { ok: false, detail: `safety texts still at their starting values: ${unchanged.join(", ")}` };
  return { ok: true, detail: `${CAMPUS.campus.programName} at ${CAMPUS.site.origin}, ${CAMPUS.timeZone}; identity store and Admin configured; safety texts are the campus's own` };
}

async function checkMail(db) {
  const r = await db.query(
    `SELECT status, updated_at FROM outbound_messages WHERE kind = 'setup_test' AND status IN ('sent', 'delivered')
       AND provider_message_id IS NOT NULL AND provider_message_id NOT LIKE 'test-%'
      ORDER BY updated_at DESC LIMIT 1`);
  const route = await mailRoute(db);
  if (!r.rows.length) return { ok: false, detail: "no setup test email has been delivered through the mail transport yet — a copy caught by development mode does not count; send one from the Mail step with development mode off and check it arrives" };
  return { ok: true, detail: `a setup test email was delivered (${when(r.rows[0].updated_at)}), on the ${route} route` };
}

async function checkSignin(db) {
  if (CAMPUS.providers.identity === "connect") {
    const missing = missingFor("sso");
    return missing.length
      ? { ok: false, detail: `the connected sign-in is not configured: ${missing.join(", ")}` }
      : { ok: true, detail: "the connected sign-in is configured" };
  }
  const r = await db.query(
    `SELECT l.at, p.name FROM signin_log l JOIN people p ON p.id = l.person_id
      WHERE l.outcome = 'ok' AND l.method IN ('local', 'oidc') AND p.account_kind = 'local'
      ORDER BY l.at DESC LIMIT 1`);
  if (!r.rows.length) return { ok: false, detail: "no roster person has signed in through this campus's own door yet" };
  return { ok: true, detail: `${r.rows[0].name} signed in through this campus's own door (${when(r.rows[0].at)})` };
}

async function checkTestSpill(db) {
  const r = await db.query(
    `SELECT spill_id, status FROM cases WHERE is_test = true AND status IN ('sent', 'closed') ORDER BY received_at DESC LIMIT 1`);
  if (r.rows.length) return { ok: true, detail: `test SPILL ${r.rows[0].spill_id} was completed end to end in development mode` };
  const audit = await db.query(
    `SELECT details FROM audit_log WHERE action = 'setup.open' ORDER BY at DESC LIMIT 1`);
  const seen = audit.rows[0] && audit.rows[0].details && Array.isArray(audit.rows[0].details.checks)
    ? audit.rows[0].details.checks.find((c) => c.id === "testspill") : null;
  if (seen && seen.ok) return { ok: true, detail: "a test SPILL was completed before go-live; its test material has since been removed, as testing material is" };
  return { ok: false, detail: "no test SPILL has been completed yet — in development mode, send one from the homepage and carry it through to a sent response" };
}

async function checkCentralDisable(db) {
  const centreKey = (CAMPUS.centralDisable && CAMPUS.centralDisable.centreKey) || "";
  if (!centreKey) return { ok: false, detail: "no centre key is pinned in this campus's config, so the centre's disable channel is closed" };
  const r = await db.query(
    `SELECT admin_name, applied_at FROM central_instructions ORDER BY applied_at DESC LIMIT 1`);
  if (!r.rows.length) return { ok: false, detail: "the centre has not run its disable drill yet: a signed test instruction against a drill account must be applied here first" };
  return { ok: true, detail: `the centre's drill instruction was applied (${when(r.rows[0].applied_at)}), authorised by ${r.rows[0].admin_name}; the centre key is pinned` };
}

async function checkPlatformAccess(db) {
  const s = await db.query(
    `SELECT admin_name, created_at FROM platform_sessions ORDER BY created_at DESC LIMIT 1`);
  if (!s.rows.length) return { ok: false, detail: "no platform admin has signed in yet — the centre should open its sign-in link once, so the path and its logging are proven" };
  const a = await db.query(
    `SELECT COUNT(*)::int AS n FROM audit_log WHERE action LIKE 'platform.%'`);
  if (!a.rows[0].n) return { ok: false, detail: "a platform session exists but no platform access was logged — the audit path is not proven" };
  return { ok: true, detail: `${s.rows[0].admin_name} signed in as a platform admin (${when(s.rows[0].created_at)}), and the visit is in the audit log` };
}

async function checkDoors(db) {
  const c = config();
  const missing = [];
  if (!c.intakeEnabledEnv) missing.push("intake (SPILL_INTAKE_ENABLED)");
  if (!c.sendingEnabledEnv) missing.push("sending (SPILL_SENDING_ENABLED)");
  if (missing.length) return { ok: false, detail: `this instance's environment does not enable ${missing.join(" and ")} — the centre sets both at provisioning; until then the form cannot open and mail cannot leave` };
  if (await instanceOpen(db)) {
    const on = await getSetting(db, "intake.enabled");
    if (on !== true) return { ok: false, detail: "the instance is open but the form is switched off — turn intake on in Operations › Settings" };
    return { ok: true, detail: "intake and sending are enabled, and the form is on" };
  }
  return { ok: true, detail: "intake and sending are enabled in this instance's environment; the form switches on at go-live" };
}

const CHECKS = [
  ["config", checkConfig],
  ["mail", checkMail],
  ["signin", checkSignin],
  ["testspill", checkTestSpill],
  ["disable", checkCentralDisable],
  ["platform", checkPlatformAccess],
  ["doors", checkDoors],
];

/* [{ id, ok, detail }] in display order. Read-only. */
export async function runSetupChecks(db) {
  const out = [];
  for (const [id, fn] of CHECKS) {
    try { const r = await fn(db); out.push({ id, ok: !!r.ok, detail: r.detail }); }
    catch (e) { out.push({ id, ok: false, detail: `the check itself failed: ${e.message}` }); }
  }
  return out;
}
