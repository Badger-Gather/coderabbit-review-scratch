/* EDIT TEXT ON THE PAGE — the on-page editor for every piece of website and portal text, modelled on
 * the intranet's edit layer ("every word a person reads must be editable", and reachable).
 *
 *   · Text with a dotted outline can be changed: click it. The page is redrawn with the draft at once.
 *   · An open pop-up or walkthrough works the same: one that can draw itself again (its `redraw`) is
 *     redrawn with the page, and this panel stays usable over it (on-top.js).
 *   · "All text on this page" lists everything this page can show, including words that are not on
 *     screen right now: messages, pop-ups, empty states, screen-reader labels and placeholders. It is
 *     also the keyboard route to every text.
 *   · Changes go into the same shared draft as Website & email › Website text, with the same per-key
 *     conflict check, and reach members only when someone publishes.
 *   · Removing text follows the registry's rule (registry.mjs): required text can't be emptied and
 *     keeps its {{placeholders}}; optional text left empty disappears from the page.
 *
 * Which key drew which words comes from content.js's trace (t()/md() remember their output while
 * this is open). A list drawn from data rather than t() (the testimonials) marks its container with
 * data-edit-list="key": clicking it opens the list itself (edit, reorder, remove, add). On/off
 * switches and orders are edited here too; images open the full form (they need the upload library).
 * Nothing here is stored in the browser. */

import { call } from "./api.js";
import { h, clear, announce, openDialog, closeDialog } from "./dom.js";
import { setContent, t as tTraced, errorText as errTraced, errorTextRef as errRefTraced, setTracing, resetTrace, traceLookup, tracedKeys, norm, untraced } from "./content.js";
import { FIELDS, FIELD_BY_KEY, SCREENS, validateField, loadEditorData } from "./staff-data.js";
import { DraftSession, clone } from "../portal/editor/common.js";
import { controlFor } from "../portal/editor/site.js";
import { iconSvg } from "/shared/icons.mjs";
import { CAMPUS } from "/shared/campus.generated.mjs";
import { keepOnTop, letGo } from "./on-top.js";
import { errorPopup } from "./error-popup.js";

const SURFACE_SCREENS = { portal: ["portal"], home: ["home", "panel"], response: ["response"], apply: ["apply", "forms"], join: ["join", "forms"], uptime: ["uptime"] };
const SKIP = "script, style, noscript, template, svg, textarea, select, option, input, title, .edit-bar, .edit-dialog, .notes-layer, [data-data]";
const TEXTUAL = new Set(["text", "para"]);
const IN_PLACE = new Set(["list", "bool", "order"]);
// The editor's own words are drawn without tracing, so they never count as text on the page.
const t = (key, vars) => untraced(() => tTraced(key, vars));
const errorText = (code) => untraced(() => errTraced(code));
const errorTextRef = (err) => untraced(() => errRefTraced(err));
const screenLabel = (id) => (SCREENS.find((s) => s.id === id) || { label: id }).label;

let active = null;
export const isEditing = () => !!active;

export async function openEditLayer({ surface, rerender, states = [], onExit = null, startNotes = false }) {
  if (active) return active;
  /* Who is opening this. A content editor gets the whole editor. A coordinator or the Associate
   * Director who may add notes (roles.mjs › mayAddNotes, told to the client as the notes.add
   * cap) gets the same layer with Notes only: no draft is loaded, no text can be changed, and
   * the bar offers the Notes segment alone. Anyone else is refused, as the definitions load
   * refused them before. The me asked for is the real sign-in, as in loadNotes below: inside a
   * tutorial the layer is still the editor's own. */
  let notesOnly = false;
  try {
    const me = await call("me", {}, { persistent: true, real: true });
    const caps = (me && me.caps) || [];
    if (caps.includes("content.edit")) notesOnly = false;
    else if (caps.includes("notes.add")) notesOnly = true;
    else throw Object.assign(new Error("permission denied"), { code: "perm.denied" });
  } catch (e) {
    showRefusal(e);
    return null;
  }
  const session = notesOnly ? null : new DraftSession("site", { real: true });   // also inside a tutorial: its words are real (api.js › call)
  try {
    // The editor's field definitions (the split, 15 November 2026): served to content editors
    // by the editor.definitions action; the published files no longer carry them. A notes-only
    // caller is served the editor's own words alone (editor.definitions, in admin.mjs).
    // The definitions in stamped sets (26 November 2026): this surface's screens, and the
    // status and errors words a page draws from wherever it stands — not the whole set.
    await loadEditorData([...(SURFACE_SCREENS[surface] || []), "status", "errors"]);
    if (session) await session.load();
  } catch (e) {
    showRefusal(e);
    return null;
  }
  setTracing(true);
  const layer = { surface, rerender, states, onExit, session, notesOnly, mode: "edit", observer: null, timer: null,
    notes: { on: false, loaded: false, all: [], version: 0, me: "", copied: {}, newIds: new Set(), pinsEl: null, sessionCleared: 0, checkTimer: null, checking: false, checkAgain: false } };
  active = layer;
  document.body.classList.add("edit-on");
  buildBar(layer);
  layer.onScroll = () => repositionPins(layer);
  window.addEventListener("scroll", layer.onScroll, { capture: true, passive: true });
  window.addEventListener("resize", layer.onScroll);
  layer.observer = new MutationObserver((list) => {
    if (list.every((m) => m.target.closest && m.target.closest(".edit-bar, .edit-dialog, .notes-layer"))) return;
    schedule(layer);
  });
  document.addEventListener("click", onClick, true);
  await redraw(layer);
  /* The page is drawn and its words traced: ask for the definitions of the words it
   * actually shows that the surface's sets did not already bring (a coordinator's words
   * on a portal page, say), so the panel lists and the click targets cover the page as
   * they did when the whole set travelled. A failed ask costs only those fields — the
   * layer already holds its surface's sets — so it is let go quietly. */
  if (!notesOnly) {
    try {
      const keys = new Set(tracedKeys());
      for (const el of document.querySelectorAll("[data-edit-key]")) for (const k of el.dataset.editKey.split(" ")) if (k) keys.add(k);
      await loadEditorData({ keys: [...keys] });
      schedule(layer);
    } catch { /* the surface's sets are held; the panel covers those */ }
  }
  /* Opened for notes — the pencil's Notes entry, or a notes-only coordinator, whose layer is
   * notes alone: Notes is on from the start, so no second control stands between the pencil
   * and the note box (25 November 2026). */
  if (notesOnly || startNotes) await setNotesMode(layer, true);
  if (!notesOnly) announce(t("editor.onpage.started"));
  return layer;
}

/* ---------------- drawing the page with the draft ---------------- */

async function redraw(layer) {
  if (layer.session) setContent(layer.session.proposed());
  resetTrace();
  layer.observer.disconnect();
  await layer.rerender();
  redrawPopups();
  stampNow(layer);
  refreshBar(layer);
}

/* An open pop-up or walkthrough draws its words again, so they are traced (and clickable) too. */
function redrawPopups() {
  for (const d of document.querySelectorAll("dialog[open], .popover:not([hidden])")) if (typeof d.redraw === "function" && !d.hasAttribute("data-no-tools")) d.redraw();
}

function schedule(layer) {
  clearTimeout(layer.timer);
  layer.timer = setTimeout(() => stampNow(layer), 120);
}

