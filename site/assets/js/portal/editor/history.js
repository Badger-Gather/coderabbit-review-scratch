/* Published history per scope: who published what and when, a key-level comparison with the live
 * version, and rollback — which publishes a NEW version, never rewriting history. There is no
 * draft to compare with (21 November 2026: drafts are retired). */

import { call } from "../../lib/api.js";
import { h, clear, t, md, field, notice, showError, when, confirmDialog, table, helpTip } from "../ui.js";

const SCOPES = ["site", "theme", "email"];
const show = (v) => (v === null || v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v, null, 2));

export async function renderHistory(ctx, params, navigate) {
  const scope = SCOPES.includes(params.get("scope")) ? params.get("scope") : "site";
  const state = await call("editor.state", { scope });
  const current = state.published.version;
  const sel = h("select", { id: "hist-scope" }, SCOPES.map((s) => h("option", { value: s, selected: s === scope }, t(`editor.history.scope.${s}`))));
  sel.addEventListener("change", () => navigate(`/content?tab=history&scope=${sel.value}`));
  const diffBox = h("div", { "aria-live": "polite" });
  const msg = h("div", { "aria-live": "polite" });

  async function compare(a, b, label) {
    try {
      const r = await call("editor.compare", { scope, a, b });
      clear(diffBox);
      diffBox.appendChild(h("h3", {}, label));
      diffBox.appendChild(table([
        { label: t("editor.history.key"), sort: (d) => d.key, cell: (d) => h("code", {}, d.key) },
        { label: t("editor.history.from"), cell: (d) => h("pre", { class: "prewrap diff-from" }, show(d.from)) },
        { label: t("editor.history.to"), cell: (d) => h("pre", { class: "prewrap diff-to" }, show(d.to)) },
      ], r.diff, { caption: label, empty: t("editor.history.noDiff") }));
      diffBox.scrollIntoView({ block: "start" });
    } catch (e) { showError(e, diffBox); }
  }

  const rows = state.history.map((v) => ({ ...v }));
  const cols = [
    { label: t("editor.history.versionCol"), sort: (v) => v.version, cell: (v) => h("span", {}, t("editor.history.version", { n: String(v.version) }), v.version === current ? h("span", { class: "badge badge-ok" }, t("editor.history.current")) : null) },
    { label: t("editor.history.sourceCol"), sort: (v) => t(`editor.history.source.${v.source}`), cell: (v) => t(`editor.history.source.${v.source}`) },
    { label: t("editor.history.note"), cell: (v) => v.note || "—" },
    { label: t("editor.history.byCol"), sort: (v) => v.created_at, cell: (v) => t("editor.history.by", { name: v.author || "—", at: when(v.created_at) }) },
    { label: t("editor.history.actions"), cell: (v) => {
      const cmp = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.history.compare"));
      cmp.addEventListener("click", () => compare(v.version, current, t("editor.history.diffHeading", { a: String(v.version), b: String(current) })));
      const out = [cmp];
      if (v.version !== current && ctx.can("content.publish")) {
        const rb = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.history.rollback"));
        rb.addEventListener("click", async () => {
          const ok = await confirmDialog({ title: () => t("editor.history.rollback"), body: () => t("editor.history.rollbackConfirm", { n: String(v.version) }), danger: true,
            confirmLabel: () => t("editor.history.rollback") });
          if (!ok) return;
          try {
            const r = await call("editor.rollback", { scope, toVersion: v.version, expectedVersion: current });
            msg.replaceChildren(notice(t("editor.msg.rolledBack", { n: String(r.version) })));
            setTimeout(() => navigate(`/content?tab=history&scope=${scope}&v=${r.version}`), 700);
          } catch (e) { showError(e, msg); }
        });
        out.push(rb);
      }
      return h("div", { class: "btn-row" }, out);
    } },
  ];
  return h("div", {},
    h("div", { class: "card card-quiet" }, field("hist-scope", t("editor.history.scope"), sel)),
    msg,
    table(cols, rows, { caption: t("editor.tab.history") }),
    diffBox,
    ctx.can("content.publish") ? permanentCard() : null);
}

/* Copy Published Edits: what is published in every area, as one block to paste to Claude, which writes it into the
 * shipped files (ops/make-permanent.mjs) and a migration that then clears what matches (the owner, 16 October 2026:
 * "make all of the edits permanent and reset the counter"). Read only: nothing changes until that deploy. */
const ALL_SCOPES = ["site", "theme", "email", "forms"];
function permanentCard() {
  const out = h("div", { "aria-live": "polite" });
  const count = (scope, data) => (scope === "site" ? Object.keys(data || {}).length
    : scope === "email" ? Object.keys((data && data.templates) || {}).length + ((data && data.shared && Object.keys(data.shared).length) ? 1 : 0)
      : scope === "forms" ? Object.keys((data && data.forms) || {}).length
        : Object.keys((data && data.tokens) || {}).length + Object.values((data && data.surfaces) || {}).reduce((n, o) => n + Object.keys(o || {}).length, 0));
  const copy = h("button", { type: "button", class: "btn btn-secondary" }, t("editor.history.permanent.copy"));
  copy.addEventListener("click", async () => {
    copy.disabled = true;
    try {
      const all = {};
      for (const scope of ALL_SCOPES) { const st = await call("editor.state", { scope }); all[scope] = { version: st.published.version, data: st.published.data }; }
      const text = JSON.stringify({ copied: new Date().toISOString(), ...all }, null, 2);
      const line = t("editor.history.permanent.counts", Object.fromEntries(ALL_SCOPES.map((s) => [s, String(count(s, all[s].data))])));
      try { await navigator.clipboard.writeText(text); out.replaceChildren(notice(`${t("editor.history.permanent.copied")} ${line}`)); }
      catch { out.replaceChildren(h("p", { class: "muted small" }, line), h("textarea", { rows: 10, readonly: true, class: "notes-copy" }, text)); out.querySelector("textarea").select(); }
    } catch (e) { showError(e, out); }
    copy.disabled = false;
  });
  return h("div", { class: "card card-quiet" },
    h("h3", {}, t("editor.history.permanent.heading")),
    helpTip(md("editor.history.permanent.help")),
    copy, out);
}
