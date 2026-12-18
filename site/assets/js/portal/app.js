/* The portal shell: load published copy, find out who is signed in (the server decides), draw the frame
 * (shell.js: Today, SPILLs, People, search, updates, More, account) from the capabilities the server
 * reports, and route by hash. Screens live in area modules that each export `routes`. Hiding a link is
 * presentation only — every action is authorised again on the server.
 *
 * Moving between pages never blanks the screen: the page being left stays (dimmed, inert, marked busy)
 * until the next is drawn, and an answer for a page already left is dropped (api.js), so the newest
 * page always wins. Back and Forward return to the scroll position each page was left at. */

import { call, loadBundle, navigationStarted, currentNavigation, onNewBuild, inSandbox, callsPending } from "../lib/api.js";
import { setContent, clearMerged, t, md, value, errorText, applyImage, applyImages } from "../lib/content.js";
import { loadPortalData, dropStaffData } from "../lib/staff-data.js";
import { h, clear, openDialog, closeDialog } from "../lib/dom.js";
import { page, loading, done, arrive, cancelArrival, setSkeletonKind, showError, notFound, section, foldCard, badge, notice, field, reqMark, journey, denied, trainingBox, whenShort, announce, roleTitle, startBand, VIEW_AS_RETURN } from "./ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { returnTo } from "/shared/return-path.mjs";
import { localDay, formatDay } from "/shared/time.mjs";
import { routes as supporterRoutes } from "./supporter.js";
import { routes as myFormsRoutes } from "./myforms.js";
import { routes as advancementRoutes, leadershipSection } from "./advancement.js";
import { routes as reminderRoutes } from "./reminders.js";
import { routes as todayRoutes } from "./today.js";
import { routes as peopleRoutes } from "./people.js";
import { routes as coverageRoutes } from "./coverage.js";
import { routes as aiPolicyRoutes, maybeShowAiPolicy } from "./ai-policy.js";
import { routes as concernRoutes } from "./concern.js";
import { loadArea, prefetchAreas } from "./areas.js";
import { routes as helpRoutes } from "./help.js";
import { takeBootMe } from "./boot-me.js";
import { markBooted } from "./boot-screen.js";
import { routes as announcementRoutes } from "./announcements.js";
import { routes as localResourceRoutes } from "./local-resources.js";
import { routes as trainingSessionRoutes } from "./training-sessions.js";
import { routes as setupRoutes } from "./setup.js";
import { running as tutorialRunning } from "./tutorial.js";
import { passkeySection } from "./stepup.js";
import { noteButton } from "../lib/testing.js";
import { stageLogo } from "../lib/logo-motion.js";
import { buildChrome, markChrome, refreshCounts, setWork, sectionItems, SECTIONS, tourPrompt, openTour, hrefOf, onAlerts, onMarks, lastInput } from "./shell.js";
import { trail } from "./trail.js";
import { mountEditFab, unmountEditFab, editorLinks } from "../lib/edit-fab.js";
import { showAnnouncements } from "../lib/announcements.js";
import { maybeShowWelcome, showWelcome } from "./welcome.js";
import { wirePolicyLinks } from "../lib/policy-popup.js";
import { registerFocusOutlineSync, syncFocusOutlineFromAccount } from "../lib/a11y.js";
import { wireBugReports } from "../lib/bug-report.js";
import { renderFundingLine, wireAsmLinks } from "../lib/funding.js";
import { mountCaptcha } from "../lib/captcha.js";
import { wireMailCopy } from "./mail-copy.js";
import { wave } from "../lib/waves.js";
import { photoBlock } from "./photo-upload.js";

/* The core is loaded: the boot has finished, so the shell's boot watchdog
 * stands down (blank-screen fixes, 4 December 2026). */
markBooted();

const ROUTES = [
  ...todayRoutes,
  { pattern: /^\/spills$/, render: (c) => goFirst(c, "spills") },
  { pattern: /^\/account$/, render: renderAccount },
  { pattern: /^\/signin$/, render: (...a) => signinFor()(...a), public: true },
  { pattern: /^\/set-password$/, render: renderSetPassword, public: true },
  ...peopleRoutes, ...coverageRoutes, ...aiPolicyRoutes, ...concernRoutes, ...helpRoutes, ...announcementRoutes, ...localResourceRoutes, ...trainingSessionRoutes, ...setupRoutes,
  ...supporterRoutes, ...reminderRoutes, ...myFormsRoutes, ...advancementRoutes,
  // Coordinator, practice, leadership, membership, applicant, purge, editor, operations, mail and testing pages join
  // this list when one of them is first opened (areas.js).
];

export const ctx = {
  me: null, bundle: null,
  can(...caps) { return !!this.me && caps.some((c) => this.me.caps.includes(c)); },
  async refreshMe() { this.me = await call("me"); if (this.me) await loadPortalData(); renderChrome(); return this.me; },
  navigate(path) { if (location.hash === `#${path}`) route(); else location.hash = path; },
  setWork(r) { setWork(this, r); },
  tourPrompt() { return tourPrompt(this, () => openTour(this)); },
  openTour() { openTour(this); },
  // A tutorial's screens (tutorial.js): drawn at `hash` without a history entry, the header drawn again for whoever
  // the screen is seen as.
  async show(hash, { rebuild = false } = {}) {
    history.replaceState(history.state, "", hash);
    if (rebuild) document.body.dataset.chromeFor = "";
    await route();
  },
  redrawChrome() { renderChrome(); },
  tutorialLeft: false,   // the page a tutorial ended on, while it says so
  goFirst(id) { return goFirst(this, id); },
};

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path, params: new URLSearchParams(query) };
}

/* A section's own address (#/spills, #/people for someone without the overview) opens its first page. */
function goFirst(c, id) {
  const first = sectionItems(c, SECTIONS.find((s) => s.id === id))[0];
  if (!first) return denied();
  history.replaceState(history.state, "", hrefOf(c, first));
  return route();
}

/* SPILL was published again while this tab was open: its scripts are the old ones until it reloads. */
let updated = false;
onNewBuild(() => { updated = true; renderChrome(); });

