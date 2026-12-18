/* PEOPLE — everyone on the way to becoming a Student Supporter, as one journey: application → training
 * → forms → Connect account → practice → activation. Each step says how many people are there, who
 * acts next, and links to the list where that work is done. Above it, the people-work on this person's
 * Today. Built from what Applications and Membership already show; nothing new is decided here. */

import { call } from "../lib/api.js";
import { holdPipeline, holdDirectory } from "../lib/hold.js";
import { busy } from "../lib/dom.js";
import { h, t, md, page, section, table, stackable, badge, statusLabel, notice, showError, confirmDialog, sinceAction, whenShort, JOURNEY, ROLE_ORDER, roleTitle, topRole, emptyNote, listBar, titleTools, viewAsButton, openDialog, closeDialog, APPLICANT_STAGE_TONE } from "./ui.js";
import { taskCard, iconSpan, leadKey } from "./work-ui.js";
import { iconSvg } from "/shared/icons.mjs";
import { trail } from "./trail.js";
import { avatar } from "./photos.js";
import { remembered } from "./choices.js";
import { reminderBulk } from "./reminders.js";
import { pageMenu, tabsMore } from "./menus.js";
import { sendCallout } from "./mail-preview.js";
import { mailEveryone } from "./application-import.js";
import { CAMPUS } from "/shared/campus.generated.mjs";

export const routes = [
  { pattern: /^\/people$/, render },
  { pattern: /^\/directory$/, render: renderDirectory, caps: ["directory.read"] },
];

/* The person-table cells Membership's lists and the Directory's Active Supporters view share: the
 * readiness chips, the stage, the Connect account state, and where a name leads. They live here, with
 * the Directory, since the combine (3 December 2026) made it the one find-a-person list; Membership
 * imports them back for its Onboarding and Suspended lists. */
export const REQS = ["training", "rrr", "agreement", "topic_form", "resource_form", "onboarding_form", "practice"];

export function chips(readiness) {
  return h("ul", { class: "chip-list" }, REQS.map((k) => {
    const r = readiness.requirements[k];
    const state = r.done ? "done" : r.required ? "todo" : "na";
    return h("li", { class: `chip chip-${state}` },
      h("span", { "aria-hidden": "true" }, state === "done" ? "✓ " : state === "todo" ? "○ " : "– "),
      t(`portal.home.readiness.${k}`), h("span", { class: "visually-hidden" }, `: ${state === "done" ? t("portal.home.readiness.done") : state === "todo" ? t("portal.home.readiness.todo") : t("portal.home.readiness.notRequired")}`));
  }));
}

/* The Record column of the person tables (the owner, 5 December 2026): the readiness stages as
 * one fraction — how many of the seven are done. The chip stack it replaced wrapped inside its
 * narrow column and stood as tall ovals; a fraction cannot. The fraction first stood as the
 * link to the person's own page; the owner ruled the same day that it opens the breakdown
 * pop-up instead (recordDialog below), so the stages stand on the list itself. The name keeps
 * leading to the person's own page. A row with no readiness to break down keeps the old shape:
 * the fraction as the page link, or plain where there is no page to lead to. */
export function recordCell(ctx, p) {
  const reqs = (p.readiness && p.readiness.requirements) || {};
  const done = REQS.filter((k) => reqs[k] && reqs[k].done).length;
  const frac = `${done}/${REQS.length}`;
  const label = `${frac}: ${t("member.record.open", { name: p.name, done: String(done), total: String(REQS.length) })}`;
  if (!p.readiness) {
    if (!p.personId && !p.applicantId) return h("span", {}, frac);
    return h("a", { class: "record-frac", href: personHref(ctx, p.personId, p.applicantId), "aria-label": label }, frac);
  }
  const b = h("button", { type: "button", class: "btn-link record-frac", "aria-label": label }, frac);
  b.addEventListener("click", () => recordDialog(p, b));
  return b;
}

/* The breakdown behind the fraction (the owner, 5 December 2026): a pop-up on the portal's own
 * dialog pattern — every stage, done or still owed, in the record page's own words — so what a
 * member has completed stands on the list itself, without leaving it. */
function recordDialog(p, opener) {
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "record-dialog", "aria-labelledby": "record-dialog-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "record-dialog-title" }, t("member.record.title", { name: p.name })), close),
    h("div", { class: "dialog-body" }, recordBreakdown(p)));
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
}

/* The stages one by one, the record page's requirements table drawn again: the stage's name
 * beside its standing — done, still owed, or not required for this person. */
function recordBreakdown(p) {
  const reqs = (p.readiness && p.readiness.requirements) || {};
  const rows = REQS.map((k) => { const r = reqs[k] || {}; return { k, done: !!r.done, required: !!r.required }; });
  return table([
    { label: t("member.col.requirement"), cell: (x) => t(`portal.home.readiness.${x.k}`) },
    { label: t("member.col.status"), cell: (x) => h("span", { class: `badge ${x.done ? "badge-ok" : x.required ? "badge-warn" : ""}` }, x.done ? t("portal.home.readiness.done") : x.required ? t("portal.home.readiness.todo") : t("portal.home.readiness.notRequired")) },
  ], rows, { caption: t("member.record.title", { name: p.name }) });
}

/* A person's time as one strip (the owner, 5 December 2026: an uptime history, not a lone
 * status word): one block a stretch, its width the stretch's share of the whole span, its
 * tone the state that stretch held. The dated facts stand beside it — the history list on an
 * application's page, the years and files tables on a record — so each block carries its
 * words in a visually-hidden line and its dates in its title. Blocks: [{ label, tone, from,
 * to }] with from/to ISO dates or null; a block with no dates takes an equal share. */
