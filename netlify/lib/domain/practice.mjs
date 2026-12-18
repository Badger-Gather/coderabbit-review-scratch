/* PRACTICE SPILLs — coordinator-selected, previewed, sent through the same backend and mail queue as
 * live work, but in their own tables: they never consume live sequences, never show live text and
 * never count toward live matching or live metrics.
 *
 * The send is a COMMAND with a stable id (minted when the workbook dialog or portal form opened), so
 * a retried request, an Apps Script retry or a double press executes once. Resending a failed email
 * reuses the same message; a new attempt (reassignment) is a separate, explicit action.
 */

import { requireAgreed } from "./ai-policy.mjs";
import { SpillError } from "../errors.mjs";
import { audit } from "../audit.mjs";
import { newPracticeId, newReplyToken } from "../ids.mjs";
import { enqueue, hooks, renderMessage, retryFailed, suppressWhere } from "../mail/queue.mjs";
import { previewLogoSrc } from "../mail/logo.mjs";
import { syncTouch } from "../outbox.mjs";
import { getSetting, currentYear, policyById, windowMode } from "../settings.mjs";
import { stagesFor } from "./readiness.mjs";
import { firstName } from "./assignments.mjs";
import { head, versionData } from "../content.mjs";
import { renderEmail } from "../../../site/shared/render-email.mjs";
import { selectWindow, addHours, decisionDueAt, formatLocal } from "../../../site/shared/time.mjs";
import { publishedResource } from "./resources.mjs";
import { holdersOf } from "../access.mjs";
import { siteOrigin } from "../testing-flag.mjs";

const MAX_BODY = 8000;

function deadlineInstructions(hours) {
  return `Once you accept, you’ll have ${hours} hours to send your practice response; your exact due time is confirmed when you accept.`;
}

export async function scenarios(db) {
  return (await db.query(
    `SELECT DISTINCT ON (s.id) v.id AS version_id, s.id AS scenario_id, s.slug, v.title, v.version, v.body, v.intro, v.created_at
       FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id
      WHERE s.active AND v.published ORDER BY s.id, v.version DESC`)).rows;
}

/* Whoever can review practice now (access.mjs › holdersOf), so a master admin's changes to the roles apply, and who holds
 * one of the six SPILL roles on Connect. The owner, 19 October 2026: "Josie who is a student can be a reviewing
 * coordinator … If you on Badger Connect are in a student SPILL role and are a master admin you should be able to do
 * everything, but I as the advisor should not be available as an option as a reviewing coordinator". The SPILL Admin
 * label alone still reviews anything; it just isn't offered as the reviewing coordinator. */
export async function reviewers(db) {
  return holdersOf(db, "practice.review", { spillRole: true });
}

export async function readyTrainees(db) {
  // Everyone with a live account, tested by their stage alone. A trainee whose requirements are
  // all set not-required is ready by that test with nothing on file — an earlier EXISTS gate (a
  // readiness event or a practice attempt) silently dropped exactly them from this list.
  const people = (await db.query(
    `SELECT DISTINCT p.id, p.name, p.preferred_name, p.email, p.account_kind, s.ssid FROM people p LEFT JOIN supporters s ON s.person_id = p.id
      WHERE p.intranet_active AND NOT p.removed_from_spill
      ORDER BY p.name`)).rows;
  // Every stage in one batch of queries (readiness.mjs › stagesFor), not a round of queries a person.
  const stages = await stagesFor(db, people.map((p) => p.id));
  const out = [];
  for (const p of people) {
    const st = stages.get(p.id);
    if (st.stage === "ready") out.push({ personRef: p.id, name: p.preferred_name || p.name, email: p.email, ssid: p.ssid || "", stage: st.stage, isTest: p.account_kind === "fixture" });
  }
  return out;
}

