import { loadingState } from "../lib/loading.js";
/* Portal screens for the SPILL Response Coordinator: the case queue, one case from screening to final
 * delivery, and replies/exceptions triage. Every action is re-authorised and re-checked on the
 * server under row locks; this page only gathers the coordinator's decision and the version of
 * the record it was looking at, so a stale screen can never overwrite someone else's work. */

import { call, inSandbox } from "../lib/api.js";
import { emailReceipts, kindLabel } from "./receipts.js";
import { previewSend, showEmails } from "./mail-preview.js";
import { value } from "../lib/content.js";
import { page, showError, errorBox, errorPopup, notice, cornerNote, badge, table, listBar, confirmDialog, section, emailFrame, field, reqMark, needs, when, whenBrief, whenShort, whenDay, sinceAction, h, clear, t, md, statusLabel, reasonText, announce, stepper, helpTip, denied, stickerIcon, resourcePicker, revealPreview, stackable, openDialog, closeDialog } from "./ui.js";import { coachPrompt } from "./coach.js";
import { startTutorial } from "./help.js";
import { iconSvg } from "/shared/icons.mjs";
import { OUTSTANDING } from "/shared/assignments.mjs";
import { openTopicMapDialog } from "./topic-map-editor.js";
import { tabsMore } from "./menus.js";
import { countBadge, setQueueCounts, QUEUE_COUNT_KINDS } from "./shell.js";
import { popover } from "./popover.js";
import { scenarioGuidePill } from "./scenario-guide.js";
import { reminderLink, holdText } from "./reminders.js";
import { shadeEditor } from "../lib/highlight-editor.js";
import { autofillEditor } from "../lib/autofill-editor.js";
import { textDiff, overlayDiffMarks } from "/shared/diff.mjs";
import { lateBy } from "/shared/time.mjs";
import { allQuestions, answerText, DEFAULT_FORMS } from "/shared/forms.mjs";
import { remembered } from "./choices.js";

export const routes = [
  { pattern: /^\/queue$/, render: renderQueue, live: ["cases"] },
  { pattern: /^\/cases\/([0-9a-f-]{36})$/, render: renderCase },
  { pattern: /^\/triage$/, render: renderTriage },
];

/* ---------------------------------------------------------------- shared helpers (also used by
   practice-admin.js and leadership.js) */

/* An editable label for an internal identifier, falling back to a readable form of the id. */
export function label(prefix, id) {
  const k = `${prefix}.${id}`;
  return typeof value(k) === "string" ? t(k) : String(id || "").replace(/_/g, " ");
}

/* Run an action; on success call `done`, on failure show the error in `where` (and reload the page
 * data when the record changed underneath us, or moved to another stage). onError can deal with a
 * refusal itself (say, by marking the fields it names) by returning true. */
export async function act(btn, fn, { where, done, onConflict, onError } = {}) {
  const old = btn ? [...btn.childNodes] : null;
  if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working")); }
  try {
    const r = await fn();
    if (done) await done(r);
    return r;
  } catch (e) {
    if (e && ["version.conflict", "case.wrong_state", "claim.required", "claim.review_required"].includes(e.code) && onConflict) { await onConflict(e); return null; }
    if (onError && onError(e) === true) return null;
    showError(e, where || undefined);
    return null;
  } finally {
    if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); }
  }
}

/* Anything that emails someone shows the email first (mail-preview.js). Resolves true to go ahead; a
 * refusal (a stale version, a case that changed) is reported as act() would report it. */
async function previewFirst(btn, action, payload, previewOpts, { where, onConflict } = {}) {
  try { return await previewSend(action, payload, { btn, ...previewOpts }); }
  catch (e) {
    if (e && ["version.conflict", "case.wrong_state", "claim.required", "claim.review_required"].includes(e.code) && onConflict) { await onConflict(e); return false; }
    showError(e, where || undefined);
    return false;
  }
}

export function btn(text, onclick, kind = "primary", extra = {}) {
  return h("button", { type: "button", class: `btn btn-${kind}`, onclick, ...extra }, text);
}

/* The glyph a button carries beside its label — the Overview action row and the case-flow buttons
 * (Today, the screening step, the send path) share this one helper so the same action takes the same
 * glyph everywhere. The span, size and stroke are the portal's own button-glyph pattern
 * (work-ui.js > iconSpan); the glyph itself comes from the shared set (shared/icons.mjs). */
const rowIcon = (key) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(key, { size: 18, strokeWidth: 2.2 }) });

/* A smaller glyph for inside a table cell — a status pill, a time line — where the button size
 * rowIcon draws would crowd the words it leads. Same set, same span pattern. */
const cellIcon = (key) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(key, { size: 14, strokeWidth: 2.2 }) });

export function messageBox(text, cls) {
  return h("div", { class: cls ? `message-box ${cls}` : "message-box", tabindex: "0" }, text || "");
}

/* The screened text as one passage with its changes from the original marked in place
 * (shared/diff.mjs): words the original doesn't have take the "to" tint the content editor's
 * history paints new text with, words it no longer has stand struck through on the "from"
 * tint. Display only — the stored text never carries a mark. */
function diffBox(original, screened) {
  const box = h("div", { class: "message-box", tabindex: "0" });
  box.replaceChildren(...passageNodes(textDiff(original, screened)));
  return box;
}

function passageNodes(diff) {
  const nodes = [];
  for (const op of diff.ops) {
    if (op.type === "same") nodes.push(document.createTextNode(op.text));
    else nodes.push(h("mark", { class: op.type === "add" ? "diff-add" : "diff-del" }, op.text));
  }
  return nodes;
}

/* The original's own text with the words the screened text dropped struck through — the other
 * half of the change marks, drawn in the form's original panel while the coordinator edits. */
function removedNodes(diff) {
  const nodes = [];
  for (const op of diff.ops) {
    if (op.type === "add") continue;
    nodes.push(op.type === "del" ? h("mark", { class: "diff-del" }, op.text) : document.createTextNode(op.text));
  }
  return nodes;
}

export function statusRegion() {
  return h("div", { class: "status-region", "aria-live": "polite" });
}

/* datetime-local value (local wall time in this browser) for an instant, and back. */
export function toLocalInput(iso) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600 * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(v) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/* 1st, 2nd, 3rd, 4th… for the rank sentence in whyText. */
function ordinal(n) {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
}

/* The five facts behind the reason, one per line: the line's label, its sentence (the same
 * sentences whyText joins into the plain-text reason), and — on the two comfort lines — the
 * stored answer and score the colour and the percentage read. */
function whyLines(r) {
  const primaryAnswer = r.primary.response || "Not answered";
  const primary = primaryAnswer === "Not answered" ? t("coord.match.whyPrimaryNone") : t("coord.match.whyPrimary", { response: primaryAnswer });
  const secondaryAnswer = r.secondary ? r.secondary.response || "Not answered" : null;
  const secondary = !r.secondary ? t("coord.match.whyNoSecondary")
    : secondaryAnswer === "Not answered" ? t("coord.match.whySecondaryNone") : t("coord.match.whySecondary", { response: secondaryAnswer });
  const count = r.responsesThisYear ?? 0;
  const responses = count === 0 ? t("coord.match.whyResponsesNone") : count === 1 ? t("coord.match.whyResponsesOne") : t("coord.match.whyResponses", { count: String(count) });
  const d = r.daysSinceResponse;
  const days = d >= 31 ? t("coord.match.whyDaysCap") : d === 0 ? t("coord.match.whyDaysToday") : d === 1 ? t("coord.match.whyDaysOne") : t("coord.match.whyDays", { days: String(d ?? "") });
  const rank = t("coord.match.whyRank", { rank: r.rank == null ? "" : ordinal(r.rank) });
  return [
    { label: t("coord.match.whyLabelPrimary"), text: primary, answer: primaryAnswer, score: r.primary.score },
    { label: t("coord.match.whyLabelSecondary"), text: secondary, answer: secondaryAnswer, score: r.secondary ? r.secondary.score : null },
    { label: t("coord.match.whyLabelResponses"), text: responses },
    { label: t("coord.match.whyLabelLastResponse"), text: days },
    { label: t("coord.match.whyLabelRank"), text: rank },
  ];
}

/* Why a supporter was recommended, in the editable wording (the server keeps the facts).
 * One plain sentence per fact; the summary the server stores (assignments.mjs, reasonsFor) reads the same. */
export function whyText(r) {
  if (!r || !r.primary) return (r && r.summary) || "";
  const [primary, secondary, responses, days, rank] = whyLines(r).map((line) => line.text);
  const why = t("coord.match.why", { primary, secondary, responses, days, rank });
  return r.manual ? `${t("coord.match.whyManual")} ${why}` : why;
}

/* A comfort line's tone, in the portal's own badge tones: green for Very Comfortable, amber
 * for Somewhat Comfortable, red for Not Comfortable, quiet grey for no answer on file. The
 * score decides; the answer string only separates "Not Comfortable" (answered, score 0)
 * from "Not answered" (no answer, also 0). No secondary topic: no tone. */
function comfortTone(answer, score) {
  if (answer == null) return null;
  if (answer === "Not answered") return "none";
  const s = Number(score) || 0;
  return s >= 2 ? "ok" : s === 1 ? "part" : "bad";
}

/* The comfort percentage in the circle: the two topic scores against the best possible
 * (2 per topic), from the same facts at render. Display only — neither the stored summary
 * nor the reason sentences ever carry it. */
function comfortPct(r) {
  const p = Number(r.primary.score) || 0;
  return r.secondary ? Math.round(((p + (Number(r.secondary.score) || 0)) / 4) * 100) : Math.round((p / 2) * 100);
}

/* A comfort line's content: the answer coloured in its tone where the sentence carries it
 * at the front (the wording's own shape). A sentence an editor rewrote so the answer no
 * longer leads shows plain rather than coloured in the wrong place. */
function comfortNodes(line) {
  const tone = comfortTone(line.answer, line.score);
  if (!tone) return [line.text];
  const phrase = line.answer === "Not answered" ? "Has not answered" : line.answer;
  if (!line.text.startsWith(phrase)) return [line.text];
  return [h("span", { class: `why-val why-tone-${tone}` }, phrase), line.text.slice(phrase.length)];
}

/* The reason as it shows on screen (approved 25 November 2026): four of whyLines' labelled
 * lines in a quiet card, the comfort answers coloured, and the comfort percentage in a circle
 * at the right. The Rank line (last in whyLines) is left out here: the table's Rank column
 * already shows it (the owner, 25 November 2026). whyText keeps the rank sentence. The
 * sentences shown are whyText's, word for word; with no structured facts it falls back
 * to the stored summary as plain text, as whyText does. */
export function whyBlock(r) {
  if (!r || !r.primary) return h("span", {}, (r && r.summary) || "");
  const lines = whyLines(r).slice(0, -1).map((line) => h("div", {}, h("strong", {}, `${line.label}:`), " ", comfortNodes(line)));
  if (r.manual) lines.unshift(h("div", {}, t("coord.match.whyManual")));
  const pct = comfortPct(r);
  const tone = pct >= 75 ? "ok" : pct >= 40 ? "part" : "bad";
  return h("div", { class: "card card-quiet why-box" },
    h("div", { class: "why-lines" }, lines),
    h("div", { class: `why-score why-tone-${tone}`, role: "img", "aria-label": t("coord.match.whyScore", { pct: String(pct) }) }, `${pct}%`));
}

function caseStatusBadge(status, stage) {
  return status === "cleared" && stage && stage !== "cleared" ? badge("stage", stage) : badge("case", status);
}

const anchor = (id) => `cs-${id}`;

/* ---------------------------------------------------------------- queue */

/* The everyday views first; Sent & Closed and Junk wait behind ⋯ (the owner, 11 October 2026: "only have the super
 * necessary and frequent ones showed"), then the flask for a test SPILL, all in one row (menus.js › tabsMore). */
const TABS = ["screening", "active", "final", "overdue", "flagged", "done", "junk"];
const MORE_TABS = ["done", "junk"];

/* The find box's text, kept per tab across this page's live redraws, so a redraw never loses what was typed.
 * This page only: nothing is stored, and leaving the queue leaves it behind. */
const queueFind = {};

/* What a queue row says, for the find box to match against: its reference, its coordinator (or Not Assigned),
 * and the words its stage column shows — the stage badge once a SPILL is cleared, the status badge before
 * that (caseStatusBadge's own rule), plus a junk reason on the Junk view. Nothing a row does not show. */
function queueRowText(r) {
  const badgeText = r.status === "cleared" && r.stage && r.stage !== "cleared" ? statusLabel("stage", r.stage) : statusLabel("case", r.status);
  return [r.spill_id, r.coordinator || t("coord.queue.nobody"), badgeText,
    r.status === "junk" ? t(`coord.junk.reason.${r.junk_reason || "other"}`) : ""].join(" ").toLowerCase();
}

/* The Overdue cell's badge: how late the SPILL is, counted from the moment the server
 * says it first became late (overdue_since) — whole days, whole hours, or under an hour.
 * A row the server marks late without a moment keeps the plain marker. Blank when
 * nothing is late. */
function lateBadge(r) {
  if (!r.overdue) return "";
  const by = r.overdue_since ? lateBy(r.overdue_since) : null;
  const text = !by ? t("coord.review.late")
    : by.unit === "day" ? (by.amount === 1 ? t("coord.review.lateDay") : t("coord.review.lateDays", { n: String(by.amount) }))
    : by.unit === "hour" ? (by.amount === 1 ? t("coord.review.lateHour") : t("coord.review.lateHours", { n: String(by.amount) }))
    : t("coord.review.lateUnder");
  return h("span", { class: "badge badge-danger" }, text);
}

/* The queue row's button word: the word Today gives the same SPILL at the same stage
 * (work.mjs caseItems, off the shared CASE_STEP map in case-list.mjs), so the queue and
 * Today never name the same next step differently. A SPILL whose reply is on its way
 * reads View, as its Today card does; the rows with nothing owing on them — closed, junk,
 * and the flagged pair, which is leadership's to work — take Today's plain View for a
 * finished item (portal.work.view). */
const QUEUE_STAGE_ACTION = {
  needs_matches: "portal.work.case.offer.action",
  awaiting_dispatch: "portal.work.case.dispatch.action",
  awaiting_decisions: "portal.work.case.decisions.action",
  awaiting_responses: "portal.work.case.responses.action",
  awaiting_review: "portal.work.case.review.action",
  ready_to_compile: "portal.work.case.package.action",
  final_ready: "portal.work.case.approve.action",
};
function queueActionKey(r) {
  if (r.status === "awaiting_screening") return "portal.work.case.screen.action";
  if (r.status === "delivery_problem") return "portal.work.case.delivery.action";
  if (r.status === "package_approved" || r.status === "sending") return "portal.work.case.sending.action";
  if (r.status === "sent") return "portal.work.case.close.action";
  if (r.status === "cleared") return QUEUE_STAGE_ACTION[r.stage] || "portal.work.case.offer.action";
  return "portal.work.view";
}

async function renderQueue(ctx, _m, params) {
  if (!ctx.can("case.queue")) return denied();
  // The view is remembered (choices.js): an address that names one wins; one that names none
  // opens on the view last left chosen.
  const choices = remembered(ctx, "queue");
  const saved = params.get("tab") === null ? choices.get() : null;
  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : saved && TABS.includes(saved.tab) ? saved.tab : "screening";
  choices.set({ tab });
  const data = await call("coord.queue", { tab });
  const rows = data.cases || [];
  // Every tab's count, from the same reply (and the same server read) as the rows:
  // the badges below fill from these before the rail is drawn.
  setQueueCounts(data.counts);
  const cols = [
    { label: t("coord.col.spill"), sort: (r) => r.spill_id, cell: (r) => h("span", { class: "cluster" }, h("a", { href: `#/cases/${r.id}` }, r.spill_id), " ", r.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("coord.col.received"), sort: (r) => r.received_at, cell: (r) => whenBrief(r.received_at) },
    // Days since last action under the stage (the owner, 20 October 2026), not a column of its own.
    { label: t("coord.col.stage"), sort: (r) => (r.status === "cleared" && r.stage && r.stage !== "cleared" ? statusLabel("stage", r.stage) : statusLabel("case", r.status)), cell: (r) => h("span", {}, r.status === "junk" ? h("span", { class: "cluster" }, caseStatusBadge(r.status, r.stage), " ", h("span", { class: "small muted" }, t(`coord.junk.reason.${r.junk_reason || "other"}`))) : caseStatusBadge(r.status, r.stage),
      sinceAction(r.last_action_at)) },
    { label: t("coord.col.coordinator"), sort: (r) => r.coordinator || "", cell: (r) => r.coordinator || h("span", { class: "muted" }, t("coord.queue.nobody")) },
    { label: t("coord.col.next"), sort: (r) => r.next_due || "", cell: (r) => (r.next_due ? whenBrief(r.next_due) : "") },
    { label: t("coord.col.overdue"), cell: (r) => lateBadge(r) },
    /* Every row carries its way in as a blue button, not the SPILL ID link alone (the owner,
     * 6 December 2026, the missing-buttons audit). The button opens the same SPILL page the
     * ID opens; its word follows the stage, in Today's own words for the same work. */
    { label: t("coord.col.actions"), cell: (r) => h("a", { class: "btn btn-primary btn-small", href: `#/cases/${r.id}` }, t(queueActionKey(r))) },
  ];

  const out = statusRegion();
  // Everyone with a SPILL to accept or a response to send who needs a reminder, as one nudge into
  // Mail > Reminders (reminders.js), at the end of the views on the band like Applicants'. The queue
  // sends nothing itself (the reminders combine, 3 December 2026).
  const remind = ctx.can("case.dispatch") ? reminderLink(ctx, ["response"]) : null;
  const head = tabsMore({ label: t("coord.queue.tabs"), cls: "tabbar", active: tab,
    tabs: TABS.map((x) => ({ id: x, label: [t(`coord.queue.tab.${x}`), countBadge(QUEUE_COUNT_KINDS[x])], href: `#/queue?tab=${x}`, more: MORE_TABS.includes(x) })),
    extra: [remind, ctx.can("settings.workflow") ? testCaseControl(ctx, out) : null] });

  // An empty view keeps its big "all caught up" state, with no find box: there is nothing to find in.
  if (!rows.length) {
    const list = table(cols, rows, { caption: t(`coord.queue.tab.${tab}`), empty: t("coord.queue.empty"), big: true });
    stackable(list);
    // The empty state stands in a card, as the Bug Reports empty state does (containers rest,
    // 4 December 2026); a queue with rows keeps its bare table, as before.
    page(t("coord.queue.heading"), head, out, h("section", { class: "card" }, list));
    return;
  }

  /* Find within the view (the owner, 15 November 2026): the tab's rows arrive in one answer (the server caps
   * it at 300), so the box narrows the rows already here as you type — the Directory's way (people.js). It can
   * only narrow what this role was already sent; it asks the server for nothing. */
  const find = h("input", { type: "search", id: "queue-find", value: queueFind[tab] || "", autocomplete: "off" });
  const count = h("span", { class: "list-count", "aria-live": "polite" });
  const holder = h("div");
  const draw = () => {
    queueFind[tab] = find.value;
    const q = find.value.trim().toLowerCase();
    const shown = q ? rows.filter((r) => queueRowText(r).includes(q)) : rows;
    count.textContent = t("coord.queue.count", { n: String(shown.length), total: String(rows.length) });
    const list = table(cols, shown, { caption: t(`coord.queue.tab.${tab}`), empty: q ? t("coord.queue.noMatch") : t("coord.queue.empty"), big: !q });
    stackable(list);
    // A click anywhere on a row opens that SPILL (workflow fixes, 3 December 2026). The SPILL ID
    // link stays for keyboard and screen-reader use; a click on it, or on any control in the row,
    // is left to the control itself.
    for (const tr of list.querySelectorAll("tbody tr")) {
      const link = tr.querySelector('a[href^="#/cases/"]');
      if (!link) continue;
      tr.classList.add("row-open");
      tr.addEventListener("click", (e) => {
        if (e.target.closest("a, button, input, select, textarea, label")) return;
        location.hash = link.getAttribute("href");
      });
    }
    holder.replaceChildren(list);
  };
  find.addEventListener("input", draw);
  draw();
  page(t("coord.queue.heading"), head, out,
    listBar({ search: find, searchLabel: t("coord.queue.find"), end: [count] }), holder);
}

/* A fictional test SPILL, from a small flask icon (the owner, 10 October 2026: "Create a test spill should be
 * hidden and instead just be an icon that somebody can click"). The pop-up says what a test SPILL is. */
function testCaseControl(ctx, where) {
  const b = h("button", { type: "button", class: "tool-btn test-case-btn", "aria-label": t("coord.testcase.summary"), "data-tip": t("coord.testcase.summary") },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("flask", { size: 22, strokeWidth: 2 }) }));
  b.addEventListener("click", async () => {
    const message = await confirmDialog({
      title: () => t("coord.testcase.summary"),
      body: () => h("div", {}, h("div", { html: md("coord.testcase.help") }), h("p", { class: "help" }, t("coord.testcase.messageHelp"))),
      input: { label: () => t("coord.testcase.message"), multiline: true },
      confirmLabel: () => t("coord.testcase.create"),
    });
    if (message === null) return;
    await act(b, () => call("coord.testCase", { message: String(message || "").trim() || undefined }), {
      where,
      done: (r) => { clear(where).appendChild(h("div", { class: "alert alert-success", role: "status" }, t("coord.testcase.created", { spill_id: r.spillId }), " ", h("a", { href: `#/cases/${r.caseId}` }, t("coord.testcase.open")))); announce(t("coord.testcase.created", { spill_id: r.spillId })); },
    });
  });
  return b;
}