export function historyStrip(blocks) {
  const list = (blocks || []).filter(Boolean);
  if (!list.length) return null;
  const DAY = 864e5;
  const dated = list.filter((b) => b.from);
  const spanDays = dated.length ? Math.max(1, Math.round((new Date(dated[dated.length - 1].to || Date.now()) - new Date(dated[0].from)) / DAY)) : 0;
  return h("div", { class: "history-strip" }, list.map((b) => {
    const grow = b.from ? Math.max(1, Math.round((new Date(b.to || Date.now()) - new Date(b.from)) / DAY)) : Math.max(1, Math.round(spanDays / list.length));
    const range = b.from ? `${whenShort(b.from)} – ${b.to ? whenShort(b.to) : t("member.history.now")}` : "";
    return h("div", { class: `history-block${b.tone ? ` history-block-${b.tone}` : ""}`, style: `flex-grow:${grow}`, title: range ? `${b.label} · ${range}` : b.label },
      h("span", { class: "visually-hidden" }, range ? `${b.label}, ${range}` : b.label));
  }));
}

/* Their account: suspended on SPILL, active, inactive on Connect, or not sent yet (someone a roster upload recorded first). */
export const intranetBadge = (waiting, active, suspended = false) => (suspended
  ? h("span", { class: "badge badge-danger" }, t("member.intranet.suspended"))
  : waiting
    ? h("span", { class: "badge badge-warn" }, t("member.intranet.waiting"))
    : h("span", { class: `badge ${active ? "badge-ok" : "badge-danger"}` }, active ? t("member.intranet.active") : t("member.intranet.inactive")));

/* Where a person's name leads: this year's application, when they have one, is their one onboarding page (the owner,
 * 11 October 2026: "it should just be one page to onboard them, look through their forms, and that same page to click
 * the activate button"); otherwise (a returning supporter, someone from a roster) their membership record. */
export const personHref = (ctx, personId, applicantId) => (applicantId && ctx.can("applicants.read") ? `#/applicants/${applicantId}` : `#/membership/${personId}`);

/* Sorted by first name or by SSID (the owner, 19 October 2026: "some sorting options, to sort by SSID number or by first
 * name"); without an SSID, after everyone with one, by name. */
export const SORTS = ["first", "ssid"];
export const byName = (x, y) => String(x.name).localeCompare(String(y.name), undefined, { sensitivity: "base" });
export const bySsid = (x, y) => (x.ssid && y.ssid ? String(x.ssid).localeCompare(String(y.ssid), undefined, { numeric: true }) : x.ssid ? -1 : y.ssid ? 1 : 0) || byName(x, y);

/* Their Connect account. An application can't have one until training and the forms are done (applicants.mjs ›
 * maybeRequestConnect), so before then it isn't missing: N/A (the owner, 19 October 2026: "If they aren't eligible for
 * an account it should say n/a and not No Account Yet"). */
export function connectCell(p) {
  if (!p.noAccount) return intranetBadge(p.waiting, p.intranetActive, p.suspended);
  if (p.appStage !== "connect") return h("span", { class: "muted", title: t("member.intranet.naWhy") }, t("member.intranet.na"), h("span", { class: "visually-hidden" }, `: ${t("member.intranet.naWhy")}`));
  return h("span", { class: `badge ${p.connect === "failed" ? "badge-danger" : "badge-warn"}` }, t(p.connect === "queued" ? "member.intranet.making" : p.connect === "failed" ? "member.intranet.failed" : "member.intranet.noAccount"));
}

// Days since last action under the stage (the owner, 20 October 2026): an application's, or the person's (last-action.mjs).
export const stageCell = (p) => h("span", {}, p.noAccount ? h("span", { class: `badge ${APPLICANT_STAGE_TONE[p.appStage] ? `badge-${APPLICANT_STAGE_TONE[p.appStage]}` : ""}` }, statusLabel("applicant", p.appStage)) : badge("practice", p.stage), sinceAction(p.lastActionAt));

/* An address may wrap before its @ and after each dot, and nowhere else, so a long one narrows its own
 * column instead of pushing the row's end off the card, and none splits mid-word. The @ alone was not
 * enough (the owner, 4 December 2026): a long local part with no earlier joint still pushed the
 * Onboarding list's last column out of sight. */
export const breakable = (s) => String(s || "").split(/(?=@)|(?<=\.)/).flatMap((x, i) => (i ? [h("wbr"), x] : [x]));


/* People › Directory (the owner, 11 October 2026): everyone with SPILL access, so Student Supporters can see who
 * else is one. Connect photo (16 October 2026), name, pronouns and Connect address; a search and a role
 * filter on one line. One card a person in a gallery grid, grouped under a heading per role: the card grid
 * the page opened with, replaced by rows on 23 November 2026 (Treatment C of the directory layout preview),
 * and restored on 4 December 2026 with the photo drawn large enough to know a face by (portal.css).
 * Later that day the owner gave the page both looks at once: a Cards / List toggle over the same
 * people and the same grouping — Cards the way the page opens, a row a person in the List — with
 * View as written out in the list and an eye in the card's bottom corner on a card.
 * The gallery's first cut was not composed enough for him (later on 4 December 2026): the card is
 * now drawn as one object — the photo over a band in the section's tone, the name, pronouns and
 * role in that order under it, and a ruled foot carrying the actions as icons (the envelope for
 * the address, the eye beside it) at the same height on every card — and the Cards / List switch
 * moved up into the search line, at its end, where he looked for it.
 *
 * The one find-a-person list (the combine, 3 December 2026): Membership's Active Supporters list and the
 * Campus Roster are views of this page now, not lists of their own — the same views the Membership tabs
 * opened, behind the same permissions. The cards stay exactly what a supporter sees: the Active Supporters
 * view (SSID, stage, the readiness record, Connect state) is drawn only for membership.read holders and
 * fed by member.pipeline, whose action checks that permission on the server; the Campus Roster view only
 * where the roster is the campus's own, for membership.roster holders, fed by roster.list, which refuses
 * everywhere else. Nothing the two retired lists had is lost: the sort and find, the two "tell Active
 * Supporters" callouts (membership.year), and every roster action came over with them. The old addresses
 * land here too: Membership's ?tab=active and ?tab=roster open these same views inside
 * Membership (workflow review S6, 3 December 2026: one list, two doors — the Membership tabs
 * render the functions below with Membership's own heading and tab bar, never a second list). */