export async function options(db) {
  const policies = (await db.query(`SELECT id, version, decision_hours, standard_hours, overnight_hours, finals_hours FROM deadline_policies ORDER BY version DESC`)).rows;
  const cur = Number(await getSetting(db, "deadlines.policy_version", 1));
  const scen = await scenarios(db);
  /* The current scenario version (the workflow review, 3 December 2026): the most recently
   * published one — the scenario library treats a scenario's latest published version as its
   * current one. The send page opens its scenario picker on it, the way the policy picker
   * opens on the current policy. */
  const currentScenario = scen.reduce((best, s) => (!best || new Date(s.created_at) > new Date(best.created_at) ? s : best), null);
  return {
    readyTrainees: await readyTrainees(db),
    scenarios: scen.map((s) => ({ versionId: s.version_id, title: s.title, version: s.version })),
    currentScenarioVersionId: currentScenario ? currentScenario.version_id : null,
    reviewers: (await reviewers(db)).map((r) => ({ personRef: r.id, name: r.preferred_name || r.name })),
    defaultReviewerRef: await getSetting(db, "practice.default_reviewer", null),
    policies: policies.map((p) => ({ versionId: p.id, label: `Version ${p.version}`, decisionHours: p.decision_hours, standardHours: p.standard_hours, overnightHours: p.overnight_hours, finalsHours: p.finals_hours })),
    currentPolicyVersionId: (policies.find((p) => p.version === cur) || policies[0] || {}).id || null,
  };
}

async function loadInputs(db, { scenarioVersionId, reviewerRef, policyVersionId }) {
  const sv = (await db.query(`SELECT * FROM practice_scenario_versions WHERE id = $1 AND published`, [scenarioVersionId])).rows[0];
  if (!sv) throw new SpillError("request.invalid", "choose a published scenario");
  // No reviewer chosen: the practice.default_reviewer setting applies (WF-14) — it was saved and
  // shown in Settings but read by no code, so setting it changed nothing. It must still name a
  // current reviewer; a stale or cleared setting falls back to the plain refusal.
  const wanted = reviewerRef || (await getSetting(db, "practice.default_reviewer", null));
  const rev = (await reviewers(db)).find((r) => r.id === wanted);
  if (!rev) throw new SpillError("request.invalid", "choose a reviewer who can review practice");
  const policy = await policyById(db, policyVersionId);
  if (!policy) throw new SpillError("request.invalid", "choose a deadline policy");
  return { sv, rev, policy };
}

/* Render what the trainee will receive, before anything is sent. Deadlines are shown as the rule,
 * because the exact time is fixed only when the email actually goes. */
export async function preview(db, { personRefs, scenarioVersionId, reviewerRef, policyVersionId }) {
  const { sv, rev, policy } = await loadInputs(db, { scenarioVersionId, reviewerRef, policyVersionId });
  // The ready check the send runs runs here too (WF-28): a picked trainee who is no longer ready
  // is named in the preview, instead of the send refusing afterwards with no warning.
  const stages = await stagesFor(db, personRefs || []);
  const recipients = [];
  const ineligible = [];
  for (const id of personRefs || []) {
    const p = (await db.query(`SELECT id, name, preferred_name, email, intranet_active, removed_from_spill FROM people WHERE id = $1`, [id])).rows[0];
    if (!p) continue;
    const st = stages.get(p.id);
    const entry = { personRef: p.id, name: p.preferred_name || p.name, email: p.email };
    if (p.intranet_active && !p.removed_from_spill && st.stage === "ready") recipients.push(entry);
    else ineligible.push({ ...entry, stage: !p.intranet_active || p.removed_from_spill ? "not_ready" : st.stage });
  }
  if (!recipients.length && !ineligible.length) throw new SpillError("request.invalid", "choose at least one trainee");
  if (!recipients.length) return { recipients, ineligible, email: null };
  const [email, theme] = await Promise.all([head(db, "email"), head(db, "theme")]);
  const sender = (await getSetting(db, "mail.sender", {})) || {};
  const mode = await windowMode(db);
  const hours = mode === "finals" ? policy.finals_hours : policy.standard_hours;
  const origin = await siteOrigin(db);
  const out = renderEmail({
    templateKey: "practice_assignment", emailData: email.data, themeData: theme.data, origin, logoSrc: previewLogoSrc(),
    vars: { reference: "(assigned when sent)", first_name: firstName({ name: recipients[0].name }), practice_id: "(assigned when sent)",
      decision_due_local: `${policy.decision_hours} hours after this email is sent`, response_window_hours: `${hours} (or ${policy.overnight_hours} if sent overnight)`,
      response_deadline_instructions: deadlineInstructions(hours), practice_link: `${origin}/portal/#/practice`,
      reviewer_name: rev.preferred_name || rev.name, coordinator_contact: sender.address || "spill@badgersupports.org" },
    data: { intro: sv.intro, message: sv.body },
  });
  return { recipients, ineligible, email: { subject: out.subject, preheader: out.preheader, html: out.html, text: out.text } };
}

