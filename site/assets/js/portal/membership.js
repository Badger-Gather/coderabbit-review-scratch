/* Portal screens: Membership (#/membership). Onboarding evidence, practice progress (IDs and
 * statuses only), activation and the program year. No case content or SPILLer data appears here —
 * the membership actions never return any. */

import { call } from "../lib/api.js";
import { holdPipeline } from "../lib/hold.js";
import { busy } from "../lib/dom.js";
import { errorText } from "../lib/content.js";
import { h, t, md, page, section, table, stackable, badge, when, whenBrief, sinceAction, notice, showError, confirmDialog, field, statusLabel, journey, onboardingSteps, foldCard, yourTurn,
  listBar, announce, applicantNeedsYou, titleTools, openDialog, closeDialog, snapshotControls, controlsDirty, askDiscard, downloadText, APPLICANT_STAGE_TONE, spillArt } from "./ui.js";
import { sessionWhen, DEFAULT_FORMS } from "/shared/forms.mjs";
import { iconSvg } from "/shared/icons.mjs";
import { rosterButton, rosterResult } from "./roster.js";
import { formsButton, formsResult } from "./form-upload.js";
import { initials } from "./photos.js";
import { recruitmentView } from "./recruitment.js";
import { alumniButton, alumniView } from "./alumni.js";
import { pageMenu, tabsMore } from "./menus.js";
import { overrideButtons, openOverrideDialog, sessionOptions } from "./person-edit.js";
import { reminderRow, reminderButton, reminderLineEl, reminderBulk } from "./reminders.js";
import { previewSend, withHold, sentOrHeld, sendCallout } from "./mail-preview.js";
import { mailEveryone, importedCallout } from "./application-import.js";
import { remembered } from "./choices.js";
import { REQS, chips, recordCell, historyStrip, intranetBadge, personHref, SORTS, byName, bySsid, connectCell, stageCell, breakable, directoryActive, directoryRoster } from "./people.js";

/* What the imported applicants' transition email did, said once on the list it reloads
 * (the same pattern people.js keeps for the Directory's Active view). */
let moved = null;
const movedNote = () => { const msg = moved; moved = null; return msg ? notice(msg) : null; };
import { readState, isRouterOwnedError } from "../lib/read-state.js";
import { CAMPUS } from "/shared/campus.generated.mjs";

const TABS = ["pipeline", "active", "suspended", "year", "alumni", "recruitment", "roster"];
// Alumni is for those who keep the roster (membership.roster); the server refuses everyone else too.
// Active Supporters and the Campus Roster are views of the Directory (the combine, 3 December
// 2026; people.js), behind the same permissions — and tabs of this page too (workflow review S6,
// 3 December 2026: one list, two doors). The tabs below render the Directory's own view
// functions, so Membership list-work never has to leave Membership, and no second list exists.
// The Campus Roster tab exists only where the roster is the campus's own (a standalone
// instance): under Connect the roster is Connect's, and this page shows nothing of it.
const tabsFor = (ctx) => TABS.filter((x) => (x !== "alumni" || ctx.can("membership.roster")) && (x !== "recruitment" || ctx.can("recruitment.manage")) && (x !== "roster" || (ctx.can("membership.roster") && CAMPUS.providers.roster === "standalone")));

/* The views and the uploads in one row (owner, 9 Oct 2026), kept short (owner, 11 Oct 2026: "things like alumni don't
 * need to always be there"): Onboarding, then the Directory (the owner, 19 October 2026: "There
 * should also be a tab that links to the directory page in membership"), then ⋯ for Suspended, Program Year and Alumni,
 * then Send Reminders on Onboarding (the owner, the same day: "a handy way to send a reminder") and Upload ▾ (a roster,
 * form answers, alumni). The tab you're on always shows. An upload returns to the view it started from. `said`: where
 * a send says what it did. */
function bar(ctx, tab, said = null) {
  const tabs = tabsFor(ctx).map((x) => ({ id: x, label: t(`member.tab.${x}`), href: `#/membership?tab=${x}`, more: ["suspended", "year", "alumni", "recruitment", "roster"].includes(x) }));
  if (ctx.can("directory.read")) tabs.splice(tabs.some((x) => x.id === "active") ? 2 : 1, 0, { id: "directory", label: t("member.tab.directory"), href: "#/directory" });
  const roster = ctx.can("membership.roster");
  const upload = roster ? pageMenu({ label: t("member.upload.menu"), text: t("member.upload.menu"), icon: "upload", items: [
    tab !== "alumni" ? { label: t("member.roster.open"), icon: "upload", run: () => rosterButton(ctx, tab).click() } : null,
    tab !== "alumni" ? { label: t("member.forms.open"), icon: "upload", run: () => formsButton(ctx, tab).click() } : null,
    { label: t("member.alumni.open"), icon: "upload", run: () => alumniButton(ctx).click() },
  ] }) : null;
  const remind = tab === "pipeline" && said ? reminderBulk(ctx, ["application", "onboarding"], { where: said, onSent: () => ctx.navigate(`/membership?tab=pipeline&r=${Date.now()}`) }) : null;
  return tabsMore({ label: t("member.tabsLabel"), tabs, active: tab, extra: [remind, upload] });
}

const missingText = (rd) => (rd.missing || []).map((k) => t(`portal.home.readiness.${k}`)).join(", ");

/* Onboarding in a fold for each stage, open, in the order people move through (the owner, 19 October 2026: "The onboarding
 * page in membership should also be broken into the different open tabs"). An application with no account yet sits in
 * the fold of its own stage. Anyone matching none of them is listed last, so nobody drops off the page. */
/* What someone still owes, read off their readiness — the folds sort by what blocks them, the same
 * for an account and for an application. An account holder who owed training alone used to land in
 * Onboarding Forms (their stage is the one residual "onboarding"), a declined practice attempt sat
 * in Practice SPILL Underway though it is over, and someone whose practice is approved but who
 * still owes a form sat in Waiting for Activation, which activation itself would refuse. */
