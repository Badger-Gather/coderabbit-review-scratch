/* Practice library: scenarios and their immutable versions. Publishing makes a new version for
 * future sends; attempts already sent keep the version they were sent with. This is the one place
 * scenarios are edited; the email editor shows the scenario read-only beside the practice SPILL
 * email (editor/email.js). */

import { call } from "../../lib/api.js";
import { h, clear, t, md, field, notice, showError, when, confirmDialog, foldCard } from "../ui.js";

export function scenarioForm(prefix, init, onSubmit, submitLabel) {
  const title = h("input", { type: "text", id: `${prefix}-title`, value: init.title || "", maxlength: 120, required: true });
  const body = h("textarea", { id: `${prefix}-body`, class: "long-text", rows: 10, maxlength: 8000, required: true }, init.body || "");
  const intro = h("textarea", { id: `${prefix}-intro`, rows: 7, maxlength: 3000, required: true }, init.intro || "");
  const out = h("div", { "aria-live": "polite" });
  const btn = h("button", { type: "submit", class: "btn btn-primary" }, submitLabel);
  const form = h("form", { class: "stack", novalidate: true },
    field(`${prefix}-title`, t("editor.practice.title"), title, "", { required: true }),
    field(`${prefix}-body`, t("editor.practice.body"), body, t("editor.practice.fictionalHelp"), { required: true }),
    field(`${prefix}-intro`, t("editor.practice.intro"), intro, "", { required: true }),
    h("div", { class: "help", html: md("editor.practice.placeholders") }),
    h("div", { class: "btn-row btn-row-end" }, btn), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!title.value.trim() || !body.value.trim() || !intro.value.trim()) { out.replaceChildren(h("p", { class: "field-error", role: "alert" }, t("editor.practice.allRequired"))); return; }
    btn.disabled = true;
    try { await onSubmit({ title: title.value, body: body.value, intro: intro.value }, out); }
    catch (err) { showError(err, out); }
    finally { btn.disabled = false; }
  });
  return form;
}

export async function renderPracticeLibrary(ctx, rerender) {
  const r = await call("library.list");
  const byScenario = new Map();
  for (const row of r.scenarios || []) {
    if (!byScenario.has(row.id)) byScenario.set(row.id, { id: row.id, title: row.title, active: row.active, versions: [] });
    byScenario.get(row.id).versions.push(row);
  }
  const wrap = h("div", {}, h("div", { class: "alert alert-info", html: md("editor.practice.keepNote") }));

  for (const s of byScenario.values()) {
    const latest = s.versions[0];
    const out = h("div", { "aria-live": "polite" });
    const toggle = h("button", { type: "button", class: "btn btn-secondary btn-small" }, s.active ? t("editor.practice.deactivate") : t("editor.practice.activate"));
    toggle.addEventListener("click", async () => {
      try { await call("library.setActive", { scenarioId: s.id, active: !s.active }); rerender(); }
      catch (e) { showError(e, out); }
    });
    const versions = h("ol", { class: "versions", reversed: true }, s.versions.map((v) =>
      h("li", {},
        h("p", { class: "cluster" }, h("strong", {}, v.version_title), " ", h("span", { class: "badge" }, t("editor.history.version", { n: String(v.version) }))),
        h("p", { class: "muted small" }, t("editor.history.by", { name: v.author || "—", at: when(v.created_at) })),
        h("details", {}, h("summary", {}, t("editor.practice.showText")),
          h("p", { class: "field-label" }, t("editor.practice.body")), h("div", { class: "message-box" }, v.body),
          h("p", { class: "field-label" }, t("editor.practice.intro")), h("div", { class: "message-box" }, v.intro)))));
    const form = scenarioForm(`sc-${s.id.slice(0, 8)}`, { title: latest.version_title, body: latest.body, intro: latest.intro },
      async (vals, o) => {
        const ok = await confirmDialog({ title: () => t("editor.practice.publish"), body: () => t("editor.practice.publishConfirm") });
        if (!ok) return;
        const res = await call("library.publish", { scenarioId: s.id, ...vals });
        o.replaceChildren(notice(t("editor.practice.published", { n: String(res.version) })));
        setTimeout(rerender, 600);
      }, t("editor.practice.publish"));
    wrap.appendChild(h("section", { class: "card", "aria-labelledby": `sc-${s.id}` },
      h("h2", { id: `sc-${s.id}` }, s.title),
      h("p", { class: "cluster" }, h("span", { class: `badge ${s.active ? "badge-ok" : "badge-warn"}` }, s.active ? t("editor.practice.active") : t("editor.practice.inactive")), " ", toggle),
      out,
      h("h3", {}, t("editor.practice.versions")), versions,
      h("details", {}, h("summary", {}, t("editor.practice.newVersion")), form)));
  }

  // A new scenario is rare: folded until asked for, open when there is none yet.
  wrap.appendChild(foldCard(t("editor.practice.new"), !byScenario.size,
    scenarioForm("sc-new", {}, async (vals, o) => {
      const res = await call("library.publish", vals);
      o.replaceChildren(notice(t("editor.practice.published", { n: String(res.version) })));
      setTimeout(rerender, 600);
    }, t("editor.practice.publish"))));
  return wrap;
}

export { clear };
