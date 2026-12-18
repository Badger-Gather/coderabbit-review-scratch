/* Portal screen: Training Sessions (#/training-sessions) — a standalone campus's own
 * training (multi-campus Phase 2, W5). Membership creates the sessions the homepage
 * lists, and records who attended: the record is readiness evidence, and the gate reads
 * it from there. Only linked where the training provider is standalone; the server
 * refuses all of it under Connect. This page keeps its own marking on standalone campuses
 * (workflow review S12, 3 December 2026): Training Check-In also lists these sessions, but
 * marking here does not retire while a standalone campus's sessions are its own. */

import { call } from "../lib/api.js";
import { busy } from "../lib/dom.js";
import { h, t, md, page, section, table, notice, showError, confirmDialog } from "./ui.js";

export const routes = [{ pattern: /^\/training-sessions$/, render: renderTrainingSessions }];

const FIELDS = [
  ["name", "portal.training.name", "text"],
  ["date", "portal.training.date", "date"],
  ["endDate", "portal.training.endDate", "date"],
  ["start", "portal.training.start", "time"],
  ["end", "portal.training.end", "time"],
  ["location", "portal.training.location", "text"],
  ["whoFor", "portal.training.whoFor", "text"],
  ["description", "portal.training.description", "area"],
  ["signupUrl", "portal.training.signupUrl", "url"],
];

function sessionForm({ initial = {}, onSave, saveLabel }) {
  const inputs = {};
  const fieldOf = {};
  for (const [key, label, kind] of FIELDS) {
    const input = kind === "area"
      ? h("textarea", { class: "entry", rows: 3, id: `ts-${key}` })
      : h("input", { type: kind, class: "entry", id: `ts-${key}` });
    input.value = initial[key] ?? "";
    inputs[key] = input;
    fieldOf[key] = h("div", { class: "field" }, h("label", { for: `ts-${key}` }, t(label)), input);
  }
  // The two ranges sit side by side, each pair on one line (.grid-2, as the edit dialogs pair
  // their short fields); the long text fields stay stacked below them.
  const parts = [fieldOf.name,
    h("div", { class: "grid-2" }, fieldOf.date, fieldOf.endDate),
    h("div", { class: "grid-2" }, fieldOf.start, fieldOf.end),
    fieldOf.location, fieldOf.whoFor, fieldOf.description, fieldOf.signupUrl];
  const full = h("input", { type: "checkbox", id: "ts-full", ...(initial.full ? { checked: true } : {}) });
  parts.push(h("label", { class: "check" }, full, " ", t("portal.training.full")));
  const btn = h("button", { type: "submit", class: "btn btn-primary" }, saveLabel);
  const out = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "stack" }, ...parts, h("div", { class: "btn-row btn-row-end" }, btn), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = { full: full.checked };
    for (const [key] of FIELDS) body[key] = inputs[key].value;
    try { await busy(btn, () => onSave(body), t("portal.working")); }
    catch (x) { showError(x, out); }
  });
  return form;
}

