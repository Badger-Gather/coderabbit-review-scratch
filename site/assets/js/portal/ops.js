/* Portal screens: Operations (#/ops). Operational settings (guided changes and every setting, each with a reason), role
 * confirmations and what each role can do, integration health, sign-ins, how often emails are opened and bug reports (Admins
 * only), and the activity log. Each tab appears only for the capabilities the server reported; the server checks again.
 * The mail queue (renderQueue below) is drawn by Tools › Mail (mail.js, #/mail): metadata, never an address; an email's body
 * only when its ID is clicked, and one about a SPILL only for someone who may read SPILLs. */

import { call } from "../lib/api.js";
import { loadingState } from "../lib/loading.js";
import { errorText, value } from "../lib/content.js";
import { h, clear, t, md, page, section, table, tableRow, badge, when, whenBrief, whenShort, notice, showError, confirmDialog, field, statusLabel, reasonText, denied, roleTitle, openDialog, closeDialog, listBar, foldCard, landOnSetting, viewAsButton, seeEmailIcon, announce } from "./ui.js";
import { showEmails } from "./mail-preview.js";
import { heldView } from "./held-view.js";
import { TEMPLATES, TEMPLATE_KEYS, loadEmailData } from "../lib/staff-data.js";
import { settingControl } from "./setting-controls.js";
import { tabsMore } from "./menus.js";
import { iconSvg } from "/shared/icons.mjs";
import { OPERATIONS_TABS } from "../lib/staff-data.js";
import { remembered } from "./choices.js";

/* Each tab's section modules load with their tab, not with Operations itself (the speed fixes,
 * 2 December 2026): this file's download was the portal's largest first-click wait, because every
 * tab's editors arrived with whichever tab was opened first. The Settings wizards and sections,
 * the Roles sections, the Recruitment and Announcements editors and the Health run summary now
 * load the way the Testing sections below already did — when their tab is drawn. What stays here
 * is the tabs' shared frame and the All Settings cards; setting-controls.js stays imported
 * because settingCard below is ops.js's own and the module is small. */

const TABS = OPERATIONS_TABS;
const MORE_TABS = TABS.filter(tab=>tab.more).map(tab=>tab.id);
function tabBar(ctx, active) {
  return tabsMore({ label: t("ops.tabsLabel"), active,
    tabs: TABS.filter((x) => ctx.can(...x.caps)).map((x) => ({ id: x.id, label: t(x.key), href: `#/ops/${x.id}`, more: MORE_TABS.includes(x.id) })) });
}

/* Copy for open-ended identifiers (component names, report topics) when a label exists. */
const tOr = (key, fallback) => (typeof value(key) === "string" ? t(key) : fallback);
const componentLabel = (c) => tOr(`ops.component.${c}`, c);
const ago = (iso) => (iso ? whenBrief(iso) : t("ops.health.never"));
const kindLabel = (k) => (k === "test_send" || k === "test_copy" || k === "presser_copy" ? t(`ops.queue.kind.${k}`) : (TEMPLATES[k] && TEMPLATES[k].label) || k);
// A template's name is its definition's label (served with the portal's staff data, lib/staff-data.js), as in the email editor.
const kindCell = (k) => (TEMPLATES[k] ? h("span", { "data-tooling": "" }, kindLabel(k)) : kindLabel(k));

/* ---------------- health ---------------- */

async function renderHealth(ctx) {
  const { runSummary } = await import("./run-summary.js");
  const r = await call("ops.health");
  const out = h("div", { "aria-live": "polite" });
  const parts = [];

  const b = r.build || {};
  const mig = r.migrations || {};
  const migBehind = mig.behind || [];
  const pad3 = (n) => String(n || 0).padStart(3, "0");
  parts.push(section(t("ops.health.versionHeading"),
    h("dl", { class: "profile-list" },
      h("dt", {}, t("ops.health.version")), h("dd", {}, b.version || "—"),
      h("dt", {}, t("ops.health.commit")), h("dd", {}, b.commit ? h("code", {}, b.commit) : "—"),
      h("dt", {}, t("ops.health.built")), h("dd", {}, b.builtAt ? when(b.builtAt) : "—"),
      h("dt", {}, t("ops.health.migrations")), h("dd", {},
        h("span", { class: `badge ${migBehind.length ? "badge-danger" : "badge-ok"}` },
          t("ops.health.migrationsPair", { inBuild: pad3(mig.inBuild), applied: pad3(mig.applied) })))),
    migBehind.length ? h("p", { class: "alert alert-error" }, t("ops.health.migrationsBehind", { list: migBehind.join(", ") })) : null));

  const missing = Object.entries(r.missingConfig || {});
  parts.push(section(t("ops.health.missing"),
    missing.length
      ? h("div", {}, h("p", { class: "alert alert-error" }, t("ops.health.configMissing")),
        table([{ label: t("ops.health.capability"), sort: ([cap]) => tOr(`ops.cap.${cap}`, cap), cell: ([cap]) => tOr(`ops.cap.${cap}`, cap) },
          { label: t("ops.health.values"), cell: ([, names]) => h("code", {}, names.join(", ")) }], missing))
      : h("p", { class: "alert alert-success" }, t("ops.health.configOk")),
    h("p", { class: "help" }, t("ops.health.configHelp"))));

  const env = r.env || {};
  const onOff = (b) => h("span", { class: `badge ${b ? "badge-ok" : "badge-warn"}` }, b ? t("ops.health.on") : t("ops.health.off"));
  const switchInfo = (key, on) => {
    const button = h("button", { type: "button", class: "icon-btn health-info", "aria-label": t("ops.health.info", { name: t(`ops.health.${key}`) }), html: iconSvg("info", { size: 20 }) });
    button.addEventListener("click", () => {
      const close = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.close"));
      const dialog = h("dialog", { class: "dialog", "aria-labelledby": `health-${key}` },
        h("div", { class: "dialog-head" }, h("h2", { id: `health-${key}` }, t(`ops.health.${key}`))),
        h("div", { class: "dialog-body stack" }, h("p", {}, t(`ops.health.info.${key}`)), h("div", { class: "btn-row btn-row-end" }, close)));
      close.addEventListener("click", () => closeDialog(dialog)); dialog.addEventListener("close", () => dialog.remove());
      document.body.appendChild(dialog); openDialog(dialog, button);
    });
    return h("span", { class: "health-switch" }, onOff(on), button);
  };
  parts.push(section(t("ops.health.mailHeading"),
    h("dl", { class: "profile-list" },
      h("dt", {}, t("ops.health.envMode")), h("dd", {}, env.mode || ""),
      h("dt", {}, t("ops.health.envIntake")), h("dd", {}, switchInfo("envIntake", env.intakeEnv)),
      h("dt", {}, t("ops.health.envSending")), h("dd", {}, switchInfo("envSending", env.sendingEnv)),
      h("dt", {}, t("ops.health.envScheduler")), h("dd", {}, switchInfo("envScheduler", env.scheduler)),
      h("dt", {}, t("ops.health.envHourly")), h("dd", {}, switchInfo("envHourly", env.hourlySync)),
      h("dt", {}, t("ops.health.transport")), h("dd", {}, env.transport || ""),
      h("dt", {}, t("ops.mail.mode")), h("dd", {}, t(`ops.mail.mode.${r.mail.mode}`)),
      h("dt", {}, t("ops.health.effective")), h("dd", {}, h("span", { class: `badge ${r.mail.effective === "live" ? "badge-ok" : "badge-warn"}` }, t(`ops.mail.mode.${r.mail.effective}`)))),
    !r.mail.env ? h("p", { class: "alert alert-info" }, t("ops.mail.envOff")) : null));

  const counts = Object.fromEntries((r.queue || []).map((x) => [x.status, x.n]));
  parts.push(section(t("ops.health.queueHeading"),
    h("ul", { class: "stat-list" },
      ["queued", "claimed", "sent", "failed", "uncertain", "suppressed", "cancelled"].map((s) => h("li", {}, h("span", { class: "stat-n" }, String(counts[s] || 0)), " ", statusLabel("outbound", s))),
      h("li", {}, h("span", { class: "stat-n" }, String(r.stalled || 0)), " ", t("ops.health.stalled")),
      h("li", {}, h("span", { class: "stat-n" }, String(r.bounced || 0)), " ", t("ops.health.bounced"))),
    ctx.can("ops.queue") ? h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: "#/mail" }, t("ops.tab.queue"))) : null));

  parts.push(section(t("ops.health.components"),
    table([
      { label: t("ops.health.component"), sort: (c) => componentLabel(c.component), cell: (c) => h("span", {}, componentLabel(c.component), h("br"), h("code", { class: "small muted" }, c.component)) },
      { label: t("ops.health.status"), sort: (c) => (c.last_error_at && (!c.last_success_at || new Date(c.last_error_at) > new Date(c.last_success_at)) ? t("ops.health.attention") : c.last_success_at ? t("ops.health.ok") : t("ops.health.never")), cell: (c) => {
        const bad = c.last_error_at && (!c.last_success_at || new Date(c.last_error_at) > new Date(c.last_success_at));
        return h("span", { class: `badge ${bad ? "badge-danger" : c.last_success_at ? "badge-ok" : "badge-warn"}` }, bad ? t("ops.health.attention") : c.last_success_at ? t("ops.health.ok") : t("ops.health.never"));
      } },
      { label: t("ops.health.lastSuccess"), sort: (c) => c.last_success_at || "", cell: (c) => ago(c.last_success_at) },
      { label: t("ops.health.lastError"), sort: (c) => c.last_error_at || "", cell: (c) => c.last_error_at ? h("span", {}, whenBrief(c.last_error_at), h("br"), h("span", { class: "small" }, c.last_error)) : "—" },
    ], r.components || [], { empty: t("ops.health.noComponents") })));

  const backlog = Object.fromEntries((r.backlog || []).map((b) => [b.topic, Number(b.latest)]));
  parts.push(section(t("ops.health.syncHeading"),
    table([
      { label: t("ops.health.consumer"), sort: (s) => s.consumer, cell: (s) => s.consumer },
      { label: t("ops.health.topic"), sort: (s) => tOr(`ops.topic.${s.topic}`, s.topic), cell: (s) => tOr(`ops.topic.${s.topic}`, s.topic) },
      { label: t("ops.health.lastPull"), sort: (s) => s.last_pull_at || "", cell: (s) => ago(s.last_pull_at) },
      { label: t("ops.health.lastAck"), sort: (s) => s.acked_at || "", cell: (s) => ago(s.acked_at) },
      { label: t("ops.health.backlog"), sort: (s) => Math.max(0, (backlog[s.topic] || 0) - Number(s.acked_seq || 0)), cell: (s) => String(Math.max(0, (backlog[s.topic] || 0) - Number(s.acked_seq || 0))) },
      { label: t("ops.health.errors"), cell: (s) => (s.last_errors && s.last_errors.length ? h("ul", { class: "small" }, s.last_errors.map((e) => h("li", {}, `${e.key || ""} ${e.message || ""}`))) : "—") },
    ], r.sync || [], { empty: t("ops.health.noSync") })));

  const inbound = Object.fromEntries((r.inbound || []).map((x) => [x.status, x.n]));
  const res = r.resources || {};
  parts.push(section(t("ops.health.otherHeading"),
    h("h3", {}, t("ops.health.inboundHeading")),
    h("ul", { class: "stat-list" }, ["imported", "exception", "triage", "ignored", "resolved"].map((s) => h("li", {}, h("span", { class: "stat-n" }, String(inbound[s] || 0)), " ", statusLabel("inbound", s)))),
    h("h3", {}, t("ops.health.resourcesHeading")),
    h("p", {}, h("span", { class: `badge ${res.status === "fresh" ? "badge-ok" : res.status === "stale" ? "badge-warn" : "badge-danger"}` }, t(`ops.health.resources.${res.status || "never"}`)), " ",
      t("ops.health.resourcesStatus", { count: String(res.count || 0), at: res.fetchedAt ? when(res.fetchedAt) : t("ops.health.never"), days: String(res.maxAgeDays || "") })),
    h("h3", {}, t("ops.health.commandsHeading")),
    h("p", {}, t("ops.health.pendingCommands", { count: String(r.pendingCommands || 0) })),
    driveHealth(ctx, r.drive || {}, out)));

  if (ctx.me && ctx.me.master) {
    const c = await call("ops.callers").catch(() => ({ callers: [] }));
    parts.push(section(t("ops.callers.heading"),
      h("p", { class: "help" }, t("ops.callers.help")),
      table([
        { label: t("ops.callers.caller"), sort: (x) => x.callerId, cell: (x) => h("code", { class: "small" }, x.callerId) },
        { label: t("ops.callers.action"), sort: (x) => x.action, cell: (x) => h("code", { class: "small" }, x.action) },
        { label: t("ops.callers.known"), sort: (x) => (x.known ? 0 : 1), cell: (x) => h("span", { class: `badge ${x.known ? "badge-ok" : "badge-danger"}` }, t(x.known ? "ops.callers.known" : "ops.callers.unknown")) },
        { label: t("ops.callers.cadence"), cell: (x) => (x.expectedCadenceMinutes ? t("ops.callers.cadenceMinutes", { n: String(x.expectedCadenceMinutes) }) : "—") },
        { label: t("ops.callers.calls"), sort: (x) => x.count || 0, cell: (x) => String(x.count || 0) },
        { label: t("ops.callers.last"), sort: (x) => x.lastAt || "", cell: (x) => ago(x.lastAt) },
      ], c.callers || [], { empty: t("ops.callers.none") })));
  }

  if (ctx.can("ops.sync")) {
    const syncBtn = h("button", { type: "button", class: "btn btn-primary" }, t("ops.sync.now"));
    const resBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.health.refreshResources"));
    const runIt = async (btn, tasks, words) => {
      btn.disabled = true;
      out.replaceChildren(loadingState(t(words)));
      try {
        const x = await call("ops.sync.run", tasks ? { tasks } : {});
        out.replaceChildren(runSummary(x.results));
      } catch (e) { showError(e, out); }
      finally { btn.disabled = false; }
    };
    const trainBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.training.refresh"));
    const statusBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.readiness.resend"));
    const photosBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.photos.copyAll"));
    syncBtn.addEventListener("click", () => runIt(syncBtn, null, "ops.sync.syncing"));
    photosBtn.addEventListener("click", () => copyPhotos(photosBtn, out, runSummary));
    resBtn.addEventListener("click", () => runIt(resBtn, ["resources:force"], "ops.health.syncingResources"));
    trainBtn.addEventListener("click", () => runIt(trainBtn, ["training:force"], "ops.training.syncing"));
    statusBtn.addEventListener("click", () => runIt(statusBtn, ["readiness:all"], "ops.readiness.syncing"));
    // Sync Now does everything; one part on its own is folded beneath it.
    const helps = [t("ops.training.help"), t("ops.readiness.help")].filter(Boolean).map((x) => h("p", { class: "help" }, x));
    parts.unshift(h("div", { class: "card card-quiet" }, h("div", { class: "btn-row btn-row-end" }, syncBtn),
      h("details", { class: "sync-one" }, h("summary", {}, t("ops.sync.one")), h("div", { class: "btn-row" }, resBtn, trainBtn, statusBtn, photosBtn), helps), out));
  }
  return parts;
}

