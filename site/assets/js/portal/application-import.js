/* Applicants › Imported Applications (the owner, 10 October 2026): bring applications in from the old Google
 * Form's spreadsheet, then email those people, the transition email ("your application has moved") once, or
 * a reminder. Importing emails no one. Every email is shown first and needs a typed word. */

import { call } from "../lib/api.js";
import { MAX_BYTES, parseTable } from "/shared/roster-file.mjs";
import { MAX_IMPORT_ROWS, importColumns, importRows } from "/shared/application-import.mjs";
import { previewSend, withHold, sendCallout } from "./mail-preview.js";
import { callBulkSend } from "./stepup.js";
import { h, t, md, section, notice, showError, errorPopup, field, reqMark, confirmDialog } from "./ui.js";
import { openWizard } from "./wizard.js";

const counted = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { ...vars, n: String(n) });

export async function importedSection(ctx, reload) {
  const s = await call("applicants.imported");
  const out = h("div", { "aria-live": "polite" });
  const manage = ctx.can("applicants.manage");
  const imp = h("button", { type: "button", class: "btn btn-primary" }, t("applicants.import.button"));
  imp.addEventListener("click", () => openImport(ctx, reload));
  const remind = h("button", { type: "button", class: "btn btn-secondary" }, t("applicants.import.reminder"));
  remind.addEventListener("click", () => emailThem(remind, "reminder", out, reload));
  const told = transitionCallout(ctx, s, reload);
  return section(t("applicants.import.heading"),
    h("div", { html: md("applicants.import.help") }),
    told || (s.open ? h("p", {}, t("applicants.import.summary", { open: String(s.open), told: String(s.told) })) : null),
    manage ? h("div", { class: "btn-row" }, imp, s.open ? remind : null) : null,
    out);
}

/* Send Transition Email, hard to miss (the owner, 24 October 2026: "the transition email button to be more obvious"): a
 * callout saying how many are still to have it, at the top of the Applicants list and in Imported Applications, while
 * anyone is. `s`: what applicants.imported says. */
export async function importedCallout(ctx, reload) {
  return ctx.can("applicants.manage") ? transitionCallout(ctx, await call("applicants.imported"), reload) : null;
}
function transitionCallout(ctx, s, reload) {
  if (!ctx.can("applicants.manage") || !(s.open > s.told)) return null;
  const out = h("div", { "aria-live": "polite" });
  const b = h("button", { type: "button", class: "btn btn-primary" }, t("applicants.import.transition"));
  b.addEventListener("click", () => emailThem(b, "transition", out, reload));
  return sendCallout("imported-transition", t("applicants.import.calloutHeading"), t("applicants.import.summary", { open: String(s.open), told: String(s.told) }), b, out);
}

async function emailThem(b, kind, out, reload) {
  return mailEveryone(b, "applicants.emailImported", { kind }, { title: () => t(`applicants.import.${kind}`), intro: () => t(`applicants.import.${kind}Intro`), typeHelp: () => md("applicants.import.typeHelp") },
    out, reload);
}

/* Mail to a group of real people (the imported applicants, the active Student Supporters): shown first, then the word
 * "send" typed, then sent, and `done` gets what it did. Held mail goes nowhere until someone releases it, so holding
 * needs no typed word. `title`, `intro`, `typeHelp` (HTML): the copy that differs. */
export async function mailEveryone(b, action, payload, { title, intro, typeHelp }, out, done) {
  let go;
  try { go = await previewSend(action, payload, { btn: b, title, intro, sendLabel: () => t("applicants.import.next"), skipIfNone: false, hold: true }); }
  catch (e) { showError(e, out); return; }
  if (!go) return;
  if (go !== "hold") {
    const typed = await confirmDialog({ title, body: () => h("div", { html: typeof typeHelp === "function" ? typeHelp() : typeHelp }),
      input: { label: () => t("applicants.import.typeLabel"), required: true }, confirmLabel: () => t("applicants.import.send"), danger: true });
    if (typed === null) return;
    if (String(typed).trim().toLowerCase() !== "send") { errorPopup(t("applicants.import.typeWrong")); return; }
  }
  b.disabled = true;
  try {
    const r = await callBulkSend(action, withHold(go, payload), b);
    await done(counted(go === "hold" ? "applicants.import.held" : "applicants.import.queued", r.queued));
  } catch (e) { showError(e, out); b.disabled = false; }
}