function renderChrome() {
  const user = document.getElementById("user-area");
  const banners = document.getElementById("banners");
  document.getElementById("brand-text").textContent = t("portal.brand");
  document.getElementById("brand").setAttribute("aria-label", t("portal.brandHome"));
  applyImages(document.querySelector(".portal-header"));
  stageLogo(document.querySelector("#brand img"));
  document.getElementById("skip-link").textContent = t("portal.skip");
  const footer = document.getElementById("footer-links");
  footer.setAttribute("aria-label", t("home.footer.links"));
  for (const id of ["nav", "tabbar"]) document.getElementById(id).setAttribute("aria-label", t("portal.nav.label"));
  for (const a of document.querySelectorAll(".portal-footer [data-copy]")) a.textContent = t(a.dataset.copy);
  renderFundingLine();
  // Built again for someone else, or for a new photo of yours (Account › Change Photo), so the header shows it.
  const who = ctx.me ? `${ctx.me.person.id}@${ctx.me.person.photo || ""}` : null;
  if (document.body.dataset.chromeFor !== String(who) || !ctx.me) {
    document.body.dataset.chromeFor = String(who);
    buildChrome(ctx, { signOut, openTour: () => openTour(ctx) });
    clear(user);
    fab();
  }
  document.body.classList.toggle("signed-in", !!ctx.me);
  // The drawn focus box follows the person's saved choice (the owner, 30 November 2026): the
  // class is on only while Focus Outline is on in their account; every stylesheet rule that
  // draws the box stands behind it, so with it off a click draws nothing.
  document.body.classList.toggle("focus-outline-on", !!(ctx.me && ctx.me.focusOutline));
  // The accessibility panel (lib/a11y.js) holds the one focus-outline control (the owner,
  // 3 December 2026: the setting lives in Accessibility Settings, not on Your Account).
  // While a person is signed in the account value is the authority: it is mirrored into the
  // device store, and the panel switch writes through me.focusOutline.set.
  // In someone else's view (View As / Act As) the panel mirrors the account but does not
  // write it - the choice belongs to the person whose account it is. Signed out, the panel
  // is unregistered and the device value drives the class on its own (lib/a11y.js).
  if (ctx.me && !ctx.me.viewAs && !ctx.me.actingFor) {
    registerFocusOutlineSync(async (on) => {
      const r = await call("me.focusOutline.set", { on });
      if (ctx.me) ctx.me.focusOutline = r.focusOutline;
      return !!r.focusOutline;
    }, !!ctx.me.focusOutline);
  } else if (ctx.me) {
    registerFocusOutlineSync(null);
    syncFocusOutlineFromAccount(!!ctx.me.focusOutline);
  } else {
    registerFocusOutlineSync(null);
  }
  clear(banners);
  if (!ctx.me) return;
  markChrome(ctx, parseHash().path);
  // In a tutorial, the one line that matters: this is the practice copy, and whose view it is.
  if (tutorialRunning.now) {
    banners.appendChild(h("div", { class: "portal-banner portal-banner-tutorial", role: "note" },
      h("span", { class: "i", "aria-hidden": "true", html: iconSvg("flask", { size: 18, strokeWidth: 2.2 }) }),
      h("span", { class: "portal-banner-text" }, t("help.sandbox.banner", tutorialRunning.now))));
    return;
  }
  // Status that matters while working, kept to one slim line each: the words, then any buttons beside them.
  const strip = (cls, text, ...actions) => banners.appendChild(h("div", { class: `portal-banner ${cls}`, role: "note" },
    h("span", { class: "portal-banner-text" }, text), actions.some(Boolean) ? h("span", { class: "portal-banner-actions" }, ...actions) : null));
  // Something that stops SPILLs or email (netlify/lib/domain/alerts.mjs): a red line each, first, while it lasts.
  const alerts = ctx.me.alerts || [];
  for (const a of alerts) strip("portal-banner-alert", alertText(a), ctx.can("ops.health") ? h("a", { class: "btn btn-small btn-secondary", href: "#/ops/health" }, t("portal.alert.check")) : null);
  if (updated) {
    const reload = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.updated.reload"));
    reload.addEventListener("click", () => location.reload());
    strip("portal-banner-update", t("portal.updated"), reload);
  }
  if (ctx.tutorialLeft) {
    const ok = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("help.sandbox.dismiss"));
    ok.addEventListener("click", () => { ctx.tutorialLeft = false; renderChrome(); });
    strip("portal-banner-tutorial", t("help.sandbox.left"), ok);
  }
  if (ctx.me.dev) strip("portal-banner-dev", t("portal.devbanner"));
  // "Add a note" sits here, with the testing tools, rather than in the header.
  if (ctx.me.testing) strip("portal-banner-testing", t("testing.banner"),
    ctx.can("testing.manage") ? h("a", { class: "btn btn-small btn-secondary", href: "#/testing" }, t("testing.banner.tools")) : null,
    noteButton(() => parseHash().path));
  if (ctx.me.actingFor) {
    const back = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.banner.back"));
    back.addEventListener("click", returnToMaster);
    strip("portal-banner-testing", t("testing.banner.as", { name: ctx.me.person.name }), back);
  }
  if (ctx.me.viewAs) {
    const back = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.viewas.back"));
    back.addEventListener("click", exitViewAs);
    strip("portal-banner-viewas", t("portal.viewas.banner", { name: ctx.me.viewAs.name }), back);
  }
  const staff = ctx.can("case.queue", "ops.health", "content.edit", "practice.send");
  if (staff && ctx.me.mail && ctx.me.mail.effective === "paused" && !alerts.some((a) => a.kind === "mail.paused")) strip("", t("portal.paused"));
  if (staff && ctx.me.mail && ctx.me.mail.effective === "test") strip("", t("portal.testmode"));
}

/* An alert in words: the server names the sentence (its key), the browser fills in the time and the reason. */
function alertText(a) {
  const v = a.vars || {};
  return t(a.key, { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])), since: a.since ? whenShort(a.since) : "",
    reason: v.reason ? t(`portal.alert.reason.${v.reason}`) : "" });
}

// A new alert while the portal is open: the red line appears within a minute, and a screen reader hears it once.
onAlerts((added) => { renderChrome(); for (const a of added) announce(alertText(a)); });

/* Testing mode: leave a fictional person's view and return to the master admin account. */
async function returnToMaster() {
  try { await call("testing.return"); }
  catch (e) { showError(e); return; }
  ctx.me = null;
  location.hash = "#/testing";
  route();
}

/* View as: end the view and return to the Admin's own account, landing on the Directory
 * (ui.js › VIEW_AS_RETURN), where the view was started from. The Admin's session was never
 * replaced, so this only closes the view; a view that already ended needs no error. */
async function exitViewAs() {
  try { await call("admin.viewas.end"); }
  catch (e) { if (!e || e.code !== "viewas.none") { showError(e); return; } }
  ctx.me = null;
  location.hash = `#${VIEW_AS_RETURN}`;
  route();
}

/* Editing (content editors): the pencil near the bottom of every page opens the on-page editor, or
 * the fuller tools for website text, forms, colours and emails. A coordinator or the Associate
 * Director without content.edit gets the same pencil for Notes alone (the notes.add signal in
 * me.caps): editorLinks gives them no tool links, and the layer opens notes-only for them
 * (lib/edit-layer.js). Their pencil has no menu: it opens Notes directly, one click (25
 * November 2026). An editor's menu carries a Notes entry beside Edit that opens the layer with
 * Notes already on. In a tutorial it is still the editor's own (not the
 * fictional person's), so a tutorial's words can be changed while it is open. */
let editing = false;
function fab() {
  const me = inSandbox() ? tutorialRunning.self : ctx.me;
  const can = (c) => !!me && (me.caps || []).includes(c);
  if (!me || !(can("content.edit") || can("notes.add"))) { unmountEditFab(); return; }
  mountEditFab({
    onEdit: () => startEditing(),
    onNotes: () => startEditing({ notes: true }),
    notesOnly: can("notes.add") && !can("content.edit"),
    links: editorLinks(can, ""),
  });
}
async function startEditing({ notes = false } = {}) {
  if (editing) return;
  const { openEditLayer } = await import("../lib/edit-layer.js");
  editing = true;
  const layer = await openEditLayer({
    surface: "portal",
    rerender: async () => { renderChrome(); await route({ redraw: true }); },
    onExit: () => { editing = false; renderChrome(); },
    startNotes: notes,
  });
  if (!layer) { editing = false; renderChrome(); }
}

async function signOut() {
  const master = !!(ctx.me && ctx.me.master);
  forgetUnsent();   // what this person had not saved anywhere leaves with them (the unsent store, below)
  try { await call("auth.signout", {}, { persistent: true }); } catch { /* the session may already be gone */ }
  ctx.me = null;
  clearMerged();
  dropStaffData();
  renderChrome();
  if (master && !isAdminPath()) { location.assign("/portal/a"); return; }
  ctx.navigate("/signin?signedout=1");
}

/* The master admin sign-in lives at /portal/a, which nothing links to; /portal/ only offers Connect. */
const isAdminPath = () => /^\/portal\/a\/?$/.test(location.pathname);
const signinFor = () => (isAdminPath() ? renderMasterSignin : renderSignin);

/* Where each page was left, for Back and Forward (kept in the history entry itself). */
let scrollSaver = null;
function keepScroll() {
  clearTimeout(scrollSaver);
  scrollSaver = setTimeout(() => {
    try { history.replaceState({ ...(history.state || {}), y: Math.round(window.scrollY) }, ""); } catch { /* fine */ }
  }, 150);
}

/* Text being written in a page (a reply, a note, changes to text the page started with, such as the
 * screened message) is put back if the person returns to the page, and if the browser is refreshed
 * while they are on it, provided the page starts from the same text as before and nothing has been
 * typed there yet. The store is captured as the person types and kept in this tab's session storage,
 * under the signed-in person's own id: never read for another person, gone when the tab closes, and
 * signing out takes it away. A stepped-in view (View As, or helping as someone) neither reads nor
 * writes it — it is the signed-in person's own. It holds only what has not been saved anywhere; a
 * draft saved with Save Draft is the server's, and saving is untouched by it. */