/* ---------------------------------------------------------------- one case */

/* In-progress package choices live in memory only (never browser storage) and survive a reload of
   the case data, so other actions don't wipe a half-built package. */
const packageDrafts = new Map();

/* The scenario marker beside the SPILL ID on a Testing Mode scenario case: the
 * glowing pill is the scenario guide's launch point on the case
 * (scenario-guide.js — the step-through card): one pill carrying the scenario's
 * ID and name together, opening the card. A scenario with no guide entry keeps
 * the older popover, which shows the catalogue's verifies text in the portal's
 * popover manners (popover.js). The marker stands only for a testing manager
 * while Development Mode is on (drawCase, below — the conditions the Scenario
 * Library's Today panel used before the owner moved the entry here, 9 December
 * 2026); a case with no scenario carries no pill at all. */
function scenarioPill(ctx, s, { spillId } = {}) {
  if (!s.guide) {
    const pill = h("button", { type: "button", class: "badge badge-accent case-scenario", "data-data": "" },
      s.name ? `${s.id} · ${s.name}` : s.id);
    const panel = h("div", { class: "popover scenario-pop", id: "scenario-pop", role: "note" },
      h("p", { class: "scenario-pop-name" }, s.name || s.id),
      h("p", { class: "scenario-pop-about", "data-data": "" }, s.verifies || s.workflow || ""));
    popover(panel, [pill]);
    return h("span", { class: "tool scenario-wrap" }, pill, panel);
  }
  const pill = scenarioGuidePill(ctx, {
    id: s.id, name: s.name, workflow: s.workflow, guide: s.guide, link: null,
    spillId: spillId || null, viewAs: s.viewAs || [], guided: false, actAs: null,
    canReset: true, onAfterReset: () => ctx.navigate("/ops/testing"),
    pillText: s.name ? `${s.id} · ${s.name}` : s.id,
  });
  return h("span", { class: "tool scenario-wrap" }, pill);
}

/* The history entry an in-place action adds for its own act, so the history the reader sees
 * includes it without a reload. Only appended while this page holds the whole history; on a
 * longer case the entry arrives with its page through coord.caseHistory instead. */
function localEvent(d, event, actor) {
  d.historyTotal = (d.historyTotal || d.history.length) + 1;
  if (!d.historyHasMore) d.history.push({ id: null, event, at: new Date().toISOString(), details: null, actor_kind: "staff", actor });
}

/* flash: after an action, { msg } to say what happened, { error } (a refusal, or text) to say why
 * nothing was done, and { focusId } to put focus somewhere — "now" is the heading of the step to do
 * now, with the message shown under it. */
async function renderCase(ctx, [id], params, flash = null) {
  if (!ctx.can("case.read")) return denied();
  const d = await call("coord.case", { caseId: id });
  return drawCase(ctx, id, params, flash, d);
}

/* Draw one case from the data this page already holds. reload() re-fetches the case whole;
 * patchReload() re-draws from the held data after an action whose whole visible effect the
 * page already knows (speed audit finding 5) — the full reload stays the fallback for every
 * action whose effect it cannot know exactly. */
async function drawCase(ctx, id, params, flash, d) {
  const c = d.case;
  const reload = (msg, focusId, error) => renderCase(ctx, [id], params, { msg, focusId, error });
  const patchReload = (msg, focusId, patch) => {
    if (patch) patch(d);
    return drawCase(ctx, id, params, { msg, focusId }, d);
  };
  // The SPILL changed underneath this page (someone else acted, or it moved on): show it as it is now.
  const onConflict = () => reload(null, null, t("coord.case.changed"));
  const top = statusRegion();
  const opts = { where: top, onConflict };

  const parts = [top];
  parts.push(header(ctx, d, reload, opts, patchReload));
  const flagged = ["flagged", "closed_flagged"].includes(c.status);
  if (c.status !== "junk") parts.push(questionsSection(ctx, d, reload, opts, patchReload));
  if (c.status === "junk") {
    // In the Junk tab: why, and the way back to screening. The record as it stands.
    const back = ctx.can("case.screen") ? btn(t("coord.junk.restore"), () => act(back, () => call("coord.unjunk", { caseId: c.id, version: c.version }), { ...opts, done: () => reload(t("coord.junk.restored")) }), "secondary") : null;
    parts.push(h("div", { class: "alert alert-info junk-note", role: "note" },
      h("p", {}, h("strong", {}, t("coord.junk.is", { reason: t(`coord.junk.reason.${c.junk.reason || "other"}`) })), " ", h("span", { class: "muted small" }, when(c.junk.at))),
      c.junk.note ? h("p", { "data-data": "" }, c.junk.note) : null,
      back ? h("div", { class: "btn-row" }, back) : null));
    parts.push(originalSection(ctx, d));
    parts.push(historySection(d));
  } else if (flagged) {
    parts.push(h("div", { class: "alert alert-info", role: "note" },
      h("p", {}, t("errors.case.flagged")),
      ctx.can("leadership.read") ? h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: `#/leadership/${c.id}` }, t("coord.case.openLeadership"))) : null));
    // With leadership: nothing to step through here; the record as it stands.
    parts.push(originalSection(ctx, d));
    if (d.assignments.length) parts.push(assignmentsSection(ctx, d, reload, opts));
    parts.push(messagesSection(ctx, d));
    parts.push(checkinSection(ctx, d, reload, opts));
    if (d.triage.length || d.exceptions.length) parts.push(repliesSection(ctx, d));
    parts.push(historySection(d));
  } else {
    if (ctx.can("case.screen")) parts.push(coachPrompt((opener) => startTutorial(ctx, "spill", opener)));
    parts.push(await caseSteps(ctx, d, reload, opts, patchReload));
    parts.push(checkinSection(ctx, d, reload, opts));
  }

  page(t("coord.case.title", { spill_id: c.spillId }), ...parts);
  // A Testing Mode scenario case names its scenario in a pill beside the SPILL ID
  // (the server resolves the case's scenario_seeded marker to the catalogue entry);
  // pressing the pill opens the scenario's guide (scenarioPill, above). The marker
  // is Development Mode furniture for the person running the scenario: it stands
  // only while Development Mode is on and the reader holds the testing cap — the
  // conditions the Scenario Library's Today panel used, before the owner moved
  // the entry point here (9 December 2026). A case with no scenario has no pill.
  if (c.isTest && d.scenario && ctx.me && ctx.me.testing && ctx.can("testing.manage")) {
    const heading = document.getElementById("page-title");
    if (heading) heading.appendChild(scenarioPill(ctx, d.scenario, { spillId: c.spill_id }));
  }
  // From a question's email or its Today item: straight to the questions.
  if (!flash && params && typeof params.get === "function" && params.get("questions")) {
    const hd = document.getElementById("questions-h");
    if (hd) { hd.scrollIntoView({ block: "start" }); hd.focus({ preventScroll: true }); }
  }
  if (!flash) return;
  let where = top;
  if (flash.focusId === "now" && !flagged) {
    // Moved on a step: the next step's heading takes focus, with what just happened right under it.
    const hd = document.getElementById(`step-${stepNow(d) || "send"}-h`);
    if (hd) {
      where = h("div", { class: "step-flash" });
      hd.after(where);
      hd.focus({ preventScroll: true });
      const bar = document.querySelector(".portal-header");
      window.scrollTo({ top: Math.max(0, hd.getBoundingClientRect().top + window.scrollY - (bar ? bar.offsetHeight : 0) - 16), behavior: "instant" });
    }
  } else if (flash.focusId) {
    const el = document.getElementById(flash.focusId);
    if (el) { el.setAttribute("tabindex", "-1"); el.focus(); }
  }
  if (flash.msg) where.appendChild(notice(flash.msg));
  if (flash.error) {
    const box = typeof flash.error === "string" ? h("div", { class: "alert alert-error", role: "alert" }, flash.error) : errorBox(flash.error);
    errorPopup([...box.childNodes]);
  }
}

/* Supporter check-ins after a sensitive SPILL (netlify/lib/domain/checkins.mjs): one row
 * per Supporter who handled the SPILL, raised when it closed. Recording one takes no
 * claim — the SPILL is closed, so there is nothing to hold — and any Coordinator or
 * leadership reviewer can record it, which is how cover works. The leadership review
 * page draws this same section for a SPILL closed by review. */
export function checkinSection(ctx, d, reload, opts = {}) {
  const rows = d.checkins || [];
  if (!rows.length) return null;
  const mayRecord = ctx.can("case.claim") || ctx.can("leadership.act");
  const one = (k) => {
    if (k.doneAt) return h("li", {}, h("p", { class: "small muted" }, t("coord.checkin.done", { name: k.doneBy || "", at: whenShort(k.doneAt) })));
    const parts = [h("p", {}, t("coord.checkin.prompt", { name: k.supporter }))];
    if (k.coordinator) parts.push(h("p", { class: "small muted" }, t("coord.checkin.assigned", { name: k.coordinator })));
    if (mayRecord) {
      const b = btn(t("coord.checkin.record"), () => act(b, () => call("coord.checkin.record", { checkinId: k.id }), { ...opts, done: () => reload(t("coord.checkin.recorded")) }), "secondary");
      parts.push(h("div", { class: "btn-row" }, b));
    }
    return h("li", {}, ...parts);
  };
  return section(t("coord.checkin.heading"), h("ul", { class: "versions" }, rows.map(one)));
}

/* A Student Supporter's questions about this SPILL (netlify/lib/domain/questions.mjs; the owner, 19 October 2026: "a
 * student supporter can flag a SPILL if they just have a general question that needs answering"). Open ones first, each
 * with a box to answer it; the supporter is emailed that it's answered and reads the answer on their assignment. Answering
 * needs case.dispatch, not the claim, so whoever sees it first can help. With leadership, it is read only. */
function questionsSection(ctx, d, reload, opts, patchReload) {
  const qs = d.questions || [];
  if (!qs.length) return null;
  const flagged = ["flagged", "closed_flagged"].includes(d.case.status);
  const may = ctx.can("case.dispatch") && !flagged;
  const open = qs.filter((q) => q.status === "open").length;
  const state = (q) => h("span", { class: `badge ${q.status === "open" ? "badge-warn" : q.status === "answered" ? "badge-ok" : ""}` }, t(`coord.question.state.${q.status}`));
  const one = (q) => {
    const parts = [
      h("p", { class: "cluster small" }, state(q), " ", h("strong", { "data-data": "" }, q.assignmentId), " ", h("span", { "data-data": "" }, q.askedBy), " ",
        h("span", { class: "muted" }, t("coord.question.asked", { at: whenShort(q.askedAt) }))),
      h("div", { class: "prewrap", "data-data": "" }, q.question),
    ];
    if (q.status === "answered") {
      parts.push(h("div", { class: "question-answer" }, h("p", { class: "small muted" }, t("coord.question.answeredBy", { name: q.answeredBy || "—", at: whenShort(q.answeredAt) })),
        h("div", { class: "prewrap", "data-data": "" }, q.answer)));
    }
    if (q.status === "open" && may) {
      const box = h("textarea", { rows: 4, maxlength: "2000" });
      const send = btn([rowIcon("send"), t("coord.question.send")], async () => {
        const payload = { questionId: q.id, answer: box.value };
        if (!(await previewFirst(send, "coord.question.answer", payload, { intro: () => t("coord.question.previewIntro") }, opts))) return;
        await act(send, () => call("coord.question.answer", payload), { ...opts, done: () => patchReload(t("coord.question.done"), "questions-h", (dd) => {
          const q = (dd.questions || []).find((x) => x.id === payload.questionId);
          if (q) { q.status = "answered"; q.answer = box.value.trim(); q.answeredAt = new Date().toISOString(); q.answeredBy = ctx.me.person.name; }
          localEvent(dd, "question_answered", ctx.me.person.name);
        }) });
      });
      parts.push(field(`answer-${q.id}`, t("coord.question.label"), box, t("coord.question.hint")), h("div", { class: "btn-row btn-row-end" }, send));
    }
    return h("li", { class: "question" }, ...parts);
  };
  return h("section", { class: "card questions", id: "questions", "aria-labelledby": "questions-h" },
    h("h2", { id: "questions-h", tabindex: "-1" }, open ? t("coord.question.headingOpen", { n: String(open) }) : t("coord.question.heading")),
    h("p", { class: "muted small" }, t(flagged ? "coord.question.flagged" : "coord.question.help")),
    h("ol", { class: "versions questions" }, qs.map(one)));
}

/* ---- the SPILL as steps: what to do now, one step at a time (or the full form) ---- */

const ORDER = ["screen", "offer", "track", "review", "package", "send"];
const STAGE_STEP = { needs_matches: "offer", awaiting_dispatch: "offer", shortage: "offer", awaiting_decisions: "track", awaiting_responses: "track",
  awaiting_review: "review", ready_to_compile: "package", final_ready: "send" };

function stepNow(d) {
  const c = d.case;
  if (c.status === "awaiting_screening") return "screen";
  if (c.status === "cleared") return d.package && d.package.pkg.status === "draft" ? "send" : (STAGE_STEP[c.stage] || "offer");
  if (["package_approved", "sending", "delivery_problem"].includes(c.status)) return "send";
  return null;   // sent or closed: every step is done
}

/* One numbered part of a step ("1 Read the original message"): the order to do things in, shown
 * rather than explained. */
function part(n, title, ...children) {
  return h("div", { class: "sub-step" }, h("h3", { class: "sub-step-h" }, h("span", { class: "sub-num" }, String(n)), " ", title), ...children);
}

/* What stops an action, said in the error pop-up (17 November 2026). `where` is the corner the
 * message used to be drawn in; its callers still pass it, and it is no longer drawn in. */
function problem(where, text) {
  void where;
  errorPopup(text);
}

/* A problem with one field, said right under it and tied to it for screen readers. */
function markField(control, text, after = control) {
  unmarkField(control);
  const err = h("p", { class: "field-error", id: `${control.id}-err` }, text);
  after.after(err);
  control.setAttribute("aria-invalid", "true");
  control.setAttribute("aria-describedby", [control.getAttribute("aria-describedby"), err.id].filter(Boolean).join(" "));
}
function unmarkField(control) {
  const id = `${control.id}-err`;
  const old = document.getElementById(id);
  if (old) old.remove();
  control.removeAttribute("aria-invalid");
  const rest = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
  if (rest.length) control.setAttribute("aria-describedby", rest.join(" ")); else control.removeAttribute("aria-describedby");
}

async function caseSteps(ctx, d, reload, opts, patchReload) {
  const c = d.case;
  const now = stepNow(d);
  const nowIdx = now ? ORDER.indexOf(now) : ORDER.length;
  const state = (id) => {
    const i = ORDER.indexOf(id);
    if (i < nowIdx) return "done";
    if (i === nowIdx) return "now";
    return c.status === "awaiting_screening" ? "locked" : "todo";
  };
  const isNow = (id) => state(id) === "now";
  // The "Now:" line belongs to the step to do now; the others just show what they hold.
  const hint = (id) => (isNow(id) ? t(`coord.step.${id}Hint`) : "");
  const none = (key) => [h("p", { class: "muted" }, t(key))];
  const screening = c.status === "awaiting_screening" && ctx.can("case.screen");
  // Once a screened version exists, the original earns its panel only when screening changed
  // something: word for word the same, the step shows the screened version alone. In the form,
  // part 1 follows the editor's text live instead — screeningSection holds that half.
  const originalPanel = screening ? part(1, t("coord.screen.sub.read"), h("div", { "data-coach": "original" }, originalParts(ctx, d, true))) : null;
  const screenBody = screening
    ? [originalPanel, await screeningSection(ctx, d, reload, opts, { originalPanel }, patchReload)]
    : [d.screened && d.screened.body === d.original && (c.urgency || c.primaryTopic) ? null : originalSection(ctx, d, true),
       c.urgency || c.primaryTopic ? screenedSummary(d, d.topics || []) : null];
  const offers = c.status === "cleared" && ctx.can("case.match") ? offersSection(ctx, d, reload, opts, isNow("offer")) : null;
  // Until the SPILL is yours (claims.mjs), each step can be read but not changed: one disabled fieldset turns
  // off every control in it, and says why. A press on one of the off controls is answered with the same why
  // (claimHint below), so nobody has to hunt for the Claim button. Messages and History is reading only.
  const lock = (body) => {
    if (!claimLocked(ctx, c)) return body;
    const fs = h("fieldset", { class: "claim-lock", disabled: true, "aria-describedby": "claim-note" }, h("legend", { class: "visually-hidden" }, t("coord.claim.locked")), ...body);
    fs.addEventListener("click", (e) => { if (claimPress(fs, e)) claimHint(ctx, c); });
    return [fs];
  };
  // A submitted response with no decision yet holds the case at Review Responses: the latest
  // version of each response is the one a decision belongs to, and "pending" is the only state
  // with none. Until every one is decided, Build Response is not usable — its button is held
  // and both package steps show the hold instead of their editors (the owner, 25 November 2026).
  const pendingReviews = ["cleared", "package_approved"].includes(c.status)
    ? [...latestByAssignment(d.responses).values()].filter((r) => r.reviewStatus === "pending").length : 0;
  const holdLine = pendingReviews ? t("coord.review.outstanding", { count: String(pendingReviews) }) : null;
  const held = (body) => (holdLine ? [h("p", { class: "alert alert-info" }, holdLine)] : body);
  const steps = [
    { id: "screen", label: t("coord.step.screen"), hint: hint("screen"), state: state("screen"), body: lock(screenBody.filter(Boolean)) },
    { id: "offer", label: t("coord.step.offer"), hint: hint("offer"), state: state("offer"), lockedText: t("coord.step.locked"), primaryNext: true,
      body: lock(offers ? [offers] : none("coord.step.offerClosed")), onShow: offers ? offers.load : null, footAction: offers ? offers.footAction : null },
    { id: "track", label: t("coord.step.track"), hint: hint("track"), state: state("track"), lockedText: t("coord.step.locked"),
      body: lock(d.assignments.length ? [assignmentsSection(ctx, d, reload, opts)] : none("coord.step.noOffers")) },
    { id: "review", label: t("coord.step.review"), hint: hint("review"), state: state("review"), lockedText: t("coord.step.locked"), nextHold: holdLine,
      body: lock(d.responses.length || (["cleared", "package_approved"].includes(c.status) && ctx.can("case.review")) ? [responsesSection(ctx, d, reload, opts, isNow("review"))] : none("coord.step.noResponses")) },
    { id: "package", label: t("coord.step.package"), hint: holdLine ? "" : hint("package"), state: state("package"), lockedText: t("coord.step.locked"),
      body: lock(held(ctx.can("case.package") ? [packageSection(ctx, d, reload, opts, "compose", isNow("package"))] : none("errors.perm.denied"))) },
    { id: "send", label: t("coord.step.send"), hint: holdLine ? "" : hint("send"), state: state("send"), lockedText: t("coord.step.locked"),
      body: lock(held(ctx.can("case.package") ? [packageSection(ctx, d, reload, opts, "current", isNow("send") || (!now && c.status === "sent"))] : none("errors.perm.denied"))) },
    { id: "messages", label: t("coord.step.messages"), state: "todo", icon: "quote",
      body: [messagesSection(ctx, d), (d.triage.length || d.exceptions.length) ? repliesSection(ctx, d) : null, historySection(d)].filter(Boolean) },
  ];
  return stepper({ area: "coord", recordId: c.id, status: `${c.status}:${c.stage || ""}:${d.package ? d.package.pkg.status : ""}`, steps, start: now || "send",
    quietNext: true, hintLead: true, calm: claimLocked(ctx, c), help: { label: t("coord.coach.open"), onclick: (e) => startTutorial(ctx, "spill", e.currentTarget) } });
}