const FORM_KINDS = ["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"];
const owes = (p, k) => { const r = p.readiness && p.readiness.requirements && p.readiness.requirements[k]; return !!(r && r.required && !r.done); };
const owesForm = (p) => FORM_KINDS.some((k) => owes(p, k));
const FOLDS = [
  { id: "training", has: (p) => (p.noAccount ? ["review", "invited", "no_show"].includes(p.appStage) : ["onboarding", "awaiting_activation"].includes(p.stage) && owes(p, "training")) },
  { id: "forms", has: (p) => (p.noAccount ? p.appStage === "forms" : ["onboarding", "awaiting_activation"].includes(p.stage) && owesForm(p)) },
  { id: "connect", has: (p) => (p.noAccount ? p.appStage === "connect" : !!p.waiting && ["onboarding", "ready"].includes(p.stage)) },
  { id: "ready", has: (p) => !p.noAccount && p.stage === "ready" },
  { id: "practice", has: (p) => !p.noAccount && ["queued", "offered", "accepted", "revision_requested"].includes(p.stage) },
  { id: "review", has: (p) => !p.noAccount && p.stage === "submitted" },
  { id: "activation", has: (p) => !p.noAccount && p.stage === "awaiting_activation" && !!(p.readiness && p.readiness.readyForActivation) },
];

/* The applicant stages the Onboarding stage filter offers — Applicants › All's own list, carried
 * over when that list retired into this one (the combine, 3 December 2026). "Active" is not among
 * them: active supporters are the Active Supporters tab. A person's stage here is their
 * application's, which the server sends as appStage only to callers who may see applications. */
const APP_STAGES = ["review", "invited", "no_show", "forms", "connect", "practice", "declined", "withdrawn"];
/* The one thing that moves each person on, in their row (the owner, 19 October 2026: "if you want to do something there
 * should be some action button for each person in the membership area to move them to the next stage"): what they
 * are waiting on you for (Mark Attended, Make Their Connect Account, Send a Practice SPILL, Review Their Practice,
 * Activate), else the reminder they need, else nothing — their name in the row leads to their page. Every action
 * is the one their own page has, checked again by the server. */
function nextStep(ctx, p, { reminders, said, reload }) {
  const named = (key) => [h("span", {}, t(key)), h("span", { class: "visually-hidden" }, `: ${p.name}`)];
  const link = (href, key) => h("a", { class: "btn btn-secondary btn-small", href }, named(key));
  const button = (key, run) => {
    const b = h("button", { type: "button", class: "btn btn-primary btn-small" }, named(key));
    b.addEventListener("click", () => run(b));
    return b;
  };
  const done = (msg) => { said.replaceChildren(notice(msg)); announce(msg); setTimeout(reload, 900); };
  const fail = (b, e) => { b.disabled = false; showError(e, said); };
  // A declined or withdrawn application is finished: nothing on this list moves it on, and no
  // reminder is offered for it. These rows came from Applicants › All, which offered them no
  // step either (the combine, 3 December 2026).
  if (p.appStage === "declined" || p.appStage === "withdrawn") return "";
  const manage = ctx.can("applicants.manage");
  if (p.noAccount) {
    const row = { stage: p.appStage, connect: p.connect, attendance: p.attendance, session: p.session };
    if (p.appStage === "review" && ctx.can("applicants.read")) return link(`#/applicants/${p.applicantId}`, "member.next.read");
    /* Attendance is marked in Training Check-In only (the combine, 3 December 2026): this step links
     * there, opened on their session, where the same person is ticked and marked with the same email
     * preview this button used to run. */
    if (p.appStage === "invited" && manage && applicantNeedsYou(ctx, row)) {
      return link(p.session && p.session.id ? `#/applicants?tab=checkin&session=${encodeURIComponent(p.session.id)}` : "#/applicants?tab=checkin", "member.next.attended");
    }
    if (p.appStage === "connect" && manage && !p.emailConfirmed && ["", "failed"].includes(p.connect || "")) return link(`#/applicants/${p.applicantId}`, "member.next.unproved");
    if (p.appStage === "connect" && manage && ["", "failed"].includes(p.connect || "")) {
      return button(p.connect === "failed" ? "member.next.connectAgain" : "member.next.connect", async (b) => {
        try { await busy(b, () => call("applicants.connect", { id: p.applicantId }), t("portal.working")); done(t("applicants.connect.asked")); }
        catch (e) { fail(b, e); }
      });
    }
  } else {
    if (p.stage === "awaiting_activation" && ctx.can("membership.activate")) {
      return button("member.activate", async (b) => {
        if (!(await confirmDialog({ title: () => t("member.activate"), body: () => t("member.activate.confirm", { name: p.name, year: p.readiness.year }) }))) return;
        try { const res = await busy(b, () => call("member.activate", { personId: p.personId }), t("portal.working")); done(t("member.activate.done", { ssid: res.ssid, year: res.year })); }
        catch (e) { fail(b, e); }
      });
    }
    if (p.stage === "ready" && ctx.can("practice.send")) return link(`#/practice-send?person=${p.personId}`, "member.next.practice");
    if (p.stage === "submitted" && ctx.can("practice.review")) return link("#/practice-review", "member.next.review");
  }
  // Otherwise it waits on them: the reminder they need, when one is due.
  const rm = (p.applicantId && reminders.get(`applicant:${p.applicantId}`)) || (p.personId && (reminders.get(`supporter:${p.personId}`) || reminders.get(`practice:${p.personId}`)));
  if (rm) return reminderButton({ who: rm.who, id: rm.id, name: p.name, reminder: rm.reminder, where: said, done: () => setTimeout(reload, 900), small: true });
  // Nothing moves them on from here: their name at the left of the row is the one way to their page
  // (placement audit, Finding 11 — a second "Open" target for the same page was removed).
  return "";
}

/* Everyone who needs a reminder now, by who they are: `applicant:<application>`, `supporter:<person>` and
 * `practice:<person>` (a practice SPILL waiting on them), each { who, id, reminder } for reminderButton. */
async function remindersByPerson(ctx) {
  const out = new Map();
  if (!["applicants.manage", "membership.year", "practice.send"].some((c) => ctx.can(c))) return out;
  let r;
  try { r = await call("reminders.list"); } catch { return out; }
  for (const p of r.processes || []) {
    if (p.process === "response") continue;
    for (const g of p.types) for (const x of g.people) {
      const key = x.who === "practice" ? `practice:${x.personId}` : `${x.who}:${x.id}`;
      if (!out.has(key)) out.set(key, { who: x.who, id: x.id, reminder: { type: g.type, lastAt: x.lastAt, hold: x.hold, holdAt: x.holdAt, holdUntil: x.holdUntil } });
    }
  }
  return out;
}

