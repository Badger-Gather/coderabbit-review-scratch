/* The Held view: emails someone chose to hold instead of sending — look at them, then release or
 * discard them. One component, drawn in two places (the combine, 3 December 2026): as a fold of
 * Tools › Mail › Mail Queue for Operations, and as the whole page at #/held for everyone else —
 * Membership releasing what Membership held, and anyone what they held themselves. The Held Mail
 * tab that used to sit beside the queue is gone; #/held stays, because the morning held-mail
 * email links there, and for someone who may open the queue it lands on the queue's fold.
 *
 * Every read and action goes through the held.* actions, whose scope the server narrows to what
 * the caller may see (netlify/lib/domain/held-mail.mjs › heldScope): Operations sees every held
 * email, Membership sees applicant and Student Supporter mail whoever held it, anyone sees what
 * they held themselves. Nothing here widens that, and nothing here is the guard. Release here is
 * the one release: the queue's own row Release (ops.mail.release) went with the combine. */

import { call } from "../lib/api.js";
import { h, t, table, tableRow, whenBrief, notice, showError, confirmDialog, seeEmailIcon } from "./ui.js";
import { showEmails } from "./mail-preview.js";
import { kindLabel, groupLabel } from "./receipts.js";

/* The held emails this person may see, with the bar and the list to work them. Returns the nodes
 * and how many emails stand held, so the queue can name its fold. */
