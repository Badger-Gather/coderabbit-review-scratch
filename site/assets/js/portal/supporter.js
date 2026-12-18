/* Supporter and trainee screens: live assignments, practice SPILLs, the response editor and resource
 * recommendations. Drafts are saved to the server (never browser storage). A flagged SPILL shows no
 * text at all — the server withholds it. */

import { call } from "../lib/api.js";
import { h, clear, announce, busy } from "../lib/dom.js";
import { t, md, statusLabel, midSentence } from "../lib/content.js";
import { fill } from "/shared/markup.mjs";
import { shadeEditor } from "../lib/highlight-editor.js";
import { autofillEditor } from "../lib/autofill-editor.js";
import { page, section, table, badge, when, whenBrief, notice, showError, confirmDialog, field, reqMark, needs, stepper, helpTip, foldCard, spillArt, resourcePicker, openDialog, closeDialog } from "./ui.js";
import { iconSpan } from "./work-ui.js";
import { readState, isRouterOwnedError } from "../lib/read-state.js";

const MAX = 8000;

/* ---------------- lists ---------------- */

/* The row's button word: the word Today gives the same assignment (work.mjs's mine.*
 * kinds), so this list and Today name the same next step the same way. Any other state —
 * the finished rows in the Past fold — takes Today's plain View for a finished item. */
const MINE_ACTION = {
  offered: "portal.work.mine.offer.action",
  accepted: "portal.work.mine.write.action",
  revision_requested: "portal.work.mine.revise.action",
  submitted: "portal.work.mine.submitted.action",
};
const mineActionKey = (status) => MINE_ACTION[status] || "portal.work.view";