const unsent = new Map();
const UNSENT_PREFIX = "spill.unsent.v1.";
let unsentLoadedFor = null;
const unsentWho = () => {
  const me = ctx.me;
  if (!me || me.viewAs || me.actingFor || !me.person || !me.person.id) return null;
  return me.person.id;
};
function loadUnsent() {
  const id = unsentWho();
  if (!id || unsentLoadedFor === id) return;
  unsentLoadedFor = id;
  try {
    const kept = JSON.parse(sessionStorage.getItem(UNSENT_PREFIX + id) || "null");
    if (kept && typeof kept === "object" && !Array.isArray(kept)) {
      for (const [hash, fields] of Object.entries(kept)) if (fields && typeof fields === "object" && !unsent.has(hash)) unsent.set(hash, fields);
    }
  } catch { /* storage unavailable: this visit only, as it was */ }
}
function persistUnsent() {
  const id = unsentWho();
  if (!id) return;
  try {
    if (unsent.size) sessionStorage.setItem(UNSENT_PREFIX + id, JSON.stringify(Object.fromEntries(unsent)));
    else sessionStorage.removeItem(UNSENT_PREFIX + id);
  } catch { /* storage unavailable: this visit only, as it was */ }
}
function forgetUnsent() {
  const id = unsentWho();
  unsent.clear();
  unsentLoadedFor = null;
  if (id) { try { sessionStorage.removeItem(UNSENT_PREFIX + id); } catch { /* fine */ } }
}
function rememberUnsent(hash) {
  loadUnsent();
  const fields = [...document.querySelectorAll("#main textarea[id]")].filter((x) => x.value.trim() && x.value !== x.defaultValue && !x.disabled && !x.readOnly);
  if (fields.length) unsent.set(hash, Object.fromEntries(fields.map((x) => [x.id, { value: x.value, from: x.defaultValue }])));
  else unsent.delete(hash);
  persistUnsent();
}
function restoreUnsent(hash) {
  loadUnsent();
  const kept = unsent.get(hash);
  if (!kept) return;
  let put = 0;
  for (const [id, { value, from }] of Object.entries(kept)) {
    const el = document.getElementById(id);
    if (el && el.tagName === "TEXTAREA" && !el.disabled && el.value === el.defaultValue && el.defaultValue === from) { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); put++; }
  }
  unsent.delete(hash);
  persistUnsent();
  if (put) {
    const m = document.getElementById("main");
    m.insertBefore(notice(t("portal.unsentKept"), "info"), m.children[1] || null);
  }
}

/* Pages that keep themselves current (the owner, 20 October 2026: "Be sure that the auto refresh is working"; "Pages update
 * themselves, but I also don't want to be burning throuhg alot of database credits on Netlify"). A list page names the
 * marks it watches (`live` in its route; netlify/lib/live-marks.mjs); the first marks after it is drawn are where it
 * starts, and when one of them moves it is drawn again, quietly (ui.js › arrive `live`): the scroll and the focus stay.
 * Never while someone is in the middle of something on it: a word typed, a choice changed or a fold opened since it was
 * drawn, a dialog or menu open, the focus on one of its controls, text selected, a press in the last few seconds or one
 * still being answered, the page editor or a tutorial. It waits for the next minute's marks instead, and a press or a key
 * on the page while it is being drawn again drops that drawing (the person's press is answered on the page they pressed
 * it on). A drawing that doesn't happen keeps the marks it missed, so the next minute's marks try again. The marks come with the
 * counts the portal asks for anyway, and stop when nobody is there (shell.js › startCounts), so a page that keeps itself
 * current costs no more calls. */
const live = { hash: null, parts: [], base: null, was: null, drawing: false, touched: false, changed: [] };
const LIVE_QUIET_MS = 4000;
function liveBusy() {
  const m = document.getElementById("main");
  const a = document.activeElement;
  if (live.touched || m.getAttribute("aria-busy") === "true" || callsPending()) return true;
  if (document.querySelector("dialog[open], [aria-expanded='true']")) return true;
  if (a && a !== document.body && a !== m && a.id !== "page-title" && m.contains(a)) return true;
  const sel = window.getSelection && window.getSelection();
  if (sel && !sel.isCollapsed && m.contains(sel.anchorNode)) return true;
  if (Date.now() - lastInput() < LIVE_QUIET_MS) return true;
  return inSandbox() || !!tutorialRunning.now || document.body.classList.contains("edit-on");
}
onMarks((marks) => {
  // The session holds (lib/hold.js) watch the same marks: a part that moved drops what it held.
  document.dispatchEvent(new CustomEvent("spill:marks", { detail: marks }));
  if (live.hash !== location.hash || !live.parts.length) return;
  const now = JSON.stringify(live.parts.map((p) => marks[p] ?? null));
  if (live.base === null) { live.base = now; return; }
  if (now === live.base || liveBusy()) return;
  const wasParts = JSON.parse(live.base);
  const nowParts = JSON.parse(now);
  Object.assign(live, { was: live.base, base: now, changed: live.parts.filter((p, i) => nowParts[i] !== wasParts[i]) });
  route({ redraw: true, live: true });
});

/* What a page drawn again by the marks says (SPL-04, 30 November 2026): what arrived, in
 * words — a new SPILL named as one, other new work plainly, the kinds that moved when
 * nothing arrived — and the older sentence only when none of that is known. */
const LIVE_KIND_KEY = { cases: "portal.live.kind.cases", people: "portal.live.kind.people",
  practice: "portal.live.kind.practice", mail: "portal.live.kind.mail", assignments: "portal.live.kind.assignments" };
const joinKinds = (xs) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
function liveUpdateText() {
  const arrived = ctx.workArrived || [];
  const spills = arrived.filter((it) => it.kind === "case.screen");
  if (spills.length === 1) return t("portal.live.spillArrived");
  if (spills.length > 1) return t("portal.live.spillsArrived", { count: String(spills.length) });
  if (arrived.length) return t("portal.live.workArrived");
  const kinds = (live.changed || []).filter((p) => LIVE_KIND_KEY[p]).map((p) => t(LIVE_KIND_KEY[p]));
  if (kinds.length) return t("portal.live.kindsChanged", { kinds: joinKinds(kinds) });
  return t("portal.live.updated");
}
const dropDrawing = () => {
  if (!live.drawing) return;
  navigationStarted();   // its answer never settles (lib/api.js)
  cancelArrival();
  Object.assign(live, { drawing: false, base: live.was, changed: [] });
};
for (const type of ["pointerdown", "keydown"]) document.getElementById("main").addEventListener(type, dropDrawing, true);
// Once the new page is on screen a press is on it, and whatever that page still loads is its own.
document.addEventListener("spill:page", () => { live.drawing = false; });
// A fold opened or shut by someone (its summary pressed), not one a page draws open, which also fires "toggle".
const touched = () => { live.touched = true; };
for (const type of ["input", "change"]) document.getElementById("main").addEventListener(type, touched, true);
document.getElementById("main").addEventListener("click", (e) => { if (e.target.closest("summary")) touched(); }, true);
// What is being written on the page being looked at is captured as it is typed, and once more as the
// page goes away, so a refresh — not only leaving the page and returning — puts it back (above).
let unsentSaver = null;
document.getElementById("main").addEventListener("input", (e) => {
  if (!e.target || e.target.tagName !== "TEXTAREA") return;
  clearTimeout(unsentSaver);
  unsentSaver = setTimeout(() => rememberUnsent(location.hash), 750);
});
window.addEventListener("pagehide", () => rememberUnsent(location.hash));

