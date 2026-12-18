import { loadingState } from "../../lib/loading.js";
/* Shared machinery for the website/theme/email editors: per-key base digests (so two editors'
 * different keys merge and the same key conflicts) and the publish toolbar. Changes go right to
 * live (the owner, 21 November 2026): there is no draft — an unsaved change lives only on this
 * page, and Publish puts it live at once. Nothing here is kept in browser storage. */

import { call } from "../../lib/api.js";
import { FIELD_BY_KEY, loadEditorData } from "../../lib/staff-data.js";
import { normalizeImageLink } from "/shared/image-link.mjs";
import { h, clear, t, md, announce } from "../ui.js";
import { showError, notice, field } from "../ui.js";

/* The sticky stack on this page (placement ruling, 16 November 2026): the portal's header, then this
 * toolbar, then a tab's own bar (the website editor's section index, the email editor's template bar).
 * Each bar's `top` is measured, because the header's height changes with the width and the toolbar's
 * height changes with its status and messages. One placement pass sets all three, and a ResizeObserver
 * on the toolbar re-runs it whenever the toolbar's height changes, so a tab's bar is never left
 * sitting under the toolbar. */
export function headerHeight() {
  const head = document.querySelector(".portal-header");
  return head && ["sticky", "fixed"].includes(getComputedStyle(head).position) ? head.getBoundingClientRect().height : 0;
}
export function toolbarHeight() {
  const bar = document.querySelector(".editor-toolbar");
  return bar ? bar.getBoundingClientRect().height : 0;
}
/* How far down the sticky stack reaches before a tab's own bar: the header plus this toolbar. A tab
 * with no toolbar in the page measures the header alone, as before. */
export function stickyStackTop() { return headerHeight() + toolbarHeight(); }

let toolbarObserver = null;
let toolbarWatching = false;
export function placeEditorBars() {
  const toolbar = document.querySelector(".editor-toolbar");
  if (toolbar) toolbar.style.setProperty("--editor-toolbar-top", `${Math.round(headerHeight())}px`);
  const below = `${Math.round(stickyStackTop())}px`;
  const index = document.querySelector(".site-index");
  if (index) index.style.setProperty("--site-idx-top", below);
  const tpl = document.querySelector(".tpl-bar");
  if (tpl) tpl.style.setProperty("--tpl-top", below);
}
function watchToolbar(el) {
  placeEditorBars();
  if (!toolbarWatching) {
    toolbarWatching = true;
    window.addEventListener("resize", placeEditorBars);
  }
  if (typeof ResizeObserver !== "undefined") {
    if (!toolbarObserver) toolbarObserver = new ResizeObserver(() => placeEditorBars());
    toolbarObserver.disconnect();
    toolbarObserver.observe(el);
  }
  setTimeout(placeEditorBars, 0);
}

/* ---- the same digest as netlify/lib/content.mjs ---- */

export function canonicalJson(value) {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  return JSON.stringify(value);
}

