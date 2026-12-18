/* FINAL PACKAGES — the approved responses the coordinator chose, and the approved resources (no free-text note:
 * the owner removed "a note from your coordinator"; the column stays empty),
 * bound by a content hash to one case, one recipient reference and the template/theme versions it
 * was previewed with. Approval is of that hash: any change makes a new version that needs a new
 * approval. The send rechecks everything at dispatch, and the one-sent-package-per-case index makes
 * a double send impossible even if two coordinators press Send at once. */

import { SpillError } from "../errors.mjs";
import { caseEvent } from "../audit.mjs";
import { lockCase, bumpCase } from "./cases.mjs";
import { publishedResource, revisionDataBatch, currentState, currentStateBatch } from "./resources.mjs";
import { enqueue, hooks, retryFailed, requeueBounced } from "../mail/queue.mjs";
import { head } from "../content.mjs";
import { getSetting } from "../settings.mjs";
import { identityStatus } from "../identity.mjs";
import { canonicalJson, sha256Hex, hmacHex, safeEqual } from "../crypto.mjs";
import { rateSecret } from "../ratelimit.mjs";
import { createInvitation } from "./recipient.mjs";
import { syncTouch } from "../outbox.mjs";
import { siteOrigin } from "../testing-flag.mjs";
import { cancel as cancelAssignment, closeOpenAssignments } from "./assignments.mjs";
import { loadPrincipal } from "../people.mjs";
import { operationsAudience } from "./alerts.mjs";
import { raiseCheckins } from "./checkins.mjs";
import { OUTSTANDING } from "../../../site/shared/assignments.mjs";
import { PROGRAM_TZ } from "../../../site/shared/time.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function contentOf(db, pkg, c) {
  const responses = (await db.query(`SELECT id, body, assignment_id FROM responses WHERE id = ANY($1)`, [pkg.response_ids])).rows;
  const ordered = pkg.response_ids.map((id) => responses.find((r) => r.id === id));
  return {
    caseId: c.id, submitterRef: c.submitter_ref,
    responses: ordered.map((r) => ({ id: r.id, body: r.body })),
    resources: (pkg.resources || []).map((r) => ({ resourceId: r.resourceId, revision: r.revision, note: r.note || "" })),
    note: pkg.coordinator_note || "", emailVersion: pkg.email_version, themeVersion: pkg.theme_version, siteVersion: pkg.site_version,
  };
}

export function hashContent(content) {
  return sha256Hex(canonicalJson(content));
}

async function checkResponses(db, caseId, responseIds) {
  const ids = [...new Set(responseIds || [])];
  if (!ids.length) throw new SpillError("package.needs_responses", "choose at least one response");
  const rows = (await db.query(
    `SELECT r.*, a.status AS a_status,
            (SELECT MAX(version) FROM responses r2 WHERE r2.case_id = r.case_id AND r2.assignment_id IS NOT DISTINCT FROM r.assignment_id) AS latest
       FROM responses r LEFT JOIN assignments a ON a.id = r.assignment_id WHERE r.id = ANY($1)`, [ids])).rows;
  if (rows.length !== ids.length) throw new SpillError("package.needs_responses", "unknown response");
  const assignments = new Set();
  for (const r of rows) {
    if (r.case_id !== caseId) throw new SpillError("request.invalid", "response from another case");
    // A coordinator response has no assignment to be in the included state; approval and
    // being the latest version are its whole test, as they are for a supporter's response.
    if (r.review_status !== "approved" || Number(r.latest) !== r.version
        || (r.assignment_id && !["approved_response", "included"].includes(r.a_status))) {
      throw new SpillError("package.response_not_approved", "every response must be approved");
    }
    const key = r.assignment_id || "coordinator";
    if (assignments.has(key)) throw new SpillError("package.duplicate_assignment", "one response per supporter");
    assignments.add(key);
  }
}

/* The review gate, held on the server as the portal holds it (the owner, 28 November 2026):
 * a package is never built over a submitted response that has no decision yet. "Submitted"
 * and "decision" mean what the stage rules mean (stageFromFacts in cases.mjs): a live
 * assignment in 'submitted' is undecided, and approving it, sending it back for revision, or
 * marking it not usable is the decision that moves it on. The refusal names the supporters
 * whose responses are still waiting, so the coordinator can go straight to them. */
