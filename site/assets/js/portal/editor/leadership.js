/* Website & Email › Forms › a leadership application: the two leadership applications — who may
 * apply for each position and when, and the application itself (its words, its questions, the
 * documents it asks for, and what an applicant reads at each stage) — edited here, in the form
 * editor, beside the application and onboarding forms (the owner, 3 December 2026: one place to
 * edit forms). Until then this editor stood alone in Operations › Settings.
 *
 * Publishing is immediate (the owner's ruling, 21 November 2026: no draft state anywhere in this
 * system): Publish writes a new immutable version of the template at once, and an application
 * already started keeps the version it began on. A new cycle starts by duplicating the
 * published template under the new cycle's name. The lifecycle settings (open or closed, the
 * window, eligibility) save separately, each against the version it was read at.
 *
 * The preview is the application on the sheet an applicant fills in (lib/form-flow.js), drawn
 * from the very definition being edited — documents step included — so what is previewed here
 * is what an applicant gets. Next never checks the answers, and nothing is sent. */

import { call } from "../../lib/api.js";
import { h, clear, t, field, notice, showError, confirmDialog } from "../ui.js";
import { createForm } from "../../lib/form-render.js";
import { formSheet, formSteps, stepHeading, sheetBody, sheetFoot, doneSheet } from "../../lib/form-flow.js";
import {
  LEADERSHIP_POSITIONS, LEADERSHIP_STAGES, LEADERSHIP_MATERIALS, validateLeadershipTemplate, applicantFormDef, templateStage,
} from "/shared/leadership-templates.mjs";

/* The two applications' names in the form picker's address (?form=): the position each edits. */
export const LEADERSHIP_FORM_KEYS = LEADERSHIP_POSITIONS.map((p) => `leadership_${p}`);
export const leadershipPositionFor = (key) => LEADERSHIP_POSITIONS.find((p) => `leadership_${p}` === key) || null;

const ADDABLE = ["short", "long", "choice", "select", "checkboxes", "confirm", "matrix", "file"];
const CONDITIONS = ["active_supporter", "good_standing", "readiness_complete", "confirmed_coordinator"];
const clone = (v) => JSON.parse(JSON.stringify(v));
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

function newQuestion(type) {
  const q = { id: uid("q"), type, label: t("editor.forms.newQuestion"), help: "", required: false };
  if (type === "short") q.max = 200;
  if (type === "long") q.max = 3000;
  if (["choice", "select", "checkboxes", "matrix"].includes(type)) q.options = [1, 2].map((n) => t("editor.forms.newOption", { n: String(n) }));
  if (type === "matrix") q.rows = [{ id: uid("r"), label: t("editor.forms.newRow", { n: "1" }), help: "" }];
  if (type === "confirm") q.required = true;
  if (type === "file") q.accept = "pdf";
  return q;
}

/* A definition as the editor works on it: every stage named, every material's state explicit,
 * so the controls always show the words and choices in force. */
function editable(def) {
  const d = clone(def);
  d.materials = d.materials || {};
  for (const m of LEADERSHIP_MATERIALS) if (!["required", "optional", "off"].includes(d.materials[m.id])) d.materials[m.id] = "off";
  d.stages = Object.fromEntries(LEADERSHIP_STAGES.map((s) => { const st = templateStage(d, s.key); return [s.key, { label: st.label, message: st.message }]; }));
  d.sections = d.sections || [];
  return d;
}

/* The state is read fresh on every open, as the old screen read it: the settings wizard in
 * Operations saves these same settings, and another admin may publish meanwhile — a copy kept
 * across the page's life would show stale values, fail its saves on old versions, and could
 * publish a stale template over a newer one. Nothing is kept between opens. */