async function assignmentsList(ctx) {
  let r;
  try { r = await call("supporter.assignments"); }
  catch (e) {
    if (isRouterOwnedError(e)) throw e;
    // A failed live redraw leaves the drawn list as it was (the router's rule): rethrow then.
    if (document.getElementById("main")?.querySelector("a[href^='#/assignments/']")) throw e;
    // A failed read is the read-state piece's `failed` state, never "No open SPILL assignments".
    return page(t("supporter.list.heading"), readState({ state: "failed", onRetry: () => ctx.navigate("/assignments") }));
  }
  const cols = [
    { label: t("supporter.col.spill"), sort: (a) => a.spill_id, cell: (a) => a.spill_id },
    { label: t("supporter.col.assignment"), sort: (a) => a.assignment_id, cell: (a) => h("span", { class: "cluster" }, h("a", { href: `#/assignments/${a.id}` }, a.assignment_id), " ", a.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("supporter.col.status"), sort: (a) => a.status, cell: (a) => badge("assignment", a.status) },
    { label: t("supporter.col.due"), sort: (a) => (a.status === "offered" ? a.decision_due_at : ["accepted", "revision_requested"].includes(a.status) ? a.response_due_at : "") || "", cell: (a) => (a.status === "offered" ? whenBrief(a.decision_due_at) : ["accepted", "revision_requested"].includes(a.status) ? whenBrief(a.response_due_at) : "") },
    /* Every row carries its way in as a blue button, not the Assignment ID link alone (the
     * owner, 6 December 2026, the missing-buttons audit). The button opens the same
     * assignment page the ID opens; its word follows the status, in Today's own words. */
    { label: t("supporter.col.actions"), cell: (a) => h("a", { class: "btn btn-primary btn-small", href: `#/assignments/${a.id}` }, t(mineActionKey(a.status))) },
  ];
  const open = r.assignments.filter((a) => !a.past);
  const past = r.assignments.filter((a) => a.past);
  const parts = [];
  // Nothing open is said the way an empty list of SPILLs is said (the owner, 12 November 2026): the large
  // logo and the words in the title font, not a bare line. What is finished folds away under it, closed,
  // until the member opens it (the server's `past` follows the lifecycle's OPEN set).
  if (open.length) parts.push(table(cols, open));
  else parts.push(h("section", { class: "card" }, h("div", { class: "empty-state today-empty empty-big" }, spillArt("large"), h("p", { class: "empty-title" }, t("supporter.list.noOpen")))));
  if (past.length) parts.push(foldCard(t("supporter.list.pastHeading"), false, table(cols, past)));
  page(t("supporter.list.heading"), ...parts);
}

/* Practice is a one-time step before activation: #/practice opens the one in progress (or the most
 * recent one), never a list. */
async function practiceList(ctx) {
  const r = await call("practice.mine");
  const open = r.attempts.find((a) => ["queued", "offered", "accepted", "submitted", "revision_requested"].includes(a.status));
  const latest = open || r.attempts.find((a) => !["cancelled", "dispatch_failed"].includes(a.status));
  if (latest) return practiceDetail(ctx, [latest.id]);
  page(t("practice.list.heading"), h("section", { class: "card" }, h("div", { class: "empty-state today-empty empty-big" }, spillArt("large"), h("p", { class: "empty-title" }, t("practice.list.empty")))));
}

/* ---------------- shared detail pieces ---------------- */

function decisionSection({ status, decisionDueAt, responseHours, onAccept, onDecline, onDeclinePause }) {
  if (status !== "offered") return null;
  const accept = h("button", { type: "button", class: "btn btn-primary" }, t("supporter.decision.accept"));
  const decline = h("button", { type: "button", class: "btn btn-secondary" }, t("supporter.decision.decline"));
  // Accept acts on the one press (workflow fixes, 3 December 2026): the block above the buttons
  // already states the response window the old pop-up repeated. Decline keeps its pop-up below.
  accept.addEventListener("click", async () => {
    await busy(accept, onAccept, t("portal.working"));
  });
  decline.addEventListener("click", async () => {
    // Practice passes no onDeclinePause: there is no pause offer, so Decline keeps its plain confirmation.
    if (!onDeclinePause) {
      const ok = await confirmDialog({ title: () => t("supporter.decision.decline"), body: () => t("supporter.decision.confirmDecline") });
      if (!ok) return;
      await busy(decline, () => onDecline(), t("portal.working"));
      return;
    }
    declineDialog({ onDecline, onDeclinePause });
  });
  // The step shows two choices only — Accept and Decline (the owner, 21 November 2026). The pause offer
  // is not on the step at all; it lives inside the Decline pop-up (declineDialog below). The step carries
  // no Next button (taskSteps sets noNext while the assignment is offered): accepting moves the flow on
  // by itself, because the page reloads onto the write step, and a decline finishes the decision. The
  // pair sits at the right of its row, together on one line (the owner, 4 December 2026, extending the
  // next-button ruling to the decision pairs the earlier builds had left for a separate ruling).
  const parts = [
    h("div", { html: md("supporter.decision.before", { decision_due: whenBrief(decisionDueAt), response_hours: responseHours }) }),
    h("div", { class: "btn-row btn-row-end" }, decline, accept),
  ];
  return section(t("supporter.decision.heading"), ...parts);
}

/* The Decline pop-up (the owner, 21 November 2026): one pop-up holds both ways to decline — this SPILL
 * only, or this SPILL and a pause on new offers until a day the supporter picks, with the date field and
 * its button inside the pop-up. Every word is the decision section's existing copy; no reason is asked,
 * here or anywhere in the decline flow. */
function declineDialog({ onDecline, onDeclinePause }) {
  const until = h("input", { type: "date", id: "decline-pause-until" });
  const msg = h("p", { class: "small muted", "aria-live": "polite" });
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
  const just = h("button", { type: "button", class: "btn btn-secondary" }, t("supporter.decision.decline"));
  const pause = h("button", { type: "button", class: "btn btn-primary" }, t("supporter.decision.pauseButton"));
  const d = h("dialog", { class: "dialog decline-dialog", "aria-labelledby": "decline-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "decline-title" }, t("supporter.decision.decline"))),
    h("div", { class: "dialog-body stack" },
      h("p", {}, t("supporter.decision.confirmDecline")),
      h("div", { html: md("supporter.decision.pauseHelp") }),
      field("decline-pause-until", t("supporter.decision.pauseLabel"), until),
      msg,
      h("div", { class: "btn-row btn-row-end" }, cancel, just, pause)));
  cancel.addEventListener("click", () => closeDialog(d));
  just.addEventListener("click", async () => { await busy(just, onDecline, t("portal.working")); closeDialog(d); });
  pause.addEventListener("click", async () => {
    if (!until.value) { msg.textContent = t("supporter.decision.pausePickDate"); until.focus(); return; }
    await busy(pause, () => onDeclinePause(until.value), t("portal.working"));
    closeDialog(d);
  });
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, just);
}

/* The combined step's message as one outlined panel (the owner, 22 November 2026): the screening
 * step's heading for the message ("Read the Original Message", coord.screen.sub.read), the screened
 * note as a small first line inside the panel, then the message itself. The screened note is kept,
 * not dropped: it is the line that tells the supporter a coordinator may have removed identifying
 * details, so the message may not read whole. The panel's dark blue outline is styled in portal.css
 * (.message-panel); the message itself takes the read steps' larger-type treatment (.spill-read). */
function structuredMessagePanel(message) {
  const panel = section(t("coord.screen.sub.read"),
    h("p", { class: "small muted" }, t("supporter.detail.screenedNote")),
    h("div", { class: "message-box spill-read", "data-data": "" }, message));
  panel.classList.add("message-panel");
  return panel;
}

/* The response editor (write step). Submitting lives in the last step, after a final read. */
function editorSection({ status, draft, latestFeedback, onSave, names = [], byEmailKey = "supporter.response.byEmail", autofill = false }) {
  if (!["accepted", "revision_requested"].includes(status)) return null;
  // The text the editor starts from goes in as the box's own text (its defaultValue, the way the
  // coordinator's boxes are built), so the portal's unsent-text store can tell what the page started
  // with and put back what was typed over a saved draft (app.js › rememberUnsent). A save moves the
  // starting text to what was saved, for the same reason (in the save handler below).
  const ta = h("textarea", { id: "response-body", class: "long-text", rows: 14, maxlength: MAX, "aria-describedby": "response-counter" }, draft ? draft.body : "");
  let revision = draft ? draft.revision : undefined;
  const counter = h("p", { class: "counter", id: "response-counter" });
  const saved = h("p", { class: "small muted", "aria-live": "polite" }, draft ? t("supporter.response.draftSaved", { at: when(draft.updated_at) }) : "");
  const out = h("div");
  const count = () => { counter.textContent = `${ta.value.length.toLocaleString()} / ${MAX.toLocaleString()}`; };
  ta.addEventListener("input", count);
  count();
  const save = h("button", { type: "button", class: "btn btn-secondary" }, t("supporter.response.saveDraft"));
  let savedText = ta.value;
  const doSave = async () => {
    const r = await onSave(ta.value, revision);
    revision = r.draft.revision; ta.defaultValue = ta.value; savedText = ta.value;
    saved.textContent = t("supporter.response.draftSaved", { at: when(r.draft.updated_at) }); announce(saved.textContent);
  };
  save.addEventListener("click", () => busy(save, async () => {
    try { await doSave(); }
    catch (e) { showError(e, out); }
  }, t("portal.saving")));
  // Autosave (WF-12): when typing pauses, the draft saves itself through the same path the Save
  // button uses — revision included, so a stale second tab still refuses instead of overwriting.
  // The button stays for anyone who wants to save on demand.
  let autosaveTimer = null;
  ta.addEventListener("input", () => {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(async () => {
      if (ta.value === savedText) return;
      try { await doSave(); } catch (e) { showError(e, out); }
    }, 1500);
  });
  const fieldDiv = h("div", { class: "field" }, h("label", { for: "response-body" }, t("supporter.response.label"), " ", reqMark()), needs(ta), counter);
  /* The editor's backdrop shades identifying details in two tiers (lib/highlight-editor.js):
   * a response can put back in what screening took out — the writer's own name signed at the
   * end most of all. The names it can match are the ones this page already holds, passed in
   * by the caller; the submitter's name is never on this page, by design. */
  let afMarks = null;
  const shade = shadeEditor(ta, { names, labels: { matched: t("portal.highlight.matched"), maybe: t("portal.highlight.maybe") }, marks: (text) => (afMarks ? afMarks(text) : null) });
  if (shade.legend) fieldDiv.appendChild(shade.legend);
  /* Practice only: the optional auto-fill bar (lib/autofill-editor.js), so a supporter can
   * practise the screening tool on their own draft. The live response editor never gets it. */
  if (autofill) {
    const ctl = autofillEditor(ta, shade, { names, runLabel: t("supporter.response.autofill") });
    afMarks = ctl.marks;
    fieldDiv.appendChild(ctl.el);
  }
  const el = section(t("supporter.response.heading"),
    latestFeedback ? h("div", { class: "alert alert-info" }, h("strong", {}, t("supporter.feedback.heading")), h("p", { class: "prewrap", "data-data": "" }, latestFeedback)) : null,
    fieldDiv,
    h("div", { class: "btn-row btn-row-end" }, save), saved, out,
    helpTip(md("supporter.response.help") + md(byEmailKey)));
  return { el, textarea: ta };
}

/* The last step: read the response once more, then submit it (or, once submitted, what happens next). */
function submitSection({ status, textarea, onSubmit, versions }) {
  if (textarea) {
    const preview = h("div", { class: "response-preview prewrap", "data-data": "" });
    const empty = h("p", { class: "alert alert-info" }, t("supporter.step.previewEmpty", { step: midSentence(t("supporter.step.write")) }));
    const refresh = () => { preview.textContent = textarea.value; preview.hidden = !textarea.value.trim(); empty.hidden = !!textarea.value.trim(); };
    textarea.addEventListener("input", refresh);
    refresh();
    const out = h("div");
    const submitWords = () => (status === "revision_requested" ? t("supporter.response.resubmit") : t("supporter.response.submit"));
    const submitLabel = submitWords();
    const submit = h("button", { type: "button", class: "btn btn-primary" }, iconSpan("send"), submitLabel);
    submit.addEventListener("click", async () => {
      if (!textarea.value.trim()) { showError({ code: "response.empty" }, out); return; }
      // No second confirmation (workflow fixes, 3 December 2026): this step is itself the final
      // read, and a Coordinator still reviews the response before anything is sent.
      await busy(submit, async () => {
        try { await onSubmit(textarea.value); }
        catch (e) { showError(e, out); }
      }, t("portal.working"));
    });
    return [h("h3", {}, t("supporter.step.preview")), empty, preview, h("div", { class: "btn-row btn-row-end" }, submit), out];
  }
  const latest = (versions || []).slice(-1)[0];
  return [
    h("div", { class: "alert alert-success" }, h("p", {}, badge(status.startsWith("practice:") ? "practice" : "assignment", status.replace(/^practice:/, ""))), h("div", { html: md("supporter.step.submittedBody") })),
    latest ? h("div", {}, h("h3", {}, t("supporter.step.submittedCopy")), h("div", { class: "response-preview prewrap", "data-data": "" }, latest.body)) : null,
  ].filter(Boolean);
}

function versionsSection(versions) {
  if (!versions || !versions.length) return null;
  // Only the latest version stands open (workflow fixes, 3 December 2026); each older one folds
  // behind its version line, the way the case page's History folds. Display only — the full
  // record stays one click away. The version leads its line as a badge (similar improvements 6,
  // 3 December 2026): the one copy line is split at its first separator, so an edit to that line
  // in the content editor still reads whole.
  const line = (v) => t("supporter.response.version", { n: v.version, source: t(`supporter.response.source.${v.source === "email" ? "email" : "portal"}`), at: when(v.submitted_at) });
  const lineNodes = (v) => {
    const text = line(v);
    const cut = text.indexOf(" \u00b7 ");
    return [h("span", { class: "badge" }, cut > 0 ? text.slice(0, cut) : text),
      cut > 0 ? h("span", { class: "muted small" }, text.slice(cut + 3)) : null];
  };
  return section(t("supporter.response.versions"), h("ul", { class: "versions" }, versions.map((v, i) => (i === versions.length - 1
    ? h("li", {}, h("p", { class: "cluster small" }, ...lineNodes(v)), h("div", { class: "prewrap" }, v.body))
    : h("li", {}, h("details", { class: "version-fold" }, h("summary", {}, h("span", { class: "cluster small" }, ...lineNodes(v))), h("div", { class: "prewrap" }, v.body)))))));
}

/* Recommend resources from the approved catalog; the coordinator makes the final choice. */
function recommendSection({ initial, usable, onSave }) {
  if (!usable) return section(t("supporter.resources.heading"), h("p", { class: "alert alert-info" }, t("supporter.resources.stale")));
  const chosen = (initial || []).map((r) => ({ resourceId: r.resourceId, note: r.note || "", resource: r.resource || {} }));
  const q = h("input", { type: "search", id: "res-q", autocomplete: "off" });
  const results = h("ul", { class: "resource-pick", "aria-live": "polite" });
  const selected = h("ul", { class: "resource-pick" });
  const preview = h("div", { class: "card card-quiet", hidden: true });
  const out = h("div");
  const renderSelected = () => {
    clear(selected);
    if (!chosen.length) selected.appendChild(h("li", { class: "muted" }, t("supporter.resources.none")));
    chosen.forEach((c, i) => {
      const note = h("input", { type: "text", maxlength: 400, value: c.note, id: `rec-note-${i}` });
      note.addEventListener("input", () => { c.note = note.value; });
      const rm = h("button", { type: "button", class: "btn btn-link btn-small" }, t("supporter.resources.remove"));
      rm.addEventListener("click", () => { chosen.splice(i, 1); renderSelected(); });
      selected.appendChild(h("li", {}, h("p", { class: "name" }, c.resource.name || c.resourceId),
        h("div", { class: "away-add" }, field(`rec-note-${i}`, t("supporter.resources.note"), note), rm)));
    });
    clear(preview);
    preview.appendChild(h("h3", {}, t("supporter.resources.preview")));
    for (const c of chosen) preview.appendChild(h("div", { class: "resource-pick" }, h("p", { class: "name" }, c.resource.name || ""), h("p", {}, c.resource.summary || ""), c.resource.nextStep ? h("p", { class: "small" }, c.resource.nextStep) : null));
  };
  const more = resourcePicker({
    input: q, results, out,
    moreKey: "supporter.resources.more",
    emptyKey: "supporter.resources.noResults",
    renderRow: (res) => {
      const add = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("supporter.resources.add"));
      add.disabled = chosen.some((c) => c.resourceId === res.id);
      add.addEventListener("click", () => { if (!chosen.some((c) => c.resourceId === res.id)) { chosen.push({ resourceId: res.id, note: "", resource: res }); renderSelected(); add.disabled = true; } });
      return h("li", {}, h("p", { class: "name" }, res.name), res.summary ? h("p", { class: "small" }, res.summary) : null, add);
    },
  });
  const savePicks = async () => {
    await onSave(chosen.map((c) => ({ resourceId: c.resourceId, note: c.note })));
    out.replaceChildren(notice(t("portal.saved")));
  };
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("supporter.resources.save"));
  save.addEventListener("click", () => busy(save, async () => {
    try { await savePicks(); }
    catch (e) { showError(e, out); }
  }));
  const toggle = h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-expanded": "false" }, t("supporter.resources.preview"));
  toggle.addEventListener("click", () => { preview.hidden = !preview.hidden; toggle.setAttribute("aria-expanded", String(!preview.hidden)); });
  renderSelected();
  const el = section(t("supporter.resources.heading"), helpTip(md("supporter.resources.help")),
    h("div", { class: "split" },
      h("div", {}, field("res-q", t("supporter.resources.search"), q), results, h("p", {}, more)),
      h("div", {}, h("h3", {}, t("supporter.resources.selected")), selected, h("div", { class: "btn-row btn-row-end" }, toggle, save), preview, out)));
  // Submitting the response saves the picks with it (workflow fixes, 3 December 2026): the detail
  // pages run this before the submit itself, so picks are never lost for want of the button above.
  // The button stays for anyone who wants to save early.
  el.savePicks = savePicks;
  return el;
}