let lastHash = location.hash;
let routed = false;
let announced = false;
let welcomed = false;
const pathOf = (hash) => (hash.replace(/^#/, "") || "/").split("?")[0];
async function route({ redraw = false, live: itself = false } = {}) {
  const { path, params } = parseHash();
  const seq = navigationStarted();
  live.drawing = itself;
  ctx.workArrived = null;   // a drawing that brings the work list sets it afresh (shell.js > setWork)
  if (itself) arrive({ scrollY: window.scrollY, live: true });
  else if (!redraw) {
    // A page's pop-up goes with its page: the browser's Back button, or a link inside one, left it over the next page.
    // (A tutorial's card stays: it moves the page beneath it.)
    for (const d of document.querySelectorAll("body > dialog[open]:not([data-keep-open])")) d.close();
    // The line saying a tutorial was left goes once the next page opens.
    if (ctx.tutorialLeft && ctx.tutorialLeft !== location.hash) ctx.tutorialLeft = false;
    if (lastHash !== location.hash) rememberUnsent(lastHash);
    // Another view of the same page (a tab, a filter, the next template) keeps your place (ui.js › arrive).
    const samePage = routed && pathOf(lastHash) === path;
    arrive(samePage ? { scrollY: window.scrollY, quiet: true } : { scrollY: (history.state && history.state.y) || 0 });
  }
  routed = true;
  lastHash = location.hash;
  document.body.classList.remove("is-signin");
  const find = () => ROUTES.map((r) => ({ r, m: r.pattern.exec(path) })).find((x) => x.m);
  let match = find();
  setSkeletonKind(match && match.r.public ? "signin" : "page");
  if (!ctx.me && !(match && match.r.public)) {
    loading();
    try { ctx.me = takeBootMe() || (await call("me")); }
    catch (e) {
      if (seq !== currentNavigation()) return;
      ctx.me = null;
      renderChrome();
      done();
      return signinFor()(ctx, [], signinParams(e), returnTo(path, params));
    }
  }
  // The portal's internal words (the split, 15 November 2026): the published files carry public
  // copy only, so a signed-in person's words arrive now, before anything draws. A failure is a
  // fault, not a shrug (blank-screen fixes, 4 December 2026): without the words every page would
  // draw as empty boxes, so the failed-page state answers instead — its own words ship in the
  // public bundle, so it can always speak — and nothing further on this route, pop-ups
  // included, opens until the words are in. Trying again asks for the words afresh
  // (lib/staff-data.js drops its cached promise on a failure).
  if (ctx.me) {
    try { await loadPortalData(); }
    catch (e) {
      if (seq !== currentNavigation()) return;
      // A refusal of the person is not a words fault: the session ended between the boot's
      // check and this call. Fall through as the portal always has — the page's own call
      // names the same code, and the router's answer to it is the sign-in send. The failed
      // page here would only loop: Try Again would ask, and be refused, the same way.
      if (e && (e.code === "auth.required" || e.code === "auth.expired")) console.error("portal content:", e);
      else { live.drawing = false; return screenFailed(e); }
    }
  }
  renderChrome();
  // The portal's announcements (Tools › Announcements), once a visit, for whoever is signed in.
  // While Development Mode is on, the testing-mode announcement (the owner, 29 November 2026) goes
  // first among the pop-ups: one of them in every way — the same pop-up, the same close, shown on
  // arrival and again on a reload, never while clicking through pages — only its words are the
  // portal's own (testing.announce.*), kept on the Development Mode screen, not in the list.
  if (ctx.me && !announced) {
    announced = true;
    const list = [...(ctx.me.announcements || [])];
    if (ctx.me.testing) list.unshift({ id: "testing-mode", style: "popup", look: "plain", title: t("testing.announce.heading"), body: value("testing.announce.body"), link: null });
    showAnnouncements(list, { limit: 1 });   // one pop-up on arrival; the rest wait for a later visit
  }
  // The welcome pop-up (the owner, 24 November 2026): on Today, once a visit, until the person
  // dismisses it for good — and never over a tutorial, or over someone else's view of the portal
  // (View As / Act As), where a dismissal would be written on the wrong person's record.
  if (ctx.me && path === "/" && !welcomed && !inSandbox() && !ctx.me.viewAs && !ctx.me.actingFor) { welcomed = true; maybeShowWelcome(ctx); }
  if (!inSandbox()) trail.onRoute(path);
  // An area only some roles open loads the first time one of its pages is asked for (areas.js). The page being left stays,
  // busy, meanwhile; a newer navigation wins; a load that fails (offline) shows Try Again, as a page that failed does.
  const area = loadArea(path, (routes) => ROUTES.push(...routes));
  if (area) {
    if (!itself) loading();
    try { await area; }
    catch (e) {
      if (seq !== currentNavigation()) return;
      live.drawing = false;
      return screenFailed(e);
    }
    if (seq !== currentNavigation()) return;
    match = find();
    setSkeletonKind(match && match.r.public ? "signin" : "page");
  }
  if (!match) return notFound();
  // A page for roles this person doesn't hold: say so, without asking the server for its data first. The
  // server counts it for whoever looks after roles (Refused recently), once it agrees; IDs in the address
  // are left out.
  if (match.r.caps && !ctx.can(...match.r.caps)) {
    const where = path.split("/").map((x) => (!x || /^[a-z-]+$/.test(x) ? x : ":id")).join("/").slice(0, 61);
    call("portal.refused", { page: where, needs: match.r.caps }, { persistent: true }).catch(() => {});
    return denied({ code: "perm.denied", body: { needs: match.r.caps } });
  }
  if (!itself) loading();
  try {
    await match.r.render(ctx, match.m.slice(1), params);
    if (seq === currentNavigation()) {
      live.drawing = false;
      // What this page watches, from the marks after this drawing (live, above).
      if (!itself) Object.assign(live, { hash: location.hash, parts: match.r.live || [], base: null, changed: [] });
      else announce(liveUpdateText());
      live.touched = false;
      restoreUnsent(location.hash);
      const head = document.getElementById("page-title");
      // A heading with tools beside it sits inside a .title-row (ui.js > titleTools). The banners go under
      // the whole row, never inside it: inside, a banner took the row's middle and the heading — the one
      // item that may shrink — was crushed to a sliver and broke mid-word.
      const anchor = head ? head.closest(".title-row") || head : null;
      // Every Student Supporter agrees to the Badger SPILL AI Policy: a pop-up they have to
      // clear, on whatever page they land on, until they have (the owner, 25 November 2026 --
      // it replaced the banner that used to sit above each page).
      if (!inSandbox()) maybeShowAiPolicy(ctx, path, signOut);
      // The areas this person can open load while the browser is idle, so the first click into one
      // does not wait on its code (areas.js › prefetchAreas; it starts once per visit).
      if (ctx.me) prefetchAreas((cap) => ctx.can(cap), (routes) => ROUTES.push(...routes));
    }
  } catch (e) {
    if (seq !== currentNavigation()) return;
    live.drawing = false;
    // A page that couldn't draw itself again stays as it was; the next marks, or a click, try again.
    if (itself) { cancelArrival(); live.base = live.was; return; }
    if (e && ["auth.required", "auth.expired", "auth.revalidate_failed", "auth.no_spill_access", "auth.inactive", "auth.suspended", "auth.banned"].includes(e.code)) {
      ctx.me = null; renderChrome(); done();
      return signinFor()(ctx, [], signinParams(e, { plain: true }), returnTo(path, params));
    }
    if (e && e.code === "perm.denied") return denied(e);
    screenFailed(e);
  }
}

/* A page that couldn't be drawn, or whose code couldn't be fetched: what happened, and Try Again. */
function screenFailed(e) {
  console.error("portal screen failed:", e);
  const retry = h("button", { type: "button", class: "btn btn-primary" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("refresh", { size: 18, strokeWidth: 2.2 }) }), h("span", {}, t("portal.retry")));
  // Trying again arrives at the page afresh: its heading takes the focus, whichever browser pressed it.
  retry.addEventListener("click", () => { arrive({ scrollY: 0 }); route({ redraw: true }); });
  page(t("portal.failed.heading"), h("section", { class: "card" }, h("p", {}, t("portal.failed.body")), h("div", { class: "btn-row" }, retry, h("a", { class: "btn btn-secondary", href: "#/" }, t("portal.failed.today")))));
  showError(e);
}

/* ---------------- sign-in ---------------- */

/* /portal/a: the master admin sign-in — an account name and a password, nothing else. The fields are the
 * same rounded entry as the homepage's email; the password can be shown while typing; a password
 * manager can fill both (named, with the usual autocomplete hints); pasting works; Enter signs in. The
 * server answers every failure the same way (and limits attempts); when the deployment isn't set up it
 * names the missing settings. After two failures against the account the server also asks for the
 * verification check (the CAPTCHA gate): the reply names it, and only then does the check appear. */
async function renderMasterSignin(c, _m, params = new URLSearchParams()) {
  done();
  const user = h("input", { type: "text", id: "master-user", name: "username", class: "entry", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 80 });
  const pass = h("input", { type: "password", id: "master-password", name: "password", class: "entry", autocomplete: "current-password", required: true, maxlength: 200 });
  const eye = h("button", { type: "button", class: "entry-eye", "aria-pressed": "false", "aria-controls": "master-password" });
  const drawEye = () => {
    const shown = pass.type === "text";
    eye.setAttribute("aria-pressed", String(shown));
    eye.setAttribute("aria-label", shown ? t("portal.signin.master.hide") : t("portal.signin.master.show"));
    eye.dataset.tip = eye.getAttribute("aria-label");
    eye.innerHTML = iconSvg(shown ? "eyeoff" : "eye", { size: 20, strokeWidth: 2 });
  };
  eye.addEventListener("click", () => { pass.type = pass.type === "password" ? "text" : "password"; drawEye(); pass.focus(); });
  drawEye();
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  /* The verification check, mounted only when a reply names it (the gate, above). Each attempt needs
   * a fresh token — the check's tokens work once — so it is reset after every try. */
  const captchaBox = h("div", { class: "captcha-box master-captcha", hidden: true });
  let captcha = null;
  let captchaToken = "";
  const showCaptcha = (key) => {
    captchaBox.hidden = false;
    if (!captcha) captcha = mountCaptcha(captchaBox, key || "", (tok) => { captchaToken = tok; }, { id: "master-captcha" });
  };
  const label = h("span", {}, t("portal.signin.master.submit"));
  const submit = h("button", { type: "submit", class: "btn btn-primary signin-connect" }, h("span", { class: "btn-spinner", "aria-hidden": "true" }), label);
  const err = params.get("error");
  const heading = h("h1", { tabindex: "-1", id: "page-title", class: "signin-heading" }, t("portal.signin.master.heading"));
  const problem = (input, text) => {
    for (const i of [user, pass]) i.removeAttribute("aria-invalid");
    if (input) input.setAttribute("aria-invalid", "true");
    clear(out).appendChild(h("div", { class: "alert alert-error", role: "alert" }, text));
  };
  const form = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
    field("master-user", t("portal.signin.master.user"), user),
    h("div", { class: "field" }, h("label", { for: "master-password" }, t("portal.signin.master.password"), " ", reqMark()), h("div", { class: "entry-wrap" }, pass, eye)),
    captchaBox,
    h("div", { class: "signin-actions" }, submit), out);
  for (const i of [user, pass]) i.addEventListener("input", () => { i.removeAttribute("aria-invalid"); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!user.value.trim()) { problem(user, t("portal.signin.master.needUser")); user.focus(); return; }
    if (!pass.value) { problem(pass, t("portal.signin.master.needPassword")); pass.focus(); return; }
    if (captcha && !captchaToken) { problem(null, errorText("captcha.required")); return; }
    clear(out);
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    form.classList.add("is-busy");
    for (const i of [user, pass]) i.readOnly = true;
    label.textContent = t("portal.signin.master.working");
    try {
      await call("auth.master", { user: user.value, password: pass.value, ...(captchaToken ? { captchaToken } : {}) }, { persistent: true });
      label.textContent = t("portal.signin.master.opening");
      location.replace("/portal/#/");
      return;
    } catch (x) {
      pass.value = "";
      if (x.code === "config.missing" && x.body && Array.isArray(x.body.missing)) problem(null, t("portal.signin.master.missing", { names: x.body.missing.join(", ") }));
      else { showError(x, out); pass.setAttribute("aria-invalid", "true"); }
      if (x.body && x.body.captchaRequired) showCaptcha(x.body.captchaSiteKey);
      if (captcha) captcha.reset();
      (user.value ? pass : user).focus();
    }
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
    form.classList.remove("is-busy");
    for (const i of [user, pass]) i.readOnly = false;
    label.textContent = t("portal.signin.master.submit");
  });
  /* The two code doors (lib/master-codes.mjs), folded under the sign-in form: activation for an
   * account's first sign-in, recovery for a forgotten password. Each fold is the sign-in form's
   * shape — account, the code, a new password — and the server answers their failures the same
   * way it answers the sign-in's, CAPTCHA gate included, so each fold carries the check too,
   * shown when a reply names it. A spent activation opens the first session, like the sign-in;
   * a spent recovery sets the password and leaves the person to sign in with it. */
  const codeFold = ({ idp, summary, action, doneNote = "" }) => {
    const fUser = h("input", { type: "text", id: `${idp}-user`, class: "entry", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 80 });
    const fCode = h("input", { type: "text", id: `${idp}-code`, class: "entry", autocomplete: "one-time-code", autocapitalize: "characters", spellcheck: "false", required: true, maxlength: 60 });
    const fPass = h("input", { type: "password", id: `${idp}-password`, class: "entry", autocomplete: "new-password", required: true, maxlength: 200 });
    const fOut = h("div", { "aria-live": "polite", class: "signin-out" });
    const fCaptchaBox = h("div", { class: "captcha-box master-captcha", hidden: true });
    let fCaptcha = null, fToken = "";
    const fShowCaptcha = (key) => { fCaptchaBox.hidden = false; if (!fCaptcha) fCaptcha = mountCaptcha(fCaptchaBox, key || "", (tok) => { fToken = tok; }, { id: `${idp}-captcha` }); };
    const fSubmit = h("button", { type: "submit", class: "btn btn-primary" }, t("portal.signin.master.codeSubmit"));
    const fForm = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
      field(`${idp}-user`, t("portal.signin.master.user"), fUser),
      field(`${idp}-code`, t("portal.signin.master.code"), fCode),
      field(`${idp}-password`, t("portal.signin.master.newPassword"), fPass),
      fCaptchaBox,
      h("div", { class: "signin-actions" }, fSubmit), fOut);
    fForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!fUser.value.trim()) { fUser.focus(); return; }
      if (!fCode.value.trim()) { fCode.focus(); return; }
      if (!fPass.value) { fPass.focus(); return; }
      if (fCaptcha && !fToken) { clear(fOut).appendChild(h("div", { class: "alert alert-error", role: "alert" }, errorText("captcha.required"))); return; }
      clear(fOut);
      fSubmit.disabled = true;
      try {
        await call(action, { user: fUser.value, code: fCode.value, password: fPass.value, ...(fToken ? { captchaToken: fToken } : {}) }, { persistent: true });
        if (action === "auth.master.activate") { location.replace("/portal/#/"); return; }
        fCode.value = ""; fPass.value = "";
        clear(fOut).appendChild(notice(doneNote));
      } catch (x) {
        showError(x, fOut);
        if (x.body && x.body.captchaRequired) fShowCaptcha(x.body.captchaSiteKey);
        if (fCaptcha) fCaptcha.reset();
      }
      fSubmit.disabled = false;
    });
    const fold = h("details", { class: "fold" }, h("summary", {}, summary), h("div", { class: "fold-body stack" }, fForm));
    fold.addEventListener("toggle", () => { if (fold.open && !fUser.value) fUser.value = user.value; });
    return fold;
  };
  const activateFold = codeFold({ idp: "master-activate", summary: t("portal.signin.master.activateSummary"), action: "auth.master.activate" });
  const recoverFold = codeFold({ idp: "master-recover", summary: t("portal.signin.master.recoverSummary"), action: "auth.master.recover", doneNote: t("portal.signin.master.recovered") });
  const formCol = h("div", { class: "signin-formcol" },
    heading,
    err ? h("div", { class: "alert alert-error", role: "alert" }, (await import("../lib/content.js")).errorText(err) + (params.get("ref") ? ` ${t("portal.reference", { id: params.get("ref") })}` : "")) : null,
    params.get("signedout") ? notice(t("portal.signin.signedOut")) : null,
    h("div", { class: "signin-lede", html: md("portal.signin.master.body") }),
    form,
    activateFold,
    recoverFold,
    h("p", { class: "signin-alt" }, h("a", { href: "/portal/" }, t("portal.signin.master.connect"))));
  const masterLogo = h("img", { class: "signin-logo", src: "/assets/img/logo-wide-480.webp", srcset: "/assets/img/logo-wide-480.webp 480w, /assets/img/logo-wide-720.webp 720w", sizes: "240px", alt: "", width: 240, height: 164 });
  applyImage(masterLogo, "portal.brandImage");
  const pane = h("div", { class: "signin-pane" },
    stageLogo(masterLogo),
    h("p", { class: "signin-secure" }, h("span", { class: "signin-tick", html: iconSvg("shield", { size: 22, strokeWidth: 2.1 }) }), h("span", {}, t("portal.signin.master.security"))));
  const back = h("a", { class: "back-link", href: "/" }, h("span", { class: "back-link-icon", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, t("portal.signin.home")));
  clear(document.getElementById("main")).appendChild(h("div", { class: "signin-wrap" }, back, h("div", { class: "card signin-card" }, formCol, pane)));
  document.title = `${t("portal.signin.master.heading")} · ${t("portal.meta.title")}`;
  document.body.classList.add("is-signin");
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

/* /portal/#/set-password: the page a set-password link opens (standalone identity, Phase 2 W2).
 * The link carries a one-time token (providers/standalone-accounts.mjs); this page asks for the
 * new password and nothing else, and setting it signs the person in. The form is the master
 * sign-in's shape. On a Connect instance the action behind it refuses as not set up, so the
 * page can be reached but never used. */
async function renderSetPassword(c, _m, params = new URLSearchParams()) {
  done();
  const token = params.get("token") || "";
  const pass = h("input", { type: "password", id: "setpass-password", name: "password", class: "entry", autocomplete: "new-password", required: true, maxlength: 256 });
  const eye = h("button", { type: "button", class: "entry-eye", "aria-pressed": "false", "aria-controls": "setpass-password" });
  const drawEye = () => {
    const shown = pass.type === "text";
    eye.setAttribute("aria-pressed", String(shown));
    eye.setAttribute("aria-label", shown ? t("portal.signin.master.hide") : t("portal.signin.master.show"));
    eye.dataset.tip = eye.getAttribute("aria-label");
    eye.innerHTML = iconSvg(shown ? "eyeoff" : "eye", { size: 20, strokeWidth: 2 });
  };
  eye.addEventListener("click", () => { pass.type = pass.type === "password" ? "text" : "password"; drawEye(); pass.focus(); });
  drawEye();
  const out = h("div", { "aria-live": "polite", class: "signin-out" });
  const label = h("span", {}, t("portal.setpassword.submit"));
  const submit = h("button", { type: "submit", class: "btn btn-primary signin-connect" }, h("span", { class: "btn-spinner", "aria-hidden": "true" }), label);
  const heading = h("h1", { tabindex: "-1", id: "page-title", class: "signin-heading" }, t("portal.setpassword.heading"));
  const problem = (input, text) => {
    pass.removeAttribute("aria-invalid");
    if (input) input.setAttribute("aria-invalid", "true");
    clear(out).appendChild(h("div", { class: "alert alert-error", role: "alert" }, text));
  };
  const form = h("form", { class: "stack master-form", novalidate: true, method: "post", action: "#" },
    h("div", { class: "field" }, h("label", { for: "setpass-password" }, t("portal.setpassword.password"), " ", reqMark()), h("div", { class: "entry-wrap" }, pass, eye)),
    h("div", { class: "signin-actions" }, submit), out);
  pass.addEventListener("input", () => { pass.removeAttribute("aria-invalid"); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pass.value) { problem(pass, t("portal.setpassword.needPassword")); pass.focus(); return; }
    clear(out);
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    form.classList.add("is-busy");
    pass.readOnly = true;
    label.textContent = t("portal.setpassword.working");
    try {
      await call("auth.local.set", { token, password: pass.value }, { persistent: true });
      location.replace("/portal/#/");
      return;
    } catch (x) {
      pass.value = "";
      showError(x, out);
      pass.setAttribute("aria-invalid", "true");
      pass.focus();
    }
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
    form.classList.remove("is-busy");
    pass.readOnly = false;
    label.textContent = t("portal.setpassword.submit");
  });
  const formCol = h("div", { class: "signin-formcol" },
    heading,
    h("div", { class: "signin-lede", html: md("portal.setpassword.body") }),
    form);
  const back = h("a", { class: "back-link", href: "/" }, h("span", { class: "back-link-icon", html: iconSvg("back", { size: 18, strokeWidth: 2.4 }) }), h("span", {}, t("portal.signin.home")));
  clear(document.getElementById("main")).appendChild(h("div", { class: "signin-wrap" }, back, h("div", { class: "card signin-card signin-card-one" }, formCol)));
  document.title = `${t("portal.setpassword.heading")} · ${t("portal.meta.title")}`;
  document.body.classList.add("is-signin");
  window.scrollTo(0, 0);
  heading.focus({ preventScroll: true });
}

