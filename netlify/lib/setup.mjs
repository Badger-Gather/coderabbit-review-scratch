/* First-run setup (multi-campus Phase 3, W2; spec: SPILL-MULTI-CAMPUS-PHASE-3-SPEC-2026-11-18.md).
 *
 * A provisioned campus starts NOT open: the public sees a holding page and the
 * form refuses, while staff sign in and run this wizard (portal/#/setup). Six
 * steps, each completed on evidence where evidence can exist and on a recorded
 * confirmation where the step is a judgment; then a separate go-live act opens
 * the instance (Phase 3 W4 adds its automated checks to that act). The record
 * is setup_progress (migration 052): one row per step, one 'open' row.
 *
 * The uw-madison instance predates the wizard: setup does not apply to it, it
 * is open by fact, and nothing here is read or shown for it — the same
 * campus-id special case the campus validator already makes. Every other
 * campus with no 'open' row is not open (fail closed).
 *
 * Who may run it: a master admin, or a person holding roles.confirm or
 * settings.program (the campus's own leadership) — the actions' capability
 * list; this module additionally refuses whenever setup does not apply or the
 * instance is already open.
 */

import { CAMPUS } from "../../site/shared/campus.generated.mjs";
import { defaults as registryDefaults, resolveContent } from "../../site/shared/registry.mjs";
import { missingFor } from "./config.mjs";
import { SpillError } from "./errors.mjs";
import { audit } from "./audit.mjs";
import { head } from "./content.mjs";
import { sendingMode } from "./mail/queue.mjs";
import { getSetting, setSetting } from "./settings.mjs";
import { rolesFromLabels, holdsAdminLabel, ADMIN_ROLE } from "./roles.mjs";

export const SETUP_STEPS = ["identity", "safety", "mail", "signin", "people", "content"];
const ALL_ROWS = [...SETUP_STEPS, "open"];

/* The safety texts a campus must make its own before it opens (Phase 3 spec,
 * step 2). The confidentiality and AI-use documents are NOT here: they are
 * fixed program text (site/shared/confidentiality.mjs, ai-policy.mjs) because
 * an agreement must name the exact words agreed to — the wizard asks for a
 * recorded review of them instead, which is the safety step's confirmation. */
export const SAFETY_KEYS = ["home.crisis.body", "panel.privacy.sections", "panel.terms.sections", "panel.accessibility.statement"];

export const setupApplies = () => CAMPUS.campus.id !== "uw-madison";

/* The mail route this instance runs on (Phase 3, W3): the campus config's
 * choice until the wizard (or the centre) records another in the mail.route
 * setting. "campus" = the campus's own transport; "central" = the centre's
 * mail service, named in the config. */
export const configMailRoute = () => (CAMPUS.mail && CAMPUS.mail.route === "central" ? "central" : "campus");
export async function mailRoute(db) {
  const v = await getSetting(db, "mail.route", configMailRoute());
  return v === "central" ? "central" : "campus";
}

export async function setMailRoute(db, principal, route) {
  requireApplicable();
  if (route !== "campus" && route !== "central") throw new SpillError("request.invalid", "route must be campus or central");
  if (route === "central" && !(CAMPUS.mail && CAMPUS.mail.centralService)) {
    throw new SpillError("setup.no_central_service", "this campus's config names no central mail service", { status: 409 });
  }
  await setSetting(db, "mail.route", route, { actorId: principal.personId });
  await audit(db, { actorId: principal.personId, action: "setup.mailroute", targetType: "setup", targetId: "mail", details: { route } });
  return setupState(db);
}

export async function setupRows(db) {
  const r = await db.query(`SELECT step, completed_at, completed_by FROM setup_progress`);
  return new Map(r.rows.map((x) => [x.step, { at: x.completed_at, by: x.completed_by }]));
}

/* Open = setup does not apply (UW, by fact), or the go-live row exists. */
export async function instanceOpen(db) {
  if (!setupApplies()) return true;
  const rows = await setupRows(db);
  return rows.has("open");
}

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* Which safety texts still stand at this campus's starting values. The
 * starting values are the registry defaults for this campus's profile (the
 * Phase 1 overlay already substituted them); a published value that differs
 * is the campus's own. */