/* The shared library beside the response editor (EXPLORE-E): the entries Connect approved for SPILL
 * from the shared Badger Supports library, each with its source, publisher and review state. Searching
 * sends only the words typed here — never a case id or any of the SPILL's text — and a link enters the
 * draft only when its Insert Link button is pressed; inserting never replaces unsent text (Q3). */
function librarySection({ textarea, usable }) {
  if (!usable) return section(t("supporter.library.heading"), h("p", { class: "alert alert-info" }, t("supporter.library.stale")));
  const q = h("input", { type: "search", id: "lib-q", autocomplete: "off" });
  const results = h("ul", { class: "resource-pick", "aria-live": "polite" });
  const out = h("div");

  const officialOf = (res) => {
    const u = res.officialUrl || res.url || (res.action && res.action.url) || "";
    return /^https:\/\//i.test(u) ? u : "";
  };
  const insertLink = (url) => {
    const start = textarea.selectionStart == null ? textarea.value.length : textarea.selectionStart;
    const end = textarea.selectionEnd == null ? textarea.value.length : textarea.selectionEnd;
    const before = textarea.value.slice(0, start);
    const prefix = before && !/\s$/.test(before) ? " " : "";
    const text = prefix + url;
    if (textarea.value.length - (end - start) + text.length > MAX) { announce(t("supporter.library.tooLong")); return; }
    textarea.value = before + text + textarea.value.slice(end);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + text.length;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    announce(t("supporter.library.inserted"));
  };
  const entry = (res) => {
    const url = officialOf(res);
    const kids = [h("p", { class: "name" }, res.name)];
    if (res.referral) kids.push(h("p", { class: "small" }, res.referral));
    else if (res.summary) kids.push(h("p", { class: "small" }, res.summary));
    if (res.source) kids.push(h("p", { class: "small muted" }, t("supporter.library.source", { name: res.source })));
    if (res.publisher) kids.push(h("p", { class: "small muted" }, t("supporter.library.publisher", { name: res.publisher })));
    if (res.reviewedAt || res.reviewedByRole) kids.push(h("p", { class: "small muted" }, t("supporter.library.reviewed", { role: res.reviewedByRole || "\u2014", at: res.reviewedAt ? when(res.reviewedAt) : "\u2014" })));
    else kids.push(h("p", { class: "small muted" }, t("supporter.library.approved")));
    if (url) {
      const ins = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("supporter.library.insert"));
      ins.addEventListener("click", () => insertLink(url));
      kids.push(h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: url, target: "_blank", rel: "noopener" }, t("supporter.library.official")), ins));
    }
    return h("li", {}, ...kids);
  };
  const more = resourcePicker({
    input: q, results, out,
    moreKey: "supporter.library.more",
    emptyKey: "supporter.library.none",
    search: (page) => call("resources.search", { q: q.value.trim(), page, pageSize: 10, approvedOnly: true }),
    renderRow: entry,
  });
  /* The results start folded away (QOL item 8, 16 November 2026): the Write step opens with
   * the library at its search box alone, so the whole catalog no longer crowds the writing
   * box, and the list opens the first time the supporter uses the search — typing in it or
   * pressing Enter — and stays open. The picker still loads its first page underneath, so
   * opening is instant, and Insert Link works from the opened list exactly as before. Step 4
   * (Suggest Resources) keeps the one full list, unchanged. */
  const found = h("div", { hidden: true }, results, h("p", {}, more));
  const expand = () => { found.hidden = false; };
  q.addEventListener("input", expand);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") expand(); });
  return section(t("supporter.library.heading"), helpTip(md("supporter.library.help")),
    field("lib-q", t("supporter.library.search"), q), found, out);
}