export async function digest(value) {
  const bytes = new TextEncoder().encode(canonicalJson(value === undefined ? null : value));
  const buf = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

export const same = (a, b) => canonicalJson(a ?? null) === canonicalJson(b ?? null);
export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/* Draft key → value inside a scope's data, mirroring getPath in netlify/lib/content.mjs. */
export function getPath(data, key) {
  const d = data || {};
  const parts = key.split(".");
  if (parts[0] === "tokens") return (d.tokens || {})[parts.slice(1).join(".")];
  if (parts[0] === "surfaces") return ((d.surfaces || {})[parts[1]] || {})[parts.slice(2).join(".")];
  if (parts[0] === "templates") return (d.templates || {})[parts[1]];
  if (parts[0] === "oneoffs") return (d.oneoffs || {})[parts[1]];
  if (parts[0] === "forms") return (d.forms || {})[parts[1]];
  return d[key];
}
export function setPath(data, key, value) {
  const parts = key.split(".");
  const del = value === null || value === undefined;
  if (parts[0] === "tokens") { data.tokens = { ...(data.tokens || {}) }; const k = parts.slice(1).join("."); if (del) delete data.tokens[k]; else data.tokens[k] = value; return; }
  if (parts[0] === "surfaces") {
    data.surfaces = { ...(data.surfaces || {}) };
    const s = parts[1]; const k = parts.slice(2).join(".");
    data.surfaces[s] = { ...(data.surfaces[s] || {}) };
    if (del) delete data.surfaces[s][k]; else data.surfaces[s][k] = value;
    return;
  }
  if (parts[0] === "templates") { data.templates = { ...(data.templates || {}) }; if (del) delete data.templates[parts[1]]; else data.templates[parts[1]] = value; return; }
  if (parts[0] === "oneoffs") { data.oneoffs = { ...(data.oneoffs || {}) }; if (del) delete data.oneoffs[parts[1]]; else data.oneoffs[parts[1]] = value; return; }
  if (parts[0] === "forms") { data.forms = { ...(data.forms || {}) }; if (del) delete data.forms[parts[1]]; else data.forms[parts[1]] = value; return; }
  if (del) delete data[key]; else data[key] = value;
}

/* A field's name and help are fields themselves (the meta.* keys on the Field Names and Help
 * screen, registry.mjs). The site editor reads the name from its session, so a rename typed in
 * this session shows before it is published; anything else falls back to the definition's name. */
export function fieldLabel(session, f) {
  if (session && session.scope === "site") { const v = session.current(`meta.${f.key}.label`); if (typeof v === "string" && v) return v; }
  return f.label;
}
export function fieldHelp(session, f) {
  if (session && session.scope === "site") { const v = session.current(`meta.${f.key}.help`); if (typeof v === "string" && v) return v; }
  return f.help || "";
}
export function screenLabel(session, s) {
  if (session && session.scope === "site") { const v = session.current(`meta.screen.${s.id}.label`); if (typeof v === "string" && v) return v; }
  return s.label;
}

/* One editing session over one scope. `pending` holds unsaved local changes (value null = reset). */
export class DraftSession {
  // real: the on-page editor's, which reaches the server even while a tutorial runs (lib/api.js › call).
  constructor(scope, { real = false } = {}) {
    this.scope = scope;
    this.real = real;
    this.state = null;
    this.pending = new Map();
    this.listeners = new Set();
  }
  async load() {
    this.state = await call("editor.state", { scope: this.scope }, { persistent: true, real: this.real });
    return this;
  }
  get publishedVersion() { return this.state ? this.state.published.version : 0; }
  /* The stored draft is no longer read (the owner, 21 November 2026: changes go right to live).
   * The server keeps the data, unused; a session sees the published values and its own pending
   * changes only. */
  get meta() { return {}; }
  inDraft(key) { return Object.prototype.hasOwnProperty.call(this.meta, key); }
  /* What is live for this key right now (the published value). */
  serverValue(key) { return this.inDraft(key) ? this.meta[key].value : getPath(this.state.published.data, key); }
  publishedValue(key) { return getPath(this.state.published.data, key); }
  /* What this editor currently shows for the key (unsaved change, else server value). */
  current(key) { return this.pending.has(key) ? this.pending.get(key) : this.serverValue(key); }
  set(key, value) { this.pending.set(key, value); this.emit(); }
  unset(key) { this.pending.delete(key); this.emit(); }
  get dirty() { return this.pending.size > 0; }
  /* Published data with the pending changes applied: what a publish would produce. */
  proposed() {
    const data = clone(this.state.published.data || {}) || {};
    for (const [k, m] of Object.entries(this.meta)) setPath(data, k, m.value);
    for (const [k, v] of this.pending) setPath(data, k, v);
    return data;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) { try { fn(); } catch (e) { console.error(e); } } }

  /* Publish (editor.save; P S1, 25 October 2026; the only save since 21 November 2026): the pending
   * changes become the next live version at once, all or nothing: a conflict on one key keeps every
   * pending change here, and so does a refusal (a problem to fix, or no publish permission — the
   * server refuses anyone who may not publish; there is no draft to file changes in). `force` keys
   * are sent without a base (keep mine). `only` narrows the publish to the named pending keys —
   * Search All Text publishes just the keys it changed, so a change left unsaved in another tab is
   * never put live from there; the rest stay pending. Returns the server's answer:
   * { conflicts, published, version }. */
  async saveLive(force = new Set(), only = null) {
    const keys = only ? [...only].filter((k) => this.pending.has(k)) : [...this.pending.keys()];
    if (!keys.length) return { conflicts: [], published: false };
    const changes = {};
    for (const k of keys) {
      const v = this.pending.get(k);
      changes[k] = force.has(k) ? { value: v } : { value: v, base: await digest(this.serverValue(k) ?? null) };
    }
    const r = await call("editor.save", { scope: this.scope, changes }, { persistent: true, real: this.real });
    if (!r.conflicts.length) for (const k of keys) this.pending.delete(k);
    await this.load();
    this.emit();
    return r;
  }
}

