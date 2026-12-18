/* CASES — intake, screening, flagging, and who is working on what.
 *
 * Every transition: one transaction, the case row locked FOR UPDATE, an optional expected version
 * checked (so a stale screen cannot overwrite another coordinator's work), version incremented, a
 * case_events row written, and the Sheets outbox touched. Hiding a button is never the guard.
 */

import { SpillError } from "../errors.mjs";
import { caseEvent, audit } from "../audit.mjs";
import { newSpillId, newTestSpillId } from "../ids.mjs";
import { prepareIdentity, storeIdentity } from "../identity.mjs";
import { enqueue, suppressWhere } from "../mail/queue.mjs";
import { syncTouch } from "../outbox.mjs";
import { getSetting, currentYear, expectedResponseHours } from "../settings.mjs";
import { hmacHex, sha256Hex } from "../crypto.mjs";
import { rateSecret } from "../ratelimit.mjs";
import { normalizeAddress } from "../../../site/shared/address.mjs";
import { formatLocal } from "../../../site/shared/time.mjs";
import { holdersOf, canUse } from "../access.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { HOLDABLE } from "./claims.mjs";

export const URGENCIES = ["Non-Urgent", "Uncertain", "Urgent", "Emergency"];
export const OPEN_STATUSES = ["awaiting_screening", "cleared", "flagged", "package_approved", "sending", "delivery_problem"];

