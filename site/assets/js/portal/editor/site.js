/* Website text editor: every registry field of one screen, with a control for its type, the
 * default, the published value and the draft value, inline validation and reset-to-default. */

import { call } from "../../lib/api.js";
import { SCREENS, FIELD_BY_KEY, fieldsForScreen, validateField } from "../../lib/staff-data.js";
import { ICONS, iconSvg } from "/shared/icons.mjs";
import { errorText } from "../../lib/content.js";
import { h, clear, t, md, field as fieldRow, notice, showError } from "../ui.js";
import { same, clone, imageControl, fieldLabel, fieldHelp, screenLabel, stickyStackTop } from "./common.js";

/* A section's name: the copy key the order control already uses (editor.section.<name>) where
 * one exists, else the key part itself, spaced out — the same part every field card shows in
 * its key line. */
function sectionName(seg) {
  const key = `editor.section.${seg}`;
  if (FIELD_BY_KEY[key]) return t(key);
  return seg.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\b\w/g, (c) => c.toUpperCase());
}

/* The section index's sticky placement and current-section mark, the email editor's pattern
 * (editor/email.js › anchorInView): the bar sits just under the sticky stack above it — the portal's
 * header and the editor's Save toolbar (editor/common.js › stickyStackTop, which measures both,
 * since each height changes) — and the section nearest the top of the screen is the one marked.
 * Both look the bar up fresh, so one registration serves every render. */
const stickyTop = stickyStackTop;
function placeIndex() {
  const b = document.querySelector(".site-index");
  if (b) b.style.setProperty("--site-idx-top", `${Math.round(stickyTop())}px`);
}
function markIndex() {
  const bar = document.querySelector(".site-index");
  if (!bar) return;
  let current = null;
  if (window.scrollY >= 40) {
    const line = stickyTop() + bar.getBoundingClientRect().height + 48;
    for (const link of bar.querySelectorAll(".site-index-link")) {
      const el = document.getElementById(link.dataset.target);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= line) current = link;
      else if (current) break;
    }
  }
  for (const link of bar.querySelectorAll(".site-index-link")) {
    if (link === current) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}
let indexWatching = false;
function watchIndex() {
  if (indexWatching) return;
  indexWatching = true;
  let ticking = false;
  window.addEventListener("resize", () => { placeIndex(); markIndex(); });
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; markIndex(); });
  }, { passive: true });
}

function valueText(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? t("editor.value.on") : t("editor.value.off");
  return JSON.stringify(v);
}

