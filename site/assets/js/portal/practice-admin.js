/* Practice SPILL administration: send (or confirm a workbook request), and review practice responses
 * with feedback that is drafted, previewed and approved before it reaches the trainee. A send is a
 * command with a stable id minted when the form opens, so a retry or double press executes once.
 * Review and Send are one page with two tabs (the owner, 11 October 2026: "Practice review and send practice can be
 * combined into one"); each tab shows only to those who can use it. */

import { call } from "../lib/api.js";
import { page, showError, errorPopup, notice, badge, table, confirmDialog, section, emailFrame, field, when, whenBrief, whenShort, sinceAction, h, clear, t, md, reasonText, announce, denied, emptyNote, stackable } from "./ui.js";
import { tabsMore } from "./menus.js";
import { countBadge } from "./shell.js";
import { act, btn, label, messageBox, statusRegion } from "./coordinator.js";
import { emailReceipts } from "./receipts.js";

export const routes = [
  { pattern: /^\/practice-send$/, render: renderSend, caps: ["practice.send"] },
  { pattern: /^\/practice-send\/confirm\/([A-Za-z0-9-]{8,80})$/, render: renderConfirm, caps: ["practice.send"] },
  { pattern: /^\/practice-review$/, render: renderReviewQueue, live: ["practice"], caps: ["practice.review"] },
  { pattern: /^\/practice-review\/([0-9a-f-]{36})$/, render: renderAttempt, caps: ["practice.review"] },
];

/* Review · Send, for whoever can do both, each with how many are waiting: responses to review, trainees to send one to. */
function practiceTabs(ctx, active) {
  const tabs = [["review", "practice.review", "#/practice-review", "practiceReview"], ["send", "practice.send", "#/practice-send", "practiceSend"]].filter(([, cap]) => ctx.can(cap));
  if (tabs.length < 2) return null;
  return tabsMore({ label: t("coord.practice.tabsLabel"), active, tabs: tabs.map(([id, , href, count]) => ({ id, href, label: [t(`coord.practice.tab.${id}`), countBadge(count)] })) });
}

const newCommandId = () => (crypto.randomUUID ? crypto.randomUUID() : `cmd-${Date.now()}-${Math.random().toString(16).slice(2)}`);

function previewBlock(r) {
  // Trainees picked who are no longer ready are named here (WF-28), not discovered when the
  // send refuses: the send will not run until they are unticked.
  const ineligible = (r.ineligible || []).length
    ? h("div", { class: "alert alert-warn", role: "note" },
        h("p", {}, h("strong", {}, t("coord.practice.send.ineligibleHeading"))),
        h("ul", {}, r.ineligible.map((p) => h("li", {}, `${p.name} — `, h("span", { class: "muted" }, p.email)))))
    : null;
  if (!r.email) return h("div", { class: "practice-preview" }, ineligible);
  return h("div", { class: "practice-preview" }, ineligible,
    h("h3", {}, t("coord.practice.send.recipients")),
    h("ul", {}, (r.recipients || []).map((p) => h("li", {}, `${p.name} — `, h("span", { class: "muted" }, p.email)))),
    h("p", { class: "small" }, h("strong", {}, t("coord.package.subject")), " ", r.email.subject),
    emailFrame(r.email.html, { title: t("coord.practice.send.preview"), height: 640 }),
    h("details", {}, h("summary", {}, t("coord.package.textVersion")), h("pre", { class: "prewrap small" }, r.email.text)));
}

function resultBlock(r) {
  const list = (r.attempts || []).map((a) => h("li", {}, h("strong", {}, a.practiceId), " · ", label("status.outbound", a.outboundStatus)));
  return h("div", { class: "alert alert-success", role: "status" },
    h("p", {}, r.status === "duplicate" ? t("coord.practice.send.duplicate") : t("coord.practice.send.done", { count: String((r.attempts || []).length) })),
    list.length ? h("ul", {}, list) : null);
}

/* ---------------------------------------------------------------- send */