/* Copy All Photos (actions/admin.mjs › ops.sync.run, `photos:all`): every photo Connect has for someone with SPILL access,
 * copied again. The server does one pass a call (up to 200 people), so this calls again while it says there's
 * more, saying how many so far, then sums the passes into one answer. */
const PHOTO_SUMS = ["stored", "added", "refused", "removed", "linked", "tooBig"];
async function copyPhotos(btn, out, runSummary) {
  btn.disabled = true;
  let total = null;
  try {
    for (let pass = 0, tasks = ["photos:all"]; pass < 40; pass++, tasks = ["photos:more"]) {
      const r = (await call("ops.sync.run", { tasks })).results.photos || {};
      if (!total || r.error) total = { ...total, ...r };
      else {
        for (const k of PHOTO_SUMS) total[k] = (total[k] || 0) + (r[k] || 0);
        Object.assign(total, { more: r.more, held: r.held });
      }
      if (r.error || !r.more) break;
      out.replaceChildren(h("p", { class: "run-lead", role: "status" }, t("ops.photos.copying", { n: String(total.stored || 0) })));
    }
    out.replaceChildren(runSummary({ photos: total }));
  } catch (e) { showError(e, out); }
  finally { btn.disabled = false; }
}

/* Uploads on the onboarding forms, copied to Google Drive by Workbook Sync. */
function driveHealth(ctx, d, out) {
  const stuck = Number(d.stuck) || 0;
  const retry = stuck && ctx.can("ops.sync") ? h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.drive.retry")) : null;
  if (retry) retry.addEventListener("click", async () => {
    retry.disabled = true;
    try { const x = await call("ops.drive.retry"); out.replaceChildren(notice(t("ops.drive.retried", { n: String(x.retried) }))); }
    catch (e) { retry.disabled = false; showError(e, out); }
  });
  return [h("h3", {}, t("ops.drive.heading")),
    h("p", {}, t("ops.drive.status", { waiting: String(Number(d.waiting) || 0) }),
      stuck ? [" ", h("span", { class: "badge badge-danger" }, t("ops.drive.stuck", { n: String(stuck) }))] : null),
    retry ? h("div", { class: "btn-row" }, retry) : null,
    h("p", { class: "help" }, t("ops.drive.help"))];
}

/* ---------------- mail queue (Tools › Mail, mail-tabs.js: #/mail) ---------------- */

/* Three folds (the owner, 20 October 2026: "placed into 3 buckets, mail that was cancelled (closed by default) sent (closed
 * by default), and queued (open by default)"). Queued holds everything still to go or waiting on someone: queued, being sent,
 * failed and outcome unknown, each with its status. Cancelled holds the ones a rule stopped (suppressed) too. Held mail is
 * not in these folds (the combine, 3 December 2026): it stands in the Held fold under them (held-view.js), the one place a
 * held email is released or discarded. The server sends every email still waiting and the latest sent and cancelled ones,
 * with each fold's total (actions/admin.mjs › ops.queue), so old mail never pushes waiting mail off the list. */
export const QUEUE_BUCKETS = [
  { id: "queued", statuses: ["queued", "claimed", "failed", "uncertain"], open: true },
  { id: "sent", statuses: ["sent"], open: false },
  { id: "cancelled", statuses: ["cancelled", "suppressed"], open: false },
];