/* ---------------- one assignment or practice SPILL, step by step ---------------- */

const OPEN_FOR_WRITING = ["accepted", "revision_requested"];
const SUBMITTED = ["submitted", "approved_response", "included"];

/* The steps every live or practice assignment goes through: five, except while the assignment is
 * offered, when reading and deciding combine into one (see headSteps below). */
function taskSteps({ area, recordId, status, readLabel, readBody, decision, decidedAt, editor, library, recommend, submitParts, returnButton }) {
  const writing = OPEN_FOR_WRITING.includes(status);
  const submitted = SUBMITTED.includes(status);
  // Offered: read, then decide; nothing to write yet. Accepted: write is the thing to do now.
  const state = (id) => {
    if (status === "offered") return id === "read" ? "now" : id === "decide" ? "todo" : "locked";
    if (writing) return ["read", "decide"].includes(id) ? "done" : id === "write" ? "now" : "todo";
    return submitted ? "done" : "todo";
  };
  /* While the assignment is offered, reading and deciding are ONE step (the owner, 22 November 2026,
   * approving the structured preview of the combined step): the message panel the caller built, with
   * the decision block directly under it, no hint on the step, and no Next button — Accept moves the
   * flow on through the page reload, and a decline finishes the decision. The combined step keeps
   * the read step's id and label, so the timeline shows one stage fewer and step memory stays
   * steady. In every other state the two steps are built as before. */
  const combined = status === "offered" && !!decision;
  if (combined) decision.classList.add("decision-block");
  const headSteps = combined ? [
    { id: "read", label: readLabel, hint: "", state: state("read"), noNext: true,
      body: [...(Array.isArray(readBody) ? readBody : [readBody]), decision] },
  ] : [
    { id: "read", label: readLabel, hint: t("supporter.step.readHint"), state: state("read"), body: readBody },
    { id: "decide", label: t("supporter.step.decide"), hint: "", state: state("decide"), noNext: status === "offered",
      body: decision ? [decision] : [h("p", {}, decidedAt ? t("supporter.step.decided", { at: when(decidedAt) }) : statusLabel("assignment", status))] },
  ];
  const steps = [
    ...headSteps,
    { id: "write", label: t("supporter.step.write"), hint: writing ? t("supporter.step.writeHint") : "", state: state("write"), lockedText: t("supporter.step.writeLocked"),
      body: editor ? [library ? h("div", { class: "split" }, editor.el, library) : editor.el, returnButton] : [h("p", { class: "muted" }, t("supporter.step.writeClosed"))] },
    { id: "resources", label: t("supporter.step.resources"), hint: recommend ? t("supporter.step.resourcesHint") : "", state: state("resources"),
      lockedText: t("supporter.step.writeLocked"), body: recommend ? [recommend] : [h("p", { class: "muted" }, t("supporter.step.resourcesClosed"))] },
    { id: "submit", label: t("supporter.step.submit"), hint: writing ? t("supporter.step.submitHint") : "", state: state("submit"), lockedText: t("supporter.step.writeLocked"), body: submitParts },
  ];
  const start = status === "offered" ? "read" : writing ? "write" : submitted ? "submit" : "read";
  return stepper({ area, recordId, status, steps, start });
}