async function renderSend(ctx, _m, params = new URLSearchParams()) {
  if (!ctx.can("practice.send")) return denied();
  const o = await call("practice.options");
  const commandId = newCommandId();   // one id for this form; every retry reuses it
  const where = statusRegion();
  const out = h("div", { class: "practice-out", "aria-live": "polite" });

  const boxes = new Map();
  const trainees = o.readyTrainees.length
    ? h("fieldset", {}, h("legend", {}, t("coord.practice.send.trainees")),
      ...o.readyTrainees.map((p) => {
        // ?person=: the trainee whose Send a Practice SPILL was pressed on Membership › Onboarding, ticked already.
        const cb = h("input", { type: "checkbox", id: `tr-${p.personRef}`, checked: p.personRef === params.get("person") || undefined });
        boxes.set(p.personRef, cb);
        return h("label", { class: "check", for: cb.id }, cb, h("span", {}, p.name, " ", h("span", { class: "muted small" }, p.email), p.isTest ? [" ", h("span", { class: "badge badge-accent" }, t("coord.test"))] : null));
      }))
    : emptyNote(t("coord.practice.send.noneReady"), { icon: "users" });
  const scenario = h("select", {}, o.scenarios.map((s) => h("option", { value: s.versionId, selected: s.versionId === o.currentScenarioVersionId }, t("coord.practice.send.scenarioOption", { title: s.title, version: String(s.version) }))));
  const reviewer = h("select", {}, h("option", { value: "" }, t("coord.screen.choose")), o.reviewers.map((r) => h("option", { value: r.personRef, selected: r.personRef === (o.defaultReviewerRef || ctx.me.person.id) }, r.name)));
  const policy = h("select", {}, o.policies.map((p) => h("option", { value: p.versionId, selected: p.versionId === o.currentPolicyVersionId },
    t("coord.practice.send.policyOption", { label: p.label, decision: String(p.decisionHours), standard: String(p.standardHours), overnight: String(p.overnightHours), finals: String(p.finalsHours) }))));

  const payload = () => ({ personRefs: [...boxes.entries()].filter(([, cb]) => cb.checked).map(([k]) => k), scenarioVersionId: scenario.value, reviewerRef: reviewer.value, policyVersionId: policy.value });
  const ready = (p) => {
    // No reviewer picked is complete when a default reviewer is set (WF-14): the server applies it.
    if (!p.personRefs.length || !p.scenarioVersionId || (!p.reviewerRef && !o.defaultReviewerRef) || !p.policyVersionId) {
      errorPopup(t("coord.practice.send.incomplete"));
      return false;
    }
    return true;
  };

  const preview = btn(t("coord.practice.send.preview"), async () => {
    const p = payload();
    if (!ready(p)) return;
    clear(where);
    const r = await act(preview, () => call("practice.preview", p), { where });
    if (r) { clear(out).appendChild(previewBlock(r)); announce(t("coord.package.previewReady")); }
  }, "secondary");
  const send = btn(t("coord.practice.send.send"), async () => {
    const p = payload();
    if (!ready(p)) return;
    const ok = await confirmDialog({ title: () => t("coord.practice.send.send"), body: () => t("coord.practice.send.confirm", { count: String(p.personRefs.length) }), confirmLabel: () => t("coord.practice.send.send") });
    if (!ok) return;
    clear(where);
    await act(send, () => call("practice.send", { commandId, ...p }), {
      where, done: (r) => { clear(out).appendChild(resultBlock(r)); send.disabled = true; preview.disabled = true; announce(t("coord.practice.send.done", { count: String((r.attempts || []).length) })); },
    });
  });

  page(t("coord.practice.adminHeading"), practiceTabs(ctx, "send"),
    h("div", { html: md("coord.practice.send.help") }),
    section(t("coord.practice.send.choose"), trainees,
      field("ps-scenario", t("coord.practice.send.scenario"), scenario),
      field("ps-reviewer", t("coord.practice.send.reviewer"), reviewer),
      field("ps-policy", t("coord.practice.send.policy"), policy, t("coord.practice.send.policyHelp")),
      h("div", { class: "btn-row btn-row-end" }, preview, send), where),
    out);
}

/* A send that began in the Administration workbook but could not prove who pressed the button. */
async function renderConfirm(ctx, [commandId]) {
  if (!ctx.can("practice.send")) return denied();
  const r = await call("practice.pending", { commandId });
  const where = statusRegion();
  const out = h("div", { "aria-live": "polite" });
  const cmd = r.command;
  const parts = [h("div", { html: md("coord.practice.confirm.body") }),
    h("p", { class: "small muted" }, t("coord.practice.confirm.meta", { created: whenBrief(cmd.createdAt), expires: whenBrief(cmd.expiresAt) }))];
  if (cmd.confirmedAt) {
    parts.push(h("div", { class: "alert alert-info", role: "status" }, t("coord.practice.confirm.already", { at: when(cmd.confirmedAt) })));
    if (cmd.result) parts.push(resultBlock({ ...cmd.result, status: "duplicate" }));
  } else {
    if (r.preview) parts.push(previewBlock(r.preview));
    const confirm = btn(t("coord.practice.confirm.button"), async () => {
      const ok = await confirmDialog({ title: () => t("coord.practice.confirm.button"), body: () => t("coord.practice.confirm.confirm"), confirmLabel: () => t("coord.practice.send.send") });
      if (!ok) return;
      await act(confirm, () => call("practice.confirmPending", { commandId }), { where, done: (res) => { clear(out).appendChild(resultBlock(res)); confirm.disabled = true; } });
    });
    parts.push(h("div", { class: "btn-row btn-row-end" }, confirm));
  }
  parts.push(where, out);
  page(t("coord.practice.confirm.heading"), ...parts);
}