export async function lockCase(db, caseId, expectedVersion) {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1 FOR UPDATE`, [caseId])).rows[0];
  if (!c) throw new SpillError("case.not_found", "case not found", { status: 404 });
  if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== c.version) {
    throw new SpillError("version.conflict", "case changed since it was loaded", { status: 409, extra: { version: c.version } });
  }
  return c;
}

export async function bumpCase(db, caseId, fields = {}) {
  const sets = ["version = version + 1", "updated_at = NOW()"];
  const vals = [caseId];
  for (const [k, v] of Object.entries(fields)) { vals.push(v); sets.push(`${k} = $${vals.length}`); }
  const r = await db.query(`UPDATE cases SET ${sets.join(", ")} WHERE id = $1 RETURNING *`, vals);
  await syncTouch(db, "case_report", caseId);
  return r.rows[0];
}

/* ---------- intake ---------- */

export function validateIntake({ email, message }, { minLength, maxLength }) {
  const addr = normalizeAddress(email);
  if (!addr.ok) throw new SpillError(addr.reason, "address refused");
  const msg = String(message ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (!msg) throw new SpillError("message.required", "message required");
  if (msg.length < minLength) throw new SpillError("message.too_short", "message too short");
  if (msg.length > maxLength) throw new SpillError("message.too_long", "message too long");
  return { address: addr.address, message: msg };
}

/* Durably record a SPILL, then (and only then) queue its confirmation. Returns the receipt.
 * `nonce` is the browser's per-draft id: a retry of the same submission returns the same receipt. */
export async function recordIntake(db, { address, message, nonce, isTest = false, now = new Date() }) {
  const nonceHash = sha256Hex(`intake:${String(nonce || "")}`);
  if (nonce) {
    const prior = (await db.query(`SELECT c.spill_id FROM intake_receipts r JOIN cases c ON c.id = r.case_id WHERE r.nonce_hash = $1`, [nonceHash])).rows[0];
    if (prior) return { spillId: prior.spill_id, duplicate: true };
  }
  // The same address + message inside a day (two tabs, a double press with no nonce) is one SPILL.
  // Not for a test SPILL: an operator asks for each one on purpose, often with the same standard text.
  const dedupeKey = hmacHex(rateSecret(), `${address}\u0000${message}`);
  const dup = isTest ? null : (await db.query(`SELECT c.spill_id FROM intake_dedupe d JOIN cases c ON c.id = d.case_id WHERE d.content_hash = $1 AND d.created_at > NOW() - INTERVAL '1 day'`, [dedupeKey])).rows[0];
  if (dup) return { spillId: dup.spill_id, duplicate: true };

  const year = await currentYear(db);
  // A test SPILL takes a SPILL-TEST number from its own sequence; a real one takes the next real
  // number. The two counters never move for each other (migration 099).
  const spillId = isTest ? await newTestSpillId(db) : await newSpillId(db);
  const ident = prepareIdentity(address);
  const c = (await db.query(
    `INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref, is_test) VALUES ($1,$2,'awaiting_screening',$3,$4,$5) RETURNING *`,
    [spillId, year.label, now, ident.ref, isTest])).rows[0];
  await storeIdentity(db, c.id, ident);
  await db.query(`INSERT INTO case_messages (case_id, kind, version, body) VALUES ($1, 'original', 1, $2)`, [c.id, message]);
  if (nonce) {
    const ins = await db.query(`INSERT INTO intake_receipts (nonce_hash, case_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING case_id`, [nonceHash, c.id]);
    if (!ins.rows.length) throw Object.assign(new Error("concurrent duplicate intake"), { code: "40001" });   // retried by tx(): the winner's receipt is returned
  }
  if (!isTest) {
    const dd = await db.query(
      `INSERT INTO intake_dedupe (content_hash, case_id) VALUES ($1, $2)
       ON CONFLICT (content_hash) DO UPDATE SET case_id = EXCLUDED.case_id, created_at = NOW()
        WHERE intake_dedupe.created_at <= NOW() - INTERVAL '1 day' RETURNING case_id`, [dedupeKey, c.id]);
    if (!dd.rows.length) throw Object.assign(new Error("concurrent identical intake"), { code: "40001" });   // retried: the first SPILL wins
  }
  await caseEvent(db, c.id, "received", { actorKind: "system", details: { length: message.length, test: isTest } });
  const origin = await siteOrigin(db);
  // The same window the "Your SPILL is in" page states (settings.mjs › expectedResponseHours), so the
  // confirmation email the SPILLer keeps says when responses usually arrive too.
  const expectHours = await expectedResponseHours(db);
  await enqueue(db, {
    kind: "intake_confirmation", dedupeKey: `intake_confirmation:${c.id}`, caseId: c.id, isTest,
    recipient: { kind: "submitter", ref: c.id },
    vars: { spill_id: spillId, received_local: formatLocal(now), expected_response_hours: String(expectHours), site_link: origin + "/", new_spill_link: origin + "/" },
  });
  await syncTouch(db, "case_report", c.id);
  // A test SPILL's address never reaches the identity workbook: turning testing mode off deletes the SPILL, and the
  // workbook would keep the address with nothing left to clear it (security audit run 1).
  if (!isTest) await syncTouch(db, "identity", c.id);
  return { spillId, caseId: c.id, duplicate: false };
}

/* ---------- screening ---------- */

/* The auto-fill record a screening save may carry: that the tool ran, its counts, and the
 * kinds of the details the coordinator chose to keep — never the details themselves, and
 * never a reason (reasons are not recorded anywhere in SPILL). Anything malformed is
 * dropped rather than stored; counts are clamped to a sane range. */
const AUTOFILL_KINDS = ["email", "phone", "handle", "link", "contact", "ssn", "card", "ip", "digits", "zip", "coordinates", "address", "pobox", "room", "hall", "name", "place", "date", "age", "other"];
function cleanAutofill(a) {
  if (!a || typeof a !== "object") return null;
  const n = (v) => (Number.isFinite(v) && v > 0 ? Math.min(500, Math.floor(v)) : 0);
  const keptKinds = Array.isArray(a.keptKinds) ? [...new Set(a.keptKinds.filter((k) => AUTOFILL_KINDS.includes(k)))].slice(0, 20) : [];
  const out = { replaced: n(a.replaced), keptKinds, couldNotFill: n(a.couldNotFill), possibleLeft: n(a.possibleLeft), tier2Included: !!a.tier2Included };
  return out.replaced || out.keptKinds.length || out.couldNotFill || out.possibleLeft ? out : null;
}

export async function saveScreening(db, actor, { caseId, version, urgency, primaryTopic, secondaryTopic, screenedText, reviewed, autofill }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "awaiting_screening") throw new SpillError("case.wrong_state", "screening is closed for this case");
  if (urgency !== undefined && urgency !== null && urgency !== "" && !URGENCIES.includes(urgency)) throw new SpillError("request.invalid", "unknown urgency");
  for (const t of [primaryTopic, secondaryTopic]) {
    if (t) { const ok = (await db.query(`SELECT 1 FROM topics WHERE key = $1`, [t])).rows.length; if (!ok) throw new SpillError("request.invalid", "unknown topic"); }
  }
  if (typeof screenedText === "string") {
    const text = screenedText.replace(/\r\n?/g, "\n").trim();
    if (!text) throw new SpillError("request.invalid", "screened text is empty");
    const v = (await db.query(`SELECT COALESCE(MAX(version), 0) AS v FROM case_messages WHERE case_id = $1 AND kind = 'screened'`, [caseId])).rows[0].v;
    await db.query(`INSERT INTO case_messages (case_id, kind, version, body, reviewed_for_identifiers, created_by) VALUES ($1,'screened',$2,$3,$4,$5)`,
      [caseId, Number(v) + 1, text.slice(0, 12000), !!reviewed, actor.personId]);
  }
  const next = await bumpCase(db, caseId, {
    urgency: urgency || null, primary_topic: primaryTopic || null, secondary_topic: secondaryTopic || null,
  });
  const autofillClean = cleanAutofill(autofill);
  await caseEvent(db, caseId, "screening_saved", { actorId: actor.personId, details: { urgency: urgency || null, primaryTopic: primaryTopic || null, secondaryTopic: secondaryTopic || null, screenedVersion: typeof screenedText === "string", ...(autofillClean ? { autofill: autofillClean } : {}) } });
  return next;
}

/* Clear for supporters: requires Non-Urgent, both topics (secondary may be "none"), and a screened
 * version explicitly reviewed for identifying details. */
export async function clearCase(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "awaiting_screening") throw new SpillError("case.wrong_state", "only an unscreened case can be cleared");
  const screened = (await db.query(`SELECT reviewed_for_identifiers FROM case_messages WHERE case_id = $1 AND kind = 'screened' ORDER BY version DESC LIMIT 1`, [caseId])).rows[0];
  // Say exactly what is still missing, so the form can point at each one.
  const missing = [];
  if (!c.urgency) missing.push("urgency");
  else if (c.urgency !== "Non-Urgent") missing.push("non_urgent");
  if (!c.primary_topic) missing.push("primary");
  if (!screened) missing.push("screened");
  else if (!screened.reviewed_for_identifiers) missing.push("reviewed");
  if (missing.length) throw new SpillError("case.screening_incomplete", `screening incomplete: ${missing.join(", ")}`, { extra: { missing } });
  const next = await bumpCase(db, caseId, { status: "cleared", screened_at: new Date(), screened_by: actor.personId });
  await caseEvent(db, caseId, "cleared", { actorId: actor.personId });
  return next;
}

/* FLAG FOR LEADERSHIP REVIEW — irreversible under the owner's policy.
 * Immediately: status flagged; every live assignment held (supporter access revoked, including old
 * links); every queued offer, reminder, revision request and final send suppressed; a leadership
 * review opened; leadership alerted with minimal metadata. Drafts and responses already received are
 * kept. Copies already in supporters' inboxes cannot be recalled and are not claimed to be. */
export async function flagCase(db, actor, { caseId, version, reason, urgency }) {
  const c = await lockCase(db, caseId, version);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "already flagged");
  if (["sent", "closed", "sending"].includes(c.status)) throw new SpillError("case.wrong_state", "the final response has already gone out");
  const why = String(reason || "").trim();
  if (urgency && !URGENCIES.includes(urgency)) throw new SpillError("request.invalid", "unknown urgency");
  const now = new Date();
  // Leadership has it now: the SPILL's coordinator is no longer working on it (claims.mjs).
  await bumpCase(db, caseId, { status: "flagged", flagged_at: now, flagged_by: actor.personId, urgency: urgency || c.urgency,
    current_coordinator: null, coordinator_since: null });
  const held = await db.query(
    `UPDATE assignments SET status = 'held_flagged', updated_at = NOW(), version = version + 1
      WHERE case_id = $1 AND status NOT IN ('declined','returned','not_usable','cancelled','withdrawn_proposal','held_flagged','dispatch_failed','expired')
      RETURNING id`, [caseId]);
  for (const a of held.rows) await syncTouch(db, "assignment_report", a.id);
  const suppressed = await suppressWhere(db, `case_id = $1 AND kind <> 'intake_confirmation'`, [caseId], "case flagged for leadership review");
  await db.query(`UPDATE final_packages SET status = 'superseded' WHERE case_id = $1 AND status IN ('draft','approved')`, [caseId]);
  await db.query(`INSERT INTO leadership_reviews (case_id, flag_reason, flagged_by, urgency) VALUES ($1,$2,$3,$4)`, [caseId, why.slice(0, 4000), actor.personId, urgency || c.urgency]);
  await caseEvent(db, caseId, "flagged", { actorId: actor.personId, details: { heldAssignments: held.rows.length, suppressedMessages: suppressed, urgency: urgency || c.urgency || null } });
  // Minimal alert to everyone who can open a leadership review now (confirmed in their role): SPILL ID,
  // time, protected link. Nothing else.
  const reviewers = await holdersOf(db, "leadership.read");
  for (const r of reviewers) {
    await enqueue(db, {
      kind: "leadership_alert", dedupeKey: `leadership_alert:${caseId}:${r.id}`, caseId, isTest: c.is_test,
      recipient: { kind: "person", ref: r.id },
      vars: { spill_id: c.spill_id, flagged_at: formatLocal(now), review_link: `${(await siteOrigin(db))}/portal/#/leadership/${caseId}` },
    });
  }
  return { held: held.rows.length, suppressed, alerted: reviewers.length };
}