/* After screening: what was decided, read-only. */
function screenedSummary(d, topics) {
  const c = d.case;
  const topic = (k) => (k ? (topics || []).find((x) => x.key === k) : null);
  const name = (k) => { const x = topic(k); return x ? x.label : k || ""; };
  return section(t("coord.screen.heading"),
    h("dl", { class: "profile-list" },
      h("dt", {}, t("coord.screen.urgency")), h("dd", {}, c.urgency ? t(`coord.screen.urgency.${c.urgency}`) : ""),
      h("dt", {}, t("coord.screen.primary")), h("dd", { "data-data": "" }, name(c.primaryTopic)),
      h("dt", {}, t("coord.screen.secondary")), h("dd", { "data-data": "" }, c.secondaryTopic ? name(c.secondaryTopic) : t("coord.screen.noSecondary"))),
    d.screened ? h("div", {}, h("h4", {}, t("coord.screen.screened")), d.screened.body === d.original ? messageBox(d.screened.body) : diffBox(d.original, d.screened.body)) : null);
}

/* A small line-icon at pill size, for the Overview heading row pills. */
const pillIcon = (key) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(key, { size: 16, strokeWidth: 2.2 }) });

/* How long a SPILL has been waiting, counted from when it was received (the owner, 25 November
 * 2026, Preview G): minutes under the hour; hours and minutes under ten hours (whole hours when
 * no minutes are left over); whole hours under a day; days and hours past that. The band steps
 * up as the wait grows: quiet under two hours, amber from two to twelve, red at twelve and past.
 * Worked out at each drawing from the received time, so every redraw of the case (an action
 * taken, a return to the page) shows the wait as it stands then; nothing is stored. */
function waitingAge(receivedAt, now = new Date()) {
  const ms = Math.max(0, now - new Date(receivedAt));
  const mins = Math.floor(ms / 60000);
  const band = ms < 2 * 3600000 ? "fresh" : ms < 12 * 3600000 ? "warn" : "danger";
  if (mins < 60) return { band, age: t("coord.case.ageMin", { count: String(mins) }) };
  const hours = Math.floor(mins / 60), rest = mins % 60;
  if (hours < 10) return { band, age: rest ? t("coord.case.ageHrMin", { hours: String(hours), minutes: String(rest) }) : t("coord.case.ageHr", { hours: String(hours) }) };
  if (hours < 24) return { band, age: t("coord.case.ageHr", { hours: String(hours) }) };
  const days = Math.floor(hours / 24), dayHours = hours % 24;
  return { band, age: dayHours ? t("coord.case.ageDayHr", { days: String(days), hours: String(dayHours) }) : t("coord.case.ageDay", { days: String(days) }) };
}

/* The waiting pill in the Overview heading row: pressing it opens the full received date under
 * it, and pressing it again, pressing elsewhere, or Escape closes it (popover.js manners). */
function waitingPill(c) {
  if (!c.receivedAt) return null;
  const { band, age } = waitingAge(c.receivedAt);
  const pill = h("button", { type: "button", class: `badge waiting-pill waiting-${band}` }, pillIcon("clock"), t("coord.case.waiting", { age }));
  const panel = h("div", { class: "popover received-pop", id: `received-pop-${c.id}`, role: "note" },
    t("coord.case.receivedOn", { at: when(c.receivedAt) }));
  popover(panel, [pill]);
  return h("span", { class: "tool waiting-wrap" }, pill, panel);
}

function header(ctx, d, reload, opts, patchReload) {
  const c = d.case;
  const head = h("div", { class: "cluster case-head" },
    h("h2", { id: "case-overview-h" }, t("coord.case.overview")), " ",
    caseStatusBadge(c.status, c.stage), " ",
    c.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
    waitingPill(c), " ",
    c.coordinator ? h("span", { class: "badge holder-pill" }, pillIcon("user"), c.coordinator.name) : null);
  const controls = h("div", { class: "btn-row" });
  const mine = mineCase(ctx, c);
  const locked = claimLocked(ctx, c);
  // Claim first (the owner, 10 October 2026): until this SPILL is yours, everything below is locked and the way
  // in glows. Someone else's: taking it over asks first.
  const note = locked ? h("p", { class: "claim-note sticker", id: "claim-note", role: "note" }, stickerIcon("lock"),
    c.coordinator ? t("coord.claim.other", { name: c.coordinator.name }) : t("coord.claim.first")) : null;
  if (ctx.can("case.claim") && OPEN_CASE.includes(c.status)) {
    if (!mine) {
      const claim = btn([rowIcon("hand"), t("coord.case.claim")], async () => {
        if (c.coordinator) {
          const ok = await confirmDialog({ title: () => t("coord.claim.takeTitle"), body: () => t("coord.claim.takeBody", { name: c.coordinator.name }), confirmLabel: () => t("coord.claim.takeConfirm") });
          if (!ok) return;
        }
        await act(claim, () => call("coord.claim", { caseId: c.id, version: c.version }), { ...opts, done: (r) => patchReload(t("coord.claim.done"), null, (dd) => {
          dd.case.version = r.version;
          dd.case.coordinator = { id: ctx.me.person.id, name: ctx.me.person.name, since: new Date().toISOString() };
          localEvent(dd, "coordinator_claimed", ctx.me.person.name);
        }) });
      }, "primary");
      if (locked) claim.classList.add("btn-glow");
      controls.appendChild(claim);
    }
    if (mine) {
      const release = btn([rowIcon("logout"), t("coord.case.release")], () => act(release, () => call("coord.claim", { caseId: c.id, version: c.version, personId: null }), { ...opts, done: (r) => patchReload(t("portal.saved"), null, (dd) => {
        dd.case.version = r.version;
        dd.case.coordinator = null;
        localEvent(dd, "coordinator_released", ctx.me.person.name);
      }) }), "secondary");
      controls.appendChild(release);
    }
    const handoff = btn([rowIcon("users")], async () => {
      const r = await act(handoff, () => call("coord.coordinators"), opts);
      if (!r) return;
      const sel = h("select", { id: "handoff-person" }, r.people.filter((p) => !c.coordinator || p.id !== c.coordinator.id).map((p) => h("option", { value: p.id }, p.title ? `${p.name} - ${p.title}` : p.name)));
      const ok = await confirmDialog({ title: () => t("coord.case.handoff"), body: field("handoff-person", t("coord.case.handoffTo"), sel), confirmLabel: () => t("coord.case.handoffConfirm") });
      if (!ok || !sel.value) return;
      const person = r.people.find((p) => p.id === sel.value);
      await act(handoff, () => call("coord.claim", { caseId: c.id, version: c.version, personId: sel.value }), { ...opts, done: (r2) => patchReload(t("portal.saved"), null, (dd) => {
        dd.case.version = r2.version;
        dd.case.coordinator = { id: sel.value, name: person ? person.name : "", since: new Date().toISOString() };
        localEvent(dd, "coordinator_handoff", ctx.me.person.name);
      }) });
    }, "secondary", { "aria-label": t("coord.case.handoff"), title: t("coord.case.handoff") });
    controls.appendChild(handoff);
  }
  // While screening, flagging sits with clearing (the two ways a screening ends), not up here, unless the
  // screening is locked: a safety concern never waits for anyone to claim the SPILL.
  const screening = c.status === "awaiting_screening" && ctx.can("case.screen") && !locked;
  if (ctx.can("case.flag") && !screening && ["awaiting_screening", "cleared", "package_approved", "delivery_problem"].includes(c.status)) {
    const flagBtn = flagButton(ctx, d, reload, opts);
    flagBtn.prepend(rowIcon("flag"));
    controls.appendChild(flagBtn);
  }
  // After screening, before the final response goes: back to screening, or junk (an override once supporters are
  // involved). Shown but unavailable until the SPILL is yours, so it's clear they are there.
  const later = [];
  if (ctx.can("case.screen") && ["cleared", "package_approved"].includes(c.status)) later.push(reopenButton(d, reload, opts));
  // Junk from the Overview at every stage before the final response goes.
  if (ctx.can("case.screen") && ["awaiting_screening", "cleared", "package_approved"].includes(c.status)) later.push(junkButton(d, reload, opts));
  for (const b of later) {
    if (locked) {
      b.disabled = true; b.setAttribute("aria-describedby", "claim-note");
      // A press on the greyed button is answered with why (claimHint below): the wrap takes the
      // press, the disabled button itself takes none (portal.css).
      const wrap = h("span", { class: "claim-hint" }, b);
      wrap.addEventListener("click", () => claimHint(ctx, c));
      controls.appendChild(wrap);
    } else controls.appendChild(b);
  }
  return h("section", { class: "card", "aria-labelledby": "case-overview-h" }, head, note, controls);
}

/* Which SPILLs someone can be working on (claims.mjs), and whether this one is locked for the viewer. */
const OPEN_CASE = ["awaiting_screening", "cleared", "package_approved", "sending", "delivery_problem", "sent"];
const WORKABLE = ["awaiting_screening", "cleared", "package_approved", "delivery_problem", "sent"];
const mineCase = (ctx, c) => !!(c.coordinator && c.coordinator.id === ctx.me.person.id);
const claimLocked = (ctx, c) => WORKABLE.includes(c.status) && !mineCase(ctx, c);

/* The claim lock's own words for that answer; the note itself — the stack, its fan and
 * its clocks — is ui.js › cornerNote, the one component every page answers a greyed
 * control with, this page included. */
function claimHint(ctx, c, anchor = null) {
  const text = c.coordinator ? t("coord.claim.other", { name: c.coordinator.name }) : t("coord.claim.first");
  cornerNote(t("coord.claim.locked"), text, anchor);
}

/* Was this press on one of the locked fieldset's own controls? A disabled control takes no press:
 * portal.css takes its pointer events away, so the press lands on whatever is underneath it and is
 * matched by place. A control's label still takes its own press, and names its control. Presses
 * anywhere else in the step — the words, a link, a fold — are not answered. Exported for the
 * leadership review (leadership.js), whose locked steps answer a press the same way. */