function stampNow(layer) {
  if (active !== layer) return;
  layer.observer.disconnect();
  // Notes only: nothing is stamped, so no text is ever outlined as changeable; a note's pin
  // finds its element by the note's stored selector instead (resolveAnchor).
  try { if (!layer.notesOnly) stamp(document.body); } finally {
    layer.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  refreshBar(layer);
  repositionPins(layer);
  scheduleNotes(layer);
}

/* Mark every element (deepest first) and loose text whose words came from a key. */
function stamp(root) {
  for (const el of [...root.querySelectorAll("[data-edit-key]")]) {
    if (traceLookup(el.textContent)) continue;
    if (el.dataset.editWrap) el.replaceWith(document.createTextNode(el.textContent));
    else el.removeAttribute("data-edit-key");
  }
  const all = [...root.querySelectorAll("*")].filter((el) => !el.closest(SKIP));
  for (let i = all.length - 1; i >= 0; i--) {
    const el = all[i];
    if (el.hasAttribute("data-edit-key")) continue;
    const text = norm(el.textContent);
    if (!text || text.length > 6000) continue;
    const keys = traceLookup(text);
    if (!keys) continue;
    const inner = el.querySelector("[data-edit-key]");
    if (inner && norm(inner.textContent) === text) continue;
    el.setAttribute("data-edit-key", [...keys].join(" "));
  }
  for (const el of all) {
    if (el.closest("[data-edit-key]")) continue;
    for (const n of [...el.childNodes]) {
      if (n.nodeType !== 3 || !norm(n.nodeValue)) continue;
      const keys = traceLookup(n.nodeValue);
      if (!keys) continue;
      const span = h("span", { "data-edit-key": [...keys].join(" "), "data-edit-wrap": "1" }, n.nodeValue);
      n.replaceWith(span);
    }
  }
}

function unstamp(root) {
  for (const el of [...root.querySelectorAll("[data-edit-key]")]) {
    if (el.dataset.editWrap) el.replaceWith(document.createTextNode(el.textContent));
    else el.removeAttribute("data-edit-key");
  }
}

function showing(el) {
  if (!el.isConnected || !el.getClientRects().length) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  return getComputedStyle(el).visibility !== "hidden";
}

/* ---------------- what this page can show ---------------- */

function inventory(layer) {
  const shownKeys = new Map();   // key → first visible element
  for (const el of document.querySelectorAll("[data-edit-key]")) {
    if (el.closest(".edit-bar, .edit-dialog") || !showing(el)) continue;
    for (const k of el.dataset.editKey.split(" ")) if (!shownKeys.has(k)) shownKeys.set(k, el);
  }
  const attrKeys = new Map();
  for (const el of document.querySelectorAll("[aria-label], [placeholder], [title], img[alt]")) {
    if (el.closest(".edit-bar, .edit-dialog")) continue;
    for (const a of ["aria-label", "placeholder", "title", "alt"]) {
      const v = el.getAttribute(a);
      const keys = v && traceLookup(v);
      if (keys) for (const k of keys) if (!attrKeys.has(k)) attrKeys.set(k, a);
    }
  }
  const used = tracedKeys();
  const screens = new Set(SURFACE_SCREENS[layer.surface] || []);
  for (const k of used) { const f = FIELD_BY_KEY[k]; if (f && f.screen !== "status" && f.screen !== "errors") screens.add(f.screen); }
  const groups = { showing: [], labels: [], status: [], errors: [], hidden: [] };
  const seen = new Set();
  const put = (g, k) => { if (!seen.has(k) && FIELD_BY_KEY[k]) { seen.add(k); groups[g].push(k); } };
  for (const k of shownKeys.keys()) if (!k.startsWith("status.") && !k.startsWith("errors.")) put("showing", k);
  for (const k of attrKeys.keys()) put("labels", k);
  for (const k of used) if (k.startsWith("status.")) put("status", k);
  for (const k of used) if (k.startsWith("errors.")) put("errors", k);
  for (const k of used) put("hidden", k);
  for (const f of FIELDS) if (screens.has(f.screen)) put("hidden", f.key);
  return { groups, shownKeys, total: seen.size };
}

/* ---------------- the panel ----------------
 * A compact panel where the pencil was: what is happening (editing, with the live state always in
 * view), Edit or Preview, the page's other states, every text on the page, Review and publish, and
 * Stop editing. It folds in two steps to see the page underneath: the lower sections first, then
 * the whole body. Saving a text publishes it at once (21 November 2026: there is no draft);
 * that is what changes what members see. */

const icon = (key, size = 18) => h("span", { class: "i", "aria-hidden": "true", html: iconSvg(key, { size, strokeWidth: 2.2 }) });

function buildBar(layer) {
  const modeEdit = h("button", { type: "button", class: "segmented-btn", "aria-pressed": "true" }, icon("pencil", 16), h("span", {}, t("editor.onpage.modeEdit")));
  const modeUse = h("button", { type: "button", class: "segmented-btn", "aria-pressed": "false" }, icon("eye", 16), h("span", {}, t("editor.onpage.modeUse")));
  const setMode = (m) => {
    layer.mode = m;
    modeEdit.setAttribute("aria-pressed", String(m === "edit"));
    modeUse.setAttribute("aria-pressed", String(m === "use"));
    document.body.classList.toggle("edit-use", m === "use");
  };
  modeEdit.addEventListener("click", () => setMode("edit"));
  modeUse.addEventListener("click", () => setMode("use"));
  const modeNotes = h("button", { type: "button", class: "segmented-btn edit-notes-segment", "aria-pressed": "false" }, icon("quote", 16), h("span", {}, t("editor.notes.toggle")));
  modeNotes.addEventListener("click", () => { void setNotesMode(layer, !layer.notes.on); });
  const list = h("button", { type: "button", class: "btn btn-small btn-secondary edit-bar-wide" });
  list.addEventListener("click", () => openList(layer, list));
  const changes = h("p", { class: "edit-bar-status", "aria-live": "polite" });
  const publish = h("a", { class: "btn btn-small btn-primary edit-bar-wide", href: "/portal/#/content?tab=site" }, h("span", {}, t("editor.onpage.publish")), icon("arrow", 16));
  const exit = h("button", { type: "button", class: "btn btn-small btn-secondary edit-bar-exit" }, icon("close", 16), h("span", {}, t("editor.onpage.exit")));
  exit.addEventListener("click", () => closeEditLayer());
  const notesCopy = h("button", { type: "button", class: "btn btn-small btn-secondary edit-notes-copy" }, icon("copy", 16));
  notesCopy.setAttribute("aria-label", t("editor.notes.copyCount", { count: "0" }));
  notesCopy.title = notesCopy.getAttribute("aria-label");
  notesCopy.addEventListener("click", () => { void copyNotes(layer); });
  const notesListBtn = h("button", { type: "button", class: "btn btn-small btn-secondary edit-bar-wide" });
  notesListBtn.addEventListener("click", () => { void openNotesList(layer, notesListBtn); });
  const notesClearedBtn = h("button", { type: "button", class: "edit-notes-cleared", hidden: true });
  notesClearedBtn.addEventListener("click", () => { void openNotesList(layer, notesClearedBtn); });
  const notesStatus = h("p", { class: "edit-notes-status", "aria-live": "polite" });
  const notesBox = h("div", { class: "edit-notes-box", hidden: true },
    h("div", { class: "edit-notes-row" }, notesListBtn, notesCopy), notesClearedBtn, notesStatus);
  const bodyId = "edit-bar-body";
  const size = h("button", { type: "button", class: "edit-bar-size", "aria-expanded": "true", "aria-controls": bodyId });
  const drawSize = () => {
    const min = bar.classList.contains("is-min");
    size.setAttribute("aria-expanded", String(!min));
    size.setAttribute("aria-label", min ? t("editor.onpage.larger") : t("editor.onpage.smaller"));
    size.innerHTML = iconSvg(min ? "chevronUp" : "chevronDown", { size: 18, strokeWidth: 2.4 });
  };
  /* The chevron folds the panel in two steps. The first click folds the lower sections away —
   * the page's other states, every text on the page, the notes line, Review and publish, and
   * How This Works — leaving the head, the draft's state, Stop editing and the Edit / Preview /
   * Notes control, so the mode can still be switched without unfolding. The second click is
   * Make the Editing Panel Smaller as it has always been: the whole body goes. A third click
   * opens the panel in full again. Folding is a view state only: it touches nothing in the
   * draft, the notes, or what publishing sends. */
  size.addEventListener("click", () => {
    if (bar.classList.contains("is-min")) bar.classList.remove("is-min");
    else if (bar.classList.contains("is-mid")) { bar.classList.remove("is-mid"); bar.classList.add("is-min"); }
    else bar.classList.add("is-mid");
    drawSize();
  });
  let stateCtl = null;
  if (layer.states.length && !layer.notesOnly) {
    const label = (s) => (s.labelKey ? t(s.labelKey, s.labelVars ? untraced(s.labelVars) : {}) : s.label);
    const sel = h("select", { id: "edit-state" }, layer.states.map((s) => h("option", { value: s.id }, label(s))));
    sel.addEventListener("change", async () => {
      const s = layer.states.find((x) => x.id === sel.value);
      if (s) { await s.show(); stampNow(layer); }
    });
    stateCtl = h("div", { class: "edit-bar-state" }, h("label", { for: "edit-state" }, t("editor.onpage.state")), sel);
  }
  const bar = h("section", { class: "edit-bar", "aria-labelledby": "edit-bar-title" },
    h("div", { class: "edit-bar-head" },
      h("span", { class: "edit-bar-mark", "aria-hidden": "true", html: iconSvg("pencil", { size: 18, strokeWidth: 2.4 }) }),
      h("h2", { class: "edit-bar-title", id: "edit-bar-title" }, t("editor.onpage.heading")),
      size),
    h("div", { class: "edit-bar-row" }, layer.notesOnly ? [exit] : [changes, exit]),
    h("div", { class: "edit-bar-body", id: bodyId },
      // Notes only: the bar is the Notes segment, the notes box and Stop — no Edit or Preview
      // segment, no page states, no All Text list, no publish link, no draft state line.
      h("div", { class: "segmented segmented-v1 edit-bar-modes", role: "group", "aria-label": t("editor.onpage.modeLabel") }, layer.notesOnly ? [modeNotes] : [modeEdit, modeUse, modeNotes]),
      stateCtl,
      h("div", { class: "edit-bar-actions" }, layer.notesOnly ? [notesBox] : [list, notesBox, publish]),
      layer.notesOnly ? null : h("details", { class: "edit-bar-help" }, h("summary", {}, t("editor.onpage.howItWorks")), h("p", { class: "small" }, t("editor.onpage.helpLive")))));
  // On a phone the panel opens folded, so the page being edited stays in view; it unfolds for Preview and publishing.
  if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) bar.classList.add("is-min");
  drawSize();
  document.body.appendChild(bar);
  keepOnTop(bar);
  layer.bar = bar;
  layer.changes = layer.notesOnly ? null : changes;
  layer.listBtn = layer.notesOnly ? null : list;
  layer.notesSeg = modeNotes;
  layer.notesBox = notesBox;
  layer.notesCopy = notesCopy;
  layer.notesStatus = notesStatus;
  layer.notesListBtn = notesListBtn;
  layer.notesClearedBtn = notesClearedBtn;
}