async function renderTrainingSessions(ctx) {
  const [r, roster] = await Promise.all([call("training.local.list"), call("roster.list").catch(() => ({ people: [] }))]);
  const reload = () => ctx.navigate(`/training-sessions?r=${Date.now()}`);
  const said = h("div", { "aria-live": "polite" });
  const editHost = h("div", {});

  const actionsCell = (s) => {
    const out = h("div", { "aria-live": "polite" });
    const editBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.training.edit"));
    editBtn.addEventListener("click", () => {
      const form = sessionForm({ initial: s, saveLabel: t("portal.save"),
        onSave: async (body) => { await call("training.local.update", { id: s.id, ...body }); setTimeout(reload, 700); } });
      editHost.replaceChildren(section(t("portal.training.editHeading", { name: s.name }), form));
      editHost.scrollIntoView({ block: "start" });
    });
    const rmBtn = h("button", { type: "button", class: "btn btn-danger" }, t("portal.training.remove"));
    rmBtn.addEventListener("click", async () => {
      if (!(await confirmDialog({ title: () => t("portal.training.remove"), body: () => t("portal.training.removeBody", { name: s.name }), confirmLabel: () => t("portal.training.remove"), danger: true }))) return;
      try { await busy(rmBtn, () => call("training.local.remove", { id: s.id }), t("portal.working")); setTimeout(reload, 700); }
      catch (x) { showError(x, out); }
    });
    return h("div", { class: "stack" }, h("div", { class: "btn-row" }, editBtn, rmBtn), out);
  };

  const cols = [
    { label: t("portal.training.col.name"), sort: (s) => s.name, cell: (s) => h("span", { class: "row-name" }, s.name) },
    { label: t("portal.training.col.when"), sort: (s) => `${s.date || ""} ${s.start || ""}`, cell: (s) => [s.date, s.start ? ` · ${s.start}` : "", s.end ? `–${s.end}` : "", s.full ? ` · ${t("portal.training.full")}` : ""].join("") },
    { label: t("portal.training.col.where"), sort: (s) => s.location || "", cell: (s) => s.location || "—" },
    { label: t("portal.training.col.actions"), cell: actionsCell },
  ];

  const createForm = sessionForm({
    saveLabel: t("portal.training.create"),
    onSave: async (body) => {
      const res = await call("training.local.create", body);
      said.replaceChildren(notice(t("portal.training.created", { name: res.session.name })));
      setTimeout(reload, 900);
    },
  });

  /* Attendance (the workflow review, 3 December 2026): each session shows the names recorded
   * under it, and recording adds the name to that session's list in place — the record is
   * readiness evidence, and there is no separate pair of pickers to keep in step with the
   * table above. */
  const rosterPeople = roster.people || [];
  const attendBlocks = r.sessions.map((s) => {
    const recorded = new Set((s.attendees || []).map((a) => a.id));
    const names = h("ul", { class: "plain-list" });
    const drawNames = () => {
      const list = (s.attendees || []).filter((a) => recorded.has(a.id));
      names.replaceChildren(...(list.length
        ? list.map((a) => h("li", {}, h("span", { "data-data": "" }, a.name), " ", h("span", { class: "muted small" }, a.email)))
        : [h("li", { class: "muted" }, t("portal.training.noneRecorded"))]));
    };
    drawNames();
    const sel = h("select", { id: `att-person-${s.id}`, class: "entry" },
      rosterPeople.filter((p) => !recorded.has(p.id)).map((p) => h("option", { value: p.id }, `${p.name} · ${p.email}`)));
    const btn = h("button", { type: "button", class: "btn btn-primary" }, t("portal.training.record"));
    const out = h("div", { "aria-live": "polite" });
    if (!sel.options.length) btn.disabled = true;
    btn.addEventListener("click", async () => {
      const person = rosterPeople.find((p) => p.id === sel.value);
      if (!person) return;
      try {
        const res = await busy(btn, () => call("training.local.attend", { sessionId: s.id, personId: person.id }), t("portal.working"));
        if (res.recorded !== "duplicate") {
          recorded.add(person.id);
          (s.attendees = s.attendees || []).push({ id: person.id, name: person.name, email: person.email });
          drawNames();
          const opt = [...sel.options].find((o) => o.value === person.id);
          if (opt) opt.remove();
          if (!sel.options.length) btn.disabled = true;
        }
        out.replaceChildren(notice(t(res.recorded === "duplicate" ? "portal.training.alreadyRecorded" : "portal.training.recorded")));
      } catch (x) { showError(x, out); }
    });
    return section(`${s.name} · ${s.date}`,
      h("p", {}, h("strong", {}, t("portal.training.attended"))), names,
      rosterPeople.length ? h("div", { class: "filter-bar" },
        h("div", { class: "field" }, h("label", { for: sel.id }, t("portal.training.person")), sel),
        h("div", { class: "btn-row" }, btn)) : null, out);
  });

  return page(t("portal.training.heading"), said, h("div", { html: md("portal.training.help") }),
    table(cols, r.sessions, { caption: t("portal.training.heading"), empty: t("portal.training.empty") }),
    editHost,
    ...attendBlocks,
    section(t("portal.training.createHeading"), createForm));
}