/* The Directory List look's role tones (the owner, 4 December 2026): each role group carries one
 * colour from the portal's own palette — the group heading's dot and rule, and a tinted zone at
 * the left of each row holding the avatar, the role colour laid on with transparency, never a
 * solid block. No role pill on the row: the heading already names the role. */
const DIR_ROLE_TONE = {
  associate_director: "var(--c-primary)", membership_coordinator: "var(--c-accent)",
  operations_coordinator: "var(--c-partial)", response_coordinator: "var(--c-link)",
  technical_coordinator: "color-mix(in oklch, var(--c-primary) 45%, var(--c-success))",
  supporter: "var(--c-success)",
};
// A person with no role badge sits under Student Supporter (see the grouping below), so their
// tone is the supporter's; a role the map does not name falls back to the primary colour.
const dirTone = (roles) => DIR_ROLE_TONE[topRole(roles) || "supporter"] || "var(--c-primary)";

async function renderDirectory(ctx, _m, params = new URLSearchParams()) {
  const canMembers = ctx.can("membership.read");
  const canRoster = ctx.can("membership.roster") && CAMPUS.providers.roster === "standalone";
  const views = ["cards", ...(canMembers ? ["active"] : []), ...(canRoster ? ["roster"] : [])];
  const view = views.includes(params.get("view")) ? params.get("view") : "cards";
  const bar = views.length > 1 ? tabsMore({ label: t("portal.directory.tabsLabel"), active: view, tabs: [
    { id: "cards", label: t("member.tab.directory"), href: "#/directory" },
    ...(canMembers ? [{ id: "active", label: t("member.tab.active"), href: "#/directory?view=active" }] : []),
    ...(canRoster ? [{ id: "roster", label: t("member.tab.roster"), href: "#/directory?view=roster" }] : []),
  ] }) : null;
  if (view === "active") return directoryActive(ctx, bar, params);
  if (view === "roster") return directoryRoster(ctx, bar);
  return directoryCards(ctx, bar, params);
}

/* The Cards / List switch, made fluid — redone on 6 December 2026, after the owner found
 * the first version's motion not smooth or natural, with sharp black blobs at the edges.
 * The first version ran the textbook FLIP scale: each redrawn person was stretched from the
 * old look's size to the new one (a scaleX/scaleY transform on the live element). That is
 * the one thing not to do here. A card is tall and narrow; a row is short and about five
 * times wider — so mid-flight every element carried a lopsided scale (measured on the rig:
 * a row opening at scale 0.19 by 6.31, a card at 5.22 by 0.16). A transform scales the whole
 * painted element, border included: the 2px ink edge was painted up to six times too thick
 * on two sides and a fifth of its weight on the others, the photo and the words stretched
 * with it, and elements swollen past their own boxes overlapped their neighbours, stacking
 * ink edge on ink edge — the black blobs. The standing best practice for a change of size
 * this large (the FLIP literature's answer whenever an element changes size and not just
 * place) is: never scale a bordered element — move it at its natural size, and crossfade
 * the change of shape. So a press now works in three parts:
 *   1. Before the redraw, every heading and person on screen is measured where it stands
 *      AND copied. The copy is pinned to that exact spot at that exact size (position:
 *      fixed, its natural size, never transformed, so its edges stay true) and left
 *      standing over the page.
 *   2. The redraw happens at once, in the new look, already at its final size. Each person
 *      starts slid back to where their copy stands — a plain translate, position only,
 *      which cannot distort anything — and transparent, then slides home while fading in.
 *   3. The copies fade out a little ahead of the slide, then take themselves off the page.
 * The eye reads one settle: the old look dissolving as the same people glide into the new.
 * The two looks list the same people in the same order, so the measured children pair with
 * the drawn children one for one; a different count (a search landed in between) drops the
 * copies and the swap stays instant, as it does for anyone who asks for less motion. The
 * list's height travels too, so what stands below the Directory settles rather than jumps.
 * A second press mid-flight cancels the first flight before anything is measured, so a
 * measured place is always a real place, never a frame of the last animation. One short
 * ease-out, no overshoot: quick and calm. */
const DIR_SWITCH_MS = 300;
const DIR_SWITCH_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/* The flight in progress, if any — its standing copies and its running animations — so the
 * next press can clear it before measuring, and no copy is ever left standing. */
let dirSwitchFlight = null;

function switchCancelFlight() {
  if (!dirSwitchFlight) return;
  for (const a of dirSwitchFlight.anims) { try { a.cancel(); } catch { /* already finished */ } }
  for (const c of dirSwitchFlight.clones) c.remove();
  dirSwitchFlight = null;
}

function switchSnapshot(holder) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  switchCancelFlight();
  const list = holder.querySelector("ul");
  if (!list || !list.children.length) return null;
  const items = [...list.children];
  const rects = items.map((el) => el.getBoundingClientRect());
  const clones = items.map((el, i) => {
    const r = rects[i];
    const c = el.cloneNode(true);
    c.classList.add("dir-switch-clone");
    c.setAttribute("aria-hidden", "true");
    c.removeAttribute("id");
    c.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    c.style.position = "fixed";
    c.style.left = `${r.left}px`;
    c.style.top = `${r.top}px`;
    c.style.width = `${r.width}px`;
    c.style.height = `${r.height}px`;
    c.style.margin = "0";
    c.style.pointerEvents = "none";
    c.style.zIndex = "60";
    document.body.appendChild(c);
    return c;
  });
  dirSwitchFlight = { clones, anims: [] };
  return { height: list.getBoundingClientRect().height, rects, clones };
}