/* The member sign-in is a pop-up over the home page (the owner, preview v6, 14 November 2026; the
 * pop-up itself is index.html + home.js › setupSigninPop, styled in base.css). This route sends the
 * visitor there with the pop-up open, carrying the error, the signed-out line and where signing in
 * returns to — so the route, its tests and the tutorial still address the same screen, in the form
 * the owner approved. The master sign-in below stays a page of its own. (An in-shell sign-in page
 * drawn here instead, 26 November 2026, was reverted the same day: without this send the pop-up
 * never shows.) */
/* `next` is the page that asked for sign-in, with its tab or filter (/shared/return-path.mjs); #/signin itself returns to Today. */
/* The sign-in page's parameters for a failed call: the error, and its reference when the
 * answer carried one (the error-reference scheme, 4 December 2026), so the page can show
 * the reference under the error. `plain`: name even the two quiet codes (the auth-error
 * branch below names auth.required like any other). */
const signinParams = (e, { plain = false } = {}) => {
  const p = new URLSearchParams();
  if (e && e.code && (plain || (e.code !== "auth.required" && e.code !== "auth.expired"))) p.set("error", e.code);
  if (p.get("error") && e.body && e.body.reference) p.set("ref", e.body.reference);
  return p;
};

async function renderSignin(_c, _m, params = new URLSearchParams(), next = returnTo("/")) {
  const q = new URLSearchParams({ signin: "1" });
  if (params.get("error")) q.set("error", params.get("error"));
  if (params.get("error") && params.get("ref")) q.set("ref", params.get("ref"));
  if (params.get("signedout")) q.set("signedout", "1");
  if (next) q.set("next", next);
  location.assign(`/?${q.toString()}`);
}

