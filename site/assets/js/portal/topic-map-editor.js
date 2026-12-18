/* Match Topics to Resources: the topic → resource-category map and, per category, whether its
 * resources start out selected in a coordinator's review. The editor lives in Operations ›
 * Settings now (topicMapSection below) and opens from a SPILL's review in a dialog
 * (openTopicMapDialog) — the same editor in both places, so a default changed mid-review is
 * the default everywhere. Saving is per topic, exactly the shape of coord.topicMap.save; a
 * topic saved with nothing ticked suggests nothing, as an unmapped topic always has. Category
 * options are the catalog's own categories first, then any other category the catalog or the
 * saved map actually uses, so an existing mapping is never hidden here and silently dropped
 * by a save. */

import { call } from "../lib/api.js";
import { h, t, md, foldCard, notice, clear, showError, openDialog, closeDialog } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { RESOURCE_CATEGORIES, CATEGORY_IDS, categoryFallback } from "/shared/categories.mjs";

/* The editor itself: one fold per active topic, each category with its Suggest tick and its
 * Checked by default tick (live only while the category is suggested). onSave runs after any
 * topic's save lands, so a host screen can redraw what the map feeds. */
export async function topicMapEditor({ onSave } = {}) {
  const [topicsData, mapData] = await Promise.all([call("coord.topics"), call("coord.topicMap")]);
  let facets = [];
  try { const catalog = await call("resources.search", { q: "", page: 1, pageSize: 1 }); facets = (catalog.facets && catalog.facets.categories) || []; }
  catch { /* The canonical categories below are the full list Connect names; facets only add ids in use. */ }
  const wordBits = { names: [], defaults: [], legends: [], saves: [] };
  const mapped = new Map();
  for (const row of mapData.map || []) {
    if (!mapped.has(row.topic_key)) mapped.set(row.topic_key, new Map());
    mapped.get(row.topic_key).set(row.category, row.checked_by_default !== false);
  }
  const extra = new Set();
  for (const f of facets) if (!CATEGORY_IDS.has(f.id)) extra.add(f.id);
  for (const cats of mapped.values()) for (const c of cats.keys()) if (!CATEGORY_IDS.has(c)) extra.add(c);
  const options = [...RESOURCE_CATEGORIES.map((c) => c.id), ...[...extra].sort()];
  const catName = (id) => (CATEGORY_IDS.has(id) ? t(`panel.resources.cat.${id}`) : categoryFallback(id));
  const salt = Math.random().toString(36).slice(2, 6);

  const cards = (topicsData.topics || []).filter((x) => x.active).map((topic) => {
    const where = h("div", { class: "status-region", "aria-live": "polite" });
    const rows = options.map((id) => {
      const mine = mapped.get(topic.key) || new Map();
      const box = h("input", { type: "checkbox", id: `tm-${salt}-${topic.key}-${id}`, checked: mine.has(id) });
      // No saved row: the default tick shows unticked — it is not a saved fact (the owner, 21 November
      // 2026). Ticking the category pre-ticks it instead (below), so what saves is unchanged: a newly
      // mapped category still saves as checked by default unless the coordinator unticks it here.
      const dflt = h("input", { type: "checkbox", id: `tmd-${salt}-${topic.key}-${id}`, checked: mine.has(id) ? mine.get(id) : false, disabled: !mine.has(id) });
      box.addEventListener("change", () => {
        dflt.disabled = !box.checked;
        if (box.checked && !mine.has(id)) dflt.checked = true;
      });
      const nameSpan = h("span", {}, catName(id));
      const dfltSpan = h("span", {}, t("coord.topicMap.checkedByDefault"));
      wordBits.names.push([nameSpan, id]);
      wordBits.defaults.push(dfltSpan);
      return { id, box, dflt, el: h("div", { class: "tm-cat" },
        h("label", { class: "check", for: box.id }, box, nameSpan),
        h("label", { class: "check", for: dflt.id }, dflt, dfltSpan)) };
    });
    const save = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("portal.save"));
    wordBits.saves.push(save);
    const sig = () => rows.map((r) => (r.box.checked ? "1" : "0") + (r.dflt.checked ? "1" : "0")).join("");
    let savedSig = sig();
    const refreshSave = () => { save.hidden = sig() === savedSig; };
    save.hidden = true;
    for (const r of rows) { r.box.addEventListener("change", refreshSave); r.dflt.addEventListener("change", refreshSave); }
    save.addEventListener("click", async () => {
      const old = save.textContent;
      save.disabled = true; save.setAttribute("aria-busy", "true"); save.textContent = t("portal.working");
      try {
        await call("coord.topicMap.save", {
          topic: topic.key,
          categories: rows.filter((r) => r.box.checked).map((r) => r.id),
          defaultChecked: rows.filter((r) => r.box.checked && r.dflt.checked).map((r) => r.id),
        });
        clear(where).appendChild(notice(t("portal.saved")));
        savedSig = sig();
        refreshSave();
        if (onSave) await onSave();
      } catch (e) { showError(e, where); }
      finally { save.disabled = false; save.removeAttribute("aria-busy"); save.textContent = old; }
    });
    // One fold per topic, closed until opened (the owner, 21 November 2026: the open cards made a
    // scroll of the whole map); the same fold serves the dialog this editor also opens in.
    const legend = h("legend", {}, t("coord.topicMap.categories"));
    wordBits.legends.push(legend);
    const fold = foldCard(topic.label, false,
      h("fieldset", {}, legend,
        h("div", {}, rows.map((r) => r.el))),
      h("div", { class: "btn-row btn-row-end" }, save), where);
    fold.dataset.topic = topic.key;
    return h("li", {}, fold);
  });

  const helpEl = h("div", { class: "muted", html: md("coord.topicMap.help") });
  const noTopics = cards.length ? null : h("p", { class: "muted" }, t("coord.topicMap.noTopics"));
  const root = h("div", {},
    helpEl,
    cards.length ? h("ul", { class: "triage-list" }, cards) : noTopics);
  /* The dialog this editor opens in carries a redraw (below), and the content editor calls it
   * after a publish: the words are read again in place. The ticks are the coordinator's work
   * and are never touched; a Save button mid-save keeps saying so. */
  root.redrawWords = () => {
    helpEl.innerHTML = md("coord.topicMap.help");
    for (const [span, id] of wordBits.names) span.textContent = catName(id);
    for (const span of wordBits.defaults) span.textContent = t("coord.topicMap.checkedByDefault");
    for (const legend of wordBits.legends) legend.textContent = t("coord.topicMap.categories");
    for (const save of wordBits.saves) if (!save.disabled) save.textContent = t("portal.save");
    if (noTopics) noTopics.textContent = t("coord.topicMap.noTopics");
  };
  return root;
}

