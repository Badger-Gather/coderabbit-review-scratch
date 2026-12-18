/* People › Membership › Upload a roster: Student Supporters added from a spreadsheet, in one wizard —
 * the file, which column is which, what each row will do, a confirmation, then why. The browser reads
 * the file and matches its columns (site/shared/roster-file.mjs); the server previews every row and
 * saves only what was previewed (netlify/lib/domain/roster.mjs). Nobody is emailed. */

import { call } from "../lib/api.js";
import { MAX_ROWS, MAX_BYTES, ROSTER_FIELDS, TEMPLATE_FILE, parseTable, guessColumns, rosterRows, rosterTemplate, uploadProblemKey } from "/shared/roster-file.mjs";
import { h, t, md, field, reqMark, notice, statusLabel, downloadText } from "./ui.js";
import { value } from "../lib/content.js";
import { openWizard } from "./wizard.js";
import { iconSvg } from "/shared/icons.mjs";

let last = null;   // the last upload's result, shown once when Membership opens again

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : String(i + 1));
const colName = (table, i) => table.headers[i] || t("member.roster.col.letter", { n: letter(i) });
const problemText = (code) => t(uploadProblemKey("roster", code));
const noteText = (n) => t(`member.roster.note.${n.code}`, { name: n.name || "", ssid: n.ssid || "", stage: n.stage || "", was: n.was || "", year: n.year || "", status: n.status ? statusLabel("annual", n.status) : "" });
// Applications the roster moves past the decision count too: uploading a roster again can be just for them.
const changes = (s) => (s.preview ? s.preview.counts.add + s.preview.counts.update + (s.preview.counts.applications || 0) : 0);
// A count in a sentence: the key's "One" twin when it is exactly one ("1 row", not "1 rows").
const counted = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { ...vars, n: String(n) });