/* Execute a send command. `actorId` must already be verified (portal session, verified identity
 * token, or a portal confirmation of a workbook request). */
export async function sendCommand(db, { commandId, actorId, personRefs, scenarioVersionId, reviewerRef, policyVersionId, source = "portal" }) {
  if (!/^[A-Za-z0-9-]{8,80}$/.test(String(commandId || ""))) throw new SpillError("request.invalid", "missing command id");
  const prior = (await db.query(`SELECT result FROM command_results WHERE command_id = $1`, [commandId])).rows[0];
  if (prior) return { ...prior.result, status: "duplicate" };
  const { sv, rev, policy } = await loadInputs(db, { scenarioVersionId, reviewerRef, policyVersionId });
  const year = await currentYear(db);
  const sender = (await getSetting(db, "mail.sender", {})) || {};
  // Stages for the whole pick in one batch (readiness.mjs › stagesFor); each person is picked once,
  // and one person's new attempt never changes another's stage, so reading them up front is the same test.
  const pickedIds = [...new Set(personRefs || [])];
  const stages = await stagesFor(db, pickedIds);
  const attempts = [];
  for (const personId of pickedIds) {
    const p = (await db.query(`SELECT * FROM people WHERE id = $1 FOR UPDATE`, [personId])).rows[0];
    if (!p || !p.intranet_active || p.removed_from_spill) throw new SpillError("practice.not_ready", "trainee account not active");
    const st = stages.get(personId);
    if (st.stage !== "ready") throw new SpillError(["queued", "offered", "accepted", "submitted", "revision_requested"].includes(st.stage) ? "practice.already_active" : "practice.not_ready", `${p.name}: ${st.stage}`);
    const practiceId = await newPracticeId(db);
    const row = (await db.query(
      `INSERT INTO practice_attempts (practice_id, person_id, scenario_version_id, reviewer_id, requested_by, command_id, program_year, status, policy_id, decision_hours, reply_token)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'queued',$8,$9,$10) RETURNING *`,
      [practiceId, personId, sv.id, rev.id, actorId, commandId, year.label, policy.id, policy.decision_hours, newReplyToken()])).rows[0];
    const m = await enqueue(db, {
      kind: "practice_assignment", dedupeKey: `practice_assignment:${row.id}`, practiceAttemptId: row.id, isTest: p.account_kind === "fixture",
      recipient: { kind: "person", ref: personId }, replyToken: row.reply_token, createdBy: actorId,
      vars: { first_name: firstName(p), practice_id: practiceId, practice_link: `${(await siteOrigin(db))}/portal/#/practice/${row.id}`,
        reviewer_name: rev.preferred_name || rev.name, coordinator_contact: sender.address || "spill@badgersupports.org" },
      data: { intro: sv.intro, message: sv.body },
    });
    attempts.push({ personRef: personId, practiceId, attemptId: row.id, outboundId: m.id, outboundStatus: "queued" });
    await syncTouch(db, "practice_report", row.id);
    await syncTouch(db, "membership_report", personId);
  }
  if (!attempts.length) throw new SpillError("request.invalid", "choose at least one trainee");
  const result = { status: "executed", attempts };
  await db.query(`INSERT INTO command_results (command_id, kind, actor_id, result) VALUES ($1,'practice.send',$2,$3)`, [commandId, actorId, JSON.stringify(result)]);
  await audit(db, { actorId, action: "practice.send", targetType: "command", targetId: commandId, details: { count: attempts.length, source, scenario: sv.id, reviewer: rev.id, policy: policy.id } });
  return result;
}