async function checkAllDecided(db, caseId) {
  const rows = (await db.query(
    `SELECT p.preferred_name, p.name FROM assignments a JOIN people p ON p.id = a.person_id
      WHERE a.case_id = $1 AND a.status = 'submitted' ORDER BY a.created_at`, [caseId])).rows;
  rows.push(...(await db.query(
    `SELECT p.preferred_name, p.name FROM responses r JOIN people p ON p.id = r.submitted_by
      WHERE r.case_id = $1 AND r.assignment_id IS NULL AND r.review_status = 'pending' ORDER BY r.submitted_at`, [caseId])).rows);
  if (!rows.length) return;
  const names = rows.map((person) => person.preferred_name || person.name);
  throw new SpillError("package.undecided_responses",
    `a submitted response still needs a decision: ${names.join(", ")}`,
    { extra: { detail: `Still awaiting a decision: ${names.join(", ")}.` } });
}

export async function compose(db, actor, { caseId, version, responseIds, resources = [] }) {
  const c = await lockCase(db, caseId, version);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged");
  if (!["cleared", "package_approved"].includes(c.status)) throw new SpillError("case.wrong_state", "not composable");
  await checkAllDecided(db, caseId);
  await checkResponses(db, caseId, responseIds);
  const snap = [];
  const seen = new Set();
  for (const it of (resources || []).slice(0, 12)) {
    const id = String(it.resourceId || "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const r = await publishedResource(db, id, { requireFresh: true });
    snap.push({ resourceId: id, revision: r.revision, note: String(it.note || "").slice(0, 600) });
  }
  const [site, email, theme] = await Promise.all([head(db, "site"), head(db, "email"), head(db, "theme")]);
  const v = Number((await db.query(`SELECT COALESCE(MAX(version), 0) AS v FROM final_packages WHERE case_id = $1`, [caseId])).rows[0].v) + 1;
  await db.query(`UPDATE final_packages SET status = 'superseded' WHERE case_id = $1 AND status IN ('draft','approved')`, [caseId]);
  const pkg = { response_ids: responseIds, resources: snap, coordinator_note: "",
    email_version: email.version, theme_version: theme.version, site_version: site.version };
  const hash = hashContent(await contentOf(db, pkg, c));
  const row = (await db.query(
    `INSERT INTO final_packages (case_id, version, status, response_ids, resources, coordinator_note, site_version, email_version, theme_version, content_hash, created_by)
     VALUES ($1,$2,'draft',$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [caseId, v, responseIds, JSON.stringify(snap), pkg.coordinator_note, site.version, email.version, theme.version, hash, actor.personId])).rows[0];
  if (c.status === "package_approved") await bumpCase(db, caseId, { status: "cleared", final_approved_at: null });
  else await bumpCase(db, caseId, {});
  await caseEvent(db, caseId, "package_composed", { actorId: actor.personId, details: { version: v, resources: snap.length } });
  return row;
}

/* Everything the preview and the email are rendered from. */
export async function packageView(db, pkgId) {
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1`, [pkgId])).rows[0];
  if (!pkg) throw new SpillError("not_found", "package not found", { status: 404 });
  const responses = (await db.query(`SELECT id, body FROM responses WHERE id = ANY($1)`, [pkg.response_ids])).rows;
  const ordered = pkg.response_ids.map((id) => responses.find((r) => r.id === id)).filter(Boolean);
  const wanted = pkg.resources || [];
  const snapshots = await revisionDataBatch(db, wanted);
  const states = await currentStateBatch(db, wanted.map((r) => r.resourceId));
  const resources = wanted.map((r) => {
    const snapshot = snapshots.get(`${r.resourceId}\0${r.revision}`) ?? null;
    const state = states.get(r.resourceId) || null;
    return { resourceId: r.resourceId, revision: r.revision, note: r.note, snapshot,
      withdrawn: !state || state.status === "withdrawn", changedSince: !!state && state.current_revision !== r.revision };
  });
  return { pkg, responses: ordered.map((r) => ({ id: r.id, body: r.body })), resources };
}

/* Proof of preview (WF-22): the preview action mints this keyed hash of the package, its
 * content hash and the previewer; approve() verifies it. Approval is of what was seen — until
 * now the "see it first" rule rested on the screens alone, and a call that never rendered the
 * package could approve it. A proof, not a stored record, so the preview stays a read (the
 * tutorial recordings may only answer reads). */
export function previewProof(actor, pkg) {
  return hmacHex(rateSecret(), `package-preview:${pkg.id}:${pkg.content_hash}:${actor.personId}`);
}

export async function approve(db, actor, { packageId, contentHash, caseVersion, previewToken }) {
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1 FOR UPDATE`, [packageId])).rows[0];
  if (!pkg) throw new SpillError("not_found", "package not found", { status: 404 });
  const c = await lockCase(db, pkg.case_id, caseVersion);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged");
  if (pkg.status !== "draft") throw new SpillError("package.changed", "package is not the current draft");
  await checkResponses(db, c.id, pkg.response_ids);
  const fresh = hashContent(await contentOf(db, pkg, c));
  if (fresh !== pkg.content_hash || contentHash !== pkg.content_hash) throw new SpillError("package.changed", "content changed since preview");
  // The approver must hold the preview's proof for this package at this hash (WF-22).
  if (!previewToken || !safeEqual(String(previewToken), previewProof(actor, pkg))) {
    throw new SpillError("package.not_previewed", "preview this package before approving it");
  }
  for (const r of pkg.resources || []) {
    const st = await currentState(db, r.resourceId);
    if (!st || st.status !== "published") throw new SpillError("package.resource_withdrawn", "resource withdrawn");
  }
  if ((await identityStatus(db, c.id)) !== "active") throw new SpillError("package.identity_purged", "Identity mapping purged");
  await db.query(`UPDATE final_packages SET status = 'approved', approved_by = $2, approved_at = NOW(), approved_hash = content_hash WHERE id = $1`, [pkg.id, actor.personId]);
  await bumpCase(db, c.id, { status: "package_approved", final_approved_at: new Date() });
  await caseEvent(db, c.id, "package_approved", { actorId: actor.personId, details: { version: pkg.version, hash: pkg.content_hash.slice(0, 12) } });
}

export async function send(db, actor, { packageId, caseVersion, cancel = [], acknowledgeOutstanding = false }) {
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1 FOR UPDATE`, [packageId])).rows[0];
  if (!pkg) throw new SpillError("not_found", "package not found", { status: 404 });
  const c = await lockCase(db, pkg.case_id, caseVersion);
  if (["flagged", "closed_flagged"].includes(c.status)) throw new SpillError("case.flagged", "flagged");
  if (["sending", "sent", "closed"].includes(c.status)) throw new SpillError("package.already_sent", "already sent");
  if (c.status !== "package_approved" || pkg.status !== "approved") throw new SpillError("package.not_approved", "approve first");
  const fresh = hashContent(await contentOf(db, pkg, c));
  if (fresh !== pkg.approved_hash) throw new SpillError("package.changed", "content changed since approval");
  // The approval-time resource check runs again at send (WF-10): a resource withdrawn since
  // approval refuses the send exactly as it refused the approval.
  for (const r of pkg.resources || []) {
    const st = await currentState(db, r.resourceId);
    if (!st || st.status !== "published") throw new SpillError("package.resource_withdrawn", "resource withdrawn");
  }
  if ((await identityStatus(db, c.id)) !== "active") throw new SpillError("package.identity_purged", "Identity mapping purged");
  const prior = (await db.query(`SELECT 1 FROM final_packages WHERE case_id = $1 AND status IN ('queued','sent')`, [c.id])).rows.length;
  if (prior) throw new SpillError("package.already_sent", "already sent");
  const outstanding = await outstandingToCancel(db, actor, c.id, cancel);
  // The package's own assignments are kept for the sent hook; every other offer still out closes
  // with this send. A sender who cannot cancel offers (no case.dispatch) is shown them read-only
  // and must acknowledge them before the send closes them (WF-8).
  const keep = (await db.query(`SELECT DISTINCT assignment_id FROM responses WHERE id = ANY($1)`, [pkg.response_ids])).rows.map((r) => r.assignment_id).filter(Boolean);
  if (!actor.has("case.dispatch") && !acknowledgeOutstanding) {
    const stillOut = (await db.query(
      `SELECT id FROM assignments WHERE case_id = $1 AND status = ANY($2) AND NOT (id = ANY($3))`,
      [c.id, OUTSTANDING, keep])).rows.length;
    if (stillOut) throw new SpillError("package.outstanding_offers",
      `${stillOut} offer${stillOut === 1 ? " is" : "s are"} still out on this SPILL; sending closes them — acknowledge them first`,
      { extra: { outstanding: stillOut } });
  }
  await db.query(`UPDATE final_packages SET status = 'queued' WHERE id = $1`, [pkg.id]);
  const days = Number(await getSetting(db, "recipient.invitation_days", 30));
  const inv = await createInvitation(db, { caseId: c.id, packageId: pkg.id, reason: "final_delivery", days });
  const view = await packageView(db, pkg.id);
  const origin = await siteOrigin(db);
  const queued = await enqueue(db, {
    kind: "final_response", dedupeKey: `final_response:${c.id}:${pkg.version}`, caseId: c.id, packageId: pkg.id, isTest: c.is_test,
    recipient: { kind: "submitter", ref: c.id }, createdBy: actor.personId, emailVersion: pkg.email_version, themeVersion: pkg.theme_version,
    vars: { spill_id: c.spill_id, link_expiry_days: String(days), new_spill_link: `${origin}/`, site_link: `${origin}/` },
    // Both carry the token, so both are sealed (dropped once sent).
    sealedVars: { private_link: `${origin}/response/#t=${inv.token}`, feedback_link: `${origin}/response/#t=${inv.token}&s=feedback` },
    data: { responses: view.responses.map((r) => ({ body: r.body })), resources: view.resources.map((r) => ({ resourceId: r.resourceId, revision: r.revision, snapshot: r.snapshot, note: r.note })) },
  });
  // An existing row for this version (e.g. a cancelled one) would never be sent: refuse, so the case
  // can never sit in "sending" with nothing queued.
  if (!queued.created) throw new SpillError("package.changed", "this package version was already used for a send");
  await bumpCase(db, c.id, { status: "sending" });
  await caseEvent(db, c.id, "final_send_queued", { actorId: actor.personId, details: { version: pkg.version } });
  // Each offer ticked in the send step is cancelled, and a supporter it reached is told it's no longer needed.
  for (const id of outstanding) await cancelAssignment(db, actor, { assignmentId: id, notify: true });
  // Every other assignment still open on the SPILL closes with the send too — unticked, or
  // acknowledged by a sender without case.dispatch — so no offer outlives the final response.
  await closeOpenAssignments(db, actor, { caseId: c.id, keepAssignmentIds: keep });
}

