import { loadingState } from "./loading.js";
/* Draws one form (site/shared/forms.mjs) and keeps its answers: the application on /apply/, an
 * onboarding form on /join/ or in Portal › My forms, and the preview in the forms editor.
 *
 * The form's own words (its questions, help and choices) are the form definition, edited in Portal ›
 * Website & email › Forms, so they are marked [data-data]; the wording every form shares ("Optional",
 * the file notes, error messages) comes from the registry. The check here is the same one the server
 * runs (validateAnswers), so a person sees a problem before sending; the server's check is the one that
 * counts.
 *
 * Uploads go up one at a time as soon as a file is chosen (opts.upload); the answer is the file's id.
 * Large pictures are made smaller here first (a phone photo is often 4–8 MB), as JPEG at 1600 pixels. */

import { h, clear } from "./dom.js";
import { t, errorText } from "./content.js";
import { toHtml } from "/shared/markup.mjs";
import { allQuestions, validateAnswers, FILE_ACCEPT, FILE_MAX_BYTES, sessionWhen } from "/shared/forms.mjs";

const AUTOCOMPLETE = { name: "name", email: "email", phone: "tel" };
const SHRINK_OVER_BYTES = 1.5 * 1024 * 1024;
const SHRINK_TO_PX = 1600;

const inline = (s) => toHtml(String(s || ""), {}, { inlineOnly: true });
const block = (s) => toHtml(String(s || ""), {});

/* opts: answers, files [{id,name,mime,size,question}], sessions, notRequired ["rrr"...], idPrefix,
 *       emailDomains, upload(q, {name, dataBase64}) → file, onChange(), readOnly */