/* Resend a FAILED delivery of the same attempt (same message, same Practice ID). */
export async function resendFailed(db, actor, { attemptId }) {
  const m = (await db.query(`SELECT id FROM outbound_messages WHERE practice_attempt_id = $1 AND kind = 'practice_assignment' AND status = 'failed'`, [attemptId])).rows[0];
  if (!m) throw new SpillError("practice.wrong_state", "no failed practice email to resend");
  await db.query(`UPDATE practice_attempts SET status = 'queued', updated_at = NOW() WHERE id = $1 AND status = 'dispatch_failed'`, [attemptId]);
  await retryFailed(db, m.id, actor.personId);
}

/* A NEW attempt for someone whose attempt was declined or cancelled. */
export async function reassign(db, actor, { attemptId, commandId, scenarioVersionId, reviewerRef, policyVersionId }) {
  const prev = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!prev) throw new SpillError("not_found", "attempt not found", { status: 404 });
  if (["queued", "offered", "accepted", "submitted", "revision_requested"].includes(prev.status)) {
    await db.query(`UPDATE practice_attempts SET status = 'cancelled', updated_at = NOW() WHERE id = $1`, [prev.id]);
  }
  const r = await sendCommand(db, { commandId, actorId: actor.personId, personRefs: [prev.person_id],
    scenarioVersionId: scenarioVersionId || prev.scenario_version_id, reviewerRef: reviewerRef || prev.reviewer_id, policyVersionId: policyVersionId || prev.policy_id, source: "portal-reassign" });
  if (r.attempts && r.attempts[0]) await db.query(`UPDATE practice_attempts SET previous_attempt_id = $2 WHERE id = $1`, [r.attempts[0].attemptId, prev.id]);
  return r;
}

/* ---------- trainee actions ---------- */

async function ownAttempt(db, actor, attemptId) {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a) throw new SpillError("not_found", "practice not found", { status: 404 });
  if (a.person_id !== actor.personId) throw new SpillError("practice.not_yours", "not yours", { status: 403 });
  return a;
}

export async function accept(db, actor, { attemptId, at = new Date() }) {
  const a = await ownAttempt(db, actor, attemptId);
  if (["accepted", "submitted", "revision_requested", "approved"].includes(a.status)) return { attempt: a, alreadyAccepted: true };
  if (a.status === "expired") throw new SpillError("practice.expired", "this practice SPILL has expired");
  if (a.status !== "offered") throw new SpillError("practice.wrong_state", "cannot accept now");
  // The decision deadline binds (WF-4), as it does for a live offer; the worker's next run
  // closes the attempt.
  if (a.decision_due_at && at > new Date(a.decision_due_at)) {
    throw new SpillError("practice.expired", "this practice SPILL has expired");
  }
  await requireAgreed(db, a.person_id);
  const due = addHours(at, a.response_hours);
  const row = (await db.query(`UPDATE practice_attempts SET status = 'accepted', accepted_at = $2, response_due_at = $3, version = version + 1, updated_at = NOW() WHERE id = $1 RETURNING *`, [a.id, at, due])).rows[0];
  const p = (await db.query(`SELECT * FROM people WHERE id = $1`, [a.person_id])).rows[0];
  await enqueue(db, { kind: "practice_accepted", dedupeKey: `practice_accepted:${a.id}`, practiceAttemptId: a.id, isTest: p.account_kind === "fixture",
    recipient: { kind: "person", ref: a.person_id }, replyToken: a.reply_token,
    vars: { first_name: firstName(p), practice_id: a.practice_id, response_due_local: formatLocal(due), practice_link: `${(await siteOrigin(db))}/portal/#/practice/${a.id}` } });
  await syncTouch(db, "practice_report", a.id);
  return { attempt: row };
}

