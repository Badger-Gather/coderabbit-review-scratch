/* Email receipts: the emails a screen is about, one line each, with a plain answer to "did it go?".
 * "Sent" means the mail service accepted it; nothing here claims it was read. While something is
 * still waiting to go, the list checks again every few seconds for a few minutes and says out loud
 * when each one goes. Addresses are never shown. An email's number (OM-0142, the number people
 * cite) is behind the list's "Show Email IDs" checkbox (the owner, 17 November 2026); the random
 * ID printed at the foot of the email itself is not shown here. Emails sent as one round (the
 * offers to a round of supporters, their acceptance confirmations) share one card per kind,
 * headed by the kind's plural name, with the lines every email in the round shares said once
 * at the top; a kind with a single email keeps its own card. A screen that asks for it (the
 * practice attempt's Delivery section) also groups by the send round itself: emails of
 * different kinds made together, to the same person, share one card, with the lines the round
 * shares said once at the top and each email keeping its own kind on its own line. */

import { h, t, whenShort, statusLabel, reasonText, announce } from "./ui.js";
import { value } from "../lib/content.js";

const WAITING = new Set(["queued", "claimed"]);
const TONE = { sent: "ok", failed: "danger", uncertain: "warn", held: "warn", queued: "primary", claimed: "primary", scheduled: "", suppressed: "", cancelled: "" };
const ICON = { sent: "✓", failed: "✗", uncertain: "?", held: "Ⅱ", queued: "…", claimed: "…", scheduled: "◷", suppressed: "–", cancelled: "–" };
const POLL_MS = 8000;
const POLL_FOR_MS = 3 * 60 * 1000;
const JUST_NOW_MS = 2 * 60 * 1000;

export const kindLabel = (kind) => (typeof value(`coord.kind.${kind}`) === "string" ? t(`coord.kind.${kind}`) : String(kind || "").replace(/_/g, " "));
// The heading over a round of one kind: the plural name where one is written, else the
// singular name with an "s" on the end.
export const groupLabel = (kind) => (typeof value(`coord.kindPlural.${kind}`) === "string" ? t(`coord.kindPlural.${kind}`) : `${kindLabel(kind)}s`);
// A reminder queued for later is "scheduled", not "waiting to go".
const stateOf = (m) => (m.status === "queued" && m.not_before && new Date(m.not_before).getTime() > Date.now() + 60000 ? "scheduled" : m.status);
const dueNow = (m) => WAITING.has(stateOf(m));
// Newest first; among emails made together, the one going first (a reminder for later goes below).
const order = (rows) => [...(rows || [])].sort((a, b) => (new Date(b.created_at) - new Date(a.created_at))
  || (new Date(a.not_before || a.created_at) - new Date(b.not_before || b.created_at)));

function stateText(m) {
  const s = stateOf(m);
  if (s === "sent") return t("portal.receipt.sent", { when: whenShort(m.sent_at) });
  if (s === "scheduled") return t("portal.receipt.scheduled", { when: whenShort(m.not_before) });
  if (s === "queued" || s === "claimed") return t("portal.receipt.sending");
  if (s === "failed") return t("portal.receipt.failed", { reason: reasonText(m.last_error) || statusLabel("outbound", "failed") });
  if (s === "suppressed") return t("portal.receipt.suppressed", { reason: reasonText(m.suppressed_reason) || statusLabel("outbound", "suppressed") });
  return statusLabel("outbound", s);
}

function copyButton(id) {
  const b = h("button", { type: "button", class: "btn btn-secondary btn-small receipt-copy", "aria-label": t("portal.receipt.copyLabel", { id }) }, t("portal.receipt.copy"));
  b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(id); announce(t("portal.receipt.copied", { id })); b.textContent = t("portal.receipt.copied", { id }); }
    catch {
      const code = b.parentElement && b.parentElement.querySelector("code");
      if (code) { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    }
  });
  return b;
}

// The number a person cites for an email; a row drawn before the numbering carries none and
// falls back to the email's own ID.
const shownId = (m) => m.display_id || m.displayId || m.id;
let receiptsSeq = 0;

/* Opening the email itself, where a screen offers it (the case's Messages and History): a View
 * button on the row, and the row itself answers a press. A press on a control inside the row
 * (the ID's Copy button) is that control's, not the row's. */
function viewButton(m, onView) {
  const b = h("button", { type: "button", class: "btn btn-secondary btn-small receipt-view" }, t("portal.receipt.view"));
  b.addEventListener("click", () => onView(m, b));
  return b;
}
function makeViewable(li, m, onView) {
  li.classList.add("receipt-viewable");
  li.addEventListener("click", (e) => { if (!e.target.closest("button, a, input, label, select, textarea")) onView(m, li); });
}