/* The toolbar every scope shares: the live version, Publish for whoever may publish, and
 * conflict resolution. There are no draft actions (the owner, 21 November 2026). */
export function draftToolbar(session, { onPublished, extra = null } = {}) {
  const status = h("div", { class: "editor-status", "aria-live": "polite" });
  const out = h("div", { class: "editor-messages" });

  function refreshStatus() {
    clear(status);
    status.appendChild(h("span", { class: "badge" }, t("editor.site.publishedVersion", { n: String(session.publishedVersion) })));
  }
  session.on(refreshStatus);

  // The toolbar's momentary outcome lines (published, no changes, kept theirs, ready to publish)
  // clear themselves after 6 seconds (the owner, 23 November 2026); the problems and conflict
  // panels stay until the person acts.
  // Publish: the changes go live at once. A conflict shows both versions, and keeping mine
  // publishes again the same way; a problem shows what to fix, and the changes stay here.
  const saveLiveBtn = h("button", { type: "button", class: "btn btn-primary btn-push" }, t("editor.saveLive"));
  async function saveLive(force) {
    const r = await session.saveLive(force);
    if (r.conflicts && r.conflicts.length) {
      out.replaceChildren(conflictPanel(session, r.conflicts, (text) => { out.replaceChildren(notice(text, "success", { dismissAfter: 6000 })); }, saveLive));
      return;
    }
    const publishedNote = notice(t("editor.msg.published", { n: String(r.version) }), "success", { dismissAfter: 6000 });
    const w = warningsPanel(r.warnings);
    if (w) out.replaceChildren(publishedNote, w);
    else out.replaceChildren(publishedNote);
    if (onPublished) onPublished(r);
  }
  async function runSave() {
    saveLiveBtn.disabled = true;
    saveLiveBtn.textContent = t("portal.saving");
    try {
      if (!session.pending.size) { out.replaceChildren(notice(t("editor.site.noChanges"), "info", { dismissAfter: 6000 })); return; }
      await saveLive();
    } catch (e) {
      if (e.body && Array.isArray(e.body.problems)) {
        // A problem can name a field this tab never loaded (a stale saved text on another
        // screen blocks every publish): fetch those fields' definitions before the panel
        // draws, so the remedy — the reset in the error itself — is offered for them as it
        // was when the whole set travelled. A failed fetch costs only the button; the
        // panel still names the field.
        const missing = [...new Set(e.body.problems.map((p) => p.key).filter((k) => k && !FIELD_BY_KEY[k]))];
        if (missing.length) { try { await loadEditorData({ keys: missing }); } catch { /* the panel names the key either way */ } }
        out.replaceChildren(problemsPanel(e.body.problems, { session, retry: runSave }));
      }
      else showError(e, out);
    } finally { saveLiveBtn.disabled = false; saveLiveBtn.textContent = t("editor.saveLive"); }
  }
  saveLiveBtn.addEventListener("click", runSave);

  refreshStatus();
  const canPublish = !!(session.canPublish);
  const el = h("div", { class: "editor-toolbar card card-quiet" },
    // Whoever may publish: Publish, and nothing else — changes go right to live. Anyone else has
    // no save action here: they cannot put changes live, and there is no draft to file them in.
    // The Live Version badge rides in the Publish row, to the button's right (the owner,
    // 23 November 2026); for a person who may not publish it stands alone in that same row.
    h("div", { class: "btn-row" }, ...(canPublish ? [saveLiveBtn] : []), status, extra),
    out);
  watchToolbar(el);
  return {
    el,
    out, saveLive: canPublish ? saveLive : null,
  };
}

/* What publishing removed on its own (the owner, 24 November 2026): stray settings that
 * pointed at something that no longer exists, dropped by validation while the publish
 * went ahead. Shown where the problems appear, as information — never as a refusal. */
export function warningsPanel(warnings) {
  if (!warnings || !warnings.length) return null;
  return h("div", { class: "alert alert-info" },
    h("p", {}, t("editor.msg.warnings", { count: String(warnings.length) })),
    h("ul", {}, warnings.slice(0, 40).map((p) => h("li", {}, p.message || p.detail || p.key))));
}