async function renderList(ctx, _groups, params) {
  // The tab and sort are remembered (choices.js): an address that names them wins; one that names
  // neither opens where the list was left. What is drawn is what is kept, so following a link that
  // names a tab alone leaves the sort at its first order again, as the address says.
  // Active Supporters and the Campus Roster open the Directory's views inside this page
  // (workflow review S6): the same view functions people.js renders at #/directory, with this
  // page's heading and tab bar — one list, two doors, no duplicated list.
  if (params.get("tab") === "active" && tabsFor(ctx).includes("active")) { return directoryActive(ctx, bar(ctx, "active"), params, { base: "/membership?tab=active", heading: t("member.heading") }); }
  if (params.get("tab") === "roster" && tabsFor(ctx).includes("roster")) { return directoryRoster(ctx, bar(ctx, "roster"), { base: "/membership?tab=roster", heading: t("member.heading") }); }
  const choices = remembered(ctx, "membership");
  const saved = !params.get("tab") && !params.get("sort") && !params.get("stage") && !params.get("session") ? choices.get() : null;
  const tab = tabsFor(ctx).includes(params.get("tab")) ? params.get("tab") : saved && tabsFor(ctx).includes(saved.tab) ? saved.tab : "pipeline";
  if (tab === "recruitment") { choices.set({ tab, sort: "first" }); return page(t("member.heading"), bar(ctx, "recruitment"), ...(await recruitmentView(ctx))); }
  if (tab === "year") { choices.set({ tab, sort: "first" }); return renderYear(ctx, params); }
  if (tab === "alumni") { choices.set({ tab, sort: "first" }); return page(t("member.heading"), bar(ctx, "alumni"), ...(await alumniView(ctx, params))); }
  const sort = SORTS.includes(params.get("sort")) ? params.get("sort") : saved && SORTS.includes(saved.sort) ? saved.sort : "first";
  let r, reminders;
  try {
    [r, reminders] = await Promise.all([holdPipeline(ctx, { fresh: !!params.get("r") }), tab === "pipeline" ? remindersByPerson(ctx) : new Map()]);
  } catch (e) {
    if (isRouterOwnedError(e)) throw e;
    // A failed live redraw leaves the drawn list as it was (the router's rule): rethrow then.
    if (document.getElementById("main")?.querySelector("#m-find, #m-sort")) throw e;
    // A failed read is the read-state piece's `failed` state, never the list's empty wording.
    return page(t("member.heading"), bar(ctx, tab), readState({ state: "failed", onRetry: () => ctx.navigate(`/membership?tab=${tab}&r=${Date.now()}`) }));
  }
  // The stage and training-session filters are Applicants › All's, carried into Onboarding when
  // that list retired (the combine, 3 December 2026). They live only on Onboarding, and only for
  // callers the server shows applications to (applicantsVisible): everyone else's Onboarding is
  // exactly what it was, behind the same membership.read gate as before.
  const appsShown = tab === "pipeline" && r.applicantsVisible === true;
  const stageF = appsShown && APP_STAGES.includes(params.get("stage")) ? params.get("stage") : appsShown && saved && APP_STAGES.includes(saved.stage) ? saved.stage : "";
  let sessionF = appsShown ? params.get("session") || (saved && saved.session) || "" : "";
  // A remembered session the list no longer names is not a filter any more.
  if (sessionF && !(r.sessions || []).some((s) => s.id === sessionF)) sessionF = "";
  choices.set(tab === "pipeline" ? { tab, sort, stage: stageF, session: sessionF } : { tab, sort });
  // A suspended account is listed only under Suspended (the owner, 17 October 2026: "I also should not be seeing suspended
  // accounts"). Onboarding also lists the applications onboarding before Connect has made their account, under the application.
  const accounts = (r.people || []).filter((p) => (tab === "suspended" ? p.suspended : !p.suspended && p.stage !== "active"));
  const people = (tab !== "pipeline" ? accounts : [...accounts, ...(r.applicants || []).map((a) => ({ ...a, personId: null, ssid: null, stage: "onboarding", noAccount: true }))])
    .sort(sort === "ssid" ? bySsid : byName);
  const listed = tab === "pipeline" ? people.filter((p) => (!stageF || p.appStage === stageF) && (!sessionF || p.sessionId === sessionF)) : people;
  const said = h("div", { class: "view-tabs-said", "aria-live": "polite" });
  const reload = () => ctx.navigate(`/membership?tab=${tab}${sort === "first" ? "" : `&sort=${sort}`}${stageF ? `&stage=${stageF}` : ""}${sessionF ? `&session=${sessionF}` : ""}&r=${Date.now()}`);
  // The imported applicants' transition-email callout stood at the top of Applicants › All; the
  // people it concerns are listed here now, so the callout stands here (the combine, 3 December 2026).
  const imported = tab === "pipeline" ? await importedCallout(ctx, (msg) => { moved = msg; reload(); }) : null;
  /* Forms redo, in bulk (domain/form-redo.mjs): a Choose column for anyone holding the Forms
   * pop-up's permission, and one press below the list that asks every ticked supporter to fill
   * in both forms again — the Applicants check-in's tick-and-act shape. The tick stands in a
   * label of its own (the owner, 6 December 2026: "the option to select multiple rows is too
   * small"): the label is the 44px tap target and the box itself is the forms' own 22px
   * (portal-admin.css, by the col-pick rule), not the browser's 13px. */
  const canRedo = ctx.can("case.match");
  const redoBoxes = new Map();
  const cols = [
    canRedo ? { label: "", class: "col-pick", cell: (p) => { if (!p.personId) return "—"; const cb = h("input", { type: "checkbox", "aria-label": t("member.redo.selectOne", { name: p.name }) }); redoBoxes.set(p.personId, cb); return h("label", { class: "pick-cell" }, cb); } } : null,
    { label: t("member.col.name"), sort: (p) => p.name, cell: (p) => h("span", { class: "cluster" }, h("a", { class: "row-name", href: personHref(ctx, p.personId, p.applicantId) }, p.name), " ", p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("member.col.email"), sort: (p) => p.email, cell: (p) => h("span", {}, breakable(p.email)) },
    { label: t("member.col.ssid"), sort: (p) => p.ssid || "", cell: (p) => p.ssid || "—" },
    { label: t("member.col.stage"), sort: (p) => (p.noAccount ? statusLabel("applicant", p.appStage) : statusLabel("practice", p.stage)), cell: stageCell },
    // The Applied date is Applicants › All's column, carried over with its filters (the combine,
    // 3 December 2026): shown on Onboarding, and only to callers shown applications.
    tab === "pipeline" && appsShown ? { label: t("applicants.col.applied"), sort: (p) => p.appliedAt || "", cell: (p) => (p.appliedAt ? whenBrief(p.appliedAt) : "—") } : null,
    { label: t("member.col.evidence"), sort: (p) => { const reqs = (p.readiness && p.readiness.requirements) || {}; return REQS.filter((k) => reqs[k] && reqs[k].done).length; }, cell: (p) => recordCell(ctx, p) },
    { label: t("member.col.intranet"), sort: (p) => (p.noAccount
      ? (p.appStage !== "connect" ? t("member.intranet.na") : t(p.connect === "queued" ? "member.intranet.making" : p.connect === "failed" ? "member.intranet.failed" : "member.intranet.noAccount"))
      : p.suspended ? t("member.intranet.suspended") : p.waiting ? t("member.intranet.waiting") : p.intranetActive ? t("member.intranet.active") : t("member.intranet.inactive")), cell: connectCell },
    tab === "pipeline" ? { label: t("member.col.next"), cell: (p) => nextStep(ctx, p, { reminders, said, reload }) } : null,
  ].filter(Boolean);
  const sortSel = h("select", { id: "m-sort" }, SORTS.map((x) => h("option", { value: x, selected: x === sort }, t(`member.sort.${x}`))));
  const stageSel = appsShown ? h("select", { id: "m-stage" }, h("option", { value: "" }, t("applicants.filter.all")),
    APP_STAGES.map((s) => h("option", { value: s, selected: s === stageF }, statusLabel("applicant", s)))) : null;
  const sessionSel = appsShown ? h("select", { id: "m-session" }, h("option", { value: "" }, t("applicants.filter.allSessions")),
    (r.sessions || []).map((s) => h("option", { value: s.id, selected: s.id === sessionF }, `${s.session.name} · ${sessionWhen(s.session)}`))) : null;
  // One navigation for the sort and the two filters, each keeping the others as they stand.
  const goList = () => {
    const p = new URLSearchParams({ tab });
    if (sortSel.value !== "first") p.set("sort", sortSel.value);
    if (stageSel && stageSel.value) p.set("stage", stageSel.value);
    if (sessionSel && sessionSel.value) p.set("session", sessionSel.value);
    ctx.navigate(`/membership?${p}`);
  };
  sortSel.addEventListener("change", goList);
  if (stageSel) stageSel.addEventListener("change", goList);
  if (sessionSel) sessionSel.addEventListener("change", goList);
  /* A find box over the names and addresses listed, narrowing as you type (the workflow review,
   * 3 December 2026): rows hide in place, a fold with nothing left in it steps aside, and the
   * count reads what is shown. It goes through the bar's search slot, so it sits on the same
   * line as the sort and the count, as the other find rows do (the owner, 3 December 2026:
   * the Membership search sits on one line). */
  const find = h("input", { type: "search", id: "m-find", autocomplete: "off" });
  const countEl = h("span", { class: "list-count" }, t("member.count", { n: String(listed.length) }));
  /* The list tools Applicants › All had, carried over with the list (the combine, 3 December
   * 2026): copy the addresses of everyone the filters list, and the applicants CSV. The copy
   * covers only the rows on this screen; the CSV is the applicants export itself, so it is
   * offered only to callers who may see applications — and the server checks applicants.read
   * for it again. */
  const copyListed = () => {
    const list = listed.map((p) => p.email).filter(Boolean);
    if (!list.length) return;
    navigator.clipboard.writeText(list.join(", ")).then(() => { said.replaceChildren(notice(t("applicants.copied", { n: String(list.length) }))); }).catch(() => {
      const ta = h("textarea", { rows: 3, readonly: true, "aria-label": t("applicants.copyEmails") }, list.join(", "));
      said.replaceChildren(h("p", { class: "alert alert-info" }, t("applicants.copyFailed")), ta);
      ta.select();
    });
  };
  const csvListed = async () => {
    try { const out = await call("applicants.csv", { what: "applicants" }); downloadText(out.filename, out.csv); }
    catch (e) { showError(e, said); }
  };
  const moreTools = tab === "pipeline" ? pageMenu({ label: t("applicants.listTools"), items: [
    { label: t("applicants.copyEmails"), icon: "mail", run: copyListed },
    ctx.can("applicants.read") ? { label: t("applicants.csv"), icon: "download", run: csvListed } : null,
  ] }) : null;
  const filters = [[sortSel, t("member.sort.label")]];
  if (stageSel) filters.push([stageSel, t("applicants.filter.stage")]);
  if (sessionSel) filters.push([sessionSel, t("applicants.filter.session")]);
  const tools = listed.length || stageF || sessionF ? listBar({ search: find, searchLabel: t("member.find"), filters, end: moreTools ? [countEl, moreTools] : [countEl] }) : null;
  const empty = t(tab === "active" ? "member.emptyActive" : tab === "suspended" ? "member.emptySuspended" : stageF || sessionF ? "applicants.emptyFilter" : "member.empty");
  let body;
  let redoHost = null;
  const bodyNodes = [];
  /* Every table this list draws goes through stackable (ui.js), the portal's ordinary
   * treatment: a table at desktop widths, its rows as labelled cards on a phone. The
   * wide treatment that stacked these lists at every width (6 December 2026, so the
   * Next Step button could never stand past the box's edge) stood for a day: the owner
   * ruled the same evening that the tables themselves were missing ("Tables are
   * missing", over this screen), so the table form stands again — inside its box,
   * which scrolls sideways when the nine columns run wider than the column, as every
   * portal table does. */
  if (tab === "pipeline" && listed.length && stageF) {
    // One stage asked for: one table, as Applicants › All drew a single stage.
    body = stackable(table(cols, listed, { caption: t(`member.tab.${tab}`), empty }));
    bodyNodes.push({ rows: listed, node: body });
  } else if (tab === "pipeline" && listed.length) {
    // Who has withdrawn is drawn out of the step folds into a fold of its own at the bottom,
    // shut — Applicants › All kept them the same way, out of the way of the work (the combine,
    // 3 December 2026).
    const withdrawnRows = listed.filter((p) => p.appStage === "withdrawn");
    const rest = withdrawnRows.length ? listed.filter((p) => p.appStage !== "withdrawn") : listed;
    const left = new Set(rest);
    const folds = FOLDS.map((f) => ({ id: f.id, rows: rest.filter((p) => f.has(p) && left.delete(p)) })).filter((f) => f.rows.length);
    if (left.size) folds.push({ id: "other", rows: [...left] });
    body = folds.map((f) => {
      const title = t("member.fold", { stage: t(`member.fold.${f.id}`), n: String(f.rows.length) });
      const node = foldCard(title, true, stackable(table(cols, f.rows, { caption: title })));
      bodyNodes.push({ rows: f.rows, node });
      return node;
    });
    redoHost = body[body.length - 1] || null;
    if (withdrawnRows.length) {
      const title = t("applicants.withdrawnFold", { n: String(withdrawnRows.length) });
      const node = foldCard(title, false, stackable(table(cols, withdrawnRows, { caption: title })));
      bodyNodes.push({ rows: withdrawnRows, node });
      body = [...body, node];
    }
  } else if (listed.length) {
    body = stackable(table(cols, listed, { caption: t(`member.tab.${tab}`), empty }));
    bodyNodes.push({ rows: listed, node: body });
  } else body = stackable(table(cols, listed, { caption: t(`member.tab.${tab}`), empty }));
  const noMatch = h("p", { class: "muted", hidden: true }, t("member.findNone"));
  find.addEventListener("input", () => {
    const q = find.value.trim().toLowerCase();
    let shownN = 0;
    for (const { rows: rs, node } of bodyNodes) {
      let n = 0;
      for (const tr of node.querySelectorAll("tbody tr")) {
        const p = tr.__row;
        if (!p) continue;
        const hit = !q || `${p.name} ${p.email}`.toLowerCase().includes(q);
        tr.hidden = !hit;
        if (hit) n++;
      }
      if (node.tagName === "DETAILS") node.hidden = !!q && n === 0;
      shownN += n;
    }
    countEl.textContent = t("member.count", { n: String(shownN) });
    noMatch.hidden = !(q && shownN === 0);
  });
  // A search carried over from the retired applicants list (?q=, kept by its redirect) starts
  // in the find box, as if typed.
  if (tab === "pipeline" && params.get("q")) { find.value = params.get("q"); find.dispatchEvent(new Event("input")); }
  const bulkRedo = async (e) => {
    const ids = [...redoBoxes.entries()].filter(([, cb]) => cb.checked).map(([id]) => id);
    if (!ids.length) { said.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t("member.redo.pick"))); return; }
    const payload = { personIds: ids };
    let go;
    try { go = await previewSend("coord.formsRedoBulk", payload, { btn: e.currentTarget, skipIfNone: true, hold: true, intro: () => t("member.redo.confirm", { n: String(ids.length) }) }); }
    catch (err) { showError(err, said); return; }
    if (!go) return;
    try {
      const res = await call("coord.formsRedoBulk", withHold(go, payload));
      said.replaceChildren(res.emailed ? notice(t("member.redo.done", { n: String(res.emailed) })) : h("p", { class: "alert alert-info", role: "status" }, t("member.redo.none")));
      if (res.emailed) setTimeout(reload, 900);
    } catch (err) { showError(err, said); }
  };
  const redoTools = canRedo && people.some((p) => p.personId) ? h("div", { class: "btn-row" },
    h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => { for (const cb of redoBoxes.values()) cb.checked = true; } }, t("member.redo.selectAll")),
    h("button", { type: "button", class: "btn btn-primary btn-small", onclick: bulkRedo }, t("member.redo.request"))) : null;
  // The bulk redo row stands inside the last stage fold — the panel it acts on — instead of
  // flat beneath it (containers rest, 4 December 2026). Where the list is one bare table (a
  // single stage asked for, or another tab) there is no panel, and the row keeps its place
  // under the list.
  const redoInPanel = !!(redoTools && redoHost);
  if (redoInPanel) redoHost.appendChild(redoTools);
  page(t("member.heading"), bar(ctx, tab, said), said, appsHiddenNote(tab, r), imported, rosterResult(params), formsResult(params),
    movedNote(), tools, body, redoInPanel ? null : redoTools, listed.length ? noMatch : null);
}