function refreshBar(layer) {
  if (!layer.bar) return;
  if (!layer.notesOnly) {
    const n = Object.keys(layer.session.meta).length;
    layer.changes.textContent = n ? t("editor.onpage.changes", { count: String(n) }) : t("editor.onpage.noChanges");
    layer.changes.classList.toggle("has-changes", n > 0);
    layer.listBtn.textContent = `${t("editor.onpage.list")} (${inventory(layer).total})`;
  }
  refreshNotesBar(layer);
}

export async function closeEditLayer() {
  const layer = active;
  if (!layer) return;
  active = null;
  clearTimeout(layer.timer);
  clearTimeout(layer.notes.checkTimer);
  layer.observer.disconnect();
  document.removeEventListener("click", onClick, true);
  window.removeEventListener("scroll", layer.onScroll, { capture: true });
  window.removeEventListener("resize", layer.onScroll);
  removePins(layer);
  letGo(layer.bar);
  layer.bar.remove();
  for (const d of document.querySelectorAll(".edit-dialog")) d.remove();
  document.body.classList.remove("edit-on", "edit-use", "notes-on");
  unstamp(document.body);
  setTracing(false);
  // Notes only never swapped the page's words for a draft, so there is nothing to put back.
  if (layer.session) setContent((layer.session.state && layer.session.state.published.data) || {});
  await layer.rerender();
  redrawPopups();
  if (layer.onExit) layer.onExit();
  if (!layer.notesOnly) announce(t("editor.onpage.stopped"));
}

/* ---------------- notes mode ----------------
 * Notes pinned to the page (15 November 2026). The bar's third segment turns Notes on, independently
 * of Edit/Preview: an editor can look at the page as a visitor, pins showing. While it is on, a click
 * anywhere drops a numbered pin on the words it lands on and opens the note editor; Copy notes in the
 * panel copies every open note on the site, with its page and its exact anchored location, as one
 * plain-text block to hand to whoever fixes the words.
 *
 * Notes are shared: every editor sees every note, and each note carries its author's name (stamped
 * by the server from the sign-in, never from the request). They are stored through the notes actions
 * in the versioned settings store — outside the content draft, never published, and never in a
 * visitor's page: this layer opens for a signed-in editor, or for a coordinator or the Associate
 * Director with Notes only (openEditLayer), and the actions check their own rules again on the
 * server (notes.mjs). One note per pin; a pin's editor edits the one note in place.
 *
 * The fingerprint a note is checked against covers more than its words (the owner's ruling,
 * 15 November 2026): the anchored element's text, the destinations of the links in it, the sources
 * and alt text of its images, its own class and inline style, and its computed style — so a fix
 * that changes only the styling, a link's destination or an image clears the note too. The check
 * runs when Notes is turned on, and again (debounced) whenever the page redraws or another of the
 * page's states is shown. A note whose fingerprint no longer matches is marked cleared and its pin
 * leaves the page at once; it is NOT deleted — the panel shows "{n} cleared" until the editor
 * copies or opens the list, and cleared notes wait in the list's Cleared group. A note whose
 * element cannot be found at all is NOT cleared: it waits in the list's "Not on this page" group
 * for a person to remove it. The check reads the page as the editor sees it, draft included.
 *
 * A note another editor wrote counts as new to this editor until they copy it (17 November
 * 2026): copying leaves the editor's own marker on the server — the copied notes' ids with a
 * hash of each note's words — and the bar's Notes button carries the new count, with a New mark
 * on those rows in the list. The marker is keyed to the sign-in, so it follows the editor across
 * devices; a note whose words change after it was copied counts as new again, because an edit
 * keeps the note's creation time and only its words say it changed. The editor's own notes
 * never count. */

const NOTE_EL_KEYS = { "page heading": "pageHeading", "card heading": "cardHeading" };
const elKey = (el) => NOTE_EL_KEYS[el] || el || "text";

const currentRoute = () => location.pathname + location.hash;
const samePage = (note) => note.page.route === currentRoute();