/* JUNK (the owner, 10 October 2026): a SPILL still waiting for screening that isn't a request for support —
 * spam, a test, a duplicate. It skips every step: no supporter sees it, nothing more is sent about it, and
 * it moves to the Junk tab. Nothing is deleted, and it can be put back into screening. Anything screened as
 * possibly urgent is flagged, never junked. */
export const JUNK_REASONS = ["spam", "test", "duplicate", "not_support", "other"];

export async function markJunk(db, actor, { caseId, version, reason, note, later = false }) {
  const c = await lockCase(db, caseId, version);
  // Later than screening only through case-override.mjs, which has already unwound the offers.
  const from = later ? ["awaiting_screening", "cleared", "package_approved"] : ["awaiting_screening"];
  if (!from.includes(c.status)) throw new SpillError("case.wrong_state", "this SPILL can't be marked junk now");
  if (c.urgency && c.urgency !== "Non-Urgent") throw new SpillError("case.junk_urgent", "a SPILL screened as possibly urgent is flagged, not junked");
  if (!JUNK_REASONS.includes(reason)) throw new SpillError("request.invalid", "unknown junk reason");
  const why = String(note || "").replace(/\s+/g, " ").trim().slice(0, 500);
  const now = new Date();
  const next = await bumpCase(db, caseId, { status: "junk", junk_reason: reason, junk_note: why || null, junked_at: now, junked_by: actor.personId,
    closed_at: now, current_coordinator: null, coordinator_since: null });
  const suppressed = await suppressWhere(db, `case_id = $1 AND kind <> 'intake_confirmation'`, [caseId], "marked junk");
  await caseEvent(db, caseId, "junked", { actorId: actor.personId, details: { reason, suppressedMessages: suppressed, from: c.status } });
  return next;
}