/* ---------------- your account ---------------- */

/* Who you are here, the roles SPILL has for you, your own readiness and availability, and (master admin)
 * your password. The work itself is on Today. */
async function renderAccount(c, _m, params) {
  const me = await c.refreshMe();
  const parts = [];

  if (me.pendingRoles && me.pendingRoles.length) {
    // A confirmed Associate Director or a master admin confirms every role (roles.mjs › mayConfirm).
    parts.push(section(t("portal.roles.label"),
      h("ul", {}, me.pendingRoles.map((r) => h("li", {}, r === "spill_admin" ? t("portal.role.pendingAdmin") : r === "spill_admin_title" ? t("portal.role.pendingAdminTitle") : t("portal.role.pending", { role: t(`portal.role.${r}`) }))))));
  }

  const roles = me.admin ? ["master", ...me.roles] : me.roles;
  const roleList = roles.length ? h("div", { class: "cluster" }, h("span", { class: "badge badge-primary" }, roleTitle(roles))) : null;
  // The header card (the owner's chosen design, 22 November 2026 — the tighter head band
  // with the status row set in a panel of its own): your photo and the details Connect
  // syncs, then one status row — availability on the left, readiness progress and the away
  // summary on the right. The card's own heading names the profile for screen readers; on
  // screen your name is the heading, so it is not repeated as a row of the list. Your photo
  // is changeable here and goes to your Connect profile too (photo-upload.js).
  const [photoFace, photoTools] = photoBlock(me, { onSaved: async () => { await c.refreshMe(); route({ redraw: true }); } });
  const detailPairs = [
    me.person.email ? [t("portal.home.profile.email"), me.person.email] : null,
    me.person.pronouns ? [t("portal.home.profile.pronouns"), me.person.pronouns] : null,
    me.person.ssid ? [t("portal.home.profile.ssid"), me.person.ssid] : null,
  ].filter(Boolean);
  const nameHead = h("h3", { class: "plain-head acct-name" }, me.person.name);
  const headZone = h("div", { class: "acct-head" }, photoFace,
    h("div", { class: "acct-info" },
      nameHead,
      roleList,
      h("dl", { class: "profile-list" },
        ...detailPairs.map(([k, v]) => [h("dt", {}, k), h("dd", { "data-data": "" }, v)])),
      h("div", { html: md("portal.home.profile.body") }),
      photoTools));

  // The away summary in the status row: the same ranges the Away Dates fold below edits, one per line,
  // drawn again whenever that fold's list is (awaySection reports each answer through drawAwaySummary).
  const awayToday = localDay(new Date());
  const awaySummary = h("div", { class: "acct-away" });
  const drawAwaySummary = (ranges) => {
    const rs = ranges || [];
    if (!rs.length) { awaySummary.replaceChildren(); return; }
    const rangeText = (r) => (r.startsOn === r.endsOn ? formatDay(r.startsOn)
      : t("portal.home.away.range", { from: formatDay(r.startsOn), to: formatDay(r.endsOn) }));
    awaySummary.replaceChildren(
      h("p", { class: "acct-away-label" }, h("strong", {}, t("coord.coverage.awayLabel"))),
      ...rs.map((r) => h("p", { class: "acct-away-line" }, h("span", { "data-data": "" }, rangeText(r)),
        r.startsOn <= awayToday ? h("span", { class: "badge badge-accent" }, t("portal.home.away.now")) : null)));
  };
  drawAwaySummary(me.away || []);

  let readinessProgress = null, readinessFold = null;
  if (me.readiness) {
    const rd = me.readiness;
    // A checklist: a tick when done, the step's number while it waits, a dash when not required this year.
    const rows = ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"].map((k) => {
      const r = rd.requirements[k];
      return { key: k, label: t(`portal.home.readiness.${k}`), state: r.done ? "done" : r.required ? "todo" : "na" };
    });
    if (me.aiPolicy) rows.splice(3, 0, { key: "ai_policy", label: t("portal.home.readiness.ai_policy"), state: me.aiPolicy.agreed ? "done" : "todo" });
    rows.push({ key: "activation", label: t("portal.home.readiness.activation"), state: rd.annualStatus === "Active" ? "done" : "todo" });
    /* A step still to do is a link to where it is done (the workflow review, 3 December 2026):
     * the forms on My Forms, the agreement on its own page, training at the session's
     * sign-up when there is one session to join. Practice and activation wait on someone else,
     * so they stay plain words. */
    const trainingDest = me.training && !me.training.mine && me.training.options.length === 1 && me.training.options[0].signupUrl
      ? { href: me.training.options[0].signupUrl, ext: true } : null;
    const DEST = { training: trainingDest, ai_policy: { href: "#/ai-policy" },
      ...(c.can("forms.own") ? Object.fromEntries(["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"].map((k) => [k, { href: "#/myforms" }])) : {}) };
    const counted = rows.filter((r) => r.state !== "na");
    const doneN = counted.filter((r) => r.state === "done").length;
    let n = 0;
    const items = rows.map((r) => {
      if (r.state !== "na") n += 1;
      const mark = r.state === "done" ? h("span", { class: "ready-mark", "aria-hidden": "true", html: iconSvg("check", { size: 16, strokeWidth: 3 }) })
        : h("span", { class: "ready-mark", "aria-hidden": "true" }, r.state === "todo" ? String(n) : "–");
      const word = r.state === "done" ? t("portal.home.readiness.done") : r.state === "todo" ? t("portal.home.readiness.todo") : t("portal.home.readiness.notRequired");
      const dest = r.state === "todo" ? DEST[r.key] : null;
      const labelEl = dest ? h("a", { class: "ready-label", href: dest.href, ...(dest.ext ? { target: "_blank", rel: "noopener" } : {}) }, r.label) : h("span", { class: "ready-label" }, r.label);
      return h("li", { class: `ready-${r.state}` }, mark, h("span", { class: "ready-text" }, labelEl, h("span", { class: "ready-state" }, word)));
    });
    const pct = counted.length ? Math.round((doneN / counted.length) * 100) : 0;
    const progress = h("div", { class: "ready-progress" },
      h("p", { class: "ready-progress-label" }, h("strong", {}, t("portal.home.readiness.progress", { done: String(doneN), total: String(counted.length) })), " ", badge("practice", me.stage)),
      h("div", { class: "ready-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(counted.length), "aria-valuenow": String(doneN),
        "aria-label": t("portal.home.readiness.progress", { done: String(doneN), total: String(counted.length) }) }, h("span", { style: `transform:scaleX(${pct / 100})` })));
    const formsLeft = c.can("forms.own") && ["topic_form", "resource_form", "onboarding_form", "rrr", "agreement"].some((k) => rd.requirements[k] && rd.requirements[k].required && !rd.requirements[k].done);
    readinessProgress = progress;
    readinessFold = foldCard(t("portal.home.readiness.heading", { year: rd.year }), false, h("ul", { class: "readiness-list" }, items), trainingBox(me.training),
      formsLeft ? h("p", {}, h("a", { class: "btn btn-primary btn-glow", href: "#/myforms" }, t("portal.home.readiness.forms"))) : null);
  }

  let availCell = null, awayFold = null;
  if (c.can("availability.own")) {
    const toggle = h("input", { type: "checkbox", id: "availability", checked: me.readiness && me.readiness.availability === "Available" });
    const status = h("div", { "aria-live": "polite" });
    toggle.addEventListener("change", async () => {
      toggle.disabled = true;
      try { const r = await call("supporter.availability", { available: toggle.checked }); status.replaceChildren(notice(t("portal.saved"))); toggle.checked = r.availability === "Available"; }
      catch (e) { toggle.checked = !toggle.checked; showError(e, status); }
      finally { toggle.disabled = false; }
    });
    // A pause (pauses.mjs): say plainly that offers are paused and how they come back on. A pause a
    // coordinator must clear replaces the switch — flipping it would only be refused.
    const pause = me.pause;
    const availParts = [];
    if (pause && pause.paused && pause.coordinatorClear) {
      availParts.push(h("div", { class: "alert alert-info", html: md("portal.home.availability.pausedCoordinator") }));
    } else {
      if (pause && pause.paused && pause.setBy === "system") {
        availParts.push(h("div", { class: "alert alert-info", html: md("portal.home.availability.pausedSystem") }));
      }
      availParts.push(h("label", { class: "check", for: "availability" }, toggle, h("span", {}, t("portal.home.availability.toggle"))), status);
    }
    availCell = h("div", { class: "acct-cell" }, h("h3", {}, t("portal.home.availability.heading")), ...availParts);
    awayFold = awaySection(me, drawAwaySummary);
  }

  const statusCells = [];
  if (availCell) statusCells.push(availCell);
  if (readinessProgress) statusCells.push(h("div", { class: "acct-cell" }, readinessProgress, awaySummary));
  parts.push(h("section", { class: "card acct-card", "aria-labelledby": "acct-profile-heading" },
    h("h2", { id: "acct-profile-heading", class: "visually-hidden" }, t("portal.home.profile.heading")),
    headZone,
    statusCells.length ? h("div", { class: "acct-status" }, ...statusCells) : null));
  if (awayFold) parts.push(awayFold);
  if (readinessFold) parts.push(readinessFold);
  const pkSection = await passkeySection();
  if (pkSection) parts.push(pkSection);

  // The welcome pop-up, on request (the owner, 24 November 2026): the button clears the person's
  // saved "Don't show this again" and opens the pop-up at once, for their own role. Not drawn over
  // someone else's view of the portal (View As / Act As) — a restore there would clear the wrong
  // record, and the pop-up is never shown in those views either.
  if (!me.viewAs && !me.actingFor) {
    const againOut = h("div");
    parts.push(section(t("portal.welcome.headline"),
      h("button", { type: "button", class: "btn btn-secondary", onclick: async (e) => {
        try {
          await call("me.welcome.restore");
          me.welcomeDismissed = false;
          showWelcome(c);
        } catch (err) { showError(err, againOut); }
      } }, t("portal.welcome.again")), againOut));
  }

  if (c.can("advancement.apply")) { const ls = await leadershipSection(); if (ls) parts.push(ls); }
  if (me.pendingConfirmations) parts.push(h("div", { class: "alert alert-info" }, h("a", { href: "#/ops/roles" }, `${t("ops.tab.roles")}: ${me.pendingConfirmations}`)));
  if (me.master) { const fold = (title, ...kids) => foldCard(title, false, ...kids); parts.push(masterConnectSection(c, me, params, fold), masterPasswordSection(fold), masterRecoverySection(fold)); }
  page(t("portal.account.page"), ...parts);
}

