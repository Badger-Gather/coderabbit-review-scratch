import { OPERATIONS_TABS, OPERATIONS_CAPS as OPS_CAPS } from "../lib/staff-data.js";
import { loadingState } from "../lib/loading.js";
/* The frame around every portal page: three places to go (Today, SPILLs, People), the search, the
 * updates bell, a More menu for the tools used now and then, the account menu, the bar along the bottom
 * on a phone, and the short tour. Built once per sign-in; each page change only moves the "you are here"
 * marks. What a link shows is presentation only: every page and action is authorised on the server. */

import { call, inSandbox } from "../lib/api.js";
import { h, clear, t, md, announce, statusLabel, roleTitle } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { CATEGORY_IDS, categoryFallback } from "/shared/categories.mjs";
import { CAMPUS } from "/shared/campus.generated.mjs";
import { formatLocalShort } from "/shared/time.mjs";
import { rankSearch } from "/shared/search-match.mjs";
import { workTitle, iconSpan } from "./work-ui.js";
import { walk } from "./coach.js";
import { startTutorial } from "./help.js";
import { avatar } from "./photos.js";
import { pageMenu } from "./menus.js";
import { mountHelpFab, markHelpFab } from "./help-fab.js";
import { MAIL_CAPS, MAIL_MATCH, MAIL_TABS, mailHome } from "./mail-tabs.js";
import { popover, closePopups } from "./popover.js";

/* ---------------- where things are ---------------- */



export const SECTIONS = [
  { id: "today", href: "#/", icon: "sun", key: "portal.nav.today", match: (p) => p === "/", items: [
    // First-run setup (Phase 3, W2): linked only on a campus still being set up, only to those who can run it.
    { href: "#/setup", key: "portal.nav.setup", caps: ["roles.confirm", "settings.program"], match: /^\/setup$/, when: (me) => !!(me.setup && me.setup.applies && !me.setup.complete && me.setup.canRun) },
  ] },
  { id: "spills", href: "#/spills", icon: "inbox", key: "portal.nav.spills", items: [
    { href: "#/queue", key: "portal.nav.queue", caps: ["case.queue"], match: /^\/(queue|cases)(\/|$)/, count: "navQueue" },
    { href: "#/triage", key: "portal.nav.triage", caps: ["case.triage"], match: /^\/triage$/, count: "navTriage" },
    // A standalone campus's own catalogue (Phase 2, W4): linked only where the resources provider is this instance's own.
    { href: "#/local-resources", key: "portal.nav.localResources", caps: ["resources.map"], match: /^\/local-resources$/, when: () => CAMPUS.providers.resources === "standalone" },
    // A standalone campus's own training sessions (Phase 2, W5): linked only where the training provider is this instance's own.
    { href: "#/training-sessions", key: "portal.nav.trainingSessions", caps: ["membership.roster"], match: /^\/training-sessions$/, when: () => CAMPUS.providers.training === "standalone" },
    { href: "#/leadership", key: "portal.nav.leadership", caps: ["leadership.read"], match: /^\/leadership(\/|$)/, count: "navFlagged" },
    { href: "#/assignments", key: "portal.nav.assignments", caps: ["assignment.own"], match: /^\/assignments(\/|$)/ },
  ] },
  { id: "people", href: "#/people", icon: "users", key: "portal.nav.people", items: [
    // Behind ⋯ at the end of the section's links (the owner, 19 October 2026: "the Overview for Supporters, and the overview
    // for Applicants isn't super useful. Hide them in the 3 dots"), so Supporters opens on Applicants.
    { href: "#/people", key: "portal.nav.peopleOverview", caps: ["applicants.read", "membership.read"], match: /^\/people$/, more: true },
    { href: "#/applicants", key: "portal.nav.applicants", caps: ["applicants.read"], match: /^\/applicants(\/|$)/ },
    // Behind the same ⋯ as the Overview (the owner, 4 December 2026: "Move leadership applications into here"):
    // it sits in the panel with the Overview instead of along the bar. Its caps, address and page are unchanged.
    { href: "#/advancement/review", key: "portal.nav.advancementReview", caps: ["advancement.read"], match: /^\/advancement\/review(\/|$)/, more: true },
    { href: "#/membership", key: "portal.nav.membership", caps: ["membership.read"], match: /^\/membership(\/|$)/ },
    // The Directory sits in the section, in the open (the combine, 3 December 2026): looking someone up
    // while working in Supporters is the page's main job. It is in the Tools menu too (the owner,
    // 4 December 2026: the menus carry links to the main sections) - see MORE below.
    { href: "#/directory", key: "portal.nav.directory", caps: ["directory.read"], match: /^\/directory$/ },
    // Practice SPILLs: reviewing and sending are one page with two tabs (practice-admin.js), opening on the one you can do.
    // Its count: trainees waiting for a practice SPILL (the owner, 19 October 2026: "a clear notification icon somewhere that
    // there are practice spills to send in Practice").
    { href: (ctx) => (ctx.can("practice.review") ? "#/practice-review" : "#/practice-send"), key: "portal.nav.practiceAdmin", caps: ["practice.review", "practice.send"],
      match: /^\/practice-(review|send)(\/|$)/, count: "practiceSend" },
    // Coverage (coverage.js): who can take an offer each day, for whoever sends offers and the Associate Directors.
    { href: "#/coverage", key: "portal.nav.coverage", caps: ["case.match", "roles.confirm"], match: /^\/coverage$/ },
    { href: "#/myforms", key: "portal.nav.myforms", caps: ["forms.own"], when: (me) => !!me.readiness, match: /^\/myforms(\/|$)/ },
    { href: "#/practice", key: "portal.nav.practice", caps: ["practice.own"], when: (me) => !!me.practiceOpen, match: /^\/practice(\/[0-9a-f-]{36})?$/ },
  ] },
];

/* Less frequent destinations live in More. Mail combines its queue, held messages and reminders.
 * Program configuration lives in Operations; account announcements retain their reading history. */
export const MORE = [
  { href: mailHome, key: "portal.nav.mail", icon: "mail", caps: MAIL_CAPS, match: MAIL_MATCH },
  // The confidential concern form (portal/concern.js): every signed-in portal user may file, so
  // the link asks for portal.access alone. Reading concerns is leadership's, elsewhere.
  { href: "#/concern", key: "portal.nav.concern", icon: "shield", caps: ["portal.access"], match: /^\/concern$/ },
  // The Directory, here as well as in the People section (the owner, 4 December 2026: "I want there to
  // be a directory link in here as well", and as a rule the menus carry links to the main sections).
  // The same link with the same gate as the section item above, so the menu never offers a door the
  // person cannot open; where a list already names it (the welcome rows, the search index) it stays
  // listed once, from the section.
  { href: "#/directory", key: "portal.nav.directory", icon: "users", caps: ["directory.read"], match: /^\/directory$/ },
  { href: "#/content", key: "portal.nav.content", icon: "globe", caps: ["content.edit", "practice.library", "advancement.configure"], match: /^\/content$/, tucked: true },
  { href: "#/ops", key: "portal.nav.ops", icon: "pulse", caps: OPS_CAPS, match: /^\/ops(\/|$)/, tucked: true },
  // Rarely used (the owner, 17 October 2026: "you don't need to show all the tools in the admin view, things like
  // Identity Mapping, or Testing, can be hidden away"): folded under Settings, still found by the search.
  { href: "#/purge", key: "portal.nav.purge", icon: "shield", caps: ["purge.preview"], match: /^\/purge$/, tucked: true },
];