export async function restoreJunk(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "junk") throw new SpillError("case.wrong_state", "this SPILL isn't in junk");
  if (c.identity_purged) throw new SpillError("case.wrong_state", "this SPILL's address has been removed, so it can't be answered");
  const next = await bumpCase(db, caseId, { status: "awaiting_screening", junk_reason: null, junk_note: null, junked_at: null, junked_by: null, closed_at: null });
  await caseEvent(db, caseId, "unjunked", { actorId: actor.personId, details: { was: c.junk_reason } });
  return next;
}

/* ---------- who is working on it (visibility, not a lock) ---------- */

export async function setCoordinator(db, actor, { caseId, version, personId }) {
  const c = await lockCase(db, caseId, version);
  // Nobody works on a junked, flagged or closed SPILL (claims.mjs); letting one go is always allowed.
  if (personId && !HOLDABLE.includes(c.status)) throw new SpillError("case.wrong_state", "nobody can work on this SPILL now");
  // Claiming for yourself needs only the permission the request already proved (a master admin holds no
  // role, so canUse would refuse them); handing off checks the other person's roles.
  if (personId && personId !== actor.personId && !(await canUse(db, personId, "case.claim"))) throw new SpillError("request.invalid", "that person cannot take SPILLs as coordinator");
  const next = await bumpCase(db, caseId, { current_coordinator: personId || null, coordinator_since: personId ? new Date() : null });
  await caseEvent(db, caseId, personId === actor.personId ? "coordinator_claimed" : personId ? "coordinator_handoff" : "coordinator_released",
    { actorId: actor.personId, details: { to: personId || null, from: c.current_coordinator || null } });
  return next;
}

