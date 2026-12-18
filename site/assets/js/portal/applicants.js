/* Portal screens: Applicants (#/applicants). Membership's view of Student Supporter applications.
 *
 *   Everyone      the applicants list: everyone, in a fold for each stage, open (active and withdrawn folded
 *                 shut at the bottom); filtered by stage, session or a search; copy the addresses; CSV.
 *   Check-in      one session's sign-ups as a tick list: mark who came (which opens their forms); below them,
 *                 every session with how many are coming, came and missed. (That table, and the per-stage
 *                 counts, lived on an Overview of Applicants' own until 3 December 2026, when the two
 *                 Overview dashboards combined: the counts are on Supporters › Overview now, and this
 *                 page kept the session table.)
 *   Form answers  every response to one form this program year; one response opens in full.
 *   One applicant their application first while it waits for review; Previous and Next through their stage, and
 *                 the next application waiting on you, a click away (applicantNav);
 *                 then the decision, contact, training, onboarding, emails and history. ⚙ beside the name corrects
 *                 or overrides anything.
 * Reading needs applicants.read; any change needs applicants.manage. The server checks both. */

import { call } from "../lib/api.js";
import { busy } from "../lib/dom.js";
import { emailReceipts } from "./receipts.js";
import { previewSend, withHold, sentOrHeld } from "./mail-preview.js";
import { reminderRow, reminderButton, reminderLineEl, reminderBulk } from "./reminders.js";
import { activationSection, recordSections, suspendSection } from "./membership.js";
import { intranetBadge, historyStrip } from "./people.js";
import { importedSection, importedCallout } from "./application-import.js";
import { tabsMore, pageMenu } from "./menus.js";
import { overrideButtons, openOverrideDialog, sessionOptions } from "./person-edit.js";
import { h, t, md, page, section, table, when, whenBrief, whenShort, sinceAction, notice, showError, confirmDialog, field, statusLabel, clear, announce, journey, onboardingSteps, downloadText,
  openDialog, closeDialog, reqMark, titleTools, foldCard, yourTurn, emptyNote, listBar, applicantNeedsYou, APPLICANT_STAGE_TONE as STAGE_TONE } from "./ui.js";
import { sessionWhen, sessionShort, sessionEnd, answerText, allQuestions, FORM_KEYS, DEFAULT_FORMS } from "/shared/forms.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { CAMPUS } from "/shared/campus.generated.mjs";
import { remembered } from "./choices.js";
import { readState, isRouterOwnedError } from "../lib/read-state.js";

const STAGES = ["review", "invited", "no_show", "forms", "connect", "practice", "active", "declined", "withdrawn"];
// Form Answers behind ⋯ (the owner, 19 October 2026: "the overview for Applicants isn't super useful. Hide
// them in the 3 dots"). The Overview tab itself went on 3 December 2026 (see the header note).
const TABS = ["list", "checkin", "responses"];
const HIDDEN_TABS = ["responses"];
const REQS = ["training", "topic_form", "resource_form", "onboarding_form", "rrr", "agreement"];

const stageBadge = (s) => h("span", { class: `badge ${STAGE_TONE[s] ? `badge-${STAGE_TONE[s]}` : ""}` }, statusLabel("applicant", s));
const testBadge = (row) => (row.isTest ? h("span", { class: "badge badge-warn" }, t("applicants.test")) : null);
const activeBadge = (row) => (row.group === "actives" ? h("span", { class: "badge badge-ok" }, statusLabel("annual", "Active")) : null);
// Every session has the same name, so a list says when theirs is, and only while training is still ahead of them (the
// owner, 19 October 2026: "This session information isn't really valauble or useful").
const sessionDay = (s) => (s ? h("span", { "data-data": "" }, sessionShort(s)) : "—");
const BEFORE_TRAINING = ["review", "invited", "no_show"];
/* A stage's applications in the order its fold lists them, which Previous and Next follow on an applicant's page: the
 * ones waiting for review oldest first, as a queue; the rest newest first, as the server sends them. */
const inOrder = (stage, rows) => (stage === "review" ? [...rows].sort((x, y) => new Date(x.appliedAt) - new Date(y.appliedAt)) : rows);
const sessionLine = (s) => (s ? h("span", {}, h("strong", { "data-data": "" }, s.name), " ", h("span", { class: "muted small", "data-data": "" }, sessionWhen(s))) : "—");

/* The views on the band under the title, Form Answers behind ⋯, and Send Reminders at the strip's end on every one of
 * them (the owner, 16 October 2026: "the send reminders button should be in any area not just in overview … Form
 * answers can just be a hidden behind 3 dots"). What a send says goes in the live region after the strip. */
function tabBar(ctx, active) {
  const said = h("div", { class: "view-tabs-said", "aria-live": "polite" });
  const remind = ctx.can("applicants.manage") ? reminderBulk(ctx, ["application", "onboarding"], { where: said }) : null;
  // Behind ⋯ with Form Answers: Imported Applications and the applications settings, things used now and then.
  const moreItems = [{ label: t("applicants.import.open"), icon: "upload", run: (btn) => openImported(ctx, btn) },
    ctx.can("settings.membership") ? { label: t("applicants.menu.settings"), icon: "gear", href: "#/ops/settings?set=settings.membership" } : null];
  const row = tabsMore({ label: t("applicants.tabsLabel"), active, extra: [remind], moreItems,
    tabs: TABS.map((x) => ({ id: x, label: t(`applicants.tab.${x}`), href: `#/applicants${x === "list" ? "" : `?tab=${x}`}`, more: HIDDEN_TABS.includes(x) })) });
  return [row, said];
}

async function downloadCsv(what) {
  try { const r = await call("applicants.csv", { what }); downloadText(r.filename, r.csv); }
  catch (e) { showError(e); }
}

/* ---------------- overview ---------------- */

/* Imported Applications open in a pop-up from the views' ⋯ (the owner, 11 October 2026: "Imported applications should
 * just appear as a settings icon and not as a permanent thing on the bottom"; 16 October, of the icon and Settings beside
 * the status line: "These 2 things still feel awkwardly placed"). #/applicants?imported=1 opens it. */
async function openImported(ctx, opener = null) {
  let body;
  // What an import did shows above the list, where the people it added now are: Membership ›
  // Onboarding for a caller who may open Membership (the combine, 3 December 2026), this
  // section's own list for an applicants-only caller.
  const done = async (msg) => { closeDialog(d); if (ctx.can("membership.read")) ctx.navigate("/membership?tab=pipeline"); else { history.replaceState(history.state, "", "#/applicants"); await renderList(ctx, new URLSearchParams(), msg); } };
  try { body = await importedSection(ctx, done); }
  catch (e) { showError(e); return; }
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "imported-dialog", "aria-labelledby": "imported-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "imported-title" }, t("applicants.import.heading")), close),
    h("div", { class: "dialog-body" }, body));
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  // The section's own heading repeats the dialog's.
  const inner = body.querySelector("h2");
  if (inner) inner.remove();
  document.body.appendChild(d);
  openDialog(d, opener);
}

/* ---------------- everyone ---------------- */

/* Set by the list's own form when it is sent with every filter cleared: that arrival at a bare
 * address is the clearing itself, not a fresh arrival, so nothing is restored into it. */
let listCleared = false;