function switchSettle(holder, snap) {
  if (!snap) return;
  const drop = () => {
    for (const c of snap.clones) c.remove();
    if (dirSwitchFlight && dirSwitchFlight.clones === snap.clones) dirSwitchFlight = null;
  };
  const list = holder.querySelector("ul");
  if (!list) { drop(); return; }
  const items = [...list.children];
  if (items.length !== snap.rects.length) { drop(); return; }
  const anims = [];
  items.forEach((el, i) => {
    if (typeof el.animate !== "function") return;
    const o = snap.rects[i];
    const n = el.getBoundingClientRect();
    const dx = o.left - n.left;
    const dy = o.top - n.top;
    // A breath of stagger down the list (30 ms a person, never more than 150 — Q-1261,
    // 12 December 2026) so the reflow reads as a settle travelling through the people,
    // not one block lurching, and a long list never trails.
    const delay = Math.min(i * 30, 150);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
      anims.push(el.animate([{ opacity: "0" }, { opacity: "1" }],
        { duration: DIR_SWITCH_MS, delay, easing: DIR_SWITCH_EASE, fill: "backwards" }));
    } else {
      anims.push(el.animate([
        { transform: `translate(${dx}px, ${dy}px)`, opacity: "0" },
        { transform: "translate(0px, 0px)", opacity: "1" },
      ], { duration: DIR_SWITCH_MS, delay, easing: DIR_SWITCH_EASE, fill: "backwards" }));
    }
  });
  // The copies dissolve a little ahead of the people's fade-in, so the two looks are never
  // both at full strength in the same place; each copy then takes itself off the page.
  snap.clones.forEach((c, i) => {
    if (typeof c.animate !== "function") { c.remove(); return; }
    const a = c.animate([{ opacity: "1" }, { opacity: "0" }],
      { duration: Math.round(DIR_SWITCH_MS * 0.7), delay: Math.min(i * 30, 150), easing: DIR_SWITCH_EASE, fill: "forwards" });
    anims.push(a);
    a.finished.then(() => c.remove(), () => c.remove());
  });
  const height = list.getBoundingClientRect().height;
  if (typeof list.animate === "function" && Math.abs(height - snap.height) > 1) {
    anims.push(list.animate([{ height: `${snap.height}px` }, { height: `${height}px` }], { duration: DIR_SWITCH_MS, easing: DIR_SWITCH_EASE }));
  }
  if (dirSwitchFlight && dirSwitchFlight.clones === snap.clones) dirSwitchFlight.anims = anims;
  if (!anims.length) drop();
}

async function directoryCards(ctx, bar, params) {
  const r = await holdDirectory(ctx);
  const people = r.people || [];
  // An Admin can step into any of these accounts, read-only (ui.js › viewAsButton); nobody else is offered it.
  const canViewAs = !!ctx && ctx.can("admin.viewas");
  // The search and role are remembered (choices.js): the directory opens as it was left.
  const choices = remembered(ctx, "directory");
  const saved = choices.get() || {};
  const search = h("input", { type: "search", id: "dir-q", autocomplete: "off" });
  // Arriving from the portal search (#/directory?q=…) starts with that name already in the box.
  search.value = params.get("q") || saved.q || "";
  const role = h("select", { id: "dir-role" }, h("option", { value: "" }, t("portal.directory.allRoles")),
    ROLE_ORDER.filter((x) => people.some((p) => p.roles.includes(x))).map((x) => h("option", { value: x, selected: x === saved.role }, t(`portal.role.${x}`))));
  const count = h("span", { class: "list-count", "aria-live": "polite" });
  const holder = h("div");
  // Two looks at the same people (the owner, 4 December 2026): the card gallery, which is how
  // the page opens, or a list of rows. The toggle below only ever redraws this page's holder;
  // the layout is not remembered, so the page arrives on Cards every time.
  let layout = "cards";
  const card = (p) => h("li", { class: "person-card" },
    avatar(p, { size: "avatar-xl" }), " ",
    h("span", { class: "person-card-name", "data-data": "" }, p.name), " ",
    p.pronouns ? h("span", { class: "person-card-pronouns muted small", "data-data": "" }, p.pronouns) : null, " ",
    // The role is named on the card too, in the heading's own words (roleTitle), set small and
    // quiet under the pronouns — the composed card the owner asked for (4 December 2026), where
    // the grouping audit's plainer card (28 November 2026) named it only over the group.
    h("span", { class: "person-card-role" }, roleTitle(p.roles) || t("portal.role.supporter")), " ",
    p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
    // The card's foot, the same on every card: the address as an envelope — its press is the
    // portal's mailto press (copy the address or open the mail app), the address
    // itself is the icon's name and title, and it is no longer printed on the card — and, for
    // an Admin, View as as the eye beside it (ui.js › viewAsButton, icon form).
    h("span", { class: "person-card-actions" },
      h("a", { class: "icon-btn person-card-email", href: `mailto:${p.email}`, "aria-label": p.email, title: p.email, "data-data": "" },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 20, strokeWidth: 2 }) })),
      canViewAs && p.id !== ctx.me.person.id ? viewAsButton(ctx, p.id, { icon: true }) : null));
  // The same facts as one slim line (the owner, 4 December 2026): photo, name, pronouns, Test
  // badge, address — with the actions as icons at the right: the envelope for the address (the
  // card's mailto press) and, for an Admin, the eye. The row carries its group's tone in
  // --role-tone; the CSS lays that colour as a tint behind the photo only, so it never reaches
  // the name. No role pill: the group heading names the role.
  const row = (p) => h("li", { class: "person-row", style: `--role-tone: ${dirTone(p.roles)}` },
    avatar(p), " ",
    h("span", { class: "person-card-name", "data-data": "" }, p.name), " ",
    p.pronouns ? h("span", { class: "person-card-pronouns muted small", "data-data": "" }, p.pronouns) : null, " ",
    p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null, " ",
    h("span", { class: "person-row-sep", "aria-hidden": "true" }, "·"), " ",
    h("a", { class: "person-card-email person-row-email", href: `mailto:${p.email}`, "data-data": "" }, p.email),
    h("span", { class: "person-card-actions" },
      h("a", { class: "icon-btn person-row-mail", href: `mailto:${p.email}`, "aria-label": p.email, title: p.email, "data-data": "" },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) })),
      canViewAs && p.id !== ctx.me.person.id ? viewAsButton(ctx, p.id, { icon: true }) : null));
  const draw = () => {
    choices.set({ q: search.value.trim(), role: role.value });
    const q = search.value.trim().toLowerCase();
    const shown = people.filter((p) => (!role.value || p.roles.includes(role.value))
      && (!q || `${p.name} ${p.pronouns} ${p.email} ${p.roles.map((x) => t(`portal.role.${x}`)).join(" ")}`.toLowerCase().includes(q)));
    count.textContent = t("portal.directory.count", { n: String(shown.length), total: String(people.length) });
    if (!shown.length) {
      holder.replaceChildren(emptyNote(t(people.length ? "portal.directory.noMatch" : "portal.directory.empty"), { icon: "users" }));
      return;
    }
    // Grouped under role headings: a person sits under their highest role's title (roleTitle), the
    // groups run in ROLE_ORDER, and each heading counts its people. The groups are built
    // from who is on screen, so a search or the role filter drops the headings it empties. A person with no
    // role badge sits under Student Supporter.
    const groups = new Map();
    for (const p of shown) {
      const title = roleTitle(p.roles) || t("portal.role.supporter");
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(p);
    }
    const order = [];
    for (const r of ROLE_ORDER) {
      const title = t(`portal.role.${r}`);
      if (groups.has(title) && !order.includes(title)) order.push(title);
    }
    for (const title of groups.keys()) if (!order.includes(title)) order.push(title);
    const items = [];
    for (const title of order) {
      const members = groups.get(title);
      // In the List look the heading carries the group's tone as a dot and a rule under it;
      // the Cards look keeps the plain heading it has always had.
      const headAttrs = { class: layout === "list" ? "dir-group-head dir-group-head-toned" : "dir-group-head" };
      if (layout === "list") headAttrs.style = `--role-tone: ${dirTone(members[0].roles)}`;
      items.push(h("li", headAttrs,
        layout === "list" ? h("span", { class: "dir-group-dot", "aria-hidden": "true" }) : null,
        h("span", {}, title),
        h("span", { class: "n" }, members.length === 1 ? t("portal.directory.groupOne") : t("portal.directory.groupMany", { n: String(members.length) }))));
      items.push(...members.map(layout === "list" ? row : card));
    }
    holder.replaceChildren(h("ul", { class: layout === "list" ? "people-list" : "people-grid", "aria-label": t("portal.directory.heading") }, items));
  };
  // The Cards / List switch, in the search line at its end before the count — the switch
  // where a switch is looked for (the owner, 4 December 2026, of the toggle under the
  // line: "where is the switch between gallery and list?"). From three studies of the
  // switch the owner first chose two pills of their own, then reversed the same day on
  // seeing the first study again ("Wait I like this"): the portal's segmented pill,
  // refined — an icon beside each word (the grid for Cards, the lines for List), the
  // pressed side in a deeper blue, the unpressed word in the muted tone (portal.css ›
  // .dir-layout-v1). A press redraws the holder in the other look, search and role
  // filter untouched.
  const layoutBtns = {};
  const layoutBar = h("div", { class: "segmented dir-layout dir-layout-v1", role: "group", "aria-label": t("portal.directory.viewLabel") },
    ["cards", "list"].map((name) => {
      const b = h("button", { type: "button", class: "segmented-btn", "aria-pressed": String(name === layout) },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg(name === "cards" ? "grid" : "menu", { size: 20, strokeWidth: 2 }) }),
        t(name === "cards" ? "portal.directory.viewCards" : "portal.directory.viewList"));
      b.addEventListener("click", () => {
        if (layout === name) return;
        const snap = switchSnapshot(holder);
        layout = name;
        for (const k of Object.keys(layoutBtns)) layoutBtns[k].setAttribute("aria-pressed", String(k === layout));
        // The settle runs even if the redraw fails, so the snapshot's standing copies are
        // always cleared and never left over the page.
        try { draw(); } finally { switchSettle(holder, snap); }
      });
      layoutBtns[name] = b;
      return b;
    }));
  search.addEventListener("input", draw);
  role.addEventListener("change", draw);
  draw();
  page(t("portal.directory.heading"),
    bar,
    listBar({ search, searchLabel: t("portal.directory.search"), filters: [[role, t("portal.directory.role")]], end: [layoutBar, count] }),
    holder);
}


