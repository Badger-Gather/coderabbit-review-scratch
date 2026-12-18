/* Operations › Roles & Permissions: what each role can do — the standard set in netlify/lib/roles.mjs,
 * with a master admin's changes marked, filtered by permission, role or change — and, for a master
 * admin, a wizard that changes one role at a time. The server applies the same rules
 * (netlify/lib/permissions.mjs) and refuses anything else. Find a permission problem
 * (permission-find.js) opens the same wizard and confirms roles the same way. */

import { call } from "../lib/api.js";
import { h, t, md, section, when, notice, showError, confirmDialog, field } from "./ui.js";
import { openWizard, choiceCards } from "./wizard.js";
import { remembered } from "./choices.js";

export const roleName = (r) => t(`portal.role.${r}`);
export const capName = (c) => t(`ops.perm.cap.${c}`);
export const lockText = (why) => t(`ops.perm.lock.${why}`);
export const shown = (groups) => groups.filter((g) => g.id !== "master");   // master-only tools never move

/* `r` is the ops.permissions answer, fetched once for the whole tab. */
export function permissionsSection(ctx, params, r) {
  const groups = shown(r.groups);
  const out = h("div", { "aria-live": "polite" }, params.get("saved") ? notice(t("ops.perm.saved")) : null);
  /* A saved change redraws this section alone, from a fresh answer (the workflow review,
   * 3 December 2026): the rest of the Roles page is not drawn again. */
  const redraw = async () => {
    let fresh;
    try { fresh = await call("ops.permissions"); } catch (e) { showError(e, out); return; }
    sec.replaceWith(permissionsSection(ctx, new URLSearchParams("saved=1"), fresh));
  };
  let open = null;
  if (r.canEdit) {
    open = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.perm.change"));
    open.addEventListener("click", () => changeRole(ctx, r, groups, { done: redraw }));
    if (params.get("change")) setTimeout(() => changeRole(ctx, r, groups, { role: params.get("change"), done: redraw }), 0);
  }
  const sec = section(t("ops.perm.heading"),
    h("div", { html: md("ops.perm.help") }),
    open ? h("div", { class: "btn-row" }, open) : h("p", { class: "help" }, t("ops.perm.readOnly")),
    out,
    matrix(ctx, r, groups),
    history(r));
  sec.dataset.setting = "roles.permissions";   // portal.search lands here (?set=roles.permissions)
  return sec;
}

/* Every capability down the side, every role across the top, with filters: a word from the permission,
 * one role (its column alone, and only what it has), or only what a master admin changed. */