const allowed = (ctx, item) => ctx.can(...item.caps) && (!item.when || item.when(ctx.me));
// An item's link can depend on what the person can do (one page with tabs opens on a tab they can use).
export const hrefOf = (ctx, item) => (typeof item.href === "function" ? item.href(ctx) : item.href);
export const sectionItems = (ctx, s) => s.items.filter((i) => allowed(ctx, i));
// Where a section's own link goes: its first page that isn't tucked behind ⋯.
export const sectionHome = (ctx, s) => {
  const items = sectionItems(ctx, s);
  const first = items.find((i) => !i.more) || items[0];
  return s.id === "today" || !first ? s.href : hrefOf(ctx, first);
};
export const visibleSections = (ctx) => SECTIONS.filter((s) => s.id === "today" || sectionItems(ctx, s).length);
export const moreItems = (ctx) => MORE.filter((i) => allowed(ctx, i));

export function sectionFor(ctx, path) {
  if (path === "/") return SECTIONS[0];
  return SECTIONS.find((s) => s.id !== "today" && (s.items.some((i) => i.match.test(path)) || path === s.href.slice(1))) || null;
}

/* ---------------- small pop-up panels (popover.js) ---------------- */

export { popover, closePopups };

const toolButton = (icon, label, extra = {}) => h("button", { type: "button", class: "tool-btn", "aria-label": label, "data-tip": label, ...extra },
  h("span", { class: "i", "aria-hidden": "true", html: iconSvg(icon, { size: 22, strokeWidth: 2 }) }));

/* Tooltip skip-delay (Q-1261, 12 December 2026): the first header tooltip waits its 0.35s
 * (portal.css); once one has been reached, the tool row is warm for a moment — moving along
 * it shows each next tooltip at once (portal.css keys the instant delay off html.tip-warm) —
 * and it cools 1.5s after the pointer or focus leaves the row, so a later visit waits again. */
let tipWarmTimer = null;
const warmTipRow = () => {
  document.documentElement.classList.add("tip-warm");
  clearTimeout(tipWarmTimer);
  tipWarmTimer = setTimeout(() => document.documentElement.classList.remove("tip-warm"), 1500);
};
document.addEventListener("pointerover", (e) => { if (e.target.closest && e.target.closest('.portal-header [data-tip]')) warmTipRow(); });
document.addEventListener("focusin", (e) => { if (e.target.closest && e.target.closest('.portal-header [data-tip]')) warmTipRow(); });

/* ---------------- the frame ---------------- */

const chrome = { built: null, counts: { unread: 0, open: 0, urgent: 0, practiceSend: 0, practiceReview: 0, navQueue: 0, navTriage: 0, navFlagged: 0, queueScreening: 0, queueActive: 0, queueFinal: 0, queueOverdue: 0, queueFlagged: 0, queueDone: 0, queueJunk: 0 }, timer: null, work: null, pagesIndex: [], findText: false, onAlerts: null, onMarks: null, openSearch: null };

/* Alerts (netlify/lib/domain/alerts.mjs) come with each minute's counts: `fn(added)` redraws the red lines, `added`
 * the kinds that weren't there a minute ago. */
export function onAlerts(fn) { chrome.onAlerts = fn; }

export function buildChrome(ctx, { signOut, openTour }) {
  const nav = document.getElementById("nav");
  const tools = document.getElementById("tools");
  const tabbar = document.getElementById("tabbar");
  clear(nav); clear(tools); clear(tabbar);
  chrome.built = ctx.me ? ctx.me.person.id : null;
  mountHelpFab(ctx);
  if (!ctx.me) return;
  nav.setAttribute("aria-label", t("portal.nav.label"));
  const list = h("ul", {});
  for (const s of visibleSections(ctx)) {
    const count = s.id === "today" ? h("span", { class: "nav-count", hidden: true, "data-count": "open" }) : null;
    list.appendChild(h("li", {}, h("a", { href: sectionHome(ctx, s), "data-section": s.id }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg(s.icon, { size: 20, strokeWidth: 2.1 }) }),
      h("span", { class: "nav-label" }, t(s.key)), count)));
  }
  nav.appendChild(list);

  // Phone: the same three places, and More, along the bottom.
  tabbar.setAttribute("aria-label", t("portal.nav.label"));
  const tabs = h("ul", {});
  for (const s of visibleSections(ctx)) {
    tabs.appendChild(h("li", {}, h("a", { href: sectionHome(ctx, s), "data-section": s.id },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg(s.icon, { size: 22, strokeWidth: 2 }) }),
      h("span", { class: "tab-label" }, t(s.key)), s.id === "today" ? h("span", { class: "nav-count", hidden: true, "data-count": "open" }) : null)));
  }
  const tabMore = h("button", { type: "button", class: "tab-more" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("grid", { size: 22, strokeWidth: 2 }) }),
    h("span", { class: "tab-label" }, t("portal.nav.more")));
  tabs.appendChild(h("li", {}, tabMore));
  tabbar.appendChild(tabs);

  const search = searchTool(ctx);
  const bell = updatesTool(ctx);
  const more = moreTool(ctx, { openTour, extraButtons: [tabMore] });
  const account = accountTool(ctx, { signOut });
  const toolLink = (cls, href, icon, label, extra = {}) => h("a", { class: `tool-btn ${cls}`, href, "aria-label": label, "data-tip": label, ...extra },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg(icon, { size: 22, strokeWidth: 2 }) }));
  // Help & Tutorials (help.js): a walkthrough for each task, in a practice copy (the owner, 17 October 2026).
  const help = toolLink("tool-help", "#/help", "help", t("portal.help.center"), { id: "help-btn" });
  tools.append(search, bell, help, more, goTool(ctx, toolLink), account);
  chrome.pagesIndex = pagesIndex(ctx);
  chrome.findText = ctx.can("content.edit");
  startCounts(ctx);
}