async function renderList(ctx, params, flash = null) {
  // The filters are remembered (choices.js): an address that names one wins; one that names none
  // opens with the ones last left chosen. What is drawn is what is kept.
  const choices = remembered(ctx, "applicants");
  const named = params.get("stage") !== null || params.get("session") !== null || params.get("q") !== null;
  const saved = !named && !listCleared ? choices.get() : null;
  listCleared = false;
  const stage = STAGES.includes(params.get("stage")) ? params.get("stage") : saved && STAGES.includes(saved.stage) ? saved.stage : "";
  let session = params.get("session") || (saved && saved.session) || "";
  const q = params.get("q") || (saved && saved.q) || "";
  choices.set({ stage, session, q });
  // The imported applicants' transition email, at the top while anyone is still to have it (application-import.js).
  let r, o, moved;
  try {
    [r, o, moved] = await Promise.all([call("applicants.list", { stage, session, q }), call("applicants.overview"),
      importedCallout(ctx, (msg) => renderList(ctx, params, msg))]);
    // A remembered session the overview no longer names is not a filter any more: ask again without it.
    if (session && !(o.sessions || []).some((s) => s.id === session)) { session = ""; r = await call("applicants.list", { stage, session, q }); choices.set({ stage, session, q }); }
  } catch (e) {
    if (isRouterOwnedError(e)) throw e;
    // A failed live redraw leaves the drawn list as it was (the router's rule): rethrow then.
    if (document.getElementById("main")?.querySelector("#f-stage, #f-q")) throw e;
    // A failed read is the read-state piece's `failed` state, never the list's empty wording.
    return page(t("applicants.heading"), tabBar(ctx, "list"), readState({ state: "failed", onRetry: () => ctx.navigate(`/applicants?tab=list&r=${Date.now()}`) }));
  }
  const rows = r.applicants || [];

  const stageSel = h("select", { id: "f-stage" }, h("option", { value: "" }, t("applicants.filter.all")), STAGES.map((s) => h("option", { value: s, selected: s === stage }, statusLabel("applicant", s))));
  const sessionSel = h("select", { id: "f-session" }, h("option", { value: "" }, t("applicants.filter.allSessions")),
    o.sessions.map((s) => h("option", { value: s.id, selected: s.id === session }, s.session ? `${s.session.name} · ${sessionWhen(s.session)}` : s.id)));
  const search = h("input", { type: "search", id: "f-q", value: q, autocomplete: "off" });
  // Who has withdrawn goes in a fold at the bottom, out of the way (the owner, 16 October 2026: "hide applicants who
  // ahve withdrawn, they should be placed in a drop down on the bottom"), and so does who is already active (the owner,
  // 17 October 2026: "move all of the active people to the bottom under a tab that is closed by default like withdrawn"),
  // unless that's the list asked for.
  const FOLDED = ["active", "withdrawn"].filter((x) => x !== stage);
  const folds = FOLDED.map((x) => ({ stage: x, rows: rows.filter((y) => y.stage === x) })).filter((f) => f.rows.length);
  const here = rows.filter((x) => !FOLDED.includes(x.stage));
  // The rest sorted by stage, each in a fold that starts open (the owner, 19 October 2026: "For applicants let's instead
  // have it sorted into tabs that are open by default"), in the order they move through. A list of one stage is one table.
  const groups = stage ? [] : STAGES.filter((x) => !FOLDED.includes(x)).map((x) => ({ stage: x, rows: inOrder(x, here.filter((y) => y.stage === x)) })).filter((g) => g.rows.length);
  const out = h("div", { "aria-live": "polite" });
  // The count above and Copy here cover everyone the list returned, the folded Active and
  // Withdrawn rows included: they are on this page, and "these" used to leave them out silently.
  const copy = () => {
    const list = rows.map((x) => x.email).join(", ");
    if (!rows.length) return;
    navigator.clipboard.writeText(list).then(() => out.replaceChildren(notice(t("applicants.copied", { n: String(rows.length) })))).catch(() => {
      const ta = h("textarea", { rows: 3, readonly: true, "aria-label": t("applicants.copyEmails") }, list);
      out.replaceChildren(h("p", { class: "alert alert-info" }, t("applicants.copyFailed")), ta);
      ta.select();
    });
  };
  const more = pageMenu({ label: t("applicants.listTools"), items: [
    { label: t("applicants.copyEmails"), icon: "mail", run: copy },
    { label: t("applicants.csv"), icon: "download", run: () => downloadCsv("applicants") },
  ] });
  const countEl = h("span", { class: "list-count" }, t("applicants.filter.count", { n: String(rows.length) }));
  const filters = listBar({ form: h("form", { role: "search", "aria-label": t("applicants.tab.list") }), search, searchLabel: t("applicants.filter.search"),
    filters: [[stageSel, t("applicants.filter.stage")], [sessionSel, t("applicants.filter.session")]],
    end: [countEl, more] });
  filters.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = new URLSearchParams({ tab: "list" });
    if (stageSel.value) p.set("stage", stageSel.value);
    if (sessionSel.value) p.set("session", sessionSel.value);
    if (search.value.trim()) p.set("q", search.value.trim());
    if (!stageSel.value && !sessionSel.value && !search.value.trim()) listCleared = true;
    ctx.navigate(`/applicants?${p}`);
  });
  for (const s of [stageSel, sessionSel]) s.addEventListener("change", () => filters.requestSubmit());

  const cols = [
    { label: t("applicants.col.name"), sort: (x) => x.name, cell: (x) => h("span", { class: "cluster" }, h("a", { href: `#/applicants/${x.id}`, "data-data": "" }, x.name), " ", testBadge(x)) },
    { label: t("applicants.col.email"), sort: (x) => x.email, cell: (x) => x.email },
    { id: "stage", label: t("applicants.col.stage"), sort: (x) => statusLabel("applicant", x.stage), cell: (x) => stageBadge(x.stage) },
    { id: "training", label: t("applicants.col.training"), sort: (x) => (x.session ? `${x.session.date || ""} ${x.session.start || ""}` : ""), cell: (x) => sessionDay(x.session) },
    { label: t("applicants.col.forms"), sort: (x) => (x.formsNeeded ? x.formsDone : null), cell: (x) => (x.formsNeeded ? t("applicants.forms.count", { done: String(x.formsDone), total: String(x.formsNeeded) }) : "—") },
    // Days since last action under when they applied (the owner, 20 October 2026), a column every view keeps.
    { label: t("applicants.col.applied"), sort: (x) => x.appliedAt, cell: (x) => h("span", {}, whenBrief(x.appliedAt), sinceAction(x.lastActionAt)) },
    /* Every row carries its way in as a blue button, not the name link alone (the owner,
     * 6 December 2026, the missing-buttons audit). The button opens the same applicant page
     * the name opens; its word is Review at the review stage (Today's word for the same
     * work) and Open everywhere else. */
    { label: t("applicants.col.actions"), cell: (x) => h("a", { class: "btn btn-primary btn-small", href: `#/applicants/${x.id}` }, t(x.stage === "review" ? "portal.work.applicant.review.action" : "applicants.act.open")) },
  ];
  // Within a stage's fold its badge would only repeat the fold's name; when training is, only before it.
  const colsFor = (x, { fold = false } = {}) => cols.filter((c) => !(fold && c.id === "stage") && (c.id !== "training" || !x || BEFORE_TRAINING.includes(x)));
  const stageTitle = (x, n) => t("applicants.stageFold", { stage: statusLabel("applicant", x), n: String(n) });
  const groupNodes = groups.map((g) => ({ rows: g.rows, node: foldCard(stageTitle(g.stage, g.rows.length), true, table(colsFor(g.stage, { fold: true }), g.rows, { caption: stageTitle(g.stage, g.rows.length) })) }));
  const mainRows = groups.length ? null : inOrder(stage, here);
  const mainTable = groups.length ? null : table(colsFor(stage), mainRows, { caption: t("applicants.tab.list"), empty: stage || session || q ? t("applicants.emptyFilter") : t("applicants.empty") });
  const foldNodes = folds.map((f) => ({ rows: f.rows, node: foldCard(t(`applicants.${f.stage}Fold`, { n: String(f.rows.length) }), false,
    table(colsFor(f.stage), f.rows, { caption: t(`applicants.${f.stage}Fold`, { n: String(f.rows.length) }) })) }));
  const noMatch = h("p", { class: "muted", hidden: true }, t("applicants.emptyFilter"));
  /* The name search narrows the tables already drawn, as you type (the workflow review,
   * 3 December 2026): a row stays when its name or address holds what was typed, a fold with
   * nothing left in it steps aside, and the count reads what is shown. The search as a filter
   * still runs on submit, as it did. */
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    let shownN = 0;
    const narrow = ({ rows: rs, node }) => {
      let n = 0;
      for (const tr of node.querySelectorAll("tbody tr")) {
        const x = tr.__row;
        if (!x) continue;
        const hit = !q || `${x.name} ${x.email}`.toLowerCase().includes(q);
        tr.hidden = !hit;
        if (hit) n++;
      }
      if (node.tagName === "DETAILS") node.hidden = !!q && n === 0;
      shownN += n;
    };
    groupNodes.forEach(narrow);
    if (mainTable) narrow({ rows: mainRows, node: mainTable });
    foldNodes.forEach(narrow);
    countEl.textContent = t("applicants.filter.count", { n: String(shownN) });
    noMatch.hidden = !(q && shownN === 0);
  });
  page(t("applicants.heading"), tabBar(ctx, "list"), flash ? notice(flash) : null, moved, filters, out,
    groupNodes.length ? groupNodes.map((g) => g.node) : mainTable,
    noMatch,
    ...foldNodes.map((f) => f.node));
}

/* ---------------- training check-in ---------------- */

const VIA = ["portal", "workbook", "roster", "override"];