function matrix(ctx, r, groups) {
  const cell = (kind, ...kids) => h("td", { class: `perm-cell${kind === "yes" || kind === "no" ? "" : ` perm-${kind}`}`, "data-mark": kind }, ...kids);
  const mark = (role, cap) => {
    if ((role.live || []).includes(cap)) return cell("live", h("span", { "aria-hidden": "true" }, "✓"), h("span", { class: "perm-note" }, t("ops.perm.cell.live")));
    const on = role.effective.includes(cap);
    const std = role.defaults.includes(cap);
    if (on && !std) return cell("added", h("span", { "aria-hidden": "true" }, "✓+"), h("span", { class: "visually-hidden" }, t("ops.perm.cell.added")));
    if (!on && std) return cell("removed", h("span", { "aria-hidden": "true" }, "✗"), h("span", { class: "visually-hidden" }, t("ops.perm.cell.removed")));
    return on ? cell("yes", h("span", { "aria-hidden": "true" }, "✓"), h("span", { class: "visually-hidden" }, t("ops.perm.cell.yes")))
      : cell("no", h("span", { class: "visually-hidden" }, t("ops.perm.cell.no")));
  };
  const changes = (role) => role.effective.filter((c) => !role.defaults.includes(c)).length + role.defaults.filter((c) => !role.effective.includes(c)).length;
  const heads = r.roles.map((role) => h("th", { scope: "col" }, roleName(role.role),
    h("span", { class: "perm-holders" }, t("ops.perm.holders", { n: String(role.holders) })),
    changes(role) ? h("span", { class: "badge badge-accent" }, t("ops.perm.changes", { n: String(changes(role)) })) : null));
  const bodies = groups.map((g) => h("tbody", {},
    h("tr", { class: `perm-group perm-group-${g.id}${g.confidential ? " is-conf" : ""}` }, h("th", { scope: "colgroup", colspan: String(r.roles.length + 1) }, h("span", { class: "perm-group-pill" }, t(`ops.perm.group.${g.id}`)))),
    g.caps.map(({ cap }) => h("tr", { "data-find": `${capName(cap)} ${cap}`.toLowerCase() }, h("th", { scope: "row" }, capName(cap)), r.roles.map((role) => mark(role, cap))))));
  const table = h("table", { class: "perm-matrix" },
    h("caption", { class: "visually-hidden" }, t("ops.perm.heading")),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("ops.perm.col.what")), heads)),
    bodies);

  // The filters are remembered (choices.js): the matrix opens as it was left.
  const choices = remembered(ctx, "permissions");
  const saved = choices.get() || {};
  const what = h("input", { type: "search", autocomplete: "off", spellcheck: "false", value: saved.q || "" });
  const only = h("select", {}, h("option", { value: "" }, t("ops.perm.filter.allRoles")), r.roles.map((x) => h("option", { value: x.role, selected: x.role === saved.role }, roleName(x.role))));
  const changed = h("input", { type: "checkbox", id: "perm-f-changed", checked: saved.changed || undefined });
  const count = h("p", { class: "help perm-count", "aria-live": "polite" });
  const total = bodies.reduce((n, b) => n + b.rows.length - 1, 0);
  const apply = () => {
    choices.set({ q: what.value.trim(), role: only.value, changed: changed.checked });
    const q = what.value.trim().toLowerCase();
    const col = r.roles.findIndex((x) => x.role === only.value);
    table.classList.toggle("is-one-role", col >= 0);
    heads.forEach((th, i) => { th.hidden = col >= 0 && i !== col; });
    let n = 0;
    for (const body of bodies) {
      const [head, ...rows] = body.rows;
      let any = false;
      for (const tr of rows) {
        const cells = [...tr.cells].slice(1);
        cells.forEach((td, i) => { td.hidden = col >= 0 && i !== col; });
        const marks = (col >= 0 ? [cells[col]] : cells).map((td) => td.dataset.mark);
        const show = (!q || tr.dataset.find.includes(q)) && (col < 0 || marks[0] !== "no")
          && (!changed.checked || marks.some((m) => m === "added" || m === "removed"));
        tr.hidden = !show;
        if (show) { any = true; n += 1; }
      }
      head.hidden = !any;
      head.cells[0].colSpan = col >= 0 ? 2 : r.roles.length + 1;
    }
    count.textContent = t("ops.perm.filter.showing", { n: String(n), total: String(total) });
  };
  what.addEventListener("input", apply);
  only.addEventListener("change", apply);
  changed.addEventListener("change", apply);
  apply();
  const keyPill = (cls, mark, words) => h("span", { class: `perm-key ${cls}` },
    h("span", { class: "perm-swatch", "aria-hidden": "true" }, mark), words);
  return h("div", {},
    h("p", { class: "perm-legend" },
      h("span", { class: "visually-hidden" }, t("ops.perm.legend")),
      keyPill("is-standard", "✓", t("ops.perm.legend.can")),
      keyPill("is-added", "✓+", t("ops.perm.legend.added")),
      keyPill("is-removed", "✗", t("ops.perm.legend.removed")),
      keyPill("is-live", "✓", t("ops.perm.legend.live"))),
    h("div", { class: "filter-bar perm-filters" },
      field("perm-f-what", t("ops.perm.filter.what"), what),
      field("perm-f-role", t("ops.perm.filter.role"), only),
      h("label", { class: "check", for: changed.id }, changed, h("span", {}, t("ops.perm.filter.changed")))),
    count,
    h("div", { class: "table-wrap perm-wrap" }, table));
}