/* Your away dates (netlify/lib/domain/away.mjs), folded below the header card: matching leaves you out of any SPILL
 * that could be due on one of those days, and reminders sent by hand wait until you're back. The list drawn is
 * always the server's answer, and each answer is reported to onAway, which keeps the header's away summary
 * showing the same ranges. Scripts and tutorials find the parts by data-away, never by a style class. */
function awaySection(me, onAway) {
  const today = localDay(new Date());
  const list = h("ul", { class: "away-list", "data-away": "list" });
  const out = h("div", { "aria-live": "polite" });
  const rangeText = (r) => (r.startsOn === r.endsOn ? formatDay(r.startsOn)
    : t("portal.home.away.range", { from: formatDay(r.startsOn), to: formatDay(r.endsOn) }));
  const draw = (ranges) => {
    if (onAway) onAway(ranges);
    if (!ranges.length) { list.replaceChildren(h("li", { class: "muted" }, t("portal.home.away.none"))); return; }
    list.replaceChildren(...ranges.map((r) => {
      const remove = h("button", { type: "button", class: "btn btn-quiet btn-small", "aria-label": t("portal.home.away.removeLabel", { range: rangeText(r) }) },
        t("portal.home.away.remove"));
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try { draw((await call("supporter.away.remove", { id: r.id })).away); out.replaceChildren(notice(t("portal.saved"))); }
        catch (e) { remove.disabled = false; showError(e, out); }
      });
      return h("li", { class: "cluster" }, h("span", { "data-data": "" }, rangeText(r)), " ",
        r.startsOn <= today ? h("span", { class: "badge badge-accent" }, t("portal.home.away.now")) : null, " ", remove);
    }));
  };
  draw(me.away || []);
  const from = h("input", { type: "date", min: today });
  const to = h("input", { type: "date", min: today });
  // The last day can't come before the first; an empty last day is the first (one day away).
  from.addEventListener("change", () => { to.min = from.value || today; if (from.value && (!to.value || to.value < from.value)) to.value = from.value; });
  const add = h("button", { type: "submit", class: "btn btn-secondary", "data-away": "add" }, t("portal.home.away.add"));
  const form = h("form", { class: "away-add", "data-away": "form", novalidate: "" },
    field("away-from", t("portal.home.away.from"), from, "", { required: true }), field("away-to", t("portal.home.away.to"), to), add);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    add.disabled = true;
    try {
      draw((await call("supporter.away.add", { startsOn: from.value, endsOn: to.value || from.value })).away);
      from.value = ""; to.value = ""; to.min = today;
      out.replaceChildren(notice(t("portal.saved")));
    } catch (err) { showError(err, out); }
    finally { add.disabled = false; }
  });
  return foldCard(t("portal.home.away.heading"), false, h("div", { html: md("portal.home.away.body") }), list, form, out);
}

