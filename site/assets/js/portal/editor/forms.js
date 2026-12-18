/* Forms editor: the Student Supporter application and the onboarding forms (site/shared/forms.mjs),
 * and — for whoever may configure them — the two leadership applications (editor/leadership.js),
 * which sit in the same picker (the owner, 3 December 2026: one place to edit forms).
 *
 * One form at a time. "About this form" (title, introduction, thank-you text, where and when it opens),
 * then each section with its questions, each folded into one line until opened. Everything is plain
 * text with the same light formatting as website text. What a form COUNTS AS can't be changed here:
 * the application's name, email and training-session questions and the onboarding form's two uploads
 * can be reworded but not removed (validateFormDefinition says so before publishing, and so does the
 * server). Saving, checking and publishing are the shared toolbar's, like website text and emails.
 *
 * The preview is the form on the sheet an applicant fills in (lib/form-flow.js), with a fictional training
 * session: the application a step at a time, as on /apply/, and the onboarding forms whole, as on /join/.
 * It follows the form as it's edited. Next never checks the answers, and nothing is sent. */

import { DEFAULT_FORMS, FORM_KEYS, FORM_SPECS, REQUIRED_BINDS, SHORT_FORMATS, PROFILE_FIELDS, PROFILE_TYPES, validateFormDefinition, cleanFormDefinition } from "/shared/forms.mjs";
import { createForm } from "../../lib/form-render.js";
import { formSheet, formSteps, stepHeading, formParts, sheetBody, sheetFoot, doneSheet } from "../../lib/form-flow.js";
import { h, clear, t, md, field, confirmDialog } from "../ui.js";
import { clone, warningsPanel } from "./common.js";
import { LEADERSHIP_FORM_KEYS, leadershipPositionFor, renderLeadershipEditor } from "./leadership.js";