/* Questions for the coordinators about this SPILL, and their answers (the owner, 19 October 2026: "a student supporter
 * can flag a SPILL if they just have a general question that needs answering"). It isn't the Flag: the SPILL stays with
 * you. The coordinators are emailed that a question is waiting and you are emailed when it's answered; the words stay
 * here (netlify/lib/domain/questions.mjs). The section itself folds away by default (the owner, 19 November 2026), like the pause offer on the decision step. */
const QUESTION_MAX = 2000;
function questionsSection(r, id, reload) {
  const qs = r.questions || [];
  if (!qs.length && !r.canAsk) return null;
  const said = h("div", { "aria-live": "polite" });
  const state = (q) => (q.status === "answered" ? h("span", { class: "badge badge-ok" }, t("supporter.question.state.answered"))
    : q.status === "open" ? h("span", { class: "badge badge-warn" }, t("supporter.question.state.open"))
      : h("span", { class: "badge" }, t("supporter.question.state.withdrawn")));
  const list = qs.length ? h("ol", { class: "versions questions" }, qs.map((q) => {
    let pull = null;
    if (q.status === "open") {
      pull = h("button", { type: "button", class: "btn btn-quiet btn-small" }, t("supporter.question.withdraw"));
      pull.addEventListener("click", async () => {
        if (!(await confirmDialog({ title: () => t("supporter.question.withdraw"), body: () => t("supporter.question.withdrawConfirm") }))) return;
        pull.disabled = true;
        pull.textContent = t("portal.working");
        try { await call("supporter.question.withdraw", { questionId: q.id }); announce(t("supporter.question.withdrawn")); await reload(); }
        catch (e) { pull.disabled = false; pull.textContent = t("supporter.question.withdraw"); showError(e, said); }
      });
    }
    return h("li", { class: "question" },
      h("p", { class: "cluster small" }, state(q), " ", h("span", { class: "muted" }, t("supporter.question.asked", { at: when(q.askedAt) }))),
      h("div", { class: "prewrap", "data-data": "" }, q.question),
      q.status === "answered" ? h("div", { class: "question-answer" },
        h("p", { class: "small muted" }, t("supporter.question.answeredBy", { name: q.answeredBy || t("supporter.question.aCoordinator"), at: when(q.answeredAt) })),
        h("div", { class: "prewrap", "data-data": "" }, q.answer)) : null,
      pull ? h("div", { class: "btn-row" }, pull) : null);
  })) : null;
  let form = null;
  if (r.canAsk) {
    const box = h("textarea", { rows: 4, maxlength: String(QUESTION_MAX) });
    const send = h("button", { type: "submit", class: "btn btn-primary" }, t("supporter.question.send"));
    form = h("form", { class: "question-form", novalidate: true }, field(`question-${id}`, t("supporter.question.label"), box, t("supporter.question.hint")), h("div", { class: "btn-row btn-row-end" }, send));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      send.disabled = true;
      send.textContent = t("portal.sending");
      try { await call("supporter.question.ask", { id, question: box.value }); announce(t("supporter.question.sent")); await reload(); }
      catch (err) { send.disabled = false; send.textContent = t("supporter.question.send"); showError(err, said); }
    });
  }
  return foldCard(t("supporter.question.heading"), false, h("div", { class: "muted small", html: md(r.askingOff ? "supporter.question.helpOff" : "supporter.question.help") }), said, list, form);
}