function pageName(layer) {
  const head = (document.title || "").split(/[·|—]/)[0].trim();
  if (head && head !== CAMPUS.campus.programName && head !== `${CAMPUS.campus.programName} Portal`) return head;
  if (layer.surface === "portal") {
    const screen = location.hash.replace(/^#\/?/, "").split("/")[0];
    return screen ? `Portal — ${screen}` : "Portal";
  }
  return { home: "Home", response: "Responses", apply: "Apply", join: "Join", uptime: "Status" }[layer.surface] || "Home";
}

/* --- the store: every write carries the loaded version, and retries once on a fresh load --- */

async function loadNotes(layer) {
  const r = await call("notesList", {}, { persistent: true, real: true });
  layer.notes.all = Array.isArray(r.notes) ? r.notes : [];
  layer.notes.version = Number(r.version) || 0;
  layer.notes.copied = r.copied && typeof r.copied === "object" ? r.copied : {};
  layer.notes.loaded = true;
  try {
    const me = await call("me", {}, { persistent: true, real: true });
    layer.notes.me = (me && me.person && me.person.name) || "";
  } catch { /* the copy header falls back to a note's own author */ }
  await computeNewIds(layer);
}

function adoptNotes(layer, r) {
  if (r && Array.isArray(r.notes)) layer.notes.all = r.notes;
  if (r && Number.isFinite(Number(r.version))) layer.notes.version = Number(r.version);
  if (r && r.copied && typeof r.copied === "object") layer.notes.copied = r.copied;
}

/* Which open notes are new to this editor: written by someone else, and either absent from the
 * marker the last copy left on the server or in it with different words. Without a name for
 * this editor nothing is marked — the safe direction to be wrong in. */
async function computeNewIds(layer) {
  const next = new Set();
  if (layer.notes.me) {
    for (const note of layer.notes.all) {
      if (note.state !== "open" || note.author === layer.notes.me) continue;
      if (layer.notes.copied[note.id] !== await digest16(note.text)) next.add(note.id);
    }
  }
  layer.notes.newIds = next;
}
const newOpenCount = (layer) => layer.notes.all.filter((n) => n.state === "open" && layer.notes.newIds.has(n.id)).length;

async function notesWrite(layer, send) {
  try { adoptNotes(layer, await send(layer.notes.version)); }
  catch (e) {
    if (!e || e.code !== "version.conflict") throw e;
    await loadNotes(layer);
    adoptNotes(layer, await send(layer.notes.version));
  }
}

const upsertNote = (layer, note) => notesWrite(layer, (version) => call("notesSave", { note, version }, { persistent: true, real: true }));
const removeNoteById = (layer, id) => notesWrite(layer, (version) => call("notesRemove", { id, version }, { persistent: true, real: true }));
const clearAllNotes = (layer) => notesWrite(layer, (version) => call("notesClear", { version }, { persistent: true, real: true }));

/* Open notes in copy order: grouped by page, pages in the order they were first noted, numbered
 * continuously. That number is the pin's number and the copied block's number. */
function orderedOpen(layer, extra = null) {
  const open = layer.notes.all.filter((n) => n.state === "open");
  if (extra) open.push(extra);
  const order = [], byPage = new Map();
  for (const n of open) {
    if (!byPage.has(n.page.route)) { byPage.set(n.page.route, []); order.push(n.page.route); }
    byPage.get(n.page.route).push(n);
  }
  return order.flatMap((route) => byPage.get(route));
}
const noteNumber = (layer, note, extra = null) => orderedOpen(layer, extra).indexOf(note) + 1;

/* --- anchors: the layer's own key first, the list key next, the selector as the way back --- */

function resolveAnchor(layer, note) {
  let el = null;
  if (note.anchor.kind === "copy-key" && note.anchor.id) {
    for (const cand of document.querySelectorAll("[data-edit-key]")) {
      if (cand.dataset.editKey.split(" ").includes(note.anchor.id)) { el = cand; break; }
    }
    if (!el) el = document.querySelector(`[data-edit-list="${CSS.escape(note.anchor.id)}"]`);
  }
  if (!el && note.selector) {
    try { el = document.querySelector(note.selector); } catch { el = null; }
  }
  if (!el || el.closest(".edit-bar, .edit-dialog, .notes-layer")) return null;
  return el;
}

const noteResolves = (layer, note) => { const el = resolveAnchor(layer, note); return !!el && showing(el); };

function selectorOf(el) {
  const parts = [];
  let node = el;
  while (node && node !== document.body && parts.length < 6) {
    let part = node.tagName.toLowerCase();
    if (node.id) { parts.unshift(`${part}#${CSS.escape(node.id)}`); break; }
    const cls = [...node.classList].filter((c) => c !== "edit-flash").slice(0, 2);
    if (cls.length) part += cls.map((c) => `.${CSS.escape(c)}`).join("");
    const parent = node.parentElement;
    if (parent) {
      const same = [...parent.children].filter((s) => s.tagName === node.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = node.parentElement;
  }
  return parts.join(" > ");
}

function descriptorOf(el, isList) {
  if (isList) return "list";
  const tag = el.tagName.toLowerCase();
  const heading = /^h[1-6]$/.test(tag) ? el : el.closest("h1, h2, h3, h4, h5, h6");
  if (heading) {
    if (heading.tagName === "H1") return "page heading";
    return heading.closest('[class*="card"]') ? "card heading" : "heading";
  }
  if (tag === "button" || el.getAttribute("role") === "button" || (tag === "input" && ["submit", "button"].includes(el.type))) return "button";
  if (tag === "a") return "link";
  if (tag === "img") return "image";
  if (["input", "textarea", "select", "label"].includes(tag)) return "field";
  return "text";
}

async function anchorFor(layer, target, x, y) {
  const keyEl = target.closest("[data-edit-key]");
  const listEl = target.closest("[data-edit-list]");
  const el = keyEl || listEl || target;
  let kind = "selector", id = "";
  if (keyEl) {
    kind = "copy-key";
    const keys = keyEl.dataset.editKey.split(" ").filter(Boolean);
    id = keys.find((k) => FIELD_BY_KEY[k]) || keys[0] || "";
  } else if (listEl) { kind = "copy-key"; id = listEl.dataset.editList; }
  const r = el.getBoundingClientRect();
  const pos = {
    dx: r.width ? Math.min(1, Math.max(0, (x - r.left) / r.width)) : 0,
    dy: r.height ? Math.min(1, Math.max(0, (y - r.top) / r.height)) : 0,
  };
  return {
    el, pos, selector: selectorOf(el), fingerprint: await fingerprintOf(el),
    anchor: { kind, id, text: norm(el.textContent).slice(0, 80), el: descriptorOf(el, !!listEl && !keyEl) },
  };
}

/* --- the fingerprint: text, links, images, and styling (the ruling at the head of this section) --- */

/* Background colour is deliberately not read from the computed style: the layer paints a hover
 * background on editable elements (body.edit-on [data-edit-key]:hover), and the pointer is always
 * over the element at the moment a note is pinned, so a computed background would differ from
 * every later reading and clear the note at once. A background change still registers through the
 * element's class and inline style, which are fingerprinted as written. */
const FP_STYLE = ["color", "font-family", "font-size", "font-weight", "font-style",
  "line-height", "letter-spacing", "text-align", "text-decoration-line", "border-top-color", "border-top-width",
  "border-bottom-color", "border-bottom-width", "border-radius", "padding-top", "padding-bottom",
  "margin-top", "margin-bottom", "display", "visibility", "opacity"];

async function fingerprintOf(el) {
  const links = [], images = [];
  for (const n of [el, ...el.querySelectorAll("a[href], img")]) {
    if (n.tagName === "A") links.push(n.getAttribute("href") || "");
    else if (n.tagName === "IMG") images.push(`${n.getAttribute("src") || ""}|${n.getAttribute("alt") || ""}`);
  }
  let style = "";
  try {
    const cs = getComputedStyle(el);
    style = FP_STYLE.map((p) => cs.getPropertyValue(p)).join("|");
  } catch { /* no computed style to read: the rest still fingerprints the element */ }
  return await digest16([norm(el.textContent), links.join("\n"), images.join("\n"),
    el.getAttribute("class") || "", el.getAttribute("style") || "", style].join("\n##\n"));
}

async function digest16(text) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
  } catch {
    let a = 0x811c9dc5, b = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
      b = Math.imul(b ^ text.charCodeAt(text.length - 1 - i), 0x01000193) >>> 0;
    }
    return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
  }
}

/* --- the auto-clear check --- */

function scheduleNotes(layer) {
  if (!layer.notes.on || !layer.notes.loaded) return;
  clearTimeout(layer.notes.checkTimer);
  layer.notes.checkTimer = setTimeout(() => { void checkNotes(layer); }, 350);
}

async function checkNotes(layer) {
  if (!layer.notes.on || !layer.notes.loaded || active !== layer) return;
  if (layer.notes.checking) { layer.notes.checkAgain = true; return; }
  layer.notes.checking = true;
  try {
    const cleared = [];
    for (const note of layer.notes.all) {
      if (note.state !== "open" || !samePage(note)) continue;
      const el = resolveAnchor(layer, note);
      if (!el || !showing(el)) continue;   // gone, or in another of the page's states: not cleared
      if (await fingerprintOf(el) !== note.fingerprint) cleared.push(note);
    }
    for (const note of cleared) {
      note.state = "cleared";
      note.clearedAt = new Date().toISOString();
      layer.notes.sessionCleared += 1;
      try { await upsertNote(layer, note); } catch { /* still marked here; the next load checks it again */ }
    }
    if (cleared.length) { await computeNewIds(layer); refreshNotesBar(layer); }
    drawPins(layer);
  } finally {
    layer.notes.checking = false;
    if (layer.notes.checkAgain) { layer.notes.checkAgain = false; scheduleNotes(layer); }
  }
}

/* --- pins --- */

function removePins(layer) {
  if (layer.notes.pinsEl) { layer.notes.pinsEl.remove(); layer.notes.pinsEl = null; }
}

function placePin(pin, el, note) {
  const r = el.getBoundingClientRect();
  pin.style.left = `${r.left + note.pos.dx * r.width}px`;
  pin.style.top = `${r.top + note.pos.dy * r.height}px`;
}

/* Two pins pinned near each other land on top of one another: a pin is a 26px disc seated where
 * its click fell, and nothing in the stored position keeps two discs apart. After every placement
 * this walks the page's pins in reading order and moves any pin that would touch an earlier one
 * straight down, a step at a time, until it is clear — or up, when the foot of the window is in
 * the way. Only the drawing moves: the stored position still names the same point of the same
 * element, the number still matches the list, and the pin still opens its own note. */