export async function renderQueue(ctx, params) {
  // The kind labels are the template definitions' labels: asked for as this screen opens
  // (they no longer arrive at boot, 26 November 2026).
  await loadEmailData();
  const find = params.get("id") || "";
  const r = await call("ops.queue", find ? { id: find } : {});
  const rows = r.messages || [];
  // Email and applicant numbers (OM-0142, AP-0142) stay hidden until this box is ticked (the
  // owner, 17 November 2026): there is no common need to see an ID, and the random IDs
  // underneath stay the stored keys every action uses.
  let showIds = false;
  const showIdsBox = h("input", { type: "checkbox", id: "q-show-ids" });
  const showIdsToggle = h("label", { class: "pill-toggle", for: "q-show-ids" }, showIdsBox, h("span", {}, t("ops.queue.showIds")));
  showIdsBox.addEventListener("change", () => { showIds = showIdsBox.checked; redraw(rows.slice()); });
  const msg = h("div", { "aria-live": "polite", tabindex: "-1" });
  // Trace one email by the ID printed at its foot: the search box of the bar, Enter to find, empty to show them all again.
  const idBox = h("input", { type: "search", id: "q-id", value: find, autocomplete: "off", spellcheck: "false", autocapitalize: "characters", "aria-describedby": "q-id-help" });
  const findForm = h("form", { role: "search", "aria-label": t("ops.queue.findLabel") });
  findForm.addEventListener("submit", (e) => { e.preventDefault(); ctx.navigate(`/mail${idBox.value.trim() ? `?id=${encodeURIComponent(idBox.value.trim())}` : ""}`); });

  /* Acting on an email redraws its row alone, with what the server says it is now (the owner, 11 October 2026:
   * "cancel or send without it having to refresh the entire thing"). A row stays where it is, showing its new
   * status, until the list is next drawn. */
  const trs = new Map();
  const redraw = (list) => {
    for (const m of list || []) {
      const i = rows.findIndex((x) => x.id === m.id);
      if (i < 0) continue;
      rows[i] = m;
      const tr = tableRow(cols, m);
      trs.get(m.id).replaceWith(tr);
      trs.set(m.id, tr);
    }
    tally();
  };
  // The row's own buttons are gone once it is redrawn: focus moves to its ID, so the keyboard stays in place.
  const refocus = (id) => { const tr = trs.get(id); const b = tr && tr.querySelector("button, a"); if (b) b.focus(); };
  const act = async (m, label, body, action, payload, btn, { danger = false } = {}) => {
    const ok = await confirmDialog({ title: label, body, confirmLabel: label, danger });
    if (!ok) return;
    const old = btn ? [...btn.childNodes] : null;
    if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working")); }
    try { const x = await call(action, payload); redraw(x.messages); msg.replaceChildren(notice(t("ops.queue.doneOne", { id: shownId(m) }))); refocus(m.id); }
    catch (e) { showError(e, msg); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };
  const mode = (x) => (["paused", "captured", "test"].includes(x.mode) ? x.mode : "live");
  // Send now: the message's time becomes now; what that means depends on the sending mode.
  const sendNow = async (m, btn) => {
    const ok = await confirmDialog({ title: () => t("ops.mail.sendNow"), body: () => t("ops.queue.sendNowConfirm", { id: shownId(m) }), confirmLabel: () => t("ops.mail.sendNow") });
    if (!ok) return;
    const old = btn ? [...btn.childNodes] : null;
    if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.sending")); }
    try { const x = await call("ops.mail.sendNow", { id: m.id }); redraw(x.messages); msg.replaceChildren(notice(t(`ops.queue.sendNowDone.${mode(x)}`, { id: shownId(m) }))); refocus(m.id); }
    catch (e) { showError(e, msg); }
    finally { if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };

  // The email itself, drawn as it arrives. One about a SPILL opens only for someone who may read SPILLs (the server decides).
  const view = async (m, btn) => {
    btn.disabled = true;
    try { const x = await call("ops.mail.view", { id: m.id }); showEmails({ previews: [x.preview] }, btn, { title: () => t("portal.mailPreview.viewOne", { id: shownId(m) }) }); }
    catch (e) { showError(e, msg); }
    finally { btn.disabled = false; }
  };
  // The number a person cites for an email; rows drawn before the numbering carry none and
  // fall back to the email's own ID.
  const shownId = (m) => m.display_id || m.id;
  const idCell = (m) => (m.about_spill && !ctx.can("case.read")
    ? (showIds ? h("code", { class: "mail-id" }, shownId(m)) : "—")
    : h("button", { type: "button", class: "btn-link mail-id", "aria-label": t("portal.mailPreview.viewOneLabel", { id: shownId(m) }), title: t("ops.queue.viewEmail"), onclick: (e) => view(m, e.currentTarget) },
        showIds ? h("code", {}, shownId(m)) : seeEmailIcon()));

  const later = (m) => m.status === "queued" && m.not_before && new Date(m.not_before) > new Date();
  const cols = [
    { label: t("ops.queue.col.id"), sort: (m) => m.display_id || m.id, cell: idCell },
    { label: t("ops.queue.col.kind"), sort: (m) => m.kind, cell: (m) => (m.is_test ? h("span", { class: "cluster" }, kindCell(m.kind), " ", h("span", { class: "badge badge-warn" }, t("ops.queue.test"))) : kindCell(m.kind)) },
    { label: t("ops.queue.col.status"), sort: (m) => statusLabel("outbound", m.status), cell: (m) => h("span", {}, badge("outbound", m.status), m.delivery_status && m.delivery_status !== "unknown" ? [" ", badge("delivery", m.delivery_status, "danger")] : null,
      m.sent_at ? [h("br"), h("span", { class: "muted small" }, t("ops.queue.sentAt", { when: whenBrief(m.sent_at) }))] : null) },
    { label: t("ops.queue.col.ref"), cell: (m) => (m.applicant_id && ctx.can("applicants.read")
      ? h("span", { class: "cluster" }, h("a", { href: `#/applicants/${m.applicant_id}` }, m.applicant_name || m.applicant_display_id || "—"), " ",
          showIds && m.applicant_display_id ? h("span", { class: "muted" }, m.applicant_display_id) : null)
      : [m.spill_id, m.assignment_id, m.practice_id, showIds ? m.applicant_display_id : null].filter(Boolean).join(" · ") || "—") },
    { label: t("ops.queue.col.created"), sort: (m) => m.created_at, cell: (m) => whenBrief(m.created_at) },
    { label: t("ops.queue.col.scheduled"), sort: (m) => m.not_before || "", cell: (m) => (later(m) ? whenBrief(m.not_before) : "") },
    { label: t("ops.queue.col.attempts"), sort: (m) => m.attempts, cell: (m) => String(m.attempts) },
    { label: t("ops.queue.col.error"), sort: (m) => reasonText(m.last_error || m.suppressed_reason) || "", cell: (m) => reasonText(m.last_error || m.suppressed_reason) || "—" },
    { label: t("ops.queue.col.actions"), cell: (m) => {
      const b = [];
      // One row's buttons are plain: Send All above is the screen's main button.
      if (m.status === "queued") b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => sendNow(m, e.currentTarget) }, t("ops.mail.sendNow")));
      // A held email is let go only in the Held fold below (the combine, 3 December 2026): this row,
      // reachable by finding its ID, points there instead of releasing or cancelling it here.
      if (m.status === "held") b.push(h("a", { class: "btn btn-secondary btn-small", href: "#/held" }, t("portal.nav.held")));
      if (m.status === "failed") b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => act(m, () => t("ops.mail.retry"), () => t("ops.queue.retryConfirm", { id: shownId(m) }), "ops.mail.retry", { id: m.id }, e.currentTarget) }, t("ops.mail.retry")));
      // A final response is stopped from its SPILL (Abandon), never here; the server refuses it too.
      if (cancellable(m)) b.push(h("button", { type: "button", class: "btn btn-quiet btn-small", onclick: (e) => act(m, () => t("ops.mail.cancel"), () => t("ops.queue.cancelConfirm", { id: shownId(m) }), "ops.mail.cancel", { id: m.id }, e.currentTarget, { danger: true }) }, t("ops.mail.cancel")));
      if (m.status === "uncertain") {
        b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => act(m, () => t("ops.mail.markSent"), () => t("ops.queue.reconcileSentConfirm", { id: shownId(m) }), "ops.mail.reconcile", { id: m.id, found: true }, e.currentTarget) }, t("ops.mail.markSent")));
        b.push(h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => act(m, () => t("ops.mail.markUnsent"), () => t("ops.queue.reconcileUnsentConfirm", { id: shownId(m) }), "ops.mail.reconcile", { id: m.id, found: false }, e.currentTarget) }, t("ops.mail.markUnsent")));
      }
      return b.length ? h("div", { class: "btn-row row-actions" }, b) : "";
    } },
  ];

  /* Send All and Cancel All act on the emails listed here, never on ones out of view (the owner, 11 October 2026:
   * "a button to cancel all, or send all"). Send All takes what is still waiting; Cancel All, what can still be
   * stopped. Held mail is in neither: it is let go only from the Held fold (the combine, 3 December 2026). */
  const sendable = () => rows.filter((m) => m.status === "queued");
  const cancelable = () => rows.filter(cancellable);
  const sendAll = h("button", { type: "button", class: "btn btn-primary btn-small" });
  const cancelAll = h("button", { type: "button", class: "btn btn-danger btn-small" });
  const tally = () => {
    const s = sendable().length, c = cancelable().length;
    sendAll.textContent = t("ops.queue.sendAll", { n: String(s) });
    cancelAll.textContent = t("ops.queue.cancelAll", { n: String(c) });
    sendAll.hidden = !s;
    cancelAll.hidden = !c;
  };
  sendAll.addEventListener("click", async () => {
    const list = sendable();
    const ok = await confirmDialog({ title: () => t("ops.queue.sendAll", { n: String(list.length) }), confirmLabel: () => t("ops.mail.sendNow"),
      body: () => h("p", {}, t("ops.queue.sendAllConfirm", { n: String(list.length) })) });
    if (!ok) return;
    sendAll.disabled = true;
    sendAll.textContent = t("portal.sending");
    try { const x = await call("ops.mail.sendNow", { ids: list.map((m) => m.id) }); redraw(x.messages); msg.replaceChildren(notice(t(`ops.queue.sendAllDone.${mode(x)}`, { n: String(x.sent) }))); }
    catch (e) { showError(e, msg); }
    finally { tally(); settle(sendAll); }
  });
  cancelAll.addEventListener("click", async () => {
    const list = cancelable();
    const ok = await confirmDialog({ title: () => t("ops.queue.cancelAll", { n: String(list.length) }), body: () => t("ops.queue.cancelAllConfirm", { n: String(list.length) }), confirmLabel: () => t("ops.mail.cancel"), danger: true });
    if (!ok) return;
    cancelAll.disabled = true;
    cancelAll.textContent = t("portal.working");
    try {
      const x = await call("ops.mail.cancel", { ids: list.map((m) => m.id) });
      redraw(x.messages);
      msg.replaceChildren(notice([t("ops.queue.cancelAllDone", { n: String(x.cancelled) }), x.skipped ? ` ${t("ops.queue.cancelAllSkipped", { n: String(x.skipped) })}` : ""].join("")));
    } catch (e) { showError(e, msg); }
    finally { tally(); settle(cancelAll); }
  });
  // A bulk button hides itself once nothing is left for it; focus goes to what happened, not to the top of the page.
  const settle = (btn) => { btn.disabled = false; if (btn.hidden) msg.focus(); };
  tally();

  /* The send pace (lib/mail/cadence.mjs): while mail waits on the pace, when the next batch goes — a
   * countdown that ticks once a second and stops itself when the screen is gone — and Send Now,
   * which sends the waiting mail at once. Shown only while mail is waiting: with nothing queued
   * there is nothing to count down to. Held mail is not counted: it waits for a person, not the pace. */
  const sendState = { ...(r.send || {}) };
  const sendLine = h("span", { class: "muted" });
  const sendNowAll = h("button", { type: "button", class: "btn btn-primary btn-small btn-push" }, t("ops.queue.sendNow"));
  const sendRow = h("div", { class: "btn-row send-row" }, sendLine, sendNowAll);
  const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const drawSend = () => {
    const waiting = Number(sendState.waiting) || 0;
    sendRow.hidden = !(waiting > 0);
    if (!waiting) return;
    sendLine.textContent = sendState.nextAt ? t("ops.queue.nextSendIn", { time: fmtLeft(new Date(sendState.nextAt).getTime() - Date.now()) }) : t("ops.queue.nextSendDue");
  };
  drawSend();
  const sendTick = setInterval(() => { if (!sendRow.isConnected) { clearInterval(sendTick); return; } drawSend(); }, 1000);
  sendNowAll.addEventListener("click", async () => {
    const ok = await confirmDialog({ title: () => t("ops.queue.sendNow"), body: () => t("ops.queue.flushConfirm", { n: String(Number(sendState.waiting) || 0) }), confirmLabel: () => t("ops.queue.sendNow") });
    if (!ok) return;
    sendNowAll.disabled = true;
    try {
      const x = await call("ops.mail.flush", {});
      Object.assign(sendState, x.send || {});
      msg.replaceChildren(notice(t(`ops.queue.sendAllDone.${mode(x)}`, { n: String(x.sent) })));
      drawSend();
    } catch (e) { showError(e, msg); }
    finally { sendNowAll.disabled = false; }
  });

  // One table, its rows remembered so an action can redraw one in place.
  const listOf = (list, opts) => {
    const tbl = table(cols, list, opts);
    tbl.querySelectorAll("tbody > tr").forEach((tr, i) => trs.set(list[i].id, tr));
    return tbl;
  };
  const counts = r.counts || {};
  /* The Held fold (the combine, 3 December 2026): held mail stands under the queue's folds, worked
   * from held-view.js — the same view #/held draws on its own for whoever cannot open the queue.
   * ?view=held, where #/held sends Operations, opens the fold and brings it into view. */
  const held = find ? null : await heldView(ctx);
  const focusHeld = !!held && params.get("view") === "held";
  const heldFold = held ? foldCard(t("ops.queue.bucket.held", { n: String(held.count) }), focusHeld, ...held.nodes) : null;
  if (focusHeld) setTimeout(() => { heldFold.scrollIntoView({ block: "start" }); const s = heldFold.querySelector("summary"); if (s) s.focus({ preventScroll: true }); }, 0);
  const body = find
    ? [h("p", { class: rows.length ? "alert alert-info" : "alert alert-error", role: "status" }, rows.length ? t("ops.queue.found", { id: r.id }) : t("ops.queue.notFound", { id: r.id || find }),
      " ", h("a", { href: "#/mail" }, t("ops.queue.showAll"))), listOf(rows, { caption: t("ops.tab.queue") })]
    : [...QUEUE_BUCKETS.map((b) => {
      const mine = rows.filter((m) => b.statuses.includes(m.status));
      const total = Number(counts[b.id] ?? mine.length);
      const title = t(`ops.queue.bucket.${b.id}`, { n: String(total) });
      return foldCard(title, b.open, listOf(mine, { caption: title, empty: t(`ops.queue.bucketEmpty.${b.id}`) }),
        total > mine.length ? h("p", { class: "help" }, t("ops.queue.bucketLatest", { n: String(mine.length), total: String(total) })) : null);
    }), heldFold];

  // One slim bar, as a list's (the owner, 20 October 2026: "I don't like the heading, I think it's too big and chunky and
  // messyly put together"): the ID search, then Send All and Cancel All. What to do about an email whose outcome is unknown
  // shows only while one is listed.
  const bar = listBar({ form: findForm, search: idBox, searchLabel: t("ops.queue.findLabel"), end: [showIdsToggle, sendAll, cancelAll] });
  bar.classList.add("queue-bar");
  return [
    bar,
    sendRow,
    h("p", { class: "visually-hidden", id: "q-id-help" }, t("ops.queue.findHelp", { label: t("portal.receipt.idLabel") })),
    rows.some((m) => m.status === "uncertain") ? h("div", { class: "alert alert-info", html: md("ops.queue.reconcileHelp") }) : null,
    msg,
    body,
  ];
}

const cancellable = (m) => ["queued", "failed"].includes(m.status) && m.kind !== "final_response";

/* ---------------- settings ---------------- */

/* One setting on its own: the control, then, once it is changed, Save. Until then the page is
 * its values, not a Save under each of forty settings (the owner, 16 October 2026: "make sure there is a clear action and
 * not a lot of overwhelming actions"). */
function settingCard(ctx, row, extra = {}) {
  const id = `set-${row.key.replace(/[^a-z0-9]+/gi, "-")}`;
  const out = h("div", { "aria-live": "polite" });
  const meta = h("p", { class: "muted small" }, h("code", {}, row.key), " · ", t("ops.settings.versionN", { n: String(row.version) }), " · ",
    t("ops.settings.updated", { name: row.updated_by || "—", at: when(row.updated_at) }));
  if (!row.editable) {
    return h("div", { class: "card setting", "data-setting": row.key }, h("h3", {}, row.label), meta,
      row.desc ? h("p", { class: "help" }, row.desc) : null,
      h("pre", { class: "prewrap small" }, typeof row.value === "string" ? row.value : JSON.stringify(row.value, null, 2)),
      h("p", { class: "help" }, t("ops.settings.readOnly")));
  }
  const ctl = settingControl(row);
  const save = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("ops.settings.save"));
  save.addEventListener("click", async () => {
    let value;
    try { value = ctl.read(); } catch (e) { out.replaceChildren(h("p", { class: "field-error", role: "alert" }, e.message)); return; }
    save.disabled = true;
    save.textContent = t("portal.saving");
    try {
      const res = await call("ops.setting.save", { key: row.key, value, version: row.version });
      row.version = res.version;
      out.replaceChildren(notice(t("ops.settings.saved", { n: String(res.version) })));
      commit.hidden = true;
    } catch (e) { showError(e, out); }
    finally { save.disabled = false; save.textContent = t("ops.settings.save"); }
  });
  const commit = h("div", { class: "setting-commit", hidden: true }, save);
  const changed = () => { commit.hidden = false; };
  ctl.el.addEventListener("input", changed);
  ctl.el.addEventListener("change", changed);
  ctl.el.addEventListener("click", (e) => { if (e.target.closest("button")) changed(); });
  const isBoolRow = typeof row.value === "boolean";
  return h("div", { class: "card setting", "data-setting": row.key },
    h("h3", {}, isBoolRow ? row.label : h("label", { for: id }, row.label)), meta,
    row.desc ? h("p", { class: "help" }, row.desc) : null,
    row.key === "mail.mode" && ctx.me && ctx.me.mail && !ctx.me.mail.env ? h("p", { class: "alert alert-info" }, t("ops.mail.envOff")) : null,
    ...(extra.before || []),
    ctl.el,
    ...(extra.after || []),
    commit, out);
}