async function renderCheckin(ctx, params) {
  const r = await call("applicants.training", { session: params.get("session") || "" });
  const manage = ctx.can("applicants.manage");
  const chosen = r.sessions.find((s) => s.id === r.chosen) || null;
  const label = (s) => (s.session ? `${s.session.name} · ${sessionWhen(s.session)}` : s.id);
  const upcoming = r.sessions.filter((s) => !s.past);
  const past = r.sessions.filter((s) => s.past);
  const sel = h("select", { id: "c-session" },
    h("option", { value: "all", selected: r.chosen === "all" }, t("applicants.checkin.allSessions")),
    upcoming.length ? h("optgroup", { label: t("applicants.checkin.upcoming") }, upcoming.map((s) => h("option", { value: s.id, selected: s.id === r.chosen }, label(s)))) : null,
    past.length ? h("optgroup", { label: t("applicants.checkin.past") }, past.map((s) => h("option", { value: s.id, selected: s.id === r.chosen }, label(s)))) : null);
  sel.addEventListener("change", () => ctx.navigate(`/applicants?tab=checkin&session=${encodeURIComponent(sel.value)}`));

  const people = r.people || [];
  const out = h("div", { "aria-live": "polite" });

  /* One session's check-in block: its sign-ups as a tick list with the marking tools, exactly as the
   * one-session view has always drawn it. All Sessions draws one block per session; marking in a block
   * updates that block in place, and each block reports into its own live region. */
  function sessionBlock(s, list) {
    const local = h("div", { "aria-live": "polite" });
    const boxes = [];
    const rowEls = new Map();
    const COUNT_TONE = { rsvp: "badge-primary", attended: "badge-ok", no_show: "badge-danger", review: "badge-warn" };
    const counts = h("p", { class: "cluster small" });
    const drawCounts = () => counts.replaceChildren(
      ...["rsvp", "attended", "no_show", "review"].map((k) => h("span", { class: `badge ${COUNT_TONE[k]}` }, `${t(`applicants.col.${k === "no_show" ? "noShow" : k}`)}: ${s[k]}`)).flatMap((el, i) => (i ? [" ", el] : [el])));
    const drawItem = (x) => {
      const invited = x.status === "invited";
      const cb = manage && invited ? h("input", { type: "checkbox", id: `ci-${x.id}`, value: x.id }) : null;
      if (cb) { const at = boxes.findIndex((b) => b.value === x.id); if (at >= 0) boxes.splice(at, 1); boxes.push(cb); }
      const undo = manage && invited && x.attendance !== "rsvp"
        ? h("button", { type: "button", class: "btn btn-link btn-small", onclick: () => mark([x.id], "rsvp") }, t("applicants.attendance.reset")) : null;
      const li = h("li", { class: `checkin-item checkin-${x.attendance}` },
        cb ? h("label", { class: "check", for: cb.id }, cb, h("span", { "data-data": "" }, x.name)) : h("a", { href: `#/applicants/${x.id}`, "data-data": "" }, x.name),
        h("span", { class: "muted small" }, x.email),
        invited ? h("span", { class: `badge ${x.attendance === "attended" ? "badge-ok" : x.attendance === "no_show" ? "badge-danger" : ""}` }, statusLabel("attendance", x.attendance))
          : h("span", { class: "badge badge-warn" }, t("applicants.checkin.waiting")),
        testBadge(x), undo);
      rowEls.set(x.id, li);
      return li;
    };
    async function mark(ids, value, go = true) {
      try {
        const res = await call("applicants.attendance", withHold(go, { ids, value }));
        /* In place (the workflow review, 3 December 2026): the marked rows and the session's
         * counts are redrawn where they stand — the page, the session picked and the scroll
         * stay as they were, and the block's own live region says it is done. */
        for (const id of ids) {
          const x = list.find((y) => y.id === id);
          if (!x || x.attendance === value) continue;
          if (s[x.attendance] !== undefined) s[x.attendance]--;
          if (s[value] !== undefined) s[value]++;
          x.attendance = value;
          const old = rowEls.get(id);
          if (old) old.replaceWith(drawItem(x));
        }
        drawCounts();
        local.replaceChildren(notice(sentOrHeld(go, t("applicants.checkin.done", { n: String(res.changed) }))));
      } catch (e) { showError(e, local); }
    }
    const items = list.map(drawItem);
    const picked = () => boxes.filter((b) => b.checked).map((b) => b.value);
    const act = (value) => async (e) => {
      const ids = picked();
      if (!ids.length) { local.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t("applicants.checkin.pick"))); return; }
      // Show the emails this sends (we missed you, the forms are open…) before anything is marked.
      let go;
      try { go = await previewSend("applicants.attendance", { ids, value }, { btn: e.currentTarget, skipIfNone: true, hold: true, intro: () => t(`applicants.preview.bulk.${value}`, { n: String(ids.length) }) }); }
      catch (err) { showError(err, local); return; }
      if (go) mark(ids, value, go);
    };
    const tools = manage && boxes.length ? h("div", { class: "btn-row" },
      h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => { for (const b of boxes) { const li = b.closest("li"); b.checked = li.classList.contains("checkin-rsvp"); } } }, t("applicants.checkin.selectAll")),
      h("button", { type: "button", class: "btn btn-primary btn-small", onclick: act("attended") }, t("applicants.checkin.markCame")),
      h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: act("no_show") }, t("applicants.checkin.markMissed"))) : null;
    drawCounts();
    return section(s.session ? s.session.name : t("applicants.col.session"),
      s.session ? h("p", { class: "muted", "data-data": "" }, [sessionWhen(s.session), s.session.location].filter(Boolean).join(" · ")) : null,
      s.past ? h("p", { class: "badge" }, t("applicants.checkin.pastBadge")) : null,
      counts,
      list.length ? h("ul", { class: "checkin-list" }, items) : emptyNote(t("applicants.checkin.empty"), { icon: "calendar" }),
      tools, local);
  }

  /* All Sessions (the owner, 21 November 2026: "an option to show all training sessions"): every session's
   * block on one page, in the picker's order. Membership's own people below stand under one chosen session,
   * so they are not part of this view. */
  const allMode = r.chosen === "all";
  const sessionPart = allMode
    ? (r.sessions.length ? r.sessions.map((s) => sessionBlock(s, people.filter((x) => x.sessionId === s.id)))
      : emptyNote(t("applicants.checkin.none"), { icon: "calendar" }))
    : chosen ? sessionBlock(chosen, people)
      : emptyNote(t("applicants.checkin.none"), { icon: "calendar" });

  /* Membership's own people with no application this year: no booking to check in, so whoever is here is
   * marked under the session above. Marking them sends no email; it records their training attendance. */
  const members = r.members || [];
  const mboxes = [];
  const mrowEls = new Map();
  const drawMItem = (x) => {
    const cb = manage ? h("input", { type: "checkbox", id: `cim-${x.id}`, value: x.id }) : null;
    if (cb) { const at = mboxes.findIndex((b) => b.value === x.id); if (at >= 0) mboxes.splice(at, 1); mboxes.push(cb); }
    const undo = manage && x.attendance !== "rsvp"
      ? h("button", { type: "button", class: "btn btn-link btn-small", onclick: () => memberMark([x.id], "rsvp") }, t("applicants.attendance.reset")) : null;
    const li = h("li", { class: `checkin-item checkin-${x.attendance}` },
      cb ? h("label", { class: "check", for: cb.id }, cb, h("span", { "data-data": "" }, x.name)) : h("a", { href: `#/membership/${x.id}`, "data-data": "" }, x.name),
      h("span", { class: "muted small" }, x.email),
      h("span", { class: `badge ${x.attendance === "attended" ? "badge-ok" : x.attendance === "no_show" ? "badge-danger" : ""}` }, statusLabel("attendance", x.attendance)),
      testBadge(x), undo);
    mrowEls.set(x.id, li);
    return li;
  };
  const mitems = members.map(drawMItem);
  async function memberMark(ids, value) {
    try {
      const res = await call("applicants.memberAttendance", { ids, value, session: r.chosen || "" });
      // In place, like the session blocks above: the marked rows are redrawn where they stand.
      for (const id of ids) {
        const x = members.find((y) => y.id === id);
        if (!x || x.attendance === value) continue;
        x.attendance = value;
        const old = mrowEls.get(id);
        if (old) old.replaceWith(drawMItem(x));
      }
      out.replaceChildren(notice(t("applicants.checkin.done", { n: String(res.changed) })));
    } catch (e) { showError(e, out); }
  }
  const mact = (value) => () => {
    const ids = mboxes.filter((b) => b.checked).map((b) => b.value);
    if (!ids.length) { out.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t("applicants.checkin.pick"))); return; }
    memberMark(ids, value);
  };
  const mtools = manage && mboxes.length ? h("div", { class: "btn-row" },
    h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => { for (const b of mboxes) { const li = b.closest("li"); b.checked = li.classList.contains("checkin-rsvp"); } } }, t("applicants.checkin.selectAll")),
    h("button", { type: "button", class: "btn btn-primary btn-small", onclick: mact("attended") }, t("applicants.checkin.markCame")),
    h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: mact("no_show") }, t("applicants.checkin.markMissed"))) : null;
  const membersPart = !allMode && members.length ? section(t("applicants.checkin.membersHeading"),
    h("ul", { class: "checkin-list" }, mitems), mtools) : null;

  /* Every session at a glance — Coming / Attended / Missed / Waiting for Review, and a jump into that
   * session's own check-in. This table lived on the Applicants Overview until the two Overview
   * dashboards combined (3 December 2026); Training Check-in is its home now. Its counts are the
   * training view's own — the same numbers the session blocks above draw as badges. */
  const sessionsPart = section(t("applicants.sessions.heading"), table([
    { label: t("applicants.col.session"), cell: (s) => sessionLine(s.session) },
    { label: t("applicants.col.rsvp"), cell: (s) => String(s.rsvp) },
    { label: t("applicants.col.attended"), cell: (s) => String(s.attended) },
    { label: t("applicants.col.noShow"), cell: (s) => String(s.no_show) },
    { label: t("applicants.col.review"), cell: (s) => String(s.review) },
    { label: "", cell: (s) => h("a", { class: "btn btn-small btn-secondary", href: `#/applicants?tab=checkin&session=${encodeURIComponent(s.id)}` }, t("applicants.sessions.checkin")) },
  ], r.sessions, { caption: t("applicants.sessions.heading"), empty: t("applicants.sessions.empty") }));
  /* A standalone campus's own sessions (the combine, 3 December 2026): attendance at them used to be
   * recorded on the Training Sessions page; it is recorded here now, so check-in is the one place
   * attendance is marked. The blocks run on that page's own actions, under its own permission
   * (membership.roster), so exactly the people who could record there can record here and nobody
   * new can; the sessions and people are the campus's own, as they were there. On an instance whose
   * training is Connect's, none of this renders. */
  let localPart = null;
  if (CAMPUS.providers.training === "standalone" && ctx.can("membership.roster")) {
    try {
      const [lr, lroster] = await Promise.all([call("training.local.list"), call("roster.list").catch(() => ({ people: [] }))]);
      const rosterPeople = lroster.people || [];
      if (lr.sessions.length) {
        const blocks = lr.sessions.map((s) => {
          const recorded = new Set((s.attendees || []).map((a) => a.id));
          const names = h("ul", { class: "plain-list" });
          const drawNames = () => {
            const list = (s.attendees || []).filter((a) => recorded.has(a.id));
            names.replaceChildren(...(list.length
              ? list.map((a) => h("li", {}, h("span", { "data-data": "" }, a.name), " ", h("span", { class: "muted small" }, a.email)))
              : [h("li", { class: "muted" }, t("portal.training.noneRecorded"))]));
          };
          drawNames();
          const sel = h("select", { id: `att-person-${s.id}`, class: "entry" },
            rosterPeople.filter((p) => !recorded.has(p.id)).map((p) => h("option", { value: p.id }, `${p.name} · ${p.email}`)));
          const btn = h("button", { type: "button", class: "btn btn-primary" }, t("portal.training.record"));
          const lout = h("div", { "aria-live": "polite" });
          if (!sel.options.length) btn.disabled = true;
          btn.addEventListener("click", async () => {
            const person = rosterPeople.find((p) => p.id === sel.value);
            if (!person) return;
            try {
              const res = await busy(btn, () => call("training.local.attend", { sessionId: s.id, personId: person.id }), t("portal.working"));
              if (res.recorded !== "duplicate") {
                recorded.add(person.id);
                (s.attendees = s.attendees || []).push({ id: person.id, name: person.name, email: person.email });
                drawNames();
                const opt = [...sel.options].find((o) => o.value === person.id);
                if (opt) opt.remove();
                if (!sel.options.length) btn.disabled = true;
              }
              lout.replaceChildren(notice(t(res.recorded === "duplicate" ? "portal.training.alreadyRecorded" : "portal.training.recorded")));
            } catch (x) { showError(x, lout); }
          });
          return section(`${s.name} · ${s.date}`,
            h("p", {}, h("strong", {}, t("portal.training.attended"))), names,
            rosterPeople.length ? h("div", { class: "filter-bar" },
              h("div", { class: "field" }, h("label", { for: sel.id }, t("portal.training.person")), sel),
              h("div", { class: "btn-row" }, btn)) : null, lout);
        });
        localPart = [section(t("applicants.checkin.localHeading")), ...blocks];
      }
    } catch { localPart = null; }
  }

  page(t("applicants.heading"), tabBar(ctx, "checkin"), h("div", { html: md("applicants.checkin.help") }),
    r.sessions.length ? listBar({ filters: [[sel, t("applicants.checkin.session")]] }) : null,
    sessionPart,
    out,
    membersPart,
    sessionsPart,
    localPart,
    trainingRecord(ctx, r.history || [], manage ? (msg) => {
      ctx.navigate(`/applicants?tab=checkin&session=${encodeURIComponent(r.chosen || "")}&r=${Date.now()}`);
      setTimeout(() => announce(msg), 300);
    } : null));
}

/* Every training on record, newest first, with a search: who, when, which session, and where it was recorded. A workbook
 * check-in from an address with no application is marked No Application; with `linked` (applicants.manage) it has Link…
 * to put it on the application it belongs to (the owner, 23 October 2026, of a check-in that made no account). */