/* The Directory's Active Supporters view: Membership's old Active Supporters list, columns and all —
 * the pipeline's active people (a suspended account is listed only under Membership's Suspended), with
 * the find box and the name / SSID sort the list always had. Drawn only for membership.read holders;
 * member.pipeline refuses everyone else on the server. */
export async function directoryActive(ctx, bar, params, host = {}) {
  const sort = SORTS.includes(params.get("sort")) ? params.get("sort") : "first";
  const [r, transition, portalUpdate] = await Promise.all([holdPipeline(ctx, { fresh: !!params.get("r") }),
    ctx.can("membership.year") ? call("member.transition") : null,
    ctx.can("membership.year") ? call("member.portalUpdate") : null]);
  const people = (r.people || []).filter((p) => !p.suspended && p.stage === "active").sort(sort === "ssid" ? bySsid : byName);
  const base = host.base || "/directory?view=active";
  const reload = () => ctx.navigate(`${base}${sort === "first" ? "" : `&sort=${sort}`}&r=${Date.now()}`);
  const cols = [
    { label: t("member.col.name"), sort: (p) => p.name, cell: (p) => h("span", { class: "cluster" }, h("a", { class: "row-name", href: personHref(ctx, p.personId, p.applicantId) }, p.name), " ", p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
    { label: t("member.col.email"), sort: (p) => p.email, cell: (p) => h("span", {}, breakable(p.email)) },
    { label: t("member.col.ssid"), sort: (p) => p.ssid || "", cell: (p) => p.ssid || "—" },
    { label: t("member.col.stage"), sort: (p) => (p.noAccount ? statusLabel("applicant", p.appStage) : statusLabel("practice", p.stage)), cell: stageCell },
    { label: t("member.col.evidence"), sort: (p) => { const reqs = (p.readiness && p.readiness.requirements) || {}; return REQS.filter((k) => reqs[k] && reqs[k].done).length; }, cell: (p) => recordCell(ctx, p) },
    { label: t("member.col.intranet"), sort: (p) => (p.noAccount
      ? (p.appStage !== "connect" ? t("member.intranet.na") : t(p.connect === "queued" ? "member.intranet.making" : p.connect === "failed" ? "member.intranet.failed" : "member.intranet.noAccount"))
      : p.suspended ? t("member.intranet.suspended") : p.waiting ? t("member.intranet.waiting") : p.intranetActive ? t("member.intranet.active") : t("member.intranet.inactive")), cell: connectCell },
  ];
  const sortSel = h("select", { id: "m-sort" }, SORTS.map((x) => h("option", { value: x, selected: x === sort }, t(`member.sort.${x}`))));
  sortSel.addEventListener("change", () => ctx.navigate(`${base}${sortSel.value === "first" ? "" : `&sort=${sortSel.value}`}`));
  /* The Membership lists' find box, over the names and addresses listed: rows hide in place and the
   * count reads what is shown (the workflow review, 3 December 2026), on the same line as the sort
   * and the count, through the bar's search slot. */
  const find = h("input", { type: "search", id: "m-find", autocomplete: "off" });
  const countEl = h("span", { class: "list-count" }, t("member.count", { n: String(people.length) }));
  const tools = people.length ? listBar({ search: find, searchLabel: t("member.find"), filters: [[sortSel, t("member.sort.label")]], end: [countEl] }) : null;
  const body = stackable(table(cols, people, { caption: t("member.tab.active"), empty: t("member.emptyActive") }));
  const noMatch = h("p", { class: "muted", hidden: true }, t("member.findNone"));
  if (people.length) find.addEventListener("input", () => {
    const q = find.value.trim().toLowerCase();
    let shownN = 0;
    for (const tr of body.querySelectorAll("tbody tr")) {
      const p = tr.__row;
      if (!p) continue;
      const hit = !q || `${p.name} ${p.email}`.toLowerCase().includes(q);
      tr.hidden = !hit;
      if (hit) shownN++;
    }
    countEl.textContent = t("member.count", { n: String(shownN) });
    noMatch.hidden = !(q && shownN === 0);
  });
  page(host.heading || t("portal.directory.heading"), bar, movedNote(), transitionCallout(transition, reload), portalUpdateCallout(portalUpdate, reload), tools, body, people.length ? noMatch : null);
}

// What the transition email did, said once on the list it reloads.
let moved = null;
const movedNote = () => { const msg = moved; moved = null; return msg ? notice(msg) : null; };

/* Tell this year's active Student Supporters that Badger SPILL has moved (the owner, 24 October 2026: "a transition
 * email for all active student supporters too", and "more obvious"): a callout above Active Supporters while anyone is
 * still to have it. Shown first, then a typed "send", once each (membership.mjs › emailTransition). `s`: member.transition. */
function transitionCallout(s, reload) {
  if (!s || !(s.open > s.told)) return null;
  const out = h("div", { "aria-live": "polite" });
  const b = h("button", { type: "button", class: "btn btn-primary" }, t("applicants.import.transition"));
  const done = (msg) => { moved = msg; reload(); };
  b.addEventListener("click", () => mailEveryone(b, "member.emailTransition", {}, { title: () => t("applicants.import.transition"), intro: () => t("member.transition.intro"),
    typeHelp: () => md("member.transition.typeHelp") }, out, done));
  return sendCallout("member-transition", t("member.transition.heading"), t("member.transition.summary", { n: String(s.open - s.told), open: String(s.open) }), b, out);
}

/* Tell this year's active Student Supporters that the portal has changed (the owner, 23 November 2026): the same
 * callout, the same send, beside the transition one. The wording is the portal_update template, edited in the
 * content editor before sending. Shown first, then a typed "send", once each (membership.mjs › emailPortalUpdate). */
function portalUpdateCallout(s, reload) {
  if (!s || !(s.open > s.told)) return null;
  const out = h("div", { "aria-live": "polite" });
  const b = h("button", { type: "button", class: "btn btn-primary" }, t("member.portalUpdate.send"));
  const done = (msg) => { moved = msg; reload(); };
  b.addEventListener("click", () => mailEveryone(b, "member.emailPortalUpdate", {}, { title: () => t("member.portalUpdate.heading"), intro: () => t("member.portalUpdate.intro", { content: t("portal.nav.content"), tab: t("editor.tab.email") }),
    typeHelp: () => md("member.portalUpdate.typeHelp") }, out, done));
  return sendCallout("member-portal-update", t("member.portalUpdate.heading"), t("member.portalUpdate.summary", { n: String(s.open - s.told), open: String(s.open) }), b, out);
}


/* The Campus Roster (standalone instances only, Phase 2 W3), as a view of the Directory since the
 * combine (3 December 2026): the campus's own people, kept here — add a person, edit their roles,
 * suspend or restore them (member.suspend / member.restore, the same actions the person page uses),
 * switch an account off or on, and hand out a set-password link. The server refuses all of it under
 * Connect; the view isn't offered there either. */
export async function directoryRoster(ctx, bar, host = {}) {
  const r = await call("roster.list");
  const base = host.base || "/directory?view=roster";
  const reload = () => ctx.navigate(`${base}&r=${Date.now()}`);
  const said = h("div", { "aria-live": "polite" });
  const roleBoxes = (selected = []) => r.labels.map((label) => {
    const box = h("input", { type: "checkbox", value: label, ...(selected.includes(label) ? { checked: true } : {}) });
    return { box, node: h("label", { class: "check" }, box, " ", label) };
  });
  const picked = (boxes) => boxes.filter((b) => b.box.checked).map((b) => b.box.value);

  const nameIn = h("input", { type: "text", id: "roster-name", class: "entry", autocomplete: "name" });
  const emailIn = h("input", { type: "email", id: "roster-email", class: "entry", autocomplete: "email" });
  const addBoxes = roleBoxes();
  const addBtn = h("button", { type: "submit", class: "btn btn-primary" }, t("member.roster.add"));
  const addForm = h("form", { class: "stack" },
    h("div", { class: "grid-2" },
      h("div", { class: "field" }, h("label", { for: "roster-name" }, t("member.col.name")), nameIn),
      h("div", { class: "field" }, h("label", { for: "roster-email" }, t("member.col.email")), emailIn)),
    h("fieldset", { class: "field" }, h("legend", {}, t("member.roster.roles")), ...addBoxes.map((b) => b.node)),
    h("div", { class: "btn-row" }, addBtn));
  addForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await busy(addBtn, () => call("roster.add", { name: nameIn.value, email: emailIn.value, roles: picked(addBoxes) }), t("portal.working"));
      said.replaceChildren(notice(t("member.roster.added", { name: res.person.name })));
      setTimeout(reload, 900);
    } catch (x) { showError(x, said); }
  });

  const statusCell = (p) => p.centralDisabled
    ? h("span", { class: "badge badge-danger" }, t("member.roster.central", { by: p.centralDisabled.by || "", reason: p.centralDisabled.reason || "" }))
    : p.suspended
    ? h("span", { class: "badge badge-danger" }, t("member.roster.suspended"))
    : h("span", { class: `badge ${p.active ? "badge-ok" : ""}` }, t(p.active ? "member.roster.active" : "member.roster.inactive"));
  const actionsCell = (p) => {
    const out = h("div", { "aria-live": "polite" });
    const boxes = roleBoxes(p.roles);
    const save = h("button", { type: "button", class: "btn btn-primary btn-small" }, t("member.roster.saveRoles"));
    const editor = h("div", { class: "stack", hidden: true }, ...boxes.map((b) => b.node), h("div", { class: "btn-row btn-row-end" }, save));
    save.addEventListener("click", async () => {
      try {
        await busy(save, () => call("roster.setRoles", { personId: p.id, roles: picked(boxes) }), t("portal.working"));
        out.replaceChildren(notice(t("member.roster.rolesSaved")));
        setTimeout(reload, 900);
      } catch (x) { showError(x, out); }
    });
    const editBtn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("member.roster.editRoles"));
    editBtn.addEventListener("click", () => { editor.hidden = !editor.hidden; });
    const row = h("div", { class: "btn-row" }, editBtn);
    // "Edit Roles" is the row's one standing button; the rare, serious actions sit behind one "More"
    // menu (button-pattern audit bp-08, ruled 23 November 2026). Each keeps its own confirmation and
    // wording; the menu's button carries the working state while one runs.
    const moreItems = [];
    if (ctx.can("membership.suspend") && !p.centralDisabled) {
      moreItems.push({ label: t(p.suspended ? "member.restore.button" : "member.suspend.button"), run: async (menuBtn) => {
        const key = p.suspended ? "member.restore" : "member.suspend";
        if (!(await confirmDialog({ title: () => t(`${key}.button`), body: () => t(`${key}.confirm`, { name: p.name }), confirmLabel: () => t(`${key}.button`), danger: !p.suspended }))) return;
        try {
          await busy(menuBtn, () => call(p.suspended ? "member.restore" : "member.suspend", { personId: p.id }), t("portal.working"));
          out.replaceChildren(notice(t(p.suspended ? "member.restore.done" : "member.suspend.done")));
          setTimeout(reload, 900);
        } catch (x) { showError(x, out); }
      } });
    }
    if (!p.centralDisabled) {
      moreItems.push({ label: t(p.active ? "member.roster.deactivate" : "member.roster.reactivate"), run: async (menuBtn) => {
        if (p.active && !(await confirmDialog({ title: () => t("member.roster.deactivate"), body: () => t("member.roster.deactivateConfirm", { name: p.name }), confirmLabel: () => t("member.roster.deactivate"), danger: true }))) return;
        try {
          await busy(menuBtn, () => call("roster.setActive", { personId: p.id, active: !p.active }), t("portal.working"));
          out.replaceChildren(notice(t(p.active ? "member.roster.deactivated" : "member.roster.reactivated")));
          setTimeout(reload, 900);
        } catch (x) { showError(x, out); }
      } });
    }
    moreItems.push({ label: t("member.roster.setupLink"), run: async (menuBtn) => {
      try {
        const res = await busy(menuBtn, () => call("roster.setupLink", { personId: p.id }), t("portal.working"));
        const link = h("input", { type: "text", readonly: true, class: "entry", value: `${location.origin}${res.url}` });
        link.addEventListener("focus", () => link.select());
        out.replaceChildren(h("p", { class: "small" }, t("member.roster.linkReady", { name: p.name })), link);
      } catch (x) { showError(x, out); }
    } });
    if (moreItems.length) row.append(pageMenu({ label: t("member.roster.more"), text: t("member.roster.more"), icon: null, items: moreItems }));
    return h("div", { class: "stack" }, row, editor, out);
  };
  const cols = [
    { label: t("member.col.name"), sort: (p) => p.name, cell: (p) => h("span", { class: "row-name" }, p.name) },
    { label: t("member.col.email"), sort: (p) => p.email, cell: (p) => h("span", {}, p.email) },
    { label: t("member.roster.col.roles"), sort: (p) => (p.roles && p.roles.length ? p.roles.join(", ") : ""), cell: (p) => (p.roles && p.roles.length ? p.roles.join(", ") : "—") },
    { label: t("member.roster.col.status"), sort: (p) => (p.centralDisabled || p.suspended ? t("member.roster.suspended") : statusLabel("account", p.account_status)), cell: statusCell },
    { label: t("member.roster.col.password"), sort: (p) => t(p.hasPassword ? "member.roster.passwordSet" : "member.roster.passwordNotSet"), cell: (p) => t(p.hasPassword ? "member.roster.passwordSet" : "member.roster.passwordNotSet") },
    { label: t("member.roster.col.actions"), cell: actionsCell },
  ];
  return page(host.heading || t("portal.directory.heading"), bar, said, h("div", { html: md("member.roster.help") }),
    section(t("member.roster.addHeading"), addForm),
    stackable(table(cols, r.people, { caption: t("member.tab.roster"), empty: t("member.roster.empty") })));
}