/* The offers to cancel with the final send: ids the send step ticked, each an offer still out on this SPILL
 * (site/shared/assignments.mjs › OUTSTANDING). Cancelling is the dispatcher's, so it needs case.dispatch as well as case.send.
 * Anything else refuses the whole send, before anything is queued. */
async function outstandingToCancel(db, actor, caseId, cancel) {
  const ids = [...new Set(Array.isArray(cancel) ? cancel : [])];
  if (!ids.length) return [];
  if (!actor.has("case.dispatch")) throw new SpillError("perm.denied", "cancelling offers needs case.dispatch", { status: 403 });
  if (!ids.every((id) => typeof id === "string" && UUID.test(id))) throw new SpillError("request.invalid", "not an assignment", { status: 400 });
  const rows = (await db.query(`SELECT id, case_id, status FROM assignments WHERE id = ANY($1::uuid[])`, [ids])).rows;
  if (rows.length !== ids.length || rows.some((a) => a.case_id !== caseId || !OUTSTANDING.includes(a.status))) {
    throw new SpillError("assignment.wrong_state", "an offer to cancel is not still out on this SPILL");
  }
  return ids;
}

hooks.preSend.final_response = async (db, msg) => {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [msg.case_id])).rows[0];
  if (!c) return { suppress: "case missing" };
  if (["flagged", "closed_flagged"].includes(c.status)) return { suppress: "case flagged for leadership review" };
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1`, [msg.package_id])).rows[0];
  if (!pkg || pkg.status !== "queued") return { suppress: "package is no longer queued" };
  const fresh = hashContent(await contentOf(db, pkg, c));
  if (fresh !== pkg.approved_hash) return { fail: "approved content no longer matches" };
  try { await checkResponses(db, c.id, pkg.response_ids); }
  catch { return { fail: "a response in the package is no longer approved" }; }
  // The resource check runs at the last gate too (WF-10): a withdrawn resource fails the send.
  for (const r of pkg.resources || []) {
    const st = await currentState(db, r.resourceId);
    if (!st || st.status !== "published") return { fail: "a resource in the package is no longer published" };
  }
  if ((await identityStatus(db, c.id)) !== "active") return { fail: "Identity mapping purged" };
  return null;
};

hooks.dispatchVars.final_response = async (db, msg, claimedAt) => ({
  sent_date: new Intl.DateTimeFormat("en-US", { timeZone: PROGRAM_TZ, month: "long", day: "numeric", year: "numeric" }).format(claimedAt),
});

hooks.onSent.final_response = async (db, msg, { claimedAt }) => {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1 FOR UPDATE`, [msg.case_id])).rows[0];
  const pkg = (await db.query(`SELECT * FROM final_packages WHERE id = $1 FOR UPDATE`, [msg.package_id])).rows[0];
  await db.query(`UPDATE final_packages SET status = 'sent' WHERE id = $1`, [pkg.id]);
  const included = await db.query(
    `UPDATE assignments a SET status = 'included', version = a.version + 1, updated_at = NOW()
       FROM responses r WHERE r.assignment_id = a.id AND r.id = ANY($1) RETURNING a.id`, [pkg.response_ids]);
  for (const a of included.rows) await syncTouch(db, "assignment_report", a.id);
  const rule = await getSetting(db, "completion.rule", "on_provider_acceptance");
  const closing = rule === "on_provider_acceptance";
  await bumpCase(db, c.id, closing
    // Closed: nothing is left for anyone to do, so nobody is working on it any more.
    ? { status: "closed", final_sent_at: claimedAt, closed_at: claimedAt, current_coordinator: null, coordinator_since: null }
    : { status: "sent", final_sent_at: claimedAt });
  await caseEvent(db, c.id, "final_sent", { actorKind: "system", details: { message: msg.id, version: pkg.version, closed: closing } });
  // A sensitive SPILL closing here raises its Supporter check-ins (domain/checkins.mjs),
  // held by the Coordinator who had the SPILL; the package's approver stands in if it had none.
  if (closing) await raiseCheckins(db, c, { coordinatorId: c.current_coordinator || pkg.approved_by || null });
};