function trainingRecord(ctx, rows, linked = null) {
  // The search and source are remembered (choices.js): the record opens as it was left.
  const choices = remembered(ctx, "training-history");
  const saved = choices.get() || {};
  const search = h("input", { type: "search", id: "th-q", autocomplete: "off", value: saved.q || "" });
  const via = h("select", { id: "th-via" }, h("option", { value: "" }, t("applicants.history.allSources")), VIA.map((v) => h("option", { value: v, selected: v === saved.via }, t(`applicants.history.via.${v}`))));
  const holder = h("div");
  const count = h("p", { class: "muted small", "aria-live": "polite" });
  const draw = () => {
    choices.set({ q: search.value.trim(), via: via.value });
    const q = search.value.trim().toLowerCase();
    const shown = rows.filter((x) => (!via.value || x.via === via.value) && (!q || `${x.name} ${x.email} ${x.ref || ""} ${x.displayId || ""} ${x.session} ${x.year}`.toLowerCase().includes(q)));
    count.textContent = t("applicants.history.count", { n: String(shown.length) });
    // A session column that says the same on every row tells nobody anything (the owner, 19 October 2026).
    const sameSession = new Set(shown.map((x) => x.session)).size <= 1;
    holder.replaceChildren(table([
      { label: t("applicants.history.col.at"), sort: (x) => x.at, cell: (x) => whenBrief(x.at) },
      { label: t("applicants.col.name"), sort: (x) => x.name || x.email, cell: (x) => (x.applicantId ? h("a", { href: `#/applicants/${x.applicantId}`, "data-data": "" }, x.name || x.email)
        : h("span", { class: "cluster" }, h("span", { "data-data": "" }, x.name || x.email), " ",
          x.unmatched ? h("span", { class: "badge badge-warn" }, t("applicants.history.unmatched")) : null, " ",
          linked && x.unmatched && x.attended && x.via === "workbook"
            ? h("button", { type: "button", class: "btn btn-link btn-small", "aria-label": t("applicants.history.linkLabel", { email: x.email }), onclick: (e) => linkCheckIn(x, e.currentTarget, linked) }, t("applicants.history.link")) : null)) },
      { label: t("applicants.col.email"), sort: (x) => x.email, cell: (x) => x.email },
      sameSession ? null : { label: t("applicants.col.session"), sort: (x) => x.session || "", cell: (x) => (x.session ? h("span", { "data-data": "" }, x.session) : "—") },
      { label: t("applicants.history.col.year"), sort: (x) => x.year || "", cell: (x) => x.year || "—" },
      { label: t("applicants.history.col.result"), sort: (x) => t(x.attended ? "applicants.history.attended" : "applicants.history.undone"), cell: (x) => h("span", { class: `badge ${x.attended ? "badge-ok" : ""}` }, t(x.attended ? "applicants.history.attended" : "applicants.history.undone")) },
      { label: t("applicants.history.col.via"), sort: (x) => t(`applicants.history.via.${x.via}`), cell: (x) => t(`applicants.history.via.${x.via}`) },
    ].filter(Boolean), shown, { caption: t("applicants.history.trainingHeading"), empty: t("applicants.history.none") }));
  };
  search.addEventListener("input", draw);
  via.addEventListener("change", draw);
  draw();
  return section(t("applicants.history.trainingHeading"),
    h("p", { class: "help" }, t("applicants.history.trainingHelp")),
    rows.some((x) => x.unmatched) ? h("p", { class: "help" }, t("applicants.history.unmatchedHelp")) : null,
    h("div", { class: "filter-bar" }, field("th-q", t("applicants.filter.search"), search), field("th-via", t("applicants.history.source"), via)),
    count, holder);
}

/* Link…: this program year's applications, a search, and one button each. Linking an invited applicant marks them as
 * came, which emails their onboarding forms: shown first, as Came is. */
async function linkCheckIn(row, opener, done) {
  let c;
  try { c = await call("applicants.checkin.candidates", { eventId: row.id }); }
  catch (e) { showError(e); return; }
  const out = h("div", { "aria-live": "polite" });
  const q = h("input", { type: "search", id: "lk-q", autocomplete: "off" });
  const list = h("ul", { class: "link-candidates" });
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "applicant-edit-dialog", "aria-labelledby": "link-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "link-title" }, t("applicants.link.heading")), close),
    h("div", { class: "dialog-body" },
      h("p", {}, t("applicants.link.help", { email: c.checkIn.email, date: whenShort(c.checkIn.at) })),
      c.checkIn.session ? h("p", { class: "muted small", "data-data": "" }, c.checkIn.session) : null,
      field("lk-q", t("applicants.link.search"), q), list, out));
  const choose = async (a, btn) => {
    const payload = { eventId: c.checkIn.id, applicantId: a.id };
    let go;
    try { go = await previewSend("applicants.checkin.link", payload, { btn, skipIfNone: true, hold: true, intro: () => t("applicants.preview.attended", { name: a.name }) }); }
    catch (e) { showError(e, out); return; }
    if (!go) return;
    try {
      const res = await call("applicants.checkin.link", withHold(go, payload));
      closeDialog(d);
      done(sentOrHeld(go, t(res.attended ? "applicants.link.doneCame" : "applicants.link.done", { name: a.name })));
    } catch (e) { showError(e, out); }
  };
  const draw = () => {
    const s = q.value.trim().toLowerCase();
    const shown = c.applicants.filter((a) => !s || `${a.name} ${a.email} ${a.ref} ${a.displayId || ""}`.toLowerCase().includes(s)).slice(0, 50);
    list.replaceChildren(...(shown.length ? shown.map((a) => h("li", { class: "cluster" },
      h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => choose(a, e.currentTarget) }, t("applicants.link.choose", { name: a.name })), " ",
      h("span", { class: "muted small", "data-data": "" }, a.email), " ",
      h("span", { class: "badge" }, a.status === "invited" ? statusLabel("attendance", a.attendance) : t("applicants.checkin.waiting"))))
      : [h("li", { class: "muted" }, t("applicants.link.none"))]));
  };
  q.addEventListener("input", draw);
  draw();
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
}

/* ---------------- form answers ---------------- */

async function renderResponses(ctx, params) {
  // The form being read is remembered (choices.js), the same way the list's filters are.
  const choices = remembered(ctx, "applicant-responses");
  const saved = params.get("form") === null ? choices.get() : null;
  const key = FORM_KEYS.includes(params.get("form")) ? params.get("form") : saved && FORM_KEYS.includes(saved.form) ? saved.form : "application";
  /* Whose answers these are (the owner, 3 December 2026): the list is for everyone, actives
   * included — it only ever sat under Applicants. The Who picker narrows it to this year's
   * applicants or to Active Supporters; Everyone, the default, is every answer sent. */
  const who = ["applicants", "actives"].includes(params.get("who")) ? params.get("who") : saved && ["applicants", "actives"].includes(saved.who) ? saved.who : "everyone";
  choices.set({ form: key, who });
  /* "Include test accounts" (the owner, 3 December 2026): off — the default, and the view as it
   * was — test responses stay out unless Testing Mode is on. On, the list is fetched again with
   * them in; each is badged Test (the name column, as elsewhere), and a test row's link carries
   * the choice (?test=1) so the response itself opens read-only. It applies to whichever Who
   * is picked, the same as to everyone. */
  const state = { includeTest: false, who };
  let r = await call("applicants.forms", { form: key, who });
  const sel = h("select", { id: "r-form" }, FORM_KEYS.map((k) => h("option", { value: k, selected: k === key }, DEFAULT_FORMS[k].title)));
  sel.addEventListener("change", () => ctx.navigate(`/applicants?tab=responses&form=${sel.value}&who=${whoSel.value}`));
  const whoSel = h("select", { id: "r-who" },
    h("option", { value: "everyone", selected: who === "everyone" }, t("applicants.filter.all")),
    h("option", { value: "applicants", selected: who === "applicants" }, t("applicants.heading")),
    h("option", { value: "actives", selected: who === "actives" }, t("member.tab.active")));
  whoSel.addEventListener("change", async () => {
    whoSel.disabled = true;
    try { r = await call("applicants.forms", { form: key, includeTest: state.includeTest, who: whoSel.value }); state.who = whoSel.value; choices.set({ form: key, who: state.who }); draw(); }
    catch (e) { whoSel.value = state.who; showError(e); }
    whoSel.disabled = false;
  });
  /* Files sent with this form's responses that still wait for a reviewer's check (WF-19).
   * The checking job's home is this page — the count, the files themselves and the Mark
   * Checked press — so it no longer starts by opening one person at a time; a response
   * carrying an unchecked file is badged in the list below. Checking here calls the same
   * action the response page's own press calls. */
  const unchecked = (r.unchecked || []).map((f) => ({ ...f, done: false }));
  const waitingOn = (id) => unchecked.filter((f) => f.responseId === id && !f.done).length;
  /* A row's link carries the choices it was listed under, so the response opens in the same
   * company: the test flag (read-only) and the Who, for the stepping and the way back. */
  const rowParams = (x) => {
    const parts = [];
    if (x.isTest && state.includeTest) parts.push("test=1");
    if (state.who !== "everyone") parts.push(`who=${state.who}`);
    return parts.length ? `?${parts.join("&")}` : "";
  };
  const cols = [
    { label: t("applicants.col.name"), sort: (x) => x.name || x.email, cell: (x) => h("span", { class: "cluster" }, h("a", { href: `#/applicants/response/${x.id}${rowParams(x)}`, "data-data": "" }, x.name || x.email), " ", testBadge(x), " ", activeBadge(x), " ",
      waitingOn(x.id) ? h("span", { class: "badge badge-warn" }, t("applicants.file.unchecked")) : null) },
    { label: t("applicants.col.email"), sort: (x) => x.email, cell: (x) => x.email },
    { label: t("applicants.col.submitted"), sort: (x) => x.submittedAt, cell: (x) => whenBrief(x.submittedAt) },
  ];
  const more = pageMenu({ label: t("applicants.listTools"), items: [{ label: t("applicants.csv"), icon: "download", run: () => downloadCsv(key) }] });
  /* A find box over the names and addresses shown, narrowing as you type (the workflow review,
   * 3 December 2026): the table redraws in place, and the count reads what is shown. */
  const find = h("input", { type: "search", id: "r-find", autocomplete: "off" });
  /* The picker stands first on this bar, so the find box is wrapped here the way listBar
   * wraps its own search (ui.js): the .search-box span carries the icon and the pill shape,
   * and the bar stays on one line — picker, find box, then the count at the end (the owner,
   * 3 December 2026: "have all of these elements be in one line"). */
  find.setAttribute("aria-label", t("applicants.filter.search"));
  const findBox = h("span", { class: "search-box" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("search", { size: 18, strokeWidth: 2.2 }) }), find);
  const countEl = h("span", { class: "list-count" }, t("applicants.responses.count", { n: String(r.total ?? r.rows.length) }));
  const holder = h("div", { class: "fa-answers" });
  const draw = () => {
    const q = find.value.trim().toLowerCase();
    const shown = q ? r.rows.filter((x) => `${x.name || ""} ${x.email}`.toLowerCase().includes(q)) : r.rows;
    holder.replaceChildren(table(cols, shown, { caption: r.def.title, empty: q ? t("applicants.emptyFilter") : t("applicants.responses.none") }));
    countEl.textContent = t("applicants.responses.count", { n: String(q ? shown.length : (r.total ?? r.rows.length)) });
  };
  find.addEventListener("input", draw);
  const testBox = h("input", { type: "checkbox", id: "r-include-test" });
  const testToggle = h("label", { class: "pill-toggle", for: "r-include-test" }, testBox, h("span", {}, t("applicants.responses.includeTest")));
  testBox.addEventListener("change", async () => {
    testBox.disabled = true;
    try { r = await call("applicants.forms", { form: key, includeTest: testBox.checked, who: state.who }); state.includeTest = testBox.checked; draw(); }
    catch (e) { testBox.checked = state.includeTest; showError(e); }
    testBox.disabled = false;
  });
  draw();
  /* The unchecked files, each with its file to open and — for a manager — the press that
   * checks it. A file checked here stays in the list badged Checked, so the reviewer sees
   * what they just did; the section is drawn only while the form has files waiting. */
  const viewer = h("div", { class: "file-viewer", "aria-live": "polite" });
  const uncheckedHolder = h("div", {});
  const checkButton = (f) => {
    const b = h("button", { type: "button", class: "btn btn-file-check btn-small" }, t("applicants.file.check"));
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await call("applicants.fileCheck", { id: f.id });
        f.done = true;
        drawUnchecked();
        draw();
      } catch (e) { b.disabled = false; showError(e, viewer); }
    });
    return b;
  };
  const drawUnchecked = () => {
    if (!unchecked.length) { uncheckedHolder.replaceChildren(); return; }
    const waiting = unchecked.filter((f) => !f.done).length;
    const count = waiting === 1 ? t("applicants.responses.uncheckedOne")
      : t("applicants.responses.uncheckedCount", { n: String(waiting) });
    const sec = section(t("applicants.responses.uncheckedHeading"),
      h("p", { class: "help" }, t("applicants.responses.uncheckedHelp")),
      h("p", { class: "muted small", "aria-live": "polite" }, count),
      table([
        { label: t("applicants.col.name"), cell: (f) => h("a", { href: `#/applicants/response/${f.responseId}`, "data-data": "" }, f.name || f.email) },
        { label: t("applicants.col.email"), cell: (f) => f.email },
        { label: t("applicants.responses.col.file"), cell: (f) => h("span", { class: "btn-row" },
          h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => openFile({ id: f.id, name: f.fileName }, viewer, e.currentTarget) }, t("applicants.file.open", { name: f.fileName })),
          f.driveUrl ? h("a", { class: "btn btn-link btn-small", href: f.driveUrl, target: "_blank", rel: "noopener noreferrer" }, t("applicants.file.drive")) : null) },
        { label: t("applicants.col.submitted"), cell: (f) => whenBrief(f.submittedAt) },
        { label: "", cell: (f) => (f.done ? h("span", { class: "badge badge-ok" }, t("applicants.file.checked"))
          : ctx.can("applicants.manage") ? checkButton(f) : h("span", { class: "badge badge-warn" }, t("applicants.file.unchecked"))) },
      ], unchecked, { caption: t("applicants.responses.uncheckedHeading"), empty: t("applicants.responses.none") }));
    sec.classList.add("fa-files");
    uncheckedHolder.replaceChildren(sec);
  };
  drawUnchecked();
  const bar = listBar({ filters: [[sel, t("applicants.responses.form")], [whoSel, t("applicants.responses.who")], [findBox, t("applicants.filter.search")]],
    end: [testToggle, countEl, more] });
  bar.classList.add("fa-bar");
  page(t("applicants.heading"), tabBar(ctx, "responses"),
    bar,
    viewer, uncheckedHolder, holder);
}