/* The current deadline policy, as its All Settings card: a read-only summary (the version in force
 * and its hours). The policy changes in one place only — the Deadlines guided change above — never
 * by typing a version number into this card (Nicholas, 25 November 2026: one door for the act). */
function policyVersionCard(ctx, row, r) {
  const meta = h("p", { class: "muted small" }, h("code", {}, row.key), " · ", t("ops.settings.versionN", { n: String(row.version) }), " · ",
    t("ops.settings.updated", { name: row.updated_by || "—", at: when(row.updated_at) }));
  const cur = (r.policies || []).find((p) => Number(p.version) === Number(row.value));
  const summary = cur
    ? h("p", {}, h("span", { class: "badge badge-ok" }, t("ops.policy.current")), " ",
      t("ops.wiz.deadlines.now", { d: String(cur.decision_hours), s: String(cur.standard_hours), o: String(cur.overnight_hours), f: String(cur.finals_hours) }))
    : h("p", {}, `${t("ops.policy.col.version")} ${row.value}`);
  return h("div", { class: "card setting", "data-setting": row.key },
    h("h3", {}, row.label), meta,
    row.desc ? h("p", { class: "help" }, row.desc) : null,
    summary,
    h("p", { class: "help" }, t("ops.settings.policyWizardOnly")));
}

/* A setting a guided change owns, as its All Settings card (Nicholas, 3 December 2026; the
 * Deadline Policies card above is the pattern). Structured values and sets are a read-only
 * entry here — the current value and the way to the wizard — so the set is changed in one
 * place only; a single scalar edits directly on the card (workflow review S3, below). The way to the
 * wizard is offered only when this person can use that wizard; its card stands above on this page.
 * The value is stated the way the wizard's own card states it — a "Now:" line at reading size —
 * and the button names what it opens: a button that opens a wizard says so (Nicholas, 3 December 2026). */
function wizardSettingCard(ctx, row, r, wizardsForKey, wizardUsable) {
  const meta = h("p", { class: "muted small" }, h("code", {}, row.key), " · ", t("ops.settings.versionN", { n: String(row.version) }), " · ",
    t("ops.settings.updated", { name: row.updated_by || "—", at: when(row.updated_at) }));
  const owners = wizardsForKey(row.key);
  const usable = owners.find((w) => wizardUsable(w, r));
  const owner = usable || owners[0];
  const title = t(`ops.wiz.${owner.id}.title`);
  const v = row.value;
  const scalar = typeof v === "boolean" ? t(v ? "ops.wiz.on" : "ops.wiz.off")
    : typeof v === "number" ? String(v)
    : typeof v === "string" ? (v === "" ? "—" : v)
    : Array.isArray(v) && v.every((x) => typeof x === "string") ? (v.length ? v.join(", ") : "—")
    : null;
  const shown = scalar !== null
    ? h("p", { class: "wizard-now" }, h("strong", {}, t("ops.wiz.now")), " ", scalar)
    : h("pre", { class: "prewrap small" }, JSON.stringify(v, null, 2));
  let go = null;
  if (usable) {
    go = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.settings.wizardStart", { title }));
    go.addEventListener("click", () => {
      const head = document.getElementById(`wz-card-${owner.id}`);
      if (!head) return;
      head.scrollIntoView({ block: "center" });
      const start = head.closest("li")?.querySelector("button");
      if (start) start.focus({ preventScroll: true });
    });
  }
  /* Workflow review S3 (3 December 2026): a single scalar — a number, a switch, a date, a short
   * text — cannot drift against itself, so it edits directly on this card again, through the
   * same ops.setting.save key the wizard saves. The card keeps the wizard card's shape around
   * the editor: the "Now:" line above, and the "Changed in…" line and Start Wizard button below.
   * Sets and structured values stay read-only here, changed only in the wizard. */
  if (row.editable && (typeof v === "boolean" || typeof v === "number" || typeof v === "string")) {
    return settingCard(ctx, row, {
      before: [shown],
      after: [h("div", { class: "btn-row setting-go" }, go,
        h("p", { class: "help" }, t("ops.settings.wizardOnly", { title })))],
    });
  }
  return h("div", { class: "card setting", "data-setting": row.key },
    h("h3", {}, row.label), meta,
    row.desc ? h("p", { class: "help" }, row.desc) : null,
    row.key === "mail.mode" && ctx.me && ctx.me.mail && !ctx.me.mail.env ? h("p", { class: "alert alert-info" }, t("ops.mail.envOff")) : null,
    shown,
    h("div", { class: "btn-row setting-go" }, go,
      h("p", { class: "help" }, t("ops.settings.wizardOnly", { title }))));
}

/* The designated test recipients, as their All Settings card: who they are now, read-only. The
 * list changes in one place only — the Email Sending guided change above — so this card shows
 * the current recipients and opens that change. A role that cannot change the setting keeps
 * the plain read-only card. */
function testRecipientsCard(ctx, row) {
  if (!row.editable) return settingCard(ctx, row);
  const meta = h("p", { class: "muted small" }, h("code", {}, row.key), " · ", t("ops.settings.versionN", { n: String(row.version) }), " · ",
    t("ops.settings.updated", { name: row.updated_by || "—", at: when(row.updated_at) }));
  const list = Array.isArray(row.value) ? row.value : [];
  const summary = list.length
    ? h("ul", {}, list.map((r) => h("li", {}, r.label ? `${r.label} (${r.email})` : String(r.email || ""))))
    : h("p", {}, t("ops.settings.testersNone"));
  const open = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.wiz.start", { title: t("ops.wiz.mail.title") }));
  const out = h("div", { "aria-live": "polite" });
  open.addEventListener("click", async () => {
    open.disabled = true;
    try { await openGuidedChange(ctx, "mail", open); } catch (e) { showError(e, out); } finally { open.disabled = false; }
  });
  return h("div", { class: "card setting", "data-setting": row.key },
    h("h3", {}, row.label), meta,
    row.desc ? h("p", { class: "help" }, row.desc) : null,
    summary,
    h("p", { class: "help" }, t("ops.settings.mailWizardOnly")),
    h("div", { class: "btn-row" }, open), out);
}

const AREAS = ["program", "intake", "workflow", "mail", "membership", "leadership", "deadlines"];

async function renderSettings(ctx, params) {
  const { guidedChanges, wizardsForKey, wizardUsable } = await import("./setting-wizards.js");
  const r = await call("ops.settings");
  const parts = [];
  // The everyday changes as wizards first; every setting on its own below, folded by area.
  const guided = guidedChanges(ctx, r, params);
  if (guided) parts.push(guided);
  const all = h("section", { class: "card", "aria-labelledby": "all-settings" }, h("h2", { id: "all-settings" }, t("ops.wiz.allHeading")),
    h("p", { class: "help" }, t("ops.wiz.allHelp")));
  // A filter over the list (152 settings in seven folds is a scroll, not a lookup): it hides cards and folds in
  // place — nothing is re-drawn, so a half-edited setting keeps its state — and clearing restores every fold to
  // the open state it had before filtering. A card matches on its label, key, description or its area's name.
  const filterBox = h("input", { type: "search", id: "all-settings-q", autocomplete: "off", spellcheck: "false" });
  const filterCount = h("p", { class: "help", "aria-live": "polite" });
  all.append(h("div", { class: "filter-bar" }, field("all-settings-q", t("ops.settings.filter"), filterBox)), filterCount);
  const groups = [];
  for (const area of AREAS) {
    const rows = (r.settings || []).filter((x) => x.perm === `settings.${area}`);
    if (!rows.length) continue;
    const areaName = t(`ops.settings.area.${area}`);
    const group = { fold: null, items: [] };
    group.fold = h("details", { class: "fold settings-area", "data-setting": `settings.${area}` },
      h("summary", {}, areaName, " ", h("span", { class: "muted small" }, t("ops.settings.areaCount", { n: String(rows.length) }))),
      h("div", { class: "settings-list" }, rows.map((row) => {
        const card = row.key === "deadlines.policy_version" ? policyVersionCard(ctx, row, r)
          : row.key === "mail.test_recipients" ? testRecipientsCard(ctx, row) : wizardsForKey(row.key).length ? wizardSettingCard(ctx, row, r, wizardsForKey, wizardUsable) : settingCard(ctx, row);
        group.items.push({ card, text: `${row.label} ${row.key} ${row.desc || ""} ${areaName}`.toLowerCase() });
        return card;
      })));
    groups.push(group);
    all.appendChild(group.fold);
  }
  const totalSettings = groups.reduce((n, g) => n + g.items.length, 0);
  let wasOpen = null;
  const applyFilter = () => {
    const q = filterBox.value.trim().toLowerCase();
    if (!q) {
      if (wasOpen) { for (const g of groups) g.fold.open = wasOpen.get(g.fold); wasOpen = null; }
      for (const g of groups) { g.fold.hidden = false; for (const it of g.items) it.card.hidden = false; }
      filterCount.textContent = "";
      return;
    }
    if (!wasOpen) wasOpen = new Map(groups.map((g) => [g.fold, g.fold.open]));
    let shown = 0;
    for (const g of groups) {
      let any = false;
      for (const it of g.items) { const hit = it.text.includes(q); it.card.hidden = !hit; if (hit) { any = true; shown++; } }
      g.fold.hidden = !any;
      if (any) g.fold.open = true;
    }
    filterCount.textContent = shown ? t("ops.settings.filter.showing", { n: String(shown), total: String(totalSettings) }) : t("ops.settings.filter.none");
  };
  filterBox.addEventListener("input", applyFilter);
  parts.push(all);
  // Banners and pop-ups have their own page now (Tools › Announcements, announcements.js).

  // Deadline policies: the version history. Creating a version happens only in the Deadlines
  // guided change above (Nicholas, 25 November 2026) — this fold no longer carries its own form.
  const curRow = (r.settings || []).find((s) => s.key === "deadlines.policy_version");
  const curV = curRow ? Number(curRow.value) : null;
  const polTable = table([
    { label: t("ops.policy.col.version"), sort: (p) => p.version, cell: (p) => h("span", {}, String(p.version), p.version === curV ? [" ", h("span", { class: "badge badge-ok" }, t("ops.policy.current"))] : null) },
    { label: t("ops.policy.col.decision"), sort: (p) => p.decision_hours, cell: (p) => String(p.decision_hours) },
    { label: t("ops.policy.col.standard"), sort: (p) => p.standard_hours, cell: (p) => String(p.standard_hours) },
    { label: t("ops.policy.col.overnight"), sort: (p) => p.overnight_hours, cell: (p) => String(p.overnight_hours) },
    { label: t("ops.policy.col.finals"), sort: (p) => p.finals_hours, cell: (p) => String(p.finals_hours) },
    { label: t("ops.policy.col.window"), cell: (p) => h("span", { "data-data": "" }, `${p.overnight_start}:00–${p.overnight_end}:00 ${p.time_zone}`) },
    { label: t("ops.policy.col.created"), sort: (p) => p.created_at, cell: (p) => h("span", {}, p.created_by_name || "—", h("br"), h("span", { class: "muted small" }, whenBrief(p.created_at)), p.note ? h("span", { "data-data": "" }, ` — ${p.note}`) : null) },
  ], r.policies || []);
  // Folded like the rest of this page (the owner, 21 November 2026: everything in Operations › Settings
  // collapsed except the wizards). Its address (?set=deadlines.policies) is what a link about deadline
  // policies carries — the setup checklist's fallback links, for one.
  const policies = foldCard(t("ops.settings.policies"), false, h("div", { html: md("ops.settings.policyHelp") }), polTable);
  policies.dataset.setting = "deadlines.policies";
  parts.push(policies);
  // The sections under the folds load with this tab, and their reads run side by side (the speed
  // fixes, 2 December 2026): each used to wait for the one before it — a row of round trips down
  // the portal's heaviest page. Each section still answers null when its read is refused or
  // fails, exactly as when it was awaited in turn, and a section this person cannot open is not
  // fetched at all. The order on the page is unchanged.
  const [declines, topicMap, aiCheck, cadence] = await Promise.all([
    // Supporter declines: this year's totals and streaks, in Settings and nowhere else (the
    // owner, 18 November 2026: never on the Membership lists, so nobody carries a visible count).
    // The section appears only for someone who manages supporter records (the read itself is
    // refused otherwise).
    ctx.can("applicants.manage") ? declinesSection() : null,
    // Match Topics to Resources, in its own editor (portal/topic-map-editor.js): it moved here
    // from its own page (the owner, 21 November 2026). The section appears only for someone who
    // may change the map (resources.map, the same capability the old page required; the reads
    // themselves are refused otherwise).
    ctx.can("resources.map") ? import("./topic-map-editor.js").then((m) => m.topicMapSection()) : null,
    // The AI Policy check questions, in their own editor (portal/ai-check-editor.js); the section
    // appears only for someone whose role can change them (the read itself is refused otherwise).
    import("./ai-check-editor.js").then((m) => m.aiCheckSection()),
    // How Often Mail Is Sent (lib/mail/cadence.mjs): the send pace, locked to the site owner —
    // the section appears only for someone with the mail settings capability (the read itself is
    // refused otherwise). Last in the row, matching the last name above: the names and the
    // promises must stay in the same order, or a section takes the address of another section.
    ctx.can("settings.mail") ? mailCadenceSection(ctx) : null,
  ]);
  if (declines) parts.push(declines);
  if (topicMap) parts.push(topicMap);
  if (aiCheck) { aiCheck.dataset.setting = "policy.ai_check"; parts.push(aiCheck); }
  if (cadence) { cadence.dataset.setting = "mail.send_cadence"; parts.push(cadence); }
  return parts;
}

