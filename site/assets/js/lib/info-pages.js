import { loadingItems } from "./loading.js";
/* What each information page shows (How it works, Confidentiality, Testimonials, Resources, Get
 * involved, About, Alumni and the three policies), drawn into the page template by info.js. Every word comes
 * from the content registry (the `panel.*` keys), so each is editable on the page. One exception: the
 * Version History page's body is a projection of the tracked changelog (docs/CHANGELOG.md), drawn from
 * its generated module and declared data; it is edited in the repository, under the version-history
 * gate, and its heading and introduction are registry keys like any other page's.
 *
 * Lists of cards (an icon, a short title and a sentence or two each) are coloured in turn from the
 * theme. data-edit-list: in edit mode a click on the list opens the whole list (edit, reorder, remove,
 * add, choose the icons). */

import { t, md, value, valuePart, errorText, applyImage } from "./content.js";
import { h, clear, announce, openDialog, closeDialog } from "./dom.js";
import { iconSvg, ICON_KEYS } from "/shared/icons.mjs";
import { safeHref, plainAddress, toHtml } from "/shared/markup.mjs";
import { INFO_PAGE_IDS, infoPage, infoPath } from "/shared/pages.mjs";
import { CHANGELOG } from "/shared/changelog.mjs";
import { BUILD_INFO } from "/shared/build-info.generated.mjs";
import { yearLabel } from "/shared/alumni.mjs";
import { errorPopup } from "./error-popup.js";
import { wave } from "./waves.js";
import { stageLogo } from "./logo-motion.js";
import { CATEGORY_IDS, categoryFallback, categoryIcon } from "/shared/categories.mjs";
import { EXPLORE_DEFAULT, exploreState, exploreServes, exploreInNav, EXPLORE_REFERRALS, exploreMenuGroups, exploreQuizRank } from "/shared/explore.mjs";
import { offeredFilters, passesFilters, NOT_SPECIFIED } from "/shared/resource-filters.mjs";
import { portalResults } from "./portal-links.js";
import { resourceMatches } from "/shared/resource-search.mjs";
import { mountRecruitment } from "./recruitment.js";
import { mountCaptcha } from "./captcha.js";
import { mountProcess, disposeProcess } from "./process.js";
import { call } from "./api.js";

export const iconFor = (key, fallback = "star") => (ICON_KEYS.includes(key) ? key : fallback);

/* The page's own icon: editable (panel.<id>.icon), else the one it was built with. */
export const pageIcon = (id) => iconFor(value(`panel.${id}.icon`), (infoPage(id) || {}).icon || "info");

/* The footer's line when the page could only show its built-in words: that they may be out of date. Hidden otherwise;
 * the footer never says when the words last changed. Drawn again whenever the words are. */
export function offlineLine(bundle, root = document) {
  const footer = root.querySelector(".site-footer");
  if (!footer || !bundle) return;
  let p = footer.querySelector("[data-offline]");
  if (!p) { p = h("p", { class: "footer-copy footer-offline", "data-offline": "" }); footer.appendChild(p); }
  p.textContent = bundle.offline ? t("home.updated.offline") : "";
  p.hidden = !p.textContent;
}

/* Whether the top bar shows a page's link: its own switch (home.nav.<id>.visible), and for How it works also the switch
 * that hides that section everywhere. Hiding a link never closes its page: the address keeps opening it. */
/* The Explore page switch (owner, 12 November 2026; site/shared/explore.mjs): the public bundle says
 * which state it is in, and the top bar follows. Until the bundle lands, the default (hidden) holds, so
 * nothing new shows early. While the switch is On, Explore takes Resources' place in the bar; Resources
 * itself, its address and its home-page card are untouched in every state. */
let explorePageStateNow = EXPLORE_DEFAULT;
export function setExplorePageState(state) { explorePageStateNow = exploreState(state); }
export function currentExploreState() { return explorePageStateNow; }

export const navShown = (id) => id === "explore"
  ? exploreInNav(explorePageStateNow) && value("home.nav.explore.visible") !== false
  : id === "resources" && exploreInNav(explorePageStateNow)
    ? false
    : value(`home.nav.${id}.visible`) !== false && (id !== "how" || value("home.process.visible") !== false);

/* The site's menu: in the order the top bar's order says (home.nav.order, editable; a page it doesn't name keeps its
 * place after those it does), only the pages it shows (navShown), and each page's own icon before its name (drawn
 * again after the words are set). With no page shown, the bar has no menu and no Menu button. */
export function navIcons(root = document) {
  const order = Array.isArray(value("home.nav.order")) ? value("home.nav.order") : [];
  for (const ul of root.querySelectorAll(".site-links ul")) {
    const items = [...ul.children];
    const rank = (li) => { const a = li.querySelector("a[data-page]"); const i = a ? order.indexOf(a.dataset.page) : -1; return i < 0 ? order.length + items.indexOf(li) : i; };
    const sorted = [...items].sort((a, b) => rank(a) - rank(b));
    if (sorted.some((li, i) => li !== items[i])) ul.append(...sorted);
    for (const li of items) { const a = li.querySelector("a[data-page]"); if (a) li.hidden = !navShown(a.dataset.page); }
    const nav = ul.closest(".site-nav");
    if (nav) nav.toggleAttribute("data-no-links", items.every((li) => li.hidden));
  }
  for (const a of root.querySelectorAll(".site-links a[data-page]")) {
    let i = a.querySelector(".nav-i");
    if (!i) { i = h("span", { class: "nav-i", "aria-hidden": "true" }); a.prepend(i); }
    i.innerHTML = iconSvg(pageIcon(a.dataset.page), { size: 18, strokeWidth: 2.2 });
    /* Reserved bold width (Q-1266, 12 December 2026; home.css › .nav-t): the link's words are
     * wrapped in a span carrying the same words, so the stylesheet can hold the bold width
     * whether or not this link is the current page's. The words are re-read here because the
     * content editor may have set them just before this runs. */
    if (!a.querySelector(".nav-t")) {
      const words = [...a.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (words.length) {
        const wrap = h("span", { class: "nav-t", "data-text": words.map((n) => n.textContent).join("") });
        words[0].before(wrap);
        for (const n of words) wrap.appendChild(n);
      }
    } else {
      const wrap = a.querySelector(".nav-t");
      wrap.dataset.text = wrap.textContent;
    }
  }
  fitNav();
}

/* The Menu button, and when the menu folds into it. The owner, 17 October 2026: "the top navigating shrinks into menu
 * bar at too low of a tolerance, there is still clearly room to fit everything". So it is measured, not a fixed width:
 * the names and their icons while they fit on the bar's one line, then the names alone, then Menu. Measured again
 * when the bar's width, the words (navIcons) or the fonts change. Until the script runs, home.css's widths stand in. */
let refit = null;
export function fitNav() { if (refit) refit(); }

export function setupMenu() {
  const nav = document.querySelector(".site-nav");
  const btn = document.getElementById("nav-menu-btn");
  const inner = nav && nav.querySelector(".site-nav-inner");
  if (!inner || !btn || refit) return;
  btn.addEventListener("click", () => {
    const open = !nav.classList.contains("menu-open");
    nav.classList.toggle("menu-open", open);
    btn.setAttribute("aria-expanded", String(open));
    if (open) nav.querySelector("#nav-links li:not([hidden]) a")?.focus();
  });
  // Everything on one line at its natural width (home.css › .is-measuring): does it fit inside the bar?
  const fits = () => {
    const cs = getComputedStyle(inner);
    const room = inner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const items = [...inner.children].filter((x) => x.getClientRects().length);
    const need = items.reduce((n, x) => n + x.getBoundingClientRect().width, 0) + (parseFloat(cs.columnGap) || 0) * (items.length - 1);
    return need <= room;
  };
  refit = () => {
    nav.classList.remove("is-compact", "is-collapsed");
    nav.classList.add("is-measuring");
    let mode = "";
    if (!fits()) { nav.classList.add("is-compact"); mode = fits() ? "is-compact" : "is-collapsed"; nav.classList.remove("is-compact"); }
    nav.classList.remove("is-measuring");
    if (mode) nav.classList.add(mode);
    if (mode !== "is-collapsed" && nav.classList.contains("menu-open")) { nav.classList.remove("menu-open"); btn.setAttribute("aria-expanded", "false"); }
  };
  nav.classList.add("is-fitted");
  refit();
  let width = inner.clientWidth;
  let resizeFrame = null;
  new ResizeObserver(() => {
    if (inner.clientWidth === width || resizeFrame !== null) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = null; width = inner.clientWidth; refit(); });
  }).observe(inner);
  if (document.fonts) document.fonts.ready.then(refit);
}

/* A link written as "#about" in published text goes to the About page, wherever it appears ("#privacy" and the other
 * policies open their pop-up: lib/policy-popup.js). */
export function wireInfoLinks(root = document) {
  root.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    const id = a && a.getAttribute("href").slice(1);
    // The policies are pop-ups (lib/policy-popup.js), which take their own links.
    if (a && INFO_PAGE_IDS.includes(id) && !infoPage(id).policy) { e.preventDefault(); location.assign(infoPath(id)); }
  });
}

/* ---------------- cards ---------------- */

export function cardList(key, cls, level = "h2") {
  const items = (value(key) || []).filter((it) => it && (it.title || it.text));
  if (!items.length) return null;
  return h(cls === "steps" ? "ol" : "ul", { class: `panel-cards panel-${cls}`, "data-edit-list": key }, items.map((it, i) => h("li", { class: `panel-card tone-${i % 4}` },
    h("span", { class: "panel-card-icon", html: iconSvg(iconFor(it.icon), { size: 26, strokeWidth: 2 }) }),
    h("div", { class: "panel-card-words" },
      it.title ? h(level, { class: "panel-card-title" }, it.title) : null,
      it.text ? h("div", { class: "panel-card-text", html: toHtml(it.text) }) : null))));
}

const paragraph = (key, cls = "") => { const html = md(key); return html ? h("div", { class: cls, html }) : null; };

/* ---------------- testimonials: one story large, the rest whole, three at a time ---------------- */

/* The first testimonial stands large beside the SPILL! box (site/assets/js/info.js moves the box into
 * the slot left for it in the featured row); the rest are shown whole, three at a time, turned with
 * the arrow buttons — nothing turns on its own, and no button pours them all onto the page (the
 * owner, 8 December 2026, approving the combined preview). A story on a turned-away page carries
 * `hidden`, so it leaves the tab order and the accessibility tree until its page is shown. The words
 * "1 of 4" between the arrows are the page's count, generated from the list, not editable text. */
const STORIES_PER_PAGE = 3;

/* Card tones for the stories, repeating: the featured card is blue (tone-0), the first page of
 * stories — the one shown under it — carries no pink (tone-1), and no later page carries pink
 * more than once. */
const STORY_TONES = [2, 0, 2, 1, 0, 3];

/* One testimonial's insides: its mark, the whole quote, and its attribution when it has one. */
function quoteParts(it) {
  return [
    h("span", { class: "quote-mark", html: iconSvg("quote", { size: 22, strokeWidth: 2.2 }) }),
    h("blockquote", { class: "quote-text", html: toHtml(it.quote) }),
    it.attribution ? h("p", { class: "attribution" }, h("span", { "aria-hidden": "true" }, "— "), it.attribution) : null,
  ];
}