/* One response's questions and answers, as the items of a <dl class="answers">. With `inputs`, the written answers
 * are fields to correct. */
function answerItems(r, { viewer, inputs = null, canCheck = false, onCheckFile = null } = {}) {
  const resp = r.response;
  const editing = !!inputs;
  const files = new Map((r.files || []).map((f) => [f.id, f]));
  const items = [];
  const shown = new Set();
  const fileAnswer = (f) => h("span", { class: "btn-row" },
    h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => openFile(f, viewer, e.currentTarget) }, t("applicants.file.open", { name: f.name })),
    f.driveUrl ? h("a", { class: "btn btn-link btn-small", href: f.driveUrl, target: "_blank", rel: "noopener noreferrer" }, t("applicants.file.drive")) : null);
  for (const q of allQuestions(r.def)) {
    const v = resp.answers[q.id];
    let answer;
    if (q.type === "file" && v && files.has(v)) {
      const f = files.get(v);
      shown.add(v);
      // RRR and Agreement files count only once checked (WF-19): the state shows here, and a
      // manager who has looked at the file marks it — that press is what records the evidence.
      let check = null;
      if (["rrr", "agreement"].includes(q.satisfies)) {
        if (f.checked_at) check = h("span", { class: "badge badge-ok" }, t("applicants.file.checked"));
        else if (canCheck && onCheckFile) {
          const b = h("button", { type: "button", class: "btn btn-file-check btn-small" }, t("applicants.file.check"));
          b.addEventListener("click", async () => {
            b.disabled = true;
            try { await onCheckFile(f.id); b.replaceWith(h("span", { class: "badge badge-ok" }, t("applicants.file.checked"))); }
            catch (e) { b.disabled = false; showError(e, viewer); }
          });
          check = b;
        } else check = h("span", { class: "badge badge-warn" }, t("applicants.file.unchecked"));
      }
      answer = h("span", { class: "btn-row" },
        h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => openFile(f, viewer, e.currentTarget) }, t("applicants.file.open", { name: f.name })),
        f.driveUrl ? h("a", { class: "btn btn-link btn-small", href: f.driveUrl, target: "_blank", rel: "noopener noreferrer" }, t("applicants.file.drive")) : null,
        check);
    } else if (q.type === "matrix" && v && typeof v === "object") {
      /* A matrix answer is stored as the whole option the person picked. Where an option is a level
       * plus its explanation ("Familiar — I know …", the Resource Experience form), this card shows
       * the level alone, so each row sits on one line (Nicholas's ruling, 3 December 2026); the full
       * wording stays on the form itself. Short options (Coverage & Comfort's) show as stored. */
      const level = (val) => {
        const opt = (q.options || []).find((o) => o === val);
        return opt && opt.includes(" — ") ? opt.slice(0, opt.indexOf(" — ")) : val;
      };
      answer = h("dl", { class: "answer-grid" }, (q.rows || []).filter((row) => v[row.id]).map((row) => [h("dt", { "data-data": "" }, row.label), h("dd", { "data-data": "" }, level(v[row.id]))]));
    } else if (editing && (q.type === "short" || q.type === "long")) {
      const el = h(q.type === "long" ? "textarea" : "input", { id: `ans-${q.id}`, maxlength: q.max || (q.type === "short" ? 200 : 3000), rows: q.type === "long" ? 4 : undefined,
        type: q.type === "short" ? "text" : undefined, "aria-label": q.label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"), autocomplete: "off" });
      el.value = v || "";
      inputs.set(q.id, { el, was: v || "" });
      answer = el;
    } else {
      answer = h("span", { class: "prewrap", "data-data": "" }, answerText(q, v, { sessionLabel: (sid) => (r.sessions || {})[sid] || sid, fileLabel: () => "" }) || "—");
    }
    const first = resp.original && (q.type === "short" || q.type === "long") && String(resp.original[q.id] ?? "") !== String(v ?? "")
      ? h("p", { class: "muted small" }, t("applicants.responses.firstSent", { text: String(resp.original[q.id] ?? "") || "—" })) : null;
    items.push(h("dt", { "data-data": "" }, q.label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")), h("dd", {}, answer, first));
  }
  /* A file sent on a question the form no longer asks is still part of this response: the signed
   * agreement, sent as an upload before the Agreement became a form of its own. It is shown under
   * the name it was sent with. */
  const RETIRED_LABELS = { agreement: "Signed Student Supporter Agreement" };
  for (const [qid, v] of Object.entries(resp.answers || {})) {
    if (typeof v !== "string" || shown.has(v) || !files.has(v)) continue;
    items.push(h("dt", { "data-data": "" }, RETIRED_LABELS[qid] || qid), h("dd", {}, fileAnswer(files.get(v))));
  }
  return items;
}

/* One response, question by question. Uploaded files open here: a picture is shown, a PDF is saved. Membership can
 * correct a written answer (a misspelt name): what was first sent is kept and shown. */
async function renderResponse(ctx, [id], params = new URLSearchParams()) {
  /* ?test=1 is the Form Answers list's "Include test accounts" choice, carried on a test row's
   * link: the response opens to be read. It stays read-only here — correcting an answer and
   * marking a file checked stay behind Testing Mode, as they were. */
  const viaTest = params.get("test") === "1";
  const who = ["applicants", "actives"].includes(params.get("who")) ? params.get("who") : "everyone";
  const r = await call("applicants.response", { id, includeTest: viaTest });
  const resp = r.response;
  const readOnlyTest = !!resp.isTest && viaTest;
  /* The responses before and after this one in its form's list, in the order that list shows
   * them (the workflow review, 3 December 2026). A response from another program year is not
   * in the list the page fetches, and the page then stands without the stepping row. */
  let respNav = null;
  try {
    const all = await call("applicants.forms", { form: resp.form, includeTest: viaTest, who });
    const rows = all.rows || [];
    const at = rows.findIndex((x) => x.id === resp.id);
    if (at >= 0 && rows.length > 1) {
      const prev = at > 0 ? rows[at - 1] : null;
      const next = at < rows.length - 1 ? rows[at + 1] : null;
      const carry = [viaTest ? "test=1" : "", who !== "everyone" ? `who=${who}` : ""].filter(Boolean).join("&");
      const suffix = carry ? `?${carry}` : "";
      respNav = h("nav", { class: "review-nav", "aria-label": t("applicants.responses.navLabel") },
        h("span", { class: "muted small review-nav-at" }, t("applicants.responses.position", { n: String(at + 1), total: String(rows.length) })),
        h("span", { class: "btn-row" },
          prev ? h("a", { class: "btn btn-secondary btn-small", href: `#/applicants/response/${prev.id}${suffix}` }, t("applicants.nav.prev")) : null,
          next ? h("a", { class: "btn btn-secondary btn-small", href: `#/applicants/response/${next.id}${suffix}` }, t("applicants.nav.next")) : null));
    }
  } catch { /* the page stands without the stepping row */ }
  const editing = params.get("edit") === "1" && ctx.can("applicants.manage") && !readOnlyTest;
  const inputs = editing ? new Map() : null;
  const viewer = h("div", { class: "file-viewer", "aria-live": "polite" });
  const items = answerItems(r, { viewer, inputs, canCheck: ctx.can("applicants.manage") && !readOnlyTest, onCheckFile: (fileId) => call("applicants.fileCheck", { id: fileId }) });
  const out = h("div", { "aria-live": "polite" });
  let editor = null;
  if (editing) {
    const save = h("button", { type: "button", class: "btn btn-primary" }, t("applicants.responses.saveCorrection"));
    save.addEventListener("click", async () => {
      const answers = {};
      for (const [qid, x] of inputs) if (x.el.value.trim() !== String(x.was).trim()) answers[qid] = x.el.value;
      if (!Object.keys(answers).length) { out.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t("applicants.edit.nothing"))); return; }
      save.disabled = true;
      try {
        await call("applicants.response.edit", { id: resp.id, answers });
        ctx.navigate(`/applicants/response/${resp.id}?r=${Date.now()}`);
      } catch (e) { save.disabled = false; showError(e, out); }
    });
    editor = h("div", { class: "card stack" },
      h("div", { class: "btn-row btn-row-end" }, h("a", { class: "btn btn-secondary", href: `#/applicants/response/${resp.id}` }, t("portal.cancel")), save), out);
  }
  const correct = !editing && !readOnlyTest && ctx.can("applicants.manage") && allQuestions(r.def).some((q) => q.type === "short" || q.type === "long")
    ? h("a", { class: "btn btn-secondary btn-small", href: `#/applicants/response/${resp.id}?edit=1` }, t("applicants.responses.correct")) : null;
  const edited = resp.editedAt ? h("p", { class: "alert alert-info" }, t("applicants.responses.edited", { name: resp.editedBy || "—", date: whenShort(resp.editedAt) })) : null;
  page(`${r.def.title}`,
    h("p", {}, h("a", { href: `#/applicants?tab=responses&form=${resp.form}${who !== "everyone" ? `&who=${who}` : ""}` }, t("applicants.responses.back"))),
    respNav,
    h("p", { class: "cluster" }, h("strong", { "data-data": "" }, resp.name || resp.email), " ", h("span", { class: "muted" }, resp.email), " ", h("span", { class: "badge" }, resp.ref), " ", testBadge(resp), " ", activeBadge(resp), " ",
      h("span", { class: "muted small" }, when(resp.submittedAt)), " ", h("span", { class: "badge" }, t("applicants.responses.version", { v: String(resp.version) }))),
    edited, correct ? h("div", { class: "btn-row" }, correct) : null,
    viewer,
    section(t("applicants.responses.heading"), editing ? h("p", { class: "help" }, t("applicants.responses.correctHelp")) : null, h("dl", { class: "answers" }, items)),
    editor);
}