export function controlFor(f, value, onChange, assets) {
  const id = `fld-${f.key.replace(/[^a-z0-9]+/gi, "-")}`;
  switch (f.type) {
    case "text": {
      const el = h("input", { type: "text", id, value: value ?? "", maxlength: f.max || undefined });
      el.addEventListener("input", () => onChange(el.value));
      return { el, id };
    }
    case "para": {
      const el = h("textarea", { id, rows: Math.min(10, Math.max(3, Math.ceil(String(value || "").length / 80))), maxlength: f.max || undefined }, value ?? "");
      el.addEventListener("input", () => onChange(el.value));
      return { el, id };
    }
    case "bool": {
      const box = h("input", { type: "checkbox", id, checked: !!value });
      box.addEventListener("change", () => onChange(box.checked));
      return { el: h("label", { class: "check", for: id }, box, h("span", {}, t("editor.value.on"))), id, labelled: true };
    }
    case "icon": {
      const iconName = (k, icon) => t(`meta.icon.${k}.label`) || icon.label;
      const group = h("div", { class: "icon-picker", role: "radiogroup", id, "aria-label": t(`meta.${f.key}.label`) || f.label });
      for (const [k, icon] of Object.entries(ICONS)) {
        const r = h("input", { type: "radio", name: id, value: k, id: `${id}-${k}`, checked: value === k });
        r.addEventListener("change", () => { if (r.checked) onChange(k); });
        group.appendChild(h("label", { class: "icon-choice", for: `${id}-${k}`, title: iconName(k, icon) }, r, h("span", { html: iconSvg(k, { size: 26 }) }), h("span", { class: "visually-hidden" }, iconName(k, icon))));
      }
      return { el: group, id, labelled: true };
    }
    case "image":
      return { el: imageControl(id, value, onChange, { assets }), id, labelled: true };
    case "number": {
      const el = h("input", { type: "number", id, value: value ?? "" });
      el.addEventListener("input", () => onChange(el.value === "" ? null : Number(el.value)));
      return { el, id };
    }
    case "order": {
      let list = Array.isArray(value) ? [...value] : [...(f.options || [])];
      const name = (item) => t((f.labels && f.labels[item]) || `editor.section.${item}`);
      const ol = h("ol", { class: "order-list", id });
      const draw = () => {
        clear(ol);
        list.forEach((item, i) => {
          const up = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === 0, "aria-label": `${t("editor.list.up")}: ${name(item)}` }, t("editor.list.up"));
          const down = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === list.length - 1, "aria-label": `${t("editor.list.down")}: ${name(item)}` }, t("editor.list.down"));
          up.addEventListener("click", () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); onChange([...list]); });
          down.addEventListener("click", () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; draw(); onChange([...list]); });
          ol.appendChild(h("li", {}, h("span", { class: "order-name" }, name(item)), h("span", { class: "btn-row" }, up, down)));
        });
      };
      draw();
      return { el: ol, id, labelled: true };
    }
    case "list": {
      let items = Array.isArray(value) ? clone(value) : [];
      const wrap = h("div", { class: "list-editor", id });
      const shape = f.item || {};
      const draw = () => {
        clear(wrap);
        if (!items.length) wrap.appendChild(h("p", { class: "muted small" }, t("editor.list.empty")));
        items.forEach((item, i) => {
          const card = h("fieldset", { class: "list-item" }, h("legend", {}, t("editor.list.item", { n: String(i + 1) })));
          for (const [k, kind] of Object.entries(shape)) {
            const cid = `${id}-${i}-${k}`;
            const ctl = kind === "para" ? h("textarea", { id: cid, rows: 3 }, item[k] || "")
              : kind === "icon" ? h("select", { id: cid }, Object.entries(ICONS).map(([key, icon]) => h("option", { value: key, selected: item[k] === key }, t(`meta.icon.${key}.label`) || icon.label)))
              : h("input", { type: "text", id: cid, value: item[k] || "" });
            ctl.addEventListener(kind === "icon" ? "change" : "input", () => { items[i][k] = ctl.value; onChange(clone(items)); });
            card.appendChild(fieldRow(cid, t(`editor.list.${k}`), ctl));
          }
          const up = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === 0 }, t("editor.list.up"));
          const down = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === items.length - 1 }, t("editor.list.down"));
          const rm = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.list.remove"));
          up.addEventListener("click", () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; draw(); onChange(clone(items)); });
          down.addEventListener("click", () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; draw(); onChange(clone(items)); });
          rm.addEventListener("click", () => { items.splice(i, 1); draw(); onChange(clone(items)); });
          card.appendChild(h("div", { class: "btn-row" }, up, down, rm));
          wrap.appendChild(card);
        });
        const add = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.list.add"));
        add.addEventListener("click", () => { items.push(Object.fromEntries(Object.entries(shape).map(([k, kind]) => [k, kind === "icon" ? "star" : ""]))); draw(); onChange(clone(items)); });
        wrap.appendChild(add);
      };
      draw();
      return { el: wrap, id, labelled: true };
    }
    default:
      return { el: h("p", { class: "muted" }, valueText(value)), id };
  }
}