export async function safetyState(db) {
  const defs = registryDefaults();
  const site = await head(db, "site");
  const current = resolveContent(site.data || {});
  return SAFETY_KEYS.map((key) => ({ key, changed: !sameValue(current[key], defs[key]) }));
}

async function signinEvidence(db) {
  if (CAMPUS.providers.identity === "connect") {
    const missing = missingFor("sso");
    return { how: "connect", met: missing.length === 0, missing };
  }
  const r = await db.query(
    `SELECT COUNT(*)::int AS n FROM signin_log l JOIN people p ON p.id = l.person_id
      WHERE l.outcome = 'ok' AND l.method IN ('local', 'oidc') AND p.account_kind = 'local'`);
  return { how: "standalone", met: r.rows[0].n > 0, signins: r.rows[0].n };
}

/* The first campus admin: an active local person holding a leadership role —
 * the Associate Director role, or the label the intranet treats as Admin. */
async function peopleEvidence(db) {
  const r = await db.query(
    `SELECT name, intranet_roles FROM people
      WHERE account_kind = 'local' AND removed_from_spill = false AND suspended_at IS NULL AND intranet_active = true`);
  const admins = r.rows.filter((p) => {
    const labels = Array.isArray(p.intranet_roles) ? p.intranet_roles : [];
    return rolesFromLabels(labels).includes("associate_director") || holdsAdminLabel(labels) || rolesFromLabels(labels).includes(ADMIN_ROLE);
  });
  return { met: admins.length > 0, admins: admins.map((a) => a.name) };
}

/* A setup test email the transport accepted (queued or beyond, not failed). */
async function mailEvidence(db) {
  const r = await db.query(
    `SELECT id, status, created_at FROM outbound_messages WHERE kind = 'setup_test' AND status NOT IN ('failed', 'dead')
      ORDER BY created_at DESC LIMIT 1`);
  const sent = await db.query(
    `SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'setup_test' AND status IN ('sent', 'delivered')`);
  return { met: r.rows.length > 0, last: r.rows[0] || null, delivered: sent.rows[0].n > 0 };
}

const EVIDENCE = {
  identity: async () => ({ met: true }),
  safety: async (db) => { const s = await safetyState(db); const left = s.filter((x) => !x.changed).map((x) => x.key); return { met: left.length === 0, unchanged: left }; },
  mail: async (db) => await mailEvidence(db),
  signin: async (db) => await signinEvidence(db),
  people: async (db) => await peopleEvidence(db),
  content: async () => ({ met: true }),
};

/* The whole state, for the wizard page and `me`: per step, whether it is done,
 * the recorded confirmation, and the evidence behind it. */
export async function setupState(db) {
  const applies = setupApplies();
  const rows = applies ? await setupRows(db) : new Map();
  const steps = [];
  for (const step of SETUP_STEPS) {
    const recorded = rows.get(step) || null;
    const evidence = applies ? await EVIDENCE[step](db) : { met: true };
    steps.push({ step, done: !applies || (!!recorded && evidence.met), recorded, evidence });
  }
  const open = rows.get("open") || null;
  return {
    applies,
    open: !applies || !!open,
    openedAt: open ? open.at : null,
    openedBy: open ? open.by : null,
    steps,
    campus: { id: CAMPUS.campus.id, programName: CAMPUS.campus.programName, domain: CAMPUS.site.origin, timeZone: CAMPUS.timeZone },
    providers: { ...CAMPUS.providers },
    platformAdmins: (CAMPUS.platformAdmins || []).map((a) => a.name),
    mail: { sending: await sendingMode(db), route: await mailRoute(db), configRoute: configMailRoute(), centralService: (CAMPUS.mail && CAMPUS.mail.centralService) || "" },
    safety: applies ? await safetyState(db) : [],
    checks: applies ? await (await import("./setup-checks.mjs")).runSetupChecks(db) : [],
  };
}