async function openFile(f, viewer, btn) {
  btn.disabled = true;
  try {
    const r = await call("applicants.file", { id: f.id });
    const file = r.file;
    const close = h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => { clear(viewer); btn.focus(); } }, t("applicants.file.close"));
    if (file.mime.startsWith("image/")) {
      clear(viewer).appendChild(h("figure", { class: "card file-figure" }, h("img", { src: `data:${file.mime};base64,${file.dataBase64}`, alt: file.name }),
        h("figcaption", { class: "cluster" }, h("span", { "data-data": "" }, file.name), " ", close)));
      viewer.querySelector("img").scrollIntoView({ block: "nearest" });
    } else {
      const bytes = Uint8Array.from(atob(file.dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
      const a = h("a", { href: url, download: file.name, hidden: true });
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    }
  } catch (e) { showError(e, viewer); }
  finally { btn.disabled = false; }
}

/* ---------------- one applicant ---------------- */

/* The applicant's journey: where they are, who acts next, and the page where that is done. */
function applicantJourney(ctx, a) {
  const steps = onboardingSteps({ stage: a.stage, connect: a.connect, personStage: a.practiceStage });
  for (const s of steps) if (s.id === "practice" && a.practiceStage === "ready" && ctx.can("practice.send")) s.href = "#/practice-send";
  return steps;
}

/* Where they are in their stage's fold on Applicants › All, the ones before and after them there, and the next
 * application anywhere that waits on you (the owner, 19 October 2026: "the ability to go to the next applicant, or go to
 * the next applicant that needs action in each applicant tab"). Withdrawn and active ones step through their own folds. */
function applicantNav(ctx, a, everyone) {
  const mine = inOrder(a.stage, everyone.filter((x) => x.stage === a.stage));
  const i = mine.findIndex((x) => x.id === a.id);
  const prev = i > 0 ? mine[i - 1] : null;
  const next = i >= 0 && i < mine.length - 1 ? mine[i + 1] : null;
  // Next Needing You goes on from here through the folds in their order, and round again from the top.
  const all = STAGES.flatMap((s) => inOrder(s, everyone.filter((x) => x.stage === s)));
  const at = all.findIndex((x) => x.id === a.id);
  const needs = all.filter((x) => x.id !== a.id && applicantNeedsYou(ctx, x));
  const after = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0))].find((x) => x.id !== a.id && applicantNeedsYou(ctx, x)) || null;
  if (!prev && !next && !after) return null;
  const go = (x, key, cls) => h("a", { class: `btn ${cls} btn-small`, href: `#/applicants/${x.id}` }, t(key, { n: String(needs.length) }),
    h("span", { class: "visually-hidden" }, `: ${x.name}`));
  return h("nav", { class: "review-nav", "aria-label": t("applicants.nav.label") },
    i >= 0 && mine.length > 1 ? h("span", { class: "muted small review-nav-at" }, t("applicants.nav.position", { n: String(i + 1), total: String(mine.length), stage: statusLabel("applicant", a.stage) })) : null,
    h("span", { class: "btn-row" },
      prev ? go(prev, "applicants.nav.prev", "btn-secondary") : null,
      next ? go(next, "applicants.nav.next", "btn-secondary") : null,
      after ? go(after, "applicants.nav.nextNeeds", "btn-primary") : null));
}