/* How Often Mail Is Sent (Settings): the send pace — how often queued mail goes out in batches,
 * the portal's other scheduled work with it (lib/mail/cadence.mjs). Locked (Nicholas, 3 December
 * 2026): the site owner changes it; anyone else with the mail settings capability asks, and his
 * approval changes it once. The card redraws itself from the server's answer after every press. */
async function mailCadenceSection(ctx) {
  let r;
  try { r = await call("ops.mailCadence"); } catch { return null; }
  const card = foldCard(t("ops.cadence.heading"), false);
  const paceName = (m) => t(`ops.cadence.every.${m}`);
  const draw = (st) => {
    const out = h("div", { "aria-live": "polite" });
    const body = [h("p", {}, t("ops.cadence.now", { pace: paceName(st.minutes) }))];
    const radios = (name, current) => [30, 60].map((m) => h("label", { class: "check" },
      h("input", { type: "radio", name, value: String(m), checked: m === current }), h("span", {}, paceName(m))));
    const picked = (name) => { const el = card.querySelector(`input[name="${name}"]:checked`); return el ? Number(el.value) : null; };
    if (st.isOwner) {
      if (st.pending) {
        body.push(h("p", {}, t("ops.cadence.requestedBy", { name: st.pending.byName, pace: paceName(st.pending.minutes) })));
        const approve = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("ops.cadence.approve"));
        const decline = h("button", { type: "button", class: "btn btn-quiet btn-small" }, t("ops.cadence.decline"));
        approve.addEventListener("click", async () => { try { const x = await call("ops.mailCadence.decide", { approve: true }); draw(x.cadence); } catch (e) { showError(e, out); } });
        decline.addEventListener("click", async () => { try { const x = await call("ops.mailCadence.decide", { approve: false }); draw(x.cadence); } catch (e) { showError(e, out); } });
        body.push(h("div", { class: "btn-row btn-row-end" }, decline, approve));
      }
      const group = h("div", { class: "cluster" }, radios("cadence-minutes", st.minutes));
      const save = h("button", { type: "button", class: "btn btn-primary btn-small", hidden: true }, t("ops.settings.save"));
      group.addEventListener("change", () => { save.hidden = picked("cadence-minutes") === st.minutes; });
      save.addEventListener("click", async () => {
        save.disabled = true;
        try { const x = await call("ops.mailCadence.set", { minutes: picked("cadence-minutes"), version: st.version }); draw(x.cadence); out.replaceChildren(notice(t("ops.cadence.now", { pace: paceName(x.cadence.minutes) }))); }
        catch (e) { showError(e, out); }
        finally { save.disabled = false; }
      });
      body.push(group, h("div", { class: "btn-row btn-row-end" }, save));
    } else {
      body.push(h("p", { class: "help" }, t("ops.cadence.locked")));
      if (st.pending) {
        body.push(h("p", {}, t("ops.cadence.pending", { pace: paceName(st.pending.minutes) })));
        if (ctx.me && ctx.me.person && st.pending.by === ctx.me.person.id) {
          const withdraw = h("button", { type: "button", class: "btn btn-quiet btn-small" }, t("ops.cadence.withdraw"));
          withdraw.addEventListener("click", async () => { try { const x = await call("ops.mailCadence.withdraw", {}); draw(x.cadence); } catch (e) { showError(e, out); } });
          body.push(h("div", { class: "btn-row" }, withdraw));
        }
      } else if (st.canRequest) {
        const group = h("div", { class: "cluster" }, radios("cadence-ask", st.minutes === 30 ? 60 : 30));
        const ask = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("ops.cadence.request"));
        ask.addEventListener("click", async () => {
          ask.disabled = true;
          try { const x = await call("ops.mailCadence.request", { minutes: picked("cadence-ask") }); draw(x.cadence); out.replaceChildren(notice(t("ops.cadence.requested"))); }
          catch (e) { showError(e, out); }
          finally { ask.disabled = false; }
        });
        body.push(group, h("div", { class: "btn-row btn-row-end" }, ask));
      }
    }
    body.push(out);
    card.replaceChildren(h("summary", {}, h("strong", {}, t("ops.cadence.heading"))), ...body);
  };
  draw(r.cadence);
  return card;
}

/* The Declines section of Settings (ops.declines): who has declined offers this year, how many, how many
 * in a row, and whether their offers are paused. Plain facts for the few people who manage supporters.
 * A paused row carries the Membership record's own clear (member.clearPause, under the same
 * applicants.manage permission this section already requires — the server checks again): one action,
 * two doors, so the admin reading the pause here can end it here. The record keeps its clear too. */
async function declinesSection() {
  let r;
  try { r = await call("ops.declines"); } catch { return null; }
  const msg = h("div", { "aria-live": "polite" });
  const holder = h("div", {});
  let rows = r.supporters || [];
  const clearPause = async (p, btn) => {
    const ok = await confirmDialog({ title: () => t("member.pause.clear"), body: () => t("member.pause.confirm", { name: p.name }) });
    if (!ok) return;
    const old = [...btn.childNodes];
    btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working"));
    try {
      await call("member.clearPause", { personId: p.personId });
    } catch (e) { showError(e, msg); if (btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } return; }
    announce(t("member.pause.cleared"));
    // The clear has landed; a failed re-read must not resurrect the button — fall back to the row as cleared.
    try { const fresh = await call("ops.declines"); rows = fresh.supporters || []; }
    catch { p.paused = false; p.coordinatorClear = false; }
    draw(rows);
  };
  const draw = (list) => {
    holder.replaceChildren(list.length ? table([
      { label: t("ops.declines.col.name"), sort: (p) => p.name, cell: (p) => h("a", { href: `#/membership/${p.personId}` }, p.name) },
      { label: t("ops.declines.col.total"), sort: (p) => p.declines.total, cell: (p) => String(p.declines.total) },
      { label: t("ops.declines.col.streak"), sort: (p) => p.declines.streak, cell: (p) => String(p.declines.streak) },
      { label: t("ops.declines.col.paused"), sort: (p) => (p.paused ? t(p.coordinatorClear ? "ops.declines.pausedCoordinator" : "ops.declines.paused") : ""), cell: (p) => (p.paused
        ? (p.coordinatorClear ? t("ops.declines.pausedCoordinator") : t("ops.declines.paused")) : "—") },
      { label: t("ops.declines.col.actions"), cell: (p) => (p.paused
        ? h("button", { type: "button", class: "btn btn-primary btn-small", onclick: (e) => clearPause(p, e.currentTarget) }, t("member.pause.clear")) : "") },
    ], list) : h("p", { class: "muted" }, t("ops.declines.empty")));
  };
  draw(rows);
  const sec = foldCard(t("ops.declines.heading"), false, h("div", { html: md("ops.declines.help") }), msg, holder);
  sec.dataset.setting = "ops.declines";
  return sec;
}

/* A search result or a page's Change link named one setting or section (?set=): the shared landing
 * (ui.js › landOnSetting) opens the fold it sits in, brings it into view and focuses its control.
 * The card itself shows whether this person can change the setting. */
function focusSetting(key) {
  landOnSetting(key);
}

/* ---------------- roles ---------------- */

async function renderRoles(ctx, params) {
  const [{ loadFind, findSection }, { permissionsSection, decideRole }] = await Promise.all([import("./permission-find.js"), import("./permissions.js")]);
  // One answer about permissions for the whole tab: Find a permission problem, then the confirmations, then the table.
  const [r, perms, found] = await Promise.all([call("ops.roles"), call("ops.permissions"), loadFind(params)]);
  const msg = h("div", { "aria-live": "polite" });
  const rolesHolder = h("div", {});
  /* A decision redraws the confirmations table where it stands (the workflow review,
   * 3 December 2026): the tab, the find section above and the permissions below keep
   * their place. If the fresh answer cannot be read, the tab reloads as it did before. */
  const confirmationCols = [
      { label: t("ops.roles.col.person"), sort: (x) => x.name, cell: (x) => h("span", {}, x.name, h("br"), h("span", { class: "muted small" }, x.email)) },
      { label: t("ops.roles.col.role"), sort: (x) => t(`portal.role.${x.role}`), cell: (x) => t(`portal.role.${x.role}`) },
      { label: t("ops.roles.col.status"), sort: (x) => t(`ops.roles.status.${x.status}`), cell: (x) => h("span", { class: `badge ${x.status === "confirmed" ? "badge-ok" : x.status === "pending" ? "badge-warn" : ""}` }, t(`ops.roles.status.${x.status}`)) },
      { label: t("ops.roles.col.observed"), sort: (x) => x.observed_at, cell: (x) => when(x.observed_at) },
      { label: t("ops.roles.col.decided"), sort: (x) => x.decided_at || "", cell: (x) => (x.decided_at ? h("span", {}, x.decided_by_name || "—", h("br"), h("span", { class: "muted small" }, whenBrief(x.decided_at)), x.note ? h("span", { "data-data": "" }, ` — ${x.note}`) : null) : "—") },
      { label: t("ops.roles.col.actions"), cell: (x) => (x.canDecide
        ? h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn btn-primary btn-small", onclick: (e) => decide(x, "confirm", e.currentTarget) }, t("ops.roles.confirm")),
          h("button", { type: "button", class: "btn btn-danger btn-small", onclick: (e) => decide(x, "decline", e.currentTarget) }, t("ops.roles.decline")))
        : "") },
    ];
  /* The confirmed are settled, so they fold away under their own heading and the table shows
   * who is still waiting first and in full (the owner, 6 December 2026). Everyone else — waiting,
   * declined, removed on Connect — stays in the table exactly as before, and opening the fold
   * shows the confirmed rows unchanged. A decision redraws both, so a person confirmed here
   * moves into the fold where they stand. */
  const drawRoles = (rows) => {
    const all = rows || [];
    const confirmed = all.filter((x) => x.status === "confirmed");
    const confirmedTitle = t("ops.roles.confirmedFold", { n: String(confirmed.length) });
    const parts = [table(confirmationCols, all.filter((x) => x.status !== "confirmed"), { caption: t("ops.roles.heading") })];
    if (confirmed.length) parts.push(foldCard(confirmedTitle, false, table(confirmationCols, confirmed, { caption: confirmedTitle })));
    return parts;
  };
  const decide = (row, decision, btn) => decideRole(ctx, row, decision, msg, async () => {
    try { const fresh = await call("ops.roles"); rolesHolder.replaceChildren(...drawRoles(fresh.confirmations)); }
    catch { ctx.navigate(`/ops/roles?r=${Date.now()}`); }
  }, btn);
  rolesHolder.replaceChildren(...drawRoles(r.confirmations));
  return [findSection(ctx, params, perms, found), section(t("ops.roles.heading"),
    h("div", { html: md("ops.roles.help") }),
    msg,
    rolesHolder),
  permissionsSection(ctx, params, perms)];
}

/* ---------------- sign-ins and banned addresses ----------------
 * Who signed in to the portal, when and from where; when each person last did; and the addresses that may
 * not (netlify/lib/signins.mjs). A person's name or an address in the log narrows the log to it. */

const METHOD_KEY = { connect: "connect", admin: "admin", "admin-connect": "admin_connect", test: "test", dev: "dev" };

/* The refresh after a ban or a lift keeps the page's filters (the workflow review,
 * 3 December 2026): the address is rebuilt from the one on screen, not from a bare one. */
const signinsUrl = () => {
  const q = new URLSearchParams((location.hash.split("?")[1] || "").split("#")[0]);
  q.set("r", String(Date.now()));
  return `/ops/signins?${q}`;
};