/* A screen's own actions on one email, drawn under its lines: the controls the screen offers
 * for this email's state (the case page's delivery actions). The screen decides which emails
 * get which controls; refreshList redraws the list from the screen's own data once an action
 * has landed. Nothing here when the screen offers none. */
function actionRow(m, actions, refreshList) {
  if (!actions) return null;
  const b = actions(m, refreshList) || [];
  return b.length ? h("div", { class: "receipt-actions" }, b) : null;
}

function row(m, { recipient, showIds = false, onView = null, actions = null, refreshList = null } = {}) {
  const s = stateOf(m);
  const fresh = m.created_at && Date.now() - new Date(m.created_at).getTime() < JUST_NOW_MS;
  const who = recipient ? recipient(m) : "";
  const bounce = m.delivery_status && m.delivery_status !== "unknown"
    ? h("p", { class: "receipt-bounce" }, t(`portal.receipt.${m.delivery_status === "bounced" ? "bounced" : "delayed"}`, { detail: m.delivery_detail || "" })) : null;
  const li = h("li", { class: `receipt receipt-${TONE[s] || "plain"}${fresh ? " receipt-new" : ""}`, "data-id": m.id },
    h("span", { class: "receipt-icon", "aria-hidden": "true" }, ICON[s] || "•"),
    h("div", { class: "receipt-main" },
      h("p", { class: "receipt-title" }, h("strong", {}, kindLabel(m.kind)),
        who ? h("span", { class: "muted" }, ` · ${who}`) : null,
        m.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
        fresh ? h("span", { class: "badge badge-primary" }, t("portal.receipt.new")) : null,
        onView ? viewButton(m, onView) : null),
      h("p", { class: "receipt-state" }, s === "sent" ? h("strong", {}, stateText(m)) : stateText(m)),
      bounce,
      h("p", { class: "receipt-meta small muted" },
        ...(showIds ? [t("portal.receipt.idLabel"), " ", h("code", { class: "receipt-id" }, shownId(m)), " ", copyButton(shownId(m))] : []),
        h("span", {}, `${showIds ? " · " : ""}${t("portal.receipt.created", { when: whenShort(m.created_at) })}`),
        m.attempts > 1 ? h("span", {}, ` · ${t("portal.receipt.attempts", { n: String(m.attempts) })}`) : null),
      actionRow(m, actions, refreshList)));
  if (onView) makeViewable(li, m, onView);
  return li;
}

// The line under a row's state, as plain text so a group can compare it word for word: when
// the email was made, and how many tries it took.
const metaText = (m) => `${t("portal.receipt.created", { when: whenShort(m.created_at) })}${m.attempts > 1 ? ` · ${t("portal.receipt.attempts", { n: String(m.attempts) })}` : ""}`;

/* One message inside a group card: the row's content without its own card border, and without
 * the lines the group already says once for every row (liftState / liftMeta). */
function compactRow(m, { recipient, showIds = false, liftState = false, liftMeta = false, onView = null, actions = null, refreshList = null } = {}) {
  const s = stateOf(m);
  const fresh = m.created_at && Date.now() - new Date(m.created_at).getTime() < JUST_NOW_MS;
  const who = recipient ? recipient(m) : "";
  const bounce = m.delivery_status && m.delivery_status !== "unknown"
    ? h("p", { class: "receipt-bounce" }, t(`portal.receipt.${m.delivery_status === "bounced" ? "bounced" : "delayed"}`, { detail: m.delivery_detail || "" })) : null;
  const li = h("li", { class: `receipt-compact receipt-${TONE[s] || "plain"}${fresh ? " receipt-new" : ""}`, "data-id": m.id },
    h("span", { class: "receipt-icon", "aria-hidden": "true" }, ICON[s] || "•"),
    h("div", { class: "receipt-main" },
      h("p", { class: "receipt-title" }, h("strong", {}, kindLabel(m.kind)),
        who ? h("span", { class: "muted" }, ` · ${who}`) : null,
        m.is_test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null,
        fresh ? h("span", { class: "badge badge-primary" }, t("portal.receipt.new")) : null,
        onView ? viewButton(m, onView) : null),
      liftState ? null : h("p", { class: "receipt-state" }, s === "sent" ? h("strong", {}, stateText(m)) : stateText(m)),
      bounce,
      (showIds || !liftMeta) ? h("p", { class: "receipt-meta small muted" },
        ...(showIds ? [t("portal.receipt.idLabel"), " ", h("code", { class: "receipt-id" }, shownId(m)), " ", copyButton(shownId(m))] : []),
        h("span", {}, `${showIds ? " · " : ""}${t("portal.receipt.created", { when: whenShort(m.created_at) })}`),
        m.attempts > 1 ? h("span", {}, ` · ${t("portal.receipt.attempts", { n: String(m.attempts) })}`) : null) : null,
      actionRow(m, actions, refreshList)));
  if (onView) makeViewable(li, m, onView);
  return li;
}