export function claimPress(fs, e) {
  if (e.target.closest("a[href], summary")) return false;
  const lab = e.target.closest("label");
  if (lab && lab.control && fs.contains(lab.control) && lab.control.matches(":disabled")) return true;
  for (const ctl of fs.querySelectorAll("button, input, select, textarea")) {
    if (!ctl.matches(":disabled")) continue;
    const r = ctl.getBoundingClientRect();
    if (r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true;
  }
  return false;
}

function flagButton(ctx, d, reload, opts) {
  const c = d.case;
  const b = btn(t("coord.screen.flag"), async () => {
    const urg = h("select", { id: "flag-urgency" }, ["Urgent", "Emergency", "Uncertain", "Non-Urgent"].map((u) => h("option", { value: u, selected: u === (c.urgency && c.urgency !== "Non-Urgent" ? c.urgency : "Urgent") }, t(`coord.screen.urgency.${u}`))));
    const reason = await confirmDialog({
      title: () => t("coord.screen.flag"),
      body: h("div", {}, h("div", { class: "alert alert-info", html: md("coord.screen.flagWarn") }), field("flag-urgency", t("coord.screen.urgency"), urg)),
      input: { label: () => t("coord.screen.flagReason"), multiline: true },
      confirmLabel: () => t("coord.screen.flagConfirm"), danger: true,
    });
    if (reason === null) return;
    await act(b, () => call("coord.flag", { caseId: c.id, version: c.version, reason, urgency: urg.value }), { ...opts, done: (r) => reload(t("coord.screen.flagged", { held: String(r.held), suppressed: String(r.suppressed) })) });
  }, "danger", { "data-coach": "flag" });
  return b;
}

/* Junk (the owner, 10 October 2026): skip every step for a SPILL that isn't a request for support. In the
 * Overview at every stage before the final response goes ("a Mark as Junk that closes all of the processes
 * cleanly; it should tell you what it will do"). The dialog asks the server first what junking would undo
 * and lists it; once supporters are involved the same dialog asks for "I understand" and why, then shows
 * the cancellation emails. The server refuses one screened as possibly urgent (flag it instead). */
function junkButton(d, reload, opts) {
  const c = d.case;
  const b = btn([rowIcon("close"), t("coord.junk.mark")], async () => {
    const plan = await act(b, () => call("coord.junkPlan", { caseId: c.id }), opts);
    if (!plan) return;
    const i = plan.impact;
    const undo = ["offers", "writing", "responses", "packages", "proposed"].filter((k) => Number(i[k]) > 0)
      .map((k) => h("li", {}, t(`coord.override.${k}`, { n: String(i[k]) })));
    const does = h("ul", { class: "junk-does" },
      h("li", { html: md("coord.junk.does.tab") }), undo, h("li", {}, t("coord.junk.does.mail")), h("li", {}, t("coord.junk.does.back")));
    const radios = ["spam", "test", "duplicate", "not_support", "other"].map((r) => h("label", { class: "check" },
      h("input", { type: "radio", name: "junk-reason", value: r, required: true }), h("span", {}, t(`coord.junk.reason.${r}`))));
    const note = h("textarea", { id: "junk-note", rows: 3, maxlength: 500 });
    const sure = plan.override ? h("input", { type: "checkbox", id: "junk-sure", required: true }) : null;
    const ok = await confirmDialog({
      title: () => t("coord.junk.title", { spill_id: c.spillId }),
      body: h("div", {},
        h("div", { class: `alert ${plan.override ? "alert-error" : "alert-warn"}`, role: plan.override ? "alert" : "note" },
          h("p", {}, h("strong", {}, t(plan.override ? "coord.junk.doesOverride" : "coord.junk.doesHeading", { heading: t("coord.junk.doesHeading") }))), does),
        h("p", { class: "small", html: md("coord.junk.flagInstead") }),
        h("fieldset", { class: "choice-list" }, h("legend", {}, t("coord.junk.why"), " ", reqMark()), radios),
        field("junk-note", t("coord.junk.note"), note, t("coord.junk.noteHelp")),
        sure ? h("label", { class: "check", for: "junk-sure" }, sure, h("span", {}, t("coord.override.sure"), " ", reqMark())) : null),
      confirmLabel: () => t(plan.override ? "coord.override.go" : "coord.junk.confirm"), danger: true,
    });
    if (!ok) return;
    // Save-first, like Clear (WF-23): while this SPILL is still being screened, the screening form
    // is on this page and may hold the screener's unsaved edits — junking must not silently throw
    // them away, so save them first and junk against the version the save returned.
    let version = c.version;
    const scrUrgency = document.getElementById("scr-urgency");
    const scrReviewed = document.getElementById("scr-reviewed");
    if (c.status === "awaiting_screening" && scrUrgency) {
      const s = await act(b, () => call("coord.screen", { caseId: c.id, version,
        urgency: scrUrgency.value || null,
        primaryTopic: (document.getElementById("scr-primary") || {}).value || null,
        secondaryTopic: (document.getElementById("scr-secondary") || {}).value || null,
        screenedText: (document.getElementById("scr-screened") || {}).value ?? "",
        reviewed: !!(scrReviewed && scrReviewed.getAttribute("aria-pressed") === "true") }), opts);
      if (!s) return;
      version = s.version;
    }
    const picked = radios.map((l) => l.querySelector("input")).find((x) => x.checked);
    const payload = { caseId: c.id, version, reason: picked ? picked.value : "other", note: note.value, override: plan.override || undefined };
    if (plan.override && !(await previewFirst(b, "coord.junk", payload, { title: () => t("coord.override.mailTitle"), intro: () => t("coord.override.mailIntro"), sendLabel: () => t("coord.junk.confirm"), danger: true, skipIfNone: true }, opts))) return;
    await act(b, () => call("coord.junk", payload), { ...opts, done: () => reload(t("coord.junk.done", { spill_id: c.spillId })) });
  }, "secondary", { "data-coach": "junk" });
  return b;
}

/* Back to screening from a cleared SPILL (the owner, 10 October 2026: "at any point you should be able to go
 * back to a previous step in the screening process"). */
function reopenButton(d, reload, opts) {
  const c = d.case;
  const b = btn([rowIcon("back"), t("coord.reopen.button")], async () => {
    const ok = await confirmDialog({ title: () => t("coord.reopen.title", { spill_id: c.spillId }), body: () => h("div", { html: md("coord.reopen.body") }), confirmLabel: () => t("coord.reopen.confirm") });
    if (!ok) return;
    await overridable(b, "coord.reopen", { caseId: c.id, version: c.version }, c,
      { ...opts, done: () => reload(t("coord.reopen.done"), "now") });
  }, "secondary");
  return b;
}

/* Run an action that may need an override. Before any supporter is involved it simply runs. Otherwise the
 * server refuses with case.override_required and what would be undone; this shows that as a warning, asks
 * for "I understand", shows the cancellation emails, and only then runs it with override. */
async function overridable(b, action, payload, c, opts) {
  let impact = null;
  const r = await act(b, () => call(action, payload), { ...opts, done: undefined,
    onError: (e) => { if (e && e.code === "case.override_required") { impact = e.body.impact || {}; return true; } return false; } });
  if (r) { if (opts.done) await opts.done(r); return; }
  if (!impact) return;
  const ok = await overrideDialog(c, impact);
  if (!ok) return;
  const full = { ...payload, override: true };
  if (!(await previewFirst(b, action, full, { title: () => t("coord.override.mailTitle"), intro: () => t("coord.override.mailIntro"), sendLabel: () => t("coord.override.go"), danger: true, skipIfNone: true }, opts))) return;
  await act(b, () => call(action, full), opts);
}

function overrideDialog(c, impact) {
  const lines = ["offers", "writing", "responses", "packages", "proposed"].filter((k) => Number(impact[k]) > 0)
    .map((k) => h("li", {}, t(`coord.override.${k}`, { n: String(impact[k]) })));
  const sure = h("input", { type: "checkbox", id: "override-sure", required: true });
  return new Promise((resolve) => {
    confirmDialog({
      title: () => t("coord.override.title", { spill_id: c.spillId }),
      body: h("div", {},
        h("div", { class: "alert alert-error", role: "alert" }, h("div", { html: md("coord.override.warn") }), h("ul", {}, lines)),
        h("label", { class: "check", for: "override-sure" }, sure, h("span", {}, t("coord.override.sure"), " ", reqMark()))),
      confirmLabel: () => t("coord.override.go"), danger: true,
    }).then((ok) => resolve(ok && sure.checked ? true : null));
  });
}

/* The original message (only coordinators see it) and, for those allowed, the submitter's address. */
function originalParts(ctx, d, glowOriginal = false) {
  const c = d.case;
  const parts = [h("p", { class: "small muted private-note" }, t("coord.original.private")), messageBox(d.original, glowOriginal ? "message-glow" : undefined)];
  if (ctx.can("case.identity")) {
    const out = h("div", { class: "identity-box", "aria-live": "polite" });
    const show = btn(t("coord.identity.show"), async () => {
      const r = await act(show, () => call("coord.identity", { caseId: c.id }), { where: out });
      if (!r) return;
      clear(out).appendChild(h("p", { class: "identity-address" }, h("span", { class: "visually-hidden" }, t("coord.identity.label")), h("code", { class: "selectable" }, r.address), " ",
        btn(t("coord.identity.hide"), () => { clear(out); show.hidden = false; show.focus(); }, "secondary", { class: "btn btn-secondary btn-small" })));
      show.hidden = true;
    }, "secondary", { class: "btn btn-secondary btn-small" });
    if (c.identity === "purged") parts.push(h("p", { class: "badge badge-warn" }, t("coord.identity.purged")));
    else parts.push(h("div", { class: "btn-row" }, show), out);
  }
  return parts;
}

function originalSection(ctx, d, glowOriginal = false) {
  const s = section(t("coord.original.heading"), ...originalParts(ctx, d, glowOriginal));
  s.setAttribute("data-coach", "original");
  return s;
}

/* ---- screening: parts 2–4 (part 1, reading the original, comes first) ---- */

async function screeningSection(ctx, d, reload, opts, hooks = {}, patchReload) {
  const c = d.case;
  const topics = (d.topics || []).filter((x) => x.active);
  const where = statusRegion();
  const o = { ...opts, where };
  const urgency = h("select", { id: "scr-urgency" }, h("option", { value: "" }, t("coord.screen.choose")),
    ["Non-Urgent", "Uncertain", "Urgent", "Emergency"].map((u) => h("option", { value: u, selected: c.urgency === u }, t(`coord.screen.urgency.${u}`))));
  const topicOptions = (sel, allowNone) => [
    h("option", { value: "" }, allowNone ? t("coord.screen.noSecondary") : t("coord.screen.choose")),
    ...topics.map((x) => h("option", { value: x.key, selected: sel === x.key }, x.label)),
  ];
  const primary = h("select", { id: "scr-primary" }, topicOptions(c.primaryTopic, false));
  const secondary = h("select", { id: "scr-secondary" }, topicOptions(c.secondaryTopic, true));
  const screened = h("textarea", { id: "scr-screened", class: "long-text", rows: 10, maxlength: 12000 }, d.screened ? d.screened.body : d.original);
  /* The review confirmation is a button, not a tick box (25 November 2026): pressing it
   * records the same review the tick recorded — the payload, the step's problem check and
   * the saved value all read this one state — and pressing it again takes the review back,
   * exactly as unticking did. The button's pressed state is its done state. */
  let reviewedDone = !!(d.screened && d.screened.reviewed_for_identifiers);
  const reviewedBtn = h("button", { type: "button", id: "scr-reviewed", class: "btn btn-secondary scr-review-btn", "aria-pressed": String(reviewedDone) },
    t("coord.screen.reviewed"), " ", reqMark());
  const reviewedFoot = h("div", { class: "scr-foot" }, reviewedBtn);
  const flagNote = h("p", { class: "field-note sticker sticker-stop", id: "scr-urgency-note", hidden: true }, stickerIcon("alert"), t("coord.screen.flagInstead"));
  let autofillCtl = null;
  const payload = () => ({ caseId: c.id, version: c.version, urgency: urgency.value || null, primaryTopic: primary.value || null,
    secondaryTopic: secondary.value || null, screenedText: screened.value, reviewed: reviewedDone,
    autofill: autofillCtl ? autofillCtl.auditSummary() : null });

  const clearBtn = btn(t("coord.screen.clear"), () => clearIt(), "primary");
  const flag = ctx.can("case.flag") ? flagButton(ctx, d, reload, opts) : null;
  if (flag) flag.prepend(rowIcon("flag"));
  // "Save and Finish Later" is a quiet text button, not a filled one: clearing is the step's one
  // main ending (button-pattern audit bp-09, ruled 23 November 2026).
  const save = btn(t("coord.screen.save"), async () => {
    if (!screened.value.trim()) { showProblems([{ control: screened, text: t("coord.screen.need.screened") }]); return; }
    await act(save, () => call("coord.screen", payload()), { ...o, done: (r) => patchReload(t("portal.saved"), anchor("screening"), (dd) => {
      dd.case.version = r.version;
      dd.case.urgency = payload().urgency;
      dd.case.primaryTopic = payload().primaryTopic;
      dd.case.secondaryTopic = payload().secondaryTopic;
      const text = screened.value.replace(/\r\n?/g, "\n").trim().slice(0, 12000);
      if (dd.screened) { dd.screened.body = text; dd.screened.reviewed_for_identifiers = reviewedDone; }
      else dd.screened = { kind: "screened", version: 1, body: text, reviewed_for_identifiers: reviewedDone, created_at: new Date().toISOString() };
      localEvent(dd, "screening_saved", ctx.me.person.name);
    }) });
  }, "quiet", { class: "btn btn-quiet btn-push" });

  // The next move glows: clearing, or flagging once the urgency says this SPILL isn't for supporters.
  const nextMove = () => {
    const flagIt = !!urgency.value && urgency.value !== "Non-Urgent";
    const invalid = urgency.getAttribute("aria-invalid") === "true";
    flagNote.hidden = !flagIt || invalid;
    clearBtn.classList.toggle("btn-glow", !flagIt || !flag);
    if (flag) flag.classList.toggle("btn-glow", flagIt);
    const ids = [flagNote.hidden ? null : flagNote.id, invalid ? `${urgency.id}-err` : null].filter(Boolean);
    if (ids.length) urgency.setAttribute("aria-describedby", ids.join(" ")); else urgency.removeAttribute("aria-describedby");
  };

  const MISSING = {
    urgency: () => ({ control: urgency, text: t("coord.screen.need.urgency") }),
    non_urgent: () => ({ control: urgency, text: t("coord.screen.need.non_urgent", { urgency: urgency.value ? t(`coord.screen.urgency.${urgency.value}`) : "" }) }),
    primary: () => ({ control: primary, text: t("coord.screen.need.primary") }),
    screened: () => ({ control: screened, text: t("coord.screen.need.screened") }),
    reviewed: () => ({ control: reviewedBtn, after: reviewedFoot, text: t("coord.screen.need.reviewed") }),
  };
  const problems = () => [
    !urgency.value ? "urgency" : urgency.value !== "Non-Urgent" ? "non_urgent" : null,
    primary.value ? null : "primary",
    screened.value.trim() ? null : "screened",
    reviewedDone ? null : "reviewed",
  ].filter(Boolean);
  // Every problem said twice over: a list where the button is, and a line under each field.
  function showProblems(list) {
    for (const x of [urgency, primary, screened, reviewedBtn]) unmarkField(x);
    for (const p of list) markField(p.control, p.text, p.after);
    nextMove();
    clear(where);
    if (!list.length) return;
    // The list of what is missing appears in the error pop-up (17 November 2026); the line under
    // each field stays. The first field to fix is focused first, so confirming the pop-up leaves
    // the focus on it.
    list[0].control.focus();
    errorPopup([h("p", {}, h("strong", {}, t("coord.screen.needHeading"))),
      h("ul", {}, list.map((p) => h("li", {}, p.text)))]);
  }
  async function clearIt() {
    const missing = problems();
    if (missing.length) { showProblems(missing.map((k) => MISSING[k]())); return; }
    showProblems([]);
    // Save what is on screen first, then clear against the version the save returned.
    const s = await act(clearBtn, () => call("coord.screen", payload()), o);
    if (!s) return;
    c.version = s.version;
    await act(clearBtn, () => call("coord.clear", { caseId: c.id, version: s.version }), {
      ...o, done: () => reload(t("coord.screen.cleared"), "now"),
      onError: (e) => {
        const left = e && e.code === "case.screening_incomplete" && e.body && Array.isArray(e.body.missing) ? e.body.missing.filter((k) => MISSING[k]) : [];
        if (!left.length) return false;
        showProblems(left.map((k) => MISSING[k]()));
        return true;
      },
    });
  }
  urgency.addEventListener("change", () => { unmarkField(urgency); nextMove(); });
  primary.addEventListener("change", () => unmarkField(primary));
  screened.addEventListener("input", () => { if (screened.getAttribute("aria-invalid")) unmarkField(screened); });
  reviewedBtn.addEventListener("click", () => {
    reviewedDone = !reviewedDone;
    reviewedBtn.setAttribute("aria-pressed", String(reviewedDone));
    unmarkField(reviewedBtn);
  });

  const topicLabel = h("input", { type: "text", maxlength: 120 });
  const addTopic = btn(t("coord.topic.add"), () => act(addTopic, () => call("coord.topic.add", { label: topicLabel.value }), { ...o, done: (r) => {
    // The new topic joins this page's two pickers where it stands; the case is not drawn again.
    const labelText = topicLabel.value.trim();
    if (r && r.key && ![...primary.options].some((op) => op.value === r.key)) {
      primary.appendChild(h("option", { value: r.key }, labelText));
      secondary.appendChild(h("option", { value: r.key }, labelText));
      topics.push({ key: r.key, label: labelText, active: true });
    }
    topicLabel.value = "";
    clear(where).appendChild(notice(t("portal.saved")));
  } }), "secondary", { class: "btn btn-secondary btn-small" });
  const urgencyField = field("scr-urgency", t("coord.screen.urgency"), urgency, "", { required: true });
  urgencyField.appendChild(flagNote);
  nextMove();

  const screenedField = field("scr-screened", t("coord.screen.screened"), screened, t("coord.screen.screenedHelp"), { required: true });
  /* The editor's backdrop shades identifying details in two tiers (lib/highlight-editor.js).
   * The names it can match are the ones this page already holds: the coordinator reading it,
   * the case's own coordinator, its assigned supporters and the people named in its record.
   * The submitter's name is never on this page — only their address, behind the audited
   * reveal — so it is not matched here; the coordinator's own reading stays the real check. */
  const heldNames = [ctx.me && ctx.me.person && ctx.me.person.name, c.coordinator && c.coordinator.name,
    ...(d.assignments || []).map((a) => a.supporter), ...(d.assignments || []).map((a) => a.approvedBy),
    ...(d.responses || []).map((r) => r.reviewedBy), ...(d.history || []).map((x) => x.actor),
    d.package && d.package.approvedBy, d.previousApproval && d.previousApproval.approvedBy].filter(Boolean);
  /* Part 1 (the original message, hooks.originalPanel) follows the editor's text: while the
   * two are word for word the same, the step shows the editor alone; once they differ, the
   * original stands above it with the words it lost struck through. In the tutorial sandbox
   * the original always stands — the tutorial points at it. Paints ride the same frame the
   * backdrop's do, and the backdrop's marks below notice a crossing on their own, so an
   * auto-fill (which sets the text without an input event) moves the panel too. */
  const origBox = hooks.originalPanel ? hooks.originalPanel.querySelector(".message-box") : null;
  let diffQueued = false;
  let lastSame = null;
  const paintDiff = () => {
    diffQueued = false;
    if (hooks.originalPanel) hooks.originalPanel.hidden = !inSandbox() && screened.value === d.original;
    if (origBox) origBox.replaceChildren(...removedNodes(textDiff(d.original, screened.value)));
  };
  const syncDiff = () => { if (!diffQueued) { diffQueued = true; requestAnimationFrame(paintDiff); } };
  screened.addEventListener("input", syncDiff);
  paintDiff();

  let afMarks = null;
  const shade = shadeEditor(screened, {
    names: heldNames,
    labels: { matched: t("portal.highlight.matched"), maybe: t("portal.highlight.maybe") },
    /* The backdrop's marks are the auto-fill's, with the words the original doesn't have laid
     * over them (shared/diff.mjs): an added word that is also an identifying detail keeps its
     * tier's ring or dashed underline over the change tint. */
    marks: (text) => {
      const same = text === d.original;
      if (lastSame !== null && same !== lastSame) syncDiff();
      lastSame = same;
      const base = afMarks ? afMarks(text) : null;
      return base ? overlayDiffMarks(base, textDiff(d.original, text).added) : null;
    },
  });
  /* The optional auto-fill bar under the editor (lib/autofill-editor.js). It runs only when
   * its button is pressed; when it has run, its audit summary rides along with the save. */
  const autofill = autofillEditor(screened, shade, { names: heldNames, runLabel: t("coord.screen.autofill") });
  afMarks = autofill.marks;
  autofillCtl = autofill;

  return h("div", { class: "screening", id: anchor("screening") },
    part(2, t("coord.screen.sub.decide"), h("div", { "data-coach": "screen-fields" },
      urgencyField,
      h("div", { class: "grid-2" }, field("scr-primary", t("coord.screen.primary"), primary, "", { required: true }), field("scr-secondary", t("coord.screen.secondary"), secondary)),
      h("details", { class: "add-topic" }, h("summary", {}, t("coord.topic.summary")),
        h("div", { class: "cluster" }, field("scr-topic-new", t("coord.topic.label"), topicLabel), " ", addTopic)))),
    part(3, t("coord.screen.sub.redact"), h("div", { "data-coach": "screen-text" }, screenedField,
      h("div", { class: "card scr-cluster" }, shade.legend, autofill.el, reviewedFoot))),
    part(4, t("coord.screen.sub.finish"), h("div", { class: "btn-row", "data-coach": "screen-actions" }, clearBtn, flag, save), where));
}

/* ---- offers: supporters listed as soon as the step is opened; tick, check the emails, send ---- */

const SHOW_FIRST = 6;
const sendLabel = (n) => (n === 1 ? t("coord.match.sendOne") : t("coord.match.sendOffers", { count: String(n) }));
const saveLabel = (n) => (n === 1 ? t("coord.match.saveOne") : t("coord.match.saveOffers", { count: String(n) }));

function offersSection(ctx, d, reload, opts, isNow) {
  const c = d.case;
  const where = statusRegion();
  const o = { ...opts, where };
  const out = h("div", { class: "recommend-out" });
  const canSend = ctx.can("case.dispatch");
  const proposed = d.assignments.filter((a) => a.status === "proposed");
  const waiting = proposed.length > 0 && canSend;   // saved offers to send: sending them is the next thing
  const refresh = btn(t("coord.match.refresh"), () => load(), "secondary", { class: "btn btn-secondary btn-small" });

  /* The chooser's Save button sits in the step footer (the stepper's footAction), between Back
   * and Next, so the step's actions read as one bar. load() fills it in: hidden until the list
   * is on screen, its words counting the ticked supporters. One filled button at a time
   * (button-pattern audit bp-04, ruled 23 November 2026): while saved offers are waiting,
   * "Approve and Send Offers" under the saved list is the one clear action and this button goes
   * quiet; with nothing saved it is the filled next step, as before. The footer sits outside the
   * claim lock's fieldset, so a locked SPILL disables the button itself. */
  const boxes = new Map();
  const ticked = () => [...boxes.entries()].filter(([, v]) => v.cb.checked).sort((a, b) => a[1].rank - b[1].rank).map(([k]) => k);
  const send = btn("", () => sendOffers(), "primary", { class: `foot-action ${waiting ? "btn btn-secondary" : `btn btn-primary${isNow ? " btn-glow" : ""}`}` });
  send.hidden = true;
  let sendAction = send;
  if (claimLocked(ctx, c)) {
    send.disabled = true;
    send.setAttribute("aria-describedby", "claim-note");
    /* The footer sits outside the claim lock's fieldset, so the button is disabled itself
     * (above) — and wrapped the way the Overview's greyed buttons are, so a press on it is
     * answered by claimHint instead of by nothing. */
    const wrap = h("span", { class: "claim-hint" }, send);
    wrap.addEventListener("click", () => claimHint(ctx, c, wrap));
    sendAction = wrap;
  }
  const count = () => { send.textContent = saveLabel(ticked().length); };

  // Save the offers (a proposal), show the emails they will send, then send them. Cancelling the
  // preview keeps them saved, listed under "Saved offers, not sent yet". Below-minimum picks go
  // through the same manual path the override checkbox used to switch on, so propose still
  // records them as Manual Override; the server's other rules are unchanged.
  async function sendOffers() {
    const ids = ticked();
    if (!ids.length) return problem(where, t("coord.match.noneTicked"));
    const res = await act(send, () => call("coord.propose", { caseId: c.id, version: c.version, personIds: ids, manual: true }), o);
    if (!res) return;
    const saved = res.shortage ? t("coord.match.shortage", { available: String(res.shortage.available), needed: String(res.shortage.needed) }) : t("coord.match.proposed", { button: t("coord.match.approve") });
    if (!canSend || !(res.createdIds || []).length) return reload(saved, anchor("offers"));
    const payload = { caseId: c.id, version: res.version, assignmentIds: res.createdIds };
    let go = false;
    try { go = await previewSend("coord.approveDispatch", payload, { btn: send, title: () => t("coord.match.approve"), intro: () => t("coord.match.approveConfirm"), sendLabel: () => sendLabel(res.createdIds.length) }); }
    catch (e) { return reload(null, anchor("offers"), e); }
    if (!go) return reload(saved, anchor("offers"));
    await act(send, () => call("coord.approveDispatch", payload), {
      ...o, done: (r2) => reload(t("coord.match.approved", { count: String(r2.approved.length) }), "now"),
      onError: (e) => { reload(null, anchor("offers"), e); return true; },
    });
  }

  let seq = 0;
  async function load() {
    const mine = ++seq;
    clear(where);
    clear(out).appendChild(loadingState(t("coord.match.loading")));
    let r;
    try { r = await call("coord.recommend", { caseId: c.id, manual: true }); }
    catch (e) { if (mine === seq) { clear(out); showError(e, where); } return; }
    if (mine !== seq || !out.isConnected) return;
    clear(out);
    if (!r.openSlots.length) { send.hidden = true; out.appendChild(h("p", { class: "muted" }, t(proposed.length ? "coord.match.noOpenSlots" : "coord.match.allSent"))); return; }
    out.appendChild(h("p", {}, t("coord.match.openSlots", { count: String(r.openSlots.length) })));
    if (r.shortage) out.appendChild(h("div", { class: "alert alert-error", role: "alert" }, t("coord.match.shortage", { available: String(r.shortage.available), needed: String(r.shortage.needed) })));
    // A refresh keeps the ticks made by hand: they are read back before the list is drawn again.
    const priorTicks = new Map([...boxes.entries()].map(([k, v]) => [k, v.cb.checked]));
    boxes.clear();
    // A test account (Operations › Test Accounts) is listed last and never ticked for the coordinator.
    const preTicked = (x) => x.rank <= r.openSlots.length && !x.isTest && !(x.formsMissing && x.formsMissing.length);
    /* Supporters below the topic minimum are always listed now (the override checkbox is gone):
     * after the supporters who meet the minimum, under their own heading and in quieter rows, so
     * the two groups read apart at a glance. Rank order is kept inside each group. */
    const ordered = [...r.candidates.filter((x) => !x.belowMinimum), ...r.candidates.filter((x) => x.belowMinimum)];
    const tbl = table([
      { label: t("coord.match.select"), cell: (x) => { const cb = h("input", { type: "checkbox", checked: priorTicks.has(x.personId) ? priorTicks.get(x.personId) : preTicked(x), "aria-label": t("coord.match.selectOne", { name: x.name }), onchange: () => { count(); clear(where); } }); boxes.set(x.personId, { cb, rank: x.rank }); return cb; } },
      { label: t("coord.match.rank"), cell: (x) => String(x.rank) },
      { label: t("coord.match.supporter"), cell: (x) => supporterCell(x, d.case.id) },
      { label: t("coord.match.ssid"), cell: (x) => x.ssid },
      { label: h("span", { class: "th-action" }, h("span", {}, t("coord.match.reason")), refresh), cell: (x) => h("div", { class: "small" }, whyBlock(x.reasons), (x.formsMissing || []).map((key) => h("div", {}, t(`coord.match.missing.${key}`)))) },
    ], ordered, { caption: t("coord.match.heading"), empty: t("coord.match.none") });
    const wrapped = stackable(tbl);
    /* The stacked (phone) view labels each cell with its column's heading: the reason column's
     * heading also carries the Refresh button, so its cells keep the heading's words alone as
     * their label, and the group heading row carries no label of its own. */
    for (const td of wrapped.querySelectorAll("tbody td:nth-child(5)")) td.setAttribute("data-label", t("coord.match.reason"));
    const bodyRows = [...wrapped.querySelectorAll("tbody tr")];
    const firstBelow = ordered.findIndex((x) => x.belowMinimum);
    let divider = null;
    if (firstBelow >= 0 && bodyRows.length) {
      divider = h("tr", { class: "offer-divider" }, h("td", { colspan: "5" }, t("coord.match.belowHeading")));
      divider.querySelector("td").removeAttribute("data-label");
      bodyRows[firstBelow].before(divider);
      for (let i = firstBelow; i < bodyRows.length; i++) bodyRows[i].classList.add("offer-below");
    }
    out.appendChild(wrapped);
    if (!r.candidates.length) { send.hidden = true; return; }
    send.hidden = false;
    // The owner, 11 October 2026: "only the top 6 should be shown, with a show more option" (more when more are ticked).
    const shown = Math.max(SHOW_FIRST, ordered.filter((x) => { const b = boxes.get(x.personId); return b && b.cb.checked; }).length);
    const rest = bodyRows.slice(shown);
    if (rest.length) {
      for (const tr of rest) tr.hidden = true;
      if (divider && firstBelow >= shown) divider.hidden = true;
      const more = h("button", { type: "button", class: "btn btn-quiet", "aria-expanded": "false" }, t("coord.match.showMore", { n: String(rest.length) }));
      more.addEventListener("click", () => {
        const open = more.getAttribute("aria-expanded") !== "true";
        for (const tr of rest) tr.hidden = !open;
        if (divider) divider.hidden = !open && firstBelow >= shown;
        more.setAttribute("aria-expanded", String(open));
        more.textContent = open ? t("coord.match.showFewer") : t("coord.match.showMore", { n: String(rest.length) });
        if (open) { const cb = rest[0].querySelector("input"); if (cb) cb.focus(); }
      });
      out.appendChild(h("div", { class: "offer-more-row" }, more));
    }
    count();
  }

  const parts = [];
  let saved = [];
  if (waiting) {
    const checks = new Map();
    const list = h("ul", { class: "proposal-list" }, proposed.map((a) => {
      const cb = h("input", { type: "checkbox", checked: true, id: `prop-${a.id}`, onchange: () => clear(where) });
      checks.set(a.id, cb);
      const withdraw = btn(t("coord.match.withdraw"), () => act(withdraw, () => call("coord.withdraw", { assignmentId: a.id }), { ...o, done: () => reload(t("portal.saved"), anchor("offers")) }), "secondary", { class: "btn btn-secondary btn-small" });
      return h("li", {}, h("label", { class: "check", for: `prop-${a.id}` }, cb, h("span", {}, `${a.assignmentId} · ${a.supporter} · ${label("coord.type", a.type)}`)),
        a.reasons && a.reasons.prefilled ? h("p", { class: "small" }, h("span", { class: "badge badge-accent" }, t("coord.match.prefilled"))) : null,
        h("div", { class: "small" }, whyBlock(a.reasons)), h("div", { class: "btn-row" }, withdraw));
    }));
    const approve = btn(t("coord.match.approve"), async () => {
      const ids = [...checks.entries()].filter(([, cb]) => cb.checked).map(([k]) => k);
      if (!ids.length) return problem(where, t("coord.match.noneProposedTicked"));
      const payload = { caseId: c.id, version: c.version, assignmentIds: ids };
      const ok = await previewFirst(approve, "coord.approveDispatch", payload,
        { title: () => t("coord.match.approve"), intro: () => t("coord.match.approveConfirm"), sendLabel: () => sendLabel(ids.length) }, o);
      if (!ok) return;
      await act(approve, () => call("coord.approveDispatch", payload), { ...o, done: (r) => reload(t("coord.match.approved", { count: String(r.approved.length) }), "now") });
    }, "primary", { class: `btn btn-primary${isNow ? " btn-glow" : ""}` });
    saved = [h("h3", {}, t("coord.match.proposedHeading")), list, h("div", { class: "btn-row btn-row-end" }, approve)];
  }
  /* Reading order (placement audit Finding 4, ruled 16 November 2026): choose supporters first,
   * then review the saved offers, then send them — so the saved-offers block, with its
   * "Approve and Send Offers" button kept beside the offers it acts on, sits below the
   * Choose Supporters list instead of above it. The button itself is unchanged. */
  parts.push(h("h3", {}, t("coord.offer.sub.choose")),
    out, ...saved, where);
  const s = h("div", { class: "offers", id: anchor("offers"), "data-coach": "offer" }, ...parts);
  s.load = load;
  s.footAction = sendAction;
  return s;
}

/* ---- assignments ---- */

function isOverdue(a) {
  const now = Date.now();
  return (a.status === "offered" && a.decisionDueAt && new Date(a.decisionDueAt).getTime() < now) ||
    (["accepted", "revision_requested"].includes(a.status) && a.responseDueAt && new Date(a.responseDueAt).getTime() < now);
}

/* The glyph each assignment status leads with in the Track Decisions table (Nicholas, 25 November
 * 2026: "more icons like in accepted"). Only glyphs the site's set already has (shared/icons.mjs);
 * a status with no fitting glyph — proposed, a suggestion nobody has approved yet — carries none. */
const ASSIGNMENT_STATUS_ICON = {
  approved: "send", offered: "clock", accepted: "check", declined: "close", returned: "back",
  submitted: "clipboard", revision_requested: "pencil", approved_response: "check", not_usable: "close",
  included: "check", cancelled: "close", withdrawn_proposal: "back", held_flagged: "flag",
  dispatch_failed: "alert", expired: "clock", draft: "pencil",
};

let timePopSeq = 0;
/* The sensitive-load mark in the Choose Supporters list: the matching list's own time-line
 * pattern in miniature — the heart glyph and the count, and a press opens the same popover the
 * time lines use, with the count and the most recent date. It is built only for a Supporter who
 * accepted a sensitive SPILL in the last 30 days; a Supporter with none gets nothing at all —
 * no zero, no empty line. Display only: it never holds an offer or skips anyone. */
function sensitiveMark(x) {
  if (!x.sensitiveCount) return null;
  const name = t("coord.match.sensitiveName");
  const line = x.sensitiveCount === 1
    ? t("coord.match.sensitiveOne")
    : t("coord.match.sensitiveMany", { count: String(x.sensitiveCount) });
  const id = `time-pop-${++timePopSeq}`;
  const btn = h("button", { type: "button", class: "time-line", "aria-label": `${x.name}: ${line}` },
    cellIcon("heart"), h("span", {}, String(x.sensitiveCount)));
  const panel = h("div", { class: "popover time-pop", id, role: "group", "aria-label": name, tabindex: "-1" },
    h("p", { class: "time-pop-name" }, name),
    h("p", { class: "time-pop-when" }, line),
    x.sensitiveLastAt ? h("p", { class: "time-pop-when" }, t("coord.match.sensitiveLast", { date: whenDay(x.sensitiveLastAt) })) : null);
  let openedAt = 0;
  const ctl = popover(panel, [btn], { onOpen: () => { openedAt = Date.now(); placeTimePop(btn, panel); panel.focus(); } });
  window.addEventListener("scroll", () => { if (Date.now() - openedAt > 300) ctl.close(false); }, { capture: true, passive: true });
  return h("span", { class: "time-pop-wrap" }, " ", btn, panel);
}

/* One pressable time line in the assignments table: Treatment B's short form, led by a glyph, and
 * a press opens the site's popover (popover.js, as the header panels and the page menus use it)
 * showing the moment's exact time in the long form — weekday, full date, time and zone. Each line
 * is its own button with its own popover, so the two moments in a cell open separately. The
 * button's accessible name names the moment; the panel carries the same name and takes the focus
 * on open, the Updates panel's manners. */
function timeLine({ icon, name, line, iso }) {
  const id = `time-pop-${++timePopSeq}`;
  const btn = h("button", { type: "button", class: "time-line", "aria-label": `${name}: ${line}` },
    cellIcon(icon), h("span", {}, line));
  const panel = h("div", { class: "popover time-pop", id, role: "group", "aria-label": name, tabindex: "-1" },
    h("p", { class: "time-pop-name" }, name),
    h("p", { class: "time-pop-when" }, when(iso)));
  let openedAt = 0;
  const ctl = popover(panel, [btn], { onOpen: () => { openedAt = Date.now(); placeTimePop(btn, panel); panel.focus(); } });
  /* The panel is placed from the line's place on screen, so a scroll would leave it pointing at
   * nothing: scrolling closes it, as the mail-copy pop-up closes on a scroll — with mail-copy's
   * own guard, because the opening focus scrolls the page a little and that scroll is not the
   * reader scrolling away: a scroll inside 300ms of the opening is not a close. */
  window.addEventListener("scroll", () => { if (Date.now() - openedAt > 300) ctl.close(false); }, { capture: true, passive: true });
  return h("span", { class: "time-pop-wrap" }, btn, panel);
}

/* Place a time popover beside its line, wholly on screen: below the line, above it when below
 * would run off the foot of the window, clamped to the screen's edges — mail-copy.js's placement.
 * The panel is position: fixed (.time-pop in portal.css), so the line's viewport rect is the
 * measure; the shared .popover placement (absolute, under its wrap) would be clipped by the
 * table's own sideways-scroll box on the table's last rows. popover.js itself is unchanged. */
function placeTimePop(btn, panel) {
  const r = btn.getBoundingClientRect();
  const w = panel.offsetWidth, hgt = panel.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight, edge = 8, gap = 8;
  const left = Math.min(Math.max(edge, r.left), Math.max(edge, vw - w - edge));
  let top = r.bottom + gap;
  if (top + hgt > vh - edge) top = Math.max(edge, r.top - gap - hgt);
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

/* A copy line's counts as tinted chips (the badge recipe; the Coverage treatment, the owner,
 * 3 December 2026): the rendered line is split around each count in turn, so every word survives
 * in order; a count the line does not carry (its words edited away) stays in prose. */
function chipCounts(line, values) {
  const parts = [];
  let rest = line;
  for (const v of values) {
    const i = v ? rest.indexOf(v) : -1;
    if (i < 0) continue;
    parts.push(rest.slice(0, i), h("span", { class: "badge badge-primary" }, v));
    rest = rest.slice(i + v.length);
  }
  parts.push(rest);
  return parts;
}

function assignmentsSection(ctx, d, reload, opts) {
  const where = statusRegion();
  const o = { ...opts, where };
  const canDispatch = ctx.can("case.dispatch");
  const actions = (a) => {
    if (!canDispatch) return "";
    const row = h("div", { class: "btn-row" });
    let cancelBtn = null;
    if (["approved", "offered", "accepted", "revision_requested", "dispatch_failed"].includes(a.status)) {
      const cancel = btn(t("coord.assign.cancel"), async () => {
        const notify = h("input", { type: "checkbox", id: `notify-${a.id}`, checked: ["offered", "accepted", "revision_requested"].includes(a.status) });
        const ok = await confirmDialog({ title: () => t("coord.assign.cancelTitle", { assignment_id: a.assignmentId }),
          body: h("div", {}, h("p", {}, t("coord.assign.cancelBody")), h("label", { class: "check", for: notify.id }, notify, h("span", {}, t("coord.assign.cancelNotify")))),
          confirmLabel: () => t("coord.assign.cancel"), danger: true });
        if (!ok) return;
        const payload = { assignmentId: a.id, notify: notify.checked };
        if (!(await previewFirst(cancel, "coord.cancelAssignment", payload, { skipIfNone: true, sendLabel: () => t("coord.assign.cancel"), danger: true }, o))) return;
        await act(cancel, () => call("coord.cancelAssignment", payload), { ...o, done: () => reload(t("portal.saved"), anchor("assignments")) });
      }, "danger", { class: "btn btn-danger btn-small" });
      cancelBtn = cancel;
    }
    if (a.status === "dispatch_failed") {
      // The offer email failed, so the offer never arrived: send the same offer again (WF-5).
      const rs = btn(t("coord.assign.resend"), async () => {
        await act(rs, () => call("coord.resendOffer", { assignmentId: a.id }), { ...o, done: () => reload(t("coord.assign.resent", { name: a.supporter }), anchor("assignments")) });
      }, "secondary", { class: "btn btn-secondary btn-small" });
      row.appendChild(rs);
    }
    if (["offered", "accepted", "revision_requested"].includes(a.status)) {
      const dl = btn(t("coord.assign.deadline"), async () => {
        // One deadline per assignment at this stage, so no "which deadline" question: the field
        // opens on the deadline as it stands, and the payload names it from the status.
        const cur = a.status === "offered" ? a.decisionDueAt : a.responseDueAt;
        const which = a.status === "offered" ? "decision" : "response";
        const due = h("input", { type: "datetime-local", id: `due-${a.id}`, value: toLocalInput(cur), required: true });
        const ok = await confirmDialog({ title: () => t("coord.assign.deadlineTitle", { assignment_id: a.assignmentId }),
          body: h("div", {}, h("p", {}, t("coord.assign.deadlineCurrent", { at: when(cur) })), field(due.id, t("coord.assign.newDue"), due, t("coord.assign.newDueHelp"))),
          confirmLabel: () => t("coord.assign.deadline") });
        if (!ok) return;
        const iso = fromLocalInput(due.value);
        if (!iso) return problem(where, t("coord.assign.deadlineMissing"));
        if (new Date(iso) <= new Date()) return problem(where, t("coord.assign.deadlinePast", { at: whenShort(iso) }));
        const payload = { assignmentId: a.id, which, newDue: iso };
        if (!(await previewFirst(dl, "coord.changeDeadline", payload, { skipIfNone: true, sendLabel: () => t("coord.assign.deadline") }, o))) return;
        await act(dl, () => call("coord.changeDeadline", payload), { ...o, done: () => reload(t("portal.saved"), anchor("assignments")) });
      }, "secondary", { class: "btn btn-secondary btn-small" });
      row.appendChild(dl);
      // The reminder nudge (the reminders combine, 3 December 2026): a reminder is sent only from
      // Mail > Reminders, under its one set of hold rules. While one is due, this row's Remind is a
      // link landing there with this assignment already ticked; while one is held back - one sent
      // recently, one already booked, the offer too new, or the supporter away - the row says so in
      // the Reminders page's own words and offers no second send.
      if (a.reminder && !a.reminder.hold) {
        row.appendChild(h("a", { class: "btn btn-secondary btn-small", href: `#/reminders?process=response&tick=assignment:${a.id}` },
          rowIcon("mail"), h("span", {}, t("coord.assign.remind"))));
      } else if (a.reminder) {
        const line = [a.reminder.lastAt ? t("portal.reminders.last", { when: whenShort(a.reminder.lastAt) }) : null, holdText(a.reminder)].filter(Boolean).join(" · ");
        row.appendChild(h("span", { class: "small muted" }, line));
      }
    }
    /* Cancel Assignment is appended last on every row (audit A4, ruled 25 November 2026):
     * the row's working actions come first -- on a failed delivery, the Resend Offer remedy leads. */
    if (cancelBtn) row.appendChild(cancelBtn);
    return row.children.length ? row : "";
  };
  // Treatment B (Nicholas, 25 November 2026): no standing window column — the response window is
  // named only when it is not the standard 24 hours, as a badge under the decide-by line.
  const windowBadge = (a) => (a.responseHours && !(a.windowKind === "standard" && Number(a.responseHours) === 24)
    ? h("span", {}, h("br"), h("span", { class: "badge badge-warn" }, t("coord.assign.window", { hours: String(a.responseHours), kind: label("coord.window", a.windowKind) }))) : null);
  /* The status pill, dressed with its glyph here in this table only: badge() itself is shared
   * with every other screen and stays as it is. */
  const statusPill = (a) => {
    const pill = badge("assignment", a.status);
    const glyph = ASSIGNMENT_STATUS_ICON[a.status];
    if (glyph) pill.prepend(cellIcon(glyph));
    return pill;
  };
  const tbl = table([
    { label: t("coord.assign.col.id"), sort: (a) => a.assignmentId, cell: (a) => h("span", {}, a.assignmentId, a.replacesId ? h("span", { class: "muted small" }, ` ${t("coord.assign.replaces")}`) : null) },
    { label: t("coord.assign.col.supporter"), sort: (a) => a.supporter, cell: (a) => h("span", {}, a.supporter, h("br"), h("span", { class: "muted small" }, a.ssid)) },
    { label: t("coord.assign.col.type"), sort: (a) => label("coord.type", a.type), cell: (a) => `${label("coord.type", a.type)} · ${t("coord.assign.slot", { slot: String(a.slot) })}` },
    { label: t("coord.assign.col.status"), sort: (a) => statusLabel("assignment", a.status), cell: (a) => h("span", {}, h("span", { class: "cluster" }, statusPill(a), " ", isOverdue(a) ? h("span", { class: "badge badge-danger" }, t("coord.assign.overdue")) : null),
      sinceAction(a.lastActionAt)) },
    { label: t("coord.assign.col.offer"), sort: (a) => a.offerSentAt || "", cell: (a) => h("span", { class: "small" }, a.offerSentAt ? timeLine({ icon: "mail", name: t("coord.assign.moment.sent"), line: t("coord.assign.sent", { when: whenDay(a.offerSentAt) }), iso: a.offerSentAt }) : "", a.decisionDueAt ? h("span", {}, h("br"), timeLine({ icon: "clock", name: t("coord.assign.moment.decideBy"), line: t("coord.assign.decideBy", { when: whenDay(a.decisionDueAt) }), iso: a.decisionDueAt })) : null, windowBadge(a)) },
    { label: t("coord.assign.col.response"), sort: (a) => a.acceptedAt || "", cell: (a) => h("span", { class: "small" }, a.acceptedAt ? timeLine({ icon: "check", name: t("coord.assign.moment.accepted"), line: t("coord.assign.accepted", { when: whenDay(a.acceptedAt) }), iso: a.acceptedAt }) : ["offered", "dispatch_failed"].includes(a.status) ? t("coord.assign.notAccepted") : "", a.responseDueAt ? h("span", {}, h("br"), timeLine({ icon: "clock", name: t("coord.assign.moment.due"), line: t("coord.assign.due", { when: whenDay(a.responseDueAt) }), iso: a.responseDueAt })) : null,
      (a.deadlineChanges || []).length ? h("span", { class: "muted" }, h("br"), t("coord.assign.changed", { count: String(a.deadlineChanges.length) })) : null) },
    { label: t("coord.assign.col.actions"), cell: actions },
  ], d.assignments, { caption: t("coord.assign.heading") });
  // Where things stand, at a glance.
  const n = (...st) => String(d.assignments.filter((a) => st.includes(a.status)).length);
  // "Deciding" counts offers a supporter actually holds: an approved assignment's offer email has
  // not gone yet (it becomes "offered" when it is sent), so its supporter has nothing to decide.
  const deciding = n("offered"), writing = n("accepted", "revision_requested"), submitted = n("submitted", "approved_response", "included");
  const summary = h("p", { class: "track-summary" }, chipCounts(t("coord.track.summary", { deciding, writing, submitted }), [deciding, writing, submitted]));
  const s = section(t("coord.assign.heading"), summary, stackable(tbl), where);
  s.id = anchor("assignments");
  s.setAttribute("data-coach", "track");
  return s;
}

/* ---- responses and review ---- */

function latestByAssignment(responses) {
  const m = new Map();
  for (const r of responses) { const k = r.assignmentId || "coordinator"; if (!m.has(k) || m.get(k).version < r.version) m.set(k, r); }
  return m;
}

/* Review states coloured as the assignment badges colour the same states (the colour audit, 23 November 2026):
 * awaiting review and revision requested in amber, approved in green. Not usable and superseded stay plain,
 * as they are everywhere else. */
const REVIEW_TONE = { pending: "warn", revision_requested: "warn", approved: "ok" };

function responsesSection(ctx, d, reload, opts, isNow = false) {
  const c = d.case;
  const where = statusRegion();
  const o = { ...opts, where };
  const latest = latestByAssignment(d.responses);
  const canReview = ctx.can("case.review") && ["cleared", "package_approved"].includes(c.status);
  let glowing = !isNow;   // the first response waiting for review is the next thing to do
  const renderVersions = (versions, latestKey, titleId, byMail) => versions.map((r) => {
      const isLatest = latest.get(latestKey) && latest.get(latestKey).id === r.id;
      const meta = h("p", { class: "cluster small" },
        h("strong", {}, t("coord.review.version", { n: String(r.version) })), " ",
        isLatest && versions.length > 1 ? h("span", { class: "badge badge-accent" }, t("coord.review.latest")) : null, " ",
        h("span", {}, label("coord.source", r.source)), " ",
        h("span", {}, whenShort(r.submittedAt)), " ",
        r.late ? h("span", { class: "badge badge-warn" }, t("coord.review.late")) : null, " ",
        h("span", { class: `badge ${REVIEW_TONE[r.reviewStatus] ? `badge-${REVIEW_TONE[r.reviewStatus]}` : ""}` }, label("coord.reviewStatus", r.reviewStatus)), " ",
        r.reviewedBy ? h("span", { class: "muted" }, t("coord.review.by", { name: r.reviewedBy })) : null);
      const body = h("div", { class: "prewrap response-body" }, r.body);
      const note = r.reviewNote ? h("p", { class: "small muted" }, t("coord.review.note", { note: r.reviewNote })) : null;
      // Only the latest version stands open (workflow fixes, 3 December 2026); each older one
      // folds behind its version line, the way the History section folds. Display only.
      const li = isLatest
        ? h("li", { class: "is-latest" }, meta, body, note)
        : h("li", {}, h("details", { class: "version-fold" }, h("summary", {}, meta), body, note));
      /* A coordinator response sent back for revision gets the same row minus the
       * buttons that cannot apply: it is already sent back, and it is corrected or
       * marked not usable, never approved as it stands. A supporter's response in
       * that state is mid-revision with its supporter, so it keeps no row. */
      const sentBack = !byMail && r.reviewStatus === "revision_requested";
      if (canReview && isLatest && (["pending", "approved"].includes(r.reviewStatus) || sentBack)) {
        const row = h("div", { class: "btn-row" });
        if (r.reviewStatus === "pending") {
          const approve = btn(t("coord.review.approve"), () => act(approve, () => call("coord.review.approve", { responseId: r.id }), { ...o, done: () => reload(t("coord.review.approved"), anchor("responses")) }), "primary", { class: `btn btn-primary btn-small${glowing ? "" : " btn-glow"}` });
          glowing = true;
          row.appendChild(approve);
        }
        const revise = btn(t("coord.review.revise"), async () => {
          const fb = await confirmDialog({ title: () => t("coord.review.reviseTitle", { assignment_id: titleId }), body: () => (byMail ? t("coord.review.reviseBody") : t("coord.review.reviseBodyCoordinator")), input: { label: () => t("coord.review.reviseFeedback"), multiline: true, required: true }, confirmLabel: () => t("coord.review.revise") });
          if (!fb) return;
          const payload = { responseId: r.id, feedback: fb };
          if (!(await previewFirst(revise, "coord.review.revise", payload, { skipIfNone: true, sendLabel: () => t("coord.review.revise") }, o))) return;
          await act(revise, () => call("coord.review.revise", payload), { ...o, done: () => reload(byMail ? t("coord.review.revisionSent") : t("coord.review.revisionRecorded"), anchor("responses")) });
        }, "secondary", { class: "btn btn-secondary btn-small" });
        const notUsable = btn(t("coord.review.notUsable"), async () => {
          const ok = await confirmDialog({ title: () => t("coord.review.notUsableTitle", { assignment_id: titleId }), confirmLabel: () => t("coord.review.notUsable"), danger: true });
          if (!ok) return;
          await act(notUsable, () => call("coord.review.notUsable", { responseId: r.id }), { ...o, done: () => reload(t("portal.saved"), anchor("responses")) });
        }, "danger", { class: "btn btn-danger btn-small" });
        const edit = btn(t("coord.review.edit"), async () => {
          const ta = h("textarea", { id: `edit-${r.id}`, class: "long-text", rows: 10, maxlength: 8000 }, r.body);
          const ok = await confirmDialog({ title: () => t("coord.review.editTitle", { assignment_id: titleId }), body: h("div", {}, h("p", { class: "small" }, byMail ? t("coord.review.editBody") : t("coord.review.editBodyCoordinator")), field(ta.id, t("coord.review.editLabel"), ta, "", { required: true })), confirmLabel: () => t("coord.review.editSave") });
          if (!ok) return;
          if (!ta.value.trim()) return problem(where, t("coord.review.editEmpty"));
          await act(edit, () => call("coord.review.edit", { responseId: r.id, body: ta.value }), { ...o, done: () => reload(t("portal.saved"), anchor("responses")) });
        }, "secondary", { class: "btn btn-secondary btn-small" });
        if (sentBack) row.append(notUsable, edit);
        else row.append(revise, notUsable, edit);
        li.appendChild(row);
      }
      return li;
    });
  const groups = d.assignments.filter((a) => d.responses.some((r) => r.assignmentId === a.id)).map((a) => {
    const versions = d.responses.filter((r) => r.assignmentId === a.id).sort((x, y) => x.version - y.version);
    const recs = (d.recommendations.find((x) => x.assignment_id === a.id) || { items: [] }).items;
    return h("div", { class: "response-group" },
      h("h3", {}, `${a.assignmentId} · ${a.supporter} `, badge("assignment", a.status)),
      h("ul", { class: "versions" }, renderVersions(versions, a.id, a.assignmentId, true)),
      recs.length ? h("div", { class: "recs" }, h("p", { class: "small" }, h("strong", {}, t("coord.review.recommended"))),
        h("ul", { class: "small" }, recs.map((x) => h("li", {}, (x.resource && x.resource.name) || x.resourceId, x.note ? h("span", { class: "muted" }, ` — ${x.note}`) : null)))) : null);
  });
  const coordVersions = d.responses.filter((r) => !r.assignmentId).sort((x, y) => x.version - y.version);
  if (coordVersions.length) {
    const author = (latest.get("coordinator") || coordVersions[coordVersions.length - 1]).submittedBy || "";
    groups.push(h("div", { class: "response-group" },
      h("h3", {}, t("coord.review.coordinatorHeading", { name: author })),
      h("ul", { class: "versions" }, renderVersions(coordVersions, "coordinator", t("coord.review.coordinatorTitle"), false))));
  }
  const approved = [...latest.values()].filter((r) => r.reviewStatus === "approved").length;
  const count = h("p", { class: `package-count${approved >= 1 ? " is-ready" : ""}` }, t("coord.review.count", { count: String(approved) }));
  const coordLatest = latest.get("coordinator");
  let addRow = null;
  if (canReview && (!coordLatest || coordLatest.reviewStatus === "not_usable")) {
    const add = btn(t("coord.review.add"), async () => {
      const ta = h("textarea", { id: "coord-response-new", class: "long-text", rows: 10, maxlength: 8000 });
      const ok = await confirmDialog({ title: () => t("coord.review.addTitle"), body: h("div", {}, h("p", { class: "small" }, t("coord.review.addBody")), field(ta.id, t("coord.review.editLabel"), ta, "", { required: true })), confirmLabel: () => t("coord.review.addSave") });
      if (!ok) return;
      if (!ta.value.trim()) return problem(where, t("coord.review.addEmpty"));
      await act(add, () => call("coord.response.add", { caseId: c.id, body: ta.value }), { ...o, done: () => reload(t("coord.review.added"), anchor("responses")) });
    }, "secondary", { class: "btn btn-secondary btn-small" });
    addRow = h("div", { class: "btn-row" }, add);
  }
  const s = h("div", { class: "responses", id: anchor("responses"), "data-coach": "review" }, count, ...groups, addRow, where);
  return s;
}

/* ---- final package ---- */

function draftFor(d) {
  const id = d.case.id;
  const approvedIds = new Set([...latestByAssignment(d.responses).values()].filter((r) => r.reviewStatus === "approved").map((r) => r.id));
  let draft = packageDrafts.get(id);
  if (!draft) {
    const p = d.package;
    // No saved package: the draft opens with every approved response chosen, however many
    // there are; the coordinator unticks the ones to leave out.
    const responseIds = p ? p.pkg.response_ids.slice() : [...approvedIds];
    draft = {
      responseIds,
      // No saved package: the draft also opens with the topic suggestions the map marks
      // checked by default already in it; the rest stay in the Suggested list to add by hand.
      resources: p ? p.resources.map((r) => ({ resourceId: r.resourceId, name: (r.snapshot && r.snapshot.name) || r.resourceId, note: r.note || "" }))
        : (d.suggestions || []).filter((x) => x.checkedByDefault).map((x) => ({ resourceId: x.id || x.resourceId, name: x.name, note: "" })),
    };
    packageDrafts.set(id, draft);
  }
  draft.responseIds = draft.responseIds.filter((x) => approvedIds.has(x));
  return { draft, approvedIds };
}

/* part: "compose" (choose responses, resources, note) or "current" (preview, approve, send). glow: this
 * is the step to do now, so its main button glows. */
function packageSection(ctx, d, reload, opts, part = "compose", glow = false) {
  const c = d.case;
  const where = statusRegion();
  const o = { ...opts, where };
  if (part === "current") {
    const s = h("div", { class: "package-current", id: anchor("package-current"), "data-coach": "send" },
      d.package ? currentPackage(ctx, d, reload, o, glow) : h("p", { class: "muted" }, t("coord.package.none")), where);
    return s;
  }
  const editable = ["cleared", "package_approved"].includes(c.status);
  const { draft, approvedIds } = draftFor(d);
  const parts = [];
  const latest = [...latestByAssignment(d.responses).values()];
  const asgById = new Map(d.assignments.map((a) => [a.id, a]));

  if (editable) {
    const count = h("p", { class: "package-count", "aria-live": "polite" });
    const updateCount = () => { count.textContent = t("coord.package.chosenCount", { count: String(draft.responseIds.length) }); count.classList.toggle("is-ready", draft.responseIds.length >= 1); };
    const approvedList = latest.filter((r) => approvedIds.has(r.id));
    const choose = approvedList.length ? h("ul", { class: "pick-list" }, approvedList.map((r) => {
      const a = asgById.get(r.assignmentId);
      const cb = h("input", { type: "checkbox", id: `pk-${r.id}`, checked: draft.responseIds.includes(r.id) });
      cb.addEventListener("change", () => {
        if (cb.checked && !draft.responseIds.includes(r.id)) draft.responseIds.push(r.id);
        if (!cb.checked) draft.responseIds = draft.responseIds.filter((x) => x !== r.id);
        updateCount();
        clear(where);
      });
      // A response cut for the list opens in place to its whole text: the choice is made here,
      // so the whole response is read here, not back in the Review step.
      let snippet;
      if (r.body.length > 400) {
        const text = h("div", { class: "prewrap small response-snippet" }, `${r.body.slice(0, 400)}…`);
        const toggle = btn(t("coord.package.whole"), () => {
          const open = text.textContent === r.body;
          text.textContent = open ? `${r.body.slice(0, 400)}…` : r.body;
          toggle.textContent = t(open ? "coord.package.whole" : "coord.package.less");
        }, "quiet", { class: "btn btn-quiet btn-small" });
        snippet = h("div", {}, text, toggle);
      } else snippet = h("div", { class: "prewrap small response-snippet" }, r.body);
      return h("li", {}, h("label", { class: "check", for: cb.id }, cb, h("span", {}, h("strong", {}, a ? `${a.assignmentId} · ${a.supporter}` : `${t("coord.package.coordinatorResponse")} · ${r.submittedBy || ""}`), h("span", { class: "small muted" }, ` ${t("coord.review.version", { n: String(r.version) })}`))),
        snippet);
    })) : h("p", { class: "muted" }, t("coord.package.noApproved"));
    updateCount();

    const resList = h("ol", { class: "package-resources" });
    let drawSuggestions = () => {};
    const drawResources = () => {
      clear(resList);
      if (!draft.resources.length) { resList.appendChild(h("li", { class: "muted" }, t("coord.package.noResources"))); return; }
      draft.resources.forEach((r, i) => {
        const note = h("input", { type: "text", id: `rnote-${i}`, value: r.note, maxlength: 600 });
        note.addEventListener("input", () => { r.note = note.value; });
        const up = btn(t("coord.package.moveUp"), () => { if (i > 0) { [draft.resources[i - 1], draft.resources[i]] = [draft.resources[i], draft.resources[i - 1]]; drawResources(); } }, "secondary", { class: "btn btn-secondary btn-small", disabled: i === 0, "aria-label": t("coord.package.moveUpOne", { name: r.name }) });
        const down = btn(t("coord.package.moveDown"), () => { if (i < draft.resources.length - 1) { [draft.resources[i + 1], draft.resources[i]] = [draft.resources[i], draft.resources[i + 1]]; drawResources(); } }, "secondary", { class: "btn btn-secondary btn-small", disabled: i === draft.resources.length - 1, "aria-label": t("coord.package.moveDownOne", { name: r.name }) });
        const remove = btn(t("coord.package.remove"), () => { draft.resources.splice(i, 1); drawResources(); drawSuggestions(); }, "secondary", { class: "btn btn-secondary btn-small", "aria-label": t("coord.package.removeOne", { name: r.name }) });
        resList.appendChild(h("li", {}, h("strong", {}, r.name), field(note.id, t("coord.package.resourceNote"), note), h("div", { class: "btn-row" }, up, down, remove)));
      });
    };
    drawResources();
    const addResource = (r) => {
      if (draft.resources.some((x) => x.resourceId === (r.id || r.resourceId))) { announce(t("coord.package.already")); return; }
      draft.resources.push({ resourceId: r.id || r.resourceId, name: r.name || (r.resource && r.resource.name) || r.resourceId, note: r.note || "" });
      drawResources();
      drawSuggestions();
      announce(t("coord.package.added", { name: r.name || r.resourceId }));
    };
    const addBtn = (r, name) => btn(t("coord.package.add"), () => addResource(r), "secondary", { class: "btn btn-secondary btn-small", "aria-label": t("coord.package.addOne", { name }) });

    const q = h("input", { type: "search", id: "res-q", maxlength: 80 });
    const results = h("ul", { class: "resource-pick resource-pick-grid", "aria-live": "polite" });
    resourcePicker({
      input: q, results, out: where, limit: 4,
      moreKey: "coord.package.more",
      emptyKey: "coord.package.noResults",
      firstPage: (r) => (r.sync && r.sync.status !== "fresh" ? [h("li", { class: "alert alert-error" }, t("errors.resources.stale"))] : []),
      renderRow: (x) => h("li", {}, h("span", { class: "name" }, x.name), x.summary ? h("p", { class: "small" }, x.summary) : null, addBtn(x, x.name)),
    });

    /* Suggested from topics: a suggestion the map checks by default is already in the list
     * above (draftFor put it there); the rest wait here to be added by hand. Change defaults
     * opens the map itself (topic-map-editor.js — the same editor as in Settings), so what is
     * fixed is the default, not just this SPILL; after a save the suggestions are read again
     * and anything newly checked by default joins the draft. Nothing already in the draft is
     * taken back out by a defaults change: unticking stays the coordinator's own act here. */
    const suggBox = h("div", {});
    const changeDefaults = ctx.can("resources.map") ? btn(t("coord.package.changeDefaults"), async () => {
      try {
        await openTopicMapDialog({ opener: changeDefaults, onSave: async () => {
          const fresh = await call("coord.case", { caseId: c.id });
          d.suggestions = fresh.suggestions || [];
          for (const x of d.suggestions) if (x.checkedByDefault && !draft.resources.some((r) => r.resourceId === (x.id || x.resourceId)))
            draft.resources.push({ resourceId: x.id || x.resourceId, name: x.name, note: "" });
          drawResources();
          drawSuggestions();
        } });
      } catch (e) { showError(e, where); }
    }, "secondary", { class: "btn btn-secondary btn-small" }) : null;
    drawSuggestions = () => {
      clear(suggBox);
      const remaining = (d.suggestions || []).filter((x) => !draft.resources.some((r) => r.resourceId === (x.id || x.resourceId)));
      if (remaining.length) suggBox.appendChild(h("div", {}, h("h4", {}, t("coord.package.suggested")),
        h("ul", { class: "resource-pick" }, remaining.map((x) => h("li", {}, h("span", { class: "name" }, x.name), x.summary ? h("p", { class: "small" }, x.summary) : null, addBtn(x, x.name))))));
    };
    drawSuggestions();
    // One entry per resource, listing every assignment that recommended it and their notes.
    const byResource = new Map();
    for (const g of d.recommendations) for (const x of g.items) {
      const name = (x.resource && x.resource.name) || x.resourceId;
      if (!byResource.has(x.resourceId)) byResource.set(x.resourceId, { resourceId: x.resourceId, name, from: [], notes: [] });
      const e = byResource.get(x.resourceId);
      e.from.push((asgById.get(g.assignment_id) || {}).assignmentId || "");
      if (x.note && !e.notes.includes(x.note)) e.notes.push(x.note);
    }
    const supporterRecs = [...byResource.values()];
    const recBlock = supporterRecs.length ? h("div", {}, h("h4", {}, t("coord.package.fromSupporters")),
      h("ul", { class: "resource-pick" }, supporterRecs.map((x) => h("li", {}, h("span", { class: "name" }, x.name),
        h("p", { class: "small muted" }, t("coord.package.recommendedBy", { assignment_id: x.from.filter(Boolean).join(", ") })),
        x.notes.length ? h("ul", { class: "small" }, x.notes.map((n) => h("li", {}, n))) : null,
        addBtn({ resourceId: x.resourceId, name: x.name }, x.name))))) : null;

    const save = btn(t("coord.package.saveDraft"), () => {
      if (!draft.responseIds.length) return problem(where, t("coord.package.pickAtLeastOne"));
      return act(save, () => call("coord.package.compose", { caseId: c.id, version: c.version, responseIds: draft.responseIds, resources: draft.resources.map((r) => ({ resourceId: r.resourceId, note: r.note })) }),
        { ...o, done: () => { packageDrafts.delete(c.id); return reload(t("coord.package.saved"), "now"); } });
    }, "primary", { class: `btn btn-primary${glow ? " btn-glow" : ""}` });

    parts.push(h("h3", {}, t("coord.package.chooseHeading")), count, choose,
      h("h3", {}, t("coord.package.resources")), resList,
      h("div", { class: "resource-adders" },
        h("div", { class: "resource-search" },
          h("div", { class: "resource-search-head" }, h("h4", {}, t("coord.package.addResource")), changeDefaults),
          field("res-q", t("coord.package.searchLabel"), q), results),
        suggBox, recBlock),
      h("div", { class: "btn-row btn-row-end" }, save));
  }

  if (!editable) parts.push(h("p", { class: "muted" }, t("coord.step.packageClosed")));
  parts.push(where);
  return h("div", { class: "package-compose", id: anchor("package"), "data-coach": "package" }, ...parts);
}

/* Preview → approve → send, as a numbered list: what is done is ticked, the next one has the (glowing)
 * button, and what comes after says when it opens. */
/* Package states coloured as Mail colours the same states (the colour audit, 23 November 2026): a draft is
 * waiting on an approver (amber), approved and sent are green, queued to send is blue. Superseded stays plain. */
const PKG_TONE = { draft: "warn", approved: "ok", queued: "primary", sent: "ok" };

function currentPackage(ctx, d, reload, o, glow) {
  const c = d.case;
  const p = d.package;
  const box = h("div", { class: "current-package" });
  const reapproval = p.pkg.status === "draft" && !!d.previousApproval;
  box.appendChild(h("p", { class: "cluster" }, h("strong", {}, t("coord.package.current", { version: String(p.pkg.version) })), " ", h("span", { class: `badge ${PKG_TONE[p.pkg.status] ? `badge-${PKG_TONE[p.pkg.status]}` : ""}` }, label("coord.pkgStatus", p.pkg.status)), " ",
    h("span", { class: "small" }, t("coord.package.summary", { responses: String(p.responses.length), resources: String(p.resources.length) }))));
  if (reapproval && c.status === "cleared") box.appendChild(h("div", { class: "alert alert-info", role: "note" }, t("coord.package.invalidated")));
  const withdrawn = p.resources.filter((r) => r.withdrawn);
  if (withdrawn.length) box.appendChild(h("div", { class: "alert alert-error", role: "alert" }, t("errors.package.resource_withdrawn")));

  const canApprove = p.pkg.status === "draft" && c.status === "cleared" && ctx.can("case.package");
  const approvedNow = ["package_approved", "sending", "sent", "closed", "delivery_problem"].includes(c.status);
  const sent = ["sending", "sent", "closed"].includes(c.status);
  const previewOut = h("div", { class: "package-preview" });
  let hash = null;
  let proof = null;

  const mark = (li, n, state) => {
    li.className = `do-item do-${state}`;
    li.querySelector(".do-num").textContent = state === "done" ? "✓" : String(n);
    li.querySelector(".do-state").replaceChildren(...(state === "done" ? [" (", t("portal.steps.state.done"), ")"] : []));
    return li;
  };
  const item = (n, text, state, ...rest) => mark(h("li", {},
    h("span", { class: "do-num", "aria-hidden": "true" }),
    h("div", { class: "do-main" }, h("p", { class: "do-label" }, text, h("span", { class: "do-state visually-hidden" })), ...rest)), n, state);

  // 1. preview
  const preview = btn([rowIcon("eye"), t("coord.package.preview")], async () => {
    const r = await act(preview, () => call("coord.package.preview", { packageId: p.pkg.id }), o);
    if (!r) return;
    hash = r.contentHash;
    proof = r.previewToken;
    clear(previewOut).append(
      h("h4", {}, t("coord.package.emailPreview")),
      h("p", { class: "small" }, h("strong", {}, t("coord.package.subject")), " ", r.email.subject),
      emailFrame(r.email.html, { title: t("coord.package.emailPreview"), height: 720 }),
      h("details", {}, h("summary", {}, t("coord.package.textVersion")), h("pre", { class: "prewrap small" }, r.email.text)),
      h("h4", {}, t("coord.package.webPreview")),
      webView(r.web));
    if (canApprove) {
      // Previewed: approving is next.
      preview.replaceChildren(rowIcon("eye"), t("coord.package.previewAgain"));
      preview.className = "btn btn-secondary";
      clear(approveSlot).append(approve);
      mark(first, 1, "done");
      mark(second, 2, "now");
    }
    announce(t("coord.package.previewReady"));
    revealPreview(previewOut);
  }, "secondary", { class: `btn ${canApprove ? `btn-primary${glow ? " btn-glow" : ""}` : "btn-secondary"}` });

  // 2. approve (appears once previewed)
  const approve = btn([rowIcon("check"), t("coord.package.approve")], async () => {
    if (!hash) return;
    const ok = await confirmDialog({ title: () => t("coord.package.approve"), body: () => t("coord.package.approveConfirm"), confirmLabel: () => t("coord.package.approve") });
    if (!ok) return;
    await act(approve, () => call("coord.package.approve", { packageId: p.pkg.id, contentHash: hash, version: c.version, previewToken: proof }), { ...o, done: () => reload(t("coord.package.approvedMsg"), "now") });
  }, "primary", { class: `btn btn-primary btn-push${glow ? " btn-glow" : ""}` });
  const approveSlot = h("div", { class: "btn-row" });
  if (canApprove) approveSlot.appendChild(h("p", { class: "small muted" }, t("coord.send.previewFirst")));
  else if (p.pkg.approved_at && p.approvedBy) approveSlot.appendChild(h("p", { class: "small" }, t("coord.package.approvedBy", { name: p.approvedBy, at: when(p.pkg.approved_at) })));

  // 3. send
  const sendSlot = h("div", { class: "btn-row" });
  const cancelSlot = h("div");
  if (c.status === "package_approved" && p.pkg.status === "approved" && ctx.can("case.send")) {
    // Offers still out go with the send, each ticked to start: cancelled, and the supporter told (domain/packages.mjs ›
    // send). The emails are in the preview below with the final one. Cancelling is the dispatcher's (case.dispatch).
    // A sender without it sees the same offers read-only and acknowledges them instead (WF-8) — the
    // server refuses the send while any remain unacknowledged.
    const out = d.assignments.filter((a) => OUTSTANDING.includes(a.status));
    const canCancel = ctx.can("case.dispatch");
    const ticks = new Map((canCancel ? out : []).map((a) => [a.id, h("input", { type: "checkbox", checked: true, id: `cancel-${a.id}` })]));
    let ack = null;
    if (out.length && canCancel) cancelSlot.appendChild(h("fieldset", { class: "send-cancel", "data-send": "cancel" },
      h("legend", {}, t("coord.send.cancel.legend")), h("div", { html: md("coord.send.cancel.body") }),
      h("ul", { class: "proposal-list" }, out.map((a) => h("li", {}, h("label", { class: "check", for: `cancel-${a.id}` }, ticks.get(a.id),
        h("span", {}, h("span", { "data-data": "" }, `${a.assignmentId} · ${a.supporter}`), " ", badge("assignment", a.status))))))));
    if (out.length && !canCancel) {
      ack = h("input", { type: "checkbox", id: "ack-outstanding" });
      cancelSlot.appendChild(h("fieldset", { class: "send-cancel", "data-send": "cancel" },
        h("legend", {}, t("coord.send.cancel.legend")), h("div", { html: md("coord.send.cancel.readonlyBody") }),
        h("ul", { class: "proposal-list" }, out.map((a) => h("li", {}, h("span", {}, h("span", { "data-data": "" }, `${a.assignmentId} · ${a.supporter}`), " ", badge("assignment", a.status))))),
        h("label", { class: "check", for: "ack-outstanding" }, ack, h("span", {}, t("coord.send.cancel.ack")))));
    }
    const send = btn([rowIcon("send"), t("coord.package.send")], async () => {
      const payload = { packageId: p.pkg.id, version: c.version, cancel: [...ticks].filter(([, cb]) => cb.checked).map(([id]) => id),
        ...(ack ? { acknowledgeOutstanding: ack.checked } : {}) };
      const ok = await previewFirst(send, "coord.package.send", payload, { title: () => t("coord.package.send"), intro: () => t("coord.package.sendConfirm"), sendLabel: () => t("coord.package.send") }, o);
      if (!ok) return;
      await act(send, () => call("coord.package.send", payload), { ...o, done: () => reload(t("errors.sent_to_queue"), "now") });
    }, "primary", { class: `btn btn-primary btn-push${glow ? " btn-glow" : ""}` });
    sendSlot.appendChild(send);
  } else if (!approvedNow) sendSlot.appendChild(h("p", { class: "small muted" }, t("coord.send.afterApproval")));
  if (c.status === "delivery_problem" && ctx.can("case.send")) {
    const abandon = btn(t("coord.package.abandon"), async () => {
      const ok = await confirmDialog({ title: () => t("coord.package.abandon"), body: () => t("coord.package.abandonConfirm"), confirmLabel: () => t("coord.package.abandon"), danger: true });
      if (!ok) return;
      await act(abandon, () => call("coord.package.abandon", { caseId: c.id, version: c.version }), { ...o, done: () => reload(t("portal.saved"), anchor("package-current")) });
    }, "danger", { class: "btn btn-danger btn-push" });
    sendSlot.appendChild(abandon);
    // The failed final message, from the case's own mail (caseDetail › outbound): failed means there is
    // a send to retry; queued means a retry is already waiting; sent with a bounce recorded against it
    // means it went out and came back — the same retry takes it (the server puts the package back to
    // queued and requeues the same message), so the button shows for that state too.
    const fin = [...(d.outbound || [])].filter((m) => m.kind === "final_response").pop();
    if (fin && fin.status === "queued") {
      box.appendChild(h("div", { class: "alert alert-info", role: "note" },
        h("p", {}, t("coord.package.requeued")),
        h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: "#/mail" }, t("coord.package.openOps")))));
    } else {
      const actions = h("div", { class: "btn-row" });
      if (fin && (fin.status === "failed" || (fin.status === "sent" && fin.delivery_status === "bounced"))) {
        const retry = btn(t("coord.package.retry"), async () => {
          await act(retry, () => call("coord.package.retry", { caseId: c.id, version: c.version }), { ...o, done: () => reload(t("coord.package.requeued"), anchor("package-current")) });
        }, "primary");
        actions.appendChild(retry);
      }
      const alertLine = h("span", { class: "small", role: "status" });
      const alertOps = btn(t("coord.package.alertOps"), async () => {
        const r = await act(alertOps, () => call("coord.package.alertOps", { caseId: c.id, version: c.version }), o);
        if (!r) return;
        alertOps.remove();
        alertLine.textContent = t(r.sent ? "coord.package.alertSent" : "coord.package.alertAlready");
      }, "secondary");
      actions.append(alertOps, alertLine, h("a", { class: "btn btn-secondary btn-small", href: "#/mail" }, t("coord.package.openOps")));
      box.appendChild(h("div", { class: "alert alert-error", role: "alert" },
        h("p", {}, t("coord.package.deliveryProblem")),
        actions));
    }
  }

  const first = item(1, t("coord.send.sub.preview"), canApprove ? "now" : approvedNow ? "done" : "todo", h("div", { class: "btn-row btn-row-end" }, preview));
  const second = item(2, t("coord.send.sub.approve"), approvedNow ? "done" : "todo", approveSlot);
  const steps = h("ol", { class: "do-list" }, first, second,
    item(3, t("coord.send.sub.send"), sent ? "done" : c.status === "package_approved" || c.status === "delivery_problem" ? "now" : "todo", cancelSlot, sendSlot));
  if (c.status === "sent" && ctx.can("case.send")) {
    const close = btn(t("coord.case.close"), async () => {
      const ok = await confirmDialog({ title: () => t("coord.case.close"), body: () => t("coord.case.closeConfirm"), confirmLabel: () => t("coord.case.close") });
      if (!ok) return;
      await act(close, () => call("coord.close", { caseId: c.id, version: c.version }), { ...o, done: () => reload(t("portal.saved")) });
    }, "primary", { class: `btn btn-primary${glow ? " btn-glow" : ""}` });
    steps.appendChild(item(4, t("coord.send.sub.close"), "now", h("div", { class: "btn-row btn-row-end" }, close)));
  } else if (c.status === "closed") steps.appendChild(item(4, t("coord.send.sub.close"), "done"));
  box.append(steps, previewOut);
  return box;
}