/* Onboarding lists applications only for callers whose role includes them; for everyone else the server
 * sends none, and this line at the top of the tab says so (the owner, 24 November 2026). Driven by the
 * response's applicantsVisible flag, not by an empty list: a permitted caller can have none either. */
const appsHiddenNote = (tab, r) => (tab === "pipeline" && r && r.applicantsVisible === false ? notice(t("member.applicantsHidden")) : null);

/* The offer pause on a supporter's record (pauses.mjs): shown while their offers are paused — who set it, and
 * whether only a coordinator can clear it — with the clear itself for whoever holds applicants.manage (the
 * action checks the permission again). Clearing is audit-logged who/when; no reason is asked. */
function pauseSection(ctx, r, reload) {
  const pause = r.pause;
  if (!pause || !pause.paused) return null;
  const parts = [h("div", { html: md(pause.setBy === "system" ? "member.pause.system" : "member.pause.supporter") })];
  if (pause.coordinatorClear) parts.push(h("div", { html: md("member.pause.coordinatorClear") }));
  if (ctx.can("applicants.manage")) {
    const out = h("div", { "aria-live": "polite" });
    const clear = h("button", { type: "button", class: "btn btn-primary" }, t("member.pause.clear"));
    clear.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("member.pause.clear"), body: () => t("member.pause.confirm", { name: r.person.preferred_name || r.person.name }) });
      if (!ok) return;
      try { await busy(clear, () => call("member.clearPause", { personId: r.person.id }), t("portal.working")); announce(t("member.pause.cleared")); reload(); }
      catch (e) { showError(e, out); }
    });
    parts.push(h("div", { class: "btn-row btn-row-end" }, clear), out);
  }
  return section(t("member.pause.heading"), ...parts);
}

