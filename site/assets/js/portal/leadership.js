/* Leadership review of flagged SPILLs: consult UHS advisors first, optionally reveal the submitter's
 * address (a separate, recorded action), optionally open the Student of Concern form (a link only —
 * nothing is transmitted), then record a disposition. A flagged SPILL never returns to supporters. */

import { call } from "../lib/api.js";
import { formatDay } from "/shared/time.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { page, showError, errorPopup, notice, badge, table, confirmDialog, section, field, when, whenBrief, whenShort, sinceAction, h, clear, t, md, announce, cornerNote, denied, stickerIcon, stackable } from "./ui.js";
import { act, btn, label, messageBox, statusRegion, toLocalInput, fromLocalInput, claimPress, checkinSection } from "./coordinator.js";
import { tabsMore } from "./menus.js";

export const routes = [
  { pattern: /^\/leadership$/, render: renderList, live: ["cases"] },
  { pattern: /^\/leadership\/log$/, render: renderLog },
  { pattern: /^\/leadership\/concerns$/, render: renderConcerns },
  { pattern: /^\/leadership\/rights$/, render: renderRights },
  { pattern: /^\/leadership\/([0-9a-f-]{36})$/, render: renderCase },
];

const EXT = { target: "_blank", rel: "noopener noreferrer" };

/* The way back to the list: the portal's back-link pill, the same component the sign-in
 * pages use for their way back (base.css, .back-link) — a pill with the round back-arrow
 * medallion, not a bare text link (the owner, 3 December 2026). */