function testimonialCards(body) {
  const items = (value("panel.testimonials.items") || []).filter((it) => it && it.quote);
  if (!items.length) { body.appendChild(h("p", { class: "muted", "data-edit-list": "panel.testimonials.items" }, t("panel.testimonials.empty"))); return; }
  const [featured, ...rest] = items;
  body.appendChild(h("div", { class: "featured-row", "data-edit-list": "panel.testimonials.items" },
    h("div", { class: "quote-card featured-card tone-0" }, ...quoteParts(featured)),
    h("div", { class: "story-cta-slot", id: "story-cta-slot" })));
  if (!rest.length) return;
  const cards = rest.map((it, i) => h("li", { class: `quote-card story-page-card tone-${STORY_TONES[i % STORY_TONES.length]}` }, ...quoteParts(it)));
  const pageCount = Math.ceil(cards.length / STORIES_PER_PAGE);
  const section = h("section", { class: "more-stories", "aria-label": t("panel.testimonials.others") },
    h("ul", { class: "quote-cards", id: "quote-cards", "data-edit-list": "panel.testimonials.items" }, cards));
  body.appendChild(section);
  if (pageCount <= 1) return;
  const position = h("span", { class: "story-position", id: "stories-position", "aria-live": "polite" }, `1 of ${pageCount}`);
  const dots = h("div", { class: "story-dots", id: "stories-dots", "aria-hidden": "true" },
    Array.from({ length: pageCount }, (_, d) => h("span", { class: d === 0 ? "story-dot is-current" : "story-dot" })));
  let page = 0;
  const showPage = (i) => {
    page = ((i % pageCount) + pageCount) % pageCount;
    cards.forEach((card, j) => { card.hidden = !(j >= page * STORIES_PER_PAGE && j < page * STORIES_PER_PAGE + STORIES_PER_PAGE); });
    position.textContent = `${page + 1} of ${pageCount}`;
    [...dots.children].forEach((dot, d) => dot.classList.toggle("is-current", d === page));
  };
  const prev = h("button", { type: "button", class: "story-arrow story-arrow-prev", id: "stories-prev", "aria-label": t("panel.testimonials.prev"), html: iconSvg("chevron", { size: 22, strokeWidth: 2.2 }) });
  const next = h("button", { type: "button", class: "story-arrow", id: "stories-next", "aria-label": t("panel.testimonials.next"), html: iconSvg("chevron", { size: 22, strokeWidth: 2.2 }) });
  prev.addEventListener("click", () => showPage(page - 1));
  next.addEventListener("click", () => showPage(page + 1));
  section.appendChild(h("div", { class: "story-controls" }, prev, position, next));
  section.appendChild(dots);
  showPage(0);
}

/* ---------------- resources ---------------- */

export function resourceCard(r, level = "h3") {
  const href = safeHref((r.action && r.action.url) || r.url || "");
  const contact = [];
  if (r.contact && r.contact.phone) contact.push(h("a", { href: `tel:${String(r.contact.phone).replace(/[^0-9+]/g, "")}` }, r.contact.phone));
  const email = plainAddress(r.contact && r.contact.email);
  if (email) contact.push(h("a", { href: `mailto:${email}` }, email));
  return h("li", { class: "resource-card" },
    h(level, { class: "resource-name" }, r.name),
    r.summary ? h("p", {}, r.summary) : null,
    r.nextStep ? h("p", { class: "small" }, h("strong", { "aria-hidden": "true" }, "→ "), r.nextStep) : null,
    contact.length ? h("p", { class: "small" }, ...contact.flatMap((c, i) => (i ? [" · ", c] : [c]))) : null,
    href ? h("a", { class: "btn btn-secondary btn-small", href, target: "_blank", rel: "noopener noreferrer" }, h("span", {}, t("panel.resources.visit")), h("span", { class: "visually-hidden", "data-data": "" }, ` ${r.name}`)) : null);
}

/* The filter (the owner, 16 October 2026: "I also watn the filter option in resoruces to be. more stylized"): a
 * search pill and a row of category buttons, each with its icon and colour, one pressed at a time; the count says how
 * many show. It starts folded ("have the filter be collapsed by default, this is for the public site"), the count and
 * Clear Filters beside it, and says "Filtered" while a search or category is chosen.
 *
 * Every published resource is listed: the server answers fifty at a time, so the rest are asked for together after the
 * first fifty (the owner, 16 October 2026: "Why does the resource page only show up to 50 resources … it shoudl show
 * all of them").
 *
 * Under the topics, Connect's own filter groups in two columns, as on Connect's Resources page (the owner, 19 October
 * 2026: "I want to recreate these filter options for the public side of the SPILL resources"): Cost and Eligibility,
 * then Availability, Access and Location. Any number pressed; how they combine is site/shared/resource-filters.mjs.
 * Show Results, at the foot of the filter, folds it away and goes to the results (the owner,
 * the same day: "You should be able to click on show results, and have the filters then be hidden, so it's not in
 * the way"). */
/* The public search pill, built as a form so it can be submitted: Enter in the box and the Search button
 * both run the search and land on its results (the quality-of-life research, 15 November 2026: the box had
 * no submit button at all, and Enter did nothing). The button sits inside the pill the way the portal
 * search keeps its own controls in its box, and its word is the copy system's. Typing still searches as it
 * goes — a submit runs the same search, never a different one — and where a submit lands the reader is
 * each page's own, wired beside its input listener. */
function searchForm(input, extraClass) {
  return h("form", { class: extraClass ? `res-search ${extraClass}` : "res-search", role: "search" },
    h("label", { for: input.id, class: "visually-hidden" }, t("panel.resources.search.label")),
    h("span", { class: "res-search-i", "aria-hidden": "true", html: iconSvg("search", { size: 20, strokeWidth: 2.2 }) }),
    input,
    h("button", { type: "submit", class: "btn btn-primary res-search-go" }, t("panel.resources.search.submit")));
}

const VISIBLE_RESOURCES = 12;
const PAGE = 50;          // the most /api/public/resources answers at once (lib/domain/resources.mjs › search)

/* A search's outcome is announced once it settles, not on every keystroke: each render offers its
 * words here, and only the last offer inside the pause is spoken, through the page's one live
 * region (lib/dom.js › announce). The words offered are the ones the surface itself shows — the
 * count line, or the no-match line at none — so a screen reader hears what a sighted reader sees. */
function settledAnnouncer() {
  let timer = null;
  return (text) => {
    clearTimeout(timer);
    if (text) timer = setTimeout(() => announce(text), 350);
  };
}

/* The published catalog, fetched in two parts (speed audit finding 8, 26 November 2026): page 1
 * answers first and the first screen is drawn from it alone; the remaining pages follow behind
 * that draw, a few at a time as the single load fetched them, and `ready` settles with the whole
 * list. A search or filter never answers from the first page alone — it waits for `ready` — so
 * search still covers the entire published catalog, last matches included. `first` answers page
 * 1's own reply (its facets are counted over the whole catalog server-side, so the category
 * buttons are whole from the start); both promises reject the way the one load did, and a
 * section taken away mid-load stops the rest, as before. */
const catalogueList = (replies) => {
  // One of each, in the server's order, even if the catalog changed between two pages.
  const byId = new Map();
  for (const x of replies) for (const res of x.resources || []) if (!byId.has(res.id || res.name)) byId.set(res.id || res.name, res);
  return [...byId.values()];
};
function loadCatalogue(alive) {
  const get = (n) => fetch(`/api/public/resources?pageSize=${PAGE}&page=${n}`).then((x) => x.json()).then((x) => { if (!x.ok) throw new Error("load"); return x; });
  const first = get(1);
  const ready = first.then(async (r) => {
    const pages = Math.ceil((Number(r.total) || 0) / (Number(r.pageSize) || PAGE));
    const rest = [];
    // Search covers the entire published catalog; fetch a few pages at a time without capping its last matches.
    for (let n = 2; n <= pages; n += 4) {
      if (!alive()) return null;
      rest.push(...await Promise.all(Array.from({ length: Math.min(4, pages - n + 1) }, (_, i) => get(n + i))));
    }
    return catalogueList([r, ...rest]);
  });
  // A section whose first page failed returns on `first` alone; this keeps `ready`'s own
  // rejection from going unhandled there. Sections that do follow the rest attach their own.
  ready.catch(() => {});
  return { first, ready };
}

