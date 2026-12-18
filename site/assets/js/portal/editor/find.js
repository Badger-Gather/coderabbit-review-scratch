/* Search All Text (the owner, 16 October 2026: "I also want a feature to be able to search and edit all text on SPILL").
 *
 * One box finds words in every text there is to edit: the website's and the portal's (every screen), every email
 * template (and the words every email shares) and every form, as they stand published, with this
 * page's unsaved changes. A match opens in place to be changed; Replace changes every match at once.
 * A change made here goes live at once (the owner, 3 December 2026): Done on an edit, and Replace,
 * publish the keys they changed — only those keys. The edits are held in the same sessions the other
 * tabs edit, so a key's value here is the session's current value for that key, as in its own tab;
 * but publishing from here never puts another tab's unsaved changes live — a key changed only in
 * another tab stays unsaved until that tab's own Publish, whose checks are unchanged.
 *
 * A text is a string inside a value: a website key's own text, a list item's title or text, an email's subject or a
 * block's words, a form's question or option. Addresses, links, ids, choices of kind and icons are never offered,
 * and Replace never changes a {{placeholder}}.
 *
 * The settings are the fourth corpus (15 November 2026): each setting's label and the sentence under it, served by
 * ops.settings.index from the same rules the settings page reads, for the settings this person may open — so a
 * setting is findable by its name and by what it controls. A settings hit is a pointer: it opens the setting on
 * its own surface, is never edited here, and Replace never touches it. */

import { FIELDS, FIELD_BY_KEY, SCREENS, validateField } from "../../lib/staff-data.js";
import { TEMPLATES, TEMPLATE_KEYS, EMAIL_SHARED_LIMITS } from "../../lib/staff-data.js";
import { effectiveTemplate, validateTemplate, sharedText, validateShared } from "../../lib/staff-data.js";
import { DEFAULT_FORMS, FORM_KEYS, validateFormDefinition } from "/shared/forms.mjs";
import { errorText } from "../../lib/content.js";
import { h, clear, t, md, announce, showError, confirmDialog } from "../ui.js";
import { clone, fieldLabel, same } from "./common.js";
import { iconSvg } from "/shared/icons.mjs";

const AREAS = ["all", "site", "email", "forms", "settings"];
const PAGE = 50;
// The parts of an email or a form that are words. Everything else (href, link, id, type, bind, tone…) is not.
const WORDS = new Set(["subject", "preheader", "footer", "textOverride", "title", "intro", "done", "heading", "text", "label", "help", "linkLabel", "alt", "options"]);
const HOLDERS = new Set(["blocks", "sections", "questions", "rows"]);
const screenName = (id) => t(`meta.screen.${id}.label`) || (SCREENS.find((s) => s.id === id) || {}).label || id;
/* Where a setting lives, in the settings page's own words: the Settings list, folded by area, or the
 * surface that changes it (the AI Policy check editor is a section of the Settings page). */
const settingWhere = (row) => row.surface === "list" ? `${t("ops.tab.settings")} › ${t(`ops.settings.area.${row.area}`)}`
  : row.surface === "ai-policy-check" ? t("ops.tab.settings")
  : t(`ops.tab.${row.surface === "permissions" ? "roles" : row.surface}`);
const state = { q: "", area: "all", matchCase: false, shown: PAGE, with: "" };

/* ---- every text, as { scope, top, path, where, part, value } ---- */

const workingTemplate = (key, proposed) => {
  const tpl = effectiveTemplate(key, proposed);
  return { subject: tpl.subject || "", preheader: tpl.preheader || "", blocks: clone(tpl.blocks || []), footer: tpl.footer || "", textOverride: tpl.textOverride || "",
    ...(tpl.look ? { look: tpl.look } : {}) };
};

/* The value a draft key holds now, whole. */
function topValue(sessions, scope, top) {
  if (scope === "site") return sessions.site.current(top) ?? FIELD_BY_KEY[top].default;
  if (scope === "email") return top === "shared" ? sharedText(sessions.email.proposed()) : workingTemplate(top.slice(10), sessions.email.proposed());
  return clone(sessions.forms.current(top) || DEFAULT_FORMS[top.slice(6)]);
}

function problemsOf(scope, top, value) {
  if (scope === "site") return validateField(FIELD_BY_KEY[top], value);
  if (scope === "email") return top === "shared" ? validateShared(value) : validateTemplate(top.slice(10), value);
  return validateFormDefinition(top.slice(6), value);
}
const problemText = (probs) => probs.map((p) => p.message || `${errorText(p.code)}${p.detail ? ` (${p.detail})` : ""}`).join(" ");