/* Where Badger Supports Connect is (the intranet's address SPILL signs in through), or "" when unknown. */
export const connectUrl = (ctx) => (ctx.me && /^https?:\/\//.test(ctx.me.intranetOrigin || "") ? ctx.me.intranetOrigin : "");

/* Leaving the portal: the public website, staying signed in (the owner, 10 October 2026: /portal/ brings you straight back),
 * and Badger Supports Connect, where names, pronouns and photos are kept (17 October 2026), in a new tab so the portal stays
 * open. One button whose small menu holds both (the owner, 20 October 2026: "Merge the go to website, and go to badger
 * supports connect to be 1 button, it is okay if opens up a sub menu"); without a Connect address it is the website's link. */
function goTool(ctx, toolLink) {
  if (!connectUrl(ctx)) return toolLink("tool-site", "/", "globe", t("portal.site.go"));
  const label = t("portal.go.button");
  const btn = toolButton("globe", label, { id: "go-btn" });
  const panel = h("div", { class: "popover menu-panel go-panel", id: "go-panel", role: "group", "aria-label": label },
    h("ul", {},
      h("li", {}, h("a", { class: "menu-item", href: "/" }, iconSpan("globe", 18), h("span", {}, t("portal.site.go")))),
      h("li", {}, h("a", { class: "menu-item", href: connectUrl(ctx), target: "_blank", rel: "noopener" }, iconSpan("connect", 18), h("span", {}, t("portal.connect.go"))))));
  const ctl = popover(panel, [btn], { onOpen: () => panel.querySelector("a").focus() });
  panel.addEventListener("click", (e) => { if (e.target.closest("a")) ctl.close(false); });
  return h("div", { class: "tool" }, btn, panel);
}

/* One section's bar is laid out on purpose rather than as one row of all its links: Supporters, grouped by the
 * job someone is there to do (the owner, 4 December 2026, choosing the two-pill arrangement over the three-pill
 * ones) — the people in one pill, the work in the other. Anything else the section shows a viewer keeps the bar
 * in its own pill after the groups, in section order. `behindMore` and `offBar` name the entries the bar leaves
 * out (see markChrome); the entries themselves stay in the section above, so what the section's tab opens on
 * and what search finds are unchanged. */
const SUBNAV_LAYOUT = {
  people: {
    groups: [["portal.nav.membership", "portal.nav.directory"], ["portal.nav.practiceAdmin", "portal.nav.coverage"]],
    behindMore: ["portal.nav.advancementReview"],
    offBar: ["portal.nav.applicants"],
  },
};

/* Each page change: the "you are here" marks and the section's own links. */
export function markChrome(ctx, path) {
  const sec = sectionFor(ctx, path);
  for (const a of document.querySelectorAll("#nav a[data-section], #tabbar a[data-section]")) {
    if (sec && a.dataset.section === sec.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  const more = moreItems(ctx).find((i) => i.match.test(path)) || (/^\/help$/.test(path) ? { icon: "help" } : null);
  const helpBtn = document.getElementById("help-btn");
  if (helpBtn) helpBtn.classList.toggle("is-here", /^\/help$/.test(path));
  // The section's colour (portal.css: the band, the current place in the navigation): Today, SPILLs, People or More.
  document.body.dataset.section = sec ? sec.id : more ? "more" : "";
  document.body.dataset.sectionIcon = (sec && sec.icon) || (more && more.icon) || "";
  const moreBtn = document.getElementById("more-btn");
  if (moreBtn) moreBtn.classList.toggle("is-here", !!more);
  const tabMore = document.querySelector("#tabbar .tab-more");
  if (tabMore) tabMore.classList.toggle("is-here", !!more);
  const sub = clear(document.getElementById("subnav"));
  const items = sec ? sectionItems(ctx, sec) : [];
  if (items.length > 1) {
    sub.setAttribute("aria-label", t("portal.nav.within", { section: t(sec.key) }));
    // The ones marked `more` go behind ⋯, after the rest, unless they are the page you are on.
    const here = (i) => i.match.test(path);
    const shown = items.filter((i) => !i.more || here(i));
    const rest = items.filter((i) => i.more && !here(i));
    const link = (i) => h("li", {}, h("a", { href: hrefOf(ctx, i), "aria-current": here(i) ? "page" : undefined }, t(i.key), i.count ? countBadge(i.count) : null));
    const menu = [...rest];
    const layout = SUBNAV_LAYOUT[sec.id];
    if (layout) {
      const byKey = new Map(shown.map((i) => [i.key, i]));
      const placed = new Set();
      const pill = (list) => { const lis = list.filter(Boolean).map(link); if (lis.length) sub.appendChild(h("ul", {}, lis)); };
      for (const group of layout.groups) {
        const members = group.map((k) => byKey.get(k));
        for (const i of members) if (i) placed.add(i.key);
        pill(members);
      }
      // Behind ⋯ from the bar (Leadership Applications, beside Overview), and off the bar altogether
      // (Applicants). Both keep the `more` pattern: on their own page they show on the bar, marked current.
      for (const k of layout.behindMore) { const i = byKey.get(k); if (i && !here(i)) { menu.push(i); placed.add(k); } }
      for (const k of layout.offBar) { const i = byKey.get(k); if (i && !here(i)) placed.add(k); }
      pill(shown.filter((i) => !placed.has(i.key)));
    } else sub.appendChild(h("ul", {}, shown.map(link)));
    if (menu.length) sub.appendChild(pageMenu({ label: t("portal.menu.moreTabs", { what: t(sec.key) }), items: menu.map((i) => ({ label: t(i.key), href: hrefOf(ctx, i) })) }));
    sub.hidden = false;
  } else sub.hidden = true;
  closePopups();
  markHelpFab(ctx, path);
}

/* A count of waiting work beside a link or a tab (`kind`: a key of chrome.counts), kept current by setCounts. The number
 * is for the eye; a screen reader hears the words after the link's own. */
const COUNT_WORDS = { practiceSend: "coord.practice.toSendCount", practiceReview: "coord.practice.toReviewCount",
  navQueue: "portal.nav.queueCount", navTriage: "portal.nav.triageCount", navFlagged: "portal.nav.leadershipCount",
  queueScreening: "coord.queue.countSpills", queueActive: "coord.queue.countSpills", queueFinal: "coord.queue.countSpills",
  queueOverdue: "coord.queue.countSpills", queueFlagged: "coord.queue.countSpills", queueDone: "coord.queue.countSpills",
  queueJunk: "coord.queue.countSpills" };
export function countBadge(kind) {
  const el = h("span", { class: "nav-count", "data-count": kind },
    h("span", { "aria-hidden": "true" }), h("span", { class: "visually-hidden" }));
  fillCount(el);
  return el;
}
function fillCount(el) {
  const n = chrome.counts[el.dataset.count] || 0;
  el.hidden = !n;
  el.firstChild.textContent = String(n);
  el.lastChild.textContent = n ? ` ${t(COUNT_WORDS[el.dataset.count], { count: String(n) })}` : "";
}

/* The queue rail's badge kinds, by tab: the stage tabs' counts (coordinator.js's
 * tabs) are filled from the queue page's own reply, never from the summary — the
 * summary carries no stage counts, so setCounts above simply keeps these. */
export const QUEUE_COUNT_KINDS = { screening: "queueScreening", active: "queueActive", final: "queueFinal", overdue: "queueOverdue", flagged: "queueFlagged", done: "queueDone", junk: "queueJunk" };
export function setQueueCounts(counts) {
  if (!counts) return;
  for (const [tab, kind] of Object.entries(QUEUE_COUNT_KINDS)) chrome.counts[kind] = Number(counts[tab]) || 0;
  for (const el of document.querySelectorAll("[data-count^='queue']")) fillCount(el);
}

/* ---------------- counts: unread updates and open work ---------------- */

/* Every minute while the tab is in view and someone is there. A portal left open and untouched for IDLE_MS stops asking
 * (the owner, 20 October 2026: "I also don't want to be burning throuhg alot of database credits on Netlify"), so the
 * database can go to sleep; the first touch, key or scroll back asks at once, and an open list page catches up then
 * (app.js › live). `seen`: the last sign of anyone; `input`: the last press, key, scroll or touch, which live redraws
 * wait a moment after. A sign of anyone is a press, a key, a scroll or a touch — the same four the status page and the
 * intake watch count (Q-1274) — and never pointer movement alone: a pointer crossing or resting over the window is not
 * work, and counting it kept the minute's ask alive for as long as the pointer moved, so a tab in use only as a
 * dashboard never let the database sleep (Q-1293, 14 December 2026). */
const IDLE_MS = 10 * 60 * 1000;
const activity = { seen: Date.now(), input: 0 };
export const lastInput = () => activity.input;

function startCounts(ctx) {
  clearInterval(chrome.timer);
  const tick = () => { if (document.visibilityState === "visible" && Date.now() - activity.seen < IDLE_MS) refreshCounts(ctx); };
  chrome.timer = setInterval(tick, 60000);
  if (!chrome.visibilityWired) {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && ctx.me) { activity.seen = Date.now(); refreshCounts(ctx); } });
    const back = (input) => () => {
      const away = Date.now() - activity.seen >= IDLE_MS;
      activity.seen = Date.now();
      if (input) activity.input = activity.seen;
      if (away && ctx.me && document.visibilityState === "visible") refreshCounts(ctx);
    };
    for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(type, back(true), { passive: true, capture: true });
    chrome.visibilityWired = true;
  }
  // A boot that lands on Today or the People page takes its summary from that page's
  // work.today reply, which carries it folded in (setWork below), so the opening ask is
  // skipped here; the minute's tick and the return-to-tab asks carry on as before.
  const boot = location.hash.replace(/^#/, "").split("?")[0] || "/";
  if (boot !== "/" && !boot.startsWith("/people")) refreshCounts(ctx);
}

/* `fn(marks)`: each minute's marks (lib/live-marks.mjs), for the page on screen to see whether its records changed. */
export function onMarks(fn) { chrome.onMarks = fn; }

/* One summary, from whichever reply carried it: the minute's notify.summary, or the summary
 * folded into a work.today reply (actions/work.mjs). Counts and alerts land the same way
 * from either. Marks land only from the minute's ask: a page's marks are the starting point
 * its next drawing is compared against (app.js › live), and the ask a drawing schedules for
 * itself supplies them — a summary folded into the very reply a page is drawing from must
 * not move them mid-drawing. */
function applySummary(ctx, s, { marks = true } = {}) {
  setCounts(s);
  if (marks && chrome.onMarks && s.marks) chrome.onMarks(s.marks);
  const was = (ctx.me && ctx.me.alerts) || [];
  const now = Array.isArray(s.alerts) ? s.alerts : [];
  if (ctx.me && JSON.stringify(now) !== JSON.stringify(was)) {
    ctx.me.alerts = now;
    if (chrome.onAlerts) chrome.onAlerts(now.filter((a) => !was.some((b) => b.kind === a.kind)));
  }
}

let countsInFlight = null;
export async function refreshCounts(ctx) {
  if (!ctx.me || countsInFlight) return countsInFlight;
  countsInFlight = call("notify.summary", {}, { persistent: true })
    .then((s) => applySummary(ctx, s))
    .catch(() => { /* counts are a convenience; the next tick tries again */ })
    .finally(() => { countsInFlight = null; });
  return countsInFlight;
}

export function setCounts({ unread, open, urgent = 0, practice = null, nav = null }) {
  const before = chrome.counts.unread;
  const was = chrome.counts;
  chrome.counts = { unread: Number(unread) || 0, open: Number(open) || 0, urgent: Number(urgent) || 0,
    practiceSend: practice ? Number(practice.send) || 0 : was.practiceSend, practiceReview: practice ? Number(practice.review) || 0 : was.practiceReview,
    navQueue: nav ? Number(nav.queue) || 0 : was.navQueue, navTriage: nav ? Number(nav.triage) || 0 : was.navTriage, navFlagged: nav ? Number(nav.flagged) || 0 : was.navFlagged,
    queueScreening: was.queueScreening, queueActive: was.queueActive, queueFinal: was.queueFinal, queueOverdue: was.queueOverdue,
    queueFlagged: was.queueFlagged, queueDone: was.queueDone, queueJunk: was.queueJunk };
  for (const el of document.querySelectorAll("[data-count='practiceSend'], [data-count='practiceReview'], [data-count='navQueue'], [data-count='navTriage'], [data-count='navFlagged']")) fillCount(el);
  for (const el of document.querySelectorAll("[data-count='open']")) {
    el.hidden = !chrome.counts.open;
    el.textContent = String(chrome.counts.open);
    el.classList.toggle("is-urgent", chrome.counts.urgent > 0);
    el.setAttribute("aria-label", t("portal.nav.openCount", { count: String(chrome.counts.open) }));
  }
  const b = document.getElementById("bell-btn");
  if (b) {
    const badge = b.querySelector(".bell-count");
    badge.hidden = !chrome.counts.unread;
    badge.textContent = chrome.counts.unread > 99 ? "99+" : String(chrome.counts.unread);
    const label = chrome.counts.unread ? t("portal.updates.buttonUnread", { count: String(chrome.counts.unread) }) : t("portal.updates.button");
    b.setAttribute("aria-label", label);
    b.dataset.tip = label;
  }
  if (chrome.counts.unread > before && before >= 0 && chrome.started) announce(t("portal.updates.arrived", { count: String(chrome.counts.unread - before) }));
  chrome.started = true;
}

export function setWork(ctx, r) {
  const before = chrome.work;
  chrome.work = r.items || [];
  // What is new in this drawing of the work list, kept on the context for the live
  // announcement (app.js > liveUpdateText): a page the marks draw again says what
  // arrived, not only that it updated (SPL-04, 30 November 2026). The first drawing
  // has nothing to compare against, so nothing is said to have arrived then.
  if (ctx) {
    const seen = new Set((before || []).map((it) => it.key));
    ctx.workArrived = before ? chrome.work.filter((it) => !seen.has(it.key)) : [];
  }
  if (typeof r.unread === "number") setCounts({ unread: r.unread, open: r.counts ? r.counts.action : chrome.counts.open, urgent: r.counts ? r.counts.urgent : 0, practice: practiceCounts(chrome.work) });
  // The summary folded into the work.today reply: the boot's counts and alerts come from
  // this one build, not a second one asked for alongside it. Its marks are not applied
  // here (applySummary above): the drawing this reply feeds schedules the ask that
  // supplies them.
  if (r.summary) applySummary(ctx, r.summary, { marks: false });
}

/* What notify.summary counts for Practice (actions/work.mjs), from Today's own list: everyone ready for a practice SPILL,
 * and every practice response waiting for review. */
export const practiceCounts = (items) => ({ send: items.filter((x) => x.kind === "person.practice").length, review: items.filter((x) => x.kind === "practice.review").length });

/* ---------------- updates (the bell) ---------------- */

function updatesTool(ctx) {
  const btn = h("button", { type: "button", class: "tool-btn bell-btn", id: "bell-btn", "aria-label": t("portal.updates.button"), "data-tip": t("portal.updates.button") },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("bell", { size: 22, strokeWidth: 2 }) }), h("span", { class: "bell-count", hidden: true, "aria-hidden": "true" }));
  const body = h("div", { class: "updates-body" });
  const readAll = h("button", { type: "button", class: "btn btn-small btn-quiet" });
  const close = toolButton("close", t("portal.close"));
  const title = h("h2", { id: "updates-h" });
  const note = h("span", {});
  const toToday = h("a", { href: "#/" });
  /* The foot is one row: the list's show lines on the left, painted by draw() into `shows`, and the
   * way back to Today on the right (the owner, 25 November 2026). */
  const shows = h("span", { class: "updates-foot-shows" });
  const panel = h("section", { class: "popover updates-panel", id: "updates-panel", "aria-labelledby": "updates-h", tabindex: "-1" },
    h("div", { class: "popover-head" }, title, readAll, close),
    body,
    h("p", { class: "popover-foot updates-foot" }, shows, h("span", { class: "updates-foot-note small muted" }, note, " ", toToday)));
  // The panel's own words are drawn again each time it opens and whenever the on-page editor redraws, so
  // they are traced there and can be clicked to edit (they were drawn once, before editing began).
  const words = () => {
    title.textContent = t("portal.updates.title");
    readAll.textContent = t("portal.updates.readAll");
    note.textContent = t("portal.updates.note");
    toToday.textContent = t("portal.updates.toToday");
  };
  words();
  panel.redraw = () => { words(); if (lastList) draw(lastList); };
  let lastList = null;
  let showFinished = false;   // the finished items start folded away each time the panel opens (the owner, 23 November 2026)
  const ctl = popover(panel, [btn], { onOpen: () => { words(); showFinished = false; load(); panel.focus(); } });
  close.addEventListener("click", () => ctl.close(true));
  readAll.addEventListener("click", async () => {
    readAll.disabled = true;
    readAll.textContent = t("portal.working");
    try { const r = await call("notify.readAll", {}, { persistent: true }); setCounts({ ...chrome.counts, unread: r.unread }); await load(); announce(t("portal.updates.allRead")); }
    catch { /* shown on the next load */ } finally { readAll.disabled = false; readAll.textContent = t("portal.updates.readAll"); }
  });

  async function load() {
    if (!body.childElementCount) body.appendChild(loadingState(t("portal.loading")));
    body.setAttribute("aria-busy", "true");
    try {
      const r = await call("notify.list", {}, { persistent: true });
      setCounts({ unread: r.unread, open: r.open, urgent: r.urgent });
      lastList = r;
      draw(r);
    } catch {
      const retry = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.retry"));
      retry.addEventListener("click", load);
      clear(shows);
      clear(body).appendChild(h("div", { class: "alert alert-error", role: "alert" }, h("p", {}, t("portal.updates.error")), retry));
    } finally { body.removeAttribute("aria-busy"); }
  }

  function draw(r) {
    clear(body);
    clear(shows);
    body.appendChild(h("p", { class: "updates-summary" },
      h("span", { class: "sum-unread" }, t("portal.updates.unreadCount", { count: String(r.unread) })), " · ",
      h("a", { href: "#/" }, t("portal.updates.openCount", { count: String(r.open) }))));
    readAll.hidden = !r.unread;
    if (!r.notifications.length) {
      body.appendChild(h("div", { class: "empty-state" }, h("p", { class: "muted" }, t("portal.updates.empty"))));
      return;
    }
    /* The panel opens on the work that still needs the person. The finished items (the rows marked Done)
     * sit behind one line; opened, repeats of a kind fold into one row, so the tail stays short however
     * long it has grown (the owner, 23 November 2026). */
    const openItems = r.notifications.filter((n) => !n.resolved);
    const finished = r.notifications.filter((n) => n.resolved);
    if (openItems.length) {
      /* The panel opens on the first five (the owner, 25 November 2026); the rest sit behind one
       * line, drawn the way the finished items' line below is: painted in place and only hidden
       * once pressed, never taken out of the page — a press that removed its own button dropped
       * the focus, and the pop-up read that as the person leaving it. */
      const list = h("ul", { class: "updates-list" }, openItems.slice(0, 5).map((n) => rowFor(n, [n])));
      body.appendChild(list);
      if (openItems.length > 5) {
        const more = h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-expanded": "false" }, t("portal.updates.showMore"));
        const line = h("span", { class: "updates-more-line" }, more);
        more.addEventListener("click", () => {
          for (const n of openItems.slice(5)) list.appendChild(rowFor(n, [n]));
          more.setAttribute("aria-expanded", "true");
          line.hidden = true;
        });
        shows.appendChild(line);
      }
    }
    if (finished.length) {
      /* The line and its fold are painted in place, never redrawn whole: a redraw that took the pressed
       * button out of the page dropped the focus, and the pop-up read that as the person leaving it. */
      const toggle = h("button", { type: "button", class: "btn btn-small btn-quiet" });
      const fold = h("div", {});
      const paint = () => {
        toggle.textContent = showFinished ? t("portal.updates.hideFinished") : t("portal.updates.showFinished", { count: String(finished.length) });
        toggle.setAttribute("aria-expanded", String(showFinished));
        clear(fold);
        if (showFinished) fold.appendChild(h("ul", { class: "updates-list" }, groupFinished(finished).map((members) => rowFor(members[0], members))));
      };
      toggle.addEventListener("click", () => { showFinished = !showFinished; paint(); });
      shows.appendChild(h("span", { class: "updates-finished-line" }, toggle));
      body.appendChild(fold);
      paint();
    }
  }

  /* Finished repeats of a kind fold into one row: the newest of the kind speaks for the fold. */
  function groupFinished(finished) {
    const byKind = new Map();
    for (const n of finished) {
      const group = byKind.get(n.kind);
      if (group) group.push(n); else byKind.set(n.kind, [n]);
    }
    return [...byKind.values()];
  }

  /* One row of the list. A folded row stands for its members: it keeps the newest member's title, date
   * and reason, carries the fold's size on the "N updates" line, and shows a reference only when every
   * member shares it (two applications folded together carry neither one's reference). Opening or
   * dismissing the row acts on every member. */
  function rowFor(n, members) {
    const it = { kind: n.kind, ref: n.ref, ...n.item };
    const title = workTitle(it);
    const ids = members.map((m) => m.id);
    const open = n.href ? h("a", { class: "update-open", href: n.href }, title) : h("span", { class: "update-open" }, title);
    if (n.href) open.addEventListener("click", () => { call("notify.read", { ids }, { persistent: true }).then((x) => setCounts({ ...chrome.counts, unread: x.unread })).catch(() => {}); ctl.close(false); });
    const dismiss = h("button", { type: "button", class: "tool-btn tool-btn-small", "aria-label": t("portal.updates.dismiss", { task: title }), "data-tip": t("portal.updates.dismissTip"),
      html: iconSvg("close", { size: 16, strokeWidth: 2.2 }) });
    dismiss.addEventListener("click", async () => {
      dismiss.disabled = true;
      try {
        let x;
        for (const id of ids) x = await call("notify.dismiss", { id }, { persistent: true });
        setCounts({ ...chrome.counts, unread: x.unread }); li.remove(); announce(t("portal.updates.dismissed")); panel.focus();
      }
      catch { dismiss.disabled = false; }
    });
    const owner = n.item && n.item.owner && !n.item.mine && n.item.owner.name ? t("portal.work.owner.other", { name: n.item.owner.name }) : "";
    const ref = members.every((m) => m.ref === n.ref) ? n.ref : "";
    const updates = members.length > 1 ? members.length : n.updates;
    const li = h("li", { class: `update ${n.unread ? "is-unread" : ""} ${n.resolved ? "is-resolved" : ""}` },
      h("span", { class: "update-dot", "aria-hidden": "true" }),
      h("div", { class: "update-main" },
        n.unread ? h("span", { class: "visually-hidden" }, t("portal.updates.unread")) : null,
        open,
        h("p", { class: "update-meta" },
          ref ? h("span", { "data-data": "" }, ref) : null,
          h("span", { class: `reason reason-${n.reason}` }, t(`portal.updates.reason.${n.resolved ? (n.reason === "taken" ? "taken" : "done") : n.reason}`, { name: n.item && n.item.owner ? n.item.owner.name : "" })),
          owner && !n.resolved ? h("span", {}, owner) : null,
          updates > 1 ? h("span", {}, t("portal.updates.grouped", { count: String(updates) })) : null,
          h("span", { class: "muted" }, formatLocalShort(n.at)),
          it.test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null)),
      dismiss);
    return li;
  }
  return h("div", { class: "tool" }, btn, panel);
}