async function resourcesSection(body) {
  body.appendChild(h("div", { class: "alert alert-crisis", html: md("panel.resources.crisis") }));
  const search = h("input", { type: "search", id: "res-search", autocomplete: "off", enterkeyhint: "search", placeholder: t("panel.resources.search.placeholder") });
  const searchBox = searchForm(search);
  const cats = h("div", { class: "res-cats", role: "group", "aria-labelledby": "res-cats-label" });
  const groups = h("div", { class: "res-groups", hidden: true });
  const count = h("p", { class: "res-count", tabindex: "-1" });
  const showResults = h("button", { type: "button", class: "btn btn-primary res-show" }, t("panel.resources.showResults"));
  const reset = h("button", { type: "button", class: "btn btn-quiet res-clear", hidden: true }, t("panel.resources.clear"));
  const list = h("ul", { class: "resource-list" }, ...loadingItems(t("panel.resources.loading"), VISIBLE_RESOURCES, "li"));
  const filtered = h("span", { class: "res-filter-on", hidden: true }, t("panel.resources.filter.on"));
  const fold = h("details", { class: "res-filter" },
    h("summary", { class: "res-filter-toggle" },
      h("span", { class: "res-filter-i", "aria-hidden": "true", html: iconSvg("sliders", { size: 20, strokeWidth: 2.2 }) }),
      h("span", {}, t("panel.resources.filter.toggle")), filtered,
      h("span", { class: "res-filter-chev", "aria-hidden": "true", html: iconSvg("chevronDown", { size: 20, strokeWidth: 2.4 }) })),
    h("div", { class: "res-filter-body" },
      searchBox,
      h("p", { class: "res-cats-label", id: "res-cats-label" }, t("panel.resources.category.label")),
      cats, groups, showResults));
  fold.addEventListener("toggle", () => { if (fold.open) search.focus({ preventScroll: true }); });
  // Fold the filter and land on the results: the count says how many, the folded line above it opens it again. That line
  // stops just under the site's bar, which stays at the top of the window (measured: the bar is taller on a phone).
  const goToResults = () => {
    fold.open = false;
    count.focus({ preventScroll: true });
    const bar = document.querySelector(".site-nav");
    const top = fold.getBoundingClientRect().top + window.scrollY - (bar ? bar.getBoundingClientRect().height : 0) - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  showResults.addEventListener("click", goToResults);
  body.appendChild(h("div", { class: "res-filter-wrap" }, fold, h("div", { class: "res-foot" }, count, reset)));
  const more = h("button", { type: "button", class: "btn btn-secondary res-more", "aria-controls": "resource-results", hidden: true }, t("panel.resources.more"));
  list.id = "resource-results";
  // A signed-in supporter's portal destinations for this search (lib/portal-links.js); the box
  // stays empty signed out, so a signed-out search is exactly what it was.
  const portalBox = h("div", { class: "portal-results-box" });
  body.append(portalBox, list, h("p", { class: "resource-more" }, more));
  // Where to say a listing is out of date (the owner, 24 October 2026): the Report a Bug link in the footer.
  const report = paragraph("panel.resources.report", "panel-more");
  if (report) body.appendChild(report);
  let all = [];
  let chosen = "";
  const offer = settledAnnouncer();
  let interacted = false;   // the reader has searched or filtered: settled outcomes are announced from here on
  const pressed = {};       // group id → the option ids pressed in it
  const anyPressed = () => Object.values(pressed).some((set) => set.size);
  // One option of one group: pressed or not, any number at once; a tick shows it pressed besides the colour.
  const option = (groupId, id, label) => {
    const b = h("button", { type: "button", class: "res-opt", "aria-pressed": "false", "data-group": groupId, "data-opt": id },
      h("span", { class: "res-opt-i", "aria-hidden": "true", html: iconSvg("check", { size: 16, strokeWidth: 3 }) }), h("span", {}, label));
    b.addEventListener("click", () => {
      const set = pressed[groupId];
      if (set.has(id)) set.delete(id); else set.add(id);
      interacted = true;
      render();
    });
    return b;
  };
  const group = ({ group: g, options, none }) => {
    pressed[g.id] = new Set();
    const labelId = `res-f-${g.id}`;
    return h("div", { class: "res-group", role: "group", "aria-labelledby": labelId },
      h("p", { class: "res-group-label", id: labelId }, t(`panel.resources.f.${g.id}`)),
      h("div", { class: "res-opts" },
        ...options.map((o) => option(g.id, o.id, t(`panel.resources.${g.id}.${o.id}`))),
        none ? option(g.id, NOT_SPECIFIED, t("panel.resources.none")) : null));
  };
  const chip = (id, label, icon, i) => {
    const b = h("button", { type: "button", class: `res-chip tone-${i % 4}`, "aria-pressed": String(id === chosen), "data-cat": id },
      h("span", { class: "res-chip-i", "aria-hidden": "true", html: iconSvg(icon, { size: 18, strokeWidth: 2.2 }) }), h("span", {}, label));
    b.addEventListener("click", () => { chosen = id; interacted = true; render(); });
    return b;
  };
  let matched = [], visible = 0;
  let complete = false;      // the whole catalog is in: only then do search and the filters answer
  let failed = false;        // the catalog did not load: the error below is the page, as it was
  let renderWaiting = false; // a search or filter asked while the rest was still arriving
  const appendBatch = () => {
    if (failed) return;
    const next = matched.slice(visible, visible + VISIBLE_RESOURCES);
    for (const r of next) list.appendChild(resourceCard(r, "h2"));
    visible += next.length;
    count.textContent = all.length ? t("panel.resources.count", { shown: String(visible), total: String(matched.length) }) : "";
    if (interacted) offer(matched.length ? count.textContent : all.length ? t("panel.resources.noMatch") : "");
    more.hidden = matched.length <= VISIBLE_RESOURCES;
    more.setAttribute("aria-disabled", String(visible >= matched.length));
    more.textContent = t(visible >= matched.length ? "panel.resources.allShown" : "panel.resources.more");
  };
  const render = () => {
    if (failed) return;
    const q = search.value.trim().toLowerCase();
    const on = !!(chosen || q || anyPressed());
    // A search or filter covers the entire published catalog: while the rest of it is still
    // arriving, its answer waits for the whole list rather than answering from page 1 alone.
    if (on && !complete) { renderWaiting = true; return; }
    const shown = all.filter((r) => (!chosen || (r.categories || []).includes(chosen)) && passesFilters(r, pressed)
      && (!q || resourceMatches(r, q)));
    for (const b of cats.children) b.setAttribute("aria-pressed", String(b.dataset.cat === chosen));
    for (const b of groups.querySelectorAll(".res-opt")) b.setAttribute("aria-pressed", String(pressed[b.dataset.group].has(b.dataset.opt)));
    count.textContent = all.length ? t("panel.resources.count", { shown: String(shown.length), total: String(all.length) }) : "";
    reset.hidden = !on;
    filtered.hidden = !on;
    clear(portalBox);
    const strip = portalResults(q, render);
    if (strip) portalBox.appendChild(strip);
    clear(list);
    if (!shown.length) list.appendChild(h("li", { class: "muted" }, all.length ? t("panel.resources.noMatch") : t("panel.resources.empty")));
    matched = shown; visible = 0;
    appendBatch();
  };
  // The first screen is drawn from page 1 as soon as it lands; the rest of the catalog follows
  // behind it (loadCatalogue above), and the filter groups are built when it is whole, from the
  // whole list, exactly as the single load built them.
  const { first, ready } = loadCatalogue(() => list.isConnected);
  try {
    const r = await first;
    all = catalogueList([r]);
    const facets = (r.facets && r.facets.categories) || [];
    cats.append(chip("", t("panel.resources.category.all"), "grid", 0),
      ...facets.map((f, i) => chip(f.id, CATEGORY_IDS.has(f.id) ? t(`panel.resources.cat.${f.id}`) : categoryFallback(f.id), categoryIcon(f.id), i + 1)));
  } catch {
    clear(list).appendChild(h("li", { class: "muted" }, t("panel.resources.error")));
    return;
  }
  more.addEventListener("click", () => { if (visible < matched.length) appendBatch(); });
  reset.addEventListener("click", () => {
    search.value = ""; chosen = "";
    for (const set of Object.values(pressed)) set.clear();
    interacted = true;
    render(); (fold.open ? search : count).focus();
  });
  search.addEventListener("input", () => { interacted = true; render(); });
  // Submitting the search (Enter, or the Search button in the box) runs it and lands where Show Results lands.
  searchBox.addEventListener("submit", (e) => { e.preventDefault(); render(); goToResults(); });
  render();
  ready.then((full) => {
    if (!full || !list.isConnected) return;
    all = full;
    // Cost and Eligibility on the left, Availability, Access and Location on the right; one column on a phone.
    const offered = offeredFilters(all);
    const left = offered.filter((o) => ["cost", "who"].includes(o.group.id)).map(group);
    const right = offered.filter((o) => !["cost", "who"].includes(o.group.id)).map(group);
    for (const col of [left, right]) if (col.length) groups.appendChild(h("div", { class: "res-col" }, ...col));
    groups.hidden = !offered.length;
    complete = true;
    if (renderWaiting) { renderWaiting = false; render(); return; }
    // No search is waiting: redraw with the whole list, keeping as many cards open as the
    // reader had already asked for, so the count and Show More now reach the end of the catalog.
    const keep = visible;
    render();
    while (visible < keep && visible < matched.length) appendBatch();
  }, () => {
    failed = true;
    if (list.isConnected) clear(list).appendChild(h("li", { class: "muted" }, t("panel.resources.error")));
  });
}

/* ---------------- Explore: one calm path — a start screen, three optional questions, topics, or everything ----------------
 * The refinement (owner, 12 November 2026: the bubble build "feels too overwhelming and confusing,
 * your eyes have to dart all over the place"). The page is now one column and one path: exactly one
 * stage is on screen at a time, each stage asks for one decision, and the eye travels top to bottom
 * in a single line — staged disclosure in the GOV.UK "one thing per page" sense, on SPILL's own
 * spacing scale and type hierarchy (the research and the principle-by-principle mapping are in the
 * handoff, SPILL-EXPLORE-PAGE-HANDOFF-2026-11-12.md).
 *
 *   start   — one clear first step: the optional questions, as one large card. Beneath it, two
 *             quieter ways in: Browse by Topic and Browse All Resources.
 *   quiz    — three questions, one per screen, every one skippable, a way out to the topics on every
 *             screen. The questions are the catalog's own first-screen topics (the topics SPILL's
 *             Coverage & Comfort form covers) and the Resources page's Access options; the answers
 *             live only in this page and order the matches by the plain rule in
 *             site/shared/explore.mjs — nothing is stored, sent or recorded.
 *   results — the matches, best first, each saying why it is there; the main topic's Badger Supports
 *             tools linked at the point of need; SPILL's own next step to close.
 *   topics  — the redesign's bubble menu, kept whole but stacked: bubbles first, the one focused
 *             panel beneath them (never beside), search in the same stage.
 *
 * Under the stages, always, sits the whole list (owner, 12 November 2026, later): the full catalog
 * grouped by topic in the catalog's own order, with the Resources page's own search and filters
 * working on it — reached by scrolling, never by a tap, and unchanged by the answers above it.
 * The Browse All ways in (on the start screen and under the results) scroll down to it.
 *
 * The switch's Off state is unchanged: the page does not serve, and shows the unavailable notice
 * other switched-off surfaces use, with the way to Resources. */
const EXPLORE_FIRST = 3;   // supports a topic panel shows before its own Show More
const EXPLORE_MATCHES = 5; // matches the results show before their Show More

async function exploreSection(body) {
  if (!exploreServes(explorePageStateNow)) {
    body.append(
      h("div", { class: "panel-callout" }, h("p", {}, t("panel.explore.off"))),
      h("p", { class: "explore-off-row" }, h("a", { class: "btn btn-secondary", href: "/resources/" }, t("panel.explore.off.button"))));
    return;
  }
  const flow = h("div", { class: "explore-flow" }, h("div", { class: "explore-loading" }, ...loadingItems(t("panel.resources.loading"), 3, "div")));
  body.appendChild(flow);

  let all = [], facets = [];
  // The same load as the Resources page's (loadCatalogue above), so both pages always show the
  // same catalog: the start stage below is drawn from page 1 as soon as it lands, and everything
  // that works over the whole catalog — the stages past the start, the list at the foot — waits
  // for the rest behind it, through `whenReady`.
  let complete = false, loadFailed = false;
  let resolveReady; const whenReady = new Promise((r) => { resolveReady = r; });

  const label = (id) => (id === "ungrouped" ? t("panel.explore.ungrouped") : CATEGORY_IDS.has(id) ? t(`panel.resources.cat.${id}`) : categoryFallback(id));
  // The catalog's topics, in its own order, with the resources under each; anything it carries under no
  // topic keeps a group of its own, last. Built once the whole catalog is in.
  let data = [], byTopic = new Map(), ordered = [], primary = [], more = [], accessOptions = [];
  const buildIndex = () => {
    data = [];
    const grouped = new Set();
    for (const f of facets) {
      const items = all.filter((r) => (r.categories || []).includes(f.id));
      if (!items.length) continue;
      for (const r of items) grouped.add(r);
      data.push({ id: f.id, label: label(f.id), icon: categoryIcon(f.id), items, tone: data.length % 4 });
    }
    const ungrouped = all.filter((r) => !grouped.has(r));
    if (ungrouped.length) data.push({ id: "ungrouped", label: label("ungrouped"), icon: "info", items: ungrouped, tone: data.length % 4 });
    byTopic = new Map(data.map((g) => [g.id, g]));
    ({ primary, more } = exploreMenuGroups(data.map((g) => g.id)));
    ordered = [...primary, ...more].map((id) => byTopic.get(id)).filter(Boolean);
    // How support can be reached, as the catalog itself answers it (the Resources page's Access group,
    // offered only where some published support carries the option).
    accessOptions = (offeredFilters(all).find((o) => o.group.id === "how") || { options: [] }).options;
  };
  const accessIcon = (id) => ({ person: "users", online: "globe", phone: "phone", text: "send", email: "mail" })[id] || "info";

  /* ------- pieces the stages share ------- */
  const topicLine = (r) => (r.categories || []).map(label).join(" · ");
  const matches = (r, q) => resourceMatches(r, q);
  const nextStep = () => h("div", { class: "explore-next" },
    h("h3", { class: "explore-next-title" }, t("panel.explore.next.heading")),
    h("p", {}, t("panel.explore.next.text")),
    h("div", { class: "explore-next-actions" },
      h("a", { class: "btn btn-primary", href: "/#spill-form" }, t("panel.explore.next.button")),
      h("a", { class: "btn btn-secondary", href: "/resources/" }, t("panel.explore.resourcesLink"))));
  const moreRow = (onMore) => h("p", { class: "explore-more-row" },
    h("button", { type: "button", class: "btn btn-secondary btn-small", onclick: onMore }, t("panel.resources.more")));
  // After a list grows, land on the first support that has just opened, so the button that was
  // pressed is never simply gone from under the reader.
  const focusCardIn = (root, i) => { const card = root.querySelectorAll(".resource-card")[i]; if (card) { card.tabIndex = -1; card.focus(); } };
  const backRow = (onclick) => h("p", { class: "explore-back-row" },
    h("button", { type: "button", class: "btn btn-quiet explore-back", onclick },
      h("span", { "aria-hidden": "true", html: iconSvg("back", { size: 16, strokeWidth: 2.4 }) }),
      h("span", {}, t("panel.explore.back"))));
  const stageHead = (text) => h("h2", { id: "explore-stage-title", class: "explore-stage-title", tabindex: "-1", "data-stage-head": "" }, text);

  // Point-of-need referrals to Badger Supports' own Explore tools: links out, named as that site's
  // tools; SPILL embeds nothing of theirs and holds none of their keys.
  const referrals = (id) => {
    const refs = EXPLORE_REFERRALS[id] || [];
    if (!refs.length) return null;
    return h("div", { class: "explore-referrals" },
      h("h3", { class: "explore-panel-sub" }, t("panel.explore.referral.heading")),
      h("p", { class: "explore-referral-note" }, t("panel.explore.referral.note")),
      h("ul", { class: "explore-referral-list" }, refs.map((ref) => h("li", {},
        h("a", { class: "explore-referral", href: ref.href, target: "_blank", rel: "noopener noreferrer" },
          h("span", { class: "explore-referral-words" },
            h("span", { class: "explore-referral-label" }, t(`panel.explore.referral.${ref.id}.label`)),
            h("span", { class: "explore-referral-text" }, t(`panel.explore.referral.${ref.id}.text`))),
          h("span", { class: "explore-referral-arrow", "aria-hidden": "true", html: iconSvg("arrow", { size: 18, strokeWidth: 2.4 }) }))))));
  };
  const panelHead = (icon, title, line) => h("div", { class: "explore-panel-head" },
    h("span", { class: "explore-panel-icon", "aria-hidden": "true", html: iconSvg(icon, { size: 26, strokeWidth: 2 }) }),
    h("div", {}, h("h2", { id: "explore-panel-title", class: "explore-panel-title" }, title),
      line ? h("p", { class: "explore-panel-count" }, line) : null));

  /* ------- the stage machine: one stage on screen, its heading holding focus ------- */
  let topicsNode = null;
  const show = (node, { scroll = true } = {}) => {
    clear(flow); flow.appendChild(node);
    const head = node.querySelector("[data-stage-head]");
    if (head) head.focus({ preventScroll: true });
    if (scroll) {
      const bar = document.querySelector(".site-nav");
      const top = flow.getBoundingClientRect().top + window.scrollY - (bar ? bar.getBoundingClientRect().height : 0) - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
    }
  };
  const go = (name) => {
    // Past the start, every stage works over the whole catalog: one still arriving is waited
    // for, and one that failed shows the load's error, as the single load did.
    if (loadFailed) { clear(flow).appendChild(h("p", { class: "muted" }, t("panel.resources.error"))); return; }
    if (!complete && name !== "start") { whenReady.then(() => { if (flow.isConnected) go(name); }); return; }
    if (name === "topics") show(topicsStage());
    else if (name === "quiz") show(quizStage());
    else if (name === "results") show(resultsStage());
    else show(startStage());
  };

  /* The whole list at the foot of the page: the Browse All ways in scroll to it (and land focus on
   * its heading, as a stage change lands on its heading). It is built once the catalog has loaded,
   * below; until then there is nothing to scroll to. */
  let catalogFoot = null;
  const scrollToCatalog = () => {
    if (!catalogFoot) { if (!loadFailed) whenReady.then(() => { if (flow.isConnected) scrollToCatalog(); }); return; }
    const bar = document.querySelector(".site-nav");
    const top = catalogFoot.node.getBoundingClientRect().top + window.scrollY - (bar ? bar.getBoundingClientRect().height : 0) - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    catalogFoot.title.focus({ preventScroll: true });
  };

  /* ------- start: one clear first step, two quieter ways in ------- */
  const answers = { main: null, also: new Set(), access: null };
  let quizStep = 0;
  const resetQuiz = () => { answers.main = null; answers.also = new Set(); answers.access = null; quizStep = 0; };

  function startStage() {
    const alt = (icon, titleKey, textKey, onclick) => h("button", { type: "button", class: "explore-alt", onclick },
      h("span", { class: "explore-alt-icon", "aria-hidden": "true", html: iconSvg(icon, { size: 22, strokeWidth: 2 }) }),
      h("span", { class: "explore-alt-words" },
        h("span", { class: "explore-alt-title" }, t(titleKey)),
        h("span", { class: "explore-alt-text" }, t(textKey))),
      h("span", { class: "explore-alt-arrow", "aria-hidden": "true", html: iconSvg("arrow", { size: 18, strokeWidth: 2.4 }) }));
    return h("section", { class: "explore-stage explore-start", "aria-labelledby": "explore-stage-title" },
      h("div", { class: "explore-start-card" },
        stageHead(t("panel.explore.start.heading")),
        h("p", { class: "explore-start-line" }, t("panel.explore.start.text"))),
      h("button", { type: "button", class: "explore-quiz-card", onclick: () => { resetQuiz(); go("quiz"); } },
        h("span", { class: "explore-quiz-icon", "aria-hidden": "true", html: iconSvg("help", { size: 26, strokeWidth: 2 }) }),
        h("span", { class: "explore-quiz-words" },
          h("span", { class: "explore-quiz-title" }, t("panel.explore.start.quiz.title")),
          h("span", { class: "explore-quiz-text" }, t("panel.explore.start.quiz.text"))),
        h("span", { class: "explore-quiz-arrow", "aria-hidden": "true", html: iconSvg("arrow", { size: 20, strokeWidth: 2.4 }) })),
      h("div", { class: "explore-start-alts" },
        alt("grid", "panel.explore.start.topics", "panel.explore.start.topics.text", () => go("topics")),
        alt("menu", "panel.explore.start.all", "panel.explore.start.all.text", scrollToCatalog)));
  }

  /* ------- the questions: one per screen, each skippable, a way out on every screen ------- */
  function quizQuestions() {
    const firstScreen = primary.map((id) => byTopic.get(id)).filter(Boolean);
    const topicOption = (g) => ({ id: g.id, label: g.label, icon: g.icon, tone: g.tone, count: g.items.length });
    const qs = [
      { id: "main", title: t("panel.explore.quiz.q1"), multi: false, other: true, options: firstScreen.map(topicOption) },
      { id: "also", title: t("panel.explore.quiz.q2"), help: t("panel.explore.quiz.q2.help"), multi: true,
        options: firstScreen.filter((g) => g.id !== answers.main).map(topicOption) },
    ];
    if (accessOptions.length) qs.push({ id: "access", title: t("panel.explore.quiz.q3"), help: t("panel.explore.quiz.q3.help"), multi: false, nopref: true,
      options: accessOptions.map((o) => ({ id: o.id, label: t(`panel.resources.how.${o.id}`), icon: accessIcon(o.id) })) });
    return qs;
  }

  function quizStage() {
    const qs = quizQuestions();
    const stepNo = Math.min(quizStep, qs.length - 1);
    const q = qs[stepNo];
    const advance = () => { if (stepNo + 1 < qs.length) { quizStep = stepNo + 1; show(quizStage()); } else go("results"); };
    const optRow = (o, extra = false) => {
      const b = h("button", { type: "button",
        class: `explore-opt${o.tone != null ? ` tone-${o.tone}` : ""}${extra ? " explore-opt-extra" : ""}`,
        "aria-pressed": q.multi ? String(answers.also.has(o.id)) : "false", "data-answer": o.id },
        h("span", { class: "explore-opt-icon", "aria-hidden": "true", html: iconSvg(o.icon || "info", { size: 22, strokeWidth: 2 }) }),
        h("span", { class: "explore-opt-label" }, o.label),
        o.count != null ? h("span", { class: "explore-opt-count" }, t("panel.explore.menu.count", { count: String(o.count) })) : null,
        q.multi ? h("span", { class: "explore-opt-tick", "aria-hidden": "true", html: iconSvg("check", { size: 18, strokeWidth: 3 }) }) : null);
      b.addEventListener("click", () => {
        if (extra) {
          if (q.id === "main") { go("topics"); return; }
          answers.access = null; advance(); return;
        }
        if (q.multi) {
          if (answers.also.has(o.id)) answers.also.delete(o.id); else answers.also.add(o.id);
          b.setAttribute("aria-pressed", String(answers.also.has(o.id)));
          return;
        }
        if (q.id === "main") { answers.main = o.id; answers.also.delete(o.id); }
        if (q.id === "access") answers.access = o.id;
        advance();
      });
      return b;
    };
    const skip = () => {
      if (q.id === "main") answers.main = null;
      if (q.id === "also") answers.also = new Set();
      if (q.id === "access") answers.access = null;
      advance();
    };
    return h("section", { class: "explore-stage explore-quiz", "aria-labelledby": "explore-stage-title" },
      h("div", { class: "explore-quiz-progress" },
        h("p", { class: "explore-quiz-step" }, t("panel.explore.quiz.progress", { step: String(stepNo + 1), total: String(qs.length) })),
        h("div", { class: "explore-quiz-segments", "aria-hidden": "true" },
          qs.map((_, i) => h("span", { class: `explore-quiz-segment${i <= stepNo ? " is-done" : ""}` })))),
      stageHead(q.title),
      q.help ? h("p", { class: "explore-stage-line" }, q.help) : null,
      h("div", { class: "explore-opts" },
        ...q.options.map((o) => optRow(o)),
        q.other ? optRow({ id: "__other", label: t("panel.explore.quiz.other"), icon: "grid" }, true) : null,
        q.nopref ? optRow({ id: "__nopref", label: t("panel.explore.quiz.nopref"), icon: "check" }, true) : null),
      h("div", { class: "explore-quiz-nav" },
        stepNo > 0 ? h("button", { type: "button", class: "btn btn-quiet", onclick: () => { quizStep = stepNo - 1; show(quizStage()); } }, t("panel.explore.quiz.back")) : null,
        h("button", { type: "button", class: "btn btn-quiet", onclick: skip }, t("panel.explore.quiz.skipQuestion")),
        q.multi ? h("button", { type: "button", class: "btn btn-primary", onclick: advance }, t("panel.explore.quiz.continue")) : null),
      h("p", { class: "explore-quiz-exit" },
        h("button", { type: "button", class: "btn btn-quiet explore-clear", onclick: () => go("topics") }, t("panel.explore.quiz.skipAll"))));
  }

  /* ------- the matches: best first, each saying why it is there ------- */
  function resultsStage() {
    const accessOpt = accessOptions.find((o) => o.id === answers.access) || null;
    const ranked = exploreQuizRank(all, {
      main: answers.main, also: [...answers.also],
      access: accessOpt ? { values: accessOpt.match } : null,
    });
    let shownN = EXPLORE_MATCHES;
    const list = h("ul", { class: "resource-list" });
    const moreWrap = h("p", { class: "explore-more-row" });
    const draw = () => {
      clear(list);
      for (const m of ranked.slice(0, shownN)) {
        const card = resourceCard(m.resource);
        const picks = [...m.topics.map((id) => label(id)),
          ...(m.access && accessOpt ? [t(`panel.resources.how.${accessOpt.id}`)] : [])];
        if (picks.length) card.insertBefore(
          h("p", { class: "explore-result-reason" }, t("panel.explore.results.because", { picks: picks.join(" · ") })),
          card.children[1] || null);
        list.appendChild(card);
      }
      clear(moreWrap);
      if (ranked.length > shownN) moreWrap.appendChild(h("button", { type: "button", class: "btn btn-secondary btn-small",
        onclick: () => { const before = shownN; shownN += EXPLORE_MATCHES; draw(); focusCardIn(list, before); } }, t("panel.resources.more")));
    };
    draw();
    return h("section", { class: "explore-stage explore-results", "aria-labelledby": "explore-stage-title" },
      backRow(() => go("start")),
      stageHead(t("panel.explore.results.heading")),
      h("p", { class: "explore-stage-line" }, t("panel.explore.results.text")),
      ranked.length ? list : h("p", { class: "muted" }, t("panel.explore.results.none")),
      ranked.length ? moreWrap : null,
      ranked.length && answers.main ? referrals(answers.main) : null,
      nextStep(),
      h("div", { class: "explore-next-actions explore-results-alts" },
        h("button", { type: "button", class: "btn btn-secondary", onclick: () => go("topics") }, t("panel.explore.start.topics")),
        h("button", { type: "button", class: "btn btn-secondary", onclick: scrollToCatalog }, t("panel.explore.start.all")),
        h("button", { type: "button", class: "btn btn-quiet", onclick: () => { resetQuiz(); go("quiz"); } }, t("panel.explore.results.again"))));
  }

  /* ------- topics: the bubble menu, stacked over its one panel ------- */
  function topicsStage() {
    if (topicsNode) return topicsNode;
    const search = h("input", { type: "search", id: "explore-search", autocomplete: "off", enterkeyhint: "search", placeholder: t("panel.resources.search.placeholder") });
    const searchBox = searchForm(search, "explore-search");
    const clearSearch = h("button", { type: "button", class: "btn btn-quiet explore-clear", hidden: true }, t("panel.explore.search.clear"));
    const count = h("p", { class: "res-count" });
    const bubbles = h("div", { class: "explore-bubbles", role: "group", "aria-labelledby": "explore-stage-title" });
    const panel = h("section", { class: "explore-focus", "aria-labelledby": "explore-panel-title", "aria-live": "polite" },
      h("p", { class: "muted" }, t("panel.resources.loading")));
    const node = h("section", { class: "explore-stage explore-topics", "aria-labelledby": "explore-stage-title" },
      backRow(() => go("start")),
      stageHead(t("panel.explore.menu.heading")),
      h("p", { class: "explore-stage-line" }, t("panel.explore.menu.help")),
      searchBox,
      h("div", { class: "explore-search-row" }, count, clearSearch),
      bubbles,
      panel);
    topicsNode = node;

    let selected = ordered.length ? ordered[0].id : "";
    const offer = settledAnnouncer();
    let mode = "main";            // which screen of the menu shows: "main" topics, or the "more" behind them
    let query = "";
    let searchShown = EXPLORE_FIRST;
    const shown = new Map();      // topic id → how many of its supports the panel has opened
    const bubbleById = new Map();
    let actionIcon = null, actionLabel = null, actionBubble = null;

    function renderPanel() {
      clear(panel);
      if (query) {
        // Search answers in the same panel: the matches, a few at a time, each with the topics it sits
        // under — never the whole catalog at once.
        const found = all.filter((r) => matches(r, query));
        offer(found.length ? t("panel.explore.panel.matchCount", { shown: String(Math.min(searchShown, found.length)), total: String(found.length) }) : t("panel.resources.noMatch"));
        panel.className = "explore-focus explore-panel";
        const cards = found.slice(0, searchShown).map((r) => {
          const card = resourceCard(r);
          const topics = topicLine(r);
          if (topics) card.insertBefore(h("p", { class: "explore-result-topic" }, topics), card.children[1] || null);
          return card;
        });
        panel.append(...[
          portalResults(query, renderPanel),
          panelHead("search", t("panel.explore.panel.matches"),
            t("panel.explore.panel.matchCount", { shown: String(Math.min(searchShown, found.length)), total: String(found.length) })),
          found.length ? h("h3", { class: "explore-panel-sub" }, t("panel.explore.panel.start")) : null,
          found.length ? h("ul", { class: "resource-list" }, cards) : h("p", { class: "muted" }, t("panel.resources.noMatch")),
          found.length > searchShown ? moreRow(() => { const before = searchShown; searchShown += EXPLORE_FIRST; renderPanel(); focusCardIn(panel, before); }) : null,
          nextStep()].filter(Boolean));
        return;
      }
      const g = byTopic.get(selected);
      if (!g) return;
      panel.className = `explore-focus explore-panel tone-${g.tone}`;
      const opened = shown.get(g.id) || EXPLORE_FIRST;
      panel.append(...[
        panelHead(g.icon, g.label, t("panel.explore.menu.count", { count: String(g.items.length) })),
        h("h3", { class: "explore-panel-sub" }, t("panel.explore.panel.start")),
        h("ul", { class: "resource-list" }, g.items.slice(0, opened).map((r) => resourceCard(r))),
        g.items.length > opened ? moreRow(() => { shown.set(g.id, opened + EXPLORE_FIRST); renderPanel(); focusCardIn(panel, opened); }) : null,
        referrals(g.id),
        nextStep()].filter(Boolean));
    }

    function paintMenu() {
      const onScreen = mode === "main" ? primary : more;
      for (const [id, b] of bubbleById) {
        b.hidden = !onScreen.includes(id);
        b.setAttribute("aria-pressed", String(id === selected && !query));
        if (query) {
          const g = byTopic.get(id);
          const hit = g && (g.label.toLowerCase().includes(query) || g.items.some((r) => matches(r, query)));
          b.classList.toggle("has-match", !!hit);
          b.classList.toggle("is-dim", !hit);
        } else b.classList.remove("has-match", "is-dim");
      }
      if (actionBubble) {
        actionIcon.innerHTML = iconSvg(mode === "main" ? "grid" : "back", { size: 22, strokeWidth: 2.2 });
        actionLabel.textContent = t(mode === "main" ? "panel.explore.menu.more" : "panel.explore.menu.back");
        actionBubble.setAttribute("aria-label", actionLabel.textContent);
      }
    }

    for (const g of ordered) {
      const b = h("button", { type: "button", class: `explore-bubble tone-${g.tone}`, "aria-pressed": "false", "aria-controls": "explore-panel-title", "data-topic": g.id },
        h("span", { class: "explore-bubble-icon", "aria-hidden": "true", html: iconSvg(g.icon, { size: 24, strokeWidth: 2 }) }),
        h("span", { class: "explore-bubble-label" }, g.label),
        h("span", { class: "explore-bubble-count" }, t("panel.explore.menu.count", { count: String(g.items.length) })));
      b.addEventListener("click", () => {
        selected = g.id;
        query = ""; search.value = ""; searchShown = EXPLORE_FIRST;
        clearSearch.hidden = true; count.textContent = "";
        paintMenu(); renderPanel();
        panel.scrollIntoView({ block: "nearest", behavior: "auto" });
      });
      bubbleById.set(g.id, b);
      bubbles.appendChild(b);
    }
    if (more.length) {
      actionIcon = h("span", { class: "explore-bubble-icon", "aria-hidden": "true" });
      actionLabel = h("span", { class: "explore-bubble-label" });
      actionBubble = h("button", { type: "button", class: "explore-bubble explore-bubble-action", "aria-pressed": "false" }, actionIcon, actionLabel);
      actionBubble.addEventListener("click", () => { mode = mode === "main" ? "more" : "main"; paintMenu(); });
      bubbles.appendChild(actionBubble);
    }

    const doSearch = () => {
      query = search.value.trim().toLowerCase();
      searchShown = EXPLORE_FIRST;
      clearSearch.hidden = !query;
      count.textContent = "";
      paintMenu(); renderPanel();
    };
    search.addEventListener("input", doSearch);
    // Submitting runs the search and brings its panel into view — the landing a topic tap gives its panel.
    searchBox.addEventListener("submit", (e) => { e.preventDefault(); doSearch(); panel.scrollIntoView({ block: "nearest", behavior: "auto" }); });
    clearSearch.addEventListener("click", () => { search.value = ""; doSearch(); search.focus(); });

    paintMenu();
    renderPanel();
    return node;
  }

  /* ------- the whole list, at the foot of the page: always there, reached by scrolling -------
   * The full catalog, grouped by topic in the catalog's own order as Browse All always showed it,
   * with the Resources page's own filter dress over it — the search box, the topic buttons and
   * Connect's filter groups, combined exactly as site/shared/resource-filters.mjs combines them
   * there. It is not a stage: it never replaces the flow above it, the answers never touch it,
   * and no tap stands between the reader and it.
   * The groups start folded (owner, 12 November 2026, later still): search and the topics are
   * out front, and Connect's groups sit behind the Resources page's own folded line — the
   * sliders line that opens and closes them, one tap each way. A filter pressed in there keeps
   * applying while folded, and the Filtered badge rides in the folded line where the reader
   * can see it, exactly as it does on the Resources page. The fold's state is the page's own:
   * nothing is stored, so a fresh visit starts folded again.
   * Layout round two (owner, 12 November 2026, later again): the search stretches the whole
   * width of the card, and everything now lives in the one card — the topics fold away too,
   * behind their own line above the Filter fold, the way Connect's Resource Finder folds its
   * sixteen topics inside its search card (a disclosure folded at rest, beside a matching
   * filter fold: "two folded controls in one card that open the same way is one thing to
   * learn"). The Filter fold sits inside the card under the topics, labelled just "Filter" —
   * Explore's own key, because the Resources page's line keeps its own words. A topic picked
   * in there keeps applying while folded away, like a filter does. Both folds start folded. */
  const buildCatalogueFoot = () => {
  const catalogSearch = h("input", { type: "search", id: "explore-all-search", autocomplete: "off", enterkeyhint: "search", placeholder: t("panel.resources.search.placeholder") });
  const catalogSearchBox = searchForm(catalogSearch);
  const catalogCats = h("div", { class: "res-cats", role: "group", "aria-labelledby": "explore-all-cats-label" });
  const catalogGroups = h("div", { class: "res-groups" });
  const catalogCount = h("p", { class: "res-count" });
  const catalogFiltered = h("span", { class: "res-filter-on", hidden: true }, t("panel.resources.filter.on"));
  const catalogReset = h("button", { type: "button", class: "btn btn-quiet res-clear", hidden: true }, t("panel.resources.clear"));
  const catalogList = h("div", { class: "explore-all-groups" });
  const catalogTitle = h("h2", { id: "explore-all-title", class: "explore-catalog-title", tabindex: "-1" }, t("panel.explore.all.heading"));
  const catalogTopicsFold = h("details", { class: "res-filter explore-topics-fold" },
    h("summary", { class: "res-filter-toggle" },
      h("span", { class: "res-filter-i", "aria-hidden": "true", html: iconSvg("grid", { size: 20, strokeWidth: 2.2 }) }),
      h("span", { id: "explore-all-cats-label" }, t("panel.resources.category.label")),
      h("span", { class: "res-filter-chev", "aria-hidden": "true", html: iconSvg("chevronDown", { size: 20, strokeWidth: 2.4 }) })),
    h("div", { class: "res-filter-body" }, catalogCats));
  const catalogFold = h("details", { class: "res-filter explore-filter-fold" },
    h("summary", { class: "res-filter-toggle" },
      h("span", { class: "res-filter-i", "aria-hidden": "true", html: iconSvg("sliders", { size: 20, strokeWidth: 2.2 }) }),
      h("span", {}, t("panel.explore.filter.toggle")), catalogFiltered,
      h("span", { class: "res-filter-chev", "aria-hidden": "true", html: iconSvg("chevronDown", { size: 20, strokeWidth: 2.4 }) })),
    h("div", { class: "res-filter-body" }, catalogGroups));
  const catalogNode = h("section", { class: "explore-all explore-catalog", "aria-labelledby": "explore-all-title" },
    catalogTitle,
    h("p", { class: "explore-stage-line" }, t("panel.explore.all.text", { count: String(all.length) })),
    h("div", { class: "res-filter explore-filter-card" },
      h("div", { class: "res-filter-body" },
        catalogSearchBox,
        catalogTopicsFold,
        catalogFold)),
    h("div", { class: "res-foot" }, catalogCount, catalogReset),
    catalogList);
  let catalogChosen = "";
  const offerCatalog = settledAnnouncer();
  let catalogInteracted = false;   // the reader has searched or filtered: settled outcomes are announced from here on
  const catalogPressed = {};       // group id → the option ids pressed in it
  const catalogAnyPressed = () => Object.values(catalogPressed).some((set) => set.size);
  const catalogOption = (groupId, id, words) => {
    const b = h("button", { type: "button", class: "res-opt", "aria-pressed": "false", "data-group": groupId, "data-opt": id },
      h("span", { class: "res-opt-i", "aria-hidden": "true", html: iconSvg("check", { size: 16, strokeWidth: 3 }) }), h("span", {}, words));
    b.addEventListener("click", () => {
      const set = catalogPressed[groupId];
      if (set.has(id)) set.delete(id); else set.add(id);
      catalogInteracted = true;
      renderCatalog();
    });
    return b;
  };
  const catalogGroup = ({ group: g, options, none }) => {
    catalogPressed[g.id] = new Set();
    const labelId = `explore-all-f-${g.id}`;
    return h("div", { class: "res-group", role: "group", "aria-labelledby": labelId },
      h("p", { class: "res-group-label", id: labelId }, t(`panel.resources.f.${g.id}`)),
      h("div", { class: "res-opts" },
        ...options.map((o) => catalogOption(g.id, o.id, t(`panel.resources.${g.id}.${o.id}`))),
        none ? catalogOption(g.id, NOT_SPECIFIED, t("panel.resources.none")) : null));
  };
  const catalogChip = (id, words, icon, i) => {
    const b = h("button", { type: "button", class: `res-chip tone-${i % 4}`, "aria-pressed": String(id === catalogChosen), "data-cat": id },
      h("span", { class: "res-chip-i", "aria-hidden": "true", html: iconSvg(icon, { size: 18, strokeWidth: 2.2 }) }), h("span", {}, words));
    b.addEventListener("click", () => { catalogChosen = id; catalogInteracted = true; renderCatalog(); });
    return b;
  };
  catalogCats.append(catalogChip("", t("panel.resources.category.all"), "grid", 0),
    ...facets.map((f, i) => catalogChip(f.id, label(f.id), categoryIcon(f.id), i + 1)));
  // Cost and Eligibility on the left, the rest on the right — the Resources page's arrangement.
  const catalogOffered = offeredFilters(all);
  const catalogLeft = catalogOffered.filter((o) => ["cost", "who"].includes(o.group.id)).map(catalogGroup);
  const catalogRight = catalogOffered.filter((o) => !["cost", "who"].includes(o.group.id)).map(catalogGroup);
  for (const col of [catalogLeft, catalogRight]) if (col.length) catalogGroups.appendChild(h("div", { class: "res-col" }, ...col));
  // No offered groups, no fold: the line that opens them is not shown either.
  catalogFold.hidden = !catalogOffered.length;
  function renderCatalog() {
    const q = catalogSearch.value.trim().toLowerCase();
    const passes = (r) => (!catalogChosen || (r.categories || []).includes(catalogChosen)) && passesFilters(r, catalogPressed)
      && (!q || matches(r, q));
    const shown = new Set(all.filter(passes));
    for (const b of catalogCats.children) b.setAttribute("aria-pressed", String(b.dataset.cat === catalogChosen));
    for (const b of catalogGroups.querySelectorAll(".res-opt")) b.setAttribute("aria-pressed", String(catalogPressed[b.dataset.group].has(b.dataset.opt)));
    const on = !!(catalogChosen || q || catalogAnyPressed());
    catalogReset.hidden = !on;
    catalogFiltered.hidden = !on;
    catalogCount.textContent = t("panel.resources.count", { shown: String(shown.size), total: String(all.length) });
    if (catalogInteracted) offerCatalog(shown.size ? catalogCount.textContent : t("panel.resources.noMatch"));
    clear(catalogList);
    const strip = portalResults(q, renderCatalog);
    if (strip) catalogList.appendChild(strip);
    if (!shown.size) { catalogList.appendChild(h("p", { class: "muted" }, t("panel.resources.noMatch"))); return; }
    for (const g of data) {
      const items = g.items.filter(passes);
      if (!items.length) continue;
      catalogList.appendChild(h("div", { class: "explore-all-group" },
        h("h3", { class: "explore-all-title" },
          h("span", { class: "explore-all-icon", "aria-hidden": "true", html: iconSvg(g.icon, { size: 20, strokeWidth: 2 }) }),
          h("span", {}, g.label),
          h("span", { class: "explore-all-count" }, t("panel.explore.menu.count", { count: String(items.length) }))),
        h("ul", { class: "resource-list" }, items.map((r) => resourceCard(r)))));
    }
  }
  catalogReset.addEventListener("click", () => {
    catalogSearch.value = ""; catalogChosen = "";
    for (const set of Object.values(catalogPressed)) set.clear();
    catalogInteracted = true;
    renderCatalog(); catalogSearch.focus();
  });
  catalogSearch.addEventListener("input", () => { catalogInteracted = true; renderCatalog(); });
  // Submitting runs the search and lands on the catalogue: its heading, as Browse All Resources lands there.
  catalogSearchBox.addEventListener("submit", (e) => { e.preventDefault(); renderCatalog(); catalogTitle.focus({ preventScroll: true }); catalogList.scrollIntoView({ block: "nearest", behavior: "auto" }); });
  renderCatalog();
  catalogFoot = { node: catalogNode, title: catalogTitle };
  body.appendChild(catalogNode);
  };

  // Page 1 first: the start stage is drawn from it, and the rest of the catalog follows behind
  // that draw — the topic index and the whole list at the foot are built when it is whole.
  const { first, ready } = loadCatalogue(() => flow.isConnected);
  try {
    const r = await first;
    all = catalogueList([r]);
    facets = (r.facets && r.facets.categories) || [];
  } catch {
    clear(flow).appendChild(h("p", { class: "muted" }, t("panel.resources.error")));
    return;
  }
  if (!all.length) {
    clear(flow).appendChild(h("p", { class: "muted" }, t("panel.resources.empty")));
    return;
  }
  show(startStage(), { scroll: false });
  ready.then((full) => {
    if (!full || !flow.isConnected) { resolveReady(); return; }
    all = full;
    buildIndex();
    buildCatalogueFoot();
    complete = true;
    resolveReady();
  }, () => {
    loadFailed = true;
    if (flow.isConnected) { clear(flow).appendChild(h("p", { class: "muted" }, t("panel.resources.error"))); }
    resolveReady();
  });
}
/* ---------------- Get involved: Student Supporter trainings from the intranet ---------------- */

const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const fmtDay = (d) => { const x = new Date(`${d}T12:00:00`); return Number.isNaN(x.getTime()) ? d : dayFmt.format(x); };
const fmtTime = (hm) => { const x = new Date(`2000-01-01T${hm}:00`); return Number.isNaN(x.getTime()) ? hm : timeFmt.format(x); };

function trainingCard(e, applying, sharedDescription) {
  // Dates and times are the intranet's own (Madison time), shown as written there. While applications
  // are open on Badger SPILL, signing up for a session IS applying: the button opens the application
  // with that session chosen.
  const days = e.endDate && e.endDate !== e.date ? `${fmtDay(e.date)} – ${fmtDay(e.endDate)}` : fmtDay(e.date);
  const times = e.start && e.end ? t("panel.involved.training.time", { start: fmtTime(e.start), end: fmtTime(e.end) }) : e.start ? fmtTime(e.start) : "";
  return h("li", { class: "training-card" },
    h("div", { class: "training-head" }, h("h3", { "data-data": "" }, e.name), e.full ? h("span", { class: "badge badge-warn" }, t("panel.involved.training.full")) : null),
    h("p", { class: "training-when", "data-data": "" }, times ? `${days} · ${times}` : days),
    e.location ? h("dl", { class: "training-facts" }, h("dt", {}, t("panel.involved.training.where")), h("dd", { "data-data": "" }, e.location)) : null,
    e.description && !sharedDescription ? h("p", { class: "training-desc", "data-data": "" }, e.description) : null,
    e.full ? h("p", { class: "muted small" }, t("panel.involved.training.fullNote"))
      : applying ? h("a", { class: "btn btn-primary btn-small", href: `/apply/?session=${encodeURIComponent(e.id)}` },
        h("span", {}, t("panel.involved.apply.session")), h("span", { class: "visually-hidden", "data-data": "" }, `: ${e.name}`))
      : safeHref(e.signupUrl) ? h("a", { class: "btn btn-primary btn-small", href: safeHref(e.signupUrl), target: "_blank", rel: "noopener noreferrer" },
        h("span", {}, t("panel.involved.training.signup")), h("span", { class: "visually-hidden", "data-data": "" }, `: ${e.name}`)) : null);
}

let training = null;   // loaded once per page; a redraw (edit mode) reuses it

async function trainingSection(body, applying) {
  const list = h("ul", { class: "training-list", "aria-live": "polite" }, ...loadingItems(t("panel.involved.training.loading"), 3, "li"));
  // While applications are open here, the application is the way to sign up; otherwise the intranet's form is.
  const intro = applying ? "" : md("panel.involved.training.intro");
  const applyIntro = applying ? md("panel.involved.apply.intro") : "";
  const applicationNote = applying ? h("div", { class: "apply-callout" }, applyIntro ? h("div", { html: applyIntro }) : null) : null;
  // Wait for availability before offering the fallback, so a focused action is never removed by a late result.
  const fallback = () => applicationNote?.appendChild(h("a", { class: "btn btn-accent", href: "/apply/" }, t("panel.involved.apply.button")));
  body.appendChild(h("section", { class: "training", "aria-labelledby": "training-heading" },
    h("h2", { id: "training-heading", class: "info-subhead" }, t("panel.involved.training.heading")),
    intro ? h("div", { class: "training-intro", html: intro }) : null, applicationNote, list));
  try {
    if (!training) {
      const r = await fetch("/api/public/training").then((x) => x.json());
      if (!r.ok) throw new Error("load");
      training = r;
    }
  } catch {
    clear(list).appendChild(h("li", { class: "muted" }, t("panel.involved.training.error")));
    fallback();
    return;
  }
  clear(list);
  const events = training.events || [];
  if (!events.length) list.appendChild(h("li", { class: "muted" }, t("panel.involved.training.empty")));
  // The same description on every session is said once, above them, not on each card.
  const shared = events.length > 1 && events[0].description && events.every((e) => e.description === events[0].description) ? events[0].description : "";
  if (shared) list.before(h("p", { class: "training-shared", "data-data": "" }, shared));
  for (const e of events) list.appendChild(trainingCard(e, applying, !!shared));
  if (!events.some(e => !e.full)) fallback();
  if (training.fictional && events.length) list.after(h("p", { class: "muted small" }, t("panel.involved.training.fictional")));
  return {list,events};
}

/* ---------------- Get involved: the SPILL form on another site's page ----------------
 * The embed offer, opened as a pop-up from its heading button on this page. The code offered is
 * built from this page's own address, so each campus offers its own /embed page. The form itself
 * is served by /embed (site/embed/index.html): the host site pastes the code, the frame's page
 * reports its height (assets/js/embed.js), and the script half of the code offered first is the
 * host's side of that — it trusts a height only from this origin and only within bounds. The
 * plain frame alone, without the script, stands in full inside the pop-up, under the full code. */

const EMBED_HEIGHT = 710;   // the pasted frame's height when the host adds no script: the form's measured height at its design width, with a small margin

function embedCopyRow(code, buttonKey) {
  const done = h("span", { class: "embed-copied", role: "status", hidden: true }, t("panel.involved.embed.copied"));
  const btn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t(buttonKey));
  btn.addEventListener("click", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(code); ok = true; } catch { /* the clipboard needs a permission some browsers withhold: fall back to selecting from a scratch field */ }
    if (!ok) {
      const ta = h("textarea", { class: "visually-hidden", readonly: true });
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
    }
    if (ok) { done.hidden = false; announce(t("panel.involved.embed.copied")); }
  });
  return h("p", { class: "embed-copy-row" }, btn, " ", done);
}