/* What the SPILLer will see on the private page — built from the same package data. */
export function webView(web) {
  return h("div", { class: "web-preview" },
    h("h5", {}, t("response.responses.heading")),
    ...(web.responses || []).map((r, i) => h("article", { class: "card" }, h("h6", {}, t("response.responseLabel", { n: String(i + 1) })), h("div", { class: "prewrap" }, r.body))),
    (web.resources || []).length ? h("h5", {}, t("response.resources.heading")) : null,
    ...(web.resources || []).map((r) => {
      const s = r.snapshot || {};
      return h("article", { class: "card resource-card" }, h("h6", {}, s.name || r.resourceId),
        r.withdrawn ? h("p", { class: "badge badge-danger" }, t("response.resources.unavailable")) : null,
        s.summary ? h("p", {}, s.summary) : null, s.nextStep ? h("p", { class: "small" }, s.nextStep) : null,
        r.note ? h("p", { class: "small muted" }, r.note) : null);
    }));
}

/* ---- messages, replies, history ---- */

/* Every email for this SPILL with its ID and whether it went (portal/receipts.js), re-checked while
 * one is still waiting to go. Someone holding the Mail Queue's permission (ops.queue) also gets
 * the queue's delivery actions on each email here, so a delivery problem is fixed on the screen
 * that shows it (combine candidate 15, 3 December 2026); anyone else sees the list as before. */