/* What a group can say once instead of on every row: the state line when every row shares it
 * word for word, and the made line when every row shares it (and IDs are hidden — when IDs
 * show, each row's made line carries its own ID, so no row's line is lifted). A row whose
 * line differs from the others keeps its own line. */
function sharedLines(rows, showIds) {
  const states = rows.map((m) => stateText(m));
  const sharedState = states.every((x) => x === states[0]) ? states[0] : null;
  const metas = rows.map((m) => metaText(m));
  const sharedMeta = !showIds && metas.every((x) => x === metas[0]) ? metas[0] : null;
  const tone = sharedState ? (TONE[stateOf(rows[0])] || "plain") : "plain";
  const stateNode = sharedState
    ? h("p", { class: "receipt-state receipt-group-state" }, stateOf(rows[0]) === "sent" ? h("strong", {}, sharedState) : sharedState) : null;
  const metaNode = sharedMeta ? h("p", { class: "receipt-meta small muted" }, sharedMeta) : null;
  return { sharedState, sharedMeta, tone, stateNode, metaNode };
}

function groupBlock(rows, { recipient, showIds, onView = null, actions = null, refreshList = null }) {
  const { sharedState, sharedMeta, tone, stateNode, metaNode } = sharedLines(rows, showIds);
  return h("li", { class: `receipt-group receipt-${tone}` },
    h("h4", { class: "receipt-group-h" }, groupLabel(rows[0].kind)),
    stateNode, metaNode,
    h("ul", { class: "receipt-sublist" }, rows.map((m) => compactRow(m, {
      recipient, showIds, liftState: !!sharedState, liftMeta: !!sharedMeta, onView, actions, refreshList,
    }))));
}

/* One card for a send round of different kinds: no kind heading — the lines the round shares
 * head the card, and each email inside keeps its own kind on its own line. */
function roundBlock(rows, { recipient, showIds, onView = null, actions = null, refreshList = null }) {
  const { sharedState, sharedMeta, tone, stateNode, metaNode } = sharedLines(rows, showIds);
  return h("li", { class: `receipt-group receipt-${tone}` },
    stateNode, metaNode,
    h("ul", { class: "receipt-sublist" }, rows.map((m) => compactRow(m, {
      recipient, showIds, liftState: !!sharedState, liftMeta: !!sharedMeta, onView, actions, refreshList,
    }))));
}

function summary(rows) {
  const n = (f) => rows.filter(f).length;
  const parts = [
    [n((m) => m.status === "sent"), "portal.receipt.count.sent"],
    [n(dueNow), "portal.receipt.count.sending"],
    [n((m) => stateOf(m) === "scheduled"), "portal.receipt.count.scheduled"],
    [n((m) => m.status === "held"), "portal.receipt.count.held"],
    [n((m) => ["failed", "uncertain"].includes(m.status) || (m.delivery_status && m.delivery_status !== "unknown")), "portal.receipt.count.problem"],
  ].filter(([c]) => c > 0);
  return parts.map(([c, k]) => t(k, { n: String(c) })).join(" · ");
}

/**
 * @param rows       outbound rows: {id, kind, status, created_at, not_before, sent_at, attempts, last_error,
 *                   suppressed_reason, delivery_status, delivery_detail, is_test}
 * @param refresh    async () => fresh rows (the screen's own data call); enables "Check again" and the
 *                   automatic re-check while something is waiting to go
 * @param recipient  (row) => a name to show (never an address)
 * @param onView     (row, element) => void: offer the email itself on each row — a View button,
 *                   and the row answers a press (the case's Messages and History)
 * @param actions    (row, refreshList) => button[]: the screen's own actions on each email,
 *                   drawn under its lines (the case page's delivery actions); refreshList
 *                   redraws the list from the screen's own data once an action has landed
 * @param rounds     also group by send round: emails of different kinds made at the same shown
 *                   moment, to the same person, share one card (the practice attempt's Delivery)
 */