/* The problems a publish refused with, each naming its field and what is wrong. With a
 * remedy (a site session and a way to publish again), a problem on a saved text also offers
 * its fix here (the owner, 25 November 2026: an error carries its fix in the portal): reset
 * that text, which clears its saved wording and publishes through the same save — the
 * server checks the publish permission again on that call, so the button grants nothing.
 * Where the field's own row is on this page (the Website text tab), Show Me takes the
 * person to it. Other scopes name their items the same way but offer no reset: their
 * problems are not single saved texts (a theme colour pair, a form's shape), and no
 * one-press fix exists for them. */
export function problemsPanel(problems, remedy = null) {
  const errors = (problems || []).filter((p) => !p.warning);
  const warnings = (problems || []).filter((p) => p.warning);
  if (!errors.length && !warnings.length) return notice(t("editor.msg.checkOk"), "success", { dismissAfter: 6000 });
  if (!errors.length) return warningsPanel(warnings);
  const canFix = !!(remedy && remedy.session && remedy.session.scope === "site");
  let hintShown = false;
  const item = (p) => {
    const li = h("li", {}, p.message || p.detail || p.key);
    if (!canFix || !FIELD_BY_KEY[p.key]) return li;
    const actions = [];
    const row = document.querySelector(`.edit-field[data-key="${p.key}"]`);
    if (row) {
      const show = h("button", { type: "button", class: "btn btn-link btn-small" }, t("editor.onpage.locate"));
      show.addEventListener("click", () => { row.scrollIntoView({ block: "center" }); row.classList.add("edit-flash"); setTimeout(() => row.classList.remove("edit-flash"), 1600); });
      actions.push(show);
    }
    const reset = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.reset"));
    reset.addEventListener("click", async () => {
      reset.disabled = true;
      remedy.session.set(p.key, null);
      try { await remedy.retry(); } catch { reset.disabled = false; }
    });
    actions.push(reset);
    li.appendChild(h("span", { class: "btn-row" }, ...actions));
    hintShown = true;
    return li;
  };
  const panel = h("div", { class: "alert alert-error", role: "alert" },
    h("p", {}, t("editor.msg.problems", { count: String(errors.length) })),
    h("ul", {}, errors.slice(0, 40).map(item)));
  if (hintShown) panel.appendChild(h("p", { class: "small" }, t("editor.msg.resetHint")));
  const w = warningsPanel(warnings);
  return w ? h("div", {}, panel, w) : panel;
}

function show(v) {
  if (v === null || v === undefined) return t("editor.conflict.reset");
  return typeof v === "string" ? v : JSON.stringify(v, null, 2);
}

/* Each conflicting key: their live value vs this editor's unsaved value. */
function conflictPanel(session, conflicts, done, saveLive = null) {
  const box = h("div", { class: "alert alert-info conflict-panel", role: "alert" }, h("h3", {}, t("editor.conflict.heading")));
  for (const c of conflicts) {
    const row = h("div", { class: "conflict-row" },
      h("p", {}, h("code", {}, c.key), " — ", t("editor.conflict", { name: c.by || "—" })),
      h("div", { class: "grid-2" },
        h("div", {}, h("p", { class: "field-label" }, t("editor.conflict.theirs")), h("pre", { class: "prewrap conflict-value" }, show(c.theirs))),
        h("div", {}, h("p", { class: "field-label" }, t("editor.conflict.mine")), h("pre", { class: "prewrap conflict-value" }, show(session.pending.get(c.key))))));
    const mine = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.keepMine"));
    const theirs = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.keepTheirs"));
    mine.addEventListener("click", async () => {
      try {
        // Keep mine is the same Publish with this key's base left out, every change together.
        if (saveLive) { await saveLive(new Set([c.key])); return; }
      } catch (e) { showError(e, row); }
    });
    theirs.addEventListener("click", () => {
      session.unset(c.key);
      row.replaceWith(notice(t("editor.msg.keptTheirs")));
      if (!box.querySelector(".conflict-row")) done(t("editor.msg.keptTheirs"));
    });
    row.appendChild(h("div", { class: "btn-row" }, mine, theirs));
    box.appendChild(row);
  }
  announce(t("editor.conflict.heading"), { assertive: true });
  return box;
}