function embedShareSection() {
  const opener = h("button", { type: "button", class: "learn-toggle embed-share-toggle", "aria-haspopup": "dialog" },
    h("span", {}, t("panel.involved.embed.heading")));
  opener.addEventListener("click", () => embedDialog(opener));
  return h("section", { class: "embed-share", "aria-labelledby": "embed-share-heading" },
    h("h2", { id: "embed-share-heading", class: "info-subhead embed-share-heading" }, opener));
}

/* The embed offer as a pop-up (the owner, 5 December 2026): the portal's own dialog pattern, the
 * Record pop-up's shape — built when it is opened and gone when it closes, so its words are the
 * registry's at the moment it opens. Nothing in it folds: the smaller code stands in full under
 * its own heading, and the example button sits centred at the foot. The Copy buttons stay where
 * they stood, under the code each one copies, with the copied note beside them. */
function embedDialog(opener) {
  const origin = location.origin;
  const words = t("panel.involved.embed.button");
  const frameCode = `<iframe src="${origin}/embed" title="${words}" style="width:100%;max-width:640px;height:${EMBED_HEIGHT}px;border:0" loading="lazy"></iframe>`;
  const scriptCode = [
    "<script>",
    "window.addEventListener(\"message\", function (e) {",
    `  if (e.origin !== "${origin}") return;`,
    `  var f = document.querySelector('iframe[src="${origin}/embed"]');`,
    "  if (!f || e.source !== f.contentWindow) return;",
    "  if (!e.data || e.data.type !== \"spill:resize\") return;",
    "  var h = Number(e.data.height);",
    "  if (!isFinite(h)) return;",
    "  f.style.height = Math.min(2400, Math.max(420, Math.ceil(h))) + \"px\";",
    "});",
    "</script>",
  ].join("\n");
  const buttonCode = `<a href="${origin}">${words}</a>`;
  const fullCode = `${frameCode}\n${scriptCode}`;
  const codeBox = (code) => h("div", { class: "embed-code" }, h("pre", {}, h("code", {}, code)));
  const small = h("div", { class: "embed-small" },
    h("h3", { class: "embed-small-heading" }, t("panel.involved.embed.smallToggle")),
    h("p", {}, t("panel.involved.embed.smallIntro")),
    codeBox(frameCode),
    embedCopyRow(frameCode, "panel.involved.embed.copy"));
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("panel.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "embed-dialog", "aria-labelledby": "embed-dialog-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "embed-dialog-title" }, t("panel.involved.embed.heading")), close),
    h("div", { class: "dialog-body" },
      h("div", { html: md("panel.involved.embed.intro") }),
      h("p", {}, t("panel.involved.embed.copyIntro")),
      codeBox(fullCode),
      embedCopyRow(fullCode, "panel.involved.embed.copy"),
      small,
      h("p", {}, t("panel.involved.embed.buttonIntro")),
      codeBox(buttonCode),
      embedCopyRow(buttonCode, "panel.involved.embed.buttonCopy"),
      h("p", {}, t("panel.involved.embed.styledIntro")),
      h("p", { class: "embed-example" }, h("a", { class: "btn btn-primary", href: origin }, words))));
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
}