const PIN_STEP = 30;   // a disc's 26px plus a 4px gap
function separatePins(layer) {
  if (!layer.notes.pinsEl) return;
  const pins = [...layer.notes.pinsEl.querySelectorAll(".note-pin")];
  pins.sort((a, b) => (parseFloat(a.style.top) - parseFloat(b.style.top)) || (parseFloat(a.style.left) - parseFloat(b.style.left)));
  const placed = [];
  for (const pin of pins) {
    const x = parseFloat(pin.style.left);
    let y = parseFloat(pin.style.top);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const touches = (cy) => placed.some((p) => Math.abs(p.x - x) < PIN_STEP && Math.abs(p.y - cy) < PIN_STEP);
    if (touches(y)) {
      let moved = y;
      for (let i = 0; i < 8 && touches(moved); i++) moved += PIN_STEP;
      if (touches(moved) || moved + 13 > window.innerHeight) {
        moved = y;
        for (let i = 0; i < 8 && touches(moved); i++) moved -= PIN_STEP;
        moved = Math.max(14, moved);
      }
      pin.style.top = `${moved}px`;
      y = moved;
    }
    placed.push({ x, y });
  }
}

function drawPins(layer) {
  removePins(layer);
  if (!layer.notes.on || !layer.notes.loaded || active !== layer) return;
  const pinsEl = h("div", { class: "notes-layer", "data-tooling": "" });
  for (const note of layer.notes.all) {
    if (note.state !== "open" || !samePage(note)) continue;
    const el = resolveAnchor(layer, note);
    if (!el || !showing(el)) continue;
    const num = noteNumber(layer, note);
    const pin = h("button", { type: "button", class: "note-pin", "data-note-id": note.id,
      "aria-label": `${t("editor.notes.title", { n: String(num) })}: ${note.anchor.text}` }, String(num));
    pin.style.zIndex = String(num);
    pin.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); openNoteEditor(layer, note, pin, { num }); });
    pinsEl.appendChild(pin);
    placePin(pin, el, note);
  }
  if (pinsEl.childNodes.length) { document.body.appendChild(pinsEl); layer.notes.pinsEl = pinsEl; }
  separatePins(layer);
}

function repositionPins(layer) {
  if (!layer.notes.pinsEl) return;
  for (const pin of layer.notes.pinsEl.querySelectorAll(".note-pin")) {
    const note = layer.notes.all.find((n) => n.id === pin.dataset.noteId);
    if (!note) continue;
    const el = resolveAnchor(layer, note);
    if (el) placePin(pin, el, note);
  }
  separatePins(layer);
}

/* --- the bar's notes controls --- */

async function setNotesMode(layer, on) {
  layer.notes.on = on;
  if (layer.notesSeg) layer.notesSeg.setAttribute("aria-pressed", String(on));
  if (layer.notesBox) layer.notesBox.hidden = !on;
  document.body.classList.toggle("notes-on", on);
  if (!on) { removePins(layer); return; }
  if (!layer.notes.loaded) {
    try { await loadNotes(layer); }
    catch (e) { showRefusal(e); void setNotesMode(layer, false); return; }
  }
  refreshNotesBar(layer);
  await checkNotes(layer);
  drawPins(layer);
}

function refreshNotesBar(layer) {
  if (!layer.notesCopy) return;
  const open = layer.notes.all.filter((n) => n.state === "open").length;
  const copyLabel = t("editor.notes.copyCount", { count: String(open) });
  layer.notesCopy.setAttribute("aria-label", copyLabel);
  layer.notesCopy.title = copyLabel;
  const fresh = newOpenCount(layer);
  layer.notesListBtn.textContent = fresh
    ? t("editor.notes.listCountNew", { count: String(open), new: String(fresh) })
    : t("editor.notes.listCount", { count: String(open) });
  const c = layer.notes.sessionCleared;
  layer.notesClearedBtn.hidden = !(layer.notes.on && c > 0);
  layer.notesClearedBtn.textContent = t("editor.notes.clearedCount", { count: String(c) });
}

/* --- placing and editing a note --- */

function notesClick(layer, e) {
  if (!e.isTrusted) return false;
  const target = e.target;
  if (!target.closest) return false;
  if (target.closest(".note-pin")) return true;   // the pin's own handler opens its note
  if (target.closest(".edit-bar, .edit-dialog, .ann-edit-dialog, .error-dialog, .edit-fab-wrap, .safety-exit")) return false;
  e.preventDefault();
  e.stopPropagation();
  void placeNote(layer, target, e.clientX, e.clientY);
  return true;
}