/* A failed final send keeps its package queued so Operations can retry the SAME message (never a
 * second copy). A coordinator who would rather change the package uses abandonFailedSend first. */
hooks.onFailed.final_response = async (db, msg, reason) => {
  await bumpCase(db, msg.case_id, { status: "delivery_problem" });
  await caseEvent(db, msg.case_id, "final_send_failed", { actorKind: "system", details: { message: msg.id, reason: String(reason).slice(0, 120) } });
};

/* Close a sent case manually (completion rule "manual"), or close after resolving a delivery problem. */
export async function closeCase(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (!["sent", "delivery_problem"].includes(c.status)) throw new SpillError("case.wrong_state", "only a sent case can be closed");
  await bumpCase(db, caseId, { status: "closed", closed_at: new Date(), current_coordinator: null, coordinator_since: null });
  await caseEvent(db, caseId, "closed", { actorId: actor.personId });
  // A sensitive SPILL closed by hand raises its Supporter check-ins (domain/checkins.mjs).
  await raiseCheckins(db, c, { coordinatorId: c.current_coordinator || actor.personId });
}

/* The case's final message in a state a person can still act on: the send itself failed (the row
 * stands at 'failed'), or the message went out and then bounced (the row stands at 'sent' with the
 * bounce as its delivery evidence — domain/inbound.mjs › applyBounce put the case here). Both of
 * the recovery actions below work on either state. */
