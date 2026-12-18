/* Portal screen: Local Resources (#/local-resources) — a standalone campus's own catalogue
 * (multi-campus Phase 2, W4). Coordinators create and edit this campus's resources, run
 * the share lifecycle (request a share, record it shared, retire), hide or show any
 * resource here, and read the submission package a share request sends. The screen is
 * only linked where the resources provider is standalone; the server refuses all of it
 * under Connect. */

import { call } from "../lib/api.js";
import { busy } from "../lib/dom.js";
import { h, t, md, page, section, table, notice, showError, confirmDialog } from "./ui.js";

export const routes = [{ pattern: /^\/local-resources$/, render: renderLocalResources }];

const FIELDS = [
  ["name", "portal.localres.name", "text"],
  ["summary", "portal.localres.summary", "area"],
  ["bestFor", "portal.localres.bestFor", "area"],
  ["nextStep", "portal.localres.nextStep", "area"],
  ["limitations", "portal.localres.limitations", "area"],
  ["url", "portal.localres.url", "url"],
  ["location", "portal.localres.location", "text"],
  ["hours", "portal.localres.hours", "text"],
  ["cost", "portal.localres.cost", "text"],
  ["eligibility", "portal.localres.eligibility", "text"],
  ["categories", "portal.localres.categories", "text"],
  ["primaryCategory", "portal.localres.primaryCategory", "text"],
  ["contactPhone", "portal.localres.contactPhone", "text"],
  ["contactEmail", "portal.localres.contactEmail", "email"],
  ["contactBooking", "portal.localres.contactBooking", "text"],
];

function formValues(data = {}) {
  const out = {};
  for (const [key] of FIELDS) {
    if (key === "categories") out[key] = Array.isArray(data.categories) ? data.categories.join(", ") : "";
    else if (key === "contactPhone") out[key] = (data.contact && data.contact.phone) || "";
    else if (key === "contactEmail") out[key] = (data.contact && data.contact.email) || "";
    else if (key === "contactBooking") out[key] = (data.contact && data.contact.booking) || "";
    else out[key] = data[key] || "";
  }
  return out;
}

function resourceForm({ initial = {}, onSave, saveLabel }) {
  const inputs = {};
  const parts = FIELDS.map(([key, label, kind]) => {
    const input = kind === "area"
      ? h("textarea", { class: "entry", rows: 3, id: `lr-${key}` })
      : h("input", { type: kind === "text" ? "text" : kind, class: "entry", id: `lr-${key}` });
    input.value = initial[key] ?? "";
    inputs[key] = input;
    return h("div", { class: "field" }, h("label", { for: `lr-${key}` }, t(label)), input);
  });
  const btn = h("button", { type: "submit", class: "btn btn-primary" }, saveLabel);
  const out = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "stack" }, ...parts, h("div", { class: "btn-row btn-row-end" }, btn), out);
  /* Whether any field now differs from what the form opened with, so the screen can ask
   * before another editor takes this one's place (the workflow review, 3 December 2026). */
  form.spillDirty = () => FIELDS.some(([key]) => inputs[key].value !== (initial[key] ?? ""));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {};
    for (const [key] of FIELDS) body[key] = inputs[key].value;
    try { await busy(btn, () => onSave(body), t("portal.working")); }
    catch (x) { showError(x, out); }
  });
  return form;
}