/* ---------------- Alumni: every academic year that has ended, and a form to stay in touch ----------------
 * The server decides which years are shown (only ended ones, so a year joins on 1 July by itself) and
 * who is on them; the page only filters by year. */

let alumniPopup = null;
let alumniPopupShown = false;
let alumniOpener = null;

export function openAlumniSignup() {
  if (!alumniPopup || alumniPopup.open) return;
  alumniPopupShown = true;
  openDialog(alumniPopup, alumniOpener);
}

/* The pop-up wears the announcement pop-ups' look (the owner, 6 December 2026: the alumni stay-connected
 * pop-up "also be stylized like the other announcements"): the same build as lib/announcements.js >
 * openAnnouncement — the pastel band with the moving logo beside the title and the soft wave under it,
 * the floating bordered close button, the ann-inner body. The form inside is unchanged, words and all. */
function ensureAlumniSignup(siteKey) {
  if (alumniPopup) { alumniPopup.signup.setSiteKey(siteKey); alumniPopup.redraw(); return; }
  const close = h("button", { type: "button", class: "icon-btn ann-close", "data-aria-label": "panel.close", "aria-label": t("panel.close"), html: iconSvg("close", { size: 22 }) });
  const logo = h("img", { class: "ann-logo", src: "/assets/img/logo-wide-480.webp", alt: "", width: 240, height: 164, decoding: "async",
    srcset: "/assets/img/logo-wide-240.webp 240w, /assets/img/logo-wide-288.webp 288w, /assets/img/logo-wide-480.webp 480w, /assets/img/logo-wide-720.webp 720w", sizes: "150px" });
  applyImage(logo, "home.annImage");
  const title = h("h2", { id: "alumni-popup-title", "data-copy": "panel.alumni.form.heading" }, t("panel.alumni.form.heading"));
  const intro = h("p", { "data-copy": "panel.alumni.popup.intro" }, t("panel.alumni.popup.intro"));
  const signup = alumniForm(siteKey);
  alumniPopup = h("dialog", { class: "ann-dialog alumni-dialog", "aria-labelledby": "alumni-popup-title", "aria-describedby": "alumni-popup-intro" },
    close,
    h("div", { class: "ann-top" }, h("div", { class: "ann-hero" }, logo, title), wave("ann-wave")),
    h("div", { class: "ann-inner" }, intro, signup));
  alumniPopup.signup = signup;
  intro.id = "alumni-popup-intro";
  close.addEventListener("click", () => closeDialog(alumniPopup));
  alumniPopup.addEventListener("click", (e) => { if (e.target === alumniPopup) closeDialog(alumniPopup); });
  alumniPopup.addEventListener("close", () => alumniOpener?.focus());
  alumniPopup.redraw = () => { title.textContent = t("panel.alumni.form.heading"); intro.textContent = t("panel.alumni.popup.intro"); close.setAttribute("aria-label", t("panel.close")); signup.redraw(); };
  document.body.appendChild(alumniPopup);
  stageLogo(logo);
}

