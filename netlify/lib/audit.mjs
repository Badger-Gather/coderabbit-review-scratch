/* The general activity log. Non-identifying by construction: anything shaped like an email
 * address is replaced, long strings are cut, and keys that could carry content are dropped.
 * Case-specific history goes to case_events (also non-identifying); this table is for everything
 * an operator might need to reconstruct — settings, roles, publishes, purges, recoveries. */

import { testingOn } from "./testing-flag.mjs";

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const DROP = new Set(["body", "message", "text", "html", "email", "address", "to", "from", "response", "feedback",
  "reason_text", "note", "outcome", "password", "secret", "token", "idToken"]);

export function scrub(value, depth = 0) {
  if (depth > 6) return null;
  if (typeof value === "string") return value.replace(EMAIL, "[address]").slice(0, 300);
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (DROP.has(k)) continue;
      out[k] = scrub(v, depth + 1);
    }
    return out;
  }
  return value;
}

/* Is this entry test activity? (the owner, 6 December 2026: the Activity Log marks test
 * activity, so test and practice work never reads as the real thing.) An entry is test when
 * Development Mode is on as it is written, when the actor is a test account or a fictional
 * person, when the record it names is a test record (a test SPILL, a test application, a
 * test message, a test file) or a test or fictional person, or when the action is itself
 * testing, test-account or practice work. The answer is recorded on the row (migration 097);
 * the Activity Log read derives the same answer for rows written before the column existed.
 * Working the marking out must not lose the entry over data it cannot read: any failure leaves it unmarked. */
const TEST_ACTIONS = /^(testing|test_account|practice)\./;
const TEST_TARGET_TYPES = new Set(["test_account", "practice"]);
const TEST_TARGET_TABLES = { case: "cases", applicant: "applicants", outbound: "outbound_messages", form_file: "form_files" };

async function entryIsTest(db, { actorId, action, targetType, targetId }) {
  try {
    if (TEST_ACTIONS.test(action || "")) return true;
    if (TEST_TARGET_TYPES.has(targetType)) return true;
    if (await testingOn(db)) return true;
    if (actorId) {
      const a = (await db.query(`SELECT account_kind FROM people WHERE id = $1`, [actorId])).rows[0];
      if (a && (a.account_kind === "test" || a.account_kind === "fixture")) return true;
    }
    if (targetId) {
      if (targetType === "person") {
        const t = (await db.query(`SELECT account_kind FROM people WHERE id::text = $1`, [targetId])).rows[0];
        if (t && (t.account_kind === "test" || t.account_kind === "fixture")) return true;
      } else if (TEST_TARGET_TABLES[targetType]) {
        const table = TEST_TARGET_TABLES[targetType];
        const t = (await db.query(
          `SELECT is_test FROM ${table} WHERE id::text = $1${targetType === "case" ? " OR spill_id = $1" : ""}`, [targetId])).rows[0];
        if (t && t.is_test) return true;
      }
    }
  } catch { /* the marking is worked out from the same database the entry is written to, with
             * cast-safe lookups (ids compared as text), so odd data cannot make it fail: if any
             * part of it cannot be read, the entry is written unmarked rather than lost. */ }
  return false;
}

export async function audit(db, { actorId = null, actorKind = "person", action, targetType = "", targetId = "", outcome = "ok", details = {} }) {
  const tid = String(targetId || "");
  const isTest = await entryIsTest(db, { actorId, action, targetType, targetId: tid });
  await db.query(
    `INSERT INTO audit_log (actor_id, actor_kind, action, target_type, target_id, outcome, details, is_test)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [actorId, actorKind, action, targetType, tid, outcome, JSON.stringify(scrub(details)), isTest]);
}

/* A recorded view of a SPILL's content (docs/CONFIDENTIALITY.md: a coordinator may see the
 * original SPILL "— every view is recorded with who and when"). Names the case, the reader and
 * the path taken — never anything that was read, and never an address. Under view-as the reader
 * recorded is the admin doing the viewing, not the member they are viewing as, and the row says
 * a view-as session made it. The same holds under an act-as session (an admin stepped into a test
 * or fictional account): the reader recorded is the admin who stepped in, and the row names the
 * account they are acting as. A view is not work on the SPILL: the event is in CASE_NOT_ACTIONS
 * (lib/last-action.mjs) and kept out of the case live mark (lib/live-marks.mjs), so looking at a
 * SPILL never makes it look touched. */
export async function caseViewed(db, caseId, { principal, session, via }) {
  // A platform session never reaches here: since the F-1 ruling (7 December 2026)
  // the router refuses it every case read, so no platform branch is carried.
  const viewAs = session && session.view_as;
  const acting = session && session.acting_for;
  await caseEvent(db, caseId, "case_viewed", {
    actorId: viewAs ? viewAs.admin_id : acting ? acting : principal.personId,
    details: viewAs ? { via, viewAs: principal.personId } : acting ? { via, actingAs: principal.personId } : { via },
  });
}

export async function caseEvent(db, caseId, event, { actorId = null, actorKind = "person", details = {} } = {}) {
  await db.query(
    `INSERT INTO case_events (case_id, event, actor_id, actor_kind, details) VALUES ($1, $2, $3, $4, $5)`,
    [caseId, event, actorId, actorKind, JSON.stringify(scrub(details))]);
}