async function banAddress(ctx, pattern, msg, btn = null) {
  const ok = await confirmDialog({ title: () => t("ops.bans.add"), body: () => t("ops.bans.confirmPrompt", { pattern }), danger: true,
    confirmLabel: () => t("ops.bans.add") });
  if (!ok) return;
  const old = btn ? [...btn.childNodes] : null;
  if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working")); }
  try {
    const r = await call("ops.ban.add", { pattern });
    msg.replaceChildren(notice(t("ops.bans.added", { pattern: r.pattern })));
    setTimeout(() => ctx.navigate(signinsUrl()), 700);
  } catch (e) { showError(e, msg); if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
}

async function renderSignins(ctx, params) {
  const filter = { personId: params.get("person") || "", ip: params.get("ip") || "", outcome: params.get("outcome") || "", before: params.get("before") || "" };
  const r = await call("ops.signins", filter);
  const msg = h("div", { "aria-live": "polite" });
  const addresses = r.addresses === true;
  const canBan = addresses && ctx.can("ops.ban");
  // An Admin can step into a member's account from their name here, read-only (ui.js › viewAsButton).
  const viewAsFor = (id, kind) => (ctx.can("admin.viewas") && id && id !== ctx.me.person.id && (kind === "intranet" || kind === "test") ? viewAsButton(ctx, id) : null);
  // A test account can also be acted as, not only viewed: a full session as the account, with the
  // banner and the switch back every stepped-in session gets. The server refuses anyone who is not
  // an Admin, and any account that is not a test account.
  const actAsFor = (id, kind) => {
    if (!ctx.can("testing.accounts") || !id || id === ctx.me.person.id || kind !== "test") return null;
    const btn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.test.actAs"));
    btn.addEventListener("click", async () => {
      try { await call("ops.testAccounts.actAs", { personId: id }); location.hash = "#/"; location.reload(); }
      catch (e) { showError(e, msg); }
    });
    return btn;
  };
  const link = (q) => `#/ops/signins?${new URLSearchParams(q)}`;
  const who = (x) => (x.person_id ? h("span", {}, h("a", { href: link({ person: x.person_id }) }, x.name || "—"), " ", viewAsFor(x.person_id, x.account_kind), " ", actAsFor(x.person_id, x.account_kind)) : h("span", { class: "muted" }, t("ops.signins.unknown")));
  const addr = (ip) => (ip ? h("a", { href: link({ ip }) }, h("code", {}, ip)) : "—");
  const outcomeBadge = (o) => h("span", { class: `badge ${o === "ok" ? "badge-ok" : o === "banned" ? "badge-danger" : "badge-warn"}` }, t(`ops.signins.outcome.${o}`));
  const filteredName = filter.personId ? ((r.log[0] && r.log[0].name) || ((r.people || []).find((p) => p.id === filter.personId) || {}).name || "") : "";
  const filtered = filter.personId || filter.ip || filter.outcome
    ? h("p", { class: "btn-row" },
      h("span", {}, filter.personId ? t("ops.signins.filtered.person", { name: filteredName })
        : filter.ip ? t("ops.signins.filtered.ip", { ip: filter.ip }) : t(`ops.signins.filtered.${filter.outcome}`)),
      h("a", { class: "btn btn-secondary btn-small", href: "#/ops/signins" }, t("ops.signins.showAll")))
    : h("p", { class: "btn-row" },
      ["refused", "banned"].map((o) => h("a", { class: "btn btn-secondary btn-small", href: link({ outcome: o }) }, t(`ops.signins.only.${o}`))));
  const last = r.log.length === 200 ? r.log[r.log.length - 1].id : null;

  const logSection = section(t("ops.signins.log.heading"),
    h("p", { class: "help" }, t("ops.signins.log.help", { days: String(r.keptDays) })),
    r.yourIp ? h("p", { class: "muted small" }, t("ops.signins.yourIp", { ip: r.yourIp })) : null,
    filtered, msg,
    table([
      { label: t("ops.signins.col.at"), sort: (x) => x.at, cell: (x) => whenBrief(x.at) },
      { label: t("ops.signins.col.person"), sort: (x) => x.name || "", cell: who },
      { label: t("ops.signins.col.method"), sort: (x) => t(`ops.signins.method.${METHOD_KEY[x.method] || "connect"}`), cell: (x) => t(`ops.signins.method.${METHOD_KEY[x.method] || "connect"}`) },
      { label: t("ops.signins.col.outcome"), sort: (x) => t(`ops.signins.outcome.${x.outcome}`), cell: (x) => h("span", {}, outcomeBadge(x.outcome), x.reason && x.outcome !== "ok" ? h("span", { class: "muted small" }, " ", x.reason) : null) },
      ...(addresses ? [{ label: t("ops.signins.col.ip"), sort: (x) => x.ip || x.last_ip || "", cell: (x) => addr(x.ip) }] : []),
      { label: t("ops.signins.col.browser"), sort: (x) => x.agent || "", cell: (x) => h("span", { class: "muted small" }, x.agent || "—") },
      ...(canBan ? [{ label: t("ops.signins.col.actions"), cell: (x) => (x.ip && x.ip !== r.yourIp && x.outcome !== "banned"
        ? h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => banAddress(ctx, x.ip, msg, e.currentTarget) }, t("ops.signins.ban"))
        : "") }] : []),
    ], r.log, { caption: t("ops.signins.log.heading"), empty: t("ops.signins.empty") }),
    last ? h("p", {}, h("a", { class: "btn btn-secondary btn-small", href: link({ ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), before: String(last) }) }, t("ops.signins.older"))) : null);

  const peopleTable = (rows) => table([
      { label: t("ops.signins.col.person"), sort: (x) => x.name || "", cell: (x) => h("span", {}, h("a", { href: link({ person: x.id }) }, x.name || "—"), " ", viewAsFor(x.id, x.account_kind), " ", actAsFor(x.id, x.account_kind)) },
      { label: t("ops.signins.last.col.roles"), sort: (x) => roleTitle(x.roles) || (x.intranet_roles || []).join(", "), cell: (x) => (x.account_kind === "master" ? t("ops.signins.admin") : x.account_kind === "test" || x.account_kind === "fixture" ? t("ops.test.badge") : roleTitle(x.roles) || (x.intranet_roles || []).join(", ")) },
      { label: t("ops.signins.last.col.at"), sort: (x) => x.last_signin_at || "", cell: (x) => (x.last_signin_at ? whenBrief(x.last_signin_at) : h("span", { class: "muted" }, t("ops.signins.never"))) },
      ...(addresses ? [{ label: t("ops.signins.col.ip"), sort: (x) => x.ip || x.last_ip || "", cell: (x) => addr(x.last_ip) }] : []),
    ], rows, { caption: t("ops.signins.last.heading") });
  const people = r.people || [];
  const never = people.filter(person => !person.last_signin_at);
  const lastSection = section(t("ops.signins.last.heading"), h("p", { class: "help" }, t("ops.signins.help")), peopleTable(people.filter(person => person.last_signin_at)),
    never.length ? h("details", { class: "signins-never" }, h("summary", {}, t("ops.signins.neverHeading", { n: String(never.length) })), peopleTable(never)) : null);

  const bans = r.bans || [];
  const pattern = h("input", { type: "text", maxlength: 64, autocomplete: "off", spellcheck: "false", required: true });
  const banMsg = h("div", { "aria-live": "polite" });
  const lift = async (b, btn) => {
    const ok = await confirmDialog({ title: () => t("ops.bans.lift"), body: () => t("ops.bans.liftPrompt", { pattern: b.pattern }), confirmLabel: () => t("ops.bans.lift") });
    if (!ok) return;
    const old = [...btn.childNodes];
    btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.replaceChildren(t("portal.working"));
    try { await call("ops.ban.lift", { id: b.id }); banMsg.replaceChildren(notice(t("ops.bans.lifted"))); setTimeout(() => ctx.navigate(signinsUrl()), 700); }
    catch (e) { showError(e, banMsg); if (btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.replaceChildren(...old); } }
  };
  const form = canBan ? h("form", { onsubmit: (e) => { e.preventDefault(); if (pattern.value.trim()) banAddress(ctx, pattern.value.trim(), banMsg, e.currentTarget.querySelector("button[type=submit]")); } },
    field("ban-pattern", t("ops.bans.pattern"), pattern, t("ops.bans.patternHelp"), { required: true }),
    h("div", { class: "btn-row btn-row-end" }, h("button", { type: "submit", class: "btn btn-danger" }, t("ops.bans.add")))) : null;
  const bansSection = section(t("ops.bans.heading"),
    h("div", { html: md("ops.bans.help") }),
    banMsg, form,
    table([
      { label: t("ops.bans.col.pattern"), sort: (x) => x.pattern, cell: (x) => h("code", {}, x.pattern) },
      { label: t("ops.bans.col.note"), sort: (x) => x.note || "", cell: (x) => x.note || "—" },
      { label: t("ops.bans.col.banned"), sort: (x) => x.created_at, cell: (x) => h("span", {}, x.created_by || "—", h("br"), h("span", { class: "muted small" }, whenBrief(x.created_at))) },
      { label: t("ops.bans.col.status"), sort: (x) => (x.lifted_at ? 1 : 0), cell: (x) => (x.lifted_at
        ? h("span", { class: "muted" }, t("ops.bans.liftedByName", { name: x.lifted_by || "—" }), h("br"), h("span", { class: "muted small" }, whenBrief(x.lifted_at)))
        : h("span", { class: "badge badge-danger" }, t("ops.bans.active"))) },
      ...(canBan ? [{ label: t("ops.signins.col.actions"), cell: (x) => (x.lifted_at ? "" : h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: (e) => lift(x, e.currentTarget) }, t("ops.bans.lift"))) }] : []),
    ], bans, { caption: t("ops.bans.heading"), empty: t("ops.bans.empty") }));

  return [lastSection, logSection, ...(addresses ? [bansSection] : [])];
}

/* ---------------- activity log ---------------- */

/* An audit row's details as plain name-and-value lines, one fact per line (the workflow
 * review, 3 December 2026) — the stored record itself is untouched; this is only how it reads. */