/* An Admin's second way in (owner, 9 Oct 2026): their own Badger Supports Connect account. Linking is a
 * Connect round trip the server begins only from a session opened with the password (auth.mjs ›
 * ?link=1), which comes back here with ?connect=linked or an error code. */
function masterConnectSection(c, me, params, wrap = section) {
  const k = me.connect || {};
  const out = h("div", { "aria-live": "polite" });
  const came = params && params.get("connect");
  if (came === "linked") out.appendChild(notice(t("portal.master.connect.done")));
  else if (came) out.appendChild(h("div", { class: "alert alert-error", role: "alert" }, errorText(came)));
  const status = h("p", {}, k.linked ? (k.label ? t("portal.master.connect.linked", { label: k.label }) : t("portal.master.connect.linkedNoLabel")) : t("portal.master.connect.none"));
  const row = h("div", { class: "btn-row" });
  if (!k.linked && k.viaConnect) row.appendChild(h("p", { class: "help" }, t("portal.master.connect.needPassword")));
  else if (!k.linked) row.appendChild(h("a", { class: "btn btn-secondary", href: "/api/auth/login?link=1" }, t("portal.master.connect.link")));
  if (k.linked) {
    const unlink = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.master.connect.unlink"));
    unlink.addEventListener("click", async () => {
      unlink.disabled = true;
      unlink.textContent = t("portal.master.connect.unlinking");
      clear(out);
      try {
        await call("auth.master.connect.unlink", {});
        if (k.viaConnect) { location.hash = "#/signin"; location.reload(); return; }
        await c.refreshMe();
        status.textContent = t("portal.master.connect.none");
        row.replaceChildren(h("a", { class: "btn btn-secondary", href: "/api/auth/login?link=1" }, t("portal.master.connect.link")));
        out.appendChild(notice(t("portal.master.connect.removed")));
      } catch (x) { showError(x, out); unlink.disabled = false; unlink.textContent = t("portal.master.connect.unlink"); }
    });
    row.appendChild(unlink);
  }
  return wrap(t("portal.master.connect.heading"), h("div", { html: md("portal.master.connect.body") }), status, row, out);
}

/* A master admin changes their own password. */
function masterPasswordSection(wrap = section) {
  const current = h("input", { type: "password", id: "mp-current", autocomplete: "current-password", maxlength: 200 });
  const next = h("input", { type: "password", id: "mp-next", autocomplete: "new-password", minlength: 8, maxlength: 200 });
  const again = h("input", { type: "password", id: "mp-again", autocomplete: "new-password", maxlength: 200 });
  const out = h("div", { "aria-live": "polite" });
  const submit = h("button", { type: "submit", class: "btn btn-secondary" }, t("portal.master.password.submit"));
  const form = h("form", { class: "stack", novalidate: true },
    field("mp-current", t("portal.master.password.current"), current, "", { required: true }),
    field("mp-next", t("portal.master.password.next"), next, "", { required: true }),
    field("mp-again", t("portal.master.password.confirm"), again, "", { required: true }),
    h("div", { class: "btn-row btn-row-end" }, submit), out);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(out);
    if (next.value !== again.value) { out.appendChild(h("div", { class: "alert alert-error", role: "alert" }, t("portal.master.password.mismatch"))); again.focus(); return; }
    submit.disabled = true;
    try {
      await call("auth.master.password", { current: current.value, next: next.value });
      for (const i of [current, next, again]) i.value = "";
      out.appendChild(notice(t("portal.master.password.done")));
    } catch (x) { showError(x, out); }
    finally { submit.disabled = false; }
  });
  return wrap(t("portal.master.password.heading"), form);
}

/* A master admin's saved recovery codes (lib/master-codes.mjs): a set made while signed in and
 * shown once; one code, spent at /portal/a, sets a new password if this one is forgotten.
 * Making a new set replaces the old one whole. */
function masterRecoverySection(wrap = section) {
  const out = h("div", { "aria-live": "polite" });
  const list = h("div", { class: "stack" });
  const gen = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.master.recovery.generate"));
  const show = async () => {
    const r = await call("auth.master.recoverycodes", {});
    clear(list).appendChild(h("p", {}, t("portal.master.recovery.count", { count: r.saved })));
  };
  gen.addEventListener("click", async () => {
    gen.disabled = true;
    clear(out);
    try {
      const r = await call("auth.master.recoverycodes.generate", {});
      clear(list).append(
        h("p", {}, t("portal.master.recovery.shown")),
        h("ul", {}, r.codes.map((code) => h("li", {}, h("code", {}, code)))));
      out.appendChild(notice(t("portal.master.recovery.done")));
      gen.textContent = t("portal.master.recovery.replace");
    } catch (x) { showError(x, out); }
    finally { gen.disabled = false; }
  });
  show().catch((x) => showError(x, out));
  return wrap(t("portal.master.recovery.heading"), h("div", { html: md("portal.master.recovery.body") }), list, h("div", { class: "btn-row" }, gen), out);
}

/* ---------------- start ---------------- */

/* Wide tables and email previews scroll sideways on phones; a keyboard user must be able to reach
 * and scroll them, so every such region is made focusable and named as it appears. */
function focusableScrollRegions(root) {
  for (const el of root.querySelectorAll(".table-wrap, .email-frame-wrap")) {
    if (el.hasAttribute("tabindex")) continue;
    el.tabIndex = 0;
    el.setAttribute("role", "region");
    const cap = el.querySelector("caption, h2, h3");
    el.setAttribute("aria-label", (cap && cap.textContent.trim()) || t("portal.scrollRegion"));
  }
}

/* After a page is redrawn because something was saved: the strip above a task from Today checks whether
 * it is done, and the counts in the header catch up. */
let countsSoon = null;
document.addEventListener("spill:page", (e) => {
  // A page that drew itself again already has the marks it was drawn from (live, above): no extra call.
  if (e.detail.live) return;
  // Drawn again after a save: the marks after it are its new starting point, so it doesn't redraw for its own change.
  if (!e.detail.fresh) { live.base = null; live.touched = false; }
  if (!e.detail.fresh) trail.onRedraw();
  clearTimeout(countsSoon);
  countsSoon = setTimeout(() => refreshCounts(ctx), e.detail.fresh ? 1500 : 400);
});

(async () => {
  new MutationObserver(() => focusableScrollRegions(document.getElementById("main"))).observe(document.getElementById("main"), { childList: true, subtree: true });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.addEventListener("scroll", keepScroll, { passive: true });
  wirePolicyLinks();   // Privacy, Terms and Accessibility in the footer open as pop-ups
  wireBugReports({ portal: () => document.body.classList.contains("signed-in") });   // Report a Bug: with the name of whoever is signed in
  wireAsmLinks();   // the ASM name in the funding line opens its pop-up
  wireMailCopy();   // Email links copy the address and offer the mail program, instead of opening it uninvited
  startBand();
  // A cold load shows its skeleton before the router has run, so the address itself says which
  // shape is coming: the sign-in page (either door) is the narrow column, everything else a page.
  setSkeletonKind(/^#\/signin(\?|$)/.test(location.hash) || isAdminPath() ? "signin" : "page");
  loading();
  ctx.bundle = await loadBundle();
  setContent(ctx.bundle.content || {});
  document.title = t("portal.meta.title");
  window.addEventListener("hashchange", () => route());
  route();
})();