async function renderApplicant(ctx, [id]) {
  const r = await call("applicants.detail", { id });
  const a = r.applicant;
  const manage = ctx.can("applicants.manage");
  const out = h("div", { "aria-live": "polite" });
  const reload = () => ctx.navigate(`/applicants/${id}?r=${Date.now()}`);
  const act = async (btn, fn, done) => {
    btn.disabled = true;
    try { await fn(); out.replaceChildren(notice(done)); setTimeout(reload, 900); }
    catch (e) { btn.disabled = false; showError(e, out); }
  };
  // Anything that emails the applicant shows the email first (mail-preview.js), then does it, or holds the email.
  const send = async (btn, action, payload, done, opts = {}) => {
    let go;
    try { go = await previewSend(action, payload, { btn, hold: true, ...opts }); }
    catch (e) { showError(e, out); return; }
    if (go) act(btn, () => call(action, withHold(go, payload)), sentOrHeld(go, done));
  };

  // While it waits for review, the application itself comes first, read before Invite or Decline (the owner, 11 October
  // 2026: "there should be an intuitive way to read the text first, before having to invite them to training").
  const reviewing = a.status === "applied";
  const appResponse = r.responses.find((x) => x.form_key === "application") || null;
  const [app, everyone] = await Promise.all([
    appResponse ? call("applicants.response", { id: appResponse.id }).catch(() => null) : null,
    call("applicants.list", {}).then((x) => x.applicants || []).catch(() => []),
  ]);
  const viewer = h("div", { class: "file-viewer", "aria-live": "polite" });
  const answers = app ? h("dl", { class: "answers" }, answerItems(app, { viewer })) : h("p", { class: "muted" }, t("applicants.application.none"));
  const application = reviewing
    ? section(t("applicants.application.heading"), h("p", { class: "help" }, t("applicants.application.readFirst")), viewer, answers)
    : app ? foldCard(t("applicants.application.heading"), false, viewer, answers) : null;
  const queueNav = applicantNav(ctx, a, everyone);

  // The Connect account: made by itself once the forms are in (Settings › applications.connect_accounts),
  // or by this button: when the setting is "manual", or to try again.
  function connectText(x) {
    if (x.connected) return t("applicants.connect.linked");
    return ["queued", "inactive", "failed", "test"].includes(x.connect) ? t(`applicants.connect.${x.connect}`) : t("applicants.connect.none");
  }
  let connectBtn = null;
  if (manage && a.status === "invited" && !a.connected && a.emailConfirmed && ["", "failed"].includes(a.connect)) {
    connectBtn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t(a.connect === "failed" ? "applicants.connect.retry" : "applicants.connect.make"));
    connectBtn.addEventListener("click", () => act(connectBtn, () => call("applicants.connect", { id: a.id }), t("applicants.connect.asked")));
  }
  // Training: the session, and SPILL marking a missed session by itself (applicants.mjs › markMissedTraining) or when it
  // will if nobody checks them in.
  const sessionFacts = () => (a.session ? h("span", {}, sessionLine(a.session), a.session.location ? h("span", { class: "muted small", "data-data": "" }, ` · ${a.session.location}`) : null) : h("span", { class: "muted" }, t("applicants.training.none")));
  const attendance = a.status === "invited" ? h("span", { class: `badge ${a.attendance === "attended" ? "badge-ok" : a.attendance === "no_show" ? "badge-danger" : ""}` }, statusLabel("attendance", a.attendance)) : null;
  const autoMissed = a.attendance === "no_show" && r.events.some((e) => e.kind === "attendance_no_show_auto" && e.details && e.details.session === a.sessionId);
  const ended = a.session ? sessionEnd(a.session) : null;
  const missedNote = () => (autoMissed ? h("p", { class: "alert alert-info" }, t("applicants.missed.auto", { days: String(r.missedAfterDays || 0) }))
    : a.status === "invited" && a.attendance === "rsvp" && ended && r.missedAfterDays > 0 && ended.getTime() < Date.now()
      ? h("p", { class: "small muted" }, t("applicants.missed.soon", { date: whenShort(new Date(ended.getTime() + r.missedAfterDays * 86400000).toISOString()) })) : null);

  // Their details, as facts, folded (the step at hand is in the journey's Next box). What can be done is there, in
  // Other Actions, or behind ⚙.
  // The applicant's number (AP-0142) is hidden until asked for (the owner, 17 November 2026).
  // The random ref is no longer shown on the record at all: it stays the workbook's and
  // Connect's reference for this person, and the number is the ID people cite.
  const refValue = h("span", {}, "—");
  const refBox = h("input", { type: "checkbox", id: "a-show-id" });
  refBox.addEventListener("change", () => { refValue.textContent = refBox.checked ? (a.displayId || a.ref) : "—"; });
  const details = foldCard(t("applicants.detail.contact"), false, h("dl", { class: "profile-list" },
    h("dt", {}, t("applicants.field.email")), h("dd", {}, a.email),
    a.pronouns ? [h("dt", {}, t("applicants.field.pronouns")), h("dd", { "data-data": "" }, a.pronouns)] : null,
    a.phone ? [h("dt", {}, t("applicants.field.phone")), h("dd", {}, a.phone)] : null,
    h("dt", {}, t("applicants.field.ref")), h("dd", {}, refValue, " ", h("label", { class: "check", for: "a-show-id" }, refBox, h("span", {}, t("applicants.showIds")))),
    h("dt", {}, t("applicants.field.opened")), h("dd", {}, a.emailConfirmed ? t("applicants.yes") : t("applicants.notYet")),
    h("dt", {}, t("applicants.field.connect")), h("dd", {}, connectText(a)),
    h("dt", {}, t("applicants.training.heading")), h("dd", {}, sessionFacts(), attendance ? [" ", attendance] : null)));

  // What can be done about training: Came, Missed, Undo, and moving to another session.
  const mark = (value) => (e) => send(e.currentTarget, "applicants.attendance", { ids: [a.id], value }, t("portal.saved"),
    { skipIfNone: true, intro: () => t(`applicants.preview.${value}`, { name: a.name }) });
  const attendBtns = [];
  if (manage && a.status === "invited") {
    // After a missed session the step is moving them to another one (opened below), so Attended is no longer the main button.
    if (a.attendance !== "attended") attendBtns.push(h("button", { type: "button", class: `btn ${a.attendance === "no_show" ? "btn-secondary" : "btn-primary"} btn-small`, onclick: mark("attended") }, t("applicants.attendance.attended")));
    if (a.attendance !== "no_show") attendBtns.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: mark("no_show") }, t("applicants.attendance.noShow")));
  }
  const undoBtn = manage && a.status === "invited" && a.attendance !== "rsvp"
    ? h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => act(e.currentTarget, () => call("applicants.attendance", { ids: [a.id], value: "rsvp" }), t("portal.saved")) }, t("applicants.attendance.undo")) : null;
  let moveSession = null;
  if (manage && ["applied", "invited"].includes(a.status) && a.attendance !== "attended" && r.sessions.length) {
    const sel = h("select", { id: "move-session" }, r.sessions.map((s) => h("option", { value: s.id, selected: s.id === a.sessionId }, `${s.name} · ${sessionWhen(s)}`)));
    const notify = h("input", { type: "checkbox", id: "move-notify", checked: true });
    const save = h("button", { type: "button", class: `btn ${a.attendance === "no_show" ? "btn-primary" : "btn-secondary"} btn-small` }, t("applicants.training.save"));
    save.addEventListener("click", () => send(save, "applicants.session", { id: a.id, eventId: sel.value, notify: notify.checked }, t("portal.saved"),
      { skipIfNone: true, intro: () => t("applicants.preview.session", { name: a.name }) }));
    moveSession = h("details", { class: "move-session", open: a.attendance === "no_show" || undefined }, h("summary", {}, t("applicants.training.move")),
      h("div", { class: "away-add" }, field("move-session", t("applicants.training.choose"), sel), save),
      h("label", { class: "check field", for: "move-notify" }, notify, h("span", {}, t("applicants.training.notify"))));
  }

  // The decision: after their application while it waits for review (or after a decline, to reconsider).
  // An invited applicant who hasn't been to training yet can still be declined, from Other Actions.
  const decide = (decision, opts = {}) => (e) => {
    const label = decision === "invite" ? t("applicants.decide.invite") : t("applicants.decide.decline");
    send(e.currentTarget, "applicants.decide", { id: a.id, decision, notify: opts.notify ? opts.notify.checked : true }, t("portal.saved"),
      { title: () => (decision === "invite" ? t("applicants.decide.invite") : t("applicants.decide.decline")), sendLabel: () => (decision === "invite" ? t("applicants.decide.invite") : t("applicants.decide.decline")), danger: decision === "decline", intro: () => t(decision === "invite" ? "applicants.decide.inviteConfirm" : "applicants.decide.declineConfirm", { name: a.name }) });
  };
  let decisionParts = null;
  if (manage && ["applied", "declined"].includes(a.status)) {
    const notify = h("input", { type: "checkbox", id: "decide-notify", checked: true });
    const opts = { notify };
    decisionParts = [
      a.decidedAt ? h("p", { class: "muted" }, t("applicants.decide.decidedBy", { name: a.decidedBy || "—", date: whenShort(a.decidedAt) }), a.status !== "applied" ? [" ", t("applicants.decide.reconsider")] : null) : null,
      h("label", { class: "check field", for: "decide-notify" }, notify, h("span", {}, t("applicants.decide.notify"))),
      h("div", { class: "btn-row" },
        h("button", { type: "button", class: "btn btn-primary", onclick: decide("invite", opts) }, t("applicants.decide.invite")),
        a.status !== "declined" ? h("button", { type: "button", class: "btn btn-danger", onclick: decide("decline", opts) }, t("applicants.decide.decline")) : null)];
  }

  // Onboarding: what is done, and what they sent.
  const chips = h("ul", { class: "chip-list" }, REQS.filter((k) => k in (a.done || {})).map((k) => {
    const done = !!a.done[k];
    return h("li", { class: `chip ${done ? "chip-done" : "chip-todo"}` }, h("span", { "aria-hidden": "true" }, done ? "✓ " : "○ "), t(`portal.home.readiness.${k}`),
      h("span", { class: "visually-hidden" }, `: ${done ? t("portal.home.readiness.done") : t("portal.home.readiness.todo")}`));
  }));
  const responses = r.responses.length ? h("ul", { class: "plain-list" }, r.responses.map((x) => h("li", {},
    h("a", { href: `#/applicants/response/${x.id}` }, h("span", { "data-data": "" }, (DEFAULT_FORMS[x.form_key] || {}).title || x.form_key)), " ",
    h("span", { class: "muted small" }, whenShort(x.submitted_at))))) : h("p", { class: "muted" }, t("applicants.responses.none"));
  const onboardingParts = [chips, h("h3", {}, t("applicants.responses.heading")), responses];

  /* Their time as one strip over the dated list (the owner, 5 December 2026: an uptime
   * history, not a lone status word): one block a stretch between two events, its width
   * the stretch's share of the whole span, its tone the kind of event that opened it. */
  const EVENT_TONE = { invited: "ok", auto_invited: "ok", attendance_attended: "ok", connect_created: "ok", connect_linked: "ok", connect_existing: "ok",
    declined: "danger", withdrawn: "danger", attendance_no_show: "danger", attendance_no_show_auto: "danger", connect_failed: "danger", connect_inactive: "danger",
    reminder_sent: "warn", session_changed: "warn", session_rebooked: "warn",
    applied: "accent", reapplied: "accent", form_submitted: "accent", connect_requested: "accent" };
  const history = foldCard(t("applicants.history.heading"), false,
    historyStrip(r.events.map((e, i) => ({ label: t(`applicants.event.${e.kind}`), tone: EVENT_TONE[e.kind] || "", from: e.at, to: (r.events[i + 1] || {}).at || null }))),
    h("ol", { class: "history-list" }, r.events.map((e) => h("li", {},
    h("span", { class: "muted small" }, whenShort(e.at)), " ", t(`applicants.event.${e.kind}`), e.actor ? [" ", h("span", { class: "muted small" }, t("applicants.event.by", { name: e.actor }))] : null))));

  // The reminder they need now, glowing while it's due (reminders.js; the owner, 16 October 2026: "the send reminder
  // button should be at the top, and maybe glowing, for the individual applicant page").
  const remindOpts = manage && a.status !== "withdrawn" && r.reminder
    ? { who: "applicant", id: a.id, name: a.name, reminder: r.reminder, where: out, done: () => setTimeout(reload, 900) } : null;

  // One place to act (the owner, 16 October 2026: buttons "placed randomly … very confusing"): the step they are on
  // carries its own buttons and the reminder, inside the journey's Next box, under who it is waiting on. Every step has
  // something to press there (the owner, the same day: "each state should have some action button"): the decision while
  // it waits for review, training's Came / Missed / another session, Connect's account, Activate, the practice SPILL's
  // page, and otherwise the reminder or a fresh link. Everything else on the page is facts, apart from Other Actions for
  // the rare things, and ⚙ for corrections.
  const steps = ["declined", "withdrawn"].includes(a.stage) ? null : applicantJourney(ctx, a);
  const now = steps && (steps.find((s) => s.state === "blocked") || steps.find((s) => s.state === "now"));
  const m = r.member;
  const placed = new Set();
  const resend = manage && a.status !== "withdrawn" ? h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("applicants.resend")) : null;
  if (resend) resend.addEventListener("click", () => send(resend, "applicants.resend", { id: a.id }, t("applicants.resend.done"), { intro: () => t("applicants.preview.resend", { name: a.name }) }));
  // An address nobody has proved (they never opened a private link, as with the old Google Forms): Connect can't be asked
  // for their account until it is. The call-out says so and gives both ways on: a new link, which proves it when they
  // open it, or Membership confirming it by hand behind a warning and "I understand".
  const unproved = a.status === "invited" && !a.connected && !a.emailConfirmed && ["", "failed"].includes(a.connect);
  function unprovedCallout() {
    const confirmBtn = h("button", { type: "button", class: "btn btn-quiet btn-small" }, t("applicants.unproved.confirm"));
    confirmBtn.addEventListener("click", async () => {
      const box = h("input", { type: "checkbox", id: "unproved-understand" });
      const body = h("div", {}, h("p", { class: "alert alert-warn" }, t("applicants.unproved.warning", { email: a.email })),
        h("p", {}, h("label", { class: "check", for: box.id }, box, h("span", {}, t("applicants.unproved.understand")))));
      const ok = await confirmDialog({ title: () => t("applicants.unproved.confirmTitle"), body, confirmLabel: () => t("applicants.unproved.confirmGo") });
      if (!ok) return;
      act(confirmBtn, () => call("applicants.confirmAddress", { id: a.id, understood: box.checked }), t("applicants.unproved.done"));
    });
    return h("div", { class: "alert alert-info unproved-callout", "data-applicant": "unproved" },
      h("p", {}, h("strong", {}, t("applicants.unproved.heading"))),
      h("p", {}, t("applicants.unproved.body")),
      h("div", { class: "btn-row", "data-applicant": "unproved-next" }, resend, confirmBtn));
  }
  if (now) {
    const tools = [];
    if (now.id === "application" && decisionParts) { tools.push(...decisionParts); placed.add("decision"); }
    if (now.id === "training") {
      tools.push(h("p", {}, sessionFacts()), missedNote());
      const row = [...attendBtns, undoBtn].filter(Boolean);
      if (row.length) tools.push(h("div", { class: "btn-row" }, row));
      if (undoBtn) placed.add("undo");
      if (moveSession) { tools.push(moveSession); placed.add("move"); }
    }
    if (now.id === "connect") {
      tools.push(h("p", {}, h("strong", {}, t("applicants.field.connect")), ": ", connectText(a)));
      if (connectBtn) { tools.push(h("div", { class: "btn-row" }, connectBtn)); placed.add("connect"); }
      else if (manage && unproved) { tools.push(unprovedCallout()); placed.add("resend"); }
    }
    if (now.id === "activation" && m && ctx.can("membership.activate")) { tools.push(activationSection(ctx, m, reload, { bare: true })); placed.add("activation"); }
    if (now.id === "practice" && !now.href) {
      const go = ctx.can("practice.review") && now.who === "reviewer" ? "#/practice-review" : ctx.can("practice.send") ? "#/practice-send" : "";
      if (go) now.goBtn = h("a", { class: "btn btn-small btn-secondary", href: go }, t(go === "#/practice-review" ? "portal.journey.go.review" : "portal.journey.go.practiceList"));
    }
    // In the Next box the reminder's line stands as its own line and its button joins the step's action
    // row (ui.js › journey); the fused row below is only for when the box doesn't carry it.
    if (remindOpts) { tools.push(reminderLineEl(remindOpts)); now.remindBtn = reminderButton(remindOpts); placed.add("remind"); }
    // Nothing else to press: a fresh link to their page is the one thing that always helps them along.
    const hasButton = tools.some((x) => x && x.querySelector && (x.matches("button, a.btn") || x.querySelector("button, a.btn"))) || now.href || now.goBtn || now.remindBtn;
    if (!hasButton && resend) { tools.push(h("div", { class: "btn-row" }, resend)); placed.add("resend"); }
    if (tools.length) now.extra = h("div", { class: "journey-actions" }, tools);
  }
  // The reminder as one fused row, when the Next box didn't take it (no step at hand): the reminder sits
  // at the right of its row, like the step's other actions (the owner, 4 December 2026, correcting the
  // same evening's invite/decline move: the decision pair belongs on the left, where it has always been;
  // the reminder was the one out of place). The row's status line stays with the button, just before it
  // (portal.css), so the button itself lands at the row's right edge.
  const remindRow = remindOpts && !placed.has("remind") ? reminderRow(remindOpts) : null;
  if (remindRow) remindRow.classList.add("btn-row-end");
  const decision = decisionParts && !placed.has("decision") ? section(t("applicants.decide.heading"), ...decisionParts) : null;
  // Whose turn it is, said plainly, and whether that is the person looking.
  const yours = yourTurn(ctx, now);

  let other = null;
  if (manage && a.status !== "withdrawn") {
    const wd = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("applicants.withdraw"));
    wd.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("applicants.withdraw"), body: () => t("applicants.withdraw.confirm", { name: a.name }), danger: true });
      if (ok) act(wd, () => call("applicants.withdraw", { id: a.id, confirm: true }), t("applicants.withdraw.done"));
    });
    const decline = a.status === "invited" && a.attendance === "rsvp"
      ? h("button", { type: "button", class: "btn btn-danger btn-small", onclick: decide("decline") }, t("applicants.decide.decline")) : null;
    other = foldCard(t("applicants.more.heading"), false,
      h("div", { class: "btn-row" }, placed.has("resend") ? null : resend, placed.has("connect") ? null : connectBtn, placed.has("undo") ? null : undoBtn, decline, wd),
      placed.has("move") ? null : moveSession);
  }

  // Only the step they are on is open: its Next box above, and on the forms step what they have sent. The rest is folded
  // to one line each, to open when it is wanted (the owner, 16 October 2026: "only show relevant information to the
  // current step, while the rest should be hidden by default").
  const at = now ? now.id : null;
  const onboarding = foldCard(t("applicants.forms.heading"), at === "forms", ...onboardingParts);
  const emails = foldCard(t("applicants.emails.heading"), false, h("p", { class: "small muted" }, t("applicants.emails.help")),
    emailReceipts(r.emails || [], { refresh: async () => (await call("applicants.emails", { id: a.id })).emails }));

  // Once Connect has made their account, this is also their membership page: activation, the record behind it and
  // suspension, so onboarding, their forms and Activate are in one place (the owner, 11 October 2026).
  page(a.name,
    h("p", {}, h("a", { href: ctx.can("membership.read") ? (reviewing ? "#/membership?tab=pipeline&stage=review" : "#/membership?tab=pipeline") : (reviewing ? "#/applicants?tab=list&stage=review" : "#/applicants?tab=list") }, t("applicants.back"))),
    h("p", { class: "cluster" }, stageBadge(a.stage), " ", testBadge(a), " ",
      m && m.person.ssid ? h("span", { class: "badge" }, `${t("member.col.ssid")}: ${m.person.ssid}`) : null, " ",
      m && (m.person.suspended || !m.person.intranet_active) ? intranetBadge(false, m.person.intranet_active, m.person.suspended) : null, " ",
      h("span", { class: "muted" }, t("applicants.detail.applied", { date: whenShort(a.appliedAt) }))),
    queueNav,
    out,
    reviewing ? [application, decision] : null,
    steps ? section(t("portal.journey.heading"), journey(steps, { yours })) : null,
    placed.has("remind") ? null : remindRow,
    reviewing ? null : decision,
    at === "forms" ? onboarding : null,
    m && !placed.has("activation") ? activationSection(ctx, m, reload, { folded: at !== "activation" }) : null,
    // The rare buttons straight under Activation, not at the foot (the owner, 11 October 2026).
    h("div", { class: "fold-stack" },
      other,
      details,
      at === "forms" ? null : onboarding,
      reviewing ? null : application,
      m ? recordSections(m, { folded: true }) : null,
      emails,
      history, m ? suspendSection(ctx, m, reload, { folded: true }) : null));
  document.querySelector("#page-title").setAttribute("data-data", "");
  // Correct or Override, behind ⚙ at the top of the page (the owner, 11 October 2026: "Override should actually be a settings icon").
  if (manage) titleTools(...overrideButtons({ gearClass: "applicant-edit-btn", open: (anchor, opts) => openOverrideDialog(applicantOverride(a, r.allSessions || [], reload), anchor, opts) }));
}

