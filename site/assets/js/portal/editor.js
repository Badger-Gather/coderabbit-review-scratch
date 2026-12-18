/* Portal screens: Website & email (#/content). Tabs for website text, colours & type, email
 * templates, the application, onboarding and leadership forms, a search across all of their text, the practice library and published history. Drafts live on the server; an unsaved
 * change survives switching tabs within this page but is never written to browser storage. */

import { h, t, md, page, denied } from "./ui.js";
import { call } from "../lib/api.js";
import { tabsMore } from "./menus.js";
import { DraftSession, draftToolbar } from "./editor/common.js";
import { renderSiteEditor } from "./editor/site.js";
import { renderThemeEditor } from "./editor/theme.js";
import { renderEmailEditor } from "./editor/email.js";
import { renderFormsEditor } from "./editor/forms.js";
import { leadershipPositionFor } from "./editor/leadership.js";
import { renderPracticeLibrary } from "./editor/practice.js";
import { renderHistory } from "./editor/history.js";
import { renderFeedback } from "./editor/feedback.js";
import { renderFindText } from "./editor/find.js";
import { loadEditorData, loadEmailData, SCREENS } from "../lib/staff-data.js";

const TABS = [
  { id: "site", key: "editor.tab.site", cap: "content.edit", scope: "site" },
  { id: "theme", key: "editor.tab.theme", cap: "content.edit", scope: "theme", more: true },
  { id: "email", key: "editor.tab.email", cap: "content.edit", scope: "email" },
  { id: "forms", key: "editor.tab.forms", cap: "content.edit", scope: "forms" },
  { id: "find", key: "editor.tab.find", cap: "content.edit" },
  { id: "practice", key: "editor.tab.practice", cap: "practice.library" },
  { id: "history", key: "editor.tab.history", cap: "content.edit", more: true },
  { id: "feedback", key: "editor.tab.feedback", cap: "content.edit" },
];

const sessions = {};

window.addEventListener("beforeunload", (e) => {
  if (Object.values(sessions).some((s) => s.dirty)) { e.preventDefault(); e.returnValue = ""; }
});

/* Who may open a tab: its own capability — except Forms, which also opens for whoever may
 * configure the leadership applications edited there (the owner, 3 December 2026), who may
 * hold no content capability at all (the Operations Coordinator is the standing case). */
const tabAllowed = (ctx, x) => x.id === "forms" ? (ctx.can("content.edit") || ctx.can("advancement.configure")) : ctx.can(x.cap);

/* The editor's views on the band; Colours & Type and History behind ⋯ (the owner, 16 October 2026: "Have colours and type be a
 * hidden menu isntead of right at the top in the 3 dots"; 20 October 2026: "In website and email move history to the 3 dots"). */
function tabBar(ctx, active) {
  return tabsMore({ label: t("editor.tabsLabel"), active,
    tabs: TABS.filter((x) => tabAllowed(ctx, x)).map((x) => ({ id: x.id, label: t(x.key), href: `#/content?tab=${x.id}`, more: !!x.more })) });
}