/* ---------------- More ---------------- */

function moreTool(ctx, { openTour, extraButtons = [] }) {
  const btn = toolButton("grid", t("portal.nav.more"), { id: "more-btn" });
  const all = moreItems(ctx);
  const items = all.filter((i) => !i.tucked);
  const tucked = all.filter((i) => i.tucked);
  const link = (i) => h("li", {}, h("a", { class: "menu-item", href: hrefOf(ctx, i) }, iconSpan(i.icon, 18), h("span", {}, t(i.key))));
  const tour = h("button", { type: "button", class: "menu-item" }, iconSpan("compass", 18), h("span", {}, t("portal.help.tour")));
  const center = h("a", { class: "menu-item", href: "#/help" }, iconSpan("help", 18), h("span", {}, t("portal.help.center")));
  // Coordinators: the walk through a SPILL, from screening to sending, in the tutorial's practice copy (help.js).
  const spill = ctx.can("case.screen") ? h("button", { type: "button", class: "menu-item" }, iconSpan("inbox", 18), h("span", {}, t("portal.help.spill"))) : null;
  // The rare tools, folded: open by themselves when you are on one of them.
  const fold = tucked.length ? h("details", { class: "menu-fold" }, h("summary", { class: "menu-item menu-fold-summary" }, iconSpan("dots", 18), h("span", {}, t("portal.nav.moreTools"))),
    h("ul", {}, tucked.map(link))) : null;
  // Help folded the same way, shut until asked for (the owner, 20 October 2026: "In tools, have help be a collapsed menu by
  // default like more tools is"); the ? in the header and the floating ? still go straight to Help & Tutorials.
  const helpFold = h("details", { class: "menu-fold help-fold" }, h("summary", { class: "menu-item menu-fold-summary" }, iconSpan("help", 18), h("span", {}, t("portal.help.heading"))),
    h("ul", {}, h("li", {}, center), h("li", {}, tour), spill ? h("li", {}, spill) : null));
  // A phone's menu carries the search too: the same search the header's icon opens, not a second one
  // (portal.css shows the row only at a phone's width, where this menu is the phone's menu).
  const searchBtn = h("button", { type: "button", class: "menu-item" }, iconSpan("search", 18), h("span", {}, t("portal.search.open")));
  const panel = h("nav", { class: "popover menu-panel more-panel", id: "more-panel", "aria-label": t("portal.nav.more") },
    h("ul", { class: "menu-search" }, h("li", {}, searchBtn)),
    all.length ? h("p", { class: "menu-head" }, t("portal.nav.tools")) : null,
    items.length ? h("ul", {}, items.map(link)) : null,
    fold,
    helpFold);
  const ctl = popover(panel, [btn, ...extraButtons], { onOpen: () => {
    const here = (location.hash.replace(/^#/, "") || "/").split("?")[0];
    if (fold) fold.open = tucked.some((i) => i.match.test(here));
    helpFold.open = here === "/help";
    const first = [...panel.querySelectorAll("a, button, summary")].find((el) => el.getClientRects().length); if (first) first.focus();   // the first one on show: the search row is hidden off a phone
  } });
  searchBtn.addEventListener("click", () => { ctl.close(false); if (chrome.openSearch) chrome.openSearch(); });
  tour.addEventListener("click", () => { ctl.close(true); openTour(); });
  if (spill) spill.addEventListener("click", () => { ctl.close(true); startTutorial(ctx, "spill"); });
  panel.addEventListener("click", (e) => { if (e.target.closest("a")) ctl.close(false); });
  return h("div", { class: "tool" }, btn, panel);
}

/* ---------------- account ---------------- */


/* Four lines only (the owner, 23 November 2026: the menu felt overwhelming): Your Account, Announcements,
 * Help & Tutorials, Sign Out. Website and Badger Supports Connect stay under the header's globe button
 * (goTool, above), and the tour starts from Help & Tutorials, whose first card is Show Me Around. */
function accountTool(ctx, { signOut }) {
  const me = ctx.me;
  const name = me.person.preferredName || me.person.name;
  // Your name beside your photo, not your role (the owner, 19 October 2026: "I also want this to just say your name and not
  // your role"); the roles are in the menu it opens. Its spoken name is "Account: <name>", which holds the name shown
  // (label in name), so the chip itself is not read twice.
  const btn = h("button", { type: "button", class: "account-btn", "data-tip": t("portal.account.button", { name }) },
    avatar({ id: me.person.id, name, photo: me.person.photo }),
    h("span", { class: "visually-hidden" }, t("portal.account.button", { name })),
    h("span", { class: "chip account-chip", "aria-hidden": "true", "data-data": "" }, name));
  const roles = me.admin ? ["master", ...me.roles] : me.roles;
  const out = h("button", { type: "button", class: "menu-item" }, iconSpan("logout", 18), h("span", {}, t("portal.signout")));
  const nameLine = h("p", { class: "account-name", "data-data": "" }, me.person.name);
  /* A name that is an email address too long for its line wraps at the @ instead of mid-word (the owner,
   * 23 November 2026): the part before the @ keeps the first line, and the @ starts a second line ahead of
   * the domain — his correction the same night: "It should still retain the @ symbol." An address that fits
   * stays on one line with its @, exactly as before — and a name that is not an address is never touched.
   * Measured when the menu opens, the first moment the panel has a width; the split lines keep
   * overflow-wrap so neither can spill past the panel's edge. */
  const fitName = () => {
    const full = me.person.name;
    nameLine.textContent = full;
    nameLine.removeAttribute("aria-label");
    nameLine.style.fontSize = "";
    const at = full.indexOf("@");
    if (at <= 0 || at !== full.lastIndexOf("@") || at === full.length - 1 || /\s/.test(full)) return;
    nameLine.classList.add("account-name-fit");
    const tooLong = nameLine.scrollWidth > nameLine.clientWidth;
    if (!tooLong) { nameLine.classList.remove("account-name-fit"); return; }
    /* Each side of the @ gets a line of its own, the second line carrying the @ itself. Measure both sides
     * as they will render (the domain measured with its @) while the text is held unbroken: a side that is
     * itself too long shrinks (to 72% at most) so it stays whole on its line, rather than breaking mid-word;
     * overflow-wrap on the lines remains the last resort, so nothing spills past the panel. */
    /* Two pixels spare and the percentage rounded down: shrunk text does not narrow in exact proportion,
     * and a side left a hair too wide breaks at its hyphen instead of holding its line. */
    const avail = nameLine.clientWidth - 2;
    nameLine.textContent = full.slice(0, at);
    const localW = nameLine.scrollWidth;
    nameLine.textContent = "@" + full.slice(at + 1);
    const domainW = nameLine.scrollWidth;
    nameLine.classList.remove("account-name-fit");
    const scale = Math.min(1, avail / Math.max(localW, domainW));
    if (scale < 1) nameLine.style.fontSize = `${Math.max(Math.floor(scale * 100), 72)}%`;
    nameLine.replaceChildren(
      h("span", { class: "account-name-line", "aria-hidden": "true" }, full.slice(0, at)),
      h("span", { class: "account-name-line", "aria-hidden": "true" }, "@" + full.slice(at + 1)));
    nameLine.setAttribute("aria-label", full);
  };
  const panel = h("div", { class: "popover menu-panel account-panel", id: "account-panel", role: "group", "aria-label": t("portal.account.heading") },
    h("div", { class: "account-who" }, avatar({ id: me.person.id, name, photo: me.person.photo }, { size: "avatar-lg" }),
      h("div", {}, nameLine,
        roles.length ? h("p", { class: "account-roles" }, h("span", { class: "chip" }, roleTitle(roles))) : null)),
    h("ul", {},
      h("li", {}, h("a", { class: "menu-item", href: "#/account" }, iconSpan("user", 18), h("span", {}, t("portal.account.page")))),
      h("li", {}, h("a", { class: "menu-item", href: "#/announcements" }, iconSpan("bell", 18), h("span", {}, t("portal.announcements.heading")))),
      h("li", {}, h("a", { class: "menu-item", href: "#/help" }, iconSpan("help", 18), h("span", {}, t("portal.help.center")))),
      h("li", {}, out)));
  const ctl = popover(panel, [btn], { onOpen: () => { fitName(); panel.querySelector("a").focus(); } });
  out.addEventListener("click", () => { ctl.close(false); signOut(); });
  panel.addEventListener("click", (e) => { if (e.target.closest("a")) ctl.close(false); });
  return h("div", { class: "tool" }, btn, panel);
}

/* ---------------- search ---------------- */

/* The public website's pages, offered in the same Pages group, marked Website, after the portal's
 * own pages: the portal is where their words are edited, and a supporter reading the site should
 * reach them from here too. `find` carries each page's subject words, so a search for what a page
 * is about finds it, not only a search for its name. The Explore page is listed only while the
 * switch serves it (site/shared/explore.mjs: "off" does not serve it). */
const PUBLIC_PAGES = [
  { path: "/", key: "portal.search.siteHome", find: "write a spill spill form vent home start" },
  { path: "/how-it-works/", key: "home.nav.how.label", find: "how it works process what happens steps" },
  { path: "/confidentiality/", key: "home.nav.confidential.label", find: "confidential private privacy anonymous who sees" },
  { path: "/testimonials/", key: "home.nav.testimonials.label", find: "testimonials quotes stories ratings" },
  { path: "/resources/", key: "home.nav.resources.label", find: "resources support services food housing counseling help" },
  { path: "/explore/", key: "home.nav.explore.label", find: "explore find support topics", explore: true },
  { path: "/get-involved/", key: "home.nav.involved.label", find: "get involved volunteer join recruitment mailing list" },
  { path: "/about/", key: "home.nav.about.label", find: "about who we are badger supports" },
  { path: "/history/", key: "home.nav.history.label", find: "history founded timeline past" },
  { path: "/alumni/", key: "panel.alumni.title", find: "alumni past supporters years" },
  { path: "/changelog/", key: "home.footer.changelog", find: "version history changelog changes updates" },
  { path: "/privacy/", key: "home.footer.privacy", find: "privacy policy data" },
  { path: "/terms/", key: "home.footer.terms", find: "terms of use rules agreement" },
  { path: "/accessibility/", key: "home.footer.accessibility", find: "accessibility statement access needs" },
  { path: "/status/", key: "home.footer.status", find: "status working down uptime broken" },
  { path: "/apply/", key: "portal.search.siteApply", find: "apply application student supporter join training" },
];

/* Pages and settings this person can open, for the search. */
function pagesIndex(ctx) {
  const out = [];
  const add = (group, href, key, extra = "", also = "") => out.push({ group, href, label: t(key), extra, also });
  add("pages", "#/", "portal.nav.today");
  for (const s of SECTIONS) for (const i of sectionItems(ctx, s)) add("pages", hrefOf(ctx, i), i.key, t(s.key));
  // Tabs and menus that moved off the bars, so the search still finds them.
  if (ctx.can("practice.review") && ctx.can("practice.send")) add("pages", "#/practice-send", "portal.nav.practiceSend", t("portal.nav.practiceAdmin"));
  if (ctx.can("membership.year")) add("pages", "#/membership?tab=year", "member.tab.year", t("portal.nav.membership"));
  if (ctx.can("membership.roster")) add("pages", "#/membership?tab=alumni", "member.tab.alumni", t("portal.nav.membership"));
  if (ctx.can("applicants.manage")) add("pages", "#/applicants?imported=1", "applicants.import.heading", t("portal.nav.applicants"));
  // Every Case Queue view, by its own name — the two behind ⋯ and the ones on the bar alike: a view the
  // search cannot name is a view a coordinator cannot jump to. The list mirrors coordinator.js's TABS.
  // Flagged also answers to the words for what it holds: the SPILLs flagged because someone may be at risk.
  if (ctx.can("case.queue")) for (const tab of ["screening", "active", "final", "overdue", "flagged", "done", "junk"])
    add("pages", `#/queue?tab=${tab}`, `coord.queue.tab.${tab}`, t("portal.nav.queue"), tab === "flagged" ? t("coord.queue.tab.flagged.find") : "");
  for (const i of moreItems(ctx)) { const href = hrefOf(ctx, i); if (!out.some((p) => p.href === href && p.label === t(i.key))) add("pages", href, i.key); }
  // Mail's three views, each found by its own name.
  for (const x of MAIL_TABS) if (ctx.can(...x.caps)) add("pages", x.href, x.key, t("portal.nav.mail"));
  add("pages", "#/account", "portal.account.page");
  add("pages", "#/help", "portal.help.center");
  // The same page under the name the manual goes by, so "training" finds it (the owner, 15 November 2026).
  add("pages", "#/help", "portal.search.trainingManual", t("portal.help.center"));
  add("pages", "#/announcements", "portal.announcements.heading");
  for(const tab of OPERATIONS_TABS)if(ctx.can(...tab.caps))add("settings",`#/ops/${tab.id}`,tab.key,t("portal.nav.ops"));
  for (const [tab, cap] of [["site", "content.edit"], ["theme", "content.edit"], ["email", "content.edit"], ["forms", "content.edit"], ["find", "content.edit"], ["practice", "practice.library"], ["feedback", "content.edit"], ["history", "content.edit"]]) {
    if (ctx.can(cap)) add("settings", `#/content?tab=${tab}`, `editor.tab.${tab}`, t("portal.nav.content"));
  }
  // The Forms tab also opens for whoever configures the leadership applications edited there.
  if (ctx.can("advancement.configure") && !ctx.can("content.edit")) add("settings", "#/content?tab=forms", "editor.tab.forms", t("portal.nav.content"));
  if (ctx.me.master) add("settings", "#/account", "portal.master.password.heading", t("portal.account.page"));
  if (ctx.can("availability.own")) add("settings", "#/account", "portal.home.availability.heading", t("portal.account.page"));
  // The website's pages (PUBLIC_PAGES, above): public, so no capability stands in front of them.
  for (const p of PUBLIC_PAGES) {
    if (p.explore && ctx.bundle && ctx.bundle.explore && ctx.bundle.explore.state === "off") continue;
    out.push({ group: "pages", href: p.path, label: t(p.key), extra: t("portal.search.website"), find: p.find });
  }
  return out;
}

function searchTool(ctx) {
  const input = h("input", { type: "search", id: "portal-search", class: "search-input", autocomplete: "off", spellcheck: "false", enterkeyhint: "search",
    placeholder: t("portal.search.placeholder"), "aria-describedby": "search-status", "aria-controls": "search-results" });
  const status = h("p", { class: "visually-hidden", id: "search-status", "aria-live": "polite" });
  const results = h("div", { class: "search-results", id: "search-results", hidden: true });
  const openBtn = toolButton("search", t("portal.search.open"), { class: "tool-btn search-open" });
  const closeBtn = toolButton("close", t("portal.search.close"), { class: "tool-btn search-close" });
  const clearBtn = toolButton("close", t("portal.search.clear"), { class: "tool-btn search-clear" });
  const box = h("div", { class: "search", role: "search" },
    h("label", { class: "visually-hidden", for: "portal-search" }, t("portal.search.label")),
    h("span", { class: "search-icon", "aria-hidden": "true", html: iconSvg("search", { size: 18, strokeWidth: 2.2 }) }),
    input, clearBtn, closeBtn, status, results);
  const wrap = h("div", { class: "tool search-tool" }, openBtn, box);
  let timer = null, seq = 0, last = "";
  /* Say it the way announce() does (lib/dom.js): clear the region, then set the words a beat
   * later — a live region set to the text it already holds says nothing, so a second search with
   * the same count as the one before would never be heard. */
  let sayTimer = null;
  const say = (text) => {
    clearTimeout(sayTimer);
    status.textContent = "";
    if (text) sayTimer = setTimeout(() => { status.textContent = text; }, 30);
  };

  const show = (on) => { results.hidden = !on; };
  const closeAll = () => { show(false); wrap.classList.remove("is-open"); };
  const openSearch = () => { wrap.classList.add("is-open"); input.focus(); };
  openBtn.addEventListener("click", openSearch);
  chrome.openSearch = openSearch;   // the phone's More menu opens this same search (moreTool)
  closeBtn.addEventListener("click", () => { input.value = ""; wrap.classList.remove("has-text"); closeAll(); openBtn.focus(); });
  clearBtn.addEventListener("click", () => { input.value = ""; last = ""; wrap.classList.remove("has-text"); show(false); status.textContent = ""; input.focus(); });
  input.addEventListener("input", () => { wrap.classList.toggle("has-text", !!input.value); clearTimeout(timer); timer = setTimeout(run, 220); });
  input.addEventListener("focus", () => { if (input.value.trim().length >= 2) show(true); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { const a = results.querySelector("a"); if (a) { e.preventDefault(); a.focus(); } }
    if (e.key === "Escape") { e.stopPropagation(); if (input.value) { input.value = ""; wrap.classList.remove("has-text"); show(false); } else closeAll(); }
    if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); run().then(() => { const a = results.querySelector("a"); if (a) a.click(); }); }
  });
  results.addEventListener("keydown", (e) => {
    const links = [...results.querySelectorAll("a, button")];
    const i = links.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? links[i - 1] : input).focus(); }
    if (e.key === "Escape") { e.stopPropagation(); show(false); input.focus(); }
  });
  results.addEventListener("click", (e) => { if (e.target.closest("a")) { closeAll(); input.blur(); } });
  document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) show(false); });
  document.addEventListener("keydown", (e) => {
    // "/" from anywhere that isn't a field jumps to the search.
    if (e.key === "/" && !e.target.closest("input, textarea, select, [contenteditable], dialog")) { e.preventDefault(); wrap.classList.add("is-open"); input.focus(); }
  });

  async function run() {
    const q = input.value.replace(/\s+/g, " ").trim();
    if (q.length < 2) { show(false); say(q ? t("portal.search.tooShort") : ""); return; }
    if (q === last && !results.hidden && !results.querySelector(".alert")) return;
    last = q;
    const mine = ++seq;
    show(true);
    clear(results).appendChild(loadingState(t("portal.search.searching"), "p", "search-note"));
    const local = localMatches(q);
    let r;
    try { r = await call("portal.search", { q }, { persistent: true }); }
    catch {
      if (mine !== seq) return;
      const retry = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.retry"));
      retry.addEventListener("click", () => { last = ""; run(); });
      clear(results).appendChild(h("div", { class: "alert alert-error search-note", role: "alert" }, h("p", {}, t("portal.search.error")), retry));
      draw(q, local, null);
      return;
    }
    if (mine !== seq) return;
    clear(results);
    draw(q, local, r);
  }

  function localMatches(q) {
    // Matched and ranked by the shared matcher (site/shared/search-match.mjs): word forms,
    // word order and small typos all find their page; the best match in each group is first.
    const tasks = rankSearch(q, (chrome.work || []).filter((it) => it.state !== "done" && it.href), (it) => `${workTitle(it)} ${it.ref || ""}`, 6)
      .map((it) => ({ href: it.href, label: workTitle(it), extra: it.ref, test: it.test }));
    const pages = rankSearch(q, chrome.pagesIndex.filter((p) => p.group === "pages"), (p) => `${p.label} ${p.extra || ""} ${p.find || ""} ${p.also || ""}`, 6);
    const settings = rankSearch(q, chrome.pagesIndex.filter((p) => p.group === "settings"), (p) => `${p.label} ${p.extra || ""} ${p.also || ""}`, 6);
    // Someone who edits the text can look for these words in it (Website & Email › Search All Text).
    if (chrome.findText) settings.push({ href: `#/content?tab=find&q=${encodeURIComponent(q)}`, label: t("portal.search.inText", { q }), extra: t("editor.tab.find") });
    return { tasks, pages, settings };
  }

  function draw(q, local, r) {
    // The settings themselves come from the server (their names are not in this bundle); the tabs and
    // tools matched here follow them, and a tab whose address a setting result already names is not
    // repeated. Search All Text stays last, as before.
    const found = r && Array.isArray(r.settings) ? r.settings : [];
    const settings = [...found, ...local.settings.filter((x) => !found.some((s) => s.href === x.href))].slice(0, 8);
    const groups = [
      ["tasks", local.tasks],
      ["spills", r ? r.spills.map((x) => ({ href: x.href, label: x.ref, extra: statusLabel(x.kind === "assignment" ? "assignment" : "case", x.status), test: x.test })) : []],
      ["people", r ? r.people.map((x) => ({ href: x.href, label: x.name, extra: [x.ref, x.kind === "applicant" ? t("portal.search.applicant") : x.kind === "directory" ? roleTitle(x.roles) : t("portal.search.member")].filter(Boolean).join(" · "), test: x.test })) : []],
      ["practice", r ? r.practice.map((x) => ({ href: x.href, label: x.ref, extra: [x.name, statusLabel("practice", x.status)].filter(Boolean).join(" · "), test: x.test })) : []],
      ["resources", r ? r.resources.map((x) => ({ href: x.href, label: x.name, extra: x.category ? (CATEGORY_IDS.has(x.category) ? t(`panel.resources.cat.${x.category}`) : categoryFallback(x.category)) : "" })) : []],
      ["pages", local.pages],
      ["settings", settings],
    ].filter(([, list]) => list.length);
    const total = groups.reduce((n, [, l]) => n + l.length, 0);
    if (!total && r) results.appendChild(h("p", { class: "muted search-note" }, t("portal.search.none", { q })));
    for (const [g, list] of groups) {
      results.appendChild(h("section", { class: "search-group", "aria-labelledby": `sg-${g}` },
        h("h3", { id: `sg-${g}` }, t(`portal.search.group.${g}`)),
        h("ul", {}, list.map((x) => h("li", {}, h("a", { href: x.href },
          h("span", { class: "search-label", "data-data": ["spills", "people", "practice"].includes(g) ? "" : undefined }, x.label),
          x.extra ? h("span", { class: "search-extra", "data-data": "" }, x.extra) : null,
          x.test ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null))))));
    }
    /* What the searcher hears: the count, or — at none — the same words the results show. On the
     * error path (r null) the local matches still count; at none the alert speaks for itself. */
    say(total ? t("portal.search.count", { count: String(total) }) : r ? t("portal.search.none", { q }) : "");
  }
  return wrap;
}