/* The stage rules, on facts already read (stored status + assignment facts). caseStage
 * reads one SPILL's facts; caseStages reads the same facts for many SPILLs at once. */
function stageFromFacts(status, initial, a, hasDraftPackage, pendingCoordinator = false) {
  if (status !== "cleared") return status;
  const live = a.filter((x) => !["withdrawn_proposal"].includes(x.status));
  const count = (...s) => live.filter((x) => s.includes(x.status)).length;
  const approvedResp = count("approved_response", "included");
  // A package saved but not yet approved: what's next is approving it, not choosing responses.
  if (hasDraftPackage) return "final_ready";
  // A submitted response with no decision yet holds the case at review, however many are
  // already approved: the review step is done only when every submitted response is decided.
  if (count("submitted")) return "awaiting_review";
  // A coordinator response with no decision yet holds the SPILL at review the same way.
  if (pendingCoordinator) return "awaiting_review";
  if (approvedResp >= 1) return "ready_to_compile";
  if (count("proposed")) return "awaiting_dispatch";
  const open = count("approved", "offered", "accepted", "revision_requested", "submitted", "approved_response", "included");
  if (open + approvedResp < initial && live.filter((x) => x.type === "Initial").length < initial) return "needs_matches";
  if (count("accepted", "revision_requested")) return "awaiting_responses";
  if (count("offered", "approved")) return "awaiting_decisions";
  return "needs_matches";
}

/* Derived stage for queues and reports (stored status + assignment facts). */
export async function caseStage(db, c) {
  if (c.status !== "cleared") return c.status;
  const initial = Number(await getSetting(db, "matching.initial_offers", 5));
  const a = (await db.query(`SELECT status, type FROM assignments WHERE case_id = $1`, [c.id])).rows;
  const draft = (await db.query(`SELECT 1 FROM final_packages WHERE case_id = $1 AND status = 'draft' LIMIT 1`, [c.id])).rows;
  const pendingCoord = (await db.query(`SELECT 1 FROM responses WHERE case_id = $1 AND assignment_id IS NULL AND review_status = 'pending' LIMIT 1`, [c.id])).rows;
  return stageFromFacts(c.status, initial, a, draft.length > 0, pendingCoord.length > 0);
}

/* The stages of many SPILLs in four reads — the setting once, every SPILL's assignments
 * in one query, the draft packages in one query, and the pending coordinator responses in
 * one query — where caseStage spends its reads per cleared SPILL. Returns a Map of case
 * id to stage, in the order the SPILLs were given. */
export async function caseStages(db, list) {
  const stages = new Map();
  const cleared = list.filter((c) => c.status === "cleared");
  if (cleared.length) {
    const ids = cleared.map((c) => c.id);
    const initial = Number(await getSetting(db, "matching.initial_offers", 5));
    const byCase = new Map(ids.map((id) => [id, []]));
    for (const r of (await db.query(`SELECT case_id, status, type FROM assignments WHERE case_id = ANY($1)`, [ids])).rows) {
      if (byCase.has(r.case_id)) byCase.get(r.case_id).push(r);
    }
    const drafts = new Set((await db.query(`SELECT DISTINCT case_id FROM final_packages WHERE case_id = ANY($1) AND status = 'draft'`, [ids])).rows.map((r) => r.case_id));
    const pendingCoord = new Set((await db.query(`SELECT DISTINCT case_id FROM responses WHERE case_id = ANY($1) AND assignment_id IS NULL AND review_status = 'pending'`, [ids])).rows.map((r) => r.case_id));
    for (const c of cleared) stages.set(c.id, stageFromFacts(c.status, initial, byCase.get(c.id), drafts.has(c.id), pendingCoord.has(c.id)));
  }
  const out = new Map();
  for (const c of list) out.set(c.id, c.status === "cleared" ? stages.get(c.id) : c.status);
  return out;
}

export async function auditCase(db, actor, action, caseId, details = {}) {
  await audit(db, { actorId: actor.personId, action, targetType: "case", targetId: caseId, details });
}
