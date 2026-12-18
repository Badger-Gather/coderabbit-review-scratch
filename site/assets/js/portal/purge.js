/* Portal screens: Identity mappings (#/purge). A separately permissioned, irreversible, manual
 * action: preview the exact selection, read what it can and cannot erase, then type the shown
 * confirmation. The server re-runs the preview and refuses if anything changed. */

import { call } from "../lib/api.js";
import { value } from "../lib/content.js";
import { h, clear, t, md, page, section, table, when, notice, showError, field } from "./ui.js";

/* The server sends stable blocker codes; each has an editable label. */
const BLOCKERS = {
  workflow_open: "purge.blocker.open",
  sent_not_closed: "purge.blocker.notClosed",
  leadership_open: "purge.blocker.review",
  mail_pending: "purge.blocker.mail",
  escalated_excluded: "purge.blocker.escalated",
};
const blockerText = (b) => (BLOCKERS[b] && typeof value(BLOCKERS[b]) === "string" ? t(BLOCKERS[b]) : b);

/* A past purge's selection as plain name-and-value lines (the workflow review, 3 December
 * 2026): what was chosen, in the filter's own words — not the stored text of the record.
 * The stored record itself is untouched. A name this screen doesn't know still shows,
 * with its stored value, so nothing is hidden. */
const SELECTION_LINES = [
  ["completedOnly", "purge.filter.completed", (v) => t(v ? "purge.yes" : "purge.no")],
  ["includeClosedFlagged", "purge.filter.includeFlagged", (v) => t(v ? "purge.yes" : "purge.no")],
  ["olderThanDays", "purge.filter.olderThan", (v) => (v === null || v === undefined ? t("purge.ledger.noLimit") : String(v))],
];
function selectionCell(sel) {
  if (!sel || typeof sel !== "object") return "—";
  const known = new Set(SELECTION_LINES.map(([k]) => k));
  const lines = SELECTION_LINES.filter(([k]) => k in sel).map(([k, label, show]) =>
    h("li", {}, h("span", { class: "muted" }, `${t(label)}:`), " ", show(sel[k])));
  for (const [k, v] of Object.entries(sel)) if (!known.has(k)) lines.push(h("li", {}, h("span", { class: "muted" }, `${k}:`), " ", typeof v === "object" ? JSON.stringify(v) : String(v)));
  return lines.length ? h("ul", { class: "small selection-lines" }, lines) : "—";
}