const backToList = (label) => h("a", { class: "back-link", href: "#/leadership" }, h("span", { class: "back-link-icon", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, label));

/* The Leadership section's places as tabs: this list, the Escalation Log and Confidential
 * Concerns (menus.js › tabsMore). */
const leadTabs = (active) => tabsMore({ label: t("lead.tabs"), active, tabs: [
  { id: "review", label: t("lead.list.heading"), href: "#/leadership" },
  { id: "log", label: t("lead.log.heading"), href: "#/leadership/log" },
  { id: "concerns", label: t("lead.concerns.link"), href: "#/leadership/concerns" },
  { id: "rights", label: t("lead.rights.link"), href: "#/leadership/rights" },
]});

/* The section's enclosed panel (portal.css › .lead-panel): the panel-cream ground, border
 * and quiet shadow of the sealed family the concern form carries, holding one of the
 * section's list surfaces — the review table, the log table, or the concerns inbox. A
 * wrapper only: it changes no words and no behaviour. */
const leadPanel = (...children) => h("div", { class: "lead-panel" }, ...children);

async function renderList(ctx) {
  if (!ctx.can("leadership.read")) return denied();
  const r = await call("lead.list");
  const tbl = table([
    { label: t("lead.col.spill"), sort: (x) => x.spill_id, cell: (x) => h("span", { class: "cluster" }, h("a", { href: `#/leadership/${x.id}` }, x.spill_id), " ", x.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("lead.col.flagged"), sort: (x) => x.flagged_at, cell: (x) => h("span", {}, whenBrief(x.flagged_at), h("br"), h("span", { class: "muted small" }, x.flagged_by_name || "")) },
    { label: t("lead.col.urgency"), sort: (x) => (x.urgency ? t(`coord.screen.urgency.${x.urgency}`) : ""), cell: (x) => (x.urgency ? t(`coord.screen.urgency.${x.urgency}`) : "") },
    { label: t("lead.col.reviewer"), sort: (x) => x.reviewer_name || "", cell: (x) => x.reviewer_name || h("span", { class: "muted" }, t("lead.case.unassigned")) },
    { label: t("lead.col.consult"), sort: (x) => x.consult_status || "", cell: (x) => badge("consult", x.consult_status) },
    { label: t("lead.col.soc"), sort: (x) => x.soc_status || "", cell: (x) => badge("soc", x.soc_status) },
    { label: t("lead.col.state"), sort: (x) => x.last_action_at || "", cell: (x) => (x.closed_at ? h("span", {}, badge("case", "closed_flagged"), h("br"), h("span", { class: "small muted" }, x.disposition || ""), sinceAction(x.last_action_at))
      : h("span", {}, badge("case", "flagged"), sinceAction(x.last_action_at))) },
    /* Every row carries its way in as a blue button, not the SPILL ID link alone (the
     * owner, 6 December 2026, the missing-buttons audit). The button opens the same review
     * the ID opens; its words are Today's words for this exact work. */
    { label: t("lead.col.actions"), cell: (x) => h("a", { class: "btn btn-primary btn-small", href: `#/leadership/${x.id}` }, t("portal.work.lead.review.action")) },
  ], r.reviews || [], { caption: t("lead.list.heading"), empty: t("lead.list.empty"), big: true });
  stackable(tbl);
  /* The section's three places sit in one tab strip straight under the title — the portal's
   * pattern for a page's sibling places (menus.js › tabsMore, as Practice and Membership use
   * it), put first among the page's children so the strip ends the band. It replaces the pill
   * row that floated above the table (the owner, 3 December 2026: "try a better visual org").
   * Both destinations show to everyone who reaches this page, exactly as the pill row did;
   * the two sibling pages keep their back-link pill. */
  /* The list itself sits in the section's enclosed panel: the gravest material in the
   * portal stood on the bare page background, and the panel gives the section the sealed
   * family treatment the concern form carries, at a quieter weight (design-distinctiveness
   * audit, candidate 4; the owner, 4 December 2026). Structure only — the table, its words
   * and its empty state are unchanged. */
  page(t("lead.list.heading"), leadTabs("review"), leadPanel(tbl));
}

/* The de-identified escalation log (gap G13): days, urgency, topic, statuses and timing only. The
 * server sends nothing else (leadership.mjs › escalationLog) and this screen asks for nothing else:
 * no SPILL id, no case link, no names, no text — and no exact times, which the review screens show
 * beside a case. The topic arrives as its key; the words below are the key's own, spaced out. */
function spanText(mins) {
  if (mins === null || mins === undefined) return "";
  if (mins < 60) return t("lead.log.span.min", { n: String(mins) });
  if (mins < 60 * 24) return t("lead.log.span.hour", { n: String(Math.round(mins / 60)) });
  return t("lead.log.span.day", { n: String(Math.round(mins / 60 / 24)) });
}

const topicText = (key) => { if (!key) return ""; const s = key.replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };

async function renderLog(ctx) {
  if (!ctx.can("leadership.read")) return denied();
  const r = await call("lead.log");
  const tbl = table([
    { label: t("lead.col.flagged"), sort: (x) => x.flaggedDay, cell: (x) => h("span", { class: "cluster" }, formatDay(x.flaggedDay), " ", x.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("lead.col.urgency"), sort: (x) => (x.urgency ? t(`coord.screen.urgency.${x.urgency}`) : ""), cell: (x) => (x.urgency ? t(`coord.screen.urgency.${x.urgency}`) : "") },
    { label: t("lead.log.col.topic"), sort: (x) => topicText(x.topicKey), cell: (x) => topicText(x.topicKey) },
    { label: t("lead.log.col.toFlag"), sort: (x) => x.timeToFlagMinutes, cell: (x) => spanText(x.timeToFlagMinutes) },
    { label: t("lead.col.consult"), sort: (x) => x.consultStatus || "", cell: (x) => h("span", {}, badge("consult", x.consultStatus), x.consultDay ? h("br") : null, x.consultDay ? h("span", { class: "small muted" }, formatDay(x.consultDay)) : null) },
    { label: t("lead.col.soc"), sort: (x) => x.socStatus || "", cell: (x) => badge("soc", x.socStatus) },
    { label: t("lead.log.col.outcome"), sort: (x) => x.closedDay || "", cell: (x) => (x.closedDay ? h("span", {}, t("lead.log.closed"), x.dispositionRecorded ? h("br") : null, x.dispositionRecorded ? h("span", { class: "small muted" }, t("lead.log.disposition")) : null) : t("lead.log.open")) },
    { label: t("lead.log.col.toClose"), sort: (x) => x.timeToCloseMinutes, cell: (x) => spanText(x.timeToCloseMinutes) },
  ], r.entries || [], { caption: t("lead.log.heading"), empty: t("lead.log.empty"), big: true });
  stackable(tbl);
  /* The log is the same section's other list, so it takes the same enclosed panel; the
   * scope line stands inside the panel at its head (containers rest, 4 December 2026). */
  page(t("lead.log.heading"), backToList(t("lead.log.back")), leadPanel(h("div", { class: "muted", html: md("lead.log.help") }), tbl));
}

/* Confidential concerns (domain/concerns.mjs): filed under Appendix G.6 by any Student Supporter
 * or Coordinator, read here and nowhere else — this screen asks for concern.list and the server
 * refuses every other capability set before it answers. An anonymous filing arrives with no
 * filer and shows as one word; there is no identity here to show. Marking a concern handled is
 * reviewed before it lands: the press opens the full concern with a confirm step, and only the
 * confirm records the handling — who and when, on the concern itself. */
async function renderConcerns(ctx) {
  if (!ctx.can("concern.read")) return denied();
  const r = await call("concern.list");
  const said = h("div", { "aria-live": "polite" });
  const rows = r.concerns || [];
  const list = rows.length ? h("ol", { class: "versions questions" }, rows.map((c) => {
    let mark = null;
    if (c.status === "open" && ctx.can("concern.act")) {
      mark = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("lead.concerns.markHandled"));
      mark.addEventListener("click", async () => {
        /* The review step: the full concern, exactly as the list shows it, with what marking it
         * handled does. Only the confirm press calls concern.handle; no reason is asked — the
         * record of a handling is who handled it and when, written by the action itself. */
        const ok = await confirmDialog({
          title: () => t("lead.concerns.reviewTitle"),
          body: () => [
            h("p", { class: "cluster small" },
              h("span", { class: "badge badge-warn" }, t("lead.concerns.open")),
              " ", h("span", {}, t(`concern.about.${c.about}`)),
              " ", c.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
              " ", h("span", { class: "muted" }, t("lead.concerns.filed", { at: when(c.filedAt) }))),
            h("div", { class: "prewrap", "data-data": "" }, c.description),
            h("p", { class: "small muted" },
              c.anonymous ? t("lead.concerns.anonymous")
                : `${t("lead.concerns.filedBy", { name: c.filedBy ? c.filedBy.name : "" })} · ${c.followUp ? t("lead.concerns.followUp") : t("lead.concerns.noFollowUp")}`),
            h("p", {}, t("lead.concerns.reviewBody")),
          ],
          confirmLabel: () => t("lead.concerns.markHandled"),
        });
        if (!ok) return;
        mark.disabled = true;
        mark.textContent = t("portal.working");
        try { await call("concern.handle", { concernId: c.id, version: c.version }); announce(t("lead.concerns.handled")); await renderConcerns(ctx); }
        catch (e) { mark.disabled = false; mark.textContent = t("lead.concerns.markHandled"); showError(e, said); }
      });
    }
    /* Each concern is a sealed row: a lock medallion straddles its top edge — the seal the
     * concern form's panel carries, at a row's weight (portal.css › .concern-seal). The
     * row's words, its badges and its Mark Handled press are exactly as they were. */
    return h("li", { class: "question concern-row" },
      h("span", { class: "concern-seal", "aria-hidden": "true", html: iconSvg("lock", { size: 15, strokeWidth: 2.2 }) }),
      h("p", { class: "cluster small" },
        c.status === "open" ? h("span", { class: "badge badge-warn" }, t("lead.concerns.open")) : h("span", { class: "badge badge-ok" }, t("lead.concerns.handled")),
        " ", h("span", {}, t(`concern.about.${c.about}`)),
        " ", c.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
        " ", h("span", { class: "muted" }, t("lead.concerns.filed", { at: when(c.filedAt) }))),
      h("div", { class: "prewrap", "data-data": "" }, c.description),
      h("p", { class: "small muted" },
        c.anonymous ? t("lead.concerns.anonymous")
          : `${t("lead.concerns.filedBy", { name: c.filedBy ? c.filedBy.name : "" })} · ${c.followUp ? t("lead.concerns.followUp") : t("lead.concerns.noFollowUp")}`),
      c.status !== "open" && c.handledAt ? h("p", { class: "small muted" }, t("lead.concerns.handledBy", { name: c.handledBy || "", at: when(c.handledAt) })) : null,
      mark ? h("div", { class: "btn-row" }, mark) : null);
  })) : h("p", { class: "muted" }, t("lead.concerns.empty"));
  page(t("lead.concerns.heading"), backToList(t("lead.concerns.back")), said, leadPanel(list));
}

/* Submitter rights requests (domain/rights.mjs): filed from the unadvertised page a
 * submitter reaches by an emailed link, read here and nowhere else — this screen asks for
 * rights.list and the server refuses every other capability set before it answers. Each
 * request shows the address it was verified under: the handlers answer at it, and a
 * deletion is run against it. Marking a request handled is reviewed before it lands, as
 * a concern is: the press opens the full request with a confirm step, and only the
 * confirm records the handling — who and when, on the request itself. No reason is asked.
 *
 * The automation (domain/rights-jobs.mjs) works each request and this screen shows its
 * state in the design's words — Received, Working, Done, or Needs a Person. Where a
 * notice needs a person's own words, the editor stands on the request itself: the facts
 * the job recorded, a field for the words, and Save Draft / Send Notice on one line.
 * Sending is reviewed before it lands, like the handling. A failed job offers Run Again.
 * On opening this screen, one pop-up names the first waiting notice (at most once per
 * handler per request per sign-in); the Today item is the lasting record. */
const BLOCKER_KEYS = {
  workflow_open: "purge.blocker.open",
  sent_not_closed: "purge.blocker.notClosed",
  leadership_open: "purge.blocker.review",
  mail_pending: "purge.blocker.mail",
  escalated_excluded: "purge.blocker.escalated",
};
const blockerText = (b) => (BLOCKER_KEYS[b] ? t(BLOCKER_KEYS[b]) : b);
const noticePrompted = new Set();

function rightsState(q) {
  if (!q.job) return q.status === "open" ? "received" : "done";
  if (["queued", "running", "verifying"].includes(q.job.state)) return "working";
  if (q.job.state === "complete") return "done";
  return "needs";
}

async function renderRights(ctx) {
  if (!ctx.can("rights.read")) return denied();
  const r = await call("rights.list");
  const said = h("div", { "aria-live": "polite" });
  const rows = r.requests || [];
  const canAct = ctx.can("rights.act");
  const list = rows.length ? h("ol", { class: "versions questions" }, rows.map((q) => {
    const state = rightsState(q);
    let mark = null;
    if (q.status === "open" && canAct && q.job?.state !== "notice_pending") {
      mark = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("lead.rights.markHandled"));
      mark.addEventListener("click", async () => {
        const ok = await confirmDialog({
          title: () => t("lead.rights.reviewTitle"),
          body: () => [
            h("p", { class: "cluster small" },
              h("span", { class: "badge badge-warn" }, t("lead.rights.open")),
              " ", h("span", {}, t(`lead.rights.kind.${q.kind}`)),
              " ", q.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
              " ", h("span", { class: "muted" }, t("lead.rights.filed", { at: when(q.filedAt) }))),
            h("div", { class: "prewrap", "data-data": "" }, q.body || ""),
            h("p", { class: "small muted" }, t("lead.rights.address", { email: q.email || "" })),
            h("p", {}, t("lead.rights.reviewBody")),
          ],
          confirmLabel: () => t("lead.rights.markHandled"),
        });
        if (!ok) return;
        mark.disabled = true;
        mark.textContent = t("portal.working");
        try { await call("rights.handle", { requestId: q.id, version: q.version }); announce(t("lead.rights.handled")); await renderRights(ctx); }
        catch (e) { mark.disabled = false; mark.textContent = t("lead.rights.markHandled"); showError(e, said); }
      });
    }
    let rerun = null;
    if (q.job?.state === "failed" && canAct) {
      rerun = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("lead.rights.rerun"));
      rerun.addEventListener("click", async () => {
        rerun.disabled = true;
        try { await call("rights.rerun", { requestId: q.id }); announce(t("lead.rights.rerunDone")); await renderRights(ctx); }
        catch (e) { rerun.disabled = false; showError(e, said); }
      });
    }
    const stateBadge = {
      received: h("span", { class: "badge" }, t("lead.rights.state.received")),
      working: h("span", { class: "badge badge-accent" }, t("lead.rights.state.working")),
      done: h("span", { class: "badge badge-ok" }, t("lead.rights.state.done")),
      needs: h("span", { class: "badge badge-warn" }, t("lead.rights.state.needs")),
    }[state];
    const jobLines = [];
    if (q.job) {
      if (q.job.caseCount != null) jobLines.push(h("p", { class: "small muted" }, t("lead.rights.cases", { count: q.job.caseCount })));
      if (q.job.deletedCount != null && q.job.state === "complete") jobLines.push(h("p", { class: "small muted" }, t("lead.rights.deleted", { count: q.job.deletedCount })));
      if (q.job.deadlineAt && state !== "done") jobLines.push(h("p", { class: "small muted" }, t("lead.rights.deadline", { at: when(q.job.deadlineAt) })));
      for (const held of q.job.held || []) {
        jobLines.push(h("p", { class: "small" }, t("lead.rights.heldLine", { spill: held.spillId, reasons: held.blockers.map(blockerText).join("; ") })));
      }
      if (q.job.state === "failed") {
        const step = q.job.noticeFacts?.step || "work";
        jobLines.push(h("p", { class: "small" }, t("lead.rights.failedStep", { step: t(`lead.rights.step.${step}`) })));
      }
    }
    return h("li", { class: "question concern-row" },
      h("span", { class: "concern-seal", "aria-hidden": "true", html: iconSvg("lock", { size: 15, strokeWidth: 2.2 }) }),
      h("p", { class: "cluster small" },
        q.status === "open" ? h("span", { class: "badge badge-warn" }, t("lead.rights.open")) : h("span", { class: "badge badge-ok" }, t("lead.rights.handled")),
        " ", stateBadge,
        " ", h("span", {}, t(`lead.rights.kind.${q.kind}`)),
        " ", q.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
        " ", h("span", { class: "muted" }, t("lead.rights.filed", { at: when(q.filedAt) }))),
      q.body != null
        ? [h("div", { class: "prewrap", "data-data": "" }, q.body),
           h("p", { class: "small muted" }, t("lead.rights.address", { email: q.email || "" }))]
        : h("p", { class: "small muted" }, t("lead.rights.stripped")),
      ...jobLines,
      q.status !== "open" && q.handledAt ? h("p", { class: "small muted" }, t("lead.rights.handledBy", { name: q.handledBy || "", at: when(q.handledAt) })) : null,
      q.job?.state === "notice_pending" && canAct ? noticeEditor(ctx, q, said) : null,
      (mark || rerun) ? h("div", { class: "btn-row" }, mark, rerun) : null);
  })) : h("p", { class: "muted" }, t("lead.rights.empty"));
  page(t("lead.rights.heading"), backToList(t("lead.rights.back")), said, leadPanel(list));

  /* The pop-up (design §3.6, D-6): the first notice waiting on this screen, once per
   * handler per request per sign-in. It never appears without rights.act, and Later
   * leaves the Today item standing as the record. */
  if (canAct) {
    const waiting = rows.find((q) => q.job?.state === "notice_pending" && !noticePrompted.has(q.id));
    if (waiting) {
      noticePrompted.add(waiting.id);
      const go = await confirmDialog({
        title: () => t("lead.rights.popup.title"),
        body: () => t("lead.rights.popup.body", { kind: t(`lead.rights.kind.${waiting.kind}`), at: when(waiting.filedAt) }),
        confirmLabel: () => t("lead.rights.popup.write"),
        cancelLabel: () => t("lead.rights.popup.later"),
      });
      if (go) {
        const el = document.getElementById(`rights-notice-${waiting.id}`);
        if (el) { el.scrollIntoView({ block: "start" }); el.querySelector("textarea")?.focus({ preventScroll: true }); }
      }
    }
  }
}