function auditDetails(details) {
  if (!details || !Object.keys(details).length) return "";
  const line = (v) => (v === null || v === undefined ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return h("ul", { class: "audit-details" }, Object.entries(details).map(([k, v]) =>
    h("li", {}, h("span", { class: "muted" }, `${k}:`), " ", Array.isArray(v) ? v.map(line).join(", ") : line(v))));
}

async function renderAudit(ctx, params) {
  const pageN = Math.max(1, Number(params.get("page")) || 1);
  const r = await call("ops.audit", { page: pageN });
  const nav = h("div", { class: "btn-row" },
    pageN > 1 ? h("a", { class: "btn btn-secondary btn-small", href: `#/ops/audit?page=${pageN - 1}` }, t("ops.audit.prev")) : null,
    h("span", { class: "muted" }, t("ops.audit.page", { n: String(pageN) })),
    (r.rows || []).length === 100 ? h("a", { class: "btn btn-secondary btn-small", href: `#/ops/audit?page=${pageN + 1}` }, t("ops.audit.next")) : null);
  return [
    h("p", { class: "help" }, t("ops.audit.help")),
    table([
      { label: t("ops.audit.col.at"), sort: (x) => x.at, cell: (x) => when(x.at) },
      { label: t("ops.audit.col.actor"), sort: (x) => x.actor || x.actor_kind, cell: (x) => x.actor || x.actor_kind },
      { label: t("ops.audit.col.action"), sort: (x) => x.action, cell: (x) => h("span", { class: "cluster" }, h("code", {}, x.action), " ", x.is_test ? h("span", { class: "badge badge-accent" }, t("ops.audit.test")) : null) },
      { label: t("ops.audit.col.target"), sort: (x) => [x.target_type, x.target_id].filter(Boolean).join(" "), cell: (x) => [x.target_type, x.target_id].filter(Boolean).join(" ") || "—" },
      { label: t("ops.audit.col.outcome"), sort: (x) => x.outcome, cell: (x) => x.outcome },
      { label: t("ops.audit.col.details"), cell: (x) => auditDetails(x.details) },
    ], r.rows || [], { caption: t("ops.tab.audit") }),
    nav,
  ];
}

/* ---------------- test accounts ----------------
 * Three Student Supporters for live testing (netlify/lib/test-accounts.mjs): each signs in at the Admin sign-in
 * with its address and the password set here, and can be offered a real SPILL by a coordinator's choice. */

async function renderTestAccounts(ctx) {
  const r = await call("ops.testAccounts");
  const reload = () => ctx.navigate(`/ops/testing?r=${Date.now()}`);
  const cards = r.accounts.map((a) => {
    const out = h("div", { "aria-live": "polite" });
    const pw = h("input", { type: "password", id: `ta-pw-${a.slot}`, autocomplete: "new-password", minlength: 8, maxlength: 200 });
    const setPw = h("button", { type: "submit", class: "btn btn-secondary btn-small" }, t(a.passwordSet ? "ops.test.changePassword" : "ops.test.setPassword"));
    const form = h("form", { class: "cluster", novalidate: true }, field(`ta-pw-${a.slot}`, t("ops.test.password"), pw, t("ops.test.passwordHelp")), " ", setPw);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setPw.disabled = true;
      setPw.textContent = t("portal.saving");
      try { await call("ops.testAccounts.password", { slot: a.slot, password: pw.value }); pw.value = ""; out.replaceChildren(notice(t("ops.test.passwordSaved"))); setTimeout(reload, 900); }
      catch (err) { setPw.disabled = false; setPw.textContent = t(a.passwordSet ? "ops.test.changePassword" : "ops.test.setPassword"); showError(err, out); }
    });
    // Act as the account (Admins only): a full session as it, until the banner's switch back.
    const actAs = a.enabled && a.passwordSet ? h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("ops.test.actAs")) : null;
    if (actAs) actAs.addEventListener("click", async () => {
      actAs.disabled = true;
      try { await call("ops.testAccounts.actAs", { slot: a.slot }); location.hash = "#/"; location.reload(); }
      catch (err) { actAs.disabled = false; showError(err, out); }
    });
    const flip = h("button", { type: "button", class: `btn btn-small ${a.enabled ? "btn-danger" : "btn-secondary"}`, disabled: !a.enabled && !a.passwordSet }, t(a.enabled ? "ops.test.switchOff" : "ops.test.switchOn"));
    flip.addEventListener("click", async () => {
      if (a.enabled && !(await confirmDialog({ title: () => t("ops.test.switchOff"), body: () => t(a.open ? "ops.test.offConfirmOpen" : "ops.test.offConfirm", { name: a.name, n: String(a.open) }), danger: true }))) return;
      flip.disabled = true;
      flip.textContent = t("portal.working");
      try { await call("ops.testAccounts.switch", { slot: a.slot, on: !a.enabled }); out.replaceChildren(notice(t(a.enabled ? "ops.test.isOff" : "ops.test.isOn"))); setTimeout(reload, 900); }
      catch (err) { flip.disabled = false; flip.textContent = t(a.enabled ? "ops.test.switchOff" : "ops.test.switchOn"); showError(err, out); }
    });
    return h("div", { class: "card stack" },
      h("h3", { class: "cluster" }, h("span", {}, a.name), " ", h("span", { class: `badge ${a.enabled ? "badge-ok" : "badge-warn"}` }, t(a.enabled ? "ops.test.on" : "ops.test.off"))),
      h("dl", { class: "profile-list" },
        h("dt", {}, t("ops.test.address")), h("dd", {}, a.email),
        h("dt", {}, t("ops.test.ssid")), h("dd", {}, a.ssid),
        h("dt", {}, t("ops.test.passwordState")), h("dd", {}, a.passwordSet ? t("ops.test.passwordSetAt", { date: when(a.passwordSetAt) }) : t("ops.test.noPassword")),
        h("dt", {}, t("ops.test.lastSignin")), h("dd", {}, a.lastSigninAt ? when(a.lastSigninAt) : t("ops.signins.never")),
        h("dt", {}, t("ops.test.open")), h("dd", {}, String(a.open))),
      form, h("div", { class: "btn-row" }, flip, actAs), out);
  });
  return [h("div", { html: md("ops.test.help") }), h("div", { class: "stack" }, cards)];
}

/* ---------------- email opens (Admins only; netlify/lib/mail/opens.mjs) ---------------- */

/* A copy line's counts as tinted chips (the badge recipe; the Coverage treatment, the owner,
 * 3 December 2026): the rendered line is split around each count in turn, so every word survives
 * in order; a count the line does not carry (its words edited away) stays in prose. */
function chipCounts(line, values) {
  const parts = [];
  let rest = line;
  for (const v of values) {
    const i = v ? rest.indexOf(v) : -1;
    if (i < 0) continue;
    parts.push(rest.slice(0, i), h("span", { class: "badge badge-primary" }, v));
    rest = rest.slice(i + v.length);
  }
  parts.push(rest);
  return parts;
}

async function renderOpens(ctx, params) {
  // The template names in the picker and the table are the definitions' labels, asked for
  // as this screen opens (see renderQueue).
  await loadEmailData();
  // The period and template are remembered (choices.js): an address that names them wins; one
  // that names neither asks for the ones last left chosen. What the server used is what is kept.
  const choices = remembered(ctx, "opens");
  const saved = params.get("days") === null && params.get("template") === null ? choices.get() : null;
  if (saved === null) choices.set({ days: params.get("days") || "", template: params.get("template") || "" });
  const r = await call("ops.opens", { days: Number(params.get("days")) || (saved && Number(saved.days)) || 30, template: params.get("template") || (saved && saved.template) || "" });
  choices.set({ days: String(r.days), template: r.template || "" });
  const pct = (x) => `${Math.round(x * 100)}%`;
  const weekOf = (ymd) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
  const go = (days, template) => ctx.navigate(`/ops/opens?days=${days}${template ? `&template=${template}` : ""}`);
  const daysGroup = h("fieldset", { class: "field" }, h("legend", {}, t("ops.opens.period")),
    r.periods.map((d) => h("label", { class: "check" }, h("input", { type: "radio", name: "opens-days", value: String(d), checked: d === r.days }), h("span", {}, t("ops.opens.days", { n: String(d) })))));
  const byLabel = [...TEMPLATE_KEYS].sort((a, b) => TEMPLATES[a].label.localeCompare(TEMPLATES[b].label));
  const tplSel = h("select", { id: "opens-template", class: "select-fit" }, [h("option", { value: "" }, t("ops.opens.allTemplates")),
    ...byLabel.map((k) => h("option", { value: k, selected: k === r.template }, TEMPLATES[k].label))]);
  const pickedDays = () => { const p = daysGroup.querySelector("input:checked"); return p ? p.value : String(r.days); };
  daysGroup.addEventListener("change", () => go(pickedDays(), tplSel.value));
  tplSel.addEventListener("change", () => go(pickedDays(), tplSel.value));
  const withheld = () => h("span", { class: "muted" }, t("ops.opens.withheld", { n: String(r.floor) }));
  const cols = [
    { label: t("ops.opens.col.template"), cell: (x) => (x.template ? kindCell(x.template) : h("strong", {}, t("ops.opens.total"))) },
    { label: t("ops.opens.col.sent"), cell: (x) => String(x.sent) },
    { label: t("ops.opens.col.opened"), cell: (x) => (x.shown ? String(x.opened) : withheld()) },
    { label: t("ops.opens.col.rate"), cell: (x) => (x.shown ? h("span", { class: "opens-rate" }, h("span", { class: "opens-bar", style: `--rate:${Math.round(x.rate * 100)}%`, "aria-hidden": "true" }), pct(x.rate)) : "") },
    { label: t("ops.opens.col.opens"), cell: (x) => (x.shown ? String(x.opens) : "") },
  ];
  const rows = r.template ? r.rows.filter((x) => x.template === r.template) : r.rows;
  // Each week leads with the calendar disc and carries its sent/opened counts as chips (the Coverage
  // treatment, the owner, 3 December 2026); the rate bar and the rate in the line stay as they are.
  const weeks = h("ol", { class: "opens-weeks" }, r.weeks.map((w) => h("li", {},
    h("span", { class: "opens-icon", "aria-hidden": "true", html: iconSvg("calendar", { size: 22, strokeWidth: 2 }) }),
    h("span", { class: "opens-week" }, t("ops.opens.week", { date: weekOf(w.week) })),
    w.shown ? h("span", { class: "opens-rate" }, h("span", { class: "opens-bar", style: `--rate:${Math.round(w.rate * 100)}%`, "aria-hidden": "true" }),
      chipCounts(t("ops.opens.weekLine", { sent: String(w.sent), opened: String(w.opened), rate: pct(w.rate) }), [String(w.sent), String(w.opened)]))
      : h("span", { class: "muted" }, w.sent ? t("ops.opens.withheld", { n: String(r.floor) }) : "—"))));
  // The filters stand in a card of their own directly above the results they filter, and the
  // two lines that stood flat under the results close the Week by Week card (containers rest,
  // 4 December 2026). No words changed; the nodes only move inside the boundaries.
  return [
    h("section", { class: "card opens-filters" },
      h("div", { class: "help", html: md("ops.opens.help") }),
      r.signing ? null : h("div", { class: "alert alert-info", html: md("ops.opens.noKey") }),
      h("div", { class: "cluster" }, daysGroup, " ", field("opens-template", t("ops.opens.template"), tplSel))),
    section(t("ops.opens.days", { n: String(r.days) }),
      rows.length ? table(cols, r.template ? rows : [...rows, { template: "", ...r.total }]) : h("p", { class: "muted" }, t("ops.opens.none")),
      h("p", { class: "help" }, t("ops.opens.floor", { n: String(r.floor) })),
      r.testOpened ? h("p", { class: "help" }, t("ops.opens.test", { n: String(r.testOpened) })) : null),
    section(t("ops.opens.weeks"), weeks,
      h("div", { class: "help", html: md("ops.opens.estimate") }),
      h("p", { class: "help" }, t("ops.opens.kept", { days: String(r.keepDays) }))),
  ];
}

/* Service Metrics (netlify/lib/domain/metrics.mjs): aggregate service totals for Admins
 * only \u2014 the tab appears only with the ops.metrics capability, and the server refuses
 * everyone else. The Export button downloads exactly what the page shows: the CSV is made
 * here, in the browser, from the figures the server already gated, so the export sits
 * behind the same gate and carries nothing the page does not show. */