function history(r) {
  return h("details", { class: "perm-history" }, h("summary", {}, t("ops.perm.history.heading")),
    r.history.length
      ? h("ul", {}, r.history.map((x) => h("li", {}, t("ops.perm.history.row", { n: String(x.version), name: x.updated_by || "—", at: when(x.updated_at), reason: x.reason || "—" }))))
      : h("p", { class: "muted" }, t("ops.perm.history.none")));
}

/* One role at a time: which role, what it can do, the change against today, then why. Find a permission
 * problem opens it filled in: `role` chosen and `add` ticked, with its own `intro` and `done`. */
export function changeRole(ctx, r, groups, { role: preselect = "", add = [], intro = "", done = null } = {}) {
  const byRole = Object.fromEntries(r.roles.map((x) => [x.role, x]));
  const confidential = new Set(groups.flatMap((g) => g.caps.filter((c) => c.confidential).map((c) => c.cap)));
  const pending = (s) => {
    const now = byRole[s.role].effective;
    return { add: [...s.sel].filter((c) => !now.includes(c)), remove: now.filter((c) => !s.sel.has(c)) };
  };
  const steps = [
    {
      label: () => t("ops.perm.step.role"),
      build: (s) => {
        if (preselect && byRole[preselect] && !s.role) {
          s.role = preselect;
          s.sel = new Set([...byRole[preselect].effective, ...add.filter((c) => !byRole[preselect].locks[c])]);
        }
        s.cards = choiceCards("perm-role", r.roles.map((x) => ({ value: x.role, label: roleName(x.role),
          help: [t("ops.perm.holders", { n: String(x.holders) }), x.confirmable ? t("ops.perm.confidentialRole") : ""].filter(Boolean).join(" · ") })), s.role);
        return [h("h3", {}, t("ops.perm.role.heading")), s.cards.el];
      },
      read: (s) => {
        const v = s.cards.value();
        if (!v) return t("ops.perm.role.pick");
        if (s.role !== v) { s.role = v; s.sel = new Set(byRole[v].effective); }
        return null;
      },
    },
    {
      label: () => t("ops.perm.step.caps"),
      fresh: true,
      build: (s) => {
        const role = byRole[s.role];
        const live = new Set(role.live || []);
        const rows = [];
        const paint = () => { for (const x of rows) x.paint(); };
        const reset = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.perm.caps.reset"));
        reset.addEventListener("click", () => {
          for (const x of rows) if (!x.box.disabled) { x.box.checked = role.defaults.includes(x.cap); x.sync(); }
          paint();
        });
        const sets = groups.map((g) => {
          const fs = h("fieldset", { class: "perm-set" }, h("legend", {}, t(`ops.perm.group.${g.id}`)));
          for (const { cap } of g.caps) {
            const why = role.locks[cap] || null;
            const box = h("input", { type: "checkbox", id: `perm-${cap.replace(/\./g, "-")}`, checked: s.sel.has(cap) || live.has(cap), disabled: !!why });
            const chip = h("span", { class: "perm-chip" });
            const sync = () => { if (box.checked) s.sel.add(cap); else s.sel.delete(cap); };
            const row = { cap, box, sync, paint: () => {
              const std = role.defaults.includes(cap) || live.has(cap);
              chip.textContent = box.checked === std ? "" : box.checked ? t("ops.perm.cell.added") : t("ops.perm.cell.removed");
              chip.className = `perm-chip ${box.checked === std ? "" : box.checked ? "is-added" : "is-removed"}`;
            } };
            box.addEventListener("change", () => { sync(); row.paint(); });
            rows.push(row);
            fs.appendChild(h("label", { class: `check perm-option${why ? " is-locked" : ""}`, for: box.id }, box,
              h("span", {}, capName(cap), " ", chip, why ? h("span", { class: "perm-why" }, lockText(why)) : null)));
          }
          return fs;
        });
        paint();
        return [h("h3", {}, t("ops.perm.caps.heading", { role: roleName(s.role) })), h("p", { class: "help" }, t("ops.perm.caps.help")),
          h("div", { class: "btn-row" }, reset), ...sets];
      },
    },
    {
      label: () => t("ops.perm.step.check"),
      fresh: true,
      build: (s) => {
        const d = pending(s);
        const role = roleName(s.role);
        if (!d.add.length && !d.remove.length) return [h("h3", {}, t("ops.perm.check.heading")), h("p", { class: "alert alert-info" }, t("ops.perm.check.none"))];
        return [h("h3", {}, t("ops.perm.check.heading")),
          d.add.length ? [h("p", {}, h("strong", {}, t("ops.perm.check.adds", { role }))), h("ul", { class: "perm-diff is-added" }, d.add.map((c) => h("li", {}, capName(c))))] : null,
          d.remove.length ? [h("p", {}, h("strong", {}, t("ops.perm.check.removes", { role }))), h("ul", { class: "perm-diff is-removed" }, d.remove.map((c) => h("li", {}, capName(c))))] : null,
          d.add.some((c) => confidential.has(c)) ? h("p", { class: "alert alert-warn" }, t("ops.perm.check.confidential", { role })) : null,
          h("p", { class: "alert alert-info" }, t("ops.perm.check.affects", { n: String(byRole[s.role].holders) }))];
      },
      ready: (s) => { const d = pending(s); return !!(d.add.length || d.remove.length); },
      read: (s) => { const d = pending(s); return d.add.length || d.remove.length ? null : t("ops.perm.check.none"); },
    },
  ];
  openWizard({
    title: () => t("ops.perm.wizard.title"),
    intro: intro || "",
    steps,
    save: async (s) => {
      const std = byRole[s.role].defaults;
      const value = { ...r.overrides };
      const add = [...s.sel].filter((c) => !std.includes(c)).sort();
      const remove = std.filter((c) => !s.sel.has(c)).sort();
      if (add.length || remove.length) value[s.role] = { add, remove }; else delete value[s.role];
      return call("ops.permissions.save", { value, version: r.version });
    },
    explain: (e) => (e && e.body && Array.isArray(e.body.refusals) && e.body.refusals.length
      ? h("ul", { class: "perm-refusals" }, e.body.refusals.map((x) => h("li", {},
        t("ops.perm.refused.row", { what: x.cap ? capName(x.cap) : "—", role: x.role ? roleName(x.role) : "—", why: lockText(x.reason) }))))
      : null),
    done: done || (() => ctx.navigate(`/ops/roles?saved=${Date.now()}`)),
  });
}

/* Confirm or decline someone in a role with confidential permissions (Role confirmations, and Find a
 * permission problem). The server checks who may confirm whom; `after` runs once it is recorded. */
export async function decideRole(ctx, row, decision, msg, after = () => ctx.navigate(`/ops/roles?r=${Date.now()}`), btn = null) {
  const role = roleName(row.role);
  const ok = await confirmDialog({ title: () => decision === "confirm" ? t("ops.roles.confirm") : t("ops.roles.decline"),
    body: () => decision === "confirm" ? t("ops.roles.confirmPrompt", { name: row.name, role }) : t("ops.roles.declinePrompt", { name: row.name, role }),
    danger: decision !== "confirm" });
  if (!ok) return;
  const old = btn ? [...btn.childNodes] : null;
  if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working")); }
  try {
    await call("ops.roles.decide", { personId: row.person_id, role: row.role, decision });
    msg.replaceChildren(notice(t("ops.roles.done")));
    setTimeout(after, 700);
  } catch (e) { showError(e, msg); if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
}