function deadlineLine(a) {
  if (a.status === "offered" && a.decisionDueAt) return h("p", { class: "deadline" }, t("supporter.step.decideBy", { at: whenBrief(a.decisionDueAt) }));
  if (OPEN_FOR_WRITING.includes(a.status) && a.responseDueAt) return h("div", { class: "deadline", html: md("supporter.accepted.due", { accepted_at: whenBrief(a.acceptedAt), response_due: whenBrief(a.responseDueAt) }) });
  return null;
}

async function assignmentDetail(ctx, [id]) {
  const r = await call("supporter.assignment", { id });
  const a = r.assignment;
  const reload = () => assignmentDetail(ctx, [id]);
  const head = h("p", { class: "task-summary" }, badge("assignment", a.status), h("span", { class: "muted", "data-data": "" }, a.spillId),
    a.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null);
  if (a.status === "held_flagged") return page(t("supporter.detail.heading", { assignment_id: a.assignmentId }), head, h("div", { class: "alert alert-info" }, t("supporter.flagged")));
  // A cancelled assignment's page is the same composed empty state (the owner, 12 November 2026), drawn as
  // Today draws being all caught up: the large logo, the status as the heading, the calm line under it,
  // and the status pill and SPILL as the quiet line beneath.
  if (a.status === "cancelled") return page(t("supporter.detail.heading", { assignment_id: a.assignmentId }),
    h("div", { class: "empty-state today-empty" }, spillArt("large"),
      h("h2", {}, statusLabel("assignment", a.status)),
      h("div", { class: "muted" }, t("supporter.cancelled.note")),
      h("p", { class: "muted" }, badge("assignment", a.status), " ", h("span", { "data-data": "" }, a.spillId))));
  // While the assignment is offered, the combined step states the deadline once, in its decision
  // block, so the page's own deadline line above the stepper is not drawn.
  const parts = [head, a.status === "offered" ? null : deadlineLine(a)];
  for (const d of a.deadlineChanges || []) parts.push(h("p", { class: "alert alert-info small" }, t("supporter.step.deadlineChanged", { at: when(d.to) }), " ", h("span", { "data-data": "" }, d.reason)));
  if (!["offered", ...OPEN_FOR_WRITING, ...SUBMITTED].includes(a.status)) {
    // Declined, returned, cancelled or not usable: nothing left to do here.
    if (r.message) parts.push(section(t("supporter.detail.message"), h("div", { class: "message-box", "data-data": "" }, r.message)));
    parts.push(versionsSection(r.versions));
    return page(t("supporter.detail.heading", { assignment_id: a.assignmentId }), ...parts);
  }
  const latest = (r.versions || []).slice(-1)[0];
  const editor = editorSection({
    status: a.status, draft: r.draft, latestFeedback: a.status === "revision_requested" && latest ? latest.review_note : "",
    names: [ctx.me && ctx.me.person && ctx.me.person.name].filter(Boolean),
    onSave: (body, revision) => call("supporter.saveDraft", { id, body, revision }),
  });
  let returnButton = null;
  if (OPEN_FOR_WRITING.includes(a.status)) {
    // Returning a SPILL is rare and serious, so it is a quiet line under the response box, not a red
    // button sitting in the writing step (button-pattern audit bp-05, ruled 23 November 2026). The
    // confirmation pop-up it opens is unchanged.
    returnButton = h("p", { class: "return-line" }, h("button", { type: "button", class: "btn btn-quiet btn-small", onclick: async (ev) => {
      if (!(await confirmDialog({ title: () => t("supporter.return"), body: () => t("supporter.return.confirm"), danger: true }))) return;
      try { await call("supporter.return", { id }); await reload(); } catch (e) { showError(e); }
    } }, t("supporter.return")));
  }
  const library = OPEN_FOR_WRITING.includes(a.status)
    ? librarySection({ textarea: editor.textarea, usable: r.resources && r.resources.usable }) : null;
  const recommend = ["accepted", "submitted", "revision_requested", "approved_response"].includes(a.status)
    ? recommendSection({ initial: r.recommendations, usable: r.resources && r.resources.usable, onSave: (items) => call("supporter.recommend", { id, items }) }) : null;
  parts.push(taskSteps({
    area: "supporter", recordId: id, status: a.status, decidedAt: a.acceptedAt,
    readLabel: t("supporter.step.read"),
    readBody: r.message ? (a.status === "offered" ? [structuredMessagePanel(r.message)]
      : [h("p", { class: "small muted" }, t("supporter.detail.screenedNote")), h("div", { class: "message-box spill-read", "data-data": "" }, r.message)]) : [],
    decision: decisionSection({
      status: a.status, decisionDueAt: a.decisionDueAt, responseHours: a.responseHours,
      onAccept: async () => { try { await call("supporter.accept", { id }); await reload(); } catch (e) { showError(e); } },
      onDecline: async () => { try { await call("supporter.decline", { id }); await reload(); } catch (e) { showError(e); } },
      onDeclinePause: async (until) => { try { await call("supporter.decline", { id, pauseUntil: until }); await reload(); } catch (e) { showError(e); } },
    }),
    editor, library, recommend, returnButton,
    submitParts: submitSection({
      status: a.status, textarea: editor && editor.textarea, versions: r.versions,
      onSubmit: async (body) => { if (recommend && recommend.savePicks) await recommend.savePicks(); await call("supporter.submit", { id, body }); announce(t("supporter.response.submitted")); await reload(); },
    }),
  }));
  // No questions section while the offer is still undecided (the owner, 21 November 2026): it opens
  // with the writing steps once the supporter has accepted. The server agrees — canAsk is false and
  // question.ask refuses at "offered" (lib/domain/questions.mjs, LIVE).
  if (a.status !== "offered") parts.push(questionsSection(r, id, reload));
  parts.push(versionsSection(r.versions));
  page(t("supporter.detail.heading", { assignment_id: a.assignmentId }), ...parts);
}