async function placeNote(layer, target, x, y) {
  const found = await anchorFor(layer, target, x, y);
  const note = {
    id: `n${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
    site: "spill",
    page: { name: pageName(layer), route: currentRoute() },
    anchor: found.anchor, selector: found.selector, pos: found.pos,
    text: "", author: layer.notes.me || "", createdAt: new Date().toISOString(),
    fingerprint: found.fingerprint, state: "open", clearedAt: null,
  };
  const num = noteNumber(layer, note, note);
  const pin = h("button", { type: "button", class: "note-pin is-draft", "data-note-id": note.id }, String(num));
  if (!layer.notes.pinsEl) {
    layer.notes.pinsEl = h("div", { class: "notes-layer", "data-tooling": "" });
    document.body.appendChild(layer.notes.pinsEl);
  }
  pin.style.zIndex = String(num);
  layer.notes.pinsEl.appendChild(pin);
  placePin(pin, found.el, note);
  separatePins(layer);
  openNoteEditor(layer, note, pin, { isNew: true, num });
}

/* Save commits the note; Done (or Escape) closes without saving — for a new pin, nothing is stored
 * and the pin goes with the dialog. */
function openNoteEditor(layer, note, opener, { isNew = false, num = null } = {}) {
  for (const d of document.querySelectorAll(".note-dialog")) closeDialog(d);
  const n = num || noteNumber(layer, note) || 1;
  const { d, body } = dialogShell(t("editor.notes.title", { n: String(n) }));
  d.classList.add("note-dialog");
  /* Notes only: an existing note is read, not edited — editing and removing stay editors only
   * on the server (notes.mjs), so the dialog offers neither: the words in a disabled field,
   * and Done. A new note is written and saved as for an editor. */
  const readOnly = layer.notesOnly && !isNew;
  const input = h("textarea", { id: "note-text", rows: 4, "aria-label": t("editor.notes.title", { n: String(n) }), disabled: readOnly });
  input.value = note.text || "";
  const save = readOnly ? null : h("button", { type: "button", class: "btn btn-primary" }, t("editor.notes.save"));
  const done = h("button", { type: "button", class: "btn btn-secondary btn-push" }, t("editor.notes.done"));
  const remove = isNew || readOnly ? null : h("button", { type: "button", class: "btn btn-link" }, t("editor.notes.remove"));
  const out = h("div", { "aria-live": "polite" });
  let settled = false;
  const fail = (btn, e) => {
    btn.disabled = false;
    errorPopup(errorTextRef(e));
  };
  if (save) save.addEventListener("click", async () => {
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    save.disabled = true;
    try {
      note.text = text;
      await upsertNote(layer, note);
      settled = true;
      closeDialog(d);
      await computeNewIds(layer);
      refreshNotesBar(layer);
      drawPins(layer);
    } catch (e) { fail(save, e); }
  });
  done.addEventListener("click", () => closeDialog(d));
  if (remove) remove.addEventListener("click", async () => {
    remove.disabled = true;
    try {
      await removeNoteById(layer, note.id);
      settled = true;
      closeDialog(d);
      await computeNewIds(layer);
      refreshNotesBar(layer);
      drawPins(layer);
    } catch (e) { fail(remove, e); }
  });
  d.addEventListener("close", () => { if (isNew && !settled) drawPins(layer); });
  body.append(
    h("p", { class: "small muted" }, t("editor.notes.on", { text: note.anchor.text, el: t(`editor.notes.el.${elKey(note.anchor.el)}`) })),
    h("div", { class: "field" }, input),
    h("div", { class: "btn-row" }, remove, done, save),
    out);
  openDialog(d, opener);
  input.focus();
}

/* --- the list: open notes by page, then Cleared, then Not on this page --- */

async function openNotesList(layer, opener) {
  /* Re-fetch before the list opens: a note another editor added while this page sat open is
   * caught here, and arrives already marked new. A failed re-fetch keeps the list already
   * loaded — the list still opens. */
  try { await loadNotes(layer); } catch { /* the loaded list still opens */ }
  layer.notes.sessionCleared = 0;   // opening the list answers the count
  refreshNotesBar(layer);
  const { d, body } = dialogShell(t("editor.notes.toggle"));
  d.classList.add("note-dialog");
  const out = h("div", { "aria-live": "polite" });
  layer.notes.listOut = out;
  const row = (note, num) => {
    const open = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("editor.onpage.edit"));
    open.addEventListener("click", () => {
      closeDialog(d);
      const el = samePage(note) ? resolveAnchor(layer, note) : null;
      if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("edit-flash"); setTimeout(() => el.classList.remove("edit-flash"), 1600); }
      openNoteEditor(layer, note, layer.notesListBtn, { num });
    });
    const fresh = note.state === "open" && layer.notes.newIds.has(note.id)
      ? h("span", { class: "badge badge-primary note-new-badge" }, t("editor.notes.new"))
      : null;
    return h("li", {},
      h("span", { class: "edit-row-text" }, note.text),
      fresh,
      h("span", { class: "edit-row-label small muted" }, `${num}. "${note.anchor.text}" — ${note.author}`),
      h("span", { class: "btn-row" }, open));
  };
  const group = (label, rows) => h("details", { class: "edit-group", open: true },
    h("summary", {}, label), h("ul", { class: "edit-rows" }, rows));
  const open = orderedOpen(layer);
  const byPage = new Map();
  for (const n of open) { if (!byPage.has(n.page.route)) byPage.set(n.page.route, []); byPage.get(n.page.route).push(n); }
  const notHere = (byPage.get(currentRoute()) || []).filter((n) => !noteResolves(layer, n));
  const notHereIds = new Set(notHere.map((n) => n.id));
  const groups = [];
  for (const [route, notes] of byPage) {
    const rows = notes.filter((n) => !notHereIds.has(n.id)).map((n) => row(n, noteNumber(layer, n)));
    if (rows.length) groups.push(group(`${notes[0].page.name} (${rows.length})`, rows));
  }
  if (notHere.length) groups.push(group(t("editor.notes.notOnPage"), notHere.map((n) => row(n, noteNumber(layer, n)))));
  const cleared = layer.notes.all.filter((n) => n.state === "cleared");
  if (cleared.length) groups.push(group(t("editor.notes.clearedCount", { count: String(cleared.length) }), cleared.map((n, i) => row(n, i + 1))));
  const copy = h("button", { type: "button", class: "btn btn-secondary edit-notes-copy" }, icon("copy", 16));
  const copyLabel = t("editor.notes.copyCount", { count: String(open.length) });
  copy.setAttribute("aria-label", copyLabel);
  copy.title = copyLabel;
  copy.addEventListener("click", () => { void copyNotes(layer); });
  const head = d.querySelector(".dialog-head");
  head.insertBefore(copy, head.querySelector(".btn"));
  let armed = false;
  const clearBtn = h("button", { type: "button", class: "btn btn-link" }, t("editor.notes.clearAll"));
  clearBtn.addEventListener("click", async () => {
    if (!armed) { armed = true; clearBtn.textContent = t("editor.notes.clearAllArm"); return; }
    clearBtn.disabled = true;
    try {
      await clearAllNotes(layer);
      closeDialog(d);
      await computeNewIds(layer);
      refreshNotesBar(layer);
      drawPins(layer);
    } catch (e) {
      clearBtn.disabled = false;
      errorPopup(errorTextRef(e));
    }
  });
  // Clear all is editors only on the server (notes.mjs), so a notes-only list does not offer it.
  body.append(...groups, ...(layer.notesOnly ? [] : [h("div", { class: "btn-row" }, clearBtn)]), out);
  openDialog(d, opener);
}

/* --- copy all: one format on all three sites (the spec's §7) --- */

function positionSentence(note) {
  const el = note.anchor.el || "text";
  const { dx, dy } = note.pos;
  if (dx < 0.08) return `Left edge of the ${el}`;
  if (dx > 0.92) return `Right edge of the ${el}`;
  const hWord = dx < 0.38 ? "left" : dx > 0.62 ? "right" : "centre";
  const vWord = dy < 0.34 ? "upper" : dy > 0.66 ? "lower" : "middle";
  return vWord === "middle" && hWord === "centre" ? `On the ${el}, centre` : `On the ${el}, ${vWord} ${hWord}`;
}

function copyText(layer) {
  const open = orderedOpen(layer);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", day: "numeric", month: "short",
    year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date());
  const part = (k) => (parts.find((p) => p.type === k) || {}).value || "";
  const stamp = `${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")} ${part("dayPeriod")}`;
  const by = layer.notes.me || (open[0] && open[0].author) || "";
  const lines = [`NOTES — ${CAMPUS.campus.programName} — ${open.length} open notes`,
    `Copied ${stamp} CT by ${by}`,
    "Edit the text at each noted location to clear its note automatically.", ""];
  open.forEach((n, i) => {
    lines.push(`${i + 1}. Page: ${n.page.name} — ${location.origin}${n.page.route}`);
    lines.push(n.anchor.kind === "copy-key" && n.anchor.id
      ? `   Where: "${n.anchor.text}" [copy-key: ${n.anchor.id}]`
      : `   Where: "${n.anchor.text}" [selector: ${n.selector}]`);
    lines.push(samePage(n) && !noteResolves(layer, n) ? `   ${t("editor.notes.notFound")}` : `   Position: ${positionSentence(n)}`);
    lines.push(`   Note: ${n.text}`, "");
  });
  return lines.join("\n").trimEnd() + "\n";
}

/* The confirmation (17 November 2026, Connect's words and pattern): a copy that worked says
 * so, with the count of open notes, on either path that can succeed; a copy that did not work
 * says that instead. The line lives in the notes box, and in the list's own live area while
 * the list stands open over it. The words copied do not change by a character. */
function notesSay(layer, message) {
  if (layer.notesStatus) layer.notesStatus.textContent = message;
  const out = layer.notes.listOut;
  if (out && out.isConnected) out.textContent = message;
}

async function copyNotes(layer) {
  const text = copyText(layer);
  const count = orderedOpen(layer).length;
  const said = () => notesSay(layer, t(count === 1 ? "editor.notes.copiedOne" : "editor.notes.copiedMany", { count: String(count) }));
  try { await navigator.clipboard.writeText(text); said(); }
  catch {
    const ta = h("textarea", { class: "note-copy-fallback" });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    let okCopy = false;
    try { okCopy = document.execCommand("copy"); } catch { okCopy = false; }
    ta.remove();
    if (okCopy) said(); else notesSay(layer, t("editor.notes.copyFailed"));
  }
  /* The copy leaves this editor's marker on the server: the notes in the block stop counting
   * as new for them, on this device and every other. A failed marker write loses nothing but
   * the marking — the copy itself already happened, and the next copy writes it again. */
  try {
    const copied = {};
    for (const n of orderedOpen(layer)) copied[n.id] = await digest16(n.text);
    const r = await call("notesMarkCopied", { copied }, { persistent: true, real: true });
    layer.notes.copied = r && r.copied && typeof r.copied === "object" ? r.copied : copied;
    await computeNewIds(layer);
  } catch { /* the marker is written again on the next copy */ }
  layer.notes.sessionCleared = 0;   // copying answers the count
  refreshNotesBar(layer);
}

/* ---------------- clicks ---------------- */

function onClick(e) {
  const layer = active;
  if (!layer) return;
  if (layer.notes.on && notesClick(layer, e)) return;
  if (layer.notesOnly) return;   // a click that is not a note drops nothing and edits nothing
  if (layer.mode !== "edit") return;
  // A press made by the page's own script (a tutorial showing what a button opens) is not a person choosing words.
  if (!e.isTrusted) return;
  if (!e.target.closest || e.target.closest(".edit-bar, .edit-dialog, .ann-edit-dialog, .error-dialog")) return;
  const ann = e.target.closest("[data-edit-announcement]");
  if (ann) {
    e.preventDefault();
    e.stopPropagation();
    editAnnouncementHere(ann.dataset.editAnnouncement, ann);
    return;
  }
  const listEl = e.target.closest("[data-edit-list]");
  const el = e.target.closest("[data-edit-key]");
  if (listEl && (!el || listEl.contains(el))) {
    e.preventDefault();
    e.stopPropagation();
    if (FIELD_BY_KEY[listEl.dataset.editList]) editKey(layer, listEl.dataset.editList, listEl);
    return;
  }
  if (!el) return;
  e.preventDefault();
  e.stopPropagation();
  const keys = el.dataset.editKey.split(" ").filter((k) => FIELD_BY_KEY[k]);
  if (keys.length === 1) editKey(layer, keys[0], el);
  else chooseKey(layer, keys, el);
}

/* An announcement's words belong to its form in Tools › Announcements: that form, here, saved as
 * Settings saves it (straight away, not into the draft), then the announcement drawn again. */
async function editAnnouncementHere(id, opener) {
  try {
    const [{ editAnnouncement }, { redrawAnnouncement }] = await Promise.all([import("../portal/announcements-editor.js"), import("./announcements.js")]);
    const next = await editAnnouncement(id, opener);
    if (next) { redrawAnnouncement(next); announce(t("ops.ann.saved")); if (active) stampNow(active); }
  } catch (e) { showRefusal(e); }
}

/* ---------------- dialogs ---------------- */

function dialogShell(title) {
  const body = h("div", { class: "dialog-body" });
  const close = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.close"));
  const d = h("dialog", { class: "edit-dialog", "aria-labelledby": "edit-dialog-title", "data-no-tools": "" },
    h("div", { class: "dialog-head" }, h("h2", { id: "edit-dialog-title" }, title), close), body);
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  return { d, body };
}

function currentValue(layer, key) {
  const v = layer.session.current(key);
  return v === undefined || v === null ? FIELD_BY_KEY[key].default : v;
}

function chooseKey(layer, keys, opener) {
  const { d, body } = dialogShell(t("editor.onpage.dialogTitle"));
  body.appendChild(h("p", {}, t("editor.onpage.choose")));
  body.appendChild(h("ul", { class: "edit-choices" }, keys.map((k) => {
    const f = FIELD_BY_KEY[k];
    const b = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.onpage.edit"));
    b.addEventListener("click", () => { closeDialog(d); editKey(layer, k, opener); });
    return h("li", {}, h("span", {}, `${screenLabel(f.screen)} › ${f.label}`), " ", b);
  })));
  openDialog(d, opener);
}

function editKey(layer, key, opener) {
  const f = FIELD_BY_KEY[key];
  if (IN_PLACE.has(f.type)) return editStructured(layer, key, opener);
  if (!TEXTUAL.has(f.type)) return otherType(f, opener);
  const { d, body } = dialogShell(t("editor.onpage.dialogTitle"));
  const start = currentValue(layer, key);
  const id = "edit-value";
  const long = f.type === "para" || String(start).length > 90;
  const input = long
    ? h("textarea", { id, rows: Math.min(12, Math.max(3, Math.ceil(String(start).length / 70) + 1)), maxlength: f.max || undefined })
    : h("input", { type: "text", id, maxlength: f.max || undefined });
  input.value = start;
  const problems = h("div", { class: "field-error", role: "alert" });
  const check = () => {
    const probs = validateField(f, input.value);
    problems.textContent = probs.map((p) => p.message || `${errorText(p.code)}${p.detail ? ` ${p.detail}` : ""}`).join(" ");
    save.disabled = probs.length > 0;
    return probs;
  };
  const insertVar = (v) => {
    const tok = `{{${v}}}`;
    const s = input.selectionStart ?? input.value.length;
    const en = input.selectionEnd ?? s;
    input.value = input.value.slice(0, s) + tok + input.value.slice(en);
    input.focus();
    input.setSelectionRange(s + tok.length, s + tok.length);
    check();
  };
  const varButtons = (vars) => h("span", { class: "cluster" }, vars.map((v) => h("button", { type: "button", class: "btn btn-small btn-secondary", onclick: () => insertVar(v) }, `{{${v}}}`)));
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("editor.onpage.saveLive"));
  const reset = h("button", { type: "button", class: "btn btn-link" }, t("editor.onpage.reset"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary btn-push" }, t("portal.cancel"));
  const out = h("div", { "aria-live": "polite" });
  input.addEventListener("input", check);
  reset.addEventListener("click", () => { input.value = f.default; check(); input.focus(); });
  cancel.addEventListener("click", () => closeDialog(d));
  save.addEventListener("click", async () => {
    if (check().length) return;
    save.disabled = true; save.setAttribute("aria-busy", "true");
    const v = input.value;
    layer.session.set(key, v === f.default ? null : v);
    try {
      const r = await layer.session.saveLive();
      if (r.conflicts && r.conflicts.length) return conflict(layer, r.conflicts[0], out, d, opener);
      closeDialog(d);
      await redraw(layer);
      announce(savedWords(r, !v.trim()));
    } catch (e) {
      layer.session.unset(key);
      if (!(await validationPopup(layer, e.body && e.body.problems, key))) errorPopup(errorTextRef(e));
    } finally { save.disabled = false; save.removeAttribute("aria-busy"); }
  });
  const keep = f.keepVars || [];
  const extra = (f.vars || []).filter((v) => !keep.includes(v));
  const parts = [
    h("p", { class: "small muted" }, t("editor.onpage.where", { screen: screenLabel(f.screen) }), " · ", h("code", {}, f.key)),
    h("p", { class: `badge ${f.required ? "" : "badge-accent"}` }, f.required ? t("editor.onpage.required") : t("editor.onpage.optional")),
    f.approve ? h("p", { class: "alert alert-info small" }, t("editor.site.needsApproval")) : null,
    f.help ? h("p", { class: "help" }, f.help) : null,
    h("div", { class: "field" }, h("label", { for: id }, f.label), input,
      f.type === "para" ? h("span", { class: "help" }, t("editor.site.formatHint")) : null),
    keep.length ? h("div", { class: "small edit-vars" }, h("p", {}, t("editor.onpage.keep")), varButtons(keep)) : null,
    extra.length ? h("div", { class: "small edit-vars" }, h("p", {}, t("editor.onpage.insert")), varButtons(extra)) : null,
    problems,
    h("details", { class: "edit-original" }, h("summary", {}, t("editor.onpage.original")), h("p", { class: "prewrap small" }, f.default)),
    h("div", { class: "btn-row" }, reset, cancel, save),
    out];
  for (const p of parts) if (p) body.appendChild(p);
  check();
  openDialog(d, opener);
  input.focus();
}

/* What a Save says: it went live. There is no draft for it to wait in (21 November 2026). */
const savedWords = (r, removed) => t(removed ? "editor.onpage.removedLive" : "editor.onpage.savedLive");

/* A Save refused by validation: the refusal carries the problems (netlify/lib/content.mjs ›
 * publishKeys), each naming its field and what is wrong with its saved text. Show those, not
 * the generic line (the owner, 25 November 2026: an error carries its fix in the portal, and
 * the fix is often one press). A problem on a saved text is cleared by resetting that text to
 * its original, offered here as one press: the reset publishes through the same save, so the
 * server checks the publish permission again on that call — the button grants nothing. The
 * field open in the dialog gets no button: it is already on screen, and its own problems are
 * listed under it. Returns false when the refusal carried no problems, so the caller falls
 * back to the error's own line. */
async function validationPopup(layer, problems, currentKey) {
  const errors = (problems || []).filter((p) => !p.warning);
  if (!errors.length) return false;
  /* A problem can name a field this page never loaded (a stale saved text on another
   * screen blocks every publish): fetch those fields' definitions before the pop-up
   * draws, so the reset is offered for them as it was when the whole set travelled.
   * A failed fetch costs only the button; the pop-up still names the field. */
  const missing = [...new Set(errors.map((p) => p.key).filter((k) => k && !FIELD_BY_KEY[k]))];
  if (missing.length) { try { await loadEditorData({ keys: missing }); } catch { /* the pop-up names the key either way */ } }
  const tail = h("div");
  const parts = [h("p", {}, t("editor.onpage.invalidIntro"))];
  for (const p of errors) {
    const f = FIELD_BY_KEY[p.key];
    const block = h("div", { class: "error-fix" },
      h("p", { class: "small muted" }, f ? `${screenLabel(f.screen)} › ${f.label}` : p.key, " · ", h("code", {}, p.key)),
      h("p", {}, p.message || `${errorText(p.code)}${p.detail ? ` ${p.detail}` : ""}`));
    if (f && p.key !== currentKey) {
      const btn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.onpage.reset"));
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        layer.session.set(p.key, null);
        try {
          const r = await layer.session.saveLive();
          if (r.conflicts && r.conflicts.length) {
            layer.session.unset(p.key);
            btn.disabled = false;
            errorPopup(errorText("version.conflict"));
            return;
          }
          btn.replaceWith(h("span", { class: "badge" }, t("editor.onpage.resetDone")));
          if (!tail.childNodes.length) tail.appendChild(h("p", {}, t("editor.onpage.saveAgain")));
        } catch (e2) {
          layer.session.unset(p.key);
          btn.disabled = false;
          if (!(await validationPopup(layer, e2.body && e2.body.problems, currentKey))) errorPopup(errorTextRef(e2));
        }
      });
      block.appendChild(h("div", { class: "btn-row" }, btn));
    }
    parts.push(block);
  }
  parts.push(tail);
  errorPopup(parts);
  return true;
}

function conflict(layer, c, out, d, opener) {
  const keepMine = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("editor.onpage.keepMine"));
  const useTheirs = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.onpage.useTheirs"));
  keepMine.addEventListener("click", async () => {
    try { const r = await layer.session.saveLive(new Set([c.key])); closeDialog(d); await redraw(layer); announce(savedWords(r, false)); }
    catch (e) { if (!(await validationPopup(layer, e.body && e.body.problems, c.key))) errorPopup(errorTextRef(e)); }
  });
  useTheirs.addEventListener("click", async () => { layer.session.unset(c.key); closeDialog(d); await redraw(layer); });
  out.replaceChildren(h("div", { class: "alert alert-info" }, h("p", {}, t("editor.onpage.conflict")),
    h("p", { class: "prewrap small" }, c.theirs === null ? FIELD_BY_KEY[c.key].default : String(c.theirs)),
    h("div", { class: "btn-row btn-row-end" }, useTheirs, keepMine)));
}