/* Where a string sits inside an email's or form's value, in words: Section 2 › Question 3 › Help. */
function partName(path, blocks) {
  const out = [];
  for (let i = 0; i < path.length; i++) {
    const k = path[i];
    if (typeof k === "number") continue;
    const n = typeof path[i + 1] === "number" ? String(path[i + 1] + 1) : "";
    if (k === "blocks" && n) out.push(t("editor.find.at.block", { n, kind: t(`editor.find.block.${blocks[path[i + 1]].type}`) }));
    else if (["sections", "questions", "rows"].includes(k) && n) out.push(t(`editor.find.at.${k}`, { n }));
    else if (k === "options" && n) out.push(t("editor.find.part.option", { n }));
    else if (!n) out.push(t(`editor.find.part.${k}`));
  }
  return out.join(" › ");
}

function stringsIn(value, path, add) {
  if (Array.isArray(value)) value.forEach((v, i) => stringsIn(v, [...path, i], add));
  else if (value && typeof value === "object") { for (const [k, v] of Object.entries(value)) if (WORDS.has(k) || HOLDERS.has(k)) stringsIn(v, [...path, k], add); }
  else if (typeof value === "string" && value.trim() && path.length) add(path, value);
}

function allTexts(sessions, settingTexts) {
  const out = [];
  for (const f of FIELDS) {
    if (f.type !== "text" && f.type !== "para" && f.type !== "list") continue;
    const v = topValue(sessions, "site", f.key);
    const where = `${screenName(f.screen)} › ${fieldLabel(sessions.site, f)}`;
    if (f.type !== "list") { if (typeof v === "string" && v.trim()) out.push({ scope: "site", top: f.key, path: [], where, part: "", value: v, approve: f.approve }); continue; }
    (Array.isArray(v) ? v : []).forEach((item, i) => {
      for (const [k, kind] of Object.entries(f.item || {})) {
        if ((kind === "text" || kind === "para") && item && typeof item[k] === "string" && item[k].trim()) {
          out.push({ scope: "site", top: f.key, path: [i, k], where, part: `${t("editor.list.item", { n: String(i + 1) })} › ${t(`editor.list.${k}`)}`, value: item[k], approve: f.approve });
        }
      }
    });
  }
  const shared = topValue(sessions, "email", "shared");
  for (const k of Object.keys(EMAIL_SHARED_LIMITS)) out.push({ scope: "email", top: "shared", path: [k], where: t("editor.find.where.shared"), part: t(`editor.find.part.${k}`), value: shared[k] });
  for (const key of TEMPLATE_KEYS) {
    const tpl = topValue(sessions, "email", `templates.${key}`);
    const where = t("editor.find.where.email", { name: t(`meta.email.${key}.label`) || TEMPLATES[key].label });
    stringsIn(tpl, [], (path, value) => out.push({ scope: "email", top: `templates.${key}`, path, where, part: partName(path, tpl.blocks), value }));
  }
  for (const key of FORM_KEYS) {
    const def = topValue(sessions, "forms", `forms.${key}`);
    const where = t("editor.find.where.form", { name: DEFAULT_FORMS[key].title });
    stringsIn(def, [], (path, value) => out.push({ scope: "forms", top: `forms.${key}`, path, where, part: partName(path, []), value }));
  }
  // The settings (ops.settings.index, already scoped to what this person may open): the label and its
  // sentence as one text, so the name and the controlled thing both find the one hit.
  for (const row of settingTexts || []) {
    out.push({ scope: "settings", top: row.key, path: [], where: settingWhere(row), part: "", value: row.desc ? `${row.label}. ${row.desc}` : row.label, setting: row });
  }
  return out;
}

/* ---- matching and replacing ---- */

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const finder = () => new RegExp(esc(state.q), state.matchCase ? "g" : "gi");
const matches = (text) => { const re = finder(); return text.match(re) || []; };

/* Every match outside {{placeholders}} replaced; the placeholders kept as they are. */
function replaced(text, by) {
  return text.split(/(\{\{[^}]*\}\})/).map((part, i) => (i % 2 ? part : part.replace(finder(), () => by))).join("");
}

function withLeaf(value, path, text) {
  if (!path.length) return text;
  const next = clone(value);
  let at = next;
  for (const k of path.slice(0, -1)) at = at[k];
  at[path.at(-1)] = text;
  return next;
}