/* Strikes on a supporter's record (strikes.mjs; G10): this year's count and each strike's SPILL and
 * date, shown to coordinators whether or not the strike switch is currently on — a strike recorded
 * while it was on stays on the record. Read-only: nothing here records, clears or acts on a strike,
 * and no reason is stored, so none is shown. */
function strikesSection(ctx, r) {
  const st = r.strikes;
  if (!st || !st.count) return null;
  const parts = [h("div", { html: md("member.strikes.rule") }), h("p", {}, t("member.strikes.count", { count: st.count }))];
  for (const s of st.strikes) parts.push(h("p", { class: "small muted" }, t("member.strikes.item", { spill: s.spillId, when: whenBrief(s.at) })));
  return section(t("member.strikes.heading"), ...parts);
}

async function renderPerson(ctx, [personId]) {
  const r = await call("member.person", { personId });
  // Someone with an application this year is onboarded on its page, which carries everything below.
  if (r.applicantId && ctx.can("applicants.read")) { location.replace(personHref(ctx, personId, r.applicantId)); return; }
  const p = r.person;
  const rd = r.readiness;
  const reload = () => ctx.navigate(`/membership/${p.id}?r=${Date.now()}`);
  const parts = [
    h("p", {}, h("a", { href: "#/membership" }, t("member.back"))),
    h("p", { class: "cluster" }, badge("practice", r.stage), " ", h("span", { class: "badge" }, p.ssid ? `${t("member.col.ssid")}: ${p.ssid}` : t("member.noSsid")), " ",
      intranetBadge(p.waiting, p.intranet_active, p.suspended), " ",
      p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
      h("span", { class: "muted" }, p.email)),
  ];
  // The journey, as on an applicant's page: the step they are on carries what to press (Activate, or a reminder of this
  // year's steps when they have some left, reminders.js) under who it waits on; the record and the rare things fold.
  const steps = onboardingSteps({ personStage: r.stage, readiness: rd });
  const now = steps.find((s) => s.state === "blocked") || steps.find((s) => s.state === "now");
  const said = h("div", { "aria-live": "polite" });
  const tools = [];
  const activateHere = !!(now && now.id === "activation" && ctx.can("membership.activate"));
  if (activateHere) tools.push(activationSection(ctx, r, reload, { bare: true }));
  if (r.reminder) {
    const opts = { who: "supporter", id: p.id, name: p.preferred_name || p.name, reminder: r.reminder, where: said, done: () => setTimeout(reload, 900) };
    // In the Next box the reminder's line stands as its own line and its button joins the step's action
    // row (ui.js › journey); with no step at hand the fused row stands on the page as it always has.
    if (now) { tools.push(reminderLineEl(opts)); now.remindBtn = reminderButton(opts); }
    else parts.push(reminderRow(opts));
  }
  if (now && tools.length) now.extra = h("div", { class: "journey-actions" }, tools);
  parts.push(said, section(t("portal.journey.heading"), journey(steps, { yours: yourTurn(ctx, now) })));

  // Forms redo requests standing against them (domain/form-redo.mjs): which form, who asked, when.
  if ((r.formsRedo || []).length) {
    parts.push(section(t("member.redo.heading"), h("ul", {}, r.formsRedo.map((x) =>
      h("li", {}, t("member.redo.line", { form: (DEFAULT_FORMS[x.formKey] || {}).title || x.formKey, name: x.by, date: whenBrief(x.at) }))))));
  }
  parts.push(activateHere ? null : activationSection(ctx, r, reload, { folded: !!now }),
    pauseSection(ctx, r, reload),
    strikesSection(ctx, r),
    h("div", { class: "fold-stack" }, recordSections(r, { folded: true }), suspendSection(ctx, r, reload, { folded: true })));
  page(p.preferred_name || p.name, ...parts);
  // Correct or Override, behind ⚙ at the top of the page, as on an application's page.
  if (ctx.can("applicants.manage")) titleTools(...overrideButtons({ gearClass: "member-edit-btn", open: (anchor, opts) => openOverrideDialog(memberOverride(ctx, r, reload), anchor, opts) }));
}