let alumniData = null;   // loaded once per page; a redraw (edit mode) reuses it

function alumniYears(list, years, chosen) {
  clear(list);
  const shown = chosen === "all" ? years : years.filter((y) => String(y.year) === chosen);
  for (const y of shown) {
    list.appendChild(h("section", { class: "alumni-year", "aria-labelledby": `alumni-${y.year}` },
      h("div", { class: "alumni-year-head" },
        h("h3", { id: `alumni-${y.year}` }, t("panel.alumni.year", { year: yearLabel(y.year) })),
        h("span", { class: "muted small" }, t("panel.alumni.count", { count: String(y.people.length) }))),
      h("ul", { class: "alumni-people" }, y.people.map((p) => h("li", {},
        h("span", { class: "alumni-name", "data-data": "" }, p.name),
        h("span", { class: "alumni-role", "data-data": p.role ? "" : null }, p.role || t("panel.alumni.role")))))));
  }
}

async function alumniSection(body) {
  const select = h("select", { id: "alumni-year" }, h("option", { value: "all" }, t("panel.alumni.filter.all")));
  const filter = h("div", { class: "field alumni-filter", hidden: true }, h("label", { for: "alumni-year" }, t("panel.alumni.filter")), select);
  const list = h("div", { class: "alumni-list", "aria-live": "polite" }, ...loadingItems(t("panel.alumni.loading"), 3, "p"));
  const opener = h("button", { type: "button", class: "btn btn-accent", "aria-haspopup": "dialog", "data-copy": "panel.alumni.form.heading" }, t("panel.alumni.form.heading"));
  alumniOpener = opener;
  opener.addEventListener("click", openAlumniSignup);
  const openerRow = h("p", {}, opener);
  body.appendChild(openerRow);
  body.appendChild(h("section", { class: "alumni", "aria-labelledby": "alumni-heading" },
    h("h2", { id: "alumni-heading", class: "info-subhead" }, t("panel.alumni.list.heading")), filter, list));
  try {
    if (!alumniData) {
      const r = await fetch("/api/public/alumni").then((x) => x.json());
      if (!r.ok) throw new Error("load");
      alumniData = r;
    }
  } catch {
    clear(list).appendChild(h("p", { class: "muted" }, t("panel.alumni.error")));
    if (!list.isConnected) return;
    ensureAlumniSignup("");
    if (!alumniPopupShown && !new URLSearchParams(location.search).has("edit")) openAlumniSignup();
    return;
  }
  if (!list.isConnected) return;
  const years = alumniData.years || [];
  if (!years.length) clear(list).appendChild(h("p", { class: "muted" }, t("panel.alumni.empty")));
  else {
    for (const y of years) select.appendChild(h("option", { value: String(y.year) }, yearLabel(y.year)));
    filter.hidden = years.length < 2;
    select.addEventListener("change", () => alumniYears(list, years, select.value));
    alumniYears(list, years, "all");
    if (alumniData.testing) list.after(h("p", { class: "muted small" }, t("panel.alumni.fictional")));
  }
  // Alumni Sign-Ups wizard: while sign-ups are closed the page keeps its list and drops the form —
  // no opener, no pop-up. (The server refuses a sent sign-up too.)
  if (alumniData.signupsOpen === false) { openerRow.remove(); return; }
  ensureAlumniSignup(alumniData.captchaSiteKey || "");
  if (!alumniPopupShown && !new URLSearchParams(location.search).has("edit")) openAlumniSignup();
}

