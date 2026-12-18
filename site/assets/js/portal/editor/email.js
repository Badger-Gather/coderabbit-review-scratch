/* Email template editor: subject, preview text, footer, an optional plain-text override, and the
 * ordered sections. Data sections (the SPILL, responses, resources, feedback…) are placeholders
 * that records fill at send time — an editor can move them or change their headings, never their
 * content, recipients, deadlines or approvals. Previews use fictional sample data only. The practice SPILL
 * email's own words come from the practice library: its scenario is shown here read-only and edited
 * under Practices. */

import { call } from "../../lib/api.js";
import { TEMPLATES, TEMPLATE_KEYS, VARIABLES, LINK_VARS, DATA_BLOCKS, EMAIL_SHARED_LIMITS } from "../../lib/staff-data.js";
import { validateTemplate, effectiveTemplate, sharedText, validateShared } from "../../lib/staff-data.js";
import { LOOKS, LOOK_OPTIONS, LOOK_DEFAULTS, KICKER_MAX, AUDIENCE_LOOK, lookOf, lookSettings, validateLooks } from "/shared/email-looks.mjs";
import { errorText, mdInline } from "../../lib/content.js";
import { h, clear, t, md, field, emailFrame, notice, showError } from "../ui.js";
import { clone, imageControl, stickyStackTop } from "./common.js";

/* A template's name and description are fields (meta.email.*, on the Field Names and Help
 * screen); the editor shows the published wording and falls back to the definition's. */
const tplLabel = (k) => t(`meta.email.${k}.label`) || TEMPLATES[k].label;
const tplDesc = (k) => t(`meta.email.${k}.description`) || TEMPLATES[k].description || "";
const varDesc = (v) => t(`meta.emailvar.${v}.description`) || VARIABLES[v] || "";

const BASE_TYPES = ["heading", "paragraph", "callout", "button", "divider", "image"];

/* ---- finding an email and flipping between them (the owner, 16 October 2026: "I should be able to sort through them a
 * little more easierly and also be able to flip form one to the next instead of having to scroll all the way up") ----
 * A bar stays at the top of the screen while the template scrolls under it: the email before, the list, the email
 * after, and where this one is in it. "Find an Email" narrows and orders that list. The choices last while the portal is
 * open, so flipping keeps the same list. A flip is a quiet move (ui.js › arrive): the page keeps its scroll, and the
 * heading nearest the top of the screen goes back to exactly where it was, so the part in view stays in view. */
const AUDIENCES = ["submitter", "supporter", "trainee", "applicant", "staff"];
const SHOW = ["all", ...AUDIENCES, "edited", "automatic", "approval"];
const ORDERS = ["who", "az", "flow"];
const browse = { q: "", show: "all", order: "who", open: false, anchor: null };

function listedKeys(proposed) {
  const edited = (k) => !!(proposed && proposed.templates && proposed.templates[k]);
  const q = browse.q.trim().toLowerCase();
  const keys = TEMPLATE_KEYS.filter((k) => {
    const x = TEMPLATES[k];
    if (browse.show === "edited" && !edited(k)) return false;
    if (browse.show === "automatic" && !x.automatic) return false;
    if (browse.show === "approval" && x.automatic) return false;
    if (AUDIENCES.includes(browse.show) && x.audience !== browse.show) return false;
    if (!q) return true;
    const subject = (proposed && proposed.templates && proposed.templates[k] && proposed.templates[k].subject) || x.subject || "";
    return [tplLabel(k), tplDesc(k), subject, k.replace(/_/g, " ")].join(" ").toLowerCase().includes(q);
  });
  if (browse.order === "az") keys.sort((a, b) => tplLabel(a).localeCompare(tplLabel(b)));
  if (browse.order === "who") keys.sort((a, b) => AUDIENCES.indexOf(TEMPLATES[a].audience) - AUDIENCES.indexOf(TEMPLATES[b].audience));
  return { keys, edited };
}

/* The headings a flip keeps in view, and how far down the sticky stack and bar reach. */
const ANCHORS = ["tpl-fields-h", "tpl-scenario-h", "tpl-blocks-h", "tpl-checks-h", "tpl-vars-h", "tpl-test-h", "tpl-preview-h"];
/* The bar sits just under the sticky stack above it — the portal's header and the editor's Save
 * toolbar (editor/common.js › stickyStackTop, which measures both, since each height changes). */
const stickyTop = stickyStackTop;
/* The bar sits just under that stack. */
let placing = null;
function placeBar() {
  if (!placing) { placing = () => placeBar(); window.addEventListener("resize", placing); }
  const b = document.querySelector(".tpl-bar");
  if (b) b.style.setProperty("--tpl-top", `${Math.round(stickyTop())}px`);
}
/* The heading nearest the top of the screen, and how far down the screen it is. */
function anchorInView(bar) {
  if (window.scrollY < 40) return null;
  const line = stickyTop() + bar.getBoundingClientRect().height + 48;
  let best = null;
  for (const id of ANCHORS) {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top <= line && (!best || el.getBoundingClientRect().top > best.getBoundingClientRect().top)) best = el;
  }
  return best ? { id: best.id, top: best.getBoundingClientRect().top } : null;
}