export async function renderSiteEditor(session, params, navigate) {
  const screens = SCREENS;
  const screen = screens.some((s) => s.id === params.get("screen")) ? params.get("screen") : screens[0].id;
  let assets = [];
  try { assets = (await call("editor.assets")).assets || []; } catch { assets = []; }

  const picker = h("select", { id: "site-screen" }, screens.map((s) => h("option", { value: s.id, selected: s.id === screen }, screenLabel(session, s))));
  picker.addEventListener("change", () => navigate(`/content?tab=site&screen=${encodeURIComponent(picker.value)}`));

  const fields = fieldsForScreen(screen);
  /* Sections (QOL proposal 10, 15 November 2026): a screen's fields group by the middle part of
   * their key (screen.section.field), in the order the registry lists them. The index below
   * jumps to a section's first field, so arriving at a screen cold no longer means scrolling
   * the whole list. The Field Names and Help screen is searched, not scrolled, and gets none. */
  const sections = [];
  if (screen !== "meta") {
    const seen = new Set();
    for (const f of fields) {
      const seg = f.key.split(".")[1] || "";
      if (seen.has(seg)) continue;
      seen.add(seg);
      sections.push({ seg, firstKey: f.key, id: `site-sec-${seg.replace(/[^a-z0-9]+/gi, "-")}` });
    }
  }
  const anchorFor = new Map(sections.map((s) => [s.firstKey, s.id]));
  const list = h("div", { class: "field-list" });
  /* The Testimonials list is edited in Testimonials & Reviews only (combine, 3 December 2026):
   * its row here is a summary and a link, never a control, so this tab holds no second version
   * of the list to publish over an approval. */
  const addTestimonialsRow = (f) => {
    const row = h("div", { class: "edit-field card", id: anchorFor.get(f.key), "data-key": f.key, "data-tooling": "" });
    row.appendChild(h("div", { class: "edit-field-head" },
      h("p", { class: "field-label" }, fieldLabel(session, f)),
      h("span", { class: "edit-markers cluster" })));
    row.appendChild(h("p", { class: "muted small edit-key" }, h("code", {}, f.key), f.approve ? h("span", { class: "badge badge-warn" }, t("editor.site.needsApproval")) : null));
    const help = fieldHelp(session, f);
    if (help) row.appendChild(h("p", { class: "help" }, help));
    const items = session.publishedValue(f.key) ?? f.default;
    const n = Array.isArray(items) ? items.filter((it) => it && it.quote).length : 0;
    row.appendChild(h("p", {}, t("editor.feedback.list.count", { count: String(n) })));
    row.appendChild(h("p", { class: "btn-row" },
      h("a", { class: "btn btn-secondary btn-small", href: "#/content?tab=feedback" }, t("editor.feedback.add.list"))));
    list.appendChild(row);
  };
  const addRow = (f) => {
    if (f.key === "panel.testimonials.items") { addTestimonialsRow(f); return; }
    // data-tooling: the field's name, help and stored values come from the field definitions — the
    // editor's own labels, which ops/editable.mjs counts separately from page text.
    const row = h("div", { class: "edit-field card", id: anchorFor.get(f.key), "data-key": f.key, "data-tooling": "" });
    const draw = () => {
      clear(row);
      const shown = session.current(f.key) ?? f.default;
      const errBox = h("div", { class: "field-error", role: "alert" });
      const validate = (v) => {
        const probs = validateField(f, v);
        errBox.textContent = probs.map((p) => p.message || `${errorText(p.code)}${p.detail ? ` (${p.detail})` : ""}`).join(" ");
        return probs;
      };
      const ctl = controlFor(f, clone(shown), (v) => { validate(v); session.set(f.key, v); markers(); }, assets);
      const markers = () => {
        const m = row.querySelector(".edit-markers");
        if (!m) return;
        clear(m);
        if (session.pending.has(f.key)) m.appendChild(h("span", { class: "badge badge-accent" }, t("editor.site.unsavedOne")));
        const pub = session.publishedValue(f.key);
        if (pub !== undefined && pub !== null) m.appendChild(h("span", { class: "badge" }, t("editor.site.overridden")));
      };
      const reset = h("button", { type: "button", class: "btn btn-link" }, t("editor.reset"));
      reset.addEventListener("click", () => { session.set(f.key, null); draw(); });
      const pub = session.publishedValue(f.key);
      row.appendChild(h("div", { class: "edit-field-head" },
        ctl.labelled ? h("p", { class: "field-label", id: `${ctl.id}-label` }, fieldLabel(session, f)) : h("label", { for: ctl.id, class: "field-label" }, fieldLabel(session, f)),
        h("span", { class: "edit-markers cluster" })));
      row.appendChild(h("p", { class: "muted small edit-key" }, h("code", {}, f.key), f.approve ? h("span", { class: "badge badge-warn" }, t("editor.site.needsApproval")) : null));
      const help = fieldHelp(session, f);
      if (help) row.appendChild(h("p", { class: "help" }, help));
      if (f.type === "para") row.appendChild(h("p", { class: "help" }, t("editor.site.formatHint")));
      if (f.vars && f.vars.length) row.appendChild(h("p", { class: "help" }, t("editor.site.placeholders", { vars: f.vars.map((v) => `{{${v}}}`).join(" ") })));
      row.appendChild(ctl.el);
      row.appendChild(errBox);
      const det = h("details", { class: "edit-values" }, h("summary", {}, t("editor.site.values")),
        h("dl", { class: "profile-list" },
          h("dt", {}, t("editor.default")), h("dd", { class: "prewrap" }, valueText(f.default)),
          h("dt", {}, t("editor.site.published")), h("dd", { class: "prewrap" }, pub === undefined || pub === null ? t("editor.site.usesDefault") : valueText(pub))));
      row.appendChild(h("div", { class: "cluster" }, reset, " ", det));
      row._markers = markers;
      markers();
      if (session.current(f.key) !== undefined && session.current(f.key) !== null) validate(session.current(f.key));
    };
    draw();
    list.appendChild(row);
  };
  // Search All Text's "Open in Its Tab" names the key: bring that field into view, ready to type in.
  const bringWanted = () => {
    const wanted = params.get("key");
    if (!wanted) return;
    const row = [...list.querySelectorAll(".edit-field")].find((r) => r.dataset.key === wanted);
    if (!row) return;
    row.classList.add("edit-field-found");
    row.scrollIntoView({ block: "center" });
    const ctl = row.querySelector("input, textarea, select");
    if (ctl) ctl.focus({ preventScroll: true });
  };
  // The Field Names and Help screen holds thousands of names: it is searched, not scrolled.
  // A key named in the address (Search All Text's "Open in Its Tab") starts the search filled.
  // The search runs on the server (editor.metaSearch; the speed fixes, 2 December 2026): this
  // screen's definitions are no longer downloaded — its set measured 2,013,517 bytes — and the
  // server answers the first 100 matches and the count of them all.
  let metaSearch = null;
  if (screen === "meta") {
    const startKey = (params.get("key") || "").replace(/^meta\./, "").replace(/\.(label|help|description)$/, "");
    let asked = 0;
    const drawMeta = async (q) => {
      const mine = ++asked;
      let r;
      try { r = await call("editor.metaSearch", { q }); }
      catch (e) {
        if (mine !== asked) return;
        clear(list);
        const box = h("div", { class: "alert" });
        showError(e, box);
        list.appendChild(box);
        return;
      }
      if (mine !== asked) return;   // a newer search has already answered
      clear(list);
      const hits = r.fields || [];
      if (!hits.length) { list.appendChild(h("p", { class: "muted" }, t("editor.site.metaNone"))); return; }
      if (r.count > 100) list.appendChild(h("p", { class: "help" }, t("editor.site.metaCount", { count: String(r.count) })));
      for (const f of hits) addRow(f);
      setTimeout(bringWanted, 0);
    };
    const input = h("input", { type: "search", id: "meta-q", value: startKey, autocomplete: "off", spellcheck: "false", placeholder: t("editor.site.metaSearch") });
    let timer = null;
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => drawMeta(input.value), 250); });
    metaSearch = h("div", { class: "card card-quiet" },
      h("div", { html: md("editor.site.metaIntro") }),
      h("div", { class: "field" }, h("label", { for: "meta-q" }, t("editor.site.metaSearch")), input));
    drawMeta(startKey);
  } else {
    for (const f of fields) addRow(f);
  }
  // After a publish the session reloads; refresh each field's markers.
  session.on(() => { for (const row of list.querySelectorAll(".edit-field")) if (row._markers) row._markers(); });
  if (params.get("key")) setTimeout(bringWanted, 0);

  // Refresh Now (P S2): for whoever may publish; the server checks again (public.refresh, content.publish).
  // Its parts are placed separately in the card below: the button sits in the card's one button
  // row with the screen's other actions, its note line under that row, and its result under the note.
  let refreshBtn = null, refreshNote = null, refreshOut = null;
  if (session.canPublish) {
    const btn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("editor.refresh"));
    const out = h("div", { "aria-live": "polite" });
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      btn.textContent = t("portal.working");
      try {
        const r = await call("public.refresh");
        out.replaceChildren(notice(r.purged ? t("editor.refresh.done") : t("editor.refresh.notPurged"), r.purged ? "success" : "info"));
      } catch (e) { showError(e, out); }
      finally { btn.disabled = false; btn.textContent = t("editor.refresh"); }
    });
    refreshBtn = btn;
    refreshNote = h("p", { class: "help" }, t("editor.refresh.help"));
    refreshOut = out;
  }

  // The section index: a sticky bar under the header and the Save toolbar (the email editor's .tpl-bar
  // pattern), one entry per section. A jump lands the section's first field under the bar,
  // marked and ready to type in — the same landing Search All Text's ?key= jump gives a field.
  let index = null;
  if (sections.length >= 2 && fields.length >= 8) {
    watchIndex();
    index = h("nav", { class: "site-index", "aria-label": t("editor.site.sections") },
      h("span", { class: "site-index-label" }, t("editor.site.sections")),
      sections.map((s) => {
        const link = h("button", { type: "button", class: "site-index-link", "data-target": s.id }, sectionName(s.seg));
        link.addEventListener("click", () => {
          const row = document.getElementById(s.id);
          if (!row) return;
          for (const r of list.querySelectorAll(".edit-field-found")) r.classList.remove("edit-field-found");
          row.classList.add("edit-field-found");
          row.scrollIntoView({ block: "start" });
          // Land the row under the header and the bar; rows above settle as their pictures
          // load, so measure again on the next frames and correct what moved.
          const land = () => {
            const d = row.getBoundingClientRect().top - (stickyTop() + index.getBoundingClientRect().height + 8);
            if (Math.abs(d) > 1) window.scrollBy(0, d);
          };
          land();
          requestAnimationFrame(land);
          setTimeout(land, 150);
          const ctl = row.querySelector("input, textarea, select");
          if (ctl) ctl.focus({ preventScroll: true });
        });
        return link;
      }));
    setTimeout(() => { placeIndex(); markIndex(); }, 0);
  }

  // The Screen card (the layout fix, 6 December 2026): the picker, then the live-page note with
  // the Open action it belongs to, then ONE button row holding the screen's actions together —
  // Open, Refresh Now, and the two on-page editing doors, in the order they stood — then Refresh
  // Now's note under the row and its result under the note. No text between buttons, no button
  // stranded on a row of its own.
  return h("div", {},
    h("div", { class: "card card-quiet" },
      h("div", { class: "field" }, h("label", { for: "site-screen" }, t("editor.screen")), picker),
      h("p", { class: "help" }, t("editor.site.liveNote")),
      h("p", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: "/", target: "_blank", rel: "noopener" }, t("editor.site.openHome")),
        refreshBtn,
        h("a", { class: "btn btn-secondary btn-small", href: "/?edit=1" }, t("editor.onpage.openHome")),
        h("a", { class: "btn btn-secondary btn-small", href: "/response/?edit=1" }, t("editor.onpage.openResponse"))),
      refreshNote,
      refreshOut),
    metaSearch,
    index,
    fields.length ? list : h("p", { class: "muted" }, t("portal.none")));
}

export { md };