/* The Settings home (Operations › Settings): the section is added only for someone holding
 * resources.map, and the editor's reads refuse everyone else, so the move changes where the
 * map is edited, never who may edit it. */
export async function topicMapSection() {
  let editor;
  try { editor = await topicMapEditor(); } catch { return null; }
  const sec = foldCard(t("coord.topicMap.heading"), false, editor);
  sec.dataset.setting = "coord.topicMap";
  return sec;
}

/* The same editor over a SPILL's review: the coordinator changes the defaults themselves, not
 * just this SPILL's selection, and onSave lets the review redraw its suggestions against the
 * new defaults. */
export async function openTopicMapDialog({ onSave, opener } = {}) {
  const editor = await topicMapEditor({ onSave });
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const titleEl = h("h2", { id: "topic-map-title" }, t("coord.topicMap.heading"));
  const d = h("dialog", { class: "topic-map-dialog", "aria-labelledby": "topic-map-title" },
    h("div", { class: "dialog-head" }, titleEl, close),
    h("div", { class: "dialog-body" }, editor));
  /* The content editor redraws open dialogs after a publish (edit-layer.js). */
  d.redraw = () => {
    titleEl.textContent = t("coord.topicMap.heading");
    close.setAttribute("aria-label", t("portal.close"));
    if (editor.redrawWords) editor.redrawWords();
  };
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
  return d;
}
