/* People › Membership › Upload form answers: the old Google Forms' responses (a tab of the Administration
 * workbook, downloaded as CSV) recorded in SPILL as Workbook Sync would have recorded them, in one wizard —
 * the file and which form it is, what each response will do, a confirmation, then why. The browser reads the
 * file (site/shared/form-file.mjs); the server previews every row and saves only what was previewed
 * (netlify/lib/domain/form-upload.mjs). Nobody is emailed. */

import { call } from "../lib/api.js";
import { MAX_BYTES, parseTable, uploadProblemKey } from "/shared/roster-file.mjs";
import { OLD_FORMS, MAX_FORM_ROWS, formColumns, guessForm, formRequest } from "/shared/form-file.mjs";
import { h, t, md, field, reqMark, notice, when, helpTip } from "./ui.js";
import { openWizard } from "./wizard.js";
import { iconSvg } from "/shared/icons.mjs";

let last = null;   // the last upload's result, shown once when Membership opens again

const problemText = (code) => t(uploadProblemKey("forms", code));
// A count in a sentence: the key's "One" twin when it is exactly one ("1 row", not "1 rows").
const counted = (key, n, vars = {}) => t(n === 1 ? `${key}One` : key, { ...vars, n: String(n) });
const noteText = (n) => (n.code === "answers" ? counted("member.forms.note.answers", n.n) : t(`member.forms.note.${n.code}`, { year: n.year || "" }));
const formName = (kind) => t(`member.forms.kind.${kind}`);