function messagesSection(ctx, d) {
  const byAssignment = new Map(d.assignments.map((a) => [a.id, a]));
  const recipient = (m) => {
    if (m.recipient_kind === "submitter") return t("portal.receipt.toSpiller");
    if (m.recipient_kind === "test") return t("portal.receipt.toTest");
    const a = byAssignment.get(m.assignment_id);
    return a ? `${a.supporter || ""} (${a.assignmentId})` : "";
  };
  const note = h("div", { "aria-live": "polite" });
  const opts = { recipient, refresh: async () => (await call("coord.case", { caseId: d.case.id })).outbound,
    onView: (m, el) => viewCaseEmail(d, m, recipient(m), el) };
  if (ctx.can("ops.queue")) opts.actions = (m, refreshList) => caseMailActions(m, refreshList, note);
  return section(t("coord.delivery.heading"), h("p", { class: "small muted" }, t("coord.msg.noAddresses")), note,
    emailReceipts(d.outbound, opts));
}

/* The Mail Queue's delivery actions, on this case's own emails: the same ops.mail.* actions,
 * the same words and the same confirms as the queue (ops.js), under the queue's own permission —
 * the server refuses anyone without ops.queue, so this is a new place for the actions, not a
 * wider door. A final response is never cancellable here, as it is not in the queue: it is
 * stopped from its SPILL (Abandon), and the server refuses it too. */