/* ---------------- practice ---------------- */

async function practiceDetail(ctx, [id]) {
  const r = await call("practice.get", { id });
  const a = r.attempt;
  const reload = () => practiceDetail(ctx, [id]);
  const hours = a.responseHours || "";
  const intro = r.intro ? fill(r.intro, {
    decision_due_local: when(a.decisionDueAt),
    response_deadline_instructions: hours ? t("practice.instructions", { hours }) : "",
    response_window_hours: String(hours), practice_id: a.practiceId, first_name: "",
  }) : "";
  const parts = [
    h("p", { class: "task-summary" }, badge("practice", a.status), a.reviewerName ? h("span", { class: "muted" }, t("practice.reviewer", { name: a.reviewerName })) : null),
    h("p", { class: "small muted" }, t("practice.detail.note")),
    // While a practice SPILL is offered, the combined step states the deadline once, in its
    // decision block — the page's own deadline line is not drawn.
    a.status === "offered" ? null : deadlineLine(a),
  ];
  const fb = (r.feedback || []).filter((f) => f.decision === "revise").slice(-1)[0];
  const editor = editorSection({
    status: a.status, draft: r.draft, latestFeedback: a.status === "revision_requested" && fb ? fb.feedback : "",
    names: [ctx.me && ctx.me.person && ctx.me.person.name, a.reviewerName].filter(Boolean),
    onSave: (body, revision) => call("practice.saveDraft", { id, body, revision }),
    autofill: true,
  });
  const library = OPEN_FOR_WRITING.includes(a.status)
    ? librarySection({ textarea: editor.textarea, usable: r.resources && r.resources.usable }) : null;
  const recommend = ["accepted", "submitted", "revision_requested"].includes(a.status)
    ? recommendSection({ initial: r.recommendations || [], usable: r.resources && r.resources.usable, onSave: (items) => call("practice.recommend", { id, items }) }) : null;
  const status = a.status === "approved" ? "approved_response" : a.status;
  if (["offered", ...OPEN_FOR_WRITING, ...SUBMITTED].includes(status)) {
    parts.push(taskSteps({
      area: "supporter", recordId: id, status, decidedAt: a.acceptedAt,
      readLabel: t("practice.step.read"),
      readBody: [intro ? h("div", { class: "card card-quiet prewrap", "data-data": "" }, intro) : null, r.scenario ? h("h3", { "data-data": "" }, a.title) : null,
        r.scenario ? h("div", { class: "message-box spill-read", "data-data": "" }, r.scenario) : null].filter(Boolean),
      decision: decisionSection({
        status: a.status, decisionDueAt: a.decisionDueAt, responseHours: hours,
        onAccept: async () => { try { await call("practice.accept", { id }); await reload(); } catch (e) { showError(e); } },
        onDecline: async () => { try { await call("practice.decline", { id }); await reload(); } catch (e) { showError(e); } },
      }),
      editor, library, recommend, returnButton: null,
      submitParts: submitSection({
        status: SUBMITTED.includes(status) ? `practice:${a.status}` : status, textarea: editor && editor.textarea, versions: r.versions,
        onSubmit: async (body) => { if (recommend && recommend.savePicks) await recommend.savePicks(); await call("practice.submit", { id, body }); announce(t("supporter.response.submitted")); await reload(); },
      }),
    }));
  } else {
    if (intro) parts.push(h("div", { class: "card card-quiet prewrap", "data-data": "" }, intro));
    if (r.scenario) parts.push(section(a.title, h("div", { class: "message-box", "data-data": "" }, r.scenario)));
  }
  if (r.feedback && r.feedback.length) parts.push(section(t("supporter.feedback.heading"), h("ul", { class: "versions" }, r.feedback.map((f) => h("li", {},
    h("p", { class: "cluster" }, h("span", { class: "badge" }, t(`coord.practice.decision.${f.decision}`)), " ", h("span", { class: "muted small" }, when(f.approved_at))),
    h("div", { class: "prewrap", "data-data": "" }, f.feedback))))));
  parts.push(versionsSection(r.versions));
  page(t("practice.detail.heading", { practice_id: a.practiceId }), ...parts);
}

export const routes = [
  { pattern: /^\/assignments$/, render: assignmentsList, caps: ["assignment.own"], live: ["assignments"] },
  { pattern: /^\/assignments\/([0-9a-f-]{36})$/, render: assignmentDetail, caps: ["assignment.own"], live: ["assignments"] },
  { pattern: /^\/practice$/, render: practiceList, caps: ["practice.own"] },
  { pattern: /^\/practice\/([0-9a-f-]{36})$/, render: practiceDetail, caps: ["practice.own"] },
];