export function rosterButton(ctx, tab) {
  const b = h("button", { type: "button", class: "btn btn-secondary" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("upload", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.roster.open")));
  b.addEventListener("click", () => openRoster(ctx, tab));
  return b;
}

/* After an upload: what was saved, and each skipped row with why. */
export function rosterResult(params) {
  if (!params.get("roster") || !last) return null;
  const r = last;
  last = null;
  const skipped = (r.results || []).filter((x) => x.action === "skip");
  return h("div", { class: "roster-result" },
    notice(t("member.roster.done", { added: String(r.added), updated: String(r.updated), same: String(r.same), skipped: String(r.skipped), ssids: String(r.ssidsIssued),
      grandfathered: String(r.grandfathered || 0) })),
    r.applicantsInvited || r.applicantsTrained ? notice(t("member.roster.done.applications", { invited: String(r.applicantsInvited || 0), trained: String(r.applicantsTrained || 0) })) : null,
    skipped.length ? h("details", { class: "roster-skipped" }, h("summary", {}, t("member.roster.done.skipped", { n: String(skipped.length) })),
      h("ul", {}, skipped.map((x) => h("li", {}, t("member.roster.done.row", { line: String(x.line), why: (x.problems || []).map(problemText).join(" ") }))))) : null);
}

function openRoster(ctx, tab) {
  const testing = !!(ctx.me && ctx.me.testing);
  openWizard({
    title: () => t("member.roster.title"),
    intro: () => t("member.roster.intro"),
    steps: [
      { label: () => t("member.roster.step.file"), build: (s) => fileStep(s, testing), read: readFile },
      { label: () => t("member.roster.step.columns"), fresh: true, build: columnsStep, read: readColumns },
      { label: () => t("member.roster.step.preview"), fresh: true, build: previewStep, ready: (s) => changes(s) > 0,
        read: (s) => (changes(s) ? null : t("member.roster.preview.nothing")) },
      { label: () => t("member.roster.step.confirm"), fresh: true, build: confirmStep,
        read: (s) => { s.confirmed = !!(s.box && s.box.checked); s.box.setAttribute("aria-invalid", s.confirmed ? "false" : "true"); return s.confirmed ? null : t("member.upload.confirm.missing"); } },
    ],
    saveLabel: () => t("member.roster.save"),
    save: (s) => call("member.roster.import", { rows: s.rows, hash: s.preview.hash, confirmed: s.confirmed === true }),
    explain: (e) => (e && e.code === "roster.preview_stale" ? h("p", { class: "help" }, t("member.roster.stale")) : null),
    done: (res) => { last = res; ctx.navigate(`/membership?tab=${tab}&roster=${Date.now()}`); },
  });
}

/* 1. The roster itself: a CSV file, or cells pasted from the spreadsheet. A file is read into the paste
 * box, so what is checked is always what is on screen. */
function fileStep(s, testing) {
  const file = h("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" });
  const paste = h("textarea", { rows: 6, spellcheck: "false", autocomplete: "off", wrap: "off", class: "roster-paste" });
  const said = h("p", { class: "help roster-read", "aria-live": "polite" });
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
    try {
      const text = await f.text(); if (readId !== s.fileRead) return; paste.value = text;
      paste.setAttribute("aria-invalid", "false");
      said.textContent = counted("member.roster.file.read", parseTable(paste.value).rows.length, { name: f.name });
    } catch { if (readId !== s.fileRead) return; s.fileProblem = t("member.roster.file.unreadable"); said.textContent = s.fileProblem; } finally { if (readId === s.fileRead) s.fileLoading = false; }
  });
  paste.addEventListener("input", () => { s.fileRead = (s.fileRead || 0) + 1; s.fileLoading = false; s.fileProblem = ""; paste.setAttribute("aria-invalid", "false"); });
  // A blank roster with every column SPILL reads, to fill in and choose below.
  const template = h("button", { type: "button", class: "btn btn-secondary btn-small", "aria-describedby": "roster-template-help" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("download", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.roster.template")));
  template.addEventListener("click", () => downloadText(TEMPLATE_FILE, rosterTemplate()));
  return [
    h("h3", {}, t("member.roster.file.heading")),
    h("div", { html: md("member.roster.file.help") }),
    h("div", { class: "roster-template" }, template, h("p", { class: "help", id: "roster-template-help" }, t("member.roster.templateHelp"))),
    h("p", { class: `alert ${testing ? "alert-warn" : "alert-info"}` }, t(testing ? "member.roster.testing" : "member.roster.live")),
    h("fieldset", { class: "roster-source" },
      h("legend", {}, t("member.roster.file.legend"), " ", reqMark(), h("span", { class: "visually-hidden" }, " ", t("forms.required"))),
      field("roster-file", t("member.roster.file.label"), file),
      field("roster-paste", t("member.roster.file.paste"), paste),
      said),
  ];
}

function readFile(s) {
  if (s.fileLoading) return t("portal.wizard.fileLoading");
  if (s.fileProblem) return s.fileProblem;
  const text = s.paste.value;
  s.paste.setAttribute("aria-invalid", text.trim() ? "false" : "true");
  if (!text.trim()) return t("member.upload.file.missing");
  const table = parseTable(text);
  if (!table.rows.length) return t("member.roster.file.noRows");
  if (table.rows.length > MAX_ROWS) return t("member.roster.file.tooMany", { n: String(table.rows.length), max: String(MAX_ROWS) });
  if (s.text !== text) { s.text = text; s.table = table; s.columns = guessColumns(table); s.preview = null; }
  return null;
}

const OLD_TRACKER = ["status", "stage", "availability"];

/* 2. Which column is which: SPILL's guess from the header row, every choice changeable, and the first
 * rows as SPILL will read them. */
function columnsStep(s) {
  const tbl = s.table;
  const sample = h("div", { class: "roster-sample" });
  const paint = () => sample.replaceChildren(sampleTable(s));
  const pickers = ROSTER_FIELDS.map((f) => {
    const sel = h("select", { id: `roster-col-${f.id}` },
      h("option", { value: "" }, t(f.required ? "member.roster.col.choose" : "member.roster.col.none")),
      tbl.headers.map((_, i) => h("option", { value: String(i), selected: s.columns[f.id] === i }, colName(tbl, i))));
    sel.addEventListener("change", () => { s.columns[f.id] = sel.value === "" ? null : Number(sel.value); paint(); });
    return field(sel.id, t(`member.roster.field.${f.id}`), sel, OLD_TRACKER.includes(f.id) ? "" : value(`member.roster.fieldHelp.${f.id}`) || "", { required: !!f.required });
  });
  paint();
  return [
    h("h3", {}, t("member.roster.columns.heading")),
    h("p", { class: "help" }, counted("member.roster.columns.found", tbl.rows.length), tbl.headerless ? [" ", t("member.roster.columns.noHeader")] : null,
      tbl.headerLine > 1 ? [" ", t("member.roster.columns.titles", { row: String(tbl.headerLine) })] : null),
    h("div", { class: "roster-columns" }, pickers),
    // The old tracker's values for three columns, as one folded note instead of a line under each field.
    h("details", { class: "help-tip", "data-roster": "old-tracker" }, h("summary", {}, t("member.roster.oldTracker")),
      h("div", { class: "help-tip-body" }, OLD_TRACKER.map((id) => h("p", {}, h("strong", {}, t(`member.roster.field.${id}`)), " ", t(`member.roster.fieldHelp.${id}`))))),
    sample,
  ];
}

function sampleTable(s) {
  const rows = rosterRows({ ...s.table, rows: s.table.rows.slice(0, 3) }, s.columns);
  const shown = ROSTER_FIELDS.filter((f) => f.id !== "lastName" && s.columns[f.id] !== null);
  if (!shown.length) return null;
  // The uploader's own rows (data, not SPILL's words), in a box that scrolls sideways on a phone.
  return h("div", { class: "table-wrap", tabindex: "0", role: "region", "aria-label": t("member.roster.sample") }, h("table", { class: "roster-table" },
    h("caption", {}, t("member.roster.sample")),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("member.roster.col.line")), shown.map((f) => h("th", { scope: "col" }, t(`member.roster.field.${f.id}`))))),
    h("tbody", { "data-data": "" }, rows.map((r) => h("tr", {}, h("td", {}, String(r.line)), shown.map((f) => h("td", {}, r[f.id] || "—")))))));
}