const STEP_ICON = { application: "clipboard", training: "calendar", forms: "book", connect: "key", practice: "quote", activation: "check" };

async function render(ctx) {
  const applicants = ctx.can("applicants.read");
  const members = ctx.can("membership.read");
  if (!applicants && !members) return ctx.goFirst("people");
  const [work, overview, pipeline] = await Promise.all([
    call("work.today"),
    applicants ? call("applicants.overview") : null,
    members ? holdPipeline(ctx) : null,
  ]);
  ctx.setWork(work);
  // Each journey count has one source: the applicants overview counts the application-side
  // steps (review, training, forms, Connect), and the pipeline's stages count the rest
  // (practice, activation, and the active total below). The two replies overlap on practice
  // and active — the overview carries its own counts of both — and the page reads only the
  // pipeline's, so a step's number comes from one place. (Without the pipeline, the
  // overview's practice and active counts are the only ones there are, and are read then.)
  const a = (overview && overview.counts) || {};
  const byStage = {};
  for (const p of (pipeline && pipeline.people) || []) byStage[p.stage] = (byStage[p.stage] || 0) + 1;
  const practiceN = pipeline ? ["ready", "offered", "accepted", "submitted", "revision_requested"].reduce((n, s) => n + (byStage[s] || 0), 0) : a.practice || 0;
  const steps = {
    // The list steps lead into Membership › Onboarding at that stage: the applicants list moved
    // there (the combine, 3 December 2026), so the doors follow the list. A caller without
    // membership.read follows them to the applicants list instead — the same list, kept there
    // for applicants-only roles.
    application: { n: a.review, href: members ? "#/membership?tab=pipeline&stage=review" : applicants ? "#/applicants?tab=list&stage=review" : null, who: "membership" },
    training: { n: (a.invited || 0) + (a.no_show || 0), href: applicants ? "#/applicants?tab=checkin" : null, who: "applicant" },
    forms: { n: a.forms, href: members ? "#/membership?tab=pipeline&stage=forms" : applicants ? "#/applicants?tab=list&stage=forms" : null, who: "applicant" },
    connect: { n: a.connect, href: members ? "#/membership?tab=pipeline&stage=connect" : applicants ? "#/applicants?tab=list&stage=connect" : null, who: "membership" },
    practice: { n: practiceN, href: ctx.can("practice.send") ? "#/practice-send" : members ? "#/membership" : null, who: "coordinator" },
    activation: { n: pipeline ? byStage.awaiting_activation || 0 : null, href: members ? "#/membership" : null, who: "membership" },
  };
  const active = pipeline ? byStage.active || 0 : a.active || 0;

  const cards = h("ol", { class: "funnel-steps" }, JOURNEY.map((id, i) => {
    const s = steps[id];
    const known = typeof s.n === "number";
    const body = [
      h("span", { class: "funnel-icon", "aria-hidden": "true", html: iconSvg(STEP_ICON[id], { size: 22, strokeWidth: 2 }) }),
      h("span", { class: "funnel-step-n muted small" }, t("portal.steps.count", { n: String(i + 1), total: String(JOURNEY.length) })),
      h("span", { class: "funnel-step-label" }, t(`portal.journey.step.${id}`)),
      h("span", { class: "funnel-step-count" }, known ? String(s.n) : "–"),
      h("span", { class: "funnel-step-who muted small" }, t(`portal.journey.who.${s.who}`)),
    ];
    return h("li", { class: `funnel-step ${known && s.n ? "has-people" : ""}` }, s.href ? h("a", { href: s.href, class: "funnel-step-link" }, ...body) : h("div", { class: "funnel-step-link" }, ...body));
  }));

  const mine = work.items.filter((x) => x.area === "people" && x.state === "action");
  // Everyone in applications and onboarding who needs a reminder, as one button (reminders.js), at the far end of the
  // heading (the owner, 16 October 2026: "better anchored on the right", then "try to have the send reminders be on the
  // same line as supporters, the headline text"). What it says after sending goes under the heading.
  const said = h("div", { "aria-live": "polite" });
  const remind = reminderBulk(ctx, ["application", "onboarding"], { where: said, lead: !leadKey([mine]) });
  const lede = t("portal.people.lede");
  // The applications state line — open or closed, how applications are handled, what is new — and the
  // declined / withdrawn counts moved here from the Applicants Overview when the two Overview
  // dashboards combined (3 December 2026): this page is the one Overview now, and it already reads
  // the same overview reply they came from.
  const state = overview ? h("p", { class: "applicants-state" },
    h("span", { class: `badge ${overview.open ? "badge-ok" : "badge-warn"}` }, overview.open ? t("applicants.state.open") : t("applicants.state.closed")),
    h("span", {}, overview.review === "manual" ? t("applicants.state.manual") : t("applicants.state.auto")),
    overview.newThisWeek ? h("span", { class: "badge badge-accent" }, t("applicants.state.newThisWeek", { n: String(overview.newThisWeek) })) : null) : null;
  const closedOut = ["declined", "withdrawn"].filter((s) => a[s])
    .map((s) => h("a", { href: `#/applicants?tab=list&stage=${s}` }, `${statusLabel("applicant", s)}: ${a[s]}`));
  const parts = [
    said,
    lede ? h("p", { class: "lede" }, lede) : null,
    state,
    section(t("portal.people.journey"), cards,
      h("p", { class: "funnel-active" }, iconSpan("star", 18), " ", t("portal.people.active", { count: String(active) }), members ? [" ", h("a", { href: "#/directory?view=active" }, t("portal.people.activeLink"))] : null),
      closedOut.length ? h("p", { class: "cluster small" }, closedOut.flatMap((el, i) => (i ? [" ", el] : [el]))) : null),
  ];
  if (mine.length) {
    parts.splice(3, 0, section(t("portal.people.yours", { count: String(mine.length) }),
      h("ul", { class: "task-list" }, mine.map((it) => h("li", {}, taskCard(it, ctx.me, { onOpen: (x) => trail.start(mine, x, "action"), lead: it.key === leadKey([mine]) }))))));
  }
  page(t("portal.people.title"), ...parts);
  titleTools(remind);
}