async function renderMetrics(ctx, params) {
  const r = await call("ops.metrics");
  const durCell = (d, key) => (d.withheld ? t("ops.metrics.withheld") : t("ops.metrics.hours", { n: String(d[key]) }));
  const helpCell = (x) => (x.ratings.average != null
    ? t("ops.metrics.ratingLine", { avg: String(x.ratings.average), n: String(x.ratings.n) })
    : x.ratings.withheld ? t("ops.metrics.withheld") : t("ops.metrics.noRatings"));
  const spillCols = [
    { label: t("ops.metrics.col.period"), sort: (x) => x.period, cell: (x) => x.period },
    { label: t("ops.metrics.col.received"), sort: (x) => x.received, cell: (x) => String(x.received) },
    { label: t("ops.metrics.col.sent"), sort: (x) => x.sent, cell: (x) => String(x.sent) },
    { label: t("ops.metrics.col.completed"), sort: (x) => x.completed, cell: (x) => String(x.completed) },
    { label: t("ops.metrics.col.flagged"), sort: (x) => x.closedFlagged, cell: (x) => String(x.closedFlagged) },
    { label: t("ops.metrics.col.junk"), sort: (x) => x.junked, cell: (x) => String(x.junked) },
    { label: t("ops.metrics.col.expired"), sort: (x) => x.expired, cell: (x) => String(x.expired) },
    { label: t("ops.metrics.col.cancelled"), sort: (x) => x.cancelled, cell: (x) => String(x.cancelled) },
  ];
  const timeCols = (withSupporters) => [
    { label: t("ops.metrics.col.period"), sort: (x) => x.period, cell: (x) => x.period },
    { label: t("ops.metrics.col.firstMedian"), sort: (x) => (x.firstResponse.withheld ? null : x.firstResponse.medianHours), cell: (x) => durCell(x.firstResponse, "medianHours") },
    { label: t("ops.metrics.col.firstP90"), sort: (x) => (x.firstResponse.withheld ? null : x.firstResponse.p90Hours), cell: (x) => durCell(x.firstResponse, "p90Hours") },
    { label: t("ops.metrics.col.sendMedian"), sort: (x) => (x.toSend.withheld ? null : x.toSend.medianHours), cell: (x) => durCell(x.toSend, "medianHours") },
    { label: t("ops.metrics.col.sendP90"), sort: (x) => (x.toSend.withheld ? null : x.toSend.p90Hours), cell: (x) => durCell(x.toSend, "p90Hours") },
    { label: t("ops.metrics.col.helpfulness"), sort: (x) => (x.ratings.average != null ? x.ratings.average : null), cell: helpCell },
    ...(withSupporters ? [
      { label: t("ops.metrics.col.supporters"), sort: (x) => x.activeSupporters, cell: (x) => (x.activeSupporters == null ? "" : String(x.activeSupporters)) },
      { label: t("ops.metrics.col.perSupporter"), sort: (x) => x.perSupporter, cell: (x) => (x.perSupporter == null ? "" : String(x.perSupporter)) },
    ] : []),
  ];

  const esc = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csvHead = [t("ops.metrics.col.period"), t("ops.metrics.col.received"), t("ops.metrics.col.sent"), t("ops.metrics.col.completed"),
    t("ops.metrics.col.flagged"), t("ops.metrics.col.junk"), t("ops.metrics.col.expired"), t("ops.metrics.col.cancelled"),
    t("ops.metrics.col.firstMedian"), t("ops.metrics.col.firstP90"), t("ops.metrics.col.sendMedian"), t("ops.metrics.col.sendP90"),
    t("ops.metrics.col.helpfulness"), t("ops.metrics.col.supporters"), t("ops.metrics.col.perSupporter")].map(esc).join(",");
  const csvRow = (x) => [x.period, x.received, x.sent, x.completed, x.closedFlagged, x.junked, x.expired, x.cancelled,
    durCell(x.firstResponse, "medianHours"), durCell(x.firstResponse, "p90Hours"), durCell(x.toSend, "medianHours"), durCell(x.toSend, "p90Hours"),
    helpCell(x), x.activeSupporters == null ? "" : x.activeSupporters, x.perSupporter == null ? "" : x.perSupporter].map(esc).join(",");
  const pair = (label, v) => [label, v].map(esc).join(",");
  const exportBtn = h("button", { class: "btn", type: "button" }, t("ops.metrics.export"));
  exportBtn.addEventListener("click", () => {
    const lines = [t("ops.tab.metrics"), "", t("ops.metrics.now"),
      pair(t("ops.metrics.open"), r.now.openTotal), pair(t("ops.metrics.waiting"), r.now.waiting),
      pair(t("ops.metrics.inProgress"), r.now.inProgress), pair(t("ops.metrics.leadership"), r.now.leadership),
      pair(t("ops.metrics.activeSupporters"), r.now.activeSupporters),
      pair(t("ops.metrics.openPer"), r.now.openPerSupporter == null ? "" : r.now.openPerSupporter),
      "", t("ops.metrics.byYear"), csvHead, ...r.years.map(csvRow),
      "", t("ops.metrics.byMonth"), csvHead, ...r.months.map(csvRow)];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = h("a", { href: URL.createObjectURL(blob), download: "spill-service-metrics.csv" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });

  return [
    section(t("ops.tab.metrics"),
      h("div", { class: "btn-row" }, exportBtn)),
    section(t("ops.metrics.now"),
      h("dl", { class: "profile-list" },
        h("dt", {}, t("ops.metrics.open")), h("dd", {}, String(r.now.openTotal)),
        h("dt", {}, t("ops.metrics.waiting")), h("dd", {}, String(r.now.waiting)),
        h("dt", {}, t("ops.metrics.inProgress")), h("dd", {}, String(r.now.inProgress)),
        h("dt", {}, t("ops.metrics.leadership")), h("dd", {}, String(r.now.leadership)),
        h("dt", {}, t("ops.metrics.activeSupporters")), h("dd", {}, String(r.now.activeSupporters)),
        h("dt", {}, t("ops.metrics.openPer")), h("dd", {}, r.now.openPerSupporter == null ? "" : String(r.now.openPerSupporter)))),
    section(t("ops.metrics.byYear"),
      table(spillCols, r.years, { caption: t("ops.metrics.spills"), empty: t("ops.metrics.none") }),
      table(timeCols(true), r.years, { caption: t("ops.metrics.times"), empty: t("ops.metrics.none") })),
    section(t("ops.metrics.byMonth"),
      table(spillCols, r.months, { caption: t("ops.metrics.spills"), empty: t("ops.metrics.none") }),
      table(timeCols(false), r.months, { caption: t("ops.metrics.times"), empty: t("ops.metrics.none") })),
  ];
}

/* Bug Reports (netlify/lib/bugs.mjs): what people reported from the website (nobody named) and the portal (named),
 * open ones first. Mark Fixed, and a quieter Dismiss or Reopen, on each; Copy copies every open report as one block, as
 * Connect's does. */
async function renderBugs(ctx, params) {
  const SHOW = ["open", "fixed", "dismissed", "all"];
  // The view is remembered (choices.js): an address that names one wins; one that names none
  // opens on the view last left chosen.
  const choices = remembered(ctx, "bugs");
  const saved = params.get("show") === null ? choices.get() : null;
  const show = SHOW.includes(params.get("show")) ? params.get("show") : saved && SHOW.includes(saved.show) ? saved.show : "open";
  choices.set({ show });
  const r = await call("ops.bugs");
  const list = show === "all" ? r.reports : r.reports.filter((x) => x.status === show);
  const out = h("div", { "aria-live": "polite" });
  const from = (x) => (x.source === "site" ? t("ops.bugs.site") : t("ops.bugs.portal", { name: x.person_name || t("ops.bugs.removed") }));
  const copy = h("button", { type: "button", class: "btn btn-primary", disabled: !r.reports.some((x) => x.status === "open") }, t("ops.bugs.copy"));
  copy.addEventListener("click", async () => {
    const open = r.reports.filter((x) => x.status === "open");
    const text = [t("ops.bugs.copyHeading", { n: String(open.length) }), ...open.map((x) =>
      `#${x.id} · ${from(x)}${x.page ? ` · ${x.page}` : ""} · ${when(x.created_at)}\n  ${x.words.replace(/\n/g, "\n  ")}`)].join("\n\n");
    try { await navigator.clipboard.writeText(text); out.replaceChildren(notice(t("ops.bugs.copied", { n: String(open.length) }))); }
    catch { out.replaceChildren(h("textarea", { rows: 10, readonly: true, class: "notes-copy" }, text)); out.firstChild.select(); }
  });
  /* A status change redraws the one card (the mail queue's way): the card is rebuilt where it
   * stands, or leaves a filtered view it no longer belongs to; the counts and the Copy button
   * follow. The page is not drawn again. */
  const cards = new Map();
  const holder = h("div", {});
  const refreshChrome = () => {
    for (const s of SHOW) { const link = filterLinks.get(s); if (link) link.textContent = t(`ops.bugs.show.${s}`, { n: String(s === "all" ? r.reports.length : r.reports.filter((x) => x.status === s).length) }); }
    copy.disabled = !r.reports.some((x) => x.status === "open");
  };
  const setStatus = async (x, status, btn) => {
    const old = [...btn.childNodes];
    btn.disabled = true;
    btn.replaceChildren(t("portal.working"));
    try {
      await call("ops.bugs.status", { id: x.id, status });
      x.status = status; x.status_at = new Date().toISOString(); x.status_name = (ctx.me && ctx.me.person && ctx.me.person.name) || x.status_name;
      const el = cards.get(x.id);
      if (el) {
        if (show === "all" || x.status === show) el.replaceWith(card(x));
        else { el.remove(); cards.delete(x.id); }
      }
      if (!holder.querySelector(".bug-card")) { holder.replaceChildren(emptyCard()); kept.remove(); }
      refreshChrome();
      out.replaceChildren(notice(t("portal.saved")));
    }
    catch (e) { showError(e, out); btn.disabled = false; btn.replaceChildren(...old); }
  };
  const kept = h("p", { class: "help" }, t("ops.bugs.kept", { days: String(r.keepDays) }));
  /* The empty state stands in a card (the portal's section.card, as the containers sweep set):
   * the "none" line and the kept line together inside it, so the page's only words never sit flat
   * on the background. When reports show, each report is its own card and the kept line stands
   * under the list, as help prose does across the portal. */
  const emptyCard = () => h("section", { class: "card" },
    h("p", { class: "muted" }, t(`ops.bugs.none.${show}`)),
    h("p", { class: "help" }, t("ops.bugs.kept", { days: String(r.keepDays) })));
  const card = (x) => {
    const acts = [];
    if (x.status === "open") {
      const fixed = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("ops.bugs.fixed"));
      const dismiss = h("button", { type: "button", class: "btn btn-small btn-quiet" }, t("ops.bugs.dismiss"));
      fixed.addEventListener("click", () => setStatus(x, "fixed", fixed));
      dismiss.addEventListener("click", () => setStatus(x, "dismissed", dismiss));
      acts.push(fixed, dismiss);
    } else {
      const reopen = h("button", { type: "button", class: "btn btn-small btn-quiet" }, t("ops.bugs.reopen"));
      reopen.addEventListener("click", () => setStatus(x, "open", reopen));
      acts.push(reopen);
    }
    const el = h("article", { class: `card bug-card is-${x.status}` },
      h("div", { class: "bug-card-head" },
        h("strong", {}, `#${x.id}`),
        h("span", { class: "muted small" }, [from(x), x.page ? t("ops.bugs.page", { page: x.page }) : null, when(x.created_at)].filter(Boolean).join(" · ")),
        h("span", { class: `badge ${x.status === "open" ? "badge-warn" : x.status === "fixed" ? "badge-ok" : ""}` }, t(`ops.bugs.status.${x.status}`))),
      h("p", { class: "prewrap bug-words", "data-data": "" }, x.words),
      x.status !== "open" && x.status_at ? h("p", { class: "muted small" }, t("ops.bugs.closedBy", { status: t(`ops.bugs.status.${x.status}`), name: x.status_name || "—", at: when(x.status_at) })) : null,
      h("div", { class: "btn-row" }, acts));
    cards.set(x.id, el);
    return el;
  };
  if (list.length) holder.appendChild(h("div", { class: "stack bug-list" }, list.map(card)));
  else holder.appendChild(emptyCard());
  const filterLinks = new Map();
  const filter = h("nav", { class: "segmented segmented-v1 bug-filter", "aria-label": t("ops.bugs.show") }, SHOW.map((s) => {
    const link = h("a", { class: "segmented-btn", href: `#/ops/bugs?show=${s}`, "aria-current": s === show ? "page" : null },
      t(`ops.bugs.show.${s}`, { n: String(s === "all" ? r.reports.length : r.counts[s] || 0) }));
    filterLinks.set(s, link);
    return link;
  }));
  return [
    h("div", { class: "bug-toolbar" }, copy, filter),
    out,
    holder,
    list.length ? kept : null,
  ];
}

async function render(ctx, groups, params) {
  const allowed = TABS.filter((x) => ctx.can(...x.caps));
  const want = groups[0] || "";
  if (want === "test-accounts") return ctx.navigate("/ops/testing");
  if(want && !allowed.some(x=>x.id===want))return denied();
  const tab = allowed.find((x) => x.id === want) || allowed.find((x) => !MORE_TABS.includes(x.id)) || allowed[0];
  if (!tab) return denied();
  const body = tab.id === "health" ? await renderHealth(ctx)
    : tab.id === "settings" ? await renderSettings(ctx, params)
    : tab.id === "recruitment" ? await (await import("./recruitment-settings.js")).recruitmentSettings(ctx, params)
    : tab.id === "announcements" ? [await (await import("./announcements-editor.js")).announcementsSection()]
    : tab.id === "testing" ? [...(ctx.can("testing.manage") ? await (await import("./testing.js")).testingSections(ctx, params) : []),
      ...(ctx.can("testing.accounts") ? [foldCard(t("ops.tab.testAccounts"), false, ...await renderTestAccounts(ctx))] : [])]
    : tab.id === "roles" ? await renderRoles(ctx, params)
    : tab.id === "signins" ? await renderSignins(ctx, params)
    : tab.id === "test-accounts" ? await renderTestAccounts(ctx)
    : tab.id === "opens" ? await renderOpens(ctx, params)
    : tab.id === "metrics" ? await renderMetrics(ctx, params)
    : tab.id === "bugs" ? await renderBugs(ctx, params)
    : await renderAudit(ctx, params);
  page(t("ops.heading"), tabBar(ctx, tab.id), ...body);
  if (params.get("set") && (tab.id === "settings" || tab.id === "roles" || tab.id === "announcements")) focusSetting(params.get("set"));
}

export const routes = [
  { pattern: /^\/ops(?:\/(health|settings|recruitment|announcements|testing|roles|signins|test-accounts|opens|metrics|bugs|audit))?$/, render, caps: TABS.flatMap((x) => x.caps) },
];

void errorText;