/* ⚙: Correct or Override on the record itself (the owner, 17 November 2026: an override for cases like
 * Josie's, who attended a training informally) — the shared dialog (person-edit.js), fed this page's
 * fields and save action: attendance at a session SPILL knows and every activation requirement set by
 * hand, practice and their Connect account too, through member.edit. An application's page opens the
 * same dialog with its own fields. Nobody is emailed. */
function memberOverride(ctx, r, reload) {
  const p = r.person;
  const rd = r.readiness;
  const doneWord = (done) => t(done ? "portal.home.readiness.done" : "portal.home.readiness.todo");
  return {
    idPrefix: "ed-m",
    helpKey: "member.edit.help",
    paired: true,
    contact: null,
    // A record's attendance is evidence, not a stored value: the dialog starts on "keep", and the session
    // is sent only with an attendance picked beside it, as it always has here.
    attendance: { options: [["", t("applicants.edit.req.keep", { now: doneWord(rd.requirements.training.done) })],
      ["attended", statusLabel("attendance", "attended")], ["no_show", statusLabel("attendance", "no_show")]], value: "" },
    sessions: sessionOptions(r.sessions || []),
    sessionId: "",
    // The practice row is the Admin tier's alone, as the server holds it (editMemberRequirements):
    // Practice SPILL closed to everyone else on 24 November 2026, so the override follows it
    // (production's gate, carried into the shared dialog's model at set 15 assembly).
    requirements: [...REQS.filter((k) => k !== "practice" || ctx.can("practice.review")).map((k) => ({ k, label: t(`portal.home.readiness.${k}`), done: !!rd.requirements[k].done })),
      { k: "connect", label: t("portal.journey.step.connect"), done: !!p.intranet_active }],
    buildChanges(v) {
      const changes = {};
      if (v.attendance) { changes.attendance = v.attendance; if (v.sessionId) changes.sessionId = v.sessionId; }
      const req = {};
      for (const [k, val] of Object.entries(v.requirements)) if (val) req[k] = val === "done";
      if (Object.keys(req).length) changes.requirements = req;
      return changes;
    },
    submit: (changes) => call("member.edit", { personId: p.id, changes }),
    reload,
  };
}

/* Activation: Membership's decision, on the person's page or their application's (applicants.js), which folds it when
 * activation isn't the step they are on. */
export function activationSection(ctx, r, reload, { folded = false, bare = false } = {}) {
  if (!ctx.can("membership.activate")) return null;
  const p = r.person;
  const rd = r.readiness;
  const out = h("div", { "aria-live": "polite" });
  const ready = rd.readyForActivation && rd.annualStatus !== "Active";
  const btn = h("button", { type: "button", class: "btn btn-primary", disabled: !ready }, t("member.activate"));
  btn.addEventListener("click", async () => {
    const ok = await confirmDialog({ title: () => t("member.activate"), body: () => t("member.activate.confirm", { name: p.preferred_name || p.name, year: rd.year }) });
    if (!ok) return;
    try {
      const res = await busy(btn, () => call("member.activate", { personId: p.id }), t("portal.working"));
      out.replaceChildren(notice(t("member.activate.done", { ssid: res.ssid, year: res.year })));
      setTimeout(reload, 1200);
    } catch (e) { showError(e, out); }
  });
  // `bare`: its contents only, for the journey's Next box on an application's page.
  return (bare ? (_title, ...kids) => h("div", { class: "journey-activate" }, ...kids) : folded ? (title, ...kids) => foldCard(title, false, ...kids) : section)(t("member.activate.heading"),
    rd.annualStatus === "Active" ? h("p", { class: "alert alert-success" }, t("member.activate.already", { year: rd.year }))
      : !ready ? h("p", { class: "alert alert-info", id: "activate-missing" }, t("member.activate.notReady"), " ", t("member.activate.missing", { items: missingText(rd) })) : null,
    h("div", { html: md("member.activate.help") }),
    h("div", { class: "btn-row btn-row-end" }, btn), out);
}