const GROUPS = [["short", "long"], ["choice", "select", "checkboxes"]];
const ADDABLE = ["short", "long", "choice", "select", "checkboxes", "confirm", "matrix", "file"];
const uid = (p) => `${p}_${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

function newQuestion(type, key) {
  const q = { id: uid("q"), type, label: t("editor.forms.newQuestion"), help: "", required: false };
  if (type === "short") q.max = 200;
  if (type === "long") q.max = 3000;
  if (["choice", "select", "checkboxes", "matrix"].includes(type)) q.options = [1, 2].map((n) => t("editor.forms.newOption", { n: String(n) }));
  if (type === "matrix") q.rows = [{ id: uid("r"), label: t("editor.forms.newRow", { n: "1" }), help: "" }];
  if (type === "confirm") q.required = true;
  if (type === "file") q.accept = "image_or_pdf";
  void key;
  return q;
}

/* A question the program depends on: reword it, never remove it (or make it optional). */
const lockedQ = (key, q) => !!q.satisfies || (REQUIRED_BINDS[key] || []).includes(q.bind);

export async function renderFormsEditor(session, params, navigate, ctx) {
  /* The picker, shared by both kinds of form: the forms this person may edit (none when the
   * forms session could not be loaded — a person who may configure the leadership applications
   * but not edit content), then the leadership applications, for whoever may configure them. */
  const canLeadership = !!(ctx && ctx.can("advancement.configure"));
  const pickerFor = (selected) => {
    const opts = [];
    if (session) for (const k of FORM_KEYS) opts.push(h("option", { value: k, selected: k === selected }, DEFAULT_FORMS[k].title));
    if (canLeadership) for (const k of LEADERSHIP_FORM_KEYS) opts.push(h("option", { value: k, selected: k === selected }, t(`ops.advancement.position.${leadershipPositionFor(k)}`)));
    const picker = h("select", { id: "fe-form" }, opts);
    picker.addEventListener("change", () => navigate(`/content?tab=forms&form=${picker.value}`));
    return picker;
  };
  /* A leadership application opens its own editor (editor/leadership.js): its lifecycle
   * settings and its template, published through the advancement actions as always — nothing
   * about how it is published changes for living here. With no forms session, a leadership
   * application is where this tab opens. */
  let laPosition = canLeadership ? leadershipPositionFor(params.get("form")) : null;
  if (!laPosition && !session && canLeadership) laPosition = "coordinator";
  if (laPosition) {
    const pickerCard = h("div", { class: "card card-quiet" }, field("fe-form", t("editor.forms.pick"), pickerFor(`leadership_${laPosition}`)), h("div", { class: "la-picker-help", html: md("ops.advancement.help") }));
    const editor = await renderLeadershipEditor(laPosition, pickerCard);
    if (editor) return h("div", {}, pickerCard, editor);
    // The read was refused after all: fall through to whatever forms this person may edit.
  }
  if (!session) return h("div", {},
    h("div", { class: "card card-quiet" }, field("fe-form", t("editor.forms.pick"), pickerFor(params.get("form")))),
    h("div", { class: "alert alert-error", role: "alert" }, h("p", {}, t("portal.setup.loadFailed"))));
  const key = FORM_KEYS.includes(params.get("form")) ? params.get("form") : FORM_KEYS[0];
  const spec = FORM_SPECS[key];
  const draftKey = `forms.${key}`;
  let def = clone(session.current(draftKey) || DEFAULT_FORMS[key]);
  /* A mark a question can't carry (a requirement mark on a question that isn't an
   * upload, say) is dropped on open, and its warnings stay in the problems area until
   * the next edit: the editor never holds a state publishing would refuse for a stray
   * mark's sake, and the person sees what was removed (the owner, 24 November 2026). */
  const opened = cleanFormDefinition(key, def);
  let pendingWarnings = opened.warnings;
  if (pendingWarnings.length) { def = opened.def; session.set(draftKey, clone(def)); }
  const open = new Set(["about"]);
  const body = h("div", { class: "forms-editor" });
  const problems = h("div", { "aria-live": "polite" });

  const pv = { step: 0, sent: false, form: null, refresh: () => {}, timer: 0 };   // the preview, kept across redraws
  const commit = () => { pendingWarnings = []; session.set(draftKey, clone(def)); drawProblems(); clearTimeout(pv.timer); pv.timer = setTimeout(() => pv.refresh(), 250); };
  const redraw = (focusId) => { draw(); if (focusId) { const el = document.getElementById(focusId); if (el) el.focus(); } };

  function drawProblems() {
    const list = validateFormDefinition(key, def);
    const warnings = pendingWarnings.length ? pendingWarnings : cleanFormDefinition(key, def).warnings;
    clear(problems);
    if (list.length) problems.appendChild(h("div", { class: "alert alert-error" }, h("p", {}, t("editor.forms.problems")),
      h("ul", { "data-tooling": "" }, list.map((p) => h("li", {}, p.message || p.detail)))));
    const w = warningsPanel(warnings);
    if (w) problems.appendChild(w);
  }

  const text = (id, label, value, onInput, { multiline = false, rows = 4, max } = {}) => {
    const c = multiline ? h("textarea", { id, rows, maxlength: max }) : h("input", { type: "text", id, maxlength: max });
    c.value = value || "";
    c.addEventListener("input", () => { onInput(c.value); commit(); });
    return field(id, label, c);
  };
  const folded = (id, summary, ...content) => {
    const d = h("details", { class: "card fold", id: `fold-${id}`, open: open.has(id) || undefined }, h("summary", {}, summary), ...content);
    d.addEventListener("toggle", () => { if (d.open) open.add(id); else open.delete(id); });
    return d;
  };

  function about() {
    const parts = [
      text("fe-title", t("editor.forms.title"), def.title, (v) => { def.title = v; }, { max: 120 }),
      text("fe-intro", t("editor.forms.intro"), def.intro, (v) => { def.intro = v; }, { multiline: true, rows: 6, max: 4000 }),
      text("fe-done", t("editor.forms.done"), def.done, (v) => { def.done = v; }, { multiline: true, rows: 3, max: 2000 }),
    ];
    if (spec.audience === "applicant") {
      const where = h("fieldset", {}, h("legend", {}, t("editor.forms.where")), ["spill", "link"].map((w) => {
        const r = h("input", { type: "radio", name: "fe-where", id: `fe-where-${w}`, value: w, checked: def.where === w });
        r.addEventListener("change", () => { def.where = w; if (w === "spill") def.link = ""; commit(); redraw(`fe-where-${w}`); });
        return h("label", { class: "check", for: r.id }, r, h("span", {}, t(`editor.forms.where.${w}`)));
      }));
      parts.push(where);
      if (def.where === "link") {
        const link = h("input", { type: "url", id: "fe-link", value: def.link || "", placeholder: "https://" });
        link.addEventListener("input", () => { def.link = link.value.trim(); commit(); });
        parts.push(field("fe-link", t("editor.forms.link"), link));
      }
      const opens = h("select", { id: "fe-opens" }, ["invited", "training"].map((o) => h("option", { value: o, selected: def.opens === o }, t(`editor.forms.opens.${o}`))));
      opens.addEventListener("change", () => { def.opens = opens.value; commit(); });
      parts.push(field("fe-opens", t("editor.forms.opens"), opens));
    }
    return folded("about", t("editor.forms.settings"), ...parts);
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
    const base = `fe-${section.id}-${q.id}`;
    const locked = lockedQ(key, q);
    const parts = [];
    if (locked) parts.push(h("p", { class: "alert alert-info small" }, t("editor.forms.locked")));
    const group = GROUPS.find((g) => g.includes(q.type));
    if (group && !q.bind) {
      const type = h("select", { id: `${base}-type` }, group.map((x) => h("option", { value: x, selected: x === q.type }, t(`editor.forms.type.${x}`))));
      type.addEventListener("change", () => {
        q.type = type.value;
        if (q.type !== "file") delete q.satisfies;   // a requirement mark lives on an upload question only; changing the type clears it
        if (q.type === "long") { delete q.format; delete q.length; q.max = Math.max(q.max || 0, 1000); }
        commit(); redraw(`${base}-type`);
      });
      parts.push(field(`${base}-type`, t("editor.forms.questionType"), type));
    }
    parts.push(text(`${base}-label`, t("editor.forms.label"), q.label, (v) => { q.label = v; }, { multiline: q.label.length > 80, rows: 2, max: 600 }));
    parts.push(text(`${base}-help`, t("editor.forms.questionHelp"), q.help, (v) => { q.help = v; }, { multiline: true, rows: 3, max: 3000 }));
    if (q.type !== "session") {
      const req = h("input", { type: "checkbox", id: `${base}-req`, checked: !!q.required, disabled: locked || undefined });
      req.addEventListener("change", () => { q.required = req.checked; commit(); });
      parts.push(h("label", { class: "check field", for: req.id }, req, h("span", {}, t("editor.forms.required"))));
    }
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
    if (q.type === "short" && !q.bind) {
      const fmt = h("select", { id: `${base}-fmt` }, SHORT_FORMATS.map((f) => h("option", { value: f, selected: (q.format || "text") === f }, t(`editor.forms.format.${f}`))));
      fmt.addEventListener("change", () => { if (fmt.value === "text") delete q.format; else q.format = fmt.value; if (q.format !== "digits") delete q.length; commit(); redraw(`${base}-fmt`); });
      parts.push(field(`${base}-fmt`, t("editor.forms.format"), fmt));
      if (q.format === "digits") {
        const len = h("input", { type: "number", id: `${base}-len`, min: 1, max: 40, value: q.length || "" });
        len.addEventListener("input", () => { const n = Number(len.value); if (Number.isInteger(n) && n > 0) q.length = n; else delete q.length; commit(); });
        parts.push(field(`${base}-len`, t("editor.forms.length"), len));
      }
    }
    if (q.type === "file") {
      const acc = h("select", { id: `${base}-acc` }, ["image", "pdf", "image_or_pdf"].map((a) => h("option", { value: a, selected: q.accept === a }, t(`editor.forms.accept.${a}`))));
      acc.addEventListener("change", () => { q.accept = acc.value; commit(); });
      parts.push(field(`${base}-acc`, t("editor.forms.accept"), acc));
    }
    // A one-answer question can start a field of the person's Connect profile (shared/forms.mjs › PROFILE_FIELDS).
    if (PROFILE_TYPES.includes(q.type) && !q.bind) {
      const prof = h("select", { id: `${base}-profile` },
        h("option", { value: "", selected: !q.profile }, t("editor.forms.profile.none")),
        PROFILE_FIELDS.map((f) => h("option", { value: f, selected: q.profile === f }, t(`editor.forms.profile.${f}`))));
      prof.addEventListener("change", () => { if (prof.value) q.profile = prof.value; else delete q.profile; commit(); redraw(`${base}-profile`); });
      parts.push(field(`${base}-profile`, t("editor.forms.profile"), prof, t("editor.forms.profileHelp")));
    }
    const qs = section.questions;
    const move = (d) => () => { const j = qi + d; [qs[qi], qs[j]] = [qs[j], qs[qi]]; commit(); open.add(`${section.id}.${q.id}`); redraw(`${base}-${d < 0 ? "up" : "down"}`); };
    parts.push(h("div", { class: "btn-row" },
      qi > 0 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-up`, onclick: move(-1) }, t("editor.forms.moveUp")) : null,
      qi < qs.length - 1 ? h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-down`, onclick: move(1) }, t("editor.forms.moveDown")) : null,
      locked || q.bind ? null : h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { qs.splice(qi, 1); commit(); redraw(`fe-${section.id}-add`); } }, t("editor.forms.remove"))));
    const summary = [h("span", { class: "fold-title", "data-data": "" }, q.label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")), " ",
      h("span", { class: "badge" }, t(`editor.forms.type.${q.type}`)), q.required ? [" ", h("span", { class: "badge badge-primary" }, t("editor.forms.required"))] : null,
      q.profile ? [" ", h("span", { class: "badge" }, t("editor.forms.profileBadge"))] : null];
    return folded(`${section.id}.${q.id}`, summary, ...parts);
  }

  function sectionEditor(s, si) {
    const base = `fe-${s.id}`;
    const hasLocked = (s.questions || []).some((q) => lockedQ(key, q) || q.bind);
    const addType = h("select", { id: `${base}-addtype` }, ADDABLE.filter((x) => x !== "file" || spec.audience === "applicant").map((x) => h("option", { value: x }, t(`editor.forms.type.${x}`))));
    const add = h("button", { type: "button", class: "btn btn-secondary btn-small", id: `${base}-add` }, t("editor.forms.addQuestion"));
    add.addEventListener("click", () => {
      const q = newQuestion(addType.value, key);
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
        hasLocked ? null : h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { def.sections.splice(si, 1); commit(); redraw("fe-addsection"); } }, t("editor.forms.removeSection"))));
  }

  function preview() {
    const holder = h("div", { class: "forms-preview" });
    const d = h("details", { class: "card fold", id: "fold-preview", open: open.has("preview") || undefined }, h("summary", {}, t("editor.forms.preview")), holder);
    const stepped = key === "application";
    const button = (cls, label, onclick) => h("button", { type: "button", class: `btn ${cls}`, onclick }, label);
    const build = () => {
      const today = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
      const sample = [{ id: "preview", name: "Student Supporter Training", date: today, endDate: today, start: "18:00", end: "20:00", location: "Fictional Hall, Room 100" }];
      pv.form = createForm(def, { sessions: sample, idPrefix: "pv", answers: pv.form ? pv.form.values() : {} });
      pv.step = Math.min(pv.step, Math.max(0, pv.form.sections.length - 1));
    };
    const go = (i) => { pv.step = i; pv.sent = false; show(true); };
    const put = (...nodes) => clear(holder).append(...nodes.filter(Boolean));   // append() writes a null out as "null"
    const show = (focus = false) => {
      const f = pv.form;
      const note = h("p", { class: "small muted" }, t("editor.forms.previewNote"));
      let top;
      if (pv.sent) {
        const sheet = doneSheet({ heading: stepped ? t("apply.done.heading") : t("forms.sent"), level: 3, done: def.done },
          h("p", {}, button("btn-secondary", t("editor.forms.previewAgain"), () => go(pv.step))));
        put(note, sheet);
        top = sheet.querySelector("h3");
      } else if (stepped && f.sections.length) {
        const last = pv.step === f.sections.length - 1;
        top = stepHeading(f.sections, pv.step, { level: 4, id: "pv-step-heading" });
        put(note,
          formSheet({ title: def.title, level: 3, intro: pv.step === 0 ? def.intro : "" },
            formSteps(f.sections, pv.step, { onPick: go, all: true }),
            h("div", { class: "form-sheet-form" }, sheetBody(top, f.sections[pv.step].node),
              sheetFoot(pv.step > 0 ? button("btn-secondary", t("apply.back"), () => go(pv.step - 1)) : null,
                last ? button("btn-accent", t("apply.submit"), () => { pv.sent = true; show(true); }) : button("btn-primary", t("apply.next"), () => go(pv.step + 1))))),
          pv.step === 0 ? h("p", { class: "small muted draft-note", html: md("apply.draftNote") }) : null);
      } else {
        put(note,
          formSheet({ title: def.title, level: 3, intro: def.intro },
            h("div", { class: "form-sheet-form" }, sheetBody(formParts(f.sections, 4)), sheetFoot(button("btn-primary", t("forms.submit"), () => { pv.sent = true; show(true); })))));
      }
      // As the real form does on a new step (apply.js): back to the top of the sheet, then the heading takes focus.
      if (focus && top) { holder.scrollIntoView({ block: "start" }); top.focus({ preventScroll: true }); }
    };
    pv.refresh = () => { if (d.open) { build(); show(); } };
    // A preview drawn open fires toggle too, so this draws it either way.
    d.addEventListener("toggle", () => { if (d.open) { open.add("preview"); pv.refresh(); } else open.delete("preview"); });
    return d;
  }

  function draw() {
    clear(body);
    const reset = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.forms.reset"));
    reset.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("editor.forms.reset"), body: () => t("editor.forms.resetConfirm", { form: DEFAULT_FORMS[key].title }), danger: true });
      if (!ok) return;
      def = clone(DEFAULT_FORMS[key]);
      pendingWarnings = [];
      session.set(draftKey, null);
      drawProblems();
      draw();
    });
    const addSection = h("button", { type: "button", class: "btn btn-secondary", id: "fe-addsection" }, t("editor.forms.addSection"));
    addSection.addEventListener("click", () => {
      const s = { id: uid("s"), heading: t("editor.forms.newSection"), text: "", questions: [] };
      def.sections.push(s);
      open.add(`section.${s.id}`);
      commit();
      redraw(`fe-${s.id}-heading`);
    });
    body.append(about(), ...def.sections.map(sectionEditor), h("div", { class: "btn-row" }, addSection, reset), preview());
  }

  drawProblems();
  draw();
  return h("div", {},
    h("div", { class: "card card-quiet" }, field("fe-form", t("editor.forms.pick"), pickerFor(key)), h("div", { html: md("editor.forms.help") }), h("p", { class: "small muted", html: md("editor.forms.versionNote") })),
    problems, body);
}
