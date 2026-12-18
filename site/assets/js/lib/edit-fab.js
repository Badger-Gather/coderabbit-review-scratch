/* The editing pencil: a small round button near the bottom of the page for people who can edit the
 * website's words (content.edit) — and, for Notes alone, the coordinators and the Associate
 * Director (the notes.add signal). For an editor it opens a short menu: edit the text on this page
 * (the on-page editor, edit-layer.js), open the editor with Notes already on, or go to the fuller
 * tools for website text, forms, emails and testimonials. For a notes-only person there is no menu
 * at all: the pencil opens the editor in Notes at once, so one click reaches notes (25 November
 * 2026). It is the only way into editing; nothing in the page's header is about editing.
 *
 * On a phone it sits above the bottom bar and steps out of the way while a field has the keyboard. It
 * stays usable while a pop-up or a walkthrough is open (on-top.js).
 * Its words are the editor's own, so they are never counted as text on the page being edited. */

import { h } from "./dom.js";
import { t as tTraced, untraced } from "./content.js";
import { iconSvg } from "/shared/icons.mjs";
import { keepOnTop, letGo } from "./on-top.js";
import { loadEditorData } from "./staff-data.js";

const t = (key, vars) => untraced(() => tTraced(key, vars));
let mounted = null;

/* links: [{ href, key }] — the fuller tools this person may open.
 * onNotes opens the editor with Notes already on, as a menu entry beside Edit. A notes-only
 * person (notesOnly) gets no menu: the pencil itself is the way into notes. */
export function mountEditFab({ onEdit, onNotes = null, notesOnly = false, links = [] }) {
  unmountEditFab();
  const btn = h("button", { type: "button", class: "edit-fab", "aria-label": t("editor.fab.label"), "data-tip": t("editor.fab.label"),
    html: iconSvg("pencil", { size: 24, strokeWidth: 2.2 }) });
  let menu = null;
  let close = () => {};
  if (notesOnly) {
    btn.addEventListener("click", () => { (onNotes || onEdit)(); });
  } else {
    const menuId = "edit-fab-menu";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", menuId);
    const edit = h("button", { type: "button", class: "edit-fab-item is-primary" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("pencil", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("editor.fab.thisPage")));
    const notes = onNotes ? h("button", { type: "button", class: "edit-fab-item" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("quote", { size: 18, strokeWidth: 2 }) }), h("span", {}, t("editor.notes.toggle"))) : null;
    menu = h("div", { class: "edit-fab-menu", id: menuId, hidden: true },
      h("p", { class: "edit-fab-head" }, t("editor.fab.heading")),
      edit,
      notes,
      links.length ? h("ul", {}, links.map((l) => h("li", {}, h("a", { class: "edit-fab-item", href: l.href },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg(l.icon || "arrow", { size: 18, strokeWidth: 2 }) }), h("span", {}, t(l.key)))))) : null);
    close = (focus) => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focus) btn.focus(); };
    btn.addEventListener("click", () => {
      const open = menu.hidden;
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      if (open) edit.focus();
    });
    edit.addEventListener("click", () => { close(false); onEdit(); });
    if (notes) notes.addEventListener("click", () => { close(false); onNotes(); });
    // Escape closes the menu only, not a pop-up open beneath it.
    menu.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); } });
  }
  const wrap = h("div", { class: "edit-fab-wrap", "data-tooling": "" }, menu, btn);
  const outside = (e) => { if (!wrap.contains(e.target)) close(false); };
  document.addEventListener("click", outside);
  // A field with the keyboard up: the pencil steps aside so it never covers what is being typed.
  const typing = (e) => {
    const el = e.target;
    const field = el && el.matches && el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable]");
    document.body.classList.toggle("is-typing", e.type === "focusin" && !!field && !wrap.contains(el));
  };
  document.addEventListener("focusin", typing);
  document.addEventListener("focusout", typing);
  document.body.appendChild(wrap);
  keepOnTop(wrap);
  document.body.classList.add("has-fab");
  mounted = { wrap, outside, typing };
  return { close };
}

export function unmountEditFab() {
  if (!mounted) return;
  document.removeEventListener("click", mounted.outside);
  document.removeEventListener("focusin", mounted.typing);
  document.removeEventListener("focusout", mounted.typing);
  letGo(mounted.wrap);
  mounted.wrap.remove();
  document.body.classList.remove("has-fab", "is-typing");
  mounted = null;
}

/* The fuller tools, for a person with these capabilities. Four only, since 23 November 2026
 * (Nicholas's ruling — the short menu): Colours & Type, Practices and History are not listed
 * here. They are reached from inside the editor, whose own tab bar holds every tab (Colours
 * & Type and History behind its ⋯, Practices a visible tab), and by name in portal search.
 * This menu is the shortcut list, not the tool list — the editor's eighth tab, Search All
 * Text, has never been listed here either. */