/* The customised notice's editor, standing on its request: why a person's words are
 * needed, the facts the job recorded, the words field, and the two actions on one line.
 * The draft is the handler's until it is sent; the send is confirmed first, and the
 * words are not kept after sending (the audit log records who sent, never the text). */
function noticeEditor(ctx, q, said) {
  const notice = { reason: q.job.noticeReason, facts: q.job.noticeFacts || {} };
  const facts = [];
  if (notice.facts.deleted != null) facts.push(h("li", {}, t("lead.rights.notice.factsDeleted", { count: notice.facts.deleted })));
  if (notice.facts.held) facts.push(h("li", {}, t("lead.rights.notice.factsHeld", { count: notice.facts.held })));
  if (notice.facts.attached != null) facts.push(h("li", {}, t("lead.rights.notice.factsAttached", { count: notice.facts.attached })));
  if (notice.reason === "judgement" && !notice.facts.attached) facts.push(h("li", {}, t("lead.rights.notice.factsNone")));
  if (notice.facts.step) facts.push(h("li", {}, t("lead.rights.notice.factsStep", { step: t(`lead.rights.step.${notice.facts.step}`) })));
  for (const held of q.job.held || []) {
    facts.push(h("li", {}, t("lead.rights.heldLine", { spill: held.spillId, reasons: held.blockers.map(blockerText).join("; ") })));
  }
  const words = h("textarea", { id: `rights-notice-words-${q.id}`, rows: 6, maxlength: 4000 }, q.job.noticeDraft || "");
  const saveBtn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("lead.rights.notice.save"));
  const sendBtn = h("button", { type: "button", class: "btn btn-primary btn-small btn-push" }, t("lead.rights.notice.send"));
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    try { await call("rights.noticeDraft", { requestId: q.id, words: words.value }); announce(t("lead.rights.notice.saved")); }
    catch (e) { showError(e, said); }
    finally { saveBtn.disabled = false; }
  });
  sendBtn.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: () => t("lead.rights.notice.confirmTitle"),
      body: () => [
        h("div", { class: "prewrap", "data-data": "" }, words.value),
        h("p", {}, t("lead.rights.notice.confirmBody")),
      ],
      confirmLabel: () => t("lead.rights.notice.send"),
    });
    if (!ok) return;
    sendBtn.disabled = true;
    try {
      await call("rights.noticeDraft", { requestId: q.id, words: words.value });
      await call("rights.noticeSend", { requestId: q.id });
      announce(t("lead.rights.notice.sent"));
      await renderRights(ctx);
    } catch (e) { sendBtn.disabled = false; showError(e, said); }
  });
  return h("div", { class: "notice-editor", id: `rights-notice-${q.id}` },
    h("h3", {}, t("lead.rights.notice.heading")),
    h("p", { class: "small" }, t(`lead.rights.notice.why.${notice.reason || "judgement"}`)),
    facts.length ? h("ul", { class: "small" }, ...facts) : null,
    h("div", { class: "field" }, h("label", { for: `rights-notice-words-${q.id}` }, t("lead.rights.notice.wordsLabel")), words),
    h("div", { class: "btn-row" }, saveBtn, sendBtn));
}