export async function decline(db, actor, { attemptId }) {
  const a = await ownAttempt(db, actor, attemptId);
  if (a.status === "declined") return { attempt: a };
  if (a.status !== "offered") throw new SpillError("practice.wrong_state", "cannot decline now");
  await db.query(`UPDATE practice_attempts SET status = 'declined', declined_at = NOW(), version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await syncTouch(db, "practice_report", a.id);
  await syncTouch(db, "membership_report", a.person_id);
}

export async function saveDraft(db, actor, { attemptId, body, revision }) {
  const a = await ownAttempt(db, actor, attemptId);
  if (!["accepted", "revision_requested"].includes(a.status)) throw new SpillError("practice.wrong_state", "not accepting drafts");
  // The draft's revision travels with the save (WF-26), exactly as a live response draft's does:
  // a save based on an older revision refuses, instead of silently overwriting the newer text.
  if (revision !== undefined && revision !== null) {
    const cur = (await db.query(`SELECT revision FROM practice_drafts WHERE attempt_id = $1`, [a.id])).rows[0];
    if (Number(revision) !== (cur ? Number(cur.revision) : 0)) {
      throw new SpillError("version.conflict", "this draft changed since you loaded it — reload before saving over it", { status: 409 });
    }
  }
  return (await db.query(
    `INSERT INTO practice_drafts (attempt_id, body) VALUES ($1,$2) ON CONFLICT (attempt_id) DO UPDATE SET body = EXCLUDED.body, revision = practice_drafts.revision + 1, updated_at = NOW()
     RETURNING revision, updated_at`, [a.id, String(body ?? "").slice(0, MAX_BODY)])).rows[0];
}

export async function submit(db, { attemptId, actorId, body, source = "portal", inboundId = null, at = new Date() }) {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a) throw new SpillError("not_found", "practice not found", { status: 404 });
  if (a.person_id !== actorId) throw new SpillError("practice.not_yours", "not yours", { status: 403 });
  if (!["accepted", "revision_requested"].includes(a.status)) throw new SpillError("practice.wrong_state", "not accepting a response");
  // The response window binds (WF-4), as it does for a live assignment; a revision keeps the
  // original deadline by decision, so only a first response can expire the attempt.
  if (a.status === "accepted" && a.response_due_at && at > new Date(a.response_due_at)) {
    throw new SpillError("practice.expired", "the response deadline has passed");
  }
  if (source === "portal") { await requireAgreed(db, a.person_id); }
  const text = String(body ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) throw new SpillError("response.empty", "empty");
  if (text.length > MAX_BODY) throw new SpillError("response.too_long", "too long");
  const v = Number((await db.query(`SELECT COALESCE(MAX(version),0) AS v FROM practice_responses WHERE attempt_id = $1`, [a.id])).rows[0].v) + 1;
  const row = (await db.query(`INSERT INTO practice_responses (attempt_id, version, body, source, inbound_id, submitted_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [a.id, v, text, source, inboundId, at])).rows[0];
  await db.query(`UPDATE practice_attempts SET status = 'submitted', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await db.query(`DELETE FROM practice_drafts WHERE attempt_id = $1`, [a.id]);
  await db.query(`UPDATE outbound_messages SET status = 'suppressed', suppressed_reason = 'practice response submitted', render_spec = render_spec - 'sealed' - 'data', updated_at = NOW() WHERE practice_attempt_id = $1 AND kind = 'practice_response_reminder' AND status = 'queued'`, [a.id]);
  await syncTouch(db, "practice_report", a.id);
  return row;
}

/* DEADLINE ENFORCEMENT (WF-4): a practice offer unanswered at its decision deadline, or an
 * accepted practice SPILL with no response at its response deadline, expires — the same rule
 * as live work (assignments.mjs › expireAssignment). The trainee falls back to Ready
 * (readiness.mjs › stageFrom), so a coordinator can send a fresh practice SPILL. */
export async function expireAttempt(db, attemptId, at = new Date()) {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a) return null;
  const offerDue = a.status === "offered" && a.decision_due_at && at > new Date(a.decision_due_at);
  const responseDue = a.status === "accepted" && a.response_due_at && at > new Date(a.response_due_at);
  if (!offerDue && !responseDue) return null;
  await db.query(`UPDATE practice_attempts SET status = 'expired', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
  await suppressWhere(db, `practice_attempt_id = $1 AND kind IN ('practice_decision_reminder','practice_response_reminder')`, [a.id], offerDue ? "practice offer expired" : "practice response deadline passed");
  await syncTouch(db, "practice_report", a.id);
  await syncTouch(db, "membership_report", a.person_id);
  return { ...a, status: "expired" };
}

/* ---------- coordinator review: feedback is drafted, previewed, then approved for delivery ---------- */

/* Feedback belongs to the attempt's assigned reviewer (WF-29): anyone else is refused. Taking
 * the review over is its own recorded act (takeOverReview), never a silent side effect. */
async function requireReviewer(db, actor, a) {
  if (a.reviewer_id !== actor.personId) {
    throw new SpillError("practice.not_reviewer", "only the assigned reviewer can do this — take over the review to make it yours");
  }
}

export async function takeOverReview(db, actor, { attemptId }) {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a) throw new SpillError("not_found", "practice not found", { status: 404 });
  if (a.reviewer_id === actor.personId) return a;
  await db.query(`UPDATE practice_attempts SET reviewer_id = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id, actor.personId]);
  await audit(db, { actorId: actor.personId, action: "practice.review_takeover", targetType: "practice", targetId: a.practice_id, details: { from: a.reviewer_id } });
  return { ...a, reviewer_id: actor.personId };
}

export async function draftFeedback(db, actor, { attemptId, decision, feedback }) {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a || a.status !== "submitted") throw new SpillError("practice.wrong_state", "no submitted response to review");
  await requireReviewer(db, actor, a);
  if (!["revise", "approve"].includes(decision)) throw new SpillError("request.invalid", "decision");
  const text = String(feedback || "").trim();
  if (decision === "revise" && !text) throw new SpillError("request.invalid", "revision feedback must be specific");
  const resp = (await db.query(`SELECT * FROM practice_responses WHERE attempt_id = $1 ORDER BY version DESC LIMIT 1`, [a.id])).rows[0];
  await db.query(`UPDATE practice_feedback SET status = 'discarded' WHERE attempt_id = $1 AND status = 'draft'`, [a.id]);
  return (await db.query(`INSERT INTO practice_feedback (attempt_id, response_id, decision, feedback, written_by) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [a.id, resp.id, decision, text.slice(0, 4000), actor.personId])).rows[0];
}