async function renderLocalResources(ctx) {
  const r = await call("resources.local.list");
  const reload = () => ctx.navigate(`/local-resources?r=${Date.now()}`);
  const said = h("div", { "aria-live": "polite" });
  /* The editor for one resource opens under the list. */
  const editHost = h("div", {});
  let openId = null;
  let openForm = null;
  const openEditor = async (p) => {
    if (openId === p.id && openForm) { editHost.scrollIntoView({ block: "start" }); return; }
    /* An editor holding unsaved changes is asked about before another resource's editor
     * replaces it (the workflow review, 3 December 2026); left alone, the edited form stays. */
    if (openForm && openForm.spillDirty()
      && !(await confirmDialog({ title: () => t("portal.discard.title"), body: () => t("portal.discard.body"), confirmLabel: () => t("portal.discard.confirm"), danger: true }))) return;
    const form = resourceForm({
      initial: formValues(p.data), saveLabel: t("portal.save"),
      onSave: async (body) => { await call("resources.local.update", { id: p.id, ...body }); setTimeout(reload, 700); },
    });
    openId = p.id;
    openForm = form;
    editHost.replaceChildren(section(t("portal.localres.editHeading", { name: p.data.name || "" }), form));
    editHost.scrollIntoView({ block: "start" });
  };
  const stateBadge = (p) => h("span", { class: "badge" }, t(`portal.localres.state.${p.state}`));
  const originBadge = (p) => h("span", { class: "badge" }, t(`portal.localres.origin.${p.origin}`));

  const actionsCell = (p) => {
    const out = h("div", { "aria-live": "polite" });
    const row = h("div", { class: "btn-row" });
    const act = (label, fn, { danger = false, confirm = null } = {}) => {
      const b = h("button", { type: "button", class: danger ? "btn btn-danger" : "btn btn-secondary" }, label);
      b.addEventListener("click", async () => {
        if (confirm && !(await confirmDialog(confirm))) return;
        try { await busy(b, fn, t("portal.working")); setTimeout(reload, 700); }
        catch (x) { showError(x, out); }
      });
      return b;
    };
    if (p.origin === "local" && p.state === "local") {
      row.append(act(t("portal.localres.requestShare"), () => call("resources.local.state", { id: p.id, move: "requestShare" }),
        { confirm: { title: () => t("portal.localres.requestShare"), body: () => t("portal.localres.requestShareBody", { name: p.data.name || "" }), confirmLabel: () => t("portal.localres.requestShare") } }));
    }
    if (p.origin === "local" && p.state === "share_requested") {
      row.append(act(t("portal.localres.markShared"), () => call("resources.local.state", { id: p.id, move: "markShared" })));
    }
    if (p.origin === "local" && p.state !== "retired") {
      row.append(act(t("portal.localres.retire"), () => call("resources.local.state", { id: p.id, move: "retire" }),
        { danger: true, confirm: { title: () => t("portal.localres.retire"), body: () => t("portal.localres.retireBody", { name: p.data.name || "" }), confirmLabel: () => t("portal.localres.retire") } }));
    }
    if (p.origin === "local") {
      const editBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.localres.edit"));
      editBtn.addEventListener("click", () => openEditor(p));
      row.append(editBtn);
    }
    row.append(act(t(p.hidden ? "portal.localres.show" : "portal.localres.hide"), () => call("resources.local.hidden", { id: p.id, hidden: !p.hidden })));
    if (p.origin === "local") {
      const pkgBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.localres.package"));
      pkgBtn.addEventListener("click", async () => {
        try {
          const res = await busy(pkgBtn, () => call("resources.local.package", { id: p.id }), t("portal.working"));
          const box = h("textarea", { class: "entry", rows: 10, readonly: true });
          box.value = JSON.stringify(res.package, null, 2);
          out.replaceChildren(box);
        } catch (x) { showError(x, out); }
      });
      row.append(pkgBtn);
    }
    return h("div", { class: "stack" }, row, out);
  };

  const cols = [
    { label: t("portal.localres.col.name"), sort: (p) => p.data.name || p.id, cell: (p) => h("span", { class: "row-name" }, p.data.name || p.id) },
    { label: t("portal.localres.col.origin"), cell: originBadge },
    { label: t("portal.localres.col.state"), sort: (p) => p.state || "", cell: (p) => h("span", {}, stateBadge(p), p.hidden ? [" ", h("span", { class: "badge badge-danger" }, t("portal.localres.hiddenHere"))] : null) },
    { label: t("portal.localres.col.actions"), cell: actionsCell },
  ];

  const createForm = resourceForm({
    saveLabel: t("portal.localres.create"),
    onSave: async (body) => {
      const res = await call("resources.local.create", body);
      said.replaceChildren(notice(t("portal.localres.created", { name: res.resource.data.name || "" })));
      setTimeout(reload, 900);
    },
  });

  return page(t("portal.localres.heading"), said, h("div", { html: md("portal.localres.help") }),
    table(cols, r.resources, { caption: t("portal.localres.heading"), empty: t("portal.localres.empty") }),
    editHost,
    section(t("portal.localres.createHeading"), createForm));
}