/* A text's words around its first match, the matches marked. */
function snippet(text) {
  const flat = text.replace(/\s+/g, " ");
  const re = finder();
  const first = re.exec(flat);
  const from = first ? Math.max(0, first.index - 70) : 0;
  const to = Math.min(flat.length, (first ? first.index + first[0].length : 0) + 130);
  const piece = flat.slice(from, to);
  const out = [from ? "…" : ""];
  let last = 0;
  for (const m of piece.matchAll(finder())) {
    out.push(piece.slice(last, m.index), h("mark", {}, m[0]));
    last = m.index + m[0].length;
  }
  out.push(piece.slice(last), to < flat.length ? "…" : "");
  return out;
}

const editorHref = (x) => x.scope === "site" ? `#/content?tab=site&screen=${encodeURIComponent(FIELD_BY_KEY[x.top].screen)}&key=${encodeURIComponent(x.top)}`
  : x.scope === "email" ? (x.top === "shared" ? "#/content?tab=email" : `#/content?tab=email&template=${x.top.slice(10)}`)
  : `#/content?tab=forms&form=${x.top.slice(6)}`;

/* ---- the screen ---- */

export function renderFindText(sessions, params, navigate, settingTexts = []) {
  if (params.has("q")) { state.q = params.get("q"); state.shown = PAGE; }
  const TAB = { site: "site", email: "email", forms: "forms" };

  const q = h("input", { type: "search", id: "find-q", value: state.q, autocomplete: "off", spellcheck: "false", placeholder: t("editor.find.placeholder") });
  const area = h("select", { id: "find-area" }, AREAS.map((a) => h("option", { value: a, selected: a === state.area }, t(`editor.find.area.${a}`))));
  // The two fields are named the way listBar names a list's tools (ui.js): the search box carries
  // its name as its aria-label beside its placeholder, the Look In select as its aria-label, so
  // the card needs no label lines above them (the owner, 3 December 2026: the card read too tall).
  q.setAttribute("aria-label", t("editor.find.label"));
  area.setAttribute("aria-label", t("editor.find.areaLabel"));
  const searchBox = h("span", { class: "search-box" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("search", { size: 18, strokeWidth: 2.2 }) }), q);
  const caseBox = h("input", { type: "checkbox", id: "find-case", checked: state.matchCase });
  const withInput = h("input", { type: "text", id: "find-with", value: state.with, autocomplete: "off", spellcheck: "false" });
  const replaceBtn = h("button", { type: "button", class: "btn btn-secondary" });
  const replaceOut = h("div", { "aria-live": "polite" });
  const status = h("p", { class: "find-count", id: "find-count", role: "status" });
  const results = h("ol", { class: "find-list", "aria-labelledby": "find-count" });
  const more = h("button", { type: "button", class: "btn btn-secondary", hidden: true });

  // No Publish bar here (the owner, 3 December 2026): a change made on this screen goes live at
  // once — Done on an edit, and Replace, publish the keys they changed. `mine` remembers, for each
  // key this screen touched, the session's pending state when the touch began, so publishing from
  // here covers only what changed here: a key another tab left unsaved is never put live from
  // here, and undoing back to the state a key was found in publishes nothing for it. A scope this
  // person may not publish keeps its changes unsaved, as on the other tabs.
  const pubOut = h("div", { "aria-live": "polite" });
  const mine = new Map();
  const touch = (scope, top) => {
    const id = `${scope}:${top}`;
    if (!mine.has(id)) {
      const s = sessions[scope];
      mine.set(id, { scope, top, was: s.pending.has(top), base: s.pending.has(top) ? clone(s.pending.get(top)) : null });
    }
  };
  const moved = ({ scope, top, was, base }) => {
    const s = sessions[scope];
    if (!s.pending.has(top)) return false;
    return was ? !same(s.pending.get(top), base) : !same(s.pending.get(top), s.serverValue(top));
  };
  const publishChanged = async (only = null) => {
    pubOut.replaceChildren();
    const byScope = new Map();
    for (const e of mine.values()) {
      if (only && !only.has(`${e.scope}:${e.top}`)) continue;
      if (!moved(e)) continue;
      if (!byScope.has(e.scope)) byScope.set(e.scope, new Set());
      byScope.get(e.scope).add(e.top);
    }
    const clashed = [];
    let publishedAny = false;
    let allLive = byScope.size > 0;
    try {
      for (const [k, keys] of byScope) {
        if (!sessions[k].canPublish) { allLive = false; continue; }
        const r = await sessions[k].saveLive(new Set(), keys);
        if (r.conflicts.length) { clashed.push(k); allLive = false; }
        else { publishedAny = true; for (const top of keys) mine.delete(`${k}:${top}`); }
      }
      if (clashed.length) {
        pubOut.replaceChildren(h("p", { class: "alert alert-warn", role: "alert" }, t("editor.find.conflicts"), " ",
          ...clashed.flatMap((k, i) => [i ? " · " : "", h("a", { href: `#/content?tab=${TAB[k]}` }, t(`editor.find.area.${k}`))])));
      } else if (publishedAny) announce(t("editor.find.saved"));
    } catch (err) { showError(err, pubOut); allLive = false; }
    return { attempted: byScope.size > 0, allLive };
  };

  let texts = [];
  const refreshTexts = () => { texts = allTexts(sessions, settingTexts); };

  function found() {
    if (state.q.trim().length < 2) return [];
    return texts.filter((x) => (state.area === "all" || x.scope === state.area) && matches(x.value).length);
  }

  function hit(x) {
    const li = h("li", { class: "find-hit" });
    // A setting is opened, not edited: its name and sentence, and the way to where it is changed.
    if (x.setting) {
      li.appendChild(h("div", { class: "find-hit-head" }, h("p", { class: "find-where" }, h("strong", {}, x.where))));
      li.appendChild(h("p", { class: "find-snippet", "data-data": "" }, snippet(x.value)));
      li.appendChild(h("div", { class: "cluster find-hit-actions" },
        h("a", { class: "btn-link small", href: x.setting.href }, t("editor.find.openSetting"))));
      return li;
    }
    const draw = (editing) => {
      clear(li);
      const cur = topValue(sessions, x.scope, x.top);
      let at = cur;
      for (const k of x.path) at = at == null ? at : at[k];
      const text = typeof at === "string" ? at : x.value;
      const s = sessions[x.scope];
      const badges = [
        s.pending.has(x.top) ? h("span", { class: "badge badge-accent" }, t("editor.site.unsavedOne")) : null,
        x.approve ? h("span", { class: "badge badge-warn" }, t("editor.site.needsApproval")) : null,
      ];
      li.appendChild(h("div", { class: "find-hit-head" },
        h("p", { class: "find-where" }, h("strong", {}, x.where), x.part ? [" › ", x.part] : null),
        h("span", { class: "cluster" }, badges)));
      if (!editing) {
        li.appendChild(h("p", { class: "find-snippet", "data-data": "" }, snippet(text)));
        const edit = h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": t("editor.find.editOne", { where: `${x.where}${x.part ? ` › ${x.part}` : ""}` }) }, t("editor.find.edit"));
        edit.addEventListener("click", () => draw(true));
        li.appendChild(h("div", { class: "cluster find-hit-actions" }, edit, " ", h("a", { class: "btn-link small", href: editorHref(x) }, t("editor.find.open"))));
        return;
      }
      const id = `find-edit-${results.children.length}-${Math.random().toString(36).slice(2, 7)}`;
      const long = text.length > 90 || text.includes("\n");
      const box = long ? h("textarea", { id, rows: Math.min(12, Math.max(3, Math.ceil(text.length / 70))) }, text) : h("input", { type: "text", id, value: text });
      const err = h("p", { class: "field-error", role: "alert" });
      const before = clone(cur);
      const beforeProblems = problemText(problemsOf(x.scope, x.top, before));
      box.addEventListener("input", () => {
        const next = withLeaf(topValue(sessions, x.scope, x.top), x.path, box.value);
        const p = problemText(problemsOf(x.scope, x.top, next));
        err.textContent = p && p !== beforeProblems ? p : "";
        touch(x.scope, x.top);
        s.set(x.top, next);
      });
      const done = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("editor.find.done"));
      const undo = h("button", { type: "button", class: "btn btn-small btn-quiet" }, t("editor.find.undo"));
      done.addEventListener("click", async () => {
        done.disabled = true;
        await publishChanged(new Set([`${x.scope}:${x.top}`]));
        refreshTexts(); draw(false); li.querySelector("button").focus();
      });
      undo.addEventListener("click", () => { s.set(x.top, before); refreshTexts(); draw(false); li.querySelector("button").focus(); });
      li.appendChild(h("div", { class: "field" }, h("label", { for: id, class: "visually-hidden" }, `${x.where}${x.part ? ` › ${x.part}` : ""}`), box, err));
      li.appendChild(h("div", { class: "cluster find-hit-actions" }, done, " ", undo, " ", h("a", { class: "btn-link small", href: editorHref(x) }, t("editor.find.open"))));
      box.focus();
    };
    draw(false);
    return li;
  }

  function run() {
    refreshTexts();
    const list = found();
    clear(results);
    replaceOut.replaceChildren();
    const term = state.q.trim();
    if (term.length < 2) status.textContent = term ? t("editor.find.tooShort") : t("editor.find.start");
    else status.textContent = list.length ? t("editor.find.count", { n: String(list.length) }) : t("editor.find.none", { q: term });
    for (const x of list.slice(0, state.shown)) results.appendChild(hit(x));
    more.hidden = list.length <= state.shown;
    more.textContent = t("editor.find.more", { n: String(Math.min(PAGE, list.length - state.shown)) });
    // Replace changes texts; a settings hit points at a setting and is never one of them.
    const editable = list.filter((x) => !x.setting);
    replaceBtn.textContent = t("editor.find.replace.go", { n: String(editable.length) });
    replaceBtn.disabled = !editable.length;
  }

  let timer = null;
  q.addEventListener("input", () => { state.q = q.value; state.shown = PAGE; clearTimeout(timer); timer = setTimeout(run, 200); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); run(); } });
  area.addEventListener("change", () => { state.area = area.value; state.shown = PAGE; run(); });
  caseBox.addEventListener("change", () => { state.matchCase = caseBox.checked; run(); });
  withInput.addEventListener("input", () => { state.with = withInput.value; });
  more.addEventListener("click", () => { state.shown += PAGE; run(); });

  replaceBtn.addEventListener("click", async () => {
    const list = found().filter((x) => !x.setting);
    if (!list.length) return;
    const approvals = list.filter((x) => x.approve).length;
    const ok = await confirmDialog({ title: () => t("editor.find.replace.confirmTitle"),
      body: () => h("div", {}, h("div", { html: md("editor.find.replace.confirmBody", { q: state.q.trim(), with: state.with, n: String(list.length) }) }),
        approvals ? h("p", { class: "alert alert-warn" }, t("editor.find.replace.approvals", { n: String(approvals) })) : null),
      confirmLabel: () => t("editor.find.replace.confirm") });
    if (!ok) return;
    let changed = 0;
    const skipped = [];
    const changedIds = new Set();
    for (const x of list) {
      const cur = topValue(sessions, x.scope, x.top);
      let at = cur;
      for (const k of x.path) at = at == null ? at : at[k];
      if (typeof at !== "string") continue;
      const text = replaced(at, state.with);
      if (text === at) continue;
      const next = withLeaf(cur, x.path, text);
      const was = problemText(problemsOf(x.scope, x.top, cur));
      const now = problemText(problemsOf(x.scope, x.top, next));
      if (now && now !== was) { skipped.push(`${x.where}${x.part ? ` › ${x.part}` : ""}: ${now}`); continue; }
      touch(x.scope, x.top);
      sessions[x.scope].set(x.top, next);
      changedIds.add(`${x.scope}:${x.top}`);
      changed++;
    }
    const pub = await publishChanged(changedIds);
    const term = state.q;
    state.q = state.with.trim().length >= 2 ? state.with : term;
    q.value = state.q;
    run();
    const doneText = t(pub.allLive ? "editor.find.replace.done" : "editor.find.replace.changed", { n: String(changed) });
    replaceOut.replaceChildren(...[
      h("p", { class: "alert alert-success" }, doneText),
      skipped.length ? h("div", { class: "alert alert-warn" }, h("p", {}, t("editor.find.replace.skipped", { n: String(skipped.length) })), h("ul", {}, skipped.map((s) => h("li", { "data-data": "" }, s)))) : null,
    ].filter(Boolean));
    announce(doneText);
  });

  run();
  setTimeout(() => { q.focus(); }, 0);

  return h("div", { class: "find-text" },
    h("div", { class: "help", html: md("editor.find.help") }),
    h("form", { class: "card card-quiet find-bar", role: "search", onsubmit: (e) => e.preventDefault() },
      h("div", { class: "find-fields" }, searchBox, area),
      // Match Capital Letters and Replace are one control (the owner, 3 December 2026): one pill
      // holds the checkbox as its left segment and the Replace fold's head as its right, with a
      // divider between them — the head alone at the row's far end read as the checkbox's, not
      // the Find fields'. The fold open, the pill lets go and the fold takes the card's full
      // width exactly as before (the .find-pill rules in portal-admin.css).
      h("div", { class: "find-pill" },
        h("label", { class: "check", for: "find-case" }, caseBox, h("span", {}, t("editor.find.matchCase"))),
        h("span", { class: "find-pill-div", "aria-hidden": "true" }),
        h("details", { class: "find-replace" }, h("summary", {}, t("editor.find.replace.heading")),
          h("div", { class: "find-fields" },
            h("div", { class: "field find-q" }, h("label", { for: "find-with" }, t("editor.find.replace.label")), withInput),
            h("div", { class: "field find-replace-go" }, replaceBtn)),
          h("p", { class: "help" }, t("editor.find.replace.help")),
          replaceOut))),
    pubOut,
    status, results, more);
}
