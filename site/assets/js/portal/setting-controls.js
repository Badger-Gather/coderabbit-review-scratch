/* The control for one setting's value, shared by Operations › Settings and its guided changes.
 * settingControl(row) returns { el, read() }; read() returns the value or throws an Error whose
 * message is shown to the person. */

import { h, clear, t, field } from "./ui.js";

export const REQS = ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"];

/* A structured control for a setting value. Returns { el, read() } where read() returns the value
 * or throws an Error whose message is shown to the user. */
export function settingControl(row) {
  const id = `set-${row.key.replace(/[^a-z0-9]+/gi, "-")}`;
  const v = row.value;
  const k = row.key;
  /* A short list of values as radio buttons, not a full-width dropdown (placement audit Finding 7):
   * the pattern mail.mode uses below — same setting key, same values, read() returns the picked one. */
  const radioGroup = (values, words) => {
    const fs = h("fieldset", {}, h("legend", { class: "visually-hidden" }, row.label));
    for (const m of values) {
      fs.appendChild(h("label", { class: "check", for: `${id}-${m}` }, h("input", { type: "radio", name: id, id: `${id}-${m}`, value: m, checked: v === m }), h("span", {}, t(`${words}.${m}`))));
    }
    return { el: fs, read: () => (fs.querySelector("input:checked") || {}).value };
  };
  if (k === "mail.mode") {
    const fs = h("fieldset", {}, h("legend", { class: "visually-hidden" }, row.label));
    for (const m of ["paused", "test", "live"]) {
      fs.appendChild(h("label", { class: "check", for: `${id}-${m}` }, h("input", { type: "radio", name: id, id: `${id}-${m}`, value: m, checked: v === m }), h("span", {}, t(`ops.mail.mode.${m}`))));
    }
    return { el: fs, read: () => (fs.querySelector("input:checked") || {}).value };
  }
  if (typeof v === "boolean") {
    const box = h("input", { type: "checkbox", id, checked: v });
    // The state as a coloured word beside the box (the owner, 12 November 2026): green On, orange Off,
    // following the box as it is ticked or unticked. The word is the sign; the colour backs it up.
    const pill = h("span", { class: `badge ${v ? "badge-ok" : "badge-warn"}` }, v ? t("ops.health.on") : t("ops.health.off"));
    box.addEventListener("change", () => {
      pill.className = `badge ${box.checked ? "badge-ok" : "badge-warn"}`;
      pill.textContent = box.checked ? t("ops.health.on") : t("ops.health.off");
    });
    return { el: h("span", { class: "setting-state" }, h("label", { class: "check", for: id }, box, h("span", {}, row.label)), pill), read: () => box.checked };
  }
  if (typeof v === "number") {
    const n = h("input", { type: "number", id, value: v, step: 1 });
    return { el: n, read: () => { const x = Number(n.value); if (!Number.isInteger(x)) throw new Error(t("ops.settings.needInteger")); return x; } };
  }
  if (k === "site.explore_page") {
    return radioGroup(["on", "hidden", "off"], "ops.explore");
  }
  if (k === "program.mode") {
    return radioGroup(["standard", "finals"], "ops.program");
  }
  if (k === "applications.connect_accounts") {
    return radioGroup(["auto", "manual"], "ops.applications.connect");
  }
  if (k === "applications.review") {
    return radioGroup(["auto", "manual"], "ops.applications.review");
  }
  if (k === "applications.email_domains") {
    const d = h("input", { type: "text", id, value: Array.isArray(v) ? v.join(", ") : "", "aria-describedby": `${id}-help`, spellcheck: "false", autocapitalize: "none" });
    return { el: h("div", {}, d, h("span", { class: "help", id: `${id}-help` }, t("ops.applications.domainsHelp"))),
      read: () => d.value.split(/[\s,]+/).map((x) => x.trim().toLowerCase().replace(/^@/, "")).filter(Boolean) };
  }
  if (k === "completion.rule") {
    return radioGroup(["on_provider_acceptance", "manual"], "ops.completion");
  }
  if (typeof v === "string" && /^https:\/\//.test(v)) {
    const u = h("input", { type: "url", id, value: v });
    return { el: u, read: () => u.value.trim() };
  }
  if (k === "reminders") {
    const d = h("input", { type: "number", id: `${id}-d`, value: (v && v.decision_before_hours) || 4, min: 1, max: 48 });
    const r = h("input", { type: "number", id: `${id}-r`, value: (v && v.response_before_hours) || 6, min: 1, max: 72 });
    return { el: h("div", { class: "grid-2" }, field(`${id}-d`, t("ops.form.decisionBefore"), d), field(`${id}-r`, t("ops.form.responseBefore"), r)),
      read: () => ({ decision_before_hours: Number(d.value), response_before_hours: Number(r.value) }) };
  }
  if (k === "membership.new_requirements" || k === "membership.returning_requirements") {
    const boxes = REQS.map((q) => h("input", { type: "checkbox", id: `${id}-${q}`, checked: !!(v && v[q]) }));
    return { el: h("div", { class: "req-grid" }, REQS.map((q, i) => h("label", { class: "check", for: `${id}-${q}` }, boxes[i], h("span", {}, t(`portal.home.readiness.${q}`))))),
      read: () => Object.fromEntries(REQS.map((q, i) => [q, boxes[i].checked])) };
  }
  if (k === "mail.sender") {
    const a = h("input", { type: "email", id: `${id}-a`, value: (v && v.address) || "" });
    const n = h("input", { type: "text", id: `${id}-n`, value: (v && v.name) || "", maxlength: 60 });
    const p = h("input", { type: "checkbox", id: `${id}-p`, checked: !!(v && v.plus_addressing) });
    return { el: h("div", {}, field(`${id}-a`, t("ops.form.address"), a), field(`${id}-n`, t("ops.form.name"), n), h("label", { class: "check", for: `${id}-p` }, p, h("span", {}, t("ops.form.plus")))),
      read: () => ({ address: a.value.trim(), name: n.value.trim(), plus_addressing: p.checked }) };
  }
  if (k === "mail.test_recipients" || k === "leadership.uhs_advisors") {
    const shape = k === "mail.test_recipients" ? ["key", "email", "label"] : ["name", "contact"];
    let items = Array.isArray(v) ? v.map((x) => ({ ...x })) : [];
    const wrap = h("div", { class: "list-editor", id });
    const draw = () => {
      clear(wrap);
      items.forEach((it, i) => {
        const fs = h("fieldset", { class: "list-item" }, h("legend", {}, t("editor.list.item", { n: String(i + 1) })));
        for (const f of shape) {
          const c = h("input", { type: f === "email" ? "email" : "text", id: `${id}-${i}-${f}`, value: it[f] || "" });
          c.addEventListener("input", () => { it[f] = c.value; });
          fs.appendChild(field(`${id}-${i}-${f}`, t(`ops.form.${f}`), c));
        }
        fs.appendChild(h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn btn-danger btn-small", onclick: () => { items.splice(i, 1); draw(); } }, t("ops.form.remove"))));
        wrap.appendChild(fs);
      });
      wrap.appendChild(h("div", { class: "btn-row" }, h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: () => { items.push(Object.fromEntries(shape.map((f) => [f, ""]))); draw(); } }, t("ops.form.add"))));
    };
    draw();
    return { el: wrap, read: () => items.map((it) => Object.fromEntries(shape.map((f) => [f, String(it[f] || "").trim()]))) };
  }
  const ta = h("textarea", { id, rows: 4, class: "mono" }, JSON.stringify(v, null, 2));
  return { el: ta, read: () => { try { return JSON.parse(ta.value); } catch { throw new Error(t("ops.settings.jsonInvalid")); } } };
}
