/* Agreeing to the Badger SPILL AI Policy (site/shared/ai-policy.mjs). Every Student Supporter agrees to the
 * current version before accepting an offer or a practice SPILL, or sending a response from the portal.
 * Agreeing on SPILL first takes the understanding check below (the owner, 12 November 2026).
 * An agreement is recorded once per person and version, and goes to the intranet with the next sync (every half hour by day) so the
 * same requirement clears there (spillPolicyAcceptance, docs/contracts/INTRANET-API.md §12). One made on Connect comes
 * the other way, on the Person (spillAiPolicy, the same section): the owner, 16 October 2026, "Either site clears both". */

import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { syncTouch } from "../outbox.mjs";
import { getSetting } from "../settings.mjs";
import { AI_POLICY } from "../../../site/shared/ai-policy.mjs";
import { DEFAULT_AI_CHECK_QUESTIONS, validAiCheckQuestions, gradeAiCheck, publicAiCheckQuestions } from "../../../site/shared/ai-check.mjs";
import { displayedPair } from "../policy-documents.mjs";

export async function agreement(db, personId) {
  const r = (await db.query(`SELECT accepted_at, intranet_synced_at FROM policy_acceptances WHERE person_id = $1 AND doc_id = $2 AND version = $3`,
    [personId, AI_POLICY.docId, AI_POLICY.version])).rows[0];
  return { version: AI_POLICY.version, agreed: !!r, at: r ? r.accepted_at : null, onIntranet: !!(r && r.intranet_synced_at) };
}

/* The gate the supporter's own actions pass. */
export async function requireAgreed(db, personId) {
  if (!(await agreement(db, personId)).agreed) throw new SpillError("policy.ai_required", "agree to the Badger SPILL AI Policy first", { status: 403 });
}

/* ---------------- the understanding check (the owner, 12 November 2026) ----------------
 * Before agreeing on SPILL, a supporter answers the check questions (site/shared/ai-check.mjs) and
 * every answer has to be right. The questions are the `policy.ai_check` setting as an Admin last
 * saved them, or the owner's three until then; a stored value that no longer validates falls back
 * to those three rather than breaking the policy page. A pass is recorded per person and policy
 * version (migration 040) and is never taken back — not by a failed retake, not by an Admin editing
 * the questions, and not here. */

/* The questions as they stand, with the settings version an editor saves against. */
export async function checkSetting(db) {
  const r = (await db.query(`SELECT value, version FROM settings WHERE key = 'policy.ai_check'`)).rows[0];
  if (r && validAiCheckQuestions(r.value)) return { questions: r.value, version: Number(r.version), saved: true };
  return { questions: DEFAULT_AI_CHECK_QUESTIONS, version: r ? Number(r.version) : 0, saved: false };
}

export async function checkQuestions(db) { return (await checkSetting(db)).questions; }

export async function checkPassed(db, personId) {
  const r = (await db.query(`SELECT passed_at FROM policy_check_passes WHERE person_id = $1 AND doc_id = $2 AND version = $3`,
    [personId, AI_POLICY.docId, AI_POLICY.version])).rows[0];
  return { passed: !!r, at: r ? r.passed_at : null };
}

/* What the policy page shows about the check: whether this person has passed, and — until they
 * have — the questions, with which answers are correct never sent. */
export async function checkFor(db, personId) {
  const st = await checkPassed(db, personId);
  return { ...st, questions: st.passed ? [] : publicAiCheckQuestions(await checkQuestions(db)) };
}

/* Grade one attempt against the questions as they stand now. A pass is recorded and audited; a
 * failed attempt records nothing, costs nothing and can be retaken at once. */
export async function submitCheck(db, actor, answers) {
  const { passed, results } = gradeAiCheck(await checkQuestions(db), answers && typeof answers === "object" ? answers : {});
  if (passed) {
    const r = await db.query(
      `INSERT INTO policy_check_passes (person_id, doc_id, version) VALUES ($1, $2, $3)
       ON CONFLICT (person_id, doc_id, version) DO NOTHING RETURNING passed_at`,
      [actor.personId, AI_POLICY.docId, AI_POLICY.version]);
    if (r.rows.length) await audit(db, { actorId: actor.personId, action: "policy.ai_check_passed", details: { version: AI_POLICY.version } });
  }
  const st = await checkPassed(db, actor.personId);
  return { passed, results, at: st.at };
}