async function renderCase(ctx, [id], params, flash = null) {
  if (!ctx.can("leadership.read")) return denied();
  const d = await call("lead.case", { caseId: id });
  const rv = d.review;
  // The review's version moves when the Student of Concern link is opened; keep it current here so
  // the next action is not refused as stale.
  const state = { version: rv.version };
  const refreshVersion = async () => { try { const x = await call("lead.case", { caseId: id }); state.version = x.review.version; } catch { /* the next action will report it */ } };
  const reload = (msg) => renderCase(ctx, [id], params, { msg });
  const onConflict = (e) => reload(null).then(() => showError(e));
  const closed = !!rv.closed_at;
  const canAct = ctx.can("leadership.act") && !closed;
  // Claim first (claims.mjs): an open review's steps are recorded only by its reviewer. Until it's yours, they
  // can be read but not changed, and Assign to Me glows.
  const mine = rv.assigned_reviewer === ctx.me.person.id;
  const locked = !closed && !mine;
  /* The case page's claim answer, with this page's words (ui.js › cornerNote): a press
   * on a control greyed by the lock below floats the same note in the corner, carrying the same
   * words as the Assigned Reviewer card's note (lead.claim.first / lead.claim.other), so the two
   * never disagree. It only speaks for the controls — Assign to Me itself is pressed on the card.
   * Shown only to someone who can press it (canAct), as the card's note is. */
  const assignHint = () => cornerNote(t("lead.claim.pressAssign"),
    rv.reviewer_name
      ? t("lead.claim.other", { name: rv.reviewer_name, assign: t("lead.case.assignMe") })
      : t("lead.claim.first", { assign: t("lead.case.assignMe") }));
  const lock = (...body) => {
    if (!locked) return h("div", {}, ...body);
    const fs = h("fieldset", { class: "claim-lock", disabled: true, "aria-describedby": canAct ? "claim-note" : null }, h("legend", { class: "visually-hidden" }, t("lead.claim.locked", { assign: t("lead.case.assignMe") })), ...body);
    if (canAct) fs.addEventListener("click", (e) => { if (claimPress(fs, e)) assignHint(); });
    return fs;
  };
  const top = statusRegion();

  const parts = [top];
  parts.push(h("div", { class: "alert alert-crisis lead-urgent", role: "note" },
    h("a", { href: d.links.urgentHelp, ...EXT, class: "btn btn-accent" }, t("lead.urgent")), " ", h("span", { class: "small" }, t("lead.urgentNote"))));

  parts.push(section(t("lead.case.summary"),
    h("p", { class: "cluster" }, badge("case", d.case.status), " ", d.case.urgency ? h("span", { class: "badge badge-warn" }, t(`coord.screen.urgency.${d.case.urgency}`)) : null, " ",
      d.case.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
      h("span", {}, t("coord.case.received", { at: when(d.case.receivedAt) }))),
    h("p", {}, t("lead.case.flaggedBy", { name: rv.flagged_by_name || "", at: when(rv.flagged_at) })),
    ...(rv.flag_reason ? [h("h3", {}, t("lead.case.reason")), h("div", { class: "prewrap" }, rv.flag_reason)] : []),
    h("div", { class: "alert alert-info", html: md("lead.disposition.final") })));

  parts.push(section(t("lead.case.message"), messageBox(d.message)));

  /* submitter email — hidden until a reviewer asks */
  if (ctx.can("leadership.reveal")) {
    const out = h("div", { "aria-live": "polite" });
    const reveal = btn(t("lead.reveal.button"), async () => {
      const ok = await confirmDialog({ title: () => t("lead.reveal.button"), body: () => t("lead.reveal.confirm"), confirmLabel: () => t("lead.reveal.button") });
      if (!ok) return;
      const r = await act(reveal, () => call("lead.reveal", { caseId: id }), { where: out });
      if (!r) return;
      reveal.hidden = true;
      clear(out).appendChild(h("p", { class: "identity-address" }, h("span", { class: "visually-hidden" }, t("coord.identity.label")), h("code", { class: "selectable" }, r.address), " ",
        btn(t("coord.identity.hide"), () => { clear(out); reveal.hidden = false; reveal.focus(); }, "secondary", { class: "btn btn-secondary btn-small" })));
      announce(t("lead.reveal.recorded"));
    }, "secondary", { class: "btn btn-secondary btn-small" });
    const body = d.identity === "purged" ? h("p", { class: "badge badge-warn" }, t("coord.identity.purged")) : lock(h("div", { class: "btn-row" }, reveal), out);
    parts.push(section(t("lead.step.reveal"), h("div", { class: "muted", html: md("lead.reveal.help") }), body));
  }


  /* reviewer */
  const reviewerBox = h("div", {});
  reviewerBox.appendChild(h("p", {}, rv.reviewer_name ? t("lead.case.reviewerIs", { name: rv.reviewer_name }) : t("lead.case.unassigned")));
  if (locked && canAct) reviewerBox.appendChild(h("p", { class: "claim-note sticker", id: "claim-note", role: "note" }, stickerIcon("lock"),
    rv.reviewer_name ? t("lead.claim.other", { name: rv.reviewer_name, assign: t("lead.case.assignMe") }) : t("lead.claim.first", { assign: t("lead.case.assignMe") })));
  if (canAct) {
    const where = statusRegion();
    const me = btn(t("lead.case.assignMe"), async () => {
      if (rv.assigned_reviewer && !mine) {
        const ok = await confirmDialog({ title: () => t("lead.claim.takeTitle"), body: () => t("lead.claim.takeBody", { name: rv.reviewer_name || "" }), confirmLabel: () => t("lead.claim.takeConfirm") });
        if (!ok) return;
      }
      await act(me, () => call("lead.assign", { caseId: id, version: state.version }), { where, onConflict, done: () => reload(t("portal.saved")) });
    }, mine ? "secondary" : "primary");
    if (mine) me.hidden = true;
    if (locked) me.classList.add("btn-glow");
    const other = btn(t("lead.case.assignOther"), async () => {
      const r = await act(other, () => call("lead.reviewers"), { where });
      if (!r) return;
      const sel = h("select", { id: "lr-person" }, r.people.map((p) => h("option", { value: p.id, selected: p.id === rv.assigned_reviewer }, p.name)));
      const ok = await confirmDialog({ title: () => t("lead.case.assignOther"), body: field(sel.id, t("lead.case.reviewer"), sel), confirmLabel: () => t("portal.confirm") });
      if (!ok) return;
      await act(other, () => call("lead.assign", { caseId: id, version: state.version, personId: sel.value }), { where, onConflict, done: () => reload(t("portal.saved")) });
    }, "secondary");
    reviewerBox.append(h("div", { class: "btn-row" }, me, other), where);
  }
  parts.push(section(t("lead.case.reviewer"), reviewerBox));

  /* step 1 — consult UHS advisors */
  const advisors = (d.advisors || []).length
    ? h("ul", { class: "advisor-list" }, d.advisors.map((a) => h("li", {}, h("strong", {}, a.name), " — ", h("span", { class: "selectable" }, a.contact))))
    : h("p", { class: "muted" }, t("lead.consult.none"));
  const consultParts = [    h("h3", {}, t("lead.consult.contacts")), advisors,
    h("p", {}, t("lead.consult.current"), " ", badge("consult", rv.consult_status), rv.consult_at ? h("span", { class: "small muted" }, ` ${when(rv.consult_at)}`) : null)];
  if (rv.consult_contact || rv.consult_outcome) consultParts.push(h("div", { class: "card card-quiet small" }, rv.consult_contact ? h("p", {}, h("strong", {}, t("lead.consult.contact")), " ", rv.consult_contact) : null, rv.consult_outcome ? h("div", { class: "prewrap" }, rv.consult_outcome) : null));
  if (canAct) {
    const where = statusRegion();
    const status = h("select", {}, ["in_progress", "completed", "not_needed"].map((s) => h("option", { value: s, selected: rv.consult_status === s }, t(`status.consult.${s}`))));
    const at = h("input", { type: "datetime-local", value: toLocalInput(rv.consult_at) });
    const contact = h("input", { type: "text", maxlength: 200, value: rv.consult_contact || "" });
    const outcome = h("textarea", { rows: 4, maxlength: 4000 }, rv.consult_outcome || "");
    const save = btn(t("lead.consult.save"), () => act(save, () => call("lead.consult", { caseId: id, version: state.version, status: status.value, at: fromLocalInput(at.value) || undefined, contact: contact.value, outcome: outcome.value }),
      { where, onConflict, done: () => reload(t("portal.saved")) }));
    consultParts.push(lock(h("form", { class: "consult-form", onsubmit: (e) => e.preventDefault() },
      field("lc-status", t("lead.consult.status"), status),
      field("lc-at", t("lead.consult.at"), at, t("lead.consult.atHelp")),
      field("lc-contact", t("lead.consult.contact"), contact),
      field("lc-outcome", t("lead.consult.outcome"), outcome, t("lead.consult.outcomeHelp")),
      h("div", { class: "btn-row btn-row-end" }, save), where)));
  }
  parts.push(section(t("lead.step.consult"), ...consultParts));

  /* step 2 — Student of Concern (link only). One organised bar, as the Offer step adopted: the
   * status row carries the guidance link at its right end, and one action row under it holds the
   * Open link first with the two record buttons grouped after it. */
  const socParts = [md("lead.soc.help") ? h("div", { class: "muted", html: md("lead.soc.help") }) : null,
    h("div", { class: "soc-status-row" },
      h("span", {}, t("lead.soc.current"), " ", badge("soc", rv.soc_status), rv.soc_recorded_by_name ? h("span", { class: "small muted" }, ` ${t("lead.soc.recordedBy", { name: rv.soc_recorded_by_name, at: when(rv.soc_recorded_at) })}`) : null),
      h("a", { href: d.links.socGuidance, ...EXT }, t("lead.soc.guidance")))];
  if (rv.soc_note) socParts.push(h("div", { class: "card card-quiet small prewrap" }, rv.soc_note));
  const open = h("a", { href: d.links.socForm, ...EXT, class: "btn btn-secondary", onclick: () => {
    // Informational only and never blocking: the link opens whatever this call does.
    if (canAct && mine) call("lead.socOpened", { caseId: id }).then(refreshVersion).catch(() => {});
  } }, t("lead.soc.open"));
  const socActions = [open];
  if (canAct) {
    const where = statusRegion();
    const record = (status, labelKey) => {
      const b = btn(t(labelKey), async () => {
        const note = await confirmDialog({ title: () => t(labelKey), body: () => t(status === "submitted_confirmed" ? "lead.soc.confirmBody" : "lead.soc.notNeededBody"), input: { label: () => t("lead.soc.note"), multiline: true, required: false }, confirmLabel: () => t(labelKey) });
        if (note === null) return;
        await act(b, () => call("lead.soc", { caseId: id, version: state.version, status, note: typeof note === "string" ? note : "" }), { where, onConflict, done: () => reload(t("portal.saved")) });
      }, "secondary");
      return b;
    };
    socActions.push(lock(h("div", { class: "btn-row" }, record("submitted_confirmed", "lead.soc.confirm"), record("not_needed", "lead.soc.notNeeded")), where));
  }
  socParts.push(h("div", { class: "btn-row" }, ...socActions));
  parts.push(section(t("lead.step.soc"), ...socParts));

  /* step 3 — disposition */
  const dispParts = [];
  if (closed) {
    dispParts.push(h("p", {}, t("lead.disposition.closedBy", { name: rv.closed_by_name || "", at: when(rv.closed_at) })),
      h("p", {}, h("strong", {}, t("lead.disposition.label")), " ", rv.disposition || ""),
      rv.disposition_note ? h("div", { class: "card card-quiet prewrap small" }, rv.disposition_note) : null);
  } else if (canAct) {
    const where = statusRegion();
    const disposition = h("input", { type: "text", maxlength: 200 });
    const note = h("textarea", { rows: 4, maxlength: 4000 });
    const close = btn(t("lead.disposition.close"), async () => {
      if (!disposition.value.trim()) {
        disposition.setAttribute("aria-invalid", "true");
        disposition.focus();
        errorPopup(t("lead.disposition.required"));
        return;
      }
      const ok = await confirmDialog({ title: () => t("lead.disposition.close"), body: () => h("div", { html: md("lead.disposition.final") }), confirmLabel: () => t("lead.disposition.close"), danger: true });
      if (!ok) return;
      await act(close, () => call("lead.close", { caseId: id, version: state.version, disposition: disposition.value, note: note.value }), { where, onConflict, done: () => reload(t("lead.disposition.closed")) });
    }, "danger");
    dispParts.push(lock(field("ld-disp", t("lead.disposition.label"), disposition, t("lead.disposition.help"), { required: true }), field("ld-note", t("lead.disposition.note"), note), h("div", { class: "btn-row btn-row-end" }, close), where));
  } else {
    dispParts.push(h("p", { class: "muted" }, t("lead.disposition.open")));
  }
  parts.push(section(t("lead.step.disposition"), ...dispParts));

  /* Supporter check-ins raised when this review closed the SPILL (coordinator.js ›
   * checkinSection); empty until the review closes, and for SPILLs on other topics. */
  parts.push(checkinSection(ctx, d, reload, { onConflict }));

  /* context: mail received after the flag, responses received before it, history */
  if ((d.triage || []).length) {
    parts.push(section(t("lead.case.mail"), h("ul", { class: "versions" }, d.triage.map((x) => h("li", {},
      h("p", { class: "cluster small" }, h("strong", {}, label("coord.triage.kind", x.kind)), " ", whenShort(x.created_at)), h("div", { class: "prewrap small" }, x.body))))));
  }
  if ((d.responses || []).length) {
    parts.push(section(t("lead.case.responses"), h("p", { class: "small muted" }, t("lead.case.responsesNote")),
      h("ul", { class: "versions" }, d.responses.map((r) => h("li", {}, h("p", { class: "cluster small" }, h("strong", {}, r.assignment_id || t("lead.case.coordinatorResponse")), " ", h("span", { class: "badge" }, t("coord.review.version", { n: String(r.version) })), " ", label("coord.source", r.source), " ", r.assignment_id ? null : h("span", { class: "muted" }, r.submitted_by_name), " ", whenShort(r.submitted_at)),
        h("div", { class: "prewrap small" }, r.body))))));
  }
  parts.push(h("details", { class: "card history" }, h("summary", {}, h("h2", { class: "inline-heading" }, t("coord.history.heading"))),
    h("ol", { class: "history-list" }, (d.history || []).map((e) => h("li", {}, h("span", { class: "muted small" }, whenShort(e.at)), " · ", h("strong", {}, label("coord.event", e.event)), " · ", h("span", { class: "small" }, e.actor || ""))))));

  page(t("lead.case.title", { spill_id: d.case.spillId }), ...parts);
  if (flash && flash.msg) top.appendChild(notice(flash.msg));
}