function alumniForm(siteKey) {
  let captchaToken = "";
  const field = (id, type, label, help, attrs = {}) => {
    const input = h("input", { type, id: `alumni-${id}`, name: id, ...attrs, ...(help ? { "aria-describedby": `alumni-${id}-help` } : {}) });
    const helper=id==="name"?null:h("p", { id: `alumni-${id}-help`, class: "help", hidden:!help, "data-copy": `panel.alumni.form.${id}Help` }, help);
    return { input, helper, el: h("div", { class: "field" }, h("label", { for: `alumni-${id}`, "data-copy": `panel.alumni.form.${id}` }, label), helper, input) };
  };
  const name = field("name", "text", t("panel.alumni.form.name"), "", { autocomplete: "name", required: true, maxlength: "120" });
  const email = field("email", "email", t("panel.alumni.form.email"), t("panel.alumni.form.emailHelp"), { autocomplete: "email", required: true, maxlength: "254" });
  const years = field("years", "text", t("panel.alumni.form.years"), t("panel.alumni.form.yearsHelp"), { maxlength: "120" });
  const box = h("div", { class: "captcha-box" });
  const submit = h("button", { type: "submit", class: "btn btn-accent", "data-copy": "panel.alumni.form.submit" }, t("panel.alumni.form.submit"));
  const out = h("div", { "aria-live": "polite" });
  const privacy = md("panel.alumni.form.privacy");
  const form = h("form", { class: "alumni-form", novalidate: true }, name.el, email.el, years.el,
    privacy ? h("div", { class: "muted small", "data-md": "panel.alumni.form.privacy", html: privacy }) : null, box, h("div", { class: "btn-row btn-row-end" }, submit), out);
  let captchaKey = siteKey;
  let captcha = mountCaptcha(box, siteKey, (tok) => { captchaToken = tok; }, { id: "alumni-captcha" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    // While text is being edited on the page, the form shows but sends nothing.
    if (document.body.classList.contains("edit-on") || new URLSearchParams(location.search).has("edit")) return;
    for (const f of [name, email, years]) f.input.removeAttribute("aria-invalid");
    submit.disabled = true; submit.setAttribute("aria-busy", "true");
    submit.textContent = t("panel.alumni.form.working");
    try {
      await call("alumni.signup", { name: name.input.value, email: email.input.value, years: years.input.value, captchaToken });
      form.replaceChildren(h("p", { class: "alert alert-success", role: "status", tabindex: "-1", "data-copy": "panel.alumni.form.done" }, t("panel.alumni.form.done")));
      form.firstChild.focus();
      return;
    } catch (err) {
      captcha.reset();
      const errors = err.code === "form.invalid" && err.body && Array.isArray(err.body.errors) ? err.body.errors : [];
      for (const x of errors) { const f = { name, email, years }[x.field]; if (f) f.input.setAttribute("aria-invalid", "true"); }
      const first = errors.length && { name, email, years }[errors[0].field];
      if (first) first.input.focus();
      errorPopup(errors.length ? errors.map((x) => errorText(x.code)) : errorText(err.code));
    }
    submit.disabled = false; submit.removeAttribute("aria-busy");
    submit.textContent = t("panel.alumni.form.submit");
  });
  const signup = h("section", { class: "alumni-signup", "aria-labelledby": "alumni-popup-title" }, form);
  signup.redraw=()=>{
    for(const el of signup.querySelectorAll("[data-copy]"))el.textContent=t(el.dataset.copy);
    for(const el of signup.querySelectorAll("[data-md]"))el.innerHTML=md(el.dataset.md);
    for(const f of [email,years]) {
      f.helper.hidden=!f.helper.textContent.trim();
      if(f.helper.hidden)f.input.removeAttribute("aria-describedby");
      else f.input.setAttribute("aria-describedby",f.helper.id);
    }
  };
  signup.setSiteKey = (key) => {
    if (!key || key === captchaKey || !box.isConnected) return;
    captcha.reset(); clear(box); captchaKey = key;
    captcha = mountCaptcha(box, key, (tok) => { captchaToken = tok; }, { id: "alumni-captcha" });
  };
  return signup;
}