/* The pair the person was shown — version and hash — is checked against what SPILL holds, as the
 * policy-revisions seam (§12) requires of SPILL's own page too: agreeing to an older page after the
 * policy changed is refused, and so is agreeing while Connect holds different words than the page
 * shows (a stale page attests to words nobody should be bound by). A caller from before the pair
 * sends only its version, and is judged by that, as before. */
export async function agree(db, actor, { version, agreed, sha256 }) {
  if (agreed !== true) throw new SpillError("policy.ai_confirm", "tick the box to agree");
  if (String(version || "") !== AI_POLICY.version) throw new SpillError("policy.ai_changed", "the policy changed since this page opened", { status: 409 });
  if (sha256 != null && String(sha256) !== AI_POLICY.intranetSha256) throw new SpillError("policy.ai_changed", "the policy changed since this page opened", { status: 409 });
  if ((await displayedPair(db)).stale) throw new SpillError("policy.ai_changed", "the policy changed since this page opened", { status: 409 });
  // The understanding check comes first (the owner, 12 November 2026): a new agreement on SPILL is
  // recorded only for someone who has passed it for this version. An agreement already held is
  // returned as it stands — agreeing twice stays harmless, and nothing here removes one.
  if (!(await agreement(db, actor.personId)).agreed && !(await checkPassed(db, actor.personId)).passed) {
    throw new SpillError("policy.ai_check_required", "answer the AI Policy check questions first", { status: 403 });
  }
  const r = await db.query(
    `INSERT INTO policy_acceptances (person_id, doc_id, version, sha256) VALUES ($1, $2, $3, $4)
     ON CONFLICT (person_id, doc_id, version) DO NOTHING RETURNING id`,
    [actor.personId, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256]);
  if (r.rows.length) {
    await audit(db, { actorId: actor.personId, action: "policy.ai_agreed", details: { version: AI_POLICY.version } });
    await syncTouch(db, "membership_report", actor.personId);
  }
  return agreement(db, actor.personId);
}

/* An agreement made on Connect, as a Person carries it (contract §12, from 2026-10-17): recorded when it is the version
 * SPILL shows, with its hash, at Connect's time and as already held there (so it isn't sent back). An agreement SPILL
 * already holds is only marked as held there too. Anything else — absent, null, another version, a bad hash or time —
 * changes nothing: nothing here ever removes an agreement. Returns true when it recorded one. */
export async function recordConnectAgreement(db, personId, given) {
  if (!personId || !given || typeof given !== "object") return false;
  if (String(given.version || "") !== AI_POLICY.version || String(given.sha256 || "") !== AI_POLICY.intranetSha256) return false;
  const at = Date.parse(String(given.acceptedAt || ""));
  if (!Number.isFinite(at) || at > Date.now() + 10 * 60 * 1000) return false;
  const made = await db.query(
    `INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at, intranet_synced_at) VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (person_id, doc_id, version) DO NOTHING RETURNING id`,
    [personId, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256, new Date(at).toISOString()]);
  if (!made.rows.length) {
    await db.query(`UPDATE policy_acceptances SET intranet_synced_at = NOW() WHERE person_id = $1 AND doc_id = $2 AND version = $3 AND intranet_synced_at IS NULL`,
      [personId, AI_POLICY.docId, AI_POLICY.version]);
    return false;
  }
  await audit(db, { actorKind: "system", action: "policy.ai_agreed", targetType: "person", targetId: personId, details: { version: AI_POLICY.version, on: "connect" } });
  await syncTouch(db, "membership_report", personId);
  return true;
}

/* An agreement as Connect recorded it, carried on the Person when SPILL asks for the
 * policy-revisions capability (§12): the member's newest stored row, with the version, hash and time
 * as recorded — never the current hash substituted for an earlier one. It is kept as its own row,
 * already held by Connect (so it is never sent back), whatever version it names: whether it satisfies
 * the current words is derived from it, not decided here. A row with no stored hash stays unknown and
 * is not fabricated into one. Returns true when it recorded one. */