async function liveFinalMessage(db, caseId) {
  return (await db.query(
    `SELECT * FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response'
       AND (status = 'failed' OR (status = 'sent' AND delivery_status = 'bounced'))
      ORDER BY created_at DESC FOR UPDATE`, [caseId])).rows[0];
}

export async function abandonFailedSend(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "delivery_problem") throw new SpillError("case.wrong_state", "no failed send to abandon");
  const msg = await liveFinalMessage(db, caseId);
  if (!msg) throw new SpillError("case.wrong_state", "the final message is not in a failed state");
  await db.query(`UPDATE outbound_messages SET status = 'cancelled', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW() WHERE id = $1`, [msg.id]);
  // The package is retired, not re-approved: a new version (and so a new dedupe key) is composed and
  // approved before anything can be sent again. A bounced send already moved its package to 'sent';
  // it is retired from there in the same way.
  await db.query(`UPDATE final_packages SET status = 'superseded' WHERE id = $1 AND status IN ('queued', 'sent')`, [msg.package_id]);
  await db.query(`UPDATE recipient_invitations SET revoked_at = NOW() WHERE package_id = $1 AND revoked_at IS NULL`, [msg.package_id]);
  await bumpCase(db, caseId, { status: "cleared", final_approved_at: null });
  await caseEvent(db, caseId, "final_send_abandoned", { actorId: actor.personId, details: { message: msg.id } });
}