export function formsButton(ctx, tab) {
  const b = h("button", { type: "button", class: "btn btn-secondary" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("upload", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("member.forms.open")));
  b.addEventListener("click", () => openForms(ctx, tab));
  return b;
}

/* After an upload: what was saved, and each skipped row with why. */
export function formsResult(params) {
  if (!params.get("forms") || !last) return null;
  const r = last;
  last = null;
  const skipped = (r.results || []).filter((x) => x.action === "skip");
  return h("div", { class: "roster-result" },
    notice(t("member.forms.done", { recorded: String(r.recorded), same: String(r.same), skipped: String(r.skipped) })),
    skipped.length ? h("details", { class: "roster-skipped" }, h("summary", {}, t("member.forms.done.skipped", { n: String(skipped.length) })),
      h("ul", {}, skipped.map((x) => h("li", {}, t("member.forms.done.row", { line: String(x.line), why: (x.problems || []).map(problemText).join(" ") }))))) : null);
}

function openForms(ctx, tab) {
  const testing = !!(ctx.me && ctx.me.testing);
  openWizard({
    title: () => t("member.forms.title"),
    intro: () => t("member.forms.intro"),
    steps: [
      { label: () => t("member.forms.step.file"), build: (s) => fileStep(s, testing), read: readFile },
      { label: () => t("member.forms.step.preview"), fresh: true, build: previewStep, ready: (s) => s.preview.counts.record > 0,
        read: (s) => (s.preview.counts.record ? null : t("member.forms.preview.nothing")) },
      { label: () => t("member.forms.step.confirm"), fresh: true, build: confirmStep,
        read: (s) => { s.confirmed = !!(s.box && s.box.checked); s.box.setAttribute("aria-invalid", s.confirmed ? "false" : "true"); return s.confirmed ? null : t("member.upload.confirm.missing"); } },
    ],
    saveLabel: () => t("member.forms.save"),
    save: (s) => call("member.forms.import", { ...s.request, hash: s.preview.hash, confirmed: s.confirmed === true }),
    explain: (e) => (e && e.code === "forms.preview_stale" ? h("p", { class: "help" }, t("member.forms.stale")) : null),
    done: (res) => { last = res; ctx.navigate(`/membership?tab=${tab}&forms=${Date.now()}`); },
  });
}

/* 1. Which form, and its responses: a CSV file, or the tab's cells pasted. A file is read into the paste
 * box, so what is checked is always what is on screen, and the form is guessed from it. */
function fileStep(s, testing) {
  const kind = h("select", { id: "forms-kind" }, h("option", { value: "" }, t("member.forms.kind.choose")),
    OLD_FORMS.map((f) => h("option", { value: f.kind }, formName(f.kind))));
  const file = h("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" });
  const paste = h("textarea", { rows: 6, spellcheck: "false", autocomplete: "off", wrap: "off", class: "roster-paste" });
  const said = h("p", { class: "help roster-read", "aria-live": "polite" });
  Object.assign(s, { kind, paste, fileName: "", fileProblem: "" });
  const guess = () => {
    const cols = formColumns(parseTable(paste.value));
    const g = guessForm(cols, s.fileName);
    if (g) kind.value = g;
  };
  file.addEventListener("change", async () => {
    const readId = s.fileRead = (s.fileRead || 0) + 1;
    s.fileLoading = false;
    s.fileProblem = "";
    said.textContent = "";
    const f = file.files && file.files[0];
    if (!f) return;
    if (f.size > MAX_BYTES) { s.fileProblem = t("member.forms.file.tooBig"); said.textContent = s.fileProblem; return; }
    s.fileLoading = true;
    try {
      const text = await f.text(); if (readId !== s.fileRead) return; paste.value = text;
      s.fileName = f.name;
      paste.setAttribute("aria-invalid", "false");
      said.textContent = counted("member.forms.file.read", parseTable(paste.value).rows.length, { name: f.name });
      guess();
    } catch { if (readId !== s.fileRead) return; s.fileProblem = t("member.forms.file.unreadable"); said.textContent = s.fileProblem; } finally { if (readId === s.fileRead) s.fileLoading = false; }
  });
  paste.addEventListener("input", () => { s.fileRead = (s.fileRead || 0) + 1; s.fileLoading = false; s.fileProblem = ""; paste.setAttribute("aria-invalid", "false"); });
  paste.addEventListener("change", () => { if (!kind.value) guess(); });
  kind.addEventListener("change", () => kind.setAttribute("aria-invalid", "false"));
  return [
    h("h3", {}, t("member.forms.file.heading")),
    helpTip(md("member.forms.file.help")),
    testing ? h("p", { class: "alert alert-warn" }, t("member.forms.testing")) : null,
    // The form first, so the guess a chosen file makes shows where it is read.
    field("forms-kind", t("member.forms.kind.label"), kind, t("member.forms.kind.help"), { required: true }),
    h("fieldset", { class: "roster-source" },
      h("legend", {}, t("member.forms.file.legend"), " ", reqMark(), h("span", { class: "visually-hidden" }, " ", t("forms.required"))),
      field("forms-file", t("member.forms.file.label"), file),
      field("forms-paste", t("member.forms.file.paste"), paste),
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
  const cols = formColumns(table);
  if (!cols) { s.paste.setAttribute("aria-invalid", "true"); return t("member.forms.file.noColumns"); }
  if (!table.rows.length) return t("member.forms.file.noRows");
  if (table.rows.length > MAX_FORM_ROWS) return t("member.forms.file.tooMany", { n: String(table.rows.length), max: String(MAX_FORM_ROWS) });
  const kind = s.kind.value;
  s.kind.setAttribute("aria-invalid", kind ? "false" : "true");
  if (!kind) return t("member.forms.file.kindMissing");
  if (kind === "topic_form" && !cols.topics.length) { s.kind.setAttribute("aria-invalid", "true"); return t("member.forms.file.noTopics"); }
  if (kind !== "topic_form" && cols.topics.length) { s.kind.setAttribute("aria-invalid", "true"); return t("member.forms.file.isTopics"); }
  s.request = formRequest(table, cols, kind);
  // The server says what each response would do; the preview step shows it and the import must match it.
  return call("member.forms.preview", s.request).then((p) => { s.preview = p; s.confirmed = false; return null; });
}

/* 2. What each response will do, with every problem named on its row. */
function previewStep(s) {
  const p = s.preview;
  const c = p.counts;
  const table = h("table", { class: "roster-table roster-preview" },
    h("caption", { class: "visually-hidden" }, t("member.forms.preview.heading")),
    h("thead", {}, h("tr", {}, [t("member.forms.col.line"), t("member.col.email"), t("member.col.name"), t("member.forms.col.at"), t("member.forms.col.action"), t("member.forms.col.details")]
      .map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", {}, p.rows.map((r) => h("tr", { class: r.problems.length ? "has-problem" : "" },
      h("td", {}, String(r.line)),
      h("td", { class: "roster-email" }, r.email || "—"),
      h("td", {}, r.name || "—"),
      h("td", {}, r.at ? when(r.at) : "—"),
      h("td", {}, h("span", { class: `badge roster-${r.action}` }, t(`member.forms.action.${r.action}`))),
      h("td", {}, r.problems.length ? h("ul", { class: "roster-problems" }, r.problems.map((x) => h("li", {}, problemText(x)))) : null,
        r.notes.length ? h("ul", { class: "roster-notes" }, r.notes.map((n) => h("li", {}, noteText(n)))) : null)))));
  let only = null;
  if (c.skip) {
    const box = h("input", { type: "checkbox", id: "forms-only-problems" });
    box.addEventListener("change", () => table.classList.toggle("only-problems", box.checked));
    only = h("label", { class: "check", for: box.id }, box, h("span", {}, t("member.forms.preview.onlyProblems")));
  }
  return [
    h("h3", {}, t("member.forms.preview.heading")),
    h("ul", { class: "roster-counts" }, ["record", "same", "skip"].map((k) => h("li", { class: `roster-count roster-${k}` },
      h("strong", {}, String(c[k])), " ", t(`member.forms.count.${k}`)))),
    c.skip ? h("p", { class: "alert alert-warn" }, counted("member.forms.preview.skipped", c.skip)) : null,
    c.record ? null : h("p", { class: "alert alert-info" }, t("member.forms.preview.nothing")),
    only,
    h("div", { class: "table-wrap roster-wrap", tabindex: "0", role: "region", "aria-label": t("member.forms.preview.heading") }, table),
  ];
}

/* 3. Everything the save will do, in words, and a box to tick. */
function confirmStep(s) {
  const p = s.preview;
  const c = p.counts;
  const box = h("input", { type: "checkbox", id: "forms-confirm", "aria-required": "true", checked: !!s.confirmed });
  s.box = box;
  const items = [
    counted("member.forms.confirm.record", c.record, { form: formName(p.kind), people: counted("member.forms.confirm.people", c.people) }),
    p.kind === "topic_form" ? t("member.forms.confirm.comfort") : null,
    c.skip ? counted("member.forms.confirm.skip", c.skip) : null,
    t("member.forms.confirm.noEmail"),
  ].filter(Boolean);
  return [
    h("h3", {}, t("member.forms.confirm.heading")),
    h("ul", { class: "roster-will" }, items.map((x) => h("li", {}, x))),
    h("label", { class: "check roster-confirm", for: box.id }, box, h("span", {}, t("member.forms.confirm.check"), " ", reqMark())),
  ];
}