export async function heldView(ctx) {
  const r = await call("held.list");
  let rows = r.messages || [];
  const out = h("div", { "aria-live": "polite", tabindex: "-1" });
  const boxes = new Map(rows.map((m) => [m.id, h("input", { type: "checkbox", id: `held-${m.id}`, value: m.id, "aria-label": t("portal.held.tickOne", { kind: kindLabel(m.kind), to: m.to || "—" }) })]));
  const picked = () => rows.filter((m) => boxes.get(m.id).checked).map((m) => m.id);
  const all = h("input", { type: "checkbox", id: "held-all" });
  all.addEventListener("change", () => { for (const m of rows) boxes.get(m.id).checked = all.checked; recount(); });
  for (const b of boxes.values()) b.addEventListener("change", () => { all.checked = rows.every((m) => boxes.get(m.id).checked); recount(); });
  const releasedText = (x) => t(`portal.held.released.${x.mode === "paused" ? "paused" : "go"}`, { n: String(x.released) });

  /* Released or discarded emails leave the list where they stand; the rest of the page stays as it was (the owner,
   * 11 October 2026, of the mail queue: "without it having to refresh the entire thing", and "similar functions in
   * held mail"). Focus moves to the next email's ID, or to what happened when none is left. */
  const trs = new Map();
  const drop = (ids, text) => {
    const gone = new Set(ids);
    const at = rows.findIndex((m) => gone.has(m.id));
    for (const id of gone) { if (trs.get(id)) trs.get(id).remove(); trs.delete(id); boxes.delete(id); }
    // A kind group whose last email has gone loses its heading row too.
    for (const body of list.querySelectorAll("tbody")) if (!body.querySelector("tr:not(.held-group)")) body.remove();
    rows = rows.filter((m) => !gone.has(m.id));
    all.checked = false;
    recount();
    out.replaceChildren(notice(text));
    if (!rows.length) { list.replaceWith(table(cols, [], { empty: t("portal.held.none") })); actions.hidden = true; }
    const next = rows[Math.max(0, Math.min(at, rows.length - 1))];
    const target = next && trs.get(next.id) && trs.get(next.id).querySelector(".mail-id");
    (target || out).focus();
  };
  const busy = async (btn, work, words = t("portal.working")) => {
    const old = [...btn.childNodes];
    btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(words);
    try { await work(); } catch (e) { showError(e, out); }
    finally { if (btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };

  const look = h("button", { type: "button", class: "btn btn-secondary" });
  look.addEventListener("click", async () => {
    const ids = picked();
    if (!ids.length) return;
    await busy(look, async () => showEmails(await call("held.view", { ids: ids.slice(0, 25) }), look, { title: () => t("portal.held.viewTitle"), picked: ids.length }));
    recount();
  });
  const release = h("button", { type: "button", class: "btn btn-primary" });
  release.addEventListener("click", async () => {
    const ids = picked();
    if (!ids.length) return;
    if (!(await confirmDialog({ title: () => t("portal.held.release"), body: () => t("portal.held.releaseConfirm", { n: String(ids.length) }), confirmLabel: () => t("portal.held.release") }))) return;
    await busy(release, async () => { const x = await call("held.release", { ids }); drop(x.ids || ids, releasedText(x)); }, t("portal.sending"));
    recount();
  });
  const discard = h("button", { type: "button", class: "btn btn-danger" });
  discard.addEventListener("click", async () => {
    const ids = picked();
    if (!ids.length) return;
    if (!(await confirmDialog({ title: () => t("portal.held.discard"), body: () => t("portal.held.discardConfirm", { n: String(ids.length) }), confirmLabel: () => t("portal.held.discard"), danger: true }))) return;
    await busy(discard, async () => { const x = await call("held.discard", { ids }); drop(x.ids || ids, t("portal.held.discarded", { n: String(x.discarded) })); });
    recount();
  });
  /* The bar names how many emails are ticked and stays greyed until at least one is (the owner's pick,
   * 25 November 2026: no Release All / Discard All buttons — the header tick above the list ticks every
   * row instead). With none ticked the words carry no count. busy() restores a button's words and enabled
   * state when it finishes, so each handler recounts after its busy() to land on the current count. */
  const selWords = (key, n) => (n ? t(key, { n: String(n) }) : t(key, { n: "" }).replace(/ +/g, " "));
  const recount = () => {
    const n = picked().length;
    look.disabled = release.disabled = discard.disabled = !n;
    look.textContent = selWords("portal.held.lookSelected", n);
    release.textContent = selWords("portal.held.releaseSelected", n);
    discard.textContent = selWords("portal.held.discardSelected", n);
  };
  recount();

  // The emails' numbers (OM-0142) stay hidden until this box is ticked (the owner,
  // 17 November 2026) — the same checkbox as the Mail queue. Actions keep using m.id.
  let showIds = false;
  const shownId = (m) => m.displayId || m.id;
  const showIdsBox = h("input", { type: "checkbox", id: "held-show-ids" });
  const showIdsToggle = h("label", { class: "check", for: "held-show-ids" }, showIdsBox, h("span", {}, t("ops.queue.showIds")));
  showIdsBox.addEventListener("change", () => {
    showIds = showIdsBox.checked;
    for (const m of rows) { const tr = trs.get(m.id); if (tr) { const next = tableRow(cols, m); tr.replaceWith(next); trs.set(m.id, next); } }
  });

  // One email at a time, from its own row.
  const releaseOne = async (m, btn) => {
    if (!(await confirmDialog({ title: () => t("portal.held.release"), body: () => t("portal.held.releaseOneConfirm"), confirmLabel: () => t("portal.held.release") }))) return;
    busy(btn, async () => { const x = await call("held.release", { ids: [m.id] }); drop([m.id], t(`portal.held.releasedOne.${x.mode === "paused" ? "paused" : "go"}`, { id: shownId(m) })); }, t("portal.sending"));
  };
  const discardOne = async (m, btn) => {
    if (!(await confirmDialog({ title: () => t("portal.held.discard"), body: () => t("portal.held.discardOneConfirm"), confirmLabel: () => t("portal.held.discard"), danger: true }))) return;
    busy(btn, async () => { await call("held.discard", { ids: [m.id] }); drop([m.id], t("portal.held.discardedOne", { id: shownId(m) })); });
  };
  const viewOne = (m, btn) => busy(btn, async () => showEmails(await call("held.view", { ids: [m.id] }), btn, { title: () => t("portal.mailPreview.viewOne", { id: shownId(m) }) }));

  const to = (m) => {
    const name = m.to || (m.recipientKind === "submitter" ? t("portal.receipt.toSpiller") : "—");
    const href = m.applicantId ? `#/applicants/${m.applicantId}` : null;
    return h("span", { class: "cluster" }, href ? h("a", { href, "data-data": "" }, name) : h("span", { "data-data": "" }, name), " ",
      m.isTest ? h("span", { class: "badge badge-warn" }, t("applicants.test")) : null);
  };
  const cols = [
    { label: h("label", { class: "check", for: all.id }, all, h("span", { class: "visually-hidden" }, t("portal.held.tickAll"))), cell: (m) => boxes.get(m.id) },
    { label: t("portal.held.col.id"), cell: (m) => h("button", { type: "button", class: "btn-link mail-id", "aria-label": t("portal.mailPreview.viewOneLabel", { id: shownId(m) }), title: t("ops.queue.viewEmail"), onclick: (e) => viewOne(m, e.currentTarget) }, showIds ? h("code", {}, shownId(m)) : seeEmailIcon()) },
    { label: t("portal.held.col.kind"), cell: (m) => kindLabel(m.kind) },
    { label: t("portal.held.col.to"), cell: to },
    { label: t("portal.held.col.by"), cell: (m) => (m.heldBy ? h("span", { "data-data": "" }, m.heldBy) : "—") },
    { label: t("portal.held.col.at"), cell: (m) => whenBrief(m.heldAt || m.createdAt) },
    { label: t("portal.held.col.goes"), cell: (m) => (m.notBefore && new Date(m.notBefore).getTime() > Date.now() + 60000 ? t("portal.held.goesLater", { when: whenBrief(m.notBefore) }) : t("portal.held.goesNow")) },
    { label: t("portal.held.col.actions"), cell: (m) => h("div", { class: "btn-row row-actions" },
      h("button", { type: "button", class: "btn btn-primary btn-small", onclick: (e) => releaseOne(m, e.currentTarget) }, t("portal.held.release")),
      h("button", { type: "button", class: "btn btn-danger btn-small", onclick: (e) => discardOne(m, e.currentTarget) }, t("portal.held.discard"))) },
  ];
  /* Grouped by kind (the grouping audit, 28 November 2026): one body per kind under a heading
   * row naming the kind — the permissions table's shape — and no Held badge on any row, on a
   * view already named Held Mail. Kinds run in the order their first email sits in the list. */
  const heldTable = (ms) => {
    if (!ms.length) return table(cols, [], { empty: t("portal.held.none") });
    const kinds = new Map();
    for (const m of ms) { if (!kinds.has(m.kind)) kinds.set(m.kind, []); kinds.get(m.kind).push(m); }
    return h("div", { class: "table-wrap" },
      h("table", {},
        h("caption", { class: "visually-hidden" }, t("portal.held.heading")),
        h("thead", {}, h("tr", {}, cols.map((c) => h("th", { scope: "col" }, c.label)))),
        [...kinds].map(([kind, group]) => h("tbody", {},
          h("tr", { class: "held-group" }, h("th", { scope: "colgroup", colspan: String(cols.length) }, h("span", {}, groupLabel(kind)))),
          group.map((m) => { const tr = tableRow(cols, m); trs.set(m.id, tr); return tr; })))));
  };
  const list = heldTable(rows);
  const actions = h("div", { class: "btn-row" }, release, look, discard, showIdsToggle);
  actions.hidden = !rows.length;
  return { count: rows.length, nodes: [actions, out, list] };
}