/* Retry a failed final send from the SPILL itself (the owner, 25 November 2026: "just provide a button
 * for them to retry again"). The same retry Operations runs in the Mail Queue (mail/queue.mjs ›
 * retryFailed): the SAME message goes back to queued — same row, same dedupe key, never a second copy.
 * The case stays in delivery_problem until the retried send is reported: success moves it on through
 * hooks.onSent above; another final failure lands it back here through hooks.onFailed. A send that
 * was accepted and then bounced retries the same way, through requeueBounced — the Mail Queue's own
 * retry cannot take it (its row never stood at 'failed'), so the SPILL is the only door, as it is
 * for abandon. */
export async function retryFailedSend(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "delivery_problem") throw new SpillError("case.wrong_state", "no failed send to retry");
  const msg = await liveFinalMessage(db, caseId);
  if (!msg) throw new SpillError("case.wrong_state", "the final message is not in a failed state");
  if (msg.status === "failed") {
    await retryFailed(db, msg.id, actor.personId);
  } else {
    // Bounced after acceptance: the package already stands at 'sent', and the send gate
    // (hooks.preSend above) only takes a message whose package is queued — so the package goes
    // back to queued first, then the same message is requeued with its bounce evidence cleared
    // (mail/queue.mjs › requeueBounced). A successful resend runs hooks.onSent again and moves
    // the case on; a new bounce lands it back here through applyBounce.
    await db.query(`UPDATE final_packages SET status = 'queued' WHERE id = $1 AND status = 'sent'`, [msg.package_id]);
    await requeueBounced(db, msg.id, actor.personId);
  }
  await caseEvent(db, caseId, "final_send_retried", { actorId: actor.personId, details: { message: msg.id } });
  return { messageId: msg.id };
}

/* Email Operations about a failed final delivery (the owner, 25 November 2026: "there should be an
 * option to send an email alert to operations"). Operations is the alerts audience (domain/alerts.mjs):
 * everyone who can see Operations › Health. The guard is the dedupe key — one alert per person per
 * failed message per day (Madison), so pressing the button again sends nothing more. */
export async function alertOperations(db, actor, { caseId, version }) {
  const c = await lockCase(db, caseId, version);
  if (c.status !== "delivery_problem") throw new SpillError("case.wrong_state", "the final email was delivered");
  const msg = (await db.query(`SELECT * FROM outbound_messages WHERE case_id = $1 AND kind = 'final_response' ORDER BY created_at DESC LIMIT 1`, [caseId])).rows[0];
  if (!msg) throw new SpillError("case.wrong_state", "no final email to report");
  const failure = String(msg.last_error || msg.delivery_detail || "The mail service refused it.").slice(0, 300);
  const origin = await siteOrigin(db);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: PROGRAM_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  let sent = 0, total = 0;
  for (const id of await operationsAudience(db)) {
    const principal = await loadPrincipal(db, id);
    if (!principal || !principal.has("portal.access") || !principal.has("ops.health")) continue;
    total += 1;
    const r = await enqueue(db, {
      kind: "delivery_alert", caseId, isTest: !!c.is_test,
      dedupeKey: `delivery_alert:${msg.id}:${id}:${day}`,
      recipient: { kind: "person", ref: id },
      vars: { first_name: String(principal.name || "").split(/\s+/)[0], spill_id: c.spill_id, failure,
        reported_by: actor.name || "A coordinator", portal_link: `${origin}/portal/#/cases/${c.id}` },
      data: { message: msg.id },
    });
    if (r.created) sent += 1;
  }
  await caseEvent(db, caseId, "final_send_ops_alerted", { actorId: actor.personId, details: { message: msg.id, sent } });
  return { sent, total };
}

/* An alert that waited stands down once the SPILL has moved on (sent, closed, or back to composing). */
hooks.preSend.delivery_alert = async (db, msg) => {
  const c = msg.case_id ? (await db.query(`SELECT status FROM cases WHERE id = $1`, [msg.case_id])).rows[0] : null;
  return c && c.status === "delivery_problem" ? null : { suppress: "delivery problem cleared" };
};