export async function recordRevisionEvidence(db, personId, field) {
  if (!personId || !field || typeof field !== "object") return false;
  const ev = field.evidence;
  if (!ev || typeof ev !== "object") return false;
  if (ev.docId != null && String(ev.docId) !== AI_POLICY.docId) return false;
  const version = String(ev.acceptedVersion || "");
  const sha = ev.acceptedSha256 == null ? null : String(ev.acceptedSha256);
  if (!version || version.length > 20 || (sha !== null && !/^[0-9a-f]{64}$/.test(sha))) return false;
  if (sha === null) return false;
  const at = Date.parse(String(ev.acceptedAt || ""));
  if (!Number.isFinite(at) || at > Date.now() + 5 * 60 * 1000) return false;
  const made = await db.query(
    `INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at, intranet_synced_at) VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (person_id, doc_id, version) DO NOTHING RETURNING id`,
    [personId, AI_POLICY.docId, version, sha, new Date(at).toISOString()]);
  if (!made.rows.length) return false;
  await audit(db, { actorKind: "system", action: "policy.ai_agreed", targetType: "person", targetId: personId,
    details: { version, on: ev.provenance === "badger-spill" ? "spill" : "connect", evidence: true } });
  return true;
}

/* Membership › a person, and the roster: who has agreed to the current version. */
export async function agreedSet(db, personIds) {
  if (!personIds.length) return new Set();
  const rows = (await db.query(`SELECT person_id FROM policy_acceptances WHERE person_id = ANY($1) AND doc_id = $2 AND version = $3`,
    [personIds, AI_POLICY.docId, AI_POLICY.version])).rows;
  return new Set(rows.map((r) => r.person_id));
}

/* The sync: agreements the intranet hasn't recorded yet, by the person's intranet subject. Fictional
 * people never reach the intranet. Until the intranet answers for spillPolicyAcceptance, rows wait here.
 * Only this policy's own agreements travel. (The confidentiality document's agreements, CAIQ 28,
 * were likewise never offered; that agreement was retired on 4 December 2026, and its recorded rows
 * stay in policy_acceptances, unsynced, as they always were.)
 * One answer ends the delivery without anything being recorded there: `unknown-revision`. Under the
 * owner's legal-save ruling of 28 November 2026 an ordinary save in Connect replaces the current
 * version's words in place, so evidence naming the replaced words names a revision Connect no longer
 * holds and cannot check against; the row is marked refused (migration 078) and not offered again.
 * The agreement stays SPILL's own record and still counts here. Every other answer that is not
 * `recorded` or `existing` waits for the next run. */
export async function pushToIntranet(db, send, { limit = 200 } = {}) {
  const rows = (await db.query(
    `SELECT a.id, a.doc_id, a.version, a.sha256, a.accepted_at, p.intranet_subject
       FROM policy_acceptances a JOIN people p ON p.id = a.person_id
      WHERE a.intranet_synced_at IS NULL AND a.intranet_refused_at IS NULL AND a.doc_id = $2 AND p.account_kind = 'intranet' AND p.intranet_subject IS NOT NULL
      ORDER BY a.id LIMIT $1`, [limit, AI_POLICY.docId])).rows;
  if (!rows.length) return { pushed: 0 };
  await db.query(`UPDATE policy_acceptances SET intranet_attempts = intranet_attempts + 1 WHERE id = ANY($1)`, [rows.map((r) => r.id)]);
  const out = await send(rows.map((r) => ({ kind: "recorded-evidence", ref: String(r.id), sub: r.intranet_subject, docId: r.doc_id, version: r.version, sha256: r.sha256, acceptedAt: new Date(r.accepted_at).toISOString() })));
  // The intranet answers each ref: recorded (or already held) marks it synced; unknown-revision marks it
  // refused, because Connect no longer holds the words it names; anything else waits for the next run.
  const results = out && Array.isArray(out.results) ? out.results : [];
  const done = results.filter((x) => ["recorded", "existing"].includes(x.outcome)).map((x) => Number(x.ref));
  if (done.length) await db.query(`UPDATE policy_acceptances SET intranet_synced_at = NOW() WHERE id = ANY($1)`, [done]);
  const refused = results.filter((x) => x.outcome === "unknown-revision").map((x) => Number(x.ref));
  if (refused.length) await db.query(`UPDATE policy_acceptances SET intranet_refused_at = NOW() WHERE id = ANY($1)`, [refused]);
  return { pushed: rows.length, recorded: done.length, refused: refused.length, more: rows.length === limit };
}