/* ⚙: Correct or Override for an application — the shared dialog (person-edit.js), fed this page's fields
 * and save action: their details, status, attendance, session (past ones too) and each onboarding
 * requirement, through applicants.edit. A membership record's page opens the same dialog with its own
 * fields (practice and the Connect account among them). Nobody is emailed. */
function applicantOverride(a, sessions, reload) {
  // Their own session stays listed even when the session list no longer carries it.
  const list = sessions.some((x) => x.id === a.sessionId) || !a.session ? sessions : [a.session, ...sessions];
  return {
    idPrefix: "ed",
    helpKey: "applicants.edit.help",
    contact: { name: a.name, pronouns: a.pronouns, email: a.email, emailLinked: !!a.connected, phone: a.phone,
      status: a.status, statuses: ["applied", "invited", "declined", "withdrawn"] },
    attendance: { options: ["rsvp", "attended", "no_show"].map((v) => [v, statusLabel("attendance", v)]), value: a.attendance },
    sessions: sessionOptions(list),
    sessionId: a.sessionId || "",
    requirements: REQS.filter((k) => k in (a.done || {})).map((k) => ({ k, label: t(`portal.home.readiness.${k}`), done: !!a.done[k] })),
    buildChanges(v) {
      const changes = {};
      if (v.name !== undefined && v.name.trim() !== a.name) changes.name = v.name;
      if (v.pronouns !== undefined && v.pronouns.trim() !== (a.pronouns || "")) changes.pronouns = v.pronouns;
      if (v.phone !== undefined && v.phone.trim() !== (a.phone || "")) changes.phone = v.phone;
      if (v.email !== undefined && !a.connected && v.email.trim().toLowerCase() !== a.email) changes.email = v.email;
      if (v.status !== undefined && v.status !== a.status) changes.status = v.status;
      if (v.attendance !== a.attendance) changes.attendance = v.attendance;
      if (v.sessionId !== (a.sessionId || "")) changes.sessionId = v.sessionId;
      const req = {};
      for (const [k, val] of Object.entries(v.requirements)) if (val) req[k] = val === "done";
      if (Object.keys(req).length) changes.requirements = req;
      return changes;
    },
    submit: (changes) => call("applicants.edit", { id: a.id, changes }),
    reload,
  };
}

async function render(ctx, _groups, params) {
  const tab = TABS.includes(params.get("tab")) ? params.get("tab") : "list";
  if (params.get("imported") === "1") setTimeout(() => openImported(ctx), 0);
  if (tab === "checkin") return renderCheckin(ctx, params);
  if (tab === "responses") return renderResponses(ctx, params);
  // The list lives in Membership › Onboarding since the combine (3 December 2026): a caller who
  // may open Membership lands there, with the address's stage and session carried across. An
  // ?imported=1 arrival stays here — the import dialog opens over this section. A caller
  // without membership.read keeps the list below: it is the one list their role opens, it shows
  // the applicants columns only, and member.pipeline is never fetched for it.
  if (params.get("imported") !== "1" && ctx.can("membership.read")) {
    // Active supporters are Membership's Active tab, not a stage of the pipeline.
    if (params.get("stage") === "active") return ctx.navigate("/membership?tab=active");
    const p = new URLSearchParams({ tab: "pipeline" });
    if (STAGES.includes(params.get("stage"))) p.set("stage", params.get("stage"));
    if (params.get("session")) p.set("session", params.get("session"));
    if (params.get("q")) p.set("q", params.get("q"));
    return ctx.navigate(`/membership?${p}`);
  }
  return renderList(ctx, params);
}

export const routes = [
  { pattern: /^\/applicants$/, render, caps: ["applicants.read"], live: ["people"] },
  { pattern: /^\/applicants\/response\/([0-9a-f-]{36})$/, render: renderResponse, caps: ["applicants.read"] },
  { pattern: /^\/applicants\/([0-9a-f-]{36})$/, render: renderApplicant, caps: ["applicants.read"] },
];