export async function previewFeedback(db, { feedbackId }) {
  const f = (await db.query(`SELECT f.*, a.practice_id, a.person_id, a.id AS attempt_id, a.reviewer_id FROM practice_feedback f JOIN practice_attempts a ON a.id = f.attempt_id WHERE f.id = $1`, [feedbackId])).rows[0];
  if (!f) throw new SpillError("not_found", "feedback not found");
  const p = (await db.query(`SELECT * FROM people WHERE id = $1`, [f.person_id])).rows[0];
  const r = (await db.query(`SELECT * FROM people WHERE id = $1`, [f.written_by])).rows[0];
  const [email, theme] = await Promise.all([head(db, "email"), head(db, "theme")]);
  const tpl = f.decision === "revise" ? "practice_feedback" : "practice_approved";
  const origin = await siteOrigin(db);
  return renderEmail({ templateKey: tpl, emailData: email.data, themeData: theme.data, origin, logoSrc: previewLogoSrc(),
    vars: { reference: "(assigned when sent)", first_name: firstName(p), practice_id: f.practice_id, practice_link: `${origin}/portal/#/practice/${f.attempt_id}`,
      portal_link: `${origin}/portal/`, reviewer_name: (r && (r.preferred_name || r.name)) || "" },
    data: { feedback: f.feedback } });
}