function openImport(ctx, reload) {
  const testing = !!(ctx.me && ctx.me.testing);
  openWizard({
    title: () => t("applicants.import.title"),
    intro: () => t("applicants.import.intro"),
    steps: [
      { label: () => t("member.roster.step.file"), build: (s) => fileStep(s, testing), read: readFile },
      { label: () => t("member.roster.step.preview"), fresh: true, build: previewStep, ready: (s) => s.preview && s.preview.counts.add > 0,
        read: (s) => (s.preview.counts.add ? null : t("applicants.import.nothing")) },
    ],
    saveLabel: () => t("applicants.import.save"),
    save: (s) => call("applicants.import", { rows: s.rows, hash: s.preview.hash }),
    explain: (e) => (e && e.code === "import.preview_stale" ? h("p", { class: "help" }, t("applicants.import.stale")) : null),
    // What the import also did: sessions read from the old form's RSVP, and anyone with every form done invited (no email).
    done: (res) => reload([counted("applicants.import.done", res.added),
      res.sessions ? t("applicants.import.sessions", { n: String(res.sessions) }) : "",
      res.invited ? t("applicants.import.invited", { n: String(res.invited) }) : ""].filter(Boolean).join(" ")),
  });
}

function fileStep(s, testing) {
  const file = h("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" });
  const paste = h("textarea", { rows: 6, spellcheck: "false", autocomplete: "off", wrap: "off", class: "roster-paste" });
  const said = h("p", { class: "help roster-read", "aria-live": "polite" });
  paste.addEventListener("input", () => { s.fileRead = (s.fileRead || 0) + 1; s.fileLoading = false; s.fileProblem = ""; });
  s.paste = paste;
  s.fileProblem = "";
  file.addEventListener("change", async () => {
    const readId = s.fileRead = (s.fileRead || 0) + 1;
    s.fileLoading = false;
    s.fileProblem = "";
    said.textContent = "";
    const f = file.files && file.files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) { s.fileProblem = t("member.roster.file.tooBig"); said.textContent = s.fileProblem; return; }
    s.fileLoading = true;
    try { const text = await f.text(); if (readId !== s.fileRead) return; paste.value = text; said.textContent = counted("member.roster.file.read", parseTable(paste.value).rows.length, { name: f.name }); }
    catch { if (readId !== s.fileRead) return; s.fileProblem = t("member.roster.file.unreadable"); said.textContent = s.fileProblem; } finally { if (readId === s.fileRead) s.fileLoading = false; }
  });
  return [
    h("div", { html: md("applicants.import.fileHelp") }),
    h("p", { class: `alert ${testing ? "alert-warn" : "alert-info"}` }, t(testing ? "applicants.import.testing" : "applicants.import.live")),
    h("fieldset", { class: "roster-source" },
      h("legend", {}, t("applicants.import.legend"), " ", reqMark()),
      field("import-file", t("member.roster.file.label"), file),
      field("import-paste", t("member.roster.file.paste"), paste),
      said),
  ];
}

function readFile(s) {
  if (s.fileLoading) return t("portal.wizard.fileLoading");
  if (s.fileProblem) return s.fileProblem;
  const text = s.paste.value;
  if (!text.trim()) return t("member.upload.file.missing");
  const tbl = parseTable(text);
  if (!tbl.rows.length) return t("member.roster.file.noRows");
  if (tbl.rows.length > MAX_IMPORT_ROWS) return t("member.roster.file.tooMany", { n: String(tbl.rows.length), max: String(MAX_IMPORT_ROWS) });
  const cols = importColumns(tbl.headers);
  if (!cols) return t("applicants.import.columns");
  s.rows = importRows(tbl, cols);
  return call("applicants.import.preview", { rows: s.rows }).then((p) => { s.preview = p; return null; });
}

function previewStep(s) {
  const p = s.preview;
  const tbl = h("table", { class: "roster-table roster-preview" },
    h("caption", { class: "visually-hidden" }, t("member.roster.preview.heading")),
    h("thead", {}, h("tr", {}, [t("member.roster.col.line"), t("applicants.import.col.name"), t("applicants.import.col.email"), t("applicants.import.col.session"), t("member.roster.col.action"), t("member.roster.col.details")]
      .map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", { "data-data": "" }, p.rows.map((r) => h("tr", { class: r.problems.length ? "has-problem" : "" },
      h("td", {}, String(r.line)), h("td", {}, r.name || "—"), h("td", {}, r.email || "—"), h("td", {}, r.session || "—"),
      h("td", {}, h("span", { class: `badge roster-${r.action}` }, t(`applicants.import.action.${r.action}`))),
      h("td", {}, r.problems.length ? h("ul", { class: "roster-problems" }, r.problems.map((x) => h("li", {}, t(`applicants.import.problem.${x}`)))) : null)))));
  return [
    h("h3", {}, t("member.roster.preview.heading")),
    h("ul", { class: "roster-counts" }, ["add", "same", "skip"].map((k) => h("li", { class: `roster-count roster-${k}` }, h("strong", {}, String(p.counts[k])), " ", t(`applicants.import.count.${k}`)))),
    p.counts.add ? h("p", { class: "alert alert-info" }, t("applicants.import.noMail")) : h("p", { class: "alert alert-info" }, t("applicants.import.nothing")),
    h("div", { class: "table-wrap roster-wrap", tabindex: "0", role: "region", "aria-label": t("member.roster.preview.heading") }, tbl),
  ];
}