const mailCancellable = (m) => ["queued", "failed", "held"].includes(m.status) && m.kind !== "final_response";

function caseMailActions(m, refreshList, note) {
  const id = m.display_id || m.displayId || m.id;
  const run = async (label, body, action, payload, btn, { danger = false } = {}) => {
    const ok = await confirmDialog({ title: label, body, confirmLabel: label, danger });
    if (!ok) return;
    const old = [...btn.childNodes];
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.replaceChildren(t("portal.working"));
    try { await call(action, payload); note.replaceChildren(notice(t("ops.queue.doneOne", { id }))); await refreshList(); }
    catch (e) { showError(e, note); }
    finally { if (btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };
  // Send now: the message's time becomes now; what that means depends on the sending mode.
  const sendNow = async (btn) => {
    const ok = await confirmDialog({ title: () => t("ops.mail.sendNow"), body: () => t("ops.queue.sendNowConfirm", { id }), confirmLabel: () => t("ops.mail.sendNow") });
    if (!ok) return;
    const old = [...btn.childNodes];
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    btn.replaceChildren(t("portal.sending"));
    try {
      const x = await call("ops.mail.sendNow", { id: m.id });
      const mode = ["paused", "captured", "test"].includes(x.mode) ? x.mode : "live";
      note.replaceChildren(notice(t(`ops.queue.sendNowDone.${mode}`, { id })));
      await refreshList();
    } catch (e) { showError(e, note); }
    finally { if (btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };
  const b = [];
  if (m.status === "queued") b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => sendNow(e.currentTarget) }, t("ops.mail.sendNow")));
  if (m.status === "held") b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => run(() => t("ops.mail.release"), () => t("ops.queue.releaseConfirm", { id }), "ops.mail.release", { id: m.id }, e.currentTarget) }, t("ops.mail.release")));
  if (m.status === "failed") b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => run(() => t("ops.mail.retry"), () => t("ops.queue.retryConfirm", { id }), "ops.mail.retry", { id: m.id }, e.currentTarget) }, t("ops.mail.retry")));
  if (mailCancellable(m)) b.push(h("button", { type: "button", class: "btn btn-quiet btn-small", onclick: (e) => run(() => t("ops.mail.cancel"), () => t("ops.queue.cancelConfirm", { id }), "ops.mail.cancel", { id: m.id }, e.currentTarget, { danger: true }) }, t("ops.mail.cancel")));
  if (m.status === "uncertain") {
    b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => run(() => t("ops.mail.markSent"), () => t("ops.queue.reconcileSentConfirm", { id }), "ops.mail.reconcile", { id: m.id, found: true }, e.currentTarget) }, t("ops.mail.markSent")));
    b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => run(() => t("ops.mail.markUnsent"), () => t("ops.queue.reconcileUnsentConfirm", { id }), "ops.mail.reconcile", { id: m.id, found: false }, e.currentTarget) }, t("ops.mail.markUnsent")));
  }
  return b;
}

/* The Supporter cell of the Offer list: the name (with its test badge), the sensitive-load
 * mark beside it, and, under it, the View Form pill — a small button in the portal's button style, not a text link, so it stands apart from the name (the owner, 3 December 2026). The pill shows when the person has a form the pop-up can open (formsOnFile, which
 * the server works out under the same testing rule the pop-up reads by); with no form on file
 * there is no pill, and the Why column already states both forms missing, the screen's existing
 * way of naming a missing item. */
function supporterCell(x, caseId) {
  const name = x.isTest ? h("span", {}, x.name, " ", h("span", { class: "badge badge-warn" }, t("coord.match.testAccount"))) : x.name;
  if (!x.formsOnFile) return h("span", {}, name, sensitiveMark(x));
  const link = h("a", { href: "#", class: "btn btn-secondary btn-small" }, t("coord.match.viewForm"));
  link.addEventListener("click", (e) => { e.preventDefault(); viewPersonForms(x, caseId, link); });
  return h("span", {}, name, sensitiveMark(x), h("br", {}), link);
}

/* The questions the pop-up lists for one form: the ones on the definition the response was
 * answered on, in its order, with any question — or matrix row — the form has gained since
 * (its current definition) added at the end. Nothing the person answered moves or changes;
 * the gained ones simply have no answer to show. */
