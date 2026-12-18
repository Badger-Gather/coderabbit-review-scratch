/* Tools › Announcements, at the top of the page (announcements.js): the banners and pop-ups on the website and in the portal
 * (site/shared/announcements.mjs says what they are). One card each, saying where and when it shows and whether it is
 * showing now; Preview draws it exactly as visitors see it. Every change saves the whole list at once, against the
 * version it was loaded at, so two people editing can't overwrite each other. The server checks the list again. */

import { call } from "../lib/api.js";
import { h, t, section, notice, cornerNote, showError, confirmDialog, field, openDialog, closeDialog } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { toHtml } from "/shared/markup.mjs";
import { ANN_MAX, ANN_STYLES, ANN_WHERE, ANN_WHEN, ANN_LOOKS, ANN_WHO, ANN_LIMITS, DEFAULT_ANNOUNCEMENTS, annRefusals } from "/shared/announcements.mjs";
import { openAnnouncement, previewBanner } from "../lib/announcements.js";

const copy = (list) => JSON.parse(JSON.stringify(list));
const showsNow = (a, onBreak) => a.on && (a.when === "always" || (a.when === "break") === onBreak);

export async function announcementsSection() {
  const state = await call("ops.announcements");
  const body = h("div", { class: "stack" });
  const out = h("div", { "aria-live": "polite" });
  // No fold at all: this editor is the only thing on its tab, so there is nothing for a fold to
  // make room for (the owner, 6 December 2026 — the preview first sat it open; he then ruled it
  // does not need to be collapsible, superseding his 21 November 2026 ruling that folded it with
  // the rest of Operations settings). Its address (?set=announcements, the setting's own key)
  // is what a link about announcements carries: portal search's result for the setting, and the
  // Announcements page's own settings link.
  const sec = section(t("ops.ann.heading"), h("p", { class: "help" }, t("ops.ann.help")), out, body);
  sec.classList.add("ann-editor");
  sec.dataset.setting = "announcements";

  async function save(list, done) {
    try {
      const r = await call("ops.announcements.save", { list, version: state.version });
      state.list = list; state.version = r.version; state.saved = true;
      draw();
      out.replaceChildren(notice(t(done)));
      return true;
    } catch (e) {
      showError(e, out);
      if (e && e.code === "version.conflict") { Object.assign(state, await call("ops.announcements")); draw(); }
      return false;
    }
  }

  function card(a, i) {
    const now = showsNow(a, state.onBreak);
    const preview = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("ops.ann.preview"));
    preview.addEventListener("click", () => (a.style === "popup" ? openAnnouncement(a, { opener: preview }) : previewBanner(a)));
    const edit = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("ops.ann.edit"));
    edit.addEventListener("click", () => editDialog(a, edit, (next) => { const list = copy(state.list); list[i] = next; return save(list, "ops.ann.saved"); },
      () => save(state.list.filter((_, j) => j !== i), "ops.ann.removed")));
    const flip = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t(a.on ? "ops.ann.turnOff" : "ops.ann.turnOn"));
    flip.addEventListener("click", async () => {
      flip.disabled = true;
      const list = copy(state.list); list[i].on = !a.on;
      if (!(await save(list, list[i].on ? "ops.ann.isOn" : "ops.ann.isOff"))) flip.disabled = false;
    });
    return h("article", { class: `ann-card${a.on ? "" : " is-off"}` },
      h("div", { class: "ann-card-head" },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg(a.style === "popup" ? "bell" : "flag", { size: 22, strokeWidth: 2 }) }),
        h("h3", {}, a.title || t("ops.ann.untitled")),
        h("span", { class: `badge ${now ? "badge-ok" : "badge-warn"}` }, t(now ? "ops.ann.showing" : a.on ? "ops.ann.waiting" : "ops.ann.off"))),
      h("p", { class: "ann-card-facts muted small" },
        [t(`ops.ann.style.${a.style}`), t(`ops.ann.where.${a.where}`), a.who && a.who !== "everyone" ? t(`ops.ann.who.${a.who}`) : null, t(`ops.ann.when.${a.when}`)].filter(Boolean).join(" · ")),
      a.body ? h("p", { class: "ann-card-text", html: toHtml(a.body, {}, { inlineOnly: true }) }) : null,
      h("div", { class: "btn-row" }, edit, preview, flip));
  }

  function draw() {
    const add = h("button", { type: "button", class: "btn btn-primary", disabled: state.list.length >= ANN_MAX }, t("ops.ann.add"));
    add.addEventListener("click", () => {
      const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
      const chooser = h("dialog", { class: "dialog ann-create", "aria-labelledby": "ann-create-title" },
        h("div", { class: "dialog-head" }, h("h2", { id: "ann-create-title" }, t("ops.ann.choose")), close),
        h("div", { class: "dialog-body stack" }, h("div", { class: "btn-row" }, ...["portal", "site"].map(where => {
          const button = h("button", { type: "button", class: "btn btn-primary" }, t(`ops.ann.create.${where}`));
          button.addEventListener("click", () => { closeDialog(chooser); editDialog(blank(where), add, next => save([...copy(state.list), next], "ops.ann.added")); });
          return button;
        }))));
      close.addEventListener("click", () => closeDialog(chooser)); chooser.addEventListener("close", () => chooser.remove());
      document.body.appendChild(chooser); openDialog(chooser, add);
    });
    const restore = state.saved ? h("button", { type: "button", class: "btn btn-secondary" }, t("ops.ann.restore")) : null;
    if (restore) restore.addEventListener("click", async () => {
      if (!(await confirmDialog({ title: () => t("ops.ann.restore"), body: () => t("ops.ann.restoreConfirm"), confirmLabel: () => t("ops.ann.restore") }))) return;
      save(copy(DEFAULT_ANNOUNCEMENTS), "ops.ann.restored");
    });
    // Add sits at the top, above both destination containers: it starts an announcement for
    // either place (the chooser asks which), so at the bottom, under the Website container, it
    // read as website-only (the owner, 6 December 2026).
    /* At the limit (ANN_MAX) Add stands greyed; a press on it is answered with why, the
     * claim piece's way (ui.js › cornerNote): the wrap takes the press the
     * disabled button cannot. Under the limit Add stands as it is. */
    const addShown = add.disabled ? (() => {
      const wrap = h("span", { class: "claim-hint" }, add);
      wrap.addEventListener("click", () => cornerNote(t("ops.ann.add"), t("ops.ann.maxReached", { n: String(ANN_MAX) }), wrap));
      return wrap;
    })() : add;
    body.replaceChildren(
      h("div", { class: "btn-row" }, addShown, restore),
      ...["portal", "site"].map(where => {
        const entries = state.list.map((a, i) => ({ a, i })).filter(({a}) => a.where === where || a.where === "both");
        return h("section", { class: "ann-destination", "data-destination": where }, h("h3", {}, t(`ops.ann.group.${where}`)),
          entries.length ? h("div", { class: "ann-cards" }, entries.map(({a, i}) => card(a, i))) : h("p", { class: "muted" }, t("ops.ann.none")));
      }));
  }

  draw();
  return sec;
}