export function editorLinks(can, base = "/portal/") {
  const all = [
    { tab: "site", key: "editor.tab.site", icon: "globe", cap: "content.edit" },
    { tab: "forms", key: "editor.tab.forms", icon: "clipboard", cap: "content.edit" },
    { tab: "email", key: "editor.tab.email", icon: "mail", cap: "content.edit" },
    { tab: "feedback", key: "editor.tab.feedback", icon: "star", cap: "content.edit" },
  ];
  return all.filter((x) => can(x.cap)).map((x) => ({ href: `${base}#/content?tab=${x.tab}`, key: x.key, icon: x.icon }));
}

/* Public pages: is a content editor signed in on this browser — or a coordinator or the Associate
 * Director, who gets the pencil for Notes alone (the notes.add signal in me.caps)? The portal leaves
 * a hint cookie (not the session; it says nothing on its own) and the server is asked to confirm
 * before anything shows. */
/* One `me` ask per page, shared by the pencil check and the portal check
 * below: an editor carries both hint cookies, and each check used to ask the
 * server separately — the heaviest read on the public pages, twice
 * (burn hunt round 3, 11 December 2026). */
let meCheck = null;
function sharedMe(call) {
  if (!meCheck) meCheck = call("me", {}, { persistent: true }).catch(() => null);
  return meCheck;
}

export async function editorSignedIn(call) {
  if (!/(?:^|;\s*)spill_editor=1/.test(document.cookie)) return null;
  const me = await sharedMe(call);
  if (me && Array.isArray(me.caps) && (me.caps.includes("content.edit") || me.caps.includes("notes.add"))) return me;
  document.cookie = "spill_editor=; Max-Age=0; Path=/; SameSite=Lax; Secure";
  return null;
}


/* Public pages: is someone signed in to the portal on this browser? The portal leaves a hint cookie
 * (not the session; it says nothing on its own), so the server is asked to confirm before anything
 * believes it — the pattern editorSignedIn already follows for the pencil. The answer is asked once
 * and shared: the login icon's paint (markPortalLink, below) and the homepage jug's click routing
 * both read this one result, so the two can never disagree. A "no" clears the hint here, so a stale
 * one — the session ended by any route but the portal's own Sign Out, the everyday case being the
 * session's own expiry — dies on first contact instead of painting the icon pink for a signed-out
 * visitor and sending the jug's click on the portal's round trip. (Every sign-in door leaves the
 * page, so the shared answer cannot go stale within a page's life.) */
let portalCheck = null;
export function portalSignedIn(call) {
  if (!/(?:^|;\s*)spill_portal=1/.test(document.cookie)) return Promise.resolve(false);
  if (!portalCheck) {
    portalCheck = (async () => {
      if (await sharedMe(call)) return true;
      document.cookie = "spill_portal=; Max-Age=0; Path=/; SameSite=Lax; Secure";
      return false;
    })();
  }
  return portalCheck;
}

/* Public pages: signed in to the portal on this browser (confirmed by portalSignedIn), the login icon
 * says so and goes back there. The portal itself still checks the session. */
export async function markPortalLink(call, label) {
  if (!await portalSignedIn(call)) return;
  for (const a of document.querySelectorAll(".login-icon")) {
    a.classList.add("is-signed-in");
    a.setAttribute("aria-label", label);
    a.setAttribute("title", label);
  }
}

/* Public pages: the pencil for a content editor signed in on this browser, or for a coordinator
 * or the Associate Director (Notes only — editorLinks gives them no tool links, and the layer
 * itself opens notes-only for them). onEdit opens the page's editor. */
export async function publicPencil(call, onEdit) {
  const me = await editorSignedIn(call);
  if (!me) return;
  /* The menu's words are the editor's own (editor.*), which the published files no longer carry
   * (the split, 15 November 2026): the portal holds them from sign-in, and the on-page editor
   * fetches them when it opens — but on a public page the menu is drawn before either has
   * happened, so without this it renders its icons with empty labels. Load the editor's
   * definitions first, as the editor itself does; a failed load still shows the pencil, and
   * opening the editor retries. */
  try { await loadEditorData(); } catch { /* the pencil still shows */ }
  /* A notes-only person goes straight to notes from the pencil, as in the portal; an
   * editor's menu carries the Notes entry beside Edit, and every public page's editor
   * accepts the notes opening ({ notes: true }). */
  const notesOnly = me.caps.includes("notes.add") && !me.caps.includes("content.edit");
  mountEditFab({ onEdit, onNotes: () => onEdit({ notes: true }), notesOnly, links: editorLinks((c) => me.caps.includes(c)) });
}