/* ---------------------------------------------------------------- review */

/* What waits for review first; when nothing does, a plain "nothing to review" and the way to send one (the owner,
 * 19 October 2026: "Have a clear marker that No Practice SPILLS to review and a call to action to send a spill"). Practice
 * SPILLs that are out with a trainee follow under their own heading; ones not sent yet (queued, or whose send
 * failed) follow under "Waiting" (the owner, 24 November 2026: "In Progress and Waiting"). */
async function renderReviewQueue(ctx) {
  if (!ctx.can("practice.review")) return denied();
  const r = await call("practice.reviewQueue");
  const cols = [
    { label: t("coord.practice.col.id"), sort: (a) => a.practice_id, cell: (a) => h("a", { href: `#/practice-review/${a.id}` }, a.practice_id) },
    { label: t("coord.practice.col.trainee"), sort: (a) => a.name, cell: (a) => h("span", { class: "cluster" }, a.name, " ", a.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("coord.practice.col.scenario"), sort: (a) => a.title, cell: (a) => a.title },
    { label: t("coord.practice.col.status"), sort: (a) => a.status, cell: (a) => h("span", {}, badge("practice", a.status), sinceAction(a.updated_at)) },
    { label: t("coord.practice.col.reviewer"), sort: (a) => a.reviewer_name || "", cell: (a) => a.reviewer_name || "" },
    { label: t("coord.practice.col.due"), sort: (a) => a.response_due_at || "", cell: (a) => (a.response_due_at ? whenShort(a.response_due_at) : "") },
    /* Every row carries its way in as a blue button, not the Practice ID link alone (the owner,
     * 6 December 2026: "For practice there needs to be blue buttons with action items"). The button
     * opens the same attempt page the ID opens; its word follows the stage — a submitted response
     * is there to be reviewed, everything else is there to be opened and worked. */
    { label: t("coord.practice.col.actions"), cell: (a) => h("a", { class: "btn btn-primary btn-small", href: `#/practice-review/${a.id}` }, t(a.status === "submitted" ? "coord.practice.act.review" : "coord.practice.act.open")) },
  ];
  const all = r.attempts || [];
  const waiting = all.filter((a) => a.status === "submitted");
  const notSent = all.filter((a) => a.status === "queued" || a.status === "dispatch_failed");
  const out = all.filter((a) => a.status !== "submitted" && a.status !== "queued" && a.status !== "dispatch_failed");
  const send = ctx.can("practice.send")
    ? h("a", { class: "btn btn-primary", href: "#/practice-send" }, t("coord.practice.sendCta"), countBadge("practiceSend")) : null;
  page(t("coord.practice.adminHeading"), practiceTabs(ctx, "review"),
    waiting.length
      ? section(t("coord.practice.toReview", { count: String(waiting.length) }), stackable(table(cols, waiting, { caption: t("coord.practice.toReview", { count: String(waiting.length) }) })))
      : emptyNote(t("coord.practice.noneToReview"), { icon: "check", action: send }),
    out.length ? section(t("coord.practice.outNow", { count: String(out.length) }), stackable(table(cols, out, { caption: t("coord.practice.outNow", { count: String(out.length) }) }))) : null,
    notSent.length ? section(t("coord.practice.waiting", { count: String(notSent.length) }), stackable(table(cols, notSent, { caption: t("coord.practice.waiting", { count: String(notSent.length) }) }))) : null);
}

/* The delivery section (resend / send a new attempt), shared by the review page and the
 * sender's delivery-only view below: its controls are practice.send's, whoever is looking. */
function practiceDeliverySection(ctx, a, outbound, reload, refreshOutbound) {
  const failed = (outbound || []).some((m) => m.kind === "practice_assignment" && m.status === "failed");
  const actions = h("div", { class: "btn-row" });
  const where = statusRegion();
  if (failed && ctx.can("practice.send")) {
    const resend = btn(t("coord.practice.resend"), () => act(resend, () => call("practice.resend", { attemptId: a.id }), { where, done: () => reload(t("errors.sent_to_queue")) }), "secondary");
    actions.appendChild(resend);
  }
  if (["declined", "cancelled", "dispatch_failed"].includes(a.status) && ctx.can("practice.send")) {
    const commandId = newCommandId();
    const reassign = btn(t("coord.practice.reassign"), async () => {
      const ok = await confirmDialog({ title: () => t("coord.practice.reassign"), body: () => t("coord.practice.reassignConfirm"), confirmLabel: () => t("coord.practice.reassign") });
      if (!ok) return;
      await act(reassign, () => call("practice.reassign", { attemptId: a.id, commandId }), { where, done: (res) => { const n = res.attempts && res.attempts[0]; if (n) ctx.navigate(`/practice-review/${n.attemptId}`); else reload(t("portal.saved")); } });
    }, "secondary");
    actions.appendChild(reassign);
  }
  return section(t("coord.practice.delivery"),
    emailReceipts(outbound || [], { recipient: () => a.name || "", refresh: refreshOutbound, rounds: true }), actions, where);
}

/* A practice.send holder without practice.review (WF-13): the attempt page used to refuse them
 * outright, so a Membership sender whose practice email failed had nowhere to resend it from.
 * They get the overview and the delivery section — no scenario, responses or feedback. */
async function renderAttemptDelivery(ctx, id, flash = null) {
  const r = await call("practice.attemptDelivery", { id });
  const a = r.attempt;
  const reload = (msg) => renderAttemptDelivery(ctx, id, { msg });
  const top = statusRegion();
  page(t("practice.detail.heading", { practice_id: a.practiceId }), top,
    section(t("coord.practice.overview"),
      h("p", { class: "cluster" }, badge("practice", a.status), " ", h("span", {}, a.name), " ", h("span", { class: "muted" }, a.title))),
    practiceDeliverySection(ctx, a, r.outbound, reload, async () => (await call("practice.attemptDelivery", { id })).outbound));
  if (flash && flash.msg) top.appendChild(notice(flash.msg));
}

async function renderAttempt(ctx, [id], params, flash = null) {
  if (!ctx.can("practice.review") && !ctx.can("practice.send")) return denied();
  if (!ctx.can("practice.review")) return renderAttemptDelivery(ctx, id, flash);
  const r = await call("practice.attempt", { id });
  const a = r.attempt;
  const reload = (msg) => renderAttempt(ctx, [id], params, { msg });
  const top = statusRegion();
  const parts = [top,
    section(t("coord.practice.overview"),
      h("p", { class: "cluster" }, badge("practice", a.status), " ", h("span", {}, a.name), " ", h("span", { class: "muted" }, a.title), " ",
        a.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null),
      h("p", { class: "small" }, t("practice.reviewer", { name: a.reviewerName || "" })),
      a.status === "offered" && a.decisionDueAt ? h("p", { class: "small" }, t("coord.practice.decisionDue", { at: whenBrief(a.decisionDueAt) })) : null,
      a.responseDueAt ? h("p", { class: "small" }, t("coord.practice.responseDue", { at: whenBrief(a.responseDueAt) })) : null),
    section(t("coord.practice.scenario"), h("p", { class: "small muted" }, t("practice.detail.note")), messageBox(r.scenario)),
  ];

  const versions = (r.versions || []).map((v) => h("li", {}, h("p", { class: "cluster small" }, h("strong", {}, t("coord.review.version", { n: String(v.version) })), " ", label("coord.source", v.source), " ", whenShort(v.submitted_at)),
    h("div", { class: "prewrap" }, v.body)));
  parts.push(section(t("coord.practice.responses"), versions.length ? h("ul", { class: "versions" }, versions) : h("p", { class: "muted" }, t("coord.practice.noResponse")),
    (r.recommendations || []).length ? h("div", {}, h("p", { class: "small" }, h("strong", {}, t("coord.review.recommended"))),
      h("ul", { class: "small" }, r.recommendations.map((x) => h("li", {}, (x.resource && x.resource.name) || x.resourceId, x.note ? h("span", { class: "muted" }, ` — ${x.note}`) : null)))) : null));

  if ((r.feedback || []).length) {
    parts.push(section(t("coord.practice.feedbackHistory"), h("ul", { class: "versions" }, r.feedback.map((f) => h("li", {},
      h("p", { class: "cluster small" }, h("strong", {}, label("coord.practice.decision", f.decision)), " ", h("span", {}, label("coord.practice.feedbackStatus", f.status)), " ",
        h("span", { class: "muted" }, f.written_by), " ", whenShort(f.approved_at || f.created_at)),
      h("div", { class: "prewrap small" }, f.feedback))))));
  }

  if (a.status === "submitted") parts.push(reviewForm(ctx, r, reload));

  parts.push(practiceDeliverySection(ctx, a, r.outbound, reload, async () => (await call("practice.attempt", { id })).outbound));

  page(t("practice.detail.heading", { practice_id: a.practiceId }), ...parts);
  if (flash && flash.msg) top.appendChild(notice(flash.msg));
}

function reviewForm(ctx, r, reload) {
  const a = r.attempt;
  const where = statusRegion();
  // Feedback is the assigned reviewer's (WF-29): anyone else gets an explicit take-over,
  // which the server records — never a silent write into their name.
  if (a.reviewerId && a.reviewerId !== ctx.me.person.id) {
    const take = btn(t("coord.practice.takeOver"), async () => {
      const ok = await confirmDialog({ title: () => t("coord.practice.takeOver"), body: () => t("coord.practice.takeOverConfirm"), confirmLabel: () => t("coord.practice.takeOver") });
      if (!ok) return;
      await act(take, () => call("practice.feedback.takeover", { attemptId: a.id }), { where, done: () => reload(t("coord.practice.tookOver")) });
    }, "secondary");
    return section(t("coord.practice.reviewHeading"),
      h("div", { class: "btn-row" }, take), where);
  }
  const out = h("div", { class: "feedback-preview", "aria-live": "polite" });
  // One line where the buttons sit, shown when an edit takes a preview away: Approve going
  // quiet on its own left the reviewer to guess why (the workflow review, 3 December 2026).
  const repreview = h("p", { class: "small", hidden: true }, t("coord.practice.repreview"));
  let previewed = false;
  const decision = h("select", { id: "pr-decision" },
    h("option", { value: "revise" }, label("coord.practice.decision", "revise")),
    h("option", { value: "approve" }, label("coord.practice.decision", "approve")));
  const feedback = h("textarea", { id: "pr-feedback", rows: 6, maxlength: 4000 });
  let feedbackId = null;

  const approveBtn = btn(t("coord.practice.approveFeedback"), async () => {
    if (!feedbackId) return;
    const isRevise = decision.value === "revise";
    const ok = await confirmDialog({ title: () => isRevise ? t("coord.practice.sendRevision") : t("coord.practice.approve"),
      body: () => isRevise ? t("coord.practice.sendRevisionConfirm") : t("coord.practice.approveConfirm"), confirmLabel: () => isRevise ? t("coord.practice.sendRevision") : t("coord.practice.approve") });
    if (!ok) return;
    await act(approveBtn, () => call("practice.feedback.approve", { feedbackId }), { where, done: () => reload(isRevise ? t("coord.practice.revisionSent") : t("coord.practice.approvedMsg")) });
  }, "primary", { disabled: true });
  const unpreview = () => {
    feedbackId = null; approveBtn.disabled = true;
    if (previewed) { previewed = false; repreview.hidden = false; }
  };
  const sync = () => {
    approveBtn.textContent = decision.value === "revise" ? t("coord.practice.sendRevision") : t("coord.practice.approve");
    unpreview(); clear(out);
  };
  decision.addEventListener("change", sync);
  feedback.addEventListener("input", unpreview);

  const previewBtn = btn(t("coord.practice.preview"), async () => {
    if (decision.value === "revise" && !feedback.value.trim()) {
      feedback.setAttribute("aria-invalid", "true");
      feedback.focus();
      errorPopup(t("coord.practice.feedbackRequired"));
      return;
    }
    feedback.removeAttribute("aria-invalid");
    const d = await act(previewBtn, () => call("practice.feedback.draft", { attemptId: a.id, decision: decision.value, feedback: feedback.value }), { where });
    if (!d) return;
    const p = await act(previewBtn, () => call("practice.feedback.preview", { feedbackId: d.feedbackId }), { where });
    if (!p) return;
    feedbackId = d.feedbackId;
    approveBtn.disabled = false;
    previewed = true; repreview.hidden = true;
    clear(where);
    clear(out).append(h("p", { class: "small" }, h("strong", {}, t("coord.package.subject")), " ", p.email.subject), emailFrame(p.email.html, { title: t("coord.practice.preview"), height: 560 }));
    announce(t("coord.package.previewReady"));
  }, "secondary");
  sync();
  return section(t("coord.practice.reviewHeading"),
    h("div", { class: "muted", html: md("coord.practice.reviewHelp") }),
    field("pr-decision", t("coord.practice.decisionLabel"), decision),
    field("pr-feedback", t("coord.practice.feedback"), feedback, t("coord.practice.feedbackHelp")),
    h("div", { class: "btn-row btn-row-end" }, previewBtn, approveBtn), repreview, where, out);
}

export { showError };