/* ---------------- the three policies ---------------- */

/* Privacy, Terms of use and Accessibility: which version this is, About This Website when it has words (the
 * same on all three; empty since 24 October 2026), then the page's own part. The Privacy Policy and the Terms
 * of Use come in sections, a title and text each, edited as one list (a section with no title is its text
 * alone: the Privacy Policy opens that way); the Accessibility Statement is one text. The current version
 * only (the owner, 17 October 2026: "I also don't need to show old versions of the privacy, terms,
 * accessiblity terms anymore"); the words it replaced are kept in docs/policy-versions.mjs. */
export function policyText(id) {
  const effective = md("panel.policy.effective");
  const about = md("panel.policy.about.body");
  const sections = id === "accessibility" ? null : (value(`panel.${id}.sections`) || []).filter((s) => s && (s.title || s.text));
  return h("div", { class: "info-prose policy" },
    effective ? h("div", { class: "policy-effective", html: effective }) : null,
    about ? [h("h2", {}, t("panel.policy.about.heading")), h("div", { html: about })] : null,
    h("h2", {}, t(`panel.${id}.heading`)),
    sections ? h("div", { "data-edit-list": `panel.${id}.sections` }, sections.map((s) => [
      s.title ? h("h3", {}, s.title) : null,
      s.text ? h("div", { html: toHtml(s.text) }) : null]))
      : h("div", { html: md("panel.accessibility.statement") }));
}

/* ---------------- one page ---------------- */

/* The sentence under the page's heading, if the page has one. */
export function pageLede(id) {
  const key = { testimonials: "panel.testimonials.intro", resources: "panel.resources.intro", explore: "panel.explore.intro", involved: "panel.involved.body", about: "panel.about.body", history: "panel.history.intro", alumni: "panel.alumni.body", changelog: "panel.changelog.intro" }[id];
  return key ? md(key) : "";
}

/* The Version History page: the tracked changelog (docs/CHANGELOG.md) displayed whole — every
 * period, its introduction, every category and bullet, in the source's order — with only the title
 * and how-to-read helper text dropped (SPILL-CHANGELOG-OPEN-5). The words are the document's own,
 * declared data: they change by editing the changelog in the repository, where the version-history
 * gate checks them, never on this page. */
function changelogBody() {
  return h("div", { class: "info-prose changelog", "data-data": "" },
  h("p", { class: "changelog-current" }, t("panel.changelog.current", { version: BUILD_INFO.version || "" })),
  CHANGELOG.map((period) => [
    h("h2", { class: "changelog-period" }, period.heading),
    period.intro.map((p) => h("div", { class: "changelog-intro", html: toHtml(p) })),
    period.categories.map((cat) => [
      h("h3", { class: "changelog-category" }, cat.name),
      h("ul", { class: "changelog-list" }, cat.bullets.map((b) => h("li", { html: toHtml(b, {}, { inlineOnly: true }) }))),
    ]),
  ]));
}

export function renderPageBody(id, body, { applying = false } = {}) {
  disposeProcess(body);
  clear(body);
  const add = (...nodes) => { for (const n of nodes) if (n) body.appendChild(n); };
  if (id === "how") {
    mountProcess(body, { steps: value("home.process.steps"), safetyHtml: md("home.process.safety") });
  } else if (id === "confidential") {
    add(cardList("panel.confidential.points", "grid"), paragraph("panel.confidential.more", "panel-more"));
  } else if (id === "testimonials") {
    testimonialCards(body);
    // How to add one (the owner, 10 October 2026): the form is on the private page a SPILLer's replies arrive on.
    const share = md("panel.testimonials.share");
    if (share) add(h("div", { class: "panel-callout" }, h("span", { class: "panel-card-icon", html: iconSvg("send", { size: 22, strokeWidth: 2 }) }), h("div", { html: share })));
  } else if (id === "resources") {
    resourcesSection(body);
  } else if (id === "explore") {
    exploreSection(body);
  } else if (id === "involved") {
    const steps = cardList("panel.involved.steps", "path", "h3");
    if (steps) add(h("h2", { class: "info-subhead" }, t("panel.involved.steps.heading")), steps);
    const trainingLoad=trainingSection(body, applying);
    mountRecruitment(body,{training:trainingLoad});
    add(embedShareSection());
  } else if (id === "about") {
    // About reads top to bottom: what to expect, then the story (where it began, who carries it on). A part whose
    // sentence is emptied is left out, and the story heading goes with the last part.
    const points = cardList("panel.about.points", "grid", "h3");
    if (points) add(h("h2", { class: "info-subhead about-subhead" }, t("panel.about.points.heading")), points);
    const parts = [["history", "/history/", "book", "tone-3"], ["alumni", "/alumni/", "star", "tone-1"]]
      .filter(([k]) => md(`panel.about.${k}`))
      .map(([k, href, icon, tone]) => h("div", { class: `about-story-part ${tone}` },
        h("span", { class: "about-story-icon", html: iconSvg(icon, { size: 20, strokeWidth: 2 }) }),
        h("h3", { class: "about-story-title" }, t(`panel.about.${k}.title`)),
        h("div", { class: "about-story-text", html: md(`panel.about.${k}`) }),
        h("a", { class: "about-story-link", href }, h("span", {}, t(`panel.about.${k}.link`)), h("span", { class: "about-story-arrow", "aria-hidden": "true", html: iconSvg("arrow", { size: 18, strokeWidth: 2.4 }) }))));
    if (parts.length) add(h("section", { class: "about-story-wrap" }, h("h2", { class: "about-story-heading" }, t("panel.about.story.heading")), h("div", { class: "about-story" }, parts)));
  } else if (id === "history") {
    const items = value("panel.history.timeline") || [];
    add(h("ol", { class: "history-timeline", "data-edit-list": "panel.history.timeline" }, items.map((it,index) => {
      const split=String(it.title).indexOf(" — "),dated=split>0,era=dated?valuePart("panel.history.timeline",list=>list[index].title.slice(0,split)):"";
      return h("li", {class:`history-stop tone-${index%4}${dated?"":" history-undated"}`},
        dated?h("div",{class:"history-era","aria-hidden":"true"},h("span",{},era)):null,
        h("div",{class:"history-chapter"},h("h2",{},dated?h("span",{class:"visually-hidden"},it.title.slice(0,split+3)):null,dated?it.title.slice(split+3):it.title),
          h("div",{class:"history-copy",html:toHtml(it.text)})));
    })), paragraph("panel.history.back", "panel-more"));
  } else if (id === "alumni") {
    alumniSection(body);
  } else if (id === "changelog") {
    add(changelogBody());
  } else {
    add(policyText(id));
  }
}