/* One announcement's form, opened from the page editor (lib/edit-layer.js): saved with the whole list, as above.
 * Resolves to the saved announcement, or null when it was closed without saving. */
export async function editAnnouncement(id, opener) {
  const state = await call("ops.announcements");   // refused without Settings › Intake; the page editor says so
  const i = state.list.findIndex((a) => a.id === id);
  if (i < 0) return null;
  let saved = null;
  const d = editDialog(state.list[i], opener, async (next) => {
    const list = copy(state.list); list[i] = next;
    await call("ops.announcements.save", { list, version: state.version });
    saved = next;
    return true;
  }, null, { note: t("ops.ann.savesNow") });
  return new Promise((resolve) => d.addEventListener("close", () => resolve(saved)));
}

const blank = (where = "site") => ({ id: `ann-${Date.now().toString(36)}`, on: true, style: "banner", where, when: "always", look: "plain", title: "", body: "", link: null });

/* The form for one announcement, in a dialog. `onSave(next)` saves the list and says whether it worked; `onRemove`,
 * for one already in the list, takes it out (after asking). */
function editDialog(a, opener, onSave, onRemove = null, { note = "" } = {}) {
  const fid = (k) => `ann-${k}`;
  const choose = (k, options, cur) => h("select", { id: fid(k) }, options.map((o) => h("option", { value: o, selected: o === cur }, t(`ops.ann.${k}.${o}`))));
  const f = {
    title: h("input", { id: fid("title"), type: "text", maxlength: ANN_LIMITS.title, value: a.title }),
    body: h("textarea", { id: fid("body"), rows: 4, maxlength: ANN_LIMITS.body }, a.body),
    style: choose("style", ANN_STYLES, a.style),
    where: choose("where", ANN_WHERE, a.where),
    when: choose("when", ANN_WHEN, a.when),
    look: choose("look", ANN_LOOKS, a.look),
    who: choose("who", ANN_WHO, a.who || "everyone"),
    label: h("input", { id: fid("label"), type: "text", maxlength: ANN_LIMITS.label, value: a.link ? a.link.label : "" }),
    href: h("input", { id: fid("href"), type: "text", maxlength: ANN_LIMITS.href, value: a.link ? a.link.href : "", placeholder: "https://… or /resources/", autocomplete: "off", spellcheck: "false" }),
  };
  // Who sees it is the portal's to know (shared/announcements.mjs): anywhere else, it is everyone.
  const whoFits = () => { const portal = f.where.value === "portal"; if (!portal) f.who.value = "everyone"; f.who.disabled = !portal; };
  f.where.addEventListener("change", whoFits);
  whoFits();
  const read = () => {
    const href = f.href.value.trim();
    const who = f.where.value === "portal" && f.who.value !== "everyone" ? { who: f.who.value } : {};
    return { id: a.id, on: a.on, style: f.style.value, where: f.where.value, when: f.when.value, look: f.look.value, ...who,
      title: f.title.value.trim(), body: f.body.value.trim(), link: href ? { label: f.label.value.trim(), href } : null };
  };
  const out = h("div", { "aria-live": "polite" });
  const shown = h("div", { class: "ann-edit-preview" });
  const preview = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.ann.preview"));
  const saveBtn = h("button", { type: "submit", class: "btn btn-primary btn-push" }, t("ops.ann.save"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const remove = onRemove ? h("button", { type: "button", class: "btn btn-quiet ann-edit-remove" }, t("ops.ann.remove")) : null;
  const form = h("form", { class: "dialog-body stack", novalidate: true },
    note ? h("p", { class: "help" }, note) : null,
    field(fid("title"), t("ops.ann.f.title"), f.title),
    field(fid("body"), t("ops.ann.f.body"), f.body, t("ops.ann.f.bodyHelp")),
    h("div", { class: "grid-2" },
      field(fid("style"), t("ops.ann.f.style"), f.style), field(fid("look"), t("ops.ann.f.look"), f.look),
      field(fid("where"), t("ops.ann.f.where"), f.where), field(fid("when"), t("ops.ann.f.when"), f.when),
      field(fid("who"), t("ops.ann.f.who"), f.who), h("span", { "aria-hidden": "true" }),
      field(fid("label"), t("ops.ann.f.label"), f.label), field(fid("href"), t("ops.ann.f.href"), f.href)),
    out,
    h("div", { class: "btn-row" }, cancel, preview, remove, saveBtn),
    shown);
  const d = h("dialog", { class: "ann-edit-dialog", "aria-labelledby": "ann-edit-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "ann-edit-title" }, t(a.title || a.body ? "ops.ann.editHeading" : "ops.ann.addHeading")), close),
    form);
  preview.addEventListener("click", () => {
    const x = read();
    if (x.style === "popup") openAnnouncement(x, { opener: preview });
    else previewBanner(x, { into: shown });   // here in the form: the page behind is covered while it is open
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const next = read();
    const why = annRefusals([next]);
    if (why.length) { out.replaceChildren(notice(t("ops.ann.invalid", { why: why.map((w) => w.replace(/^announcement 1: /, "")).join("; ") }), "error")); return; }
    saveBtn.disabled = true;
    let ok = false;
    try { ok = await onSave(next); } catch (err) { showError(err, out); }
    if (ok) closeDialog(d); else saveBtn.disabled = false;
  });
  for (const b of [cancel, close]) b.addEventListener("click", () => closeDialog(d));
  if (remove) remove.addEventListener("click", async () => {
    if (!(await confirmDialog({ title: () => t("ops.ann.remove"), body: () => t("ops.ann.removeConfirm", { title: a.title || t("ops.ann.untitled") }), danger: true, confirmLabel: () => t("ops.ann.remove") }))) return;
    closeDialog(d);
    onRemove();
  });
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
  return d;
}