export function emailReceipts(rows, { refresh = null, recipient = null, empty = t("portal.receipt.none"), onView = null, actions = null, rounds = false } = {}) {
  let list = order(rows);
  let showIds = false;
  const head = h("p", { class: "receipt-summary", "aria-live": "polite" });
  const ul = h("ul", { class: "receipt-list" });
  const checkBtn = refresh ? h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("portal.receipt.check")) : null;
  const idBox = h("input", { type: "checkbox", id: `receipts-show-ids-${++receiptsSeq}` });
  idBox.addEventListener("change", () => { showIds = idBox.checked; draw(); });
  // The IDs switch is the portal's pill toggle (the same one Today and the Mail Queue use),
  // sitting with the Refresh button at the head's right-hand end.
  const idToggle = h("label", { class: "pill-toggle", for: idBox.id }, idBox, h("span", {}, t("ops.queue.showIds")));
  const box = h("div", { class: "receipts" }, h("div", { class: "receipt-head" }, head, h("span", { class: "receipt-tools" }, idToggle, checkBtn)), ul);

  // What an action on a row asks for once it has landed: the list drawn again from the
  // screen's own data, the same re-check the Check button runs.
  const refreshList = async () => { if (refresh) await check(); };

  function draw() {
    head.textContent = list.length ? summary(list) : "";
    if (!list.length) { ul.replaceChildren(h("li", { class: "muted" }, empty)); return; }
    /* Send rounds first, where the screen asks for them: emails made at the same shown moment,
     * to the same person, spanning more than one kind, and sharing at least one line word for
     * word become one card. A round of a single kind is left to the kind grouping below. */
    const roundAt = new Map();
    const inRound = new Set();
    if (rounds) {
      const byKey = new Map();
      for (const m of list) {
        const key = `${whenShort(m.created_at)}|${recipient ? recipient(m) : ""}`;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(m);
      }
      for (const grows of byKey.values()) {
        if (grows.length < 2 || new Set(grows.map((m) => m.kind)).size < 2) continue;
        const { sharedState, sharedMeta } = sharedLines(grows, showIds);
        if (!sharedState && !sharedMeta) continue;
        roundAt.set(grows[0].id, grows);
        for (const m of grows) inRound.add(m.id);
      }
    }
    /* One card per kind: messages of a kind group together at the place the first of them
     * sits in the list; a kind with a single message draws as its own full card. */
    const groups = new Map();
    for (const m of list) {
      if (inRound.has(m.id)) continue;
      if (!groups.has(m.kind)) groups.set(m.kind, []);
      groups.get(m.kind).push(m);
    }
    const nodes = [];
    const emitted = new Set();
    for (const m of list) {
      if (roundAt.has(m.id)) { nodes.push(roundBlock(roundAt.get(m.id), { recipient, showIds, onView, actions, refreshList })); continue; }
      if (inRound.has(m.id) || emitted.has(m.kind)) continue;
      emitted.add(m.kind);
      const grows = groups.get(m.kind);
      nodes.push(grows.length < 2 ? row(grows[0], { recipient, showIds, onView, actions, refreshList }) : groupBlock(grows, { recipient, showIds, onView, actions, refreshList }));
    }
    ul.replaceChildren(...nodes);
  }
  async function check() {
    const before = new Map(list.map((m) => [m.id, m.status]));
    const fresh = await refresh();
    list = order(fresh);
    draw();
    for (const m of list) {
      const was = before.get(m.id);
      if (was && was !== m.status && WAITING.has(was)) {
        announce(m.status === "sent" ? t("portal.receipt.nowSent", { id: shownId(m) }) : t("portal.receipt.nowStatus", { id: shownId(m), status: statusLabel("outbound", m.status) }));
      }
    }
  }
  if (checkBtn) {
    checkBtn.addEventListener("click", async () => {
      checkBtn.disabled = true;
      checkBtn.textContent = t("portal.checking");
      try { await check(); } catch { /* the next check tries again */ } finally { checkBtn.disabled = false; checkBtn.textContent = t("portal.receipt.check"); }
    });
    // While anything is due to go now, look again every few seconds, for a few minutes, while on screen.
    const started = Date.now();
    const tick = async () => {
      if (!box.isConnected && Date.now() - started > 2000) return;
      if (list.some(dueNow) && Date.now() - started < POLL_FOR_MS) {
        try { await check(); } catch { /* keep going */ }
        setTimeout(tick, POLL_MS);
      }
    };
    if (list.some(dueNow)) setTimeout(tick, POLL_MS);
  }
  draw();
  return box;
}