export async function approveFeedback(db, actor, { feedbackId }) {
  const f = (await db.query(`SELECT * FROM practice_feedback WHERE id = $1 FOR UPDATE`, [feedbackId])).rows[0];
  if (!f || f.status !== "draft") throw new SpillError("practice.wrong_state", "feedback is not a draft");
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [f.attempt_id])).rows[0];
  if (a.status !== "submitted") throw new SpillError("practice.wrong_state", "attempt changed");
  await requireReviewer(db, actor, a);
  const latest = (await db.query(`SELECT id FROM practice_responses WHERE attempt_id = $1 ORDER BY version DESC LIMIT 1`, [a.id])).rows[0];
  if (latest.id !== f.response_id) throw new SpillError("version.conflict", "a newer practice response arrived", { status: 409 });
  await db.query(`UPDATE practice_feedback SET status = 'approved_sent', approved_by = $2, approved_at = NOW() WHERE id = $1`, [f.id, actor.personId]);
  const p = (await db.query(`SELECT * FROM people WHERE id = $1`, [a.person_id])).rows[0];
  const r = (await db.query(`SELECT * FROM people WHERE id = $1`, [f.written_by])).rows[0];
  const origin = await siteOrigin(db);
  const vars = { first_name: firstName(p), practice_id: a.practice_id, practice_link: `${origin}/portal/#/practice/${a.id}`, portal_link: `${origin}/portal/`,
    reviewer_name: (r && (r.preferred_name || r.name)) || "" };
  if (f.decision === "revise") {
    await db.query(`UPDATE practice_attempts SET status = 'revision_requested', version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id]);
    await enqueue(db, { kind: "practice_feedback", dedupeKey: `practice_feedback:${f.id}`, practiceAttemptId: a.id, isTest: p.account_kind === "fixture", recipient: { kind: "person", ref: a.person_id },
      replyToken: a.reply_token, createdBy: actor.personId, vars, data: { feedback: f.feedback } });
  } else {
    await db.query(`UPDATE practice_attempts SET status = 'approved', approved_at = NOW(), approved_by = $2, version = version + 1, updated_at = NOW() WHERE id = $1`, [a.id, actor.personId]);
    await enqueue(db, { kind: "practice_approved", dedupeKey: `practice_approved:${a.id}`, practiceAttemptId: a.id, isTest: p.account_kind === "fixture", recipient: { kind: "person", ref: a.person_id },
      replyToken: a.reply_token, createdBy: actor.personId, vars, data: { feedback: f.feedback } });
  }
  await audit(db, { actorId: actor.personId, action: `practice.${f.decision}`, targetType: "practice", targetId: a.practice_id });
  await syncTouch(db, "practice_report", a.id);
  await syncTouch(db, "membership_report", a.person_id);
  await syncTouch(db, "supporter_report", a.person_id);
}

export async function recommendPractice(db, actor, { attemptId, items }) {
  const list = [];
  for (const it of (items || []).slice(0, 10)) {
    const r = await publishedResource(db, String(it.resourceId || ""), { requireFresh: true });
    list.push({ resourceId: r.id, revision: r.revision, note: String(it.note || "").slice(0, 400) });
  }
  // Reviewer-side, not the trainee's own page (WF-25): the caller is whoever holds
  // practice.review, so the ownership check ownAttempt applied was the wrong gate — it refused
  // every legitimate caller. The trainee-side checks live review runs apply instead: the
  // trainee is on the live status list and the agreement is on file.
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [attemptId])).rows[0];
  if (!a) throw new SpillError("not_found", "practice not found", { status: 404 });
  const trainee = (await db.query(`SELECT removed_from_spill FROM people WHERE id = $1`, [a.person_id])).rows[0];
  if (!trainee || trainee.removed_from_spill) throw new SpillError("practice.not_ready", "trainee is not on the live status list");
  await requireAgreed(db, a.person_id);
  const v = Number((await db.query(`SELECT COALESCE(MAX(version),0) AS v FROM recommendation_sets WHERE practice_attempt_id = $1`, [a.id])).rows[0].v) + 1;
  return (await db.query(`INSERT INTO recommendation_sets (practice_attempt_id, version, items, created_by) VALUES ($1,$2,$3,$4) RETURNING *`,
    [a.id, v, JSON.stringify(list), actor.personId])).rows[0];
}

/* ---------- mail hooks ---------- */

hooks.preSend.practice_assignment = async (db, msg) => {
  const a = (await db.query(`SELECT status FROM practice_attempts WHERE id = $1`, [msg.practice_attempt_id])).rows[0];
  if (!a) return { suppress: "attempt missing" };
  if (a.status !== "queued") return { suppress: "this practice SPILL is no longer open" };
  return null;
};

hooks.dispatchVars.practice_assignment = async (db, msg, claimedAt) => {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [msg.practice_attempt_id])).rows[0];
  const policy = await policyById(db, a.policy_id);
  let hours = a.response_hours;
  if (!hours) {
    const w = selectWindow(policy, claimedAt, await windowMode(db, claimedAt));
    hours = w.hours;
    await db.query(`UPDATE practice_attempts SET response_hours = $2, window_kind = $3, window_selected_at = $4 WHERE id = $1`, [a.id, w.hours, w.kind, claimedAt]);
  }
  return { decision_due_local: formatLocal(decisionDueAt(claimedAt, a.decision_hours, policy)), response_window_hours: String(hours), response_deadline_instructions: deadlineInstructions(hours) };
};

hooks.onSent.practice_assignment = async (db, msg, { claimedAt }) => {
  const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1 FOR UPDATE`, [msg.practice_attempt_id])).rows[0];
  if (!a || a.status !== "queued") return;
  await db.query(`UPDATE practice_attempts SET status = 'offered', offer_sent_at = $2, decision_due_at = $3, version = version + 1, updated_at = NOW() WHERE id = $1`,
    [a.id, claimedAt, decisionDueAt(claimedAt, a.decision_hours, await policyById(db, a.policy_id))]);
  await syncTouch(db, "practice_report", a.id);
  await syncTouch(db, "membership_report", a.person_id);
};