function formsQuestions(f) {
  const filed = allQuestions(f.def);
  const current = f.currentDef ? allQuestions(f.currentDef) : [];
  const now = new Map(current.map((q) => [q.id, q]));
  const seen = new Set();
  const out = [];
  for (const q of filed) {
    seen.add(q.id);
    const c = now.get(q.id);
    if (q.type === "matrix" && c && c.type === "matrix") {
      const ids = new Set((q.rows || []).map((r) => r.id));
      const gained = (c.rows || []).filter((r) => !ids.has(r.id));
      out.push(gained.length ? { ...q, rows: [...(q.rows || []), ...gained] } : q);
    } else out.push(q);
  }
  for (const q of current) if (!seen.has(q.id)) out.push(q);
  return out;
}

/* One form's answers in the pop-up, in the Form Answers view's layout: a matrix answer shows
 * each row with the level the person picked; any other answer shows as its text. What the
 * person did not answer shows too, as "Not answered" in the same list, so a missing topic
 * reads as missing rather than not being there at all (the owner, 3 December 2026). The
 * unanswered rows are colour-coded in the site's error colour (portal-admin.css,
 * .not-answered) so the gaps read at a glance (the owner, 3 December 2026). */
function personFormAnswers(f) {
  const files = new Map((f.files || []).map((x) => [x.id, x]));
  const items = [];
  for (const q of formsQuestions(f)) {
    const v = (f.answers || {})[q.id];
    let answer;
    if (q.type === "matrix") {
      const vals = v && typeof v === "object" ? v : {};
      const level = (val) => { const opt = (q.options || []).find((o) => o === val); return opt && opt.includes(" \u2014 ") ? opt.slice(0, opt.indexOf(" \u2014 ")) : val; };
      answer = h("dl", { class: "answer-grid" }, (q.rows || []).map((row) => vals[row.id]
        ? [h("dt", { "data-data": "" }, row.label), h("dd", { "data-data": "" }, level(vals[row.id]))]
        : [h("dt", { "data-data": "", class: "not-answered-row" }, row.label), h("dd", { class: "not-answered" }, t("coord.match.notAnswered"))]));
    } else {
      const text = answerText(q, v, { fileLabel: (id) => (files.get(id) || {}).name || "" });
      answer = text ? h("span", { class: "prewrap", "data-data": "" }, text) : h("span", { class: "not-answered" }, t("coord.match.notAnswered"));
    }
    items.push(h("dt", { "data-data": "" }, q.label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")), h("dd", {}, answer));
  }
  return h("dl", { class: "answers" }, items);
}

/* A candidate's filed forms, from the View Form link on the Offer list: their newest Coverage &
 * Comfort and Resource Experience answers. A form with nothing filed says so, in the words the
 * list itself uses for it. */
async function viewPersonForms(x, caseId, opener) {
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const body = h("div", { class: "dialog-body" }, loadingState(t("coord.match.formsLoading")));
  const dlg = h("dialog", { class: "mail-preview", "aria-labelledby": "person-forms-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "person-forms-title" }, t("coord.match.formsTitle", { name: x.name })), close),
    body);
  close.addEventListener("click", () => closeDialog(dlg));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.appendChild(dlg);
  openDialog(dlg, opener);
  /* Each form's block: its answers, and — while a redo request stands (domain/form-redo.mjs) —
   * the request's who and when with the answers marked as the previous ones; otherwise the
   * Request Redo press that asks for fresh ones. The forms are fetched once: a request ends
   * the person's candidacy, so coord.personForms (scoped to candidates) would refuse a
   * refetch — after a request lands, the pop-up marks the form from the answer it was given
   * and draws again from what it already holds. */
  let forms = null;
  const draw = async () => {
    if (!forms) {
      let r;
      try { r = await call("coord.personForms", { caseId, personId: x.personId }); }
      catch (e) { closeDialog(dlg); errorPopup(e.message || String(e)); return; }
      forms = r.forms;
    }
    const parts = [];
    for (const f of forms) {
      const title = f.title || (DEFAULT_FORMS[f.key] || {}).title || f.key;
      parts.push(h("h3", {}, title));
      if (f.redo) parts.push(h("p", { class: "muted small" }, t("coord.match.redo.state", { name: f.redo.by, date: whenBrief(f.redo.at) })));
      if (!f.answers) { parts.push(h("p", { class: "muted" }, t(`coord.match.missing.${f.key}`))); continue; }
      if (f.redo) parts.push(h("p", {}, h("span", { class: "badge" }, t("coord.match.redo.previous"))));
      else parts.push(h("p", { class: "muted small" }, t("coord.match.formSent", { when: whenBrief(f.submittedAt) })));
      parts.push(personFormAnswers(f));
      if (!f.redo) {
        const b = btn(t("coord.match.redo.request"), null, "secondary");
        b.addEventListener("click", async () => {
          const payload = { personId: x.personId, formKey: f.key };
          const go = await previewFirst(b, "coord.formsRedo", payload,
            { title: () => t("coord.match.redo.request"), intro: () => t("coord.match.redo.confirm", { name: x.name, form: title }) }, { where: body });
          if (!go) return;
          await act(b, () => call("coord.formsRedo", payload), { where: body, done: (res) => {
            const mine = (res && res.people && res.people[0]) || {};
            const st = (mine.redoState || []).find((s) => s.formKey === f.key) || (mine.standingState || []).find((s) => s.formKey === f.key);
            if (st) f.redo = { by: st.by, at: st.at };
            return draw();
          } });
        });
        parts.push(h("div", { class: "btn-row" }, b));
      }
    }
    clear(body).append(...parts);
  };
  await draw();
}

/* One email from the list above, opened to read. The server hands back the email itself where
 * a copy was kept — Development Mode's mailbox holds it exactly as rendered, and an email still
 * waiting is drawn from what is stored (coord.email). A sent email's body was never kept, so
 * the pop-up shows its subject and sending details and says so, in the same shell. */
async function viewCaseEmail(d, m, who, opener) {
  let e;
  try { e = (await call("coord.email", { caseId: d.case.id, messageId: m.id })).email; }
  catch (err) { errorPopup(err.message || String(err)); return; }
  const title = t("portal.mailPreview.viewOne", { id: e.id });
  if (e.html) {
    showEmails({ previews: [{ id: e.id, kind: e.kind, to: { kind: m.recipient_kind, name: who }, isTest: !!m.is_test,
      status: e.status, sentAt: e.sentAt, notBefore: m.not_before, subject: e.subject, html: e.html }] }, opener, { title });
    return;
  }
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const goes = e.status === "sent" && e.sentAt ? t("portal.mailPreview.sentAt", { when: whenShort(e.sentAt) }) : statusLabel("outbound", e.status);
  const dlg = h("dialog", { class: "mail-preview", "aria-labelledby": "case-email-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "case-email-title" }, title), close),
    h("div", { class: "dialog-body" },
      h("dl", { class: "mail-preview-meta" },
        h("dt", {}, t("portal.mailPreview.to")), h("dd", { "data-data": "" }, who || "—"),
        h("dt", {}, t("portal.mailPreview.subject")), h("dd", { "data-data": "" }, e.subject || "—"),
        h("dt", {}, t("portal.mailPreview.kind")), h("dd", {}, kindLabel(e.kind)),
        h("dt", {}, t("portal.mailPreview.when")), h("dd", {}, goes),
        h("dt", {}, t("portal.receipt.idLabel")), h("dd", {}, h("code", {}, e.id))),
      h("p", {}, t("portal.receipt.noBody"))));
  close.addEventListener("click", () => closeDialog(dlg));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.appendChild(dlg);
  openDialog(dlg, opener);
}

/* Replies & Exceptions for this SPILL, with the triage actions in place for this case's own
 * items (combine candidate 16, 3 December 2026): Resolve on a reply, File / Dismiss on an
 * exception — the same actions, under the same permissions, as Replies & Exceptions (#/triage),
 * which stays the cross-case queue for unlinked items. Restricted replies get no controls here
 * for anyone: they are leadership's, reached through the link below, exactly as before (the
 * server refuses them to anyone without leadership.read in any case). Both actions sit outside
 * the claim rule, as they do in triage. An action settles its own row where it stands — a
 * resolved reply stays listed under its new badge, a settled exception leaves the list — so
 * the rest of the page is not drawn again and the reader keeps their place. */
function repliesSection(ctx, d) {
  const top = statusRegion();
  const list = h("ul", { class: "case-replies-list" });
  const sec = section(t("coord.case.replies"), top, list, h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: "#/triage" }, t("coord.case.openTriage"))));
  const settled = () => clear(top).appendChild(notice(t("portal.saved")));
  const FILEABLE = ["offered", "accepted", "revision_requested", "submitted", "approved_response"];

  const replyRow = (x) => {
    let statusBadge = badge("inbound", x.status === "resolved" ? "resolved" : "triage");
    const li = h("li", {},
      h("p", { class: "cluster small" }, h("strong", {}, label("coord.triage.kind", x.kind)), " ", whenShort(x.created_at), " ", statusBadge, " ",
        x.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
        x.restricted ? h("span", { class: "badge badge-danger" }, t("coord.triage.restricted")) : null),
      h("div", { class: "prewrap small" }, x.body));
    if (ctx.can("case.triage") && x.status !== "resolved" && !x.restricted) {
      let row;
      const resolve = btn(t("coord.triage.resolve"), async () => {
        const note = await confirmDialog({ title: () => t("coord.triage.resolve"), input: { label: () => t("coord.triage.resolution"), multiline: true, required: true }, confirmLabel: () => t("coord.triage.resolve") });
        if (!note) return;
        await act(resolve, () => call("coord.triage.resolve", { id: x.id, resolution: note }), { where: top, done: () => {
          x.status = "resolved";
          const fresh = badge("inbound", "resolved");
          statusBadge.replaceWith(fresh); statusBadge = fresh;
          row.remove();
          settled();
        } });
      }, "primary", { class: "btn btn-primary btn-small" });
      row = h("div", { class: "btn-row" }, resolve);
      li.appendChild(row);
    }
    return li;
  };

  const exceptionRow = (x) => {
    const li = h("li", {},
      h("p", { class: "cluster small" }, h("strong", {}, label("coord.inbound.class", x.classification)), " ", whenShort(x.received_at), " ", badge("inbound", "exception"), " ",
        x.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null),
      h("p", { class: "small muted" }, reasonText(x.reason)), h("div", { class: "prewrap small" }, x.body_text));
    if (ctx.can("inbound.resolve")) {
      const drop = () => {
        const i = d.exceptions.indexOf(x); if (i >= 0) d.exceptions.splice(i, 1);
        li.remove(); settled();
        if (!list.querySelector("li")) list.replaceWith(h("p", { class: "muted" }, t("coord.triage.noneWaiting")));
      };
      /* The assignments the reply can be filed under are fetched fresh at press time, as the
       * triage File dialog fetches them: this case's own, in the same five statuses. */
      const file = btn(t("coord.triage.attach"), async () => {
        let options = [];
        try { const cd = await call("coord.case", { caseId: d.case.id }); options = cd.assignments.filter((a) => FILEABLE.includes(a.status)); }
        catch (e) { showError(e, top); return; }
        if (!options.length && !x.assignment_id) { errorPopup(t("coord.triage.noAssignment")); return; }
        const own = d.assignments.find((a) => a.id === x.assignment_id);
        const choices = options.length ? options : [{ id: x.assignment_id, assignmentId: own ? own.assignmentId : "", supporter: own ? own.supporter : "" }];
        const sel = h("select", { id: `file-${x.id}` }, choices.map((a) => h("option", { value: a.id, selected: a.id === x.assignment_id }, `${a.assignmentId}${a.supporter ? ` · ${a.supporter}` : ""}`)));
        const ok = await confirmDialog({ title: () => t("coord.triage.attach"), body: h("div", {}, h("p", { class: "small" }, t("coord.triage.attachBody")), field(sel.id, t("coord.triage.assignment"), sel)), confirmLabel: () => t("coord.triage.attachConfirm") });
        if (!ok) return;
        await act(file, () => call("coord.inbound.resolve", { id: x.id, resolution: "file_response", assignmentId: sel.value }), { where: top, done: drop });
      }, "primary", { class: "btn btn-primary btn-small" });
      const dismiss = btn(t("coord.triage.ignore"), async () => {
        const ok = await confirmDialog({ title: () => t("coord.triage.ignore"), confirmLabel: () => t("coord.triage.ignore") });
        if (!ok) return;
        await act(dismiss, () => call("coord.inbound.resolve", { id: x.id, resolution: "dismiss" }), { where: top, done: drop });
      }, "secondary", { class: "btn btn-secondary btn-small" });
      li.appendChild(h("div", { class: "btn-row" }, file, dismiss));
    }
    return li;
  };

  list.append(...d.triage.map(replyRow), ...d.exceptions.map(exceptionRow));
  return sec;
}
function historySection(d) {
  const row = (e) => h("li", {}, h("span", { class: "muted small" }, whenShort(e.at)), " · ", h("strong", {}, label("coord.event", e.event)), " · ",
    h("span", { class: "small" }, e.actor || label("coord.actorKind", e.actor_kind)));
  const list = h("ol", { class: "history-list" }, d.history.map(row));
  const parts = [h("summary", {}, h("h2", { class: "inline-heading" }, t("coord.history.heading"))), list];
  // A long case's history arrives a page at a time (coord.case sends the first page); this
  // brings the next page in, in place, until every event is on the screen.
  if (d.historyHasMore) {
    const more = btn(t("portal.updates.showMore"), async () => {
      const last = d.history[d.history.length - 1];
      const r = await act(more, () => call("coord.caseHistory", { caseId: d.case.id, afterId: last ? last.id : null }), {});
      if (!r) return;
      d.history.push(...r.history);
      d.historyHasMore = r.historyHasMore;
      list.replaceChildren(...d.history.map(row));
      if (!d.historyHasMore) more.remove();
    }, "quiet", { class: "btn btn-quiet" });
    parts.push(more);
  }
  return h("details", { class: "card history" }, ...parts);
}

/* ---------------------------------------------------------------- triage */

async function renderTriage(ctx) {
  if (!ctx.can("case.triage")) return denied();
  const data = await call("coord.triage");
  const top = statusRegion();
  const noneText = data.replyChannelLive ? t("coord.triage.noneWaiting") : t("coord.triage.notConnected");
  /* An action takes its row out of the list where it stands (the mail queue's way): the rest of
   * the page — the other list, the scroll, the reader's place — is not drawn again. When the
   * last row of a list goes, the list gives way to the "nothing waiting" line. */
  const drop = (li, list) => () => {
    li.remove();
    if (!list.querySelector("li")) list.replaceWith(h("p", { class: "muted" }, noneText));
    clear(top).appendChild(notice(t("portal.saved")));
  };

  const triageList = h("ul", { class: "triage-list" });
  const triage = (data.triage || []).map((x) => {
    const where = statusRegion();
    let li;
    const resolve = btn(t("coord.triage.resolve"), async () => {
      const note = await confirmDialog({ title: () => t("coord.triage.resolve"), input: { label: () => t("coord.triage.resolution"), multiline: true, required: true }, confirmLabel: () => t("coord.triage.resolve") });
      if (!note) return;
      await act(resolve, () => call("coord.triage.resolve", { id: x.id, resolution: note }), { where, done: drop(li, triageList) });
    }, "primary", { class: "btn btn-primary btn-small" });
    li = h("li", { class: "card" },
      h("p", { class: "cluster" }, h("strong", {}, label("coord.triage.kind", x.kind)), " ", x.spill_id ? h("a", { href: `#/cases/${x.case_id}` }, x.spill_id) : null, " ", whenShort(x.created_at), " ",
        x.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
        x.restricted ? h("span", { class: "badge badge-danger" }, t("coord.triage.restricted")) : null),
      h("div", { class: "message-box small" }, x.body || ""), h("div", { class: "btn-row" }, resolve), where);
    return li;
  });
  triageList.append(...triage);

  const canResolve = ctx.can("inbound.resolve");
  const exceptionList = h("ul", { class: "triage-list" });
  const exceptions = (data.exceptions || []).map((x) => {
    const where = statusRegion();
    const row = h("div", { class: "btn-row" });
    let li;
    if (canResolve) {
      const file = btn(t("coord.triage.attach"), async () => {
        let options = [];
        if (x.case_id) {
          try { const cd = await call("coord.case", { caseId: x.case_id }); options = cd.assignments.filter((a) => ["offered", "accepted", "revision_requested", "submitted", "approved_response"].includes(a.status)); }
          catch (e) { showError(e, where); return; }
        }
        if (!options.length && !x.assignment_uuid) { errorPopup(t("coord.triage.noAssignment")); return; }
        const sel = h("select", { id: `file-${x.id}` }, (options.length ? options : [{ id: x.assignment_uuid, assignmentId: x.assignment_id, supporter: "" }]).map((a) => h("option", { value: a.id, selected: a.id === x.assignment_uuid }, `${a.assignmentId}${a.supporter ? ` · ${a.supporter}` : ""}`)));
        const ok = await confirmDialog({ title: () => t("coord.triage.attach"), body: h("div", {}, h("p", { class: "small" }, t("coord.triage.attachBody")), field(sel.id, t("coord.triage.assignment"), sel)), confirmLabel: () => t("coord.triage.attachConfirm") });
        if (!ok) return;
        await act(file, () => call("coord.inbound.resolve", { id: x.id, resolution: "file_response", assignmentId: sel.value }), { where, done: drop(li, exceptionList) });
      }, "primary", { class: "btn btn-primary btn-small", disabled: !x.case_id && !x.assignment_uuid });
      const dismiss = btn(t("coord.triage.ignore"), async () => {
        const ok = await confirmDialog({ title: () => t("coord.triage.ignore"), confirmLabel: () => t("coord.triage.ignore") });
        if (!ok) return;
        await act(dismiss, () => call("coord.inbound.resolve", { id: x.id, resolution: "dismiss" }), { where, done: drop(li, exceptionList) });
      }, "secondary", { class: "btn btn-secondary btn-small" });
      /* An email linked to no SPILL has no assignment to file under, so the button stands
       * greyed — but a press on it is answered with why, the claim piece's way: the wrap
       * (portal.css › .claim-hint) takes the press the disabled button cannot, and the
       * note — anchored to the button, so it never covers it (ui.js › placeClaimStack) —
       * carries the same words the filing press itself would have met
       * (coord.triage.noAssignment). The button stays unusable for filing throughout. */
      if (!x.case_id && !x.assignment_uuid) {
        const wrap = h("span", { class: "claim-hint" }, file);
        wrap.addEventListener("click", () => cornerNote(t("coord.triage.attach"), t("coord.triage.noAssignment"), wrap));
        row.append(wrap, dismiss);
      } else row.append(file, dismiss);
    }
    li = h("li", { class: "card" },
      h("p", { class: "cluster" }, h("strong", {}, label("coord.inbound.class", x.classification)), " ", whenShort(x.received_at), " ",
        x.spill_id ? h("a", { href: `#/cases/${x.case_id}` }, x.spill_id) : null, " ", x.assignment_id ? h("span", { class: "badge" }, x.assignment_id) : null, " ",
        x.practice_id ? h("span", { class: "badge" }, x.practice_id) : null, " ",
        x.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null),
      h("p", { class: "small" }, h("strong", {}, t("coord.triage.reason")), " ", reasonText(x.reason)),
      x.subject ? h("p", { class: "small" }, h("strong", {}, t("coord.triage.subject")), " ", x.subject) : null,
      h("div", { class: "message-box small" }, x.body_text || ""), row, where);
    return li;
  });
  exceptionList.append(...exceptions);

  page(t("coord.triage.heading"), top,
    section(t("coord.triage.itemsHeading"), triage.length ? triageList : h("p", { class: "muted" }, noneText)),
    section(t("coord.triage.exceptionsHeading"), exceptions.length ? exceptionList : h("p", { class: "muted" }, noneText)));
}