/* The mail step's test never touches the sending mode (audit fix F-05, 4 December 2026). An
 * earlier shape of this guard switched a paused campus to live as a side effect of the test,
 * so real mail could start leaving because someone pressed "send a test email". Switching
 * mail on is a deliberate act with its own door — Operations › Settings › Mail, where the
 * mode is changed on its own screen, with a confirmation when the choice is live — and it
 * stays there. What the test asks of setup is only this: the wizard applies to this instance
 * and the instance is not open yet. The test email itself is an ordinary queued test message
 * (actions/setup.mjs); it is delivered when the campus's transport runs and the mode allows
 * test mail, and the go-live mail check counts only a delivered test email
 * (setup-checks.mjs), so a campus that never switches mail on cannot pass it. */
export async function requireTestMailSetup(db) {
  requireApplicable();
  const rows = await setupRows(db);
  if (rows.has("open")) throw new SpillError("setup.already_open", "this instance is already open", { status: 409 });
}

function requireApplicable() {
  if (!setupApplies()) throw new SpillError("setup.not_applicable", "this instance was set up before the wizard existed", { status: 409 });
}

export async function confirmStep(db, principal, step) {
  requireApplicable();
  if (!SETUP_STEPS.includes(step)) throw new SpillError("request.invalid", `unknown setup step ${step}`);
  const rows = await setupRows(db);
  if (rows.has("open")) throw new SpillError("setup.already_open", "this instance is already open", { status: 409 });
  const evidence = await EVIDENCE[step](db);
  if (!evidence.met) {
    throw new SpillError("setup.evidence_missing", `the ${step} step is not ready yet`, { status: 409, extra: { step, evidence } });
  }
  await db.query(
    `INSERT INTO setup_progress (step, completed_at, completed_by) VALUES ($1, NOW(), $2)
     ON CONFLICT (step) DO UPDATE SET completed_at = NOW(), completed_by = EXCLUDED.completed_by`,
    [step, principal.name]);
  await audit(db, { actorId: principal.personId, action: "setup.step", targetType: "setup", targetId: step, details: {} });
  return setupState(db);
}

/* Go-live. Every step must be done; Phase 3 W4 adds the automated checks to
 * this same act (setupChecksGate below is where they land). */
export async function openInstance(db, principal) {
  requireApplicable();
  const state = await setupState(db);
  if (state.open) throw new SpillError("setup.already_open", "this instance is already open", { status: 409 });
  const missing = state.steps.filter((s) => !s.done).map((s) => s.step);
  if (missing.length) throw new SpillError("setup.incomplete", "setup is not finished", { status: 409, extra: { missing } });
  const checks = await setupChecksGate(db);
  await setSetting(db, "intake.enabled", true, { actorId: principal.personId });
  await db.query(
    `INSERT INTO setup_progress (step, completed_at, completed_by) VALUES ('open', NOW(), $1)
     ON CONFLICT (step) DO UPDATE SET completed_at = NOW(), completed_by = EXCLUDED.completed_by`,
    [principal.name]);
  await audit(db, { actorId: principal.personId, action: "setup.open", targetType: "setup", targetId: CAMPUS.campus.id, details: { checks: checks.map((c) => ({ id: c.id, ok: c.ok })), intakeEnabled: true } });
  return setupState(db);
}

/* The go-live gate (Phase 3, W4): every post-setup check must pass. The
 * checks live in setup-checks.mjs, imported here at call time — that module
 * reads this one's evidence helpers, and the dynamic import keeps the cycle
 * one-way at load. Returns the results so the go-live audit records them. */
export async function setupChecksGate(db) {
  const { runSetupChecks } = await import("./setup-checks.mjs");
  const checks = await runSetupChecks(db);
  const failing = checks.filter((c) => !c.ok);
  if (failing.length) {
    throw new SpillError("setup.checks_failed", "post-setup checks are failing", { status: 409, extra: { failing: failing.map((c) => c.id), checks } });
  }
  return checks;
}

export const SETUP_ROW_NAMES = ALL_ROWS;