/* ---------------- the short tour ---------------- */

const TOUR_KEY = "spill.tour.v1";
export const tourSeen = () => { try { return localStorage.getItem(TOUR_KEY) === "1"; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* storage unavailable */ } };

export function tourPrompt(ctx, openTour) {
  const staff = ctx.can("case.queue", "applicants.read", "membership.read", "leadership.read", "practice.review", "ops.health", "content.edit");
  if (!staff || tourSeen() || inSandbox()) return null;
  // Plain: the screen's own work has the main button.
  const go = h("button", { type: "button", class: "btn btn-small btn-secondary tour-go" }, t("portal.tour.start"));
  const later = h("button", { type: "button", class: "btn btn-small btn-quiet" }, t("portal.tour.later"));
  const card = h("aside", { class: "card tour-prompt", "aria-labelledby": "tour-prompt-h" },
    h("span", { class: "i tour-i", "aria-hidden": "true", html: iconSvg("compass", { size: 26, strokeWidth: 2 }) }),
    h("div", {}, h("h2", { id: "tour-prompt-h" }, t("portal.tour.promptHeading")), h("p", {}, t("portal.tour.promptBody")), h("div", { class: "btn-row" }, go, later)));
  go.addEventListener("click", () => { markSeen(); card.remove(); openTour(); });
  later.addEventListener("click", () => { markSeen(); card.remove(); announce(t("portal.tour.whereLater")); });
  return card;
}