async function render(ctx, _groups, params) {
  const allowed = TABS.filter((x) => tabAllowed(ctx, x));
  const tab = allowed.find((x) => x.id === params.get("tab")) || allowed[0];
  if (!tab) return denied();
  // The editor's field definitions (the split, 15 November 2026): served by the
  // editor.definitions action; the published files no longer carry them. In stamped
  // sets since 26 November 2026: the open tab loads the set it draws with — the Website
  // tab its open screen's fields, Search All Text everything, the rest the base set —
  // and a set already held is not downloaded again. The email template definitions
  // travel on their own call (portal.emailContent): the email tab and Search All Text
  // edit against them, and the editor is where they are first needed.
  // A leadership-only visit (Forms, no content capability) needs neither set: both reads
  // would be refused, and the leadership editor reads through its own actions.
  if (!(tab.id === "forms" && !ctx.can("content.edit"))) {
    await loadEditorData(tab.id === "find" ? "all" : "base");
    await loadEmailData();
  }
  if (tab.id === "site") {
    const sid = SCREENS.some((s) => s.id === params.get("screen")) ? params.get("screen") : (SCREENS[0] || {}).id;
    // The Field Names and Help screen (meta) loads no set: its fields are searched on the server
    // (editor.metaSearch), not downloaded — its set was the largest of all, at 2,013,517 bytes.
    if (sid && sid !== "meta") await loadEditorData(sid);
  }
  const navigate = (p) => ctx.navigate(p);
  const rerender = () => ctx.navigate(`/content?tab=${tab.id}&r=${Date.now()}`);
  let body;
  let toolbar = null;
  if (tab.id === "forms") {
    /* The Forms tab carries the leadership applications too (editor/leadership.js). They
     * publish through their own actions, never this page's toolbar, so the toolbar stands
     * only over the forms themselves; and a person who may configure the applications but
     * not edit content reaches them with no forms session at all (editor.state would refuse). */
    const laSel = !!leadershipPositionFor(params.get("form")) && ctx.can("advancement.configure");
    let s = null;
    if (ctx.can("content.edit")) {
      s = sessions[tab.scope] || (sessions[tab.scope] = new DraftSession(tab.scope));
      s.listeners.clear();
      s.canPublish = ctx.can("content.publish");
      await s.load();
      if (!laSel) toolbar = draftToolbar(s).el;
    }
    body = await renderFormsEditor(s, params, navigate, ctx);
  } else if (tab.scope) {
    const s = sessions[tab.scope] || (sessions[tab.scope] = new DraftSession(tab.scope));
    s.listeners.clear();
    s.canPublish = ctx.can("content.publish");
    await s.load();
    toolbar = draftToolbar(s).el;
    if (tab.id === "site") body = await renderSiteEditor(s, params, navigate);
    else if (tab.id === "theme") body = renderThemeEditor(s, params, navigate);
    else body = await renderEmailEditor(s, params, navigate, ctx);
  } else if (tab.id === "find") {
    // Search All Text edits the website's, the emails' and the forms' drafts at once: the same sessions as their tabs.
    const ss = {};
    await Promise.all(["site", "email", "forms"].map(async (scope) => {
      const x = sessions[scope] || (sessions[scope] = new DraftSession(scope));
      x.listeners.clear();
      x.canPublish = ctx.can("content.publish");
      ss[scope] = await x.load();
    }));
    // The settings are the find screen's fourth corpus (admin.mjs › ops.settings.index): their labels
    // and descriptions, for the settings this person may open. A failed read costs the settings only —
    // the texts are searched either way.
    let settingTexts = [];
    try { settingTexts = (await call("ops.settings.index")).settings || []; } catch { settingTexts = []; }
    body = renderFindText(ss, params, navigate, settingTexts);
  } else if (tab.id === "practice") {
    body = await renderPracticeLibrary(ctx, rerender);
  } else if (tab.id === "feedback") {
    body = await renderFeedback(ctx, rerender);
  } else {
    body = await renderHistory(ctx, params, navigate);
  }
  // The return bar for an Edit-template trip from an email confirm pop-up (portal/mail-preview.js):
  // the pending send was stashed before the editor opened; going back re-runs its pop-up — the new
  // preview when the edit was published, the original when it was given up on.
  let returnBar = null;
  try {
    const stash = JSON.parse(sessionStorage.getItem("spill.mailReturn") || "null");
    if (stash && tab.id === "email") {
      const back = h("button", { type: "button", class: "btn btn-primary" }, t("portal.mailPreview.returnBtn"));
      back.addEventListener("click", async () => {
        back.disabled = true;
        try { sessionStorage.setItem("spill.mailResume", "1"); } catch { /* the pop-up simply does not reopen */ }
        ctx.navigate(stash.returnHash ? stash.returnHash.replace(/^#/, "") : "/");
        const { resumeMailPreview } = await import("./mail-preview.js");
        for (let i = 0; i < 40 && document.querySelector("#main")?.getAttribute("aria-busy") === "true"; i++) await new Promise((r) => setTimeout(r, 250));
        try { if (await resumeMailPreview()) await ctx.show(location.hash); }
        catch (e) { console.error(e); await ctx.show(location.hash); }
      });
      returnBar = h("div", { class: "card mail-return-bar" },
        h("p", {}, h("strong", {}, t("portal.mailPreview.returnBar")), " ", t("portal.mailPreview.returnHelp")), back);
    }
  } catch { returnBar = null; }
  page(t("editor.heading"),
    tabBar(ctx, tab.id),
    returnBar,
    toolbar,
    body);
}

export const routes = [
  { pattern: /^\/content$/, render, caps: [...new Set(TABS.map((x) => x.cap)), "advancement.configure"] },
];