/* Read a File into base64 (no data: prefix). */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export const SITE_IMAGES = [
  "/assets/img/logo-wide-240.png", "/assets/img/logo-wide-480.png", "/assets/img/cow-480.png", "/assets/img/cow-960.webp", "/assets/img/logo-512.png", "/assets/img/apple-touch-icon.png",
];

/* Image chooser shared by the site editor and the email editor. value = {src, alt} */
export function imageControl(id, value, onChange, { assets = [], decorativeAllowed = true } = {}) {
  const v = { src: (value && value.src) || SITE_IMAGES[0], alt: (value && typeof value.alt === "string") ? value.alt : "" };
  const preview = h("img", { class: "image-preview", src: v.src, alt: "" });
  const sel = h("select", { id: `${id}-src` });
  const options = [...SITE_IMAGES.map((s) => ({ value: s, label: s.replace("/assets/img/", "") })),
    ...assets.filter((a) => a.mime && a.mime.startsWith("image/")).map((a) => ({ value: `/api/public/asset/${a.id}`, label: a.label || a.id.slice(0, 12) }))];
  if (!options.some((o) => o.value === v.src)) options.push({ value: v.src, label: v.src });
  for (const o of options) sel.appendChild(h("option", { value: o.value, selected: o.value === v.src }, o.label));
  const alt = h("input", { type: "text", id: `${id}-alt`, value: v.alt, maxlength: 250 });
  const deco = h("input", { type: "checkbox", id: `${id}-deco`, checked: decorativeAllowed && v.alt === "" });
  const upload = h("input", { type: "file", id: `${id}-upload`, accept: "image/png,image/jpeg,image/webp" });
  const msg = h("div", { "aria-live": "polite" });
  const emit = () => { preview.src = sel.value; onChange({ src: sel.value, alt: deco.checked ? "" : alt.value }); };
  sel.addEventListener("change", emit);
  alt.addEventListener("input", () => { if (alt.value) deco.checked = false; emit(); });
  deco.addEventListener("change", () => { alt.disabled = deco.checked; if (deco.checked) alt.value = ""; emit(); });
  alt.disabled = deco.checked;
  upload.addEventListener("change", async () => {
    const f = upload.files && upload.files[0];
    if (!f) return;
    msg.replaceChildren(loadingState(t("editor.image.uploading"), "span"));
    try {
      const r = await call("editor.upload", { dataBase64: await fileToBase64(f), mime: f.type, label: f.name.slice(0, 120) });
      sel.appendChild(h("option", { value: r.src }, f.name));
      sel.value = r.src;
      msg.replaceChildren(notice(t("editor.image.uploaded")));
      emit();
    } catch (e) { showError(e, msg); }
  });
  const link = h("input", { type: "text", id: `${id}-link`, autocomplete: "off", spellcheck: "false", placeholder: "https://drive.google.com/file/d/…" });
  const linkUse = h("button", { type: "button", class: "btn btn-secondary" }, t("editor.image.linkUse"));
  linkUse.addEventListener("click", () => {
    const r = normalizeImageLink(link.value);
    if (!r.ok) {
      msg.replaceChildren(notice(t(r.why === "host" ? "editor.image.linkHost" : r.why === "drive" ? "editor.image.linkDrive" : "editor.image.linkBad")));
      link.focus();
      return;
    }
    if (![...sel.options].some((o) => o.value === r.src)) sel.appendChild(h("option", { value: r.src }, r.src));
    sel.value = r.src;
    preview.src = r.src;
    msg.replaceChildren(notice(t("editor.image.linkSet")));
    emit();
  });
  preview.addEventListener("error", () => {
    if (/^https:/.test(preview.src)) msg.replaceChildren(notice(t("editor.image.linkBroke")));
  });
  return h("div", { class: "image-control" },
    preview,
    field(`${id}-src`, t("editor.image.choose"), sel),
    field(`${id}-upload`, t("editor.upload"), upload, t("editor.image.uploadHelp")),
    field(`${id}-link`, t("editor.image.link"), link, t("editor.image.linkHelp")),
    h("div", { class: "btn-row" }, linkUse),
    field(`${id}-alt`, t("editor.alt"), alt),
    decorativeAllowed ? h("label", { class: "check", for: `${id}-deco` }, deco, h("span", {}, t("editor.decorative"))) : null,
    msg);
}

export { md };