function readColumns(s) {
  for (const f of ROSTER_FIELDS) {
    const sel = document.getElementById(`roster-col-${f.id}`);
    if (sel) sel.setAttribute("aria-invalid", "false");
  }
  const bad = (id, text) => { const sel = document.getElementById(`roster-col-${id}`); if (sel) sel.setAttribute("aria-invalid", "true"); return text; };
  if (s.columns.name === null) return bad("name", t("member.roster.col.needName"));
  if (s.columns.email === null) return bad("email", t("member.roster.col.needEmail"));
  const seen = new Map();
  for (const f of ROSTER_FIELDS) {
    const i = s.columns[f.id];
    if (i === null) continue;
    if (seen.has(i)) return bad(f.id, t("member.roster.col.twice", { column: colName(s.table, i) }));
    seen.set(i, f.id);
  }
  s.rows = rosterRows(s.table, s.columns);
  // The server says what each row would do; the preview step shows it and the import must match it.
  return call("member.roster.preview", { rows: s.rows }).then((p) => { s.preview = p; s.confirmed = false; return null; });
}

/* 3. What each row will do, with every problem named on its row. */
function previewStep(s) {
  const p = s.preview;
  const c = p.counts;
  const table = h("table", { class: "roster-table roster-preview" },
    h("caption", { class: "visually-hidden" }, t("member.roster.preview.heading")),
    h("thead", {}, h("tr", {}, [t("member.roster.col.line"), t("member.col.name"), t("member.col.email"), t("member.roster.col.action"), t("member.roster.col.details")]
      .map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", {}, p.rows.map((r) => h("tr", { class: r.problems.length ? "has-problem" : "" },
      h("td", {}, String(r.line)),
      h("td", {}, r.name || "—"),
      h("td", { class: "roster-email" }, r.email || "—"),
      h("td", {}, h("span", { class: `badge roster-${r.action}` }, t(`member.roster.action.${r.action}`))),
      h("td", {}, r.problems.length ? h("ul", { class: "roster-problems" }, r.problems.map((x) => h("li", {}, problemText(x)))) : null,
        r.notes.length ? h("ul", { class: "roster-notes" }, r.notes.map((n) => h("li", {}, noteText(n)))) : null)))));
  let only = null;
  if (c.skip) {
    const box = h("input", { type: "checkbox", id: "roster-only-problems" });
    box.addEventListener("change", () => table.classList.toggle("only-problems", box.checked));
    only = h("label", { class: "check", for: box.id }, box, h("span", {}, t("member.roster.preview.onlyProblems")));
  }
  return [
    h("h3", {}, t("member.roster.preview.heading")),
    h("ul", { class: "roster-counts" }, ["add", "update", "same", "skip"].map((k) => h("li", { class: `roster-count roster-${k}` },
      h("strong", {}, String(c[k])), " ", t(`member.roster.count.${k}`)))),
    c.applications ? h("p", { class: "alert alert-info" }, counted("member.roster.preview.applications", c.applications)) : null,
    c.skip ? h("p", { class: "alert alert-warn" }, counted("member.roster.preview.skipped", c.skip)) : null,
    changes(s) ? null : h("p", { class: "alert alert-info" }, t("member.roster.preview.nothing")),
    only,
    h("div", { class: "table-wrap roster-wrap", tabindex: "0", role: "region", "aria-label": t("member.roster.preview.heading") }, table),
  ];
}

/* 4. Everything the save will do, in words, and a box to tick: Active rows skip SPILL's evidence checks, and
 * anyone with a supporter ID has every requirement recorded as met. */
function confirmStep(s) {
  const p = s.preview;
  const c = p.counts;
  const box = h("input", { type: "checkbox", id: "roster-confirm", "aria-required": "true", checked: !!s.confirmed });
  s.box = box;
  const items = [
    c.add ? counted("member.roster.confirm.add", c.add) : null,
    c.update ? counted("member.roster.confirm.update", c.update) : null,
    c.newSsids ? counted("member.roster.confirm.ssids", c.newSsids) : null,
    c.active ? counted("member.roster.confirm.active", c.active, { year: p.year }) : null,
    c.grandfathered ? counted("member.roster.confirm.grandfathered", c.grandfathered, { year: p.year }) : null,
    c.skip ? counted("member.roster.confirm.skip", c.skip) : null,
    t("member.roster.confirm.noEmail"),
  ].filter(Boolean);
  return [
    h("h3", {}, t("member.roster.confirm.heading")),
    h("ul", { class: "roster-will" }, items.map((x) => h("li", {}, x))),
    !p.testing && c.add ? h("p", { class: "alert alert-info" }, t("member.roster.live")) : null,
    h("label", { class: "check roster-confirm", for: box.id }, box,
      h("span", {}, c.active || c.grandfathered ? t("member.roster.confirm.check", { year: p.year }) : t("member.roster.confirm.checkPlain"), " ", reqMark())),
  ];
}