async function render(ctx) {
  const completed = h("input", { type: "checkbox", id: "pg-completed", checked: true });
  const flagged = h("input", { type: "checkbox", id: "pg-flagged" });
  const older = h("input", { type: "number", id: "pg-older", min: 0, max: 3650, step: 1 });
  const previewBtn = h("button", { type: "submit", class: "btn btn-primary" }, t("purge.preview"));
  const result = h("div", { "aria-live": "polite" });
  const ledgerBox = h("div");

  const selection = () => ({ completedOnly: completed.checked, includeClosedFlagged: flagged.checked, olderThanDays: older.value ? Number(older.value) : null });

  async function loadLedger() {
    try {
      const r = await call("purge.ledger");
      clear(ledgerBox);
      ledgerBox.appendChild(table([
        { label: t("purge.ledger.col.id"), sort: (p) => p.id, cell: (p) => h("code", {}, p.id) },
        { label: t("purge.ledger.col.at"), sort: (p) => p.performed_at, cell: (p) => when(p.performed_at) },
        { label: t("purge.ledger.col.by"), sort: (p) => p.performed_by, cell: (p) => p.performed_by },
        { label: t("purge.ledger.col.count"), sort: (p) => p.case_count, cell: (p) => String(p.case_count) },
        { label: t("purge.ledger.col.selection"), cell: (p) => selectionCell(p.selection) },
      ], r.purges || [], { caption: t("purge.ledger.heading"), empty: t("purge.ledger.empty") }));
    } catch (e) { showError(e, ledgerBox); }
  }

  function drawPreview(p) {
    clear(result);
    result.appendChild(h("ul", { class: "stat-list" },
      h("li", {}, h("span", { class: "stat-n" }, String(p.purgeable)), " ", t("purge.preview.purgeable")),
      h("li", {}, h("span", { class: "stat-n" }, String(p.blocked)), " ", t("purge.preview.blockedCount")),
      h("li", {}, h("span", { class: "stat-n" }, String(p.linksAndSessions)), " ", t("purge.preview.linksShort"))));
    result.appendChild(h("p", {}, t("purge.preview.count", { count: String(p.purgeable) })));
    if (p.linksAndSessions) result.appendChild(h("p", {}, t("purge.preview.links", { count: String(p.linksAndSessions) })));
    result.appendChild(h("p", {}, t("purge.preview.stores")));
    result.appendChild(table([
      { label: t("purge.col.spill"), sort: (i) => i.spillId, cell: (i) => i.spillId },
      { label: t("purge.col.status"), sort: (i) => t(`status.case.${i.status}`), cell: (i) => t(`status.case.${i.status}`) },
      { label: t("purge.col.closed"), sort: (i) => i.closedAt || "", cell: (i) => (i.closedAt ? when(i.closedAt) : "—") },
      { label: t("purge.col.escalated"), sort: (i) => (i.escalated ? t("purge.yes") : t("purge.no")), cell: (i) => (i.escalated ? t("purge.yes") : t("purge.no")) },
      { label: t("purge.col.test"), cell: (i) => (i.test ? t("purge.yes") : "") },
      { label: t("purge.col.links"), sort: (i) => i.liveLinks + i.liveSessions, cell: (i) => String(i.liveLinks + i.liveSessions) },
      { label: t("purge.col.blockers"), cell: (i) => ((i.blockerCodes || []).length
        ? h("ul", { class: "small" }, i.blockerCodes.map((b) => h("li", {}, t("purge.preview.blocked", { reason: blockerText(b) }))))
        : h("span", { class: "badge badge-warn" }, t("purge.col.willPurge"))) },
    ], p.items || [], { caption: t("purge.preview.heading"), empty: t("purge.preview.none") }));

    if (!ctx.can("purge.execute")) { result.appendChild(h("p", { class: "alert alert-info" }, t("purge.noPermission"))); return; }
    if (!p.purgeable) return;
    const phrase = h("input", { type: "text", id: "pg-confirm", autocomplete: "off", spellcheck: "false" });
    const note = h("input", { type: "text", id: "pg-note", maxlength: 300 });
    const go = h("button", { type: "button", class: "btn btn-danger", disabled: true }, t("purge.confirm.button"));
    const out = h("div", { "aria-live": "polite" });
    phrase.addEventListener("input", () => { go.disabled = phrase.value.trim() !== p.confirmPhrase; });
    go.addEventListener("click", async () => {
      go.disabled = true;
      go.textContent = t("portal.working");
      try {
        const r = await call("purge.execute", { selection: p.selection, previewHash: p.previewHash, confirm: phrase.value.trim(), note: note.value });
        clear(result);
        result.appendChild(notice(t("purge.done", { count: String(r.count), id: r.purgeId })));
        loadLedger();
      } catch (e) { showError(e, out); go.disabled = false; go.textContent = t("purge.confirm.button"); }
    });
    result.appendChild(section(t("purge.confirm.heading"),
      h("div", { class: "alert alert-error", html: md("purge.limits") }),
      h("p", { class: "deadline" }, t("purge.final")),
      field("pg-confirm", t("purge.confirm.label", { phrase: p.confirmPhrase }), phrase, "", { required: true }),
      field("pg-note", t("purge.note"), note),
      h("div", { class: "btn-row btn-row-end" }, go), out));
  }

  const form = h("form", { class: "stack" },
    h("label", { class: "check", for: "pg-completed" }, completed, h("span", {}, t("purge.filter.completed"))),
    h("label", { class: "check", for: "pg-flagged" }, flagged, h("span", {}, t("purge.filter.includeFlagged"))),
    field("pg-older", t("purge.filter.olderThan"), older, t("purge.filter.olderHelp")),
    h("div", { class: "btn-row btn-row-end" }, previewBtn));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    previewBtn.disabled = true;
    previewBtn.textContent = t("portal.checking");
    try { drawPreview(await call("purge.preview", { selection: selection() })); }
    catch (err) { showError(err, result); }
    finally { previewBtn.disabled = false; previewBtn.textContent = t("purge.preview"); }
  });

  loadLedger();
  page(t("purge.heading"),
    h("div", { class: "card card-quiet" }, h("div", { html: md("purge.help") }), h("div", { class: "alert alert-info", html: md("purge.limits") })),
    section(t("purge.filter.heading"), form),
    h("section", { class: "card", "aria-labelledby": "pg-preview-h" }, h("h2", { id: "pg-preview-h" }, t("purge.preview.heading")), result),
    section(t("purge.ledger.heading"), ledgerBox));
}

export const routes = [
  { pattern: /^\/purge$/, render, caps: ["purge.preview"] },
];