/* A list, an on/off switch or an order, edited with the same control as Website & email › Website text. */
function editStructured(layer, key, opener) {
  const f = FIELD_BY_KEY[key];
  const { d, body } = dialogShell(t("editor.onpage.dialogTitle"));
  let value = clone(currentValue(layer, key));
  const problems = h("div", { class: "field-error", role: "alert" });
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("editor.onpage.saveLive"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
  const out = h("div", { "aria-live": "polite" });
  const check = () => {
    const probs = validateField(f, value);
    problems.textContent = probs.map((p) => p.message || `${errorText(p.code)}${p.detail ? ` ${p.detail}` : ""}`).join(" ");
    save.disabled = probs.length > 0;
    return probs;
  };
  const ctl = untraced(() => controlFor(f, value, (v) => { value = v; check(); }, []));
  cancel.addEventListener("click", () => closeDialog(d));
  save.addEventListener("click", async () => {
    if (check().length) return;
    save.disabled = true; save.setAttribute("aria-busy", "true");
    layer.session.set(key, JSON.stringify(value) === JSON.stringify(f.default) ? null : value);
    try {
      const r = await layer.session.saveLive();
      if (r.conflicts && r.conflicts.length) return conflict(layer, r.conflicts[0], out, d, opener);
      closeDialog(d);
      await redraw(layer);
      announce(savedWords(r, false));
    } catch (e) {
      layer.session.unset(key);
      if (!(await validationPopup(layer, e.body && e.body.problems, key))) errorPopup(errorTextRef(e));
    } finally { save.disabled = false; save.removeAttribute("aria-busy"); }
  });
  const parts = [
    h("p", { class: "small muted" }, t("editor.onpage.where", { screen: screenLabel(f.screen) }), " · ", h("code", {}, f.key)),
    f.approve ? h("p", { class: "alert alert-info small" }, t("editor.site.needsApproval")) : null,
    f.help ? h("p", { class: "help" }, f.help) : null,
    ctl.labelled ? h("fieldset", { class: "field" }, h("legend", {}, f.label), ctl.el) : h("div", { class: "field" }, h("label", { for: ctl.id }, f.label), ctl.el),
    problems,
    h("div", { class: "btn-row btn-row-end" }, cancel, save),
    out];
  for (const p of parts) if (p) body.appendChild(p);
  check();
  openDialog(d, opener);
}

function otherType(f, opener) {
  const { d, body } = dialogShell(t("editor.onpage.dialogTitle"));
  body.append(h("p", {}, t("editor.onpage.otherType", { screen: screenLabel(f.screen), content: t("portal.nav.content") })),
    h("p", {}, h("a", { class: "btn btn-secondary", href: `/portal/#/content?tab=site&screen=${encodeURIComponent(f.screen)}` }, t("editor.onpage.openForm"))));
  openDialog(d, opener);
}

function openList(layer, opener) {
  stampNow(layer);
  const inv = inventory(layer);
  const { d, body } = dialogShell(t("editor.onpage.listTitle"));
  const filter = h("input", { type: "search", id: "edit-filter", autocomplete: "off" });
  const lists = h("div");
  const row = (k) => {
    const f = FIELD_BY_KEY[k];
    const v = TEXTUAL.has(f.type) ? currentValue(layer, k) : "";
    const edit = h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": `${t("editor.onpage.edit")}: ${f.label}` }, t("editor.onpage.edit"));
    edit.addEventListener("click", () => { closeDialog(d); editKey(layer, k, layer.listBtn); });
    const el = inv.shownKeys.get(k);
    const locate = el ? h("button", { type: "button", class: "btn btn-small btn-link" }, t("editor.onpage.locate")) : null;
    if (locate) locate.addEventListener("click", () => { closeDialog(d); el.scrollIntoView({ block: "center" }); el.classList.add("edit-flash"); setTimeout(() => el.classList.remove("edit-flash"), 1600); });
    return h("li", { "data-search": `${f.key} ${f.label} ${v}`.toLowerCase() },
      h("span", { class: "edit-row-text" }, String(v).trim() ? String(v).slice(0, 160) : h("em", { class: "muted" }, t("editor.onpage.empty"))),
      h("span", { class: "edit-row-label small muted" }, `${screenLabel(f.screen)} › ${f.label}`),
      h("span", { class: "btn-row" }, edit, locate));
  };
  const GROUPS = [["showing", "editor.onpage.group.showing"], ["labels", "editor.onpage.group.labels"], ["status", "editor.onpage.group.status"],
    ["errors", "editor.onpage.group.errors"], ["hidden", "editor.onpage.group.hidden"]];
  for (const [g, key] of GROUPS) {
    const keys = inv.groups[g];
    if (!keys.length) continue;
    lists.appendChild(h("details", { class: "edit-group", open: g !== "hidden" ? true : undefined },
      h("summary", {}, `${t(key)} (${keys.length})`), h("ul", { class: "edit-rows" }, keys.map(row))));
  }
  filter.addEventListener("input", () => {
    const q = filter.value.trim().toLowerCase();
    for (const li of lists.querySelectorAll("li[data-search]")) li.hidden = !!q && !li.dataset.search.includes(q);
    if (q) for (const g of lists.querySelectorAll("details")) g.open = true;
  });
  body.append(h("div", { class: "field" }, h("label", { for: "edit-filter" }, t("editor.onpage.filter")), filter), lists,
    h("p", {}, h("a", { class: "btn btn-small btn-secondary", href: "/portal/#/content?tab=site" }, t("editor.onpage.allForms", { content: t("portal.nav.content") }))));
  openDialog(d, opener);
}

function showRefusal(e) {
  const signin = h("a", { class: "btn btn-small btn-secondary", href: `/portal/#/signin` }, t("editor.onpage.signin"));
  const close = h("button", { type: "button", class: "btn btn-small btn-secondary edit-bar-exit" }, icon("close", 16), h("span", {}, t("portal.close")));
  const bar = h("section", { class: "edit-bar", "aria-label": t("editor.onpage.heading") },
    h("p", { role: "alert" }, e && e.code === "perm.denied" ? t("editor.onpage.notAllowed") : errorText((e && e.code) || "auth.required")),
    h("div", { class: "btn-row" }, signin, close));
  close.addEventListener("click", () => bar.remove());
  document.body.appendChild(bar);
}