hooks.onFailed.practice_assignment = async (db, msg) => {
  await db.query(`UPDATE practice_attempts SET status = 'dispatch_failed', updated_at = NOW() WHERE id = $1 AND status = 'queued'`, [msg.practice_attempt_id]);
  await syncTouch(db, "practice_report", msg.practice_attempt_id);
};

for (const kind of ["practice_decision_reminder", "practice_response_reminder", "practice_feedback", "practice_accepted"]) {
  hooks.preSend[kind] = async (db, msg) => {
    const a = (await db.query(`SELECT * FROM practice_attempts WHERE id = $1`, [msg.practice_attempt_id])).rows[0];
    if (!a) return { suppress: "attempt missing" };
    const due = msg.render_spec && msg.render_spec.data && msg.render_spec.data.dueIso;
    if (kind === "practice_decision_reminder" && (a.status !== "offered" || (due && new Date(a.decision_due_at).toISOString() !== due))) return { suppress: "decision already made" };
    if (kind === "practice_response_reminder" && (!["accepted", "revision_requested"].includes(a.status) || (due && new Date(a.response_due_at).toISOString() !== due))) return { suppress: "response already submitted" };
    if (kind === "practice_feedback" && a.status !== "revision_requested") return { suppress: "no longer awaiting revision" };
    if (a.status === "cancelled") return { suppress: "attempt cancelled" };
    return null;
  };
}

export { renderMessage };