/* The record behind it: this year's requirements, program years, practice SPILLs and the evidence received. Folded, as
 * one "Membership Record" under an application's page, where the onboarding above it already says where they are. */
export function recordSections(r, { folded = false } = {}) {
  const rd = r.readiness;
  const reqRows = REQS.map((k) => ({ k, ...rd.requirements[k] }));
  // The attempts section is there only when the record carries the attempts: the server sends them
  // solely to a viewer who holds practice (memberView), so for everyone else the section is absent,
  // not empty — Practice SPILL is the Admin tier's (24 November 2026).
  const attemptsPart = Array.isArray(r.attempts) ? [[t("member.person.attempts"), table([
    { label: t("member.col.practiceId"), sort: (a) => a.practice_id, cell: (a) => a.practice_id },
    { label: t("member.col.status"), sort: (a) => a.status, cell: (a) => badge("practice", a.status) },
    { label: t("member.col.created"), sort: (a) => a.created_at, cell: (a) => when(a.created_at) },
    { label: t("member.col.approved"), sort: (a) => a.approved_at || "", cell: (a) => (a.approved_at ? when(a.approved_at) : "—") },
  ], r.attempts, { empty: t("member.person.noAttempts") })]] : [];
  /* Their time as one strip (the owner, 5 December 2026: an uptime history, not a lone status
   * word): one block a program year, toned by the year's standing, over the years and files
   * tables that carry the dated facts. Only for a record with years to show. */
  const historyPart = (r.years || []).length ? [[t("member.person.history"), historyStrip((r.years || []).map((y) => ({
    label: `${y.program_year} · ${statusLabel("annual", y.annual_status)}`,
    tone: y.annual_status === "Active" ? "ok" : y.annual_status === "Renewal Required" ? "warn" : "",
  })) )]] : [];
  const parts = [
    [t("member.person.readiness", { year: rd.year }),
      h("p", { class: "muted" }, t("member.person.participation", { kind: rd.participation, status: statusLabel("annual", rd.annualStatus) })),
      table([
        { label: t("member.col.requirement"), cell: (x) => t(`portal.home.readiness.${x.k}`) },
        { label: t("member.col.required"), cell: (x) => (x.required ? t("member.yes") : t("member.no")) },
        { label: t("member.col.status"), cell: (x) => h("span", { class: `badge ${x.done ? "badge-ok" : x.required ? "badge-warn" : ""}` }, x.done ? t("portal.home.readiness.done") : x.required ? t("portal.home.readiness.todo") : t("portal.home.readiness.notRequired")) },
        { label: t("member.col.at"), cell: (x) => (x.at ? whenBrief(x.at) : "—") },
      ], reqRows, { caption: t("member.person.readiness", { year: rd.year }) })],
    ...attemptsPart,
    [t("member.person.years"), table([
      { label: t("member.col.year"), sort: (y) => y.program_year, cell: (y) => y.program_year },
      { label: t("member.col.participation"), sort: (y) => y.participation, cell: (y) => y.participation },
      { label: t("member.col.annual"), sort: (y) => statusLabel("annual", y.annual_status), cell: (y) => statusLabel("annual", y.annual_status) },
      { label: t("member.col.availability"), sort: (y) => statusLabel("availability", y.availability), cell: (y) => statusLabel("availability", y.availability) },
      { label: t("member.col.activated"), sort: (y) => y.activated_at || "", cell: (y) => (y.activated_at ? whenBrief(y.activated_at) : "—") },
    ], r.years || [], { empty: t("member.person.noYears") })],
    ...historyPart,
    [t("member.person.events"), table([
      { label: t("member.col.kind"), sort: (e) => t(`member.kind.${e.kind}`), cell: (e) => t(`member.kind.${e.kind}`) },
      { label: t("member.col.value"), sort: (e) => (e.value ? t("member.value.true") : t("member.value.false")), cell: (e) => (e.value ? t("member.value.true") : t("member.value.false")) },
      { label: t("member.col.at"), sort: (e) => e.occurred_at, cell: (e) => whenBrief(e.occurred_at) },
      { label: t("member.col.source"), sort: (e) => e.source, cell: (e) => e.source },
    ], r.events || [], { empty: t("member.person.noEvents") })],
  ];
  if (!folded) return parts.map(([title, ...content]) => section(title, ...content));
  return [foldCard(t("member.person.record"), false, ...parts.flatMap(([title, ...content]) => [h("h3", {}, title), ...content]))];
}

/* Suspending a Student Supporter, and lifting it (domain/suspension.mjs). The server decides who can be. Folded on an
 * application's page, where it is rare. */
export function suspendSection(ctx, r, reload, { folded = false } = {}) {
  const sp = r.suspension;
  if (!sp || !ctx.can("membership.suspend")) return null;
  const p = r.person;
  const name = p.preferred_name || p.name;
  const out = h("div", { "aria-live": "polite" });
  const parts = [h("div", { html: md("member.suspend.help") })];
  if (sp.suspended) {
    parts.push(h("p", { class: "alert alert-error" }, t("member.suspend.state", { when: when(sp.at), name: sp.by || "—" })));
    if (sp.connectWaiting) parts.push(h("p", { class: "small muted" }, t("member.suspend.connectWaiting")));
    const btn = h("button", { type: "button", class: "btn btn-secondary" }, t("member.restore.button"));
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog({ title: () => t("member.restore.button"), body: () => t("member.restore.confirm", { name }), confirmLabel: () => t("member.restore.button") }))) return;
      try {
        const res = await busy(btn, () => call("member.restore", { personId: p.id }), t("portal.working"));
        out.replaceChildren(notice(t(res.connectLifting ? "member.restore.lifting" : res.connectActive === false ? "member.restore.connectOff" : "member.restore.done")));
        setTimeout(reload, 1200);
      } catch (e) { showError(e, out); }
    });
    parts.push(h("div", { class: "btn-row btn-row-end" }, btn));
  } else if (!sp.suspendable) {
    parts.push(h("p", { class: "small muted" }, t("member.suspend.notHere")));
  } else {
    if (sp.lifting) parts.push(h("p", { class: "alert alert-info" }, t("member.restore.lifting")));
    else if (sp.connectOff) parts.push(h("p", { class: "alert alert-info" }, t("member.suspend.connectOff")));
    const btn = h("button", { type: "button", class: "btn btn-danger" }, t("member.suspend.button"));
    btn.addEventListener("click", async () => {
      if (!(await confirmDialog({ title: () => t("member.suspend.button"), body: () => t("member.suspend.confirm", { name }), confirmLabel: () => t("member.suspend.button"), danger: true }))) return;
      try {
        await busy(btn, () => call("member.suspend", { personId: p.id }), t("portal.working"));
        out.replaceChildren(notice(t("member.suspend.done")));
        setTimeout(reload, 1200);
      } catch (e) { showError(e, out); }
    });
    parts.push(h("div", { class: "btn-row btn-row-end" }, btn));
  }
  return folded ? foldCard(t("member.suspend.heading"), sp.suspended, ...parts, out) : section(t("member.suspend.heading"), ...parts, out);
}