export function createForm(def, opts = {}) {
  const prefix = opts.idPrefix || "f";
  const values = { ...(opts.answers || {}) };
  const fileMeta = new Map((opts.files || []).map((f) => [f.id, f]));
  const notRequired = new Set(opts.notRequired || []);
  const sessions = opts.sessions || [];
  const errorNodes = new Map();      // question id → error element
  const controls = new Map();        // question id → first focusable control
  const wrappers = new Map();        // question id → the question's element
  const uploads = new Map();         // question id → the newest upload still on its way
  const changed = () => { if (opts.onChange) opts.onChange(); };
  const set = (id, v) => { if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) delete values[id]; else values[id] = v; changed(); };

  /* A session question with no sessions on offer is not required: there is nothing to choose, and
   * validateAnswers (the check below, and the server's) reads it the same way. */
  const isRequired = (q) => !!q.required && !(q.satisfies && notRequired.has(q.satisfies)) && !(q.type === "session" && !sessions.length);
  const qid = (q) => `${prefix}-${q.id}`;

  /* A required question has a red asterisk after its words. Its control tells a screen reader it is
   * required; a group of choices can't, so its legend carries the word in hidden text. */
  const reqMark = (legend) => [" ", h("span", { class: "req", "aria-hidden": "true" }, "*"),
    legend ? h("span", { class: "visually-hidden" }, " ", t("forms.required")) : null];
  function head(q, { legend = false } = {}) {
    const tag = legend ? "legend" : "label";
    const attrs = legend ? { class: "q-label" } : { class: "q-label", for: qid(q) };
    const label = h(tag, attrs, h("span", { "data-data": "", html: inline(q.label) }),
      isRequired(q) ? reqMark(legend) : h("span", { class: "q-optional" }, " ", t("forms.optional")));
    return label;
  }
  function help(q) {
    const parts = [];
    if (q.image && q.image.src) parts.push(h("img", { class: "q-image", src: q.image.src, alt: q.image.alt || "", "data-data": "" }));
    if (q.help) parts.push(h("div", { class: "help q-help", id: `${qid(q)}-help`, "data-data": "", html: block(q.help) }));
    if (q.satisfies && notRequired.has(q.satisfies)) parts.push(h("p", { class: "help" }, t("forms.file.notRequired")));
    return parts;
  }
  function errorSlot(q) {
    const el = h("p", { class: "field-error", id: `${qid(q)}-err`, hidden: true });
    errorNodes.set(q.id, el);
    return el;
  }
  const described = (q) => [q.help ? `${qid(q)}-help` : "", `${qid(q)}-err`].filter(Boolean).join(" ");

  /* ---------- one question ---------- */

  function shortOrLong(q) {
    const long = q.type === "long";
    const max = q.max || (long ? 3000 : 200);
    const type = q.format === "email" ? "email" : q.format === "phone" ? "tel" : "text";
    const ctl = long
      ? h("textarea", { id: qid(q), rows: 5, maxlength: max, "aria-describedby": described(q), required: isRequired(q) || undefined })
      : h("input", { id: qid(q), type, maxlength: q.format === "digits" ? max + 8 : max, "aria-describedby": described(q), required: isRequired(q) || undefined,
        autocomplete: AUTOCOMPLETE[q.bind] || (q.format === "email" ? "email" : "off"), inputmode: q.format === "digits" ? "numeric" : undefined,
        spellcheck: q.format === "email" || q.format === "digits" ? "false" : undefined });
    ctl.value = values[q.id] === undefined ? "" : String(values[q.id]);
    const counter = long ? h("span", { class: "help counter", hidden: true }) : null;
    const count = () => {
      if (!counter) return;
      const n = ctl.value.length;
      counter.hidden = n < max * 0.8;
      counter.textContent = t("forms.counter", { count: n.toLocaleString("en-US"), max: max.toLocaleString("en-US") });
    };
    ctl.addEventListener("input", () => { set(q.id, ctl.value); count(); });
    count();
    controls.set(q.id, ctl);
    return h("div", { class: "field q" }, head(q), ...help(q), ctl, counter, errorSlot(q));
  }

  function choiceList(q, kind) {
    const multi = kind === "checkbox";
    const chosen = multi ? new Set(Array.isArray(values[q.id]) ? values[q.id] : []) : null;
    const items = (q.options || []).map((o, i) => {
      const id = `${qid(q)}-${i}`;
      const input = h("input", { type: kind, id, name: qid(q), value: o, checked: multi ? chosen.has(o) : values[q.id] === o });
      input.addEventListener("change", () => {
        if (multi) { if (input.checked) chosen.add(o); else chosen.delete(o); set(q.id, (q.options || []).filter((x) => chosen.has(x))); }
        else set(q.id, o);
      });
      if (i === 0) controls.set(q.id, input);
      return h("label", { class: "check q-option", for: id }, input, h("span", { "data-data": "" }, o));
    });
    return h("fieldset", { class: "field q", "aria-describedby": described(q) }, head(q, { legend: true }), ...help(q), h("div", { class: "q-options" }, items), errorSlot(q));
  }

  function select(q) {
    const ctl = h("select", { id: qid(q), "aria-describedby": described(q), required: isRequired(q) || undefined },
      h("option", { value: "" }, t("forms.select.placeholder")),
      (q.options || []).map((o) => h("option", { value: o, selected: values[q.id] === o }, o)));
    ctl.addEventListener("change", () => set(q.id, ctl.value));
    controls.set(q.id, ctl);
    return h("div", { class: "field q" }, head(q), ...help(q), ctl, errorSlot(q));
  }

  function confirm(q) {
    const input = h("input", { type: "checkbox", id: qid(q), checked: values[q.id] === true, "aria-describedby": described(q), required: isRequired(q) || undefined });
    input.addEventListener("change", () => set(q.id, input.checked ? true : undefined));
    controls.set(q.id, input);
    // The help (what is being agreed to) comes first, so the box is ticked after reading it.
    return h("div", { class: "field q q-confirm" }, ...help(q),
      h("label", { class: "check", for: qid(q) }, input, h("span", {}, h("span", { "data-data": "", html: inline(q.label) }),
        isRequired(q) ? reqMark(false) : h("span", { class: "q-optional" }, " ", t("forms.optional")))), errorSlot(q));
  }

  /* A grid: one small group of choices per row. On a wide screen the choices sit beside the row's
   * name; on a phone they stack under it. Each row is its own group, so a screen reader hears
   * "Alcohol, Very Comfortable, radio button, 1 of 3". */
  function matrix(q) {
    const cur = { ...(values[q.id] && typeof values[q.id] === "object" ? values[q.id] : {}) };
    const rowErrors = new Map();
    const rows = (q.rows || []).map((r) => {
      const name = `${qid(q)}-${r.id}`;
      const err = h("p", { class: "field-error", id: `${name}-err`, hidden: true });
      rowErrors.set(r.id, err);
      const choices = (q.options || []).map((o, i) => {
        const id = `${name}-${i}`;
        const input = h("input", { type: "radio", id, name, value: o, checked: cur[r.id] === o });
        input.addEventListener("change", () => { cur[r.id] = o; set(q.id, { ...cur }); err.hidden = true; });
        return h("label", { class: "pill-choice", for: id }, input, h("span", { "data-data": "" }, o));
      });
      const fs = h("fieldset", { class: "matrix-row", id: `${name}-row`, "aria-describedby": `${name}-err` },
        h("legend", { class: "matrix-label" }, h("span", { "data-data": "" }, r.label)),
        r.help ? h("div", { class: "help", "data-data": "", html: block(r.help) }) : null,
        h("div", { class: "pill-row" }, choices), err);
      return fs;
    });
    const first = rows[0] && rows[0].querySelector("input");
    if (first) controls.set(q.id, first);
    const el = h("fieldset", { class: "field q q-matrix", "aria-describedby": described(q) }, head(q, { legend: true }), ...help(q), h("div", { class: "matrix" }, rows), errorSlot(q));
    el._rowErrors = rowErrors;
    return el;
  }

  function session(q) {
    if (!sessions.length) {
      return h("fieldset", { class: "field q" }, head(q, { legend: true }), ...help(q), h("p", { class: "alert alert-info" }, t("forms.session.none")), errorSlot(q));
    }
    const items = sessions.map((e, i) => {
      const id = `${qid(q)}-${i}`;
      const input = h("input", { type: "radio", id, name: qid(q), value: e.id, checked: values[q.id] === e.id });
      input.addEventListener("change", () => set(q.id, e.id));
      if (i === 0) controls.set(q.id, input);
      return h("label", { class: "session-choice", for: id }, input,
        h("span", { class: "session-text" },
          h("strong", { "data-data": "" }, e.name),
          h("span", { class: "session-when", "data-data": "" }, sessionWhen(e)),
          e.location ? h("span", { class: "session-where" }, t("forms.session.where", { where: e.location })) : null));
    });
    return h("fieldset", { class: "field q", "aria-describedby": described(q) }, head(q, { legend: true }), ...help(q), h("div", { class: "session-list" }, items), errorSlot(q));
  }

  function file(q) {
    const accept = (FILE_ACCEPT[q.accept] || []).join(",");
    const input = h("input", { type: "file", id: qid(q), accept, class: "visually-hidden", "aria-describedby": `${qid(q)}-accept ${described(q)}`,
      "aria-required": isRequired(q) ? "true" : undefined });
    const status = h("p", { class: "file-status", "aria-live": "polite" });
    const pick = h("label", { class: "btn btn-secondary file-pick", for: qid(q) }, t("forms.file.choose"));
    const showState = () => {
      const f = values[q.id] && fileMeta.get(values[q.id]);
      clear(status);
      pick.textContent = f ? t("forms.file.replace") : t("forms.file.choose");
      if (!f) return;
      status.append(h("span", { "aria-hidden": "true" }, "✓ "), f.fresh ? t("forms.file.uploaded", { name: f.name }) : t("forms.file.kept", { name: f.name }));
    };
    /* The input stays enabled while a file goes up, so the focus stays on it; a file chosen while another is on
     * its way replaces it, and only the newest one's answer counts (`seq`). Each upload settles to its outcome,
     * { question, code? }, or null once a newer one has replaced it; `settled()` waits for them. */
    let seq = 0;
    input.addEventListener("change", () => {
      const chosen = input.files && input.files[0];
      input.value = "";
      if (!chosen || !opts.upload) return;
      const mine = ++seq;
      const err = errorNodes.get(q.id);
      err.hidden = true;
      clear(status).append(loadingState(t("forms.file.uploading", { name: chosen.name }), "span"));
      const job = (async () => {
        try {
          const ready = await prepareFile(chosen, q.accept);
          const out = await opts.upload(q, ready);
          if (mine !== seq) return null;
          fileMeta.set(out.id, { ...out, question: q.id, fresh: true });
          set(q.id, out.id);
          showState();
          return { question: q.id };
        } catch (e) {
          if (mine !== seq) return null;
          const code = (e && e.code) || "form.file";
          showState();
          showError(q.id, errorText(code));
          return { question: q.id, code };
        }
      })();
      uploads.set(q.id, job);
      job.finally(() => { if (uploads.get(q.id) === job) uploads.delete(q.id); });
    });
    controls.set(q.id, pick);
    showState();
    return h("div", { class: "field q q-file" }, head(q), ...help(q),
      h("p", { class: "help", id: `${qid(q)}-accept` }, t(`forms.file.accept.${q.accept}`)),
      h("div", { class: "file-row" }, input, pick, status), errorSlot(q));
  }

  function question(q) {
    let el;
    if (q.type === "short" || q.type === "long") el = shortOrLong(q);
    else if (q.type === "choice") el = choiceList(q, "radio");
    else if (q.type === "checkboxes") el = choiceList(q, "checkbox");
    else if (q.type === "select") el = select(q);
    else if (q.type === "confirm") el = confirm(q);
    else if (q.type === "matrix") el = matrix(q);
    else if (q.type === "session") el = session(q);
    else if (q.type === "file") el = file(q);
    else return null;
    el.id = el.id || `${qid(q)}-q`;
    wrappers.set(q.id, el);
    return el;
  }

  // A part of the form with a required question starts by saying what the asterisk means.
  const reqNote = () => h("p", { class: "req-note" }, h("span", { class: "req", "aria-hidden": "true" }, "*"), " ", t("forms.requiredNote"));
  const sections = (def.sections || []).map((s) => {
    const qs = (s.questions || []).map(question).filter(Boolean);
    const node = h("div", { class: "form-section" },
      s.text ? h("div", { class: "section-text", "data-data": "", html: block(s.text) }) : null,
      (s.questions || []).some((q) => isRequired(q) && q.type !== "confirm") ? reqNote() : null, qs);
    return { id: s.id, heading: s.heading || "", node, questionIds: (s.questions || []).map((q) => q.id) };
  });

  /* ---------- checking and showing problems ---------- */

  function showError(questionId, message) {
    const el = errorNodes.get(questionId);
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    const c = controls.get(questionId);
    if (c && c.tagName !== "LABEL") c.setAttribute("aria-invalid", "true");
  }

  function clearErrors() {
    for (const el of errorNodes.values()) { el.hidden = true; el.textContent = ""; }
    for (const c of controls.values()) c.removeAttribute("aria-invalid");
    for (const w of wrappers.values()) if (w._rowErrors) for (const e of w._rowErrors.values()) { e.hidden = true; e.textContent = ""; }
  }

  /* errors: [{question, row?, code}] → shown on their questions. Returns them in page order. */
  function showErrors(errors) {
    clearErrors();
    const order = allQuestions(def).map((q) => q.id);
    const list = [...errors].sort((a, b) => order.indexOf(a.question) - order.indexOf(b.question));
    const byQuestion = new Map();
    for (const e of list) {
      const w = wrappers.get(e.question);
      if (e.row && w && w._rowErrors && w._rowErrors.get(e.row)) {
        const re = w._rowErrors.get(e.row);
        re.textContent = errorText(e.code);
        re.hidden = false;
      }
      if (!byQuestion.has(e.question)) byQuestion.set(e.question, e);
    }
    for (const [id, e] of byQuestion) showError(id, errorText(e.code));
    return [...byQuestion.values()];
  }

  /* A list of the problems, each a link to its question, for the top of the page or step. */
  /* A problem with a question this page doesn't have (the server's form has changed) is listed as plain words. */
  function errorSummary(errors, { lead = t("forms.errors.summary") } = {}) {
    const q = new Map(allQuestions(def).map((x) => [x.id, x]));
    const items = errors.map((e) => {
      if (!wrappers.has(e.question)) return h("li", {}, errorText(e.code));
      const target = e.row ? `${qid(q.get(e.question))}-${e.row}-row` : wrappers.get(e.question).id;
      const label = (q.get(e.question) || {}).label || "";
      const a = h("a", { href: `#${target}` }, h("span", { "data-data": "" }, label.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")), ": ", errorText(e.code));
      a.addEventListener("click", (ev) => { ev.preventDefault(); focusQuestion(e.question); });
      return h("li", {}, a);
    });
    return h("div", { class: "alert alert-error error-summary", role: "alert", tabindex: "-1" }, h("p", {}, lead), items.length ? h("ul", {}, items) : null);
  }

  function focusQuestion(id) {
    const w = wrappers.get(id);
    if (w) w.scrollIntoView({ block: "center" });
    const c = controls.get(id);
    if (c) c.focus({ preventScroll: true });
  }

  /* The same check the server runs, limited to some questions (one step of the application). */
  function check(questionIds = null, ctx = {}) {
    const files = Object.fromEntries([...fileMeta.values()].map((f) => [f.id, { mime: f.mime, question: f.question }]));
    const relaxed = notRequired.size ? { ...def, sections: (def.sections || []).map((s) => ({ ...s, questions: (s.questions || []).map((x) => (x.satisfies && notRequired.has(x.satisfies) ? { ...x, required: false } : x)) })) } : def;
    const { errors } = validateAnswers(relaxed, values, { sessions: sessions.map((e) => e.id), emailDomains: opts.emailDomains || [], files, ...ctx });
    return questionIds ? errors.filter((e) => questionIds.includes(e.question)) : errors;
  }

  /* Waits for every file still going up, including one chosen meanwhile; returns the ones that failed. */
  async function settled() {
    const failed = new Map();
    while (uploads.size) {
      for (const r of await Promise.all([...uploads.values()])) {
        if (r && r.code) failed.set(r.question, r); else if (r) failed.delete(r.question);
      }
    }
    return [...failed.values()];
  }

  return { sections, values: () => ({ ...values }), files: () => [...fileMeta.values()], check, showErrors, clearErrors, errorSummary, focusQuestion, settled,
    sectionOf: (qId) => sections.findIndex((s) => s.questionIds.includes(qId)) };
}

/* ---------- getting a chosen file ready to send ---------- */

async function prepareFile(file, accept) {
  const allowed = FILE_ACCEPT[accept] || [];
  let blob = file;
  let name = file.name || "file";
  const isPicture = /^image\/(png|jpeg|webp)$/.test(file.type);
  if (isPicture && allowed.includes("image/jpeg") && (file.size > SHRINK_OVER_BYTES || (await tooWide(file)))) {
    const smaller = await shrink(file).catch(() => null);
    if (smaller) { blob = smaller; name = name.replace(/\.[a-z0-9]+$/i, "") + ".jpg"; }
  }
  if (blob.size > FILE_MAX_BYTES) { const e = new Error("too large"); e.code = "form.file_too_large"; throw e; }
  if (blob.type && !allowed.includes(blob.type)) { const e = new Error("type"); e.code = "form.file_type"; throw e; }
  return { name, dataBase64: await base64(blob) };
}

async function tooWide(file) {
  try { const b = await createImageBitmap(file); const w = Math.max(b.width, b.height); b.close(); return w > SHRINK_TO_PX * 1.5; }
  catch { return false; }
}

/* createImageBitmap reads the file without a URL, so the page's content policy needs no blob: images. */
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, SHRINK_TO_PX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", 0.85));
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
