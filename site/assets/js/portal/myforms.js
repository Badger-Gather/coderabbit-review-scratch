/* Portal screens: My forms (#/myforms). A signed-in trainee's or supporter's onboarding forms for this
 * program year — the same forms an applicant fills in on /join/, drawn by the same renderer. A form can
 * be sent again (Coverage & Comfort changes over a year); the newest answers count. */

import { call } from "../lib/api.js";
import { toHtml } from "/shared/markup.mjs";
import { createForm } from "../lib/form-render.js";
import { formSheet, formParts, sheetBody, sheetFoot, sendForm, arriveIn } from "../lib/form-flow.js";
import { h, t, md, page, whenShort, when, announce, showError } from "./ui.js";

async function renderList() {
  const r = await call("myforms.list");
  const next = r.forms.find((f) => f.required && !f.done && !(f.where === "link" && f.link));
  const items = r.forms.map((f) => {
    const state = f.done ? t("myforms.done") : f.required ? t("myforms.todo") : t("myforms.notNeeded");
    const action = f.where === "link" && f.link
      ? h("a", { class: "btn btn-secondary btn-small", href: f.link, target: "_blank", rel: "noopener noreferrer" }, t("forms.openElsewhere"))
      // The next one to fill in is the screen's button; the rest are plain.
      : h("a", { class: `btn ${f === next ? "btn-primary btn-glow" : "btn-secondary"} btn-small`, href: `#/myforms/${f.key}` }, f.done ? t("myforms.again") : t("myforms.start"));
    return h("li", { class: "form-item" },
      h("span", { "aria-hidden": "true" }, f.done ? "✓" : "○"),
      h("span", { class: "form-item-title", "data-data": "" }, f.title),
      h("span", { class: "form-item-state" }, h("span", { class: ["badge", f.done ? "badge-ok" : f.required ? "badge-primary" : null].filter(Boolean).join(" ") },
        state, f.done && f.at ? ` · ${t("myforms.sentOn", { date: whenShort(f.at) })}` : "")),
      action);
  });
  const missing = (r.matching && r.matching.missing) || [];
  const prompt = missing.length ? h("div", { class: "alert alert-info matching-prompt" },
    h("p", { class: "matching-prompt-title" }, t("myforms.matching.title")),
    h("p", {}, t("myforms.matching.body")),
    h("ul", {}, missing.map((key) => {
      const f = r.forms.find((x) => x.key === key);
      return h("li", {}, h("a", { href: `#/myforms/${key}` }, f ? f.title : key));
    }))) : null;
  page(t("myforms.heading"), h("div", { html: md("myforms.help") }), ...(prompt ? [prompt] : []), h("ul", { class: "form-list" }, items));
}

async function renderForm(ctx, [key]) {
  const r = await call("myforms.form", { form: key });
  drawForm(ctx, key, r.form);
}

/* `kept`: the answers and files of the same form drawn before, when it changed while it was open. */
function drawForm(ctx, key, f, kept = null) {
  const def = f.def;
  const errorsEl = h("div", {});
  const fm = createForm(def, {
    answers: kept ? kept.answers : f.answers, files: kept ? mergeFiles(f.files, kept.files) : f.files, notRequired: f.notRequired, idPrefix: `my-${key}`,
    upload: async (q, file) => (await call("myforms.upload", { form: key, question: q.id, name: file.name, dataBase64: file.dataBase64 })).file,
  });
  const send = h("button", { type: "submit", class: "btn btn-primary" }, t("forms.submit"));
  const formEl = h("form", { novalidate: true, "aria-labelledby": "page-title" },
    sheetBody(f.lastSubmittedAt ? h("p", { class: "alert alert-info" }, t("forms.lastSent", { date: when(f.lastSubmittedAt) })) : null,
      errorsEl, formParts(fm.sections)),
    sheetFoot(send));
  sendForm(formEl, {
    form: f, fm, button: send, errorsEl,
    submit: (answers, commandId) => call("myforms.submit", { form: key, answers, commandId }),
    sent: (out) => {
      page(t("forms.sent"), out.done ? h("div", { class: "form-sheet is-done" }, h("div", { class: "form-sheet-body", "data-data": "", html: toHtml(out.done) })) : null,
        h("p", {}, h("a", { class: "btn btn-primary", href: "#/myforms" }, t("myforms.back"))));
      announce(t("forms.sent"));
      ctx.refreshMe().catch(() => {});
    },
    failed: (err) => showError(err, errorsEl),
    reload: async () => (await call("myforms.form", { form: key })).form,
    redraw: (fresh, keep) => drawForm(ctx, key, fresh, keep),
  });
  // The page's own heading is the form's title, so the sheet's head holds the introduction alone.
  page(def.title,
    h("p", {}, h("a", { href: "#/myforms" }, t("myforms.back"))),
    def.where === "link" && def.link
      ? [def.intro ? h("div", { "data-data": "", html: toHtml(def.intro) }) : null,
        h("p", {}, t("forms.elsewhere")),
        h("p", {}, h("a", { class: "btn btn-primary", href: def.link, target: "_blank", rel: "noopener noreferrer" }, t("forms.openElsewhere")))]
      : formSheet({ intro: def.intro }, formEl));
  arriveIn(formEl.querySelector(".form-sheet-body"));
  document.querySelector("#page-title").setAttribute("data-data", "");
  return { fm, errorsEl };
}

const mergeFiles = (theirs = [], ours = []) => [...new Map([...theirs, ...ours].map((x) => [x.id, x])).values()];

export const routes = [
  { pattern: /^\/myforms$/, render: renderList, caps: ["forms.own"] },
  { pattern: /^\/myforms\/([a-z_]+)$/, render: renderForm, caps: ["forms.own"] },
];