async function renderConfirm(ctx, [commandId]) {
  const r = await call("member.pending", { commandId: decodeURIComponent(commandId) });
  const out = h("div", { "aria-live": "polite" });
  const parts = [h("div", { html: md("member.confirm.body") })];
  if (r.command.confirmedAt) parts.push(h("p", { class: "alert alert-info" }, t("member.confirm.already", { at: when(r.command.confirmedAt) })));
  if (r.person) {
    parts.push(section(r.person.name, h("p", { class: "muted" }, r.person.email), r.readiness ? chips(r.readiness) : null,
      r.readiness && !r.readiness.readyForActivation ? h("p", { class: "alert alert-info" }, t("member.activate.missing", { items: missingText(r.readiness) })) : null));
  }
  if (!r.command.confirmedAt && ctx.can("membership.activate")) {
    const btn = h("button", { type: "button", class: "btn btn-primary" }, t("member.confirm.button"));
    btn.addEventListener("click", async () => {
      try {
        const res = await busy(btn, () => call("member.confirmPending", { commandId: r.command.id }), t("portal.working"));
        out.replaceChildren(notice(res.status === "duplicate" ? t("member.confirm.already", { at: "" }) : t("member.activate.done", { ssid: res.ssid, year: res.year })));
      } catch (e) { showError(e, out); }
    });
    parts.push(h("p", { class: "muted small" }, t("member.confirm.expires", { at: when(r.command.expiresAt) })), btn, out);
  }
  page(t("member.confirm.heading"), ...parts);
}

/* One supporter who will move to Alumni, as a row — the Coverage treatment (owner-approved 3 December 2026):
 * their initials in the site's avatar disc, their name leading, and the On the Page badge, in the Alumni tab's
 * own Shown / Hidden words, kept at the row's end. Read only, as the table it replaces was. */
function leavingRow(p) {
  return h("li", { class: "year-leaving-row" },
    h("span", { class: "avatar avatar-sm", "aria-hidden": "true" }, initials(p.name)),
    h("span", { class: "year-leaving-who" },
      h("strong", { "data-data": "" }, p.name),
      p.isTest ? [" ", h("span", { class: "badge badge-accent" }, t("coord.test"))] : null),
    h("span", { class: `badge ${p.hidden ? "badge-warn" : "badge-ok"}` }, t(p.hidden ? "member.alumni.hidden" : "member.alumni.shown")));
}

async function renderYear(ctx, params) {
  const r = await call("member.year");
  const current = (r.years || []).find((y) => y.is_current);
  const out = h("div", { "aria-live": "polite" });
  const parts = [
    h("p", { class: "lead" }, t("member.year.current", { year: current ? current.label : "—" })),
    table([
      { label: t("member.year.col.label"), sort: (y) => y.label, cell: (y) => h("span", {}, y.label, y.is_current ? [" ", h("span", { class: "badge badge-ok" }, t("member.year.isCurrent"))] : null) },
      { label: t("member.year.col.starts"), sort: (y) => y.starts_at || "", cell: (y) => when(y.starts_at) },
    ], r.years || [], { caption: t("member.year.list") }),
  ];
  const leaving = r.leaving || [];
  parts.push(section(t("member.year.leaving"),
    h("div", { html: md("member.year.leaving.help") }),
    leaving.length
      ? h("ul", { class: "year-leaving-list" }, leaving.map(leavingRow))
      : h("div", { class: "empty-state" }, spillArt(), h("p", { class: "muted" }, t("member.year.leaving.empty")))));
  if (ctx.can("membership.year")) {
    const next = current ? (() => { const a = Number(current.label.slice(0, 4)) + 1; return `${a}-${String((a + 1) % 100).padStart(2, "0")}`; })() : "";
    const label = h("input", { type: "text", id: "year-label", value: next, pattern: "\\d{4}-\\d{2}", maxlength: 7 });
    const btn = h("button", { type: "button", class: "btn btn-primary", disabled: r.openCases > 0 }, t("member.year.next"));
    btn.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("member.year.next"), body: () => t("member.year.confirm", { year: label.value }), confirmLabel: () => t("member.year.start", { year: label.value }) });
      if (!ok) return;
      try {
        const res = await busy(btn, () => call("member.startYear", { label: label.value.trim() }), t("portal.working"));
        out.replaceChildren(notice(t("member.year.started", { year: res.year, count: String(res.renewals) })));
        setTimeout(() => ctx.navigate(`/membership?tab=year&r=${Date.now()}`), 1200);
      } catch (e) { showError(e, out); }
    });
    parts.push(section(t("member.year.next"),
      h("div", { html: md("member.year.help") }),
      r.openCases > 0 ? h("p", { class: "alert alert-info" }, t("member.year.openCases", { count: String(r.openCases) }), " ", errorText("membership.year_blocked")) : null,
      h("div", { class: "away-add" }, field("year-label", t("member.year.label"), label), btn), out));
  }
  page(t("member.heading"), bar(ctx, "year"), rosterResult(params), formsResult(params), ...parts);
}

export const routes = [
  { pattern: /^\/membership$/, render: renderList, caps: ["membership.read"], live: ["people", "practice"] },
  { pattern: /^\/membership\/confirm\/([^/]+)$/, render: renderConfirm, caps: ["membership.activate"] },
  { pattern: /^\/membership\/([0-9a-f-]{36})$/, render: renderPerson, caps: ["membership.read"] },
];