export async function renderLeadershipEditor(position, lineHost = null) {
  let state;
  try { state = await call("advancement.templates.get"); } catch { return null; }
  const positions = state.positions;
  let def = editable(positions[position].def);
  let lc = clone(positions[position].lifecycle);
  let versions = { ...(positions[position].versions || {}) };
  let publishedVersion = positions[position].version;
  let isPublished = positions[position].published;
  const open = new Set(["lifecycle"]);
  const body = h("div", { class: "stack" });
  const problems = h("div", { "aria-live": "polite" });
  const pv = { step: 0, sent: false, form: null, refresh: () => {}, timer: 0 };
  const commit = () => { drawProblems(); clearTimeout(pv.timer); pv.timer = setTimeout(() => pv.refresh(), 250); };
  const redraw = (focusId) => { draw(); if (focusId) { const el = document.getElementById(focusId); if (el) el.focus(); } };

  function drawProblems() {
    const list = validateLeadershipTemplate(position, def);
    clear(problems);
    if (list.length) problems.appendChild(h("div", { class: "alert alert-error" }, h("p", {}, t("ops.advancement.problems")),
      h("ul", { "data-tooling": "" }, list.map((p) => h("li", {}, p.detail)))));
    return list;
  }

  const text = (id, label, value, onInput, { multiline = false, rows = 4, max } = {}) => {
    const c = multiline ? h("textarea", { id, rows, maxlength: max }) : h("input", { type: "text", id, maxlength: max });
    c.value = value || "";
    c.addEventListener("input", () => { onInput(c.value); commit(); });
    return field(id, label, c);
  };
  const folded = (id, summary, ...content) => {
    const d = h("details", { class: "card fold", id: `fold-la-${id}`, open: open.has(id) || undefined }, h("summary", {}, summary), ...content);
    d.addEventListener("toggle", () => { if (d.open) open.add(id); else open.delete(id); });
    return d;
  };

  function publishedLine() {
    return h("p", { class: "small muted la-published" }, isPublished ? t("ops.advancement.published", { n: String(publishedVersion) }) : t("ops.advancement.builtin"));
  }

  function lifecycleCard() {
    const enabled = h("input", { type: "checkbox", id: "la-enabled", checked: !!lc.enabled });
    enabled.addEventListener("change", () => { lc.enabled = enabled.checked; });
    const enabledField = h("div", { class: "field", "data-setting": `advancement.${position}.enabled` },
      h("label", { class: "check", for: "la-enabled" }, enabled, h("span", {}, t("ops.advancement.enabled"))),
      h("p", { class: "help" }, t("ops.advancement.enabledHelp")));
    const mode = h("select", { id: "la-window-mode" }, ["rolling", "window"].map((m) =>
      h("option", { value: m, selected: (lc.window.mode || "rolling") === m }, t(`ops.advancement.window.${m}`))));
    const opens = h("input", { type: "date", id: "la-opens", value: lc.window.opens || "" });
    const closes = h("input", { type: "date", id: "la-closes", value: lc.window.closes || "" });
    const dates = h("div", { class: "btn-row" }, field("la-opens", t("ops.advancement.opens"), opens), field("la-closes", t("ops.advancement.closes"), closes));
    dates.hidden = (lc.window.mode || "rolling") !== "window";
    mode.addEventListener("change", () => {
      lc.window = mode.value === "window" ? { mode: "window", opens: opens.value || "", closes: closes.value || "" } : { mode: "rolling" };
      dates.hidden = mode.value !== "window";
    });
    opens.addEventListener("change", () => { if (lc.window.mode === "window") lc.window.opens = opens.value; });
    closes.addEventListener("change", () => { if (lc.window.mode === "window") lc.window.closes = closes.value; });
    const windowField = h("div", { class: "field", "data-setting": `advancement.${position}.window` },
      field("la-window-mode", t("ops.advancement.window"), mode), dates);
    const elig = h("fieldset", { "data-setting": `advancement.${position}.eligibility` }, h("legend", {}, t("ops.advancement.eligibility")),
      CONDITIONS.map((k) => {
        const box = h("input", { type: "checkbox", id: `la-elig-${k}`, checked: !!lc.eligibility[k] });
        box.addEventListener("change", () => { lc.eligibility[k] = box.checked; });
        return h("label", { class: "check", for: box.id }, box, h("span", {}, t(`ops.advancement.eligibility.${k}`)));
      }));
    const saveOut = h("div", { "aria-live": "polite" });
    const save = h("button", { type: "button", class: "btn btn-primary" }, t("ops.advancement.saveSettings"));
    save.addEventListener("click", async () => {
      save.disabled = true;
      try {
        const r = await call("advancement.settings.save", { position, lifecycle: lc, versions });
        versions = { ...versions, ...r.versions };
        positions[position].lifecycle = clone(lc);
        positions[position].versions = { ...versions };
        saveOut.replaceChildren(notice(t("ops.advancement.settingsSaved")));
      } catch (e) { showError(e, saveOut); }
      save.disabled = false;
    });
    /* Cycle setup stands in this first section too (workflow review S-LE, 3 December 2026):
     * duplicating for a new cycle — the act that names the new cycle — is an operational
     * act with its own action, not a step of publishing the form. The cycle label on the
     * version being edited stays in the template card below, where the version's own
     * words are. */
    const dupOut = h("div", { "aria-live": "polite" });
    const duplicate = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.advancement.duplicate"));
    duplicate.addEventListener("click", async () => {
      const cycle = await confirmDialog({ title: () => t("ops.advancement.duplicate"), body: () => t("ops.advancement.duplicateHelp"),
        confirmLabel: () => t("ops.advancement.duplicateConfirm"), input: { label: () => t("ops.advancement.duplicateCycle"), required: true } });
      if (!cycle) return;
      duplicate.disabled = true;
      try {
        const r = await call("advancement.templates.duplicate", { position, cycle });
        const fresh = await call("advancement.templates.get");
        Object.assign(positions, fresh.positions);
        def = editable(positions[position].def);
        lc = clone(positions[position].lifecycle);
        versions = { ...(positions[position].versions || {}) };
        publishedVersion = positions[position].version;
        isPublished = positions[position].published;
        pv.step = 0; pv.sent = false;
        dupOut.replaceChildren(notice(t("ops.advancement.duplicated", { n: String(r.version) })));
        draw(); drawProblems();
      } catch (e) { showError(e, dupOut); }
      duplicate.disabled = false;
    });
    return folded("lifecycle", t("ops.advancement.lifecycle.heading"), enabledField, windowField, elig,
      h("div", { class: "btn-row btn-row-end" }, duplicate, save), saveOut, dupOut);
  }

  function rowsEditor(q, base) {
    const list = h("ol", { class: "rows-editor" }, (q.rows || []).map((r, i) => {
      const rid = `${base}-row-${i}`;
      const label = h("input", { type: "text", id: `${rid}-l`, value: r.label, maxlength: 200 });
      label.addEventListener("input", () => { r.label = label.value; commit(); });
      const help = h("textarea", { id: `${rid}-h`, rows: 2, maxlength: 2000 });
      help.value = r.help || "";
      help.addEventListener("input", () => { r.help = help.value; commit(); });
      const move = (d) => () => { const j = i + d; if (j < 0 || j >= q.rows.length) return; [q.rows[i], q.rows[j]] = [q.rows[j], q.rows[i]]; commit(); redraw(`${base}-row-${j}-l`); };
      return h("li", { class: "row-edit" },
        field(`${rid}-l`, t("editor.forms.label"), label), field(`${rid}-h`, t("editor.forms.questionHelp"), help),
        h("div", { class: "btn-row" },
          i > 0 ? h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: move(-1) }, t("editor.forms.moveUp")) : null,
          i < q.rows.length - 1 ? h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: move(1) }, t("editor.forms.moveDown")) : null,
          q.rows.length > 1 ? h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { q.rows.splice(i, 1); commit(); redraw(`${base}-addrow`); } }, t("editor.forms.remove")) : null));
    }));
    const add = h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-addrow` }, t("editor.forms.addRow"));
    add.addEventListener("click", () => { q.rows.push({ id: uid("r"), label: t("editor.forms.newRow", { n: String(q.rows.length + 1) }), help: "" }); commit(); redraw(`${base}-row-${q.rows.length - 1}-l`); });
    return h("fieldset", { class: "rows-fieldset" }, h("legend", {}, t("editor.forms.rows")), h("p", { class: "help" }, t("editor.forms.rowsHelp")), list, add);
  }

  function questionEditor(section, q, qi) {
    const base = `la-${section.id}-${q.id}`;
    const parts = [];
    const type = h("select", { id: `${base}-type` }, ADDABLE.map((x) => h("option", { value: x, selected: x === q.type }, t(`editor.forms.type.${x}`))));
    type.addEventListener("change", () => {
      q.type = type.value;
      if (q.type === "short" && !q.max) q.max = 200;
      if (q.type === "long") { delete q.format; delete q.length; q.max = Math.max(q.max || 0, 1000); }
      if (["choice", "select", "checkboxes", "matrix"].includes(q.type) && !q.options) q.options = [1, 2].map((n) => t("editor.forms.newOption", { n: String(n) }));
      if (q.type === "matrix" && !q.rows) q.rows = [{ id: uid("r"), label: t("editor.forms.newRow", { n: "1" }), help: "" }];
      if (q.type === "file" && !q.accept) q.accept = "pdf";
      if (q.type === "confirm") q.required = true;
      commit(); redraw(`${base}-type`);
    });
    parts.push(field(`${base}-type`, t("editor.forms.questionType"), type));
    parts.push(text(`${base}-label`, t("editor.forms.label"), q.label, (v) => { q.label = v; }, { multiline: (q.label || "").length > 80, rows: 2, max: 600 }));
    parts.push(text(`${base}-help`, t("editor.forms.questionHelp"), q.help, (v) => { q.help = v; }, { multiline: true, rows: 3, max: 3000 }));
    const req = h("input", { type: "checkbox", id: `${base}-req`, checked: !!q.required });
    req.addEventListener("change", () => { q.required = req.checked; commit(); });
    parts.push(h("label", { class: "check field", for: req.id }, req, h("span", {}, t("editor.forms.required"))));
    if (["choice", "select", "checkboxes", "matrix"].includes(q.type)) {
      const opts = h("textarea", { id: `${base}-opts`, rows: Math.min(8, (q.options || []).length + 1) });
      opts.value = (q.options || []).join("\n");
      opts.addEventListener("input", () => { q.options = opts.value.split("\n").map((s) => s.trim()).filter(Boolean); commit(); });
      parts.push(field(`${base}-opts`, t("editor.forms.options"), opts));
    }
    if (q.type === "matrix") parts.push(rowsEditor(q, base));
    if (q.type === "short" || q.type === "long") {
      const max = h("input", { type: "number", id: `${base}-max`, min: 1, max: 5000, value: q.max || "" });
      max.addEventListener("input", () => { const n = Number(max.value); if (Number.isInteger(n) && n > 0) q.max = n; else delete q.max; commit(); });
      parts.push(field(`${base}-max`, t("editor.forms.max"), max));
    }
    if (q.type === "file") {
      const acc = h("select", { id: `${base}-acc` }, ["image", "pdf", "image_or_pdf"].map((a) => h("option", { value: a, selected: q.accept === a }, t(`editor.forms.accept.${a}`))));
      acc.addEventListener("change", () => { q.accept = acc.value; commit(); });
      parts.push(field(`${base}-acc`, t("editor.forms.accept"), acc));
    }
    const qs = section.questions;
    const move = (d) => () => { const j = qi + d; [qs[qi], qs[j]] = [qs[j], qs[qi]]; commit(); open.add(`${section.id}.${q.id}`); redraw(`${base}-${d < 0 ? "up" : "down"}`); };
    parts.push(h("div", { class: "btn-row" },
      qi > 0 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-up`, onclick: move(-1) }, t("editor.forms.moveUp")) : null,
      qi < qs.length - 1 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-down`, onclick: move(1) }, t("editor.forms.moveDown")) : null,
      h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { qs.splice(qi, 1); commit(); redraw(`la-${section.id}-add`); } }, t("editor.forms.remove"))));
    const summary = [h("span", { class: "fold-title", "data-data": "" }, (q.label || "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")), " ",
      h("span", { class: "badge" }, t(`editor.forms.type.${q.type}`)), q.required ? [" ", h("span", { class: "badge badge-primary" }, t("editor.forms.required"))] : null];
    return folded(`${section.id}.${q.id}`, summary, ...parts);
  }

  function sectionEditor(s, si) {
    const base = `la-${s.id}`;
    const addType = h("select", { id: `${base}-addtype` }, ADDABLE.map((x) => h("option", { value: x }, t(`editor.forms.type.${x}`))));
    const add = h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-add` }, t("editor.forms.addQuestion"));
    add.addEventListener("click", () => {
      const q = newQuestion(addType.value);
      s.questions.push(q);
      open.add(`${s.id}.${q.id}`);
      commit();
      redraw(`${base}-${q.id}-label`);
    });
    const move = (d) => () => { const j = si + d; [def.sections[si], def.sections[j]] = [def.sections[j], def.sections[si]]; commit(); redraw(`${base}-${d < 0 ? "sup" : "sdown"}`); };
    return folded(`section.${s.id}`, h("span", { "data-data": "" }, s.heading || t("editor.forms.section", { n: String(si + 1) })),
      text(`${base}-heading`, t("editor.forms.sectionHeading"), s.heading, (v) => { s.heading = v; }, { max: 160 }),
      text(`${base}-text`, t("editor.forms.sectionText"), s.text, (v) => { s.text = v; }, { multiline: true, rows: 3, max: 3000 }),
      h("div", { class: "fold-list" }, (s.questions || []).map((q, qi) => questionEditor(s, q, qi))),
      h("div", { class: "btn-row add-row" }, field(`${base}-addtype`, t("editor.forms.questionType"), addType), add),
      h("div", { class: "btn-row" },
        si > 0 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-sup`, onclick: move(-1) }, t("editor.forms.moveUp")) : null,
        si < def.sections.length - 1 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-sdown`, onclick: move(1) }, t("editor.forms.moveDown")) : null,
        h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { def.sections.splice(si, 1); commit(); redraw("la-addsection"); } }, t("editor.forms.removeSection"))));
  }

  function stagesEditor() {
    const parts = LEADERSHIP_STAGES.map((s) => {
      const st = def.stages[s.key];
      const label = h("input", { type: "text", id: `la-stage-${s.key}-label`, maxlength: 80, value: st.label });
      label.addEventListener("input", () => { st.label = label.value; });
      const message = h("textarea", { id: `la-stage-${s.key}-message`, rows: 2, maxlength: 1000 });
      message.value = st.message || "";
      message.addEventListener("input", () => { st.message = message.value; });
      return h("div", { class: "card card-quiet" }, h("strong", {}, st.label || s.label),
        field(`la-stage-${s.key}-label`, t("ops.advancement.stageLabel"), label),
        field(`la-stage-${s.key}-message`, t("ops.advancement.stageMessage"), message));
    });
    return folded("stages", t("ops.advancement.stages"), ...parts);
  }

  function templateCard() {
    const rec = h("input", { type: "checkbox", id: "la-recommendations", checked: !!def.recommendations });
    rec.addEventListener("change", () => { def.recommendations = rec.checked; commit(); });
    const materials = h("fieldset", { class: "field" }, h("legend", {}, t("ops.advancement.materials")),
      LEADERSHIP_MATERIALS.map((m) => {
        const sel = h("select", { id: `la-material-${m.id}` }, ["required", "optional", "off"].map((st) =>
          h("option", { value: st, selected: def.materials[m.id] === st }, t(`ops.advancement.material.${st}`))));
        sel.addEventListener("change", () => { def.materials[m.id] = sel.value; commit(); });
        return field(`la-material-${m.id}`, t(`ops.advancement.material.${m.id}`), sel);
      }));
    const publishOut = h("div", { "aria-live": "polite" });
    const publish = h("button", { type: "button", class: "btn btn-primary btn-push" }, t("ops.advancement.publish"));
    publish.addEventListener("click", async () => {
      if (drawProblems().length) { publishOut.replaceChildren(notice(t("ops.advancement.problems"), "error")); return; }
      publish.disabled = true;
      try {
        const r = await call("advancement.templates.publish", { position, def: clone(def) });
        publishedVersion = r.version; isPublished = true;
        positions[position].def = clone(def);
        positions[position].version = r.version;
        positions[position].published = true;
        publishOut.replaceChildren(notice(t("ops.advancement.published", { n: String(r.version) })));
        draw();
      } catch (e) { showError(e, publishOut); }
      publish.disabled = false;
    });
    const addSection = h("button", { type: "button", class: "btn btn-secondary", id: "la-addsection" }, t("editor.forms.addSection"));
    addSection.addEventListener("click", () => {
      const s = { id: uid("s"), heading: t("editor.forms.newSection"), text: "", questions: [] };
      def.sections.push(s);
      open.add(`section.${s.id}`);
      commit();
      redraw(`la-${s.id}-heading`);
    });
    return folded("template", t("ops.advancement.template.heading"),
      text("la-cycle", t("ops.advancement.cycle"), def.cycle, (v) => { def.cycle = v; }, { max: 60 }),
      text("la-title", t("ops.advancement.title"), def.title, (v) => { def.title = v; }, { max: 120 }),
      text("la-description", t("ops.advancement.description"), def.description, (v) => { def.description = v; }, { multiline: true, rows: 4, max: 4000 }),
      text("la-instructions", t("ops.advancement.instructions"), def.instructions, (v) => { def.instructions = v; }, { multiline: true, rows: 4, max: 4000 }),
      text("la-confirmation", t("ops.advancement.confirmation"), def.confirmation, (v) => { def.confirmation = v; }, { multiline: true, rows: 3, max: 2000 }),
      h("label", { class: "check field", for: "la-recommendations" }, rec, h("span", {}, t("ops.advancement.recommendations"))),
      materials, stagesEditor(),
      h("div", { class: "fold-list" }, def.sections.map(sectionEditor)),
      h("div", { class: "btn-row" }, addSection, publish), publishOut);
  }

  function previewCard() {
    const holder = h("div", { class: "forms-preview" });
    const d = folded("preview", t("editor.forms.preview"), holder);
    const button = (cls, label, onclick) => h("button", { type: "button", class: `btn ${cls}`, onclick }, label);
    const build = () => {
      const formDef = applicantFormDef(def);
      pv.form = createForm(formDef, { idPrefix: "apv", answers: pv.form ? pv.form.values() : {} });
      pv.step = Math.min(pv.step, Math.max(0, pv.form.sections.length - 1));
      return formDef;
    };
    const go = (i) => { pv.step = i; pv.sent = false; show(true); };
    const put = (...nodes) => clear(holder).append(...nodes.filter(Boolean));
    const show = (focus = false) => {
      const formDef = applicantFormDef(def);
      const f = pv.form;
      const note = h("p", { class: "small muted" }, t("editor.forms.previewNote"));
      let top;
      if (pv.sent) {
        const sheet = doneSheet({ heading: t("forms.sent"), level: 3, done: formDef.done },
          h("p", {}, button("btn-secondary", t("editor.forms.previewAgain"), () => go(pv.step))));
        put(note, sheet);
        top = sheet.querySelector("h3");
      } else if (f && f.sections.length) {
        const last = pv.step === f.sections.length - 1;
        top = stepHeading(f.sections, pv.step, { level: 4, id: "apv-step-heading" });
        put(note,
          formSheet({ title: formDef.title, level: 3, intro: pv.step === 0 ? formDef.intro : "" },
            formSteps(f.sections, pv.step, { onPick: go, all: true }),
            h("div", { class: "form-sheet-form" }, sheetBody(top, f.sections[pv.step].node),
              sheetFoot(pv.step > 0 ? button("btn-secondary", t("apply.back"), () => go(pv.step - 1)) : null,
                last ? button("btn-accent", t("apply.submit"), () => { pv.sent = true; show(true); }) : button("btn-primary", t("apply.next"), () => go(pv.step + 1))))));
      }
      if (focus && top) { holder.scrollIntoView({ block: "start" }); top.focus({ preventScroll: true }); }
    };
    pv.refresh = () => { const dEl = document.getElementById("fold-la-preview"); if (dEl && dEl.open) { build(); show(); } };
    d.addEventListener("toggle", () => { if (d.open) pv.refresh(); });
    return d;
  }

  let lineEl = null;
  function draw() {
    clear(body);
    // The published-state line stands in the picker card (the form it reports on is chosen
    // there), not flat between that card and the folds (containers rest, 4 December 2026);
    // a redraw replaces the line where it stands. With no host it keeps its old place.
    const line = publishedLine();
    if (lineHost) { if (lineEl) lineEl.replaceWith(line); else lineHost.appendChild(line); lineEl = line; }
    else body.append(line);
    body.append(lifecycleCard(), templateCard(), previewCard());
  }

  draw();
  drawProblems();
  return h("div", { "aria-live": "polite" }, problems, body);
}