function workingCopy(key, proposedEmail) {
  const tpl = effectiveTemplate(key, proposedEmail);
  return { subject: tpl.subject || "", preheader: tpl.preheader || "", blocks: clone(tpl.blocks || []), footer: tpl.footer || "", textOverride: tpl.textOverride || "",
    ...(tpl.look ? { look: tpl.look } : {}) };
}

function newBlock(type, key) {
  const def = (TEMPLATES[key].blocks || []).find((b) => b.type === type);
  if (def) return clone(def);
  switch (type) {
    case "heading": return { type, text: "" };
    case "paragraph": return { type, text: "" };
    case "callout": return { type, tone: "info", text: "" };
    case "button": {
      const link = LINK_VARS.find((v) => TEMPLATES[key].variables.includes(v));
      return { type, label: "", href: link ? `{{${link}}}` : "https://" };
    }
    case "image": return { type, src: "/assets/img/logo-512.png", alt: "", width: 240 };
    default: return { type };
  }
}

export async function renderEmailEditor(session, params, navigate, ctx) {
  const key = TEMPLATE_KEYS.includes(params.get("template")) ? params.get("template") : TEMPLATE_KEYS[0];
  const base = TEMPLATES[key];
  const draftKey = `templates.${key}`;
  let working = workingCopy(key, session.proposed());
  const allowedLinks = LINK_VARS.filter((v) => base.variables.includes(v));
  const allowedData = [...new Set([...base.blocks.filter((b) => DATA_BLOCKS.includes(b.type)).map((b) => b.type), ...base.requiredBlocks])];
  let lastFocused = null;
  let assets = [];
  // The practice SPILL email: its introduction and scenario are the practice library's, shown beside
  // it read-only (edited under Practices). scenarioDraft carries the offered scenario's published
  // words, so the preview shows the email as a new send would read.
  const scenarioHere = key === "practice_assignment" && ctx.can("practice.library");
  let scenarioDraft = null;
  try { assets = ((await call("editor.assets")).assets) || []; } catch { assets = []; }

  const track = (el) => { el.addEventListener("focus", () => { lastFocused = el; }); return el; };
  const commit = () => { session.set(draftKey, clone(working)); drawChecks(); schedulePreview(); };

  /* ---- the bar: previous, the list, next (see the top of this file) ---- */
  const bar = h("nav", { class: "tpl-bar", "aria-label": t("editor.email.browse.barLabel") });
  const go = (k) => {
    if (!k || k === key) return;
    browse.anchor = anchorInView(bar);
    navigate(`/content?tab=email&template=${k}`);
  };
  const audienceOf = (k) => t(`editor.email.browse.show.${TEMPLATES[k].audience}`);
  function drawBar() {
    const { keys } = listedKeys(session.proposed());
    const at = keys.indexOf(key);
    const prevKey = at > 0 ? keys[at - 1] : at === -1 ? keys[keys.length - 1] : null;
    const nextKey = at >= 0 && at < keys.length - 1 ? keys[at + 1] : at === -1 ? keys[0] : null;
    const options = (ks) => ks.map((k) => h("option", { value: k, selected: k === key }, tplLabel(k)));
    const shown = at === -1 ? [key, ...keys] : keys;
    const picker = h("select", { id: "tpl-key" }, browse.order === "who"
      ? AUDIENCES.filter((a) => shown.some((k) => TEMPLATES[k].audience === a))
        .map((a) => h("optgroup", { label: t(`editor.email.browse.show.${a}`) }, options(shown.filter((k) => TEMPLATES[k].audience === a))))
      : options(shown));
    picker.addEventListener("change", () => go(picker.value));
    const step = (k, dir) => {
      const b = h("button", { type: "button", class: `btn btn-secondary btn-small tpl-step tpl-${dir}`, disabled: !k, "data-focus-key": `tpl-${dir}`, "data-tooling": k ? "" : null,
        "aria-label": k ? t(`editor.email.browse.${dir}Email`, { name: tplLabel(k) }) : t(`editor.email.browse.${dir}`) },
        dir === "previous" ? "← " : "", t(`editor.email.browse.${dir}`), dir === "next" ? " →" : "");
      if (k) { b.title = tplLabel(k); b.addEventListener("click", () => go(k)); }
      return b;
    };
    bar.replaceChildren(step(prevKey, "previous"),
      h("label", { class: "visually-hidden", for: "tpl-key" }, t("editor.email.template")), picker,
      h("span", { class: "tpl-pos muted small", "aria-live": "polite" }, at >= 0 ? t("editor.email.browse.position", { n: String(at + 1), count: String(keys.length) }) : t("editor.email.browse.notListed")),
      step(nextKey, "next"));
  }

  /* ---- the list: search, show, order ---- */
  const listEl = h("div", { class: "tpl-list-wrap" });
  const countEl = h("p", { class: "muted small", "aria-live": "polite" });
  function drawList() {
    const { keys, edited } = listedKeys(session.proposed());
    countEl.textContent = t("editor.email.browse.count", { n: String(keys.length), count: String(TEMPLATE_KEYS.length) });
    const item = (k) => {
      const x = TEMPLATES[k];
      const a = h("a", { href: `#/content?tab=email&template=${k}`, class: "tpl-item", "aria-current": k === key ? "page" : undefined },
        h("span", { class: "tpl-item-name", "data-tooling": "" }, tplLabel(k)),
        h("span", { class: "tpl-item-tags" },
          browse.order === "who" ? null : h("span", { class: "badge" }, audienceOf(k)),
          h("span", { class: `badge ${x.automatic ? "badge-primary" : "badge-accent"}` }, t(x.automatic ? "editor.email.browse.automatic" : "editor.email.browse.approval")),
          edited(k) ? h("span", { class: "badge badge-warn" }, t("editor.email.browse.edited")) : null));
      a.addEventListener("click", (e) => { e.preventDefault(); go(k); });
      return h("li", {}, a);
    };
    if (!keys.length) { listEl.replaceChildren(h("p", { class: "muted" }, t("editor.email.browse.none"))); return; }
    listEl.replaceChildren(...(browse.order === "who"
      ? AUDIENCES.filter((a) => keys.some((k) => TEMPLATES[k].audience === a)).map((a) => h("section", { class: "tpl-group" },
        h("h3", {}, t(`editor.email.browse.show.${a}`)), h("ul", { class: "tpl-list" }, keys.filter((k) => TEMPLATES[k].audience === a).map(item))))
      : [h("ul", { class: "tpl-list" }, keys.map(item))]));
  }
  const findBox = h("input", { type: "search", id: "tpl-find", value: browse.q, placeholder: t("editor.email.browse.findHelp"), autocomplete: "off" });
  findBox.addEventListener("input", () => { browse.q = findBox.value; drawList(); drawBar(); });
  const showSel = h("select", { id: "tpl-show" }, SHOW.map((x) => h("option", { value: x, selected: x === browse.show }, t(`editor.email.browse.show.${x}`))));
  showSel.addEventListener("change", () => { browse.show = showSel.value; drawList(); drawBar(); });
  const orderSel = h("select", { id: "tpl-order" }, ORDERS.map((x) => h("option", { value: x, selected: x === browse.order }, t(`editor.email.browse.order.${x}`))));
  orderSel.addEventListener("change", () => { browse.order = orderSel.value; drawList(); drawBar(); });
  const finder = h("details", { class: "card card-quiet tpl-browse", open: browse.open },
    h("summary", {}, t("editor.email.browse.heading", { count: String(TEMPLATE_KEYS.length) })),
    h("div", { class: "cluster tpl-filters" },
      field("tpl-find", t("editor.email.browse.find"), findBox), " ",
      field("tpl-show", t("editor.email.browse.show"), showSel), " ",
      field("tpl-order", t("editor.email.browse.order"), orderSel)),
    countEl, listEl);
  finder.addEventListener("toggle", () => { browse.open = finder.open; });
  drawBar();
  drawList();

  // After a flip page() has kept the scroll; this email's text above the screen may be longer or shorter than the last
  // one's, so the heading that was in view is put back exactly where it was on the screen.
  const keep = browse.anchor;
  browse.anchor = null;
  document.addEventListener("spill:page", () => {
    placeBar();
    const el = keep && document.getElementById(keep.id);
    const moved = el ? el.getBoundingClientRect().top - keep.top : 0;
    if (Math.abs(moved) > 1) window.scrollTo({ top: Math.max(0, window.scrollY + moved), behavior: "instant" });
  }, { once: true });

  const about = h("div", { class: "tpl-about" },
    h("p", { class: "tpl-about-name", "data-tooling": "" }, h("strong", {}, tplLabel(key))),
    h("p", { "data-tooling": "" }, tplDesc(key)),
    h("div", { class: "cluster" },
      h("span", { class: "badge", html: mdInline("editor.email.audience", { audience: t(`editor.email.audience.${base.audience}`) }) }), " ",
      h("span", { class: `badge ${base.automatic ? "badge-primary" : "badge-accent"}` }, base.automatic ? t("editor.email.automatic") : t("editor.email.approval"))));

  /* ---- every email: the label before the email's ID, and the logo's description ---- */
  const shared = sharedText(session.proposed());
  const sharedProblems = h("div", { "aria-live": "polite" });
  const sharedInputs = Object.fromEntries(Object.keys(EMAIL_SHARED_LIMITS).map((k) => {
    const el = h("input", { type: "text", id: `shared-${k}`, value: shared[k], maxlength: EMAIL_SHARED_LIMITS[k] });
    el.addEventListener("input", () => {
      const next = Object.fromEntries(Object.entries(sharedInputs).map(([kk, x]) => [kk, x.value]));
      const probs = validateShared(next);
      sharedProblems.replaceChildren(...(probs.length ? [h("p", { class: "alert alert-error", role: "alert" }, probs.map((p) => p.message || p.detail).join(" "))] : []));
      if (!probs.length) { session.set("shared", next); schedulePreview(); }
    });
    return [k, el];
  }));
  const everyEmail = h("details", { class: "card card-quiet" },
    h("summary", {}, t("editor.email.shared.heading")),
    h("p", { class: "help" }, t("editor.email.shared.help")),
    field("shared-idLabel", t("editor.email.shared.idLabel"), sharedInputs.idLabel, t("editor.email.shared.idLabelHelp")),
    field("shared-logoAlt", t("editor.email.shared.logoAlt"), sharedInputs.logoAlt),
    sharedProblems);

  /* ---- the format (the owner, 16 October 2026: "I also want 5 different types of formating for the emails, let me
   * toggle betweenn all of them … I also want greater customizable of the different stylized template formatting") ----
   * Five tiles, one per format (email-looks.mjs), the usual one for this email's audience marked. Picking one changes
   * this email only (its template's look). Under them, the chosen format's options, which change every email drawn in
   * it (the email scope's looks); the fold says how many emails that is. */
  const looks = () => clone(session.proposed().looks || {});
  const usual = AUDIENCE_LOOK[base.audience] || "letter";
  const lookName = (id) => t(`editor.email.look.${id}.name`);
  const lookTiles = new Map();
  const lookPanel = h("div", { class: "tpl-look" });
  const lookProblems = h("div", { "aria-live": "polite" });
  const tileClass = (id, chosen) => {
    const L = lookSettings(id, looks());
    return `look-tile look-band-${L.band}${chosen ? " is-chosen" : ""}`;
  };
  function drawLook({ focus = "" } = {}) {
    const current = lookOf({ ...working, audience: base.audience });
    lookTiles.clear();
    const tiles = h("fieldset", { class: "look-tiles" },
      h("legend", { class: "field-label" }, t("editor.email.look.heading")),
      LOOKS.map((id) => {
        const input = h("input", { type: "radio", name: "tpl-look", id: `look-${id}`, value: id, checked: id === current });
        input.addEventListener("change", () => {
          if (!input.checked) return;
          if (id === (base.look || usual)) delete working.look; else working.look = id;
          commit();
          drawLook({ focus: `look-${id}` });
        });
        const tile = h("label", { class: tileClass(id, id === current), for: `look-${id}` }, input,
          h("span", { class: "look-swatch", "aria-hidden": "true", "data-tooling": "" }, h("span", { "data-data": "" }, "Aa")),
          h("span", { class: "look-words" }, h("strong", {}, lookName(id)), h("span", { class: "small" }, t(`editor.email.look.${id}.for`))),
          id === usual ? h("span", { class: "badge look-usual" }, t("editor.email.look.usual")) : null);
        lookTiles.set(id, tile);
        return tile;
      }));
    lookPanel.replaceChildren(tiles, lookOptions(current), lookProblems);
    if (focus) document.getElementById(focus)?.focus();
  }
  function lookOptions(id) {
    const proposed = session.proposed();
    const count = TEMPLATE_KEYS.filter((k) => lookOf(k === key ? { ...working, audience: base.audience } : effectiveTemplate(k, proposed)) === id).length;
    const L = lookSettings(id, looks());
    const change = (k, v) => {
      const all = looks();
      const mine = { ...(all[id] || {}), [k]: v };
      if (v === LOOK_DEFAULTS[id][k]) delete mine[k];
      if (Object.keys(mine).length) all[id] = mine; else delete all[id];
      const probs = validateLooks(all);
      lookProblems.replaceChildren(...(probs.length ? [h("p", { class: "alert alert-error", role: "alert" }, probs.map((p) => p.message || p.detail).join(" "))] : []));
      if (probs.length) return;
      session.set("looks", Object.keys(all).length ? all : null);
      for (const [x, tile] of lookTiles) tile.className = tileClass(x, x === id);
      reset.hidden = !all[id];
      schedulePreview();
    };
    const selects = Object.entries(LOOK_OPTIONS).map(([k, choices]) => {
      const sel = h("select", { id: `look-opt-${k}` }, choices.map((v) => h("option", { value: v, selected: L[k] === v }, t(`editor.email.look.${k}.${v}`))));
      sel.addEventListener("change", () => change(k, sel.value));
      return field(`look-opt-${k}`, t(`editor.email.look.opt.${k}`), sel);
    });
    const kicker = h("input", { type: "text", id: "look-opt-kicker", value: L.kicker, maxlength: KICKER_MAX });
    kicker.addEventListener("input", () => change("kicker", kicker.value));
    const reset = h("button", { type: "button", class: "btn btn-link" }, t("editor.email.look.reset", { name: lookName(id) }));
    reset.hidden = !looks()[id];
    reset.addEventListener("click", () => {
      const all = looks();
      delete all[id];
      session.set("looks", Object.keys(all).length ? all : null);
      lookProblems.replaceChildren();
      drawLook({ focus: "look-opt-band" });
      schedulePreview();
    });
    return h("details", { class: "look-options" },
      h("summary", {}, t("editor.email.look.customise", { name: lookName(id) })),
      h("p", { class: "help" }, count === 1 ? t("editor.email.look.helpOne", { name: lookName(id) }) : t("editor.email.look.help", { name: lookName(id), n: String(count) })),
      h("div", { class: "look-grid" }, selects, field("look-opt-kicker", t("editor.email.look.opt.kicker"), kicker, t("editor.email.look.kickerHelp", { n: String(KICKER_MAX) }))),
      h("div", { class: "btn-row" }, reset));
  }

  /* ---- checks ---- */
  const checks = h("div", { class: "tpl-checks", "aria-live": "polite" });
  function drawChecks() {
    clear(checks);
    const probs = validateTemplate(key, { ...working });
    const usedTypes = new Set(working.blocks.map((b) => b.type));
    /* Only the data sections are checked as required. A template's variables are optional
       (17 November 2026): the picker below lists the ones that can be added, and removing one -
       the SPILL ID included - is never shown as a problem. */
    const items = base.requiredBlocks.map((b) => ({ label: t(`editor.email.block.${b}`), ok: usedTypes.has(b) }));
    if (items.length) checks.appendChild(h("p", { class: "field-label" }, t("editor.email.required", { vars: "" })));
    checks.appendChild(items.length ? h("ul", { class: "check-list" }, items.map((i) => h("li", { class: i.ok ? "ok" : "missing", "data-tooling": "" }, h("span", { class: `badge ${i.ok ? "badge-ok" : "badge-danger"}` }, i.ok ? "✓" : "✗"), " ", i.label))) : h("p", { class: "muted small" }, t("editor.email.noneRequired")));
    checks.appendChild(probs.length
      ? h("div", { class: "alert alert-error", role: "alert" }, h("p", {}, t("editor.msg.problems", { count: String(probs.length) })),
        h("ul", {}, probs.map((p) => h("li", {}, p.message || `${errorText(p.code)} — ${p.detail}`))))
      : h("p", { class: "alert alert-success" }, t("editor.email.ok")));
  }

  /* ---- top-level fields ---- */
  const subject = track(h("input", { type: "text", id: "tpl-subject", value: working.subject, maxlength: 160 }));
  subject.addEventListener("input", () => { working.subject = subject.value; commit(); });
  const preheader = track(h("input", { type: "text", id: "tpl-preheader", value: working.preheader, maxlength: 200 }));
  preheader.addEventListener("input", () => { working.preheader = preheader.value; commit(); });
  const footer = track(h("input", { type: "text", id: "tpl-footer", value: working.footer, maxlength: 300 }));
  footer.addEventListener("input", () => { working.footer = footer.value; commit(); });
  const textOverride = track(h("textarea", { id: "tpl-text", rows: 5 }, working.textOverride));
  textOverride.addEventListener("input", () => { working.textOverride = textOverride.value; commit(); });

  /* ---- variable picker ---- */
  const varList = h("div", { class: "var-picker", "data-tooling": "" },
    h("p", { class: "help" }, t("editor.email.insertInto")),
    h("ul", {}, base.variables.map((v) => {
      const b = h("button", { type: "button", class: "btn btn-secondary btn-small", title: varDesc(v) || v }, `{{${v}}}`);
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => {
        const el = lastFocused;
        if (!el || !document.body.contains(el)) { subject.focus(); return; }
        const s = el.selectionStart ?? el.value.length, e2 = el.selectionEnd ?? el.value.length;
        el.value = el.value.slice(0, s) + `{{${v}}}` + el.value.slice(e2);
        el.focus();
        el.setSelectionRange(s + v.length + 4, s + v.length + 4);
        el.dispatchEvent(new Event("input"));
      });
      return h("li", {}, b, " ", h("span", { class: "muted small" }, varDesc(v)));
    })));

  /* ---- sections ---- */
  const blocksEl = h("ol", { class: "block-list" });
  function drawBlocks() {
    clear(blocksEl);
    working.blocks.forEach((b, i) => {
      const id = `blk-${i}`;
      const fs = h("fieldset", { class: `block-item ${DATA_BLOCKS.includes(b.type) ? "block-data" : ""}` },
        h("legend", {}, t("editor.email.sectionN", { n: String(i + 1), type: t(`editor.email.block.${b.type}`) })));
      const text = (prop, label, multi = false) => {
        const el = track(h(multi ? "textarea" : "input", multi ? { id: `${id}-${prop}`, rows: 4 } : { type: "text", id: `${id}-${prop}`, value: b[prop] || "" }, multi ? (b[prop] || "") : null));
        el.addEventListener("input", () => { b[prop] = el.value; commit(); });
        fs.appendChild(field(`${id}-${prop}`, label, el));
      };
      if (DATA_BLOCKS.includes(b.type)) {
        fs.appendChild(h("p", { class: "help" }, scenarioHere && ["intro", "message"].includes(b.type) ? t("editor.email.scenario.sectionNote") : t("editor.email.dataNote")));
        if (base.requiredBlocks.includes(b.type)) fs.appendChild(h("p", { class: "badge badge-warn" }, t("editor.email.lockedRequired")));
      }
      switch (b.type) {
        case "heading": text("text", t("editor.email.field.text")); break;
        case "paragraph": text("text", t("editor.email.field.text"), true); break;
        case "callout": {
          text("text", t("editor.email.field.text"), true);
          const tone = h("select", { id: `${id}-tone` }, ["info", "alert"].map((x) => h("option", { value: x, selected: (b.tone || "info") === x }, t(`editor.email.tone.${x}`))));
          tone.addEventListener("change", () => { b.tone = tone.value; commit(); });
          fs.appendChild(field(`${id}-tone`, t("editor.email.field.tone"), tone));
          break;
        }
        case "button": {
          text("label", t("editor.email.field.label"));
          const isVar = /^\{\{\s*[a-z_]+\s*\}\}$/.test(b.href || "");
          const sel = h("select", { id: `${id}-href` }, [...allowedLinks.map((v) => h("option", { value: `{{${v}}}`, selected: (b.href || "").replace(/\s/g, "") === `{{${v}}}` }, `${varDesc(v) || v}`)),
            h("option", { value: "custom", selected: !isVar }, t("editor.email.customLink"))]);
          const custom = h("input", { type: "url", id: `${id}-custom`, value: isVar ? "https://" : (b.href || ""), placeholder: "https://" });
          const customRow = field(`${id}-custom`, t("editor.email.customLinkLabel"), custom);
          customRow.hidden = isVar;
          sel.addEventListener("change", () => { if (sel.value === "custom") { customRow.hidden = false; b.href = custom.value; } else { customRow.hidden = true; b.href = sel.value; } commit(); });
          custom.addEventListener("input", () => { b.href = custom.value; commit(); });
          fs.appendChild(field(`${id}-href`, t("editor.email.field.href"), sel));
          fs.appendChild(customRow);
          break;
        }
        case "image": {
          fs.appendChild(imageControl(`${id}-img`, { src: b.src, alt: b.alt }, (v) => { b.src = v.src; b.alt = v.alt; commit(); }, { assets }));
          const w = h("input", { type: "number", id: `${id}-width`, value: b.width || 240, min: 40, max: 560 });
          w.addEventListener("change", () => { b.width = Math.max(40, Math.min(560, Number(w.value) || 240)); commit(); });
          fs.appendChild(field(`${id}-width`, t("editor.email.field.width"), w));
          break;
        }
        case "message": case "feedback": text("heading", t("editor.email.field.heading")); break;
        case "responses": text("label", t("editor.email.field.responseLabel")); break;
        case "resources": text("heading", t("editor.email.field.heading")); text("linkLabel", t("editor.email.field.linkLabel")); break;
        default: break;
      }
      const up = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === 0 }, t("editor.list.up"));
      const down = h("button", { type: "button", class: "btn btn-secondary btn-small", disabled: i === working.blocks.length - 1 }, t("editor.list.down"));
      const rm = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.list.remove"));
      up.addEventListener("click", () => { [working.blocks[i - 1], working.blocks[i]] = [working.blocks[i], working.blocks[i - 1]]; drawBlocks(); commit(); });
      down.addEventListener("click", () => { [working.blocks[i + 1], working.blocks[i]] = [working.blocks[i], working.blocks[i + 1]]; drawBlocks(); commit(); });
      rm.addEventListener("click", () => { working.blocks.splice(i, 1); drawBlocks(); commit(); });
      fs.appendChild(h("div", { class: "btn-row" }, up, down, rm));
      blocksEl.appendChild(h("li", {}, fs));
    });
  }
  const addSel = h("select", { id: "tpl-add" });
  const drawAdd = () => {
    clear(addSel);
    const present = new Set(working.blocks.map((b) => b.type));
    for (const ty of [...BASE_TYPES, ...allowedData.filter((d) => !present.has(d))]) addSel.appendChild(h("option", { value: ty }, t(`editor.email.block.${ty}`)));
  };
  const addBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("editor.email.addBlock"));
  addBtn.addEventListener("click", () => { working.blocks.push(newBlock(addSel.value, key)); drawBlocks(); drawAdd(); commit(); });

  /* ---- preview ---- */
  const previewBox = h("div", { class: "email-preview", "data-keep": "" });   // keeps its height while it loads (portal-admin.css), so a flip can land on it
  let mode = "desktop";
  let timer = null;
  const schedulePreview = () => { clearTimeout(timer); timer = setTimeout(refreshPreview, 900); };
  async function refreshPreview() {
    try {
      const proposed = session.proposed();
      const r = await call("editor.previewEmail", { templateKey: key, template: clone(working), shared: sharedText(proposed), looks: proposed.looks || undefined, scenario: scenarioDraft || undefined });
      clear(previewBox);
      // A switch between two views, not an action: drawn as one.
      const dBtn = h("button", { type: "button", class: "segmented-btn", "aria-pressed": String(mode === "desktop") }, t("editor.preview.desktop"));
      const mBtn = h("button", { type: "button", class: "segmented-btn", "aria-pressed": String(mode === "mobile") }, t("editor.preview.mobile"));
      dBtn.addEventListener("click", () => { mode = "desktop"; refreshPreview(); });
      mBtn.addEventListener("click", () => { mode = "mobile"; refreshPreview(); });
      previewBox.appendChild(h("div", { class: "segmented segmented-v1 preview-mode" }, dBtn, mBtn));
      previewBox.appendChild(h("p", {}, h("strong", {}, t("editor.email.subject")), ": ", r.email.subject));
      previewBox.appendChild(h("div", { class: `email-frame-wrap ${mode}` }, emailFrame(r.email.html, { title: t("editor.email.previewTitle"), width: mode === "desktop" ? "640px" : "390px", height: 720 })));
      previewBox.appendChild(h("details", {}, h("summary", {}, t("editor.email.text")), h("pre", { class: "prewrap email-text" }, r.email.text)));
    } catch (e) { showError(e, previewBox); }
  }

  /* ---- test send ---- */
  const testBox = h("div", { "aria-live": "polite" });
  let recipients = null;
  try { recipients = (await call("editor.testRecipients")).recipients; } catch { recipients = null; }
  const recipientCtl = recipients && recipients.length
    ? h("select", { id: "test-recipient" }, recipients.map((r) => h("option", { value: r.key }, `${r.label || r.key} (${r.key})`)))
    : h("input", { type: "text", id: "test-recipient", autocomplete: "off" });
  const testBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("editor.email.testSend"));
  testBtn.addEventListener("click", async () => {
    testBtn.disabled = true;
    testBtn.textContent = t("portal.sending");
    try {
      // A test send carries the wording on this page, sent with the call (as the preview takes
      // it): nothing is filed anywhere first — there is no draft (21 November 2026).
      const proposed = session.proposed();
      const r = await call("editor.testSend", { templateKey: key, recipientKey: recipientCtl.value.trim(), template: clone(working), shared: sharedText(proposed), looks: proposed.looks || undefined });
      testBox.replaceChildren(notice(t("editor.email.testDone", { id: r.messageId, mode: t(`ops.mail.mode.${r.mode.effective}`) })));
    } catch (e) { showError(e, testBox); }
    finally { testBtn.disabled = false; testBtn.textContent = t("editor.email.testSend"); }
  });

  const resetBtn = h("button", { type: "button", class: "btn btn-link" }, t("editor.email.resetTemplate"));
  resetBtn.addEventListener("click", () => {
    session.set(draftKey, null);
    working = workingCopy(key, session.proposed());
    navigate(`/content?tab=email&template=${key}&r=${Date.now()}`);
  });

  /* ---- the practice scenario (practice SPILL email only): a read-only summary. Scenarios are
   * edited under Practices, the one editing surface (combine, 3 December 2026). ---- */
  async function scenarioPanel() {
    const status = h("div", { "aria-live": "polite" });
    let rows = [];
    try { rows = (await call("library.list")).scenarios || []; } catch (e) { showError(e, status); }
    const latest = [];
    for (const r of rows) if (!latest.some((x) => x.id === r.id)) latest.push(r);   // each scenario's newest version comes first
    const offered = latest.filter((r) => r.active);
    // The preview shows the email as a new send would read: the first offered scenario's published words.
    scenarioDraft = offered[0] ? { intro: offered[0].intro, body: offered[0].body } : null;
    // One box per scenario: its name and version at the head, then the words in the order the
    // email itself carries them — the assignment introduction (the template's intro block),
    // then the scenario (its message block). The card's one action is a button, the treatment
    // every other card that sends you elsewhere to make a change uses (the wizard cards' Start
    // buttons); a text-styled link here read as plain text (the owner, 3 December 2026).
    const summary = offered.map((sc) => h("section", { class: "scenario-summary" },
      h("h3", {}, sc.title, " ", h("span", { class: "badge" }, t("editor.history.version", { n: String(sc.version) }))),
      h("p", { class: "field-label" }, t("editor.practice.intro")),
      h("div", { class: "message-box" }, sc.intro),
      h("p", { class: "field-label" }, t("editor.practice.body")),
      h("div", { class: "message-box" }, sc.body)));
    return h("section", { class: "card", "aria-labelledby": "tpl-scenario-h" },
      h("h2", { id: "tpl-scenario-h" }, t("editor.email.scenario.heading")),
      h("div", { class: "help", html: md("editor.email.scenario.help") }),
      offered.length ? null : h("div", { class: "alert alert-info", html: md("editor.email.scenario.none") }),
      ...summary,
      h("div", { class: "btn-row" }, h("a", { class: "btn btn-secondary btn-small", href: "#/content?tab=practice" }, t("editor.email.scenario.editLink"))),
      status);
  }
  const scenarioCard = scenarioHere ? await scenarioPanel() : null;

  drawBlocks();
  drawAdd();
  drawChecks();
  drawLook();
  refreshPreview();

  // The Test Send help line sits under the field-and-button row, not inside the field: inside
  // the field its height set the row's line and pushed the button down to the field's foot.
  const testHelp = recipients && recipients.length ? null : h("span", { class: "help", id: "test-recipient-help" }, t("editor.email.testKeyHelp"));
  if (testHelp) recipientCtl.setAttribute("aria-describedby", "test-recipient-help");

  /* ---- saved one-offs: wording saved from the send preview for this template, stored in
   * the email content with the templates (the combine, 3 December 2026: Email Templates is
   * the one place saved email wording lives). Rows are built once from the published list;
   * an edit commits on change, so typing never loses its place, and every change rides
   * this page's Publish like the template's own wording. ---- */
  const oneoffRows = [];
  const oneoffList = h("div", {});
  const oneoffNone = h("p", { class: "muted" }, t("editor.email.oneoffsNone"));
  const commitOneoffs = () => {
    session.set(`oneoffs.${key}`, oneoffRows.map((r) => ({ id: r.id, name: r.nameIn.value, kind: r.kind,
      subject: r.subjectIn.value, body: r.bodyIn.value, createdAt: r.createdAt, updatedAt: r.updatedAt })));
  };
  const addOneoffRow = (o) => {
    const r = { id: o.id, kind: o.kind || "", createdAt: o.createdAt || null, updatedAt: o.updatedAt || null };
    r.nameIn = h("input", { type: "text", id: `oneoff-${o.id}-name`, value: o.name || "", maxlength: 80, autocomplete: "off" });
    r.subjectIn = h("input", { type: "text", id: `oneoff-${o.id}-subject`, value: o.subject || "", maxlength: 300, autocomplete: "off" });
    r.bodyIn = h("textarea", { id: `oneoff-${o.id}-body`, rows: 6, maxlength: 20000 }, o.body || "");
    for (const el of [r.nameIn, r.subjectIn, r.bodyIn]) el.addEventListener("change", () => { r.updatedAt = new Date().toISOString(); commitOneoffs(); });
    const del = h("button", { type: "button", class: "btn btn-danger btn-small" }, t("editor.email.oneoffDelete"));
    del.addEventListener("click", () => {
      const at = oneoffRows.indexOf(r);
      if (at >= 0) oneoffRows.splice(at, 1);
      r.el.remove();
      commitOneoffs();
      if (!oneoffRows.length) oneoffList.appendChild(oneoffNone);
    });
    r.el = h("div", { class: "oneoff-row" },
      field(`oneoff-${o.id}-name`, t("editor.email.oneoffName"), r.nameIn),
      field(`oneoff-${o.id}-subject`, t("editor.email.subject"), r.subjectIn),
      field(`oneoff-${o.id}-body`, t("editor.email.oneoffBody"), r.bodyIn),
      h("div", { class: "btn-row" }, del));
    oneoffRows.push(r);
    oneoffList.appendChild(r.el);
  };
  for (const o of (session.proposed().oneoffs || {})[key] || []) addOneoffRow(o);
  if (!oneoffRows.length) oneoffList.appendChild(oneoffNone);
  const oneoffsCard = h("section", { class: "card", "aria-labelledby": "tpl-oneoffs-h" },
    h("h2", { id: "tpl-oneoffs-h" }, t("editor.email.oneoffs")),
    h("p", { class: "help" }, t("editor.email.oneoffsHelp")),
    oneoffList);

  // The preview first, with the format beside it (the owner, 16 October 2026: "in email tempaltes the: PREVIEW WITH
  // FICTIONAL SAMPLE DATA, should be at the very top"), so a change of format shows where it is made.
  return h("div", { class: "tpl-editor" },
    bar,
    finder,
    h("section", { class: "card tpl-top", "aria-labelledby": "tpl-preview-h" },
      h("h2", { id: "tpl-preview-h" }, t("editor.email.previewHeading")),
      h("div", { class: "tpl-top-grid" }, h("div", { class: "tpl-top-side" }, about, lookPanel), previewBox)),
    everyEmail,
    h("div", { class: "split admin-split" },
      h("div", {},
        h("section", { class: "card", "aria-labelledby": "tpl-fields-h" }, h("h2", { id: "tpl-fields-h" }, t("editor.email.fieldsHeading")),
          field("tpl-subject", t("editor.email.subject"), subject),
          field("tpl-preheader", t("editor.email.preheader"), preheader),
          field("tpl-footer", t("editor.email.footer"), footer),
          field("tpl-text", t("editor.email.textOverride"), textOverride, t("editor.email.textAuto")),
          h("div", { class: "btn-row" }, resetBtn)),
        scenarioCard,
        h("section", { class: "card", "aria-labelledby": "tpl-blocks-h" }, h("h2", { id: "tpl-blocks-h" }, t("editor.email.blocks")),
          blocksEl,
          h("div", { class: "cluster" }, field("tpl-add", t("editor.email.blockType"), addSel), " ", addBtn))),
      h("div", { class: "email-side" },
        h("section", { class: "card", "aria-labelledby": "tpl-checks-h" }, h("h2", { id: "tpl-checks-h" }, t("editor.email.checksHeading")), checks),
        h("section", { class: "card", "aria-labelledby": "tpl-vars-h" }, h("h2", { id: "tpl-vars-h" }, t("editor.email.variables")), varList),
        ctx.can("content.test_send") ? h("section", { class: "card", "aria-labelledby": "tpl-test-h" }, h("h2", { id: "tpl-test-h" }, t("editor.email.testSend")),
          h("div", { class: "cluster test-send-row" }, field("test-recipient", t("editor.email.testTo"), recipientCtl), " ", testBtn),
          testHelp, testBox) : null,
        oneoffsCard)));
}

export { md };