/* Show Me Around: each stop points at the thing on the screen (coach.js walk()); the phone's tab bar stands in for the
 * header's links where those are hidden. */
export function openTour(ctx) {
  markSeen();
  document.querySelectorAll(".tour-prompt:not(.coach-prompt)").forEach((el) => el.remove());   // offered and taken
  if (document.querySelector("dialog.coach")) return;
  const first = (...sels) => sels.map((q) => document.querySelector(q)).find((el) => el && el.getClientRects().length) || null;
  const stops = [
    { key: "today", find: () => first('#nav a[data-section="today"]', '#tabbar a[data-section="today"]') },
    { key: "places", find: () => first("#nav ul", "#tabbar ul") },
    { key: "updates", find: () => first("#bell-btn") },
    { key: "search", find: () => first(".search-tool .search", ".search-open") },
    ctx.can("content.edit") ? { key: "pencil", find: () => first(".edit-fab") } : null,
    { key: "tutorials", find: () => first("#help-btn", ".tab-more") },
    { key: "helpFab", find: () => first(".help-fab") },
    // Show Me Around again: the account menu (Tools keeps it too, folded under Help).
    { key: "help", find: () => first(".account-btn") },
  ].filter(Boolean);
  walk({
    stops, className: "site-tour", closeLabel: t("portal.tour.close"),
    pos: (n, total) => t("portal.steps.count", { n, total }),
    words: (s) => ({ heading: t(`portal.tour.${s.key}.heading`), html: md(`portal.tour.${s.key}.body`, { tour: t("help.tour.title") }) }),
    locate: (s) => s.find(),
  });
}
