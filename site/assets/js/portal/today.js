/* TODAY — where everyone lands. One list of the work this person can act on, built by the server from
 * the workflow itself (work.today): what needs attention, which SPILL or person, who has it, the
 * deadline or what is in the way, and one next step. Needs action / Waiting / Completed filter it.
 *
 * A supporter also gets their mailbox up top (My Assignments): how many new requests are waiting and
 * how many assignments are open, counted the way the assignments list itself counts them, and one
 * link straight there. The counts come from supporter.assignments, the mailbox's own source, fetched
 * alongside work.today; if that read fails the card is left out rather than holding the page up.
 *
 * Held mail is not a card here (the owner, 4 December 2026): it lives on the Mail page, in the
 * queue's Held fold — no banner on Today.
 *
 * Opening a task remembers the list (in this page only), so the task's page can offer "Next task" and
 * coming back finds the same filter and scroll, with the list brought up to date. */

import { call, ApiError } from "../lib/api.js";
import { h, clear, t, md, page, section, showError, notice, cornerNote, spillArt, journey, onboardingSteps, trainingBox } from "./ui.js";
import { taskCard, workTitle, AREAS, iconSpan, actionOrder, leadKey } from "./work-ui.js";
import { localDay } from "/shared/time.mjs";
import { readState, isRouterOwnedError } from "../lib/read-state.js";
import { trail } from "./trail.js";
import { remembered } from "./choices.js";
import { CASE_STAGE_ORDER, stageGroups, stageName, caseClaimButtons } from "./case-list.js";

const FILTERS = ["action", "waiting", "done"];

/* The stages a person has folded away on Today, by stage kind. The portal's folds are drawn in
 * their starting state each time (ui.js > foldCard), so the fold is kept here instead: in this
 * module, for the signed-in session, and each drawing of the list restores it. */
const collapsedStages = new Set();

export const routes = [{ pattern: /^\/?$/, render: renderToday, live: ["work"] }];

async function renderToday(ctx, _m, params) {
  // The filter is remembered (choices.js): an address that names one wins and is what is kept;
  // an address that names none opens on the one last left chosen.
  const choices = remembered(ctx, "today");
  let filter = FILTERS.includes(params.get("show")) ? params.get("show") : "action";
  if (params.get("show") === null) { const saved = choices.get(); if (saved && FILTERS.includes(saved.show)) filter = saved.show; }
  else choices.set({ show: filter });
  const canOwn = ctx.can("assignment.own");
  let data, myAssignments;
  try {
    [data, myAssignments] = await Promise.all([
      call("work.today"),
      canOwn ? call("supporter.assignments").then((r) => r.assignments, () => null) : Promise.resolve(null),
    ]);
  } catch (e) {
    if (isRouterOwnedError(e)) throw e;
    // A failed live redraw leaves the drawn list as it was (the router's rule): rethrow then.
    if (document.getElementById("main")?.querySelector(".today-list")) throw e;
    // A failed read is the read-state piece's `failed` state, never Today's empty state.
    return page(t("portal.today.title"), readState({ state: "failed", onRetry: () => ctx.navigate("/") }));
  }
  ctx.setWork(data);
  const me = ctx.me;
  const status = h("div", { class: "today-status", "aria-live": "polite" });
  const listWrap = h("div", { class: "today-list" });
  const filterBar = h("div", { class: "segmented segmented-v1 today-filters", role: "group", "aria-label": t("portal.today.filters") });
  const buttons = {};
  for (const f of FILTERS) {
    const b = h("button", { type: "button", class: "segmented-btn", "aria-pressed": String(f === filter) },
      h("span", {}, t(`portal.today.filter.${f}`)), h("span", { class: `count-pill${f === "action" && data.counts[f] ? " is-todo" : ""}` }, String(data.counts[f] || 0)));
    b.addEventListener("click", () => { filter = f; remember(); draw(); });
    buttons[f] = b;
    filterBar.appendChild(b);
  }
  const remember = () => {
    for (const f of FILTERS) buttons[f].setAttribute("aria-pressed", String(f === filter));
    choices.set({ show: filter });
    const hash = filter === "action" ? "#/" : `#/?show=${filter}`;
    if (location.hash !== hash) history.replaceState(history.state, "", hash);
  };

  const refresh = h("button", { type: "button", class: "btn btn-small btn-quiet", "data-tip": t("portal.today.refresh") },
    iconSpan("refresh", 16), h("span", {}, t("portal.today.refresh")));
  const stamp = h("span", { class: "muted small" });
  const setStamp = (at) => { stamp.textContent = t("portal.today.updated", { time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(at)) }); };
  setStamp(data.at);

  /* The cards' references (a SPILL's ID, a practice ID, a supporter ID) stay hidden until they are
   * asked for, as on the Mail and queue pages (Nicholas, 17 November 2026): the same pill,
   * under the same words, redraws the list with them shown. */
  let showIds = false;
  const showIdsBox = h("input", { type: "checkbox", id: "today-show-ids" });
  const showIdsToggle = h("label", { class: "pill-toggle", for: "today-show-ids" }, showIdsBox, h("span", {}, t("ops.queue.showIds")));
  showIdsBox.addEventListener("change", () => { showIds = showIdsBox.checked; draw(); });

  /* The two orders (the owner, 28 November 2026): First Received — the longest-waiting
   * SPILL at the top of its group (the owner, 25 November 2026) — and By Category, which
   * the lists open on (the owner, 3 December 2026: show them in the other order, the labels
   * unchanged — superseding the opening order set on 28 November 2026; First Received
   * stays one press away on the same button), where the groups themselves — the urgent
   * band, the areas, the workflow
   * stages — keep their order and the items inside a group keep the order the server sent
   * them in. There is no Urgent First order: the owner never asked for one. Completed keeps
   * its own order (newest finished first; its work carries no received time), so the choice
   * is neither remembered nor offered there. It is this page's, for this visit only. The
   * choice is one button naming the order in use; pressing it switches to the other order
   * (the owner, 26 November 2026: a button, not a dropdown), and its pressed colour stays
   * on while By Category is the order in use (the owner, 28 November 2026: when I press
   * the button it should change color). Each order also shows itself on the cards (the
   * owner, 30 November 2026: "when I am on First Received it should be telling me when
   * things were received, and when I am in category, sort them by category" — switching
   * changed nothing he could see): the headings always stand, so the grouping the order
   * rests on is on the page, not behind a hidden heading. A pill on each card once named
   * its category as well; it repeated the heading over the card's group, and it came off
   * (the owner, 6 December 2026). The received
   * time that ruling tied to First Received stands on every card in both orders now (the
   * owner, 3 December 2026, later: time indications on the cards, so what is stale can be
   * told at a glance in either order). The sections themselves
   * follow the order (the owner, 3 December 2026, on the preview of the opening-order
   * change: "I still see the sections — when it's by First Received the sections should
   * be Today, Last Week, etc"): under First Received the sections are the day buckets
   * below; under By Category they are the areas and the stages, as they were. */
  let sortMode = "category";
  const sortBtn = h("button", { type: "button", id: "today-sort", class: "today-sort", "aria-pressed": "false" });
  const nameSort = () => {
    sortBtn.textContent = t(sortMode === "received" ? "portal.today.sort.received" : "portal.today.sort.default");
    sortBtn.setAttribute("aria-pressed", String(sortMode === "category"));
  };
  nameSort();
  sortBtn.addEventListener("click", () => { sortMode = sortMode === "received" ? "category" : "received"; nameSort(); draw(); });
  /* On Completed the sort stands greyed (draw below): Completed work carries no received
   * time, so neither order sorts it. The wrap answers a press on the greyed button with
   * why, the claim piece's way (ui.js › cornerNote); it wears the claim-hint
   * shape only while the button is greyed, so a live button keeps its own press. */
  const sortWrap = h("span", {}, sortBtn);
  sortWrap.addEventListener("click", () => { if (sortBtn.disabled) cornerNote(t("portal.today.sort.label"), t("portal.today.sortDone"), sortWrap); });
  // A SPILL's received time; other work orders by the time it arrived (`at`); either missing goes last.
  const receivedOf = (it) => { const d = it.receivedAt || it.at; return d ? new Date(d).getTime() : Infinity; };
  const byReceived = (list) => (sortMode === "received" && filter !== "done"
    ? [...list].sort((a, b) => receivedOf(a) - receivedOf(b) || a.key.localeCompare(b.key)) : list);
  /* The day buckets of the First Received sections, on the program's clock
   * (shared/time.mjs › localDay — the same day the card's received stamp names): Today,
   * Yesterday, the rest of the last week, and Earlier, which also takes work carrying no
   * received time — it sorts last in the order itself, so it sections last too. A bucket
   * holds its work longest-waiting first, as the order has it. */
  const WHEN = [
    { id: "today", holds: (off) => off >= 0 },
    { id: "yesterday", holds: (off) => off === -1 },
    { id: "lastWeek", holds: (off) => off >= -7 },
    { id: "earlier", holds: () => true },
  ];
  const dayOffset = (it, todayYmd) => {
    const at = receivedOf(it);
    if (!Number.isFinite(at)) return -Infinity;
    return Math.round((Date.parse(`${localDay(new Date(at))}T00:00:00Z`) - Date.parse(`${todayYmd}T00:00:00Z`)) / 86400000);
  };
  const whenGroups = (list) => {
    const todayYmd = localDay(new Date());
    const buckets = WHEN.map((w) => ({ ...w, items: [] }));
    for (const it of byReceived(list)) buckets.find((b) => b.holds(dayOffset(it, todayYmd))).items.push(it);
    return buckets.filter((b) => b.items.length);
  };
  /* The mailbox card: the assignments list's own split (open, by its `past` flag) and, within open,
   * the ones still awaiting the supporter's decision. Rebuilt in place whenever the list is brought
   * up to date, so a take or hand-back here moves its counts too. */
  const mailboxCounts = (list) => {
    if (!list) return null;
    const open = list.filter((a) => !a.past);
    return { open: open.length, fresh: open.filter((a) => a.status === "offered").length };
  };
  let mail = mailboxCounts(myAssignments);
  function mailboxCard() {
    if (!mail) return null;
    const lines = [];
    if (!mail.open) lines.push(h("p", { class: "today-mailbox-line" }, t("supporter.list.noOpen")));
    else {
      if (mail.fresh) lines.push(h("p", { class: "today-mailbox-line" },
        h("span", { class: "count-pill is-todo" }, String(mail.fresh)),
        h("span", {}, t("portal.today.mailbox.new", { count: String(mail.fresh) }))));
      if (mail.open > mail.fresh) lines.push(h("p", { class: "today-mailbox-line" },
        h("span", { class: "count-pill" }, String(mail.open)),
        h("span", {}, t("portal.today.mailbox.open", { count: String(mail.open) }))));
    }
    return section(t("portal.nav.assignments"),
      h("div", { class: "today-mailbox" },
        h("div", { class: "today-mailbox-lines" }, ...lines),
        h("a", { class: "btn btn-primary", href: "#/assignments" }, t("portal.today.mailbox.go"))));
  }
  let mailCard = mailboxCard();

  let items = data.items;
  const cardFor = (key) => (key ? listWrap.querySelector(`.task-card[data-key="${CSS.escape(key)}"]`) : null);
  const noteOn = (card) => card.querySelector(".task-note") || card.querySelector(".task-main").appendChild(h("div", { class: "task-note" }));
  /* Bring the list up to date in place. The card acted on (or the first one in view) keeps its place on
   * screen whatever changed above it, and what happened is said on that card while it is still listed,
   * with focus back on its button. The newest one asked for is the one drawn: an earlier answer that arrives after it
   * (a slow Refresh pressed twice) changes nothing. */
  let asked = 0;
  /* While the Refresh button's own read runs, the list area shows the read-state loading line
   * (the owner, 6 December 2026: "When I click refresh on today if it is taking a while to
   * refresh it should say loading"). The cards on screen are kept aside and put back if the
   * read fails, so a failed refresh leaves the list exactly as it was, the error said above
   * it; a drawn list (draw(), below) supersedes the kept cards. Only the Refresh button asks
   * for this — a card's own reload keeps the list standing, as before. */
  let keptCards = null;
  async function reload(message, { key = null, error = null, loading = false } = {}) {
    const mine = ++asked;
    const seen = [...listWrap.querySelectorAll(".task-card")].find((c) => c.getBoundingClientRect().bottom > 0);
    const anchor = key || (seen ? seen.dataset.key : null);
    const topOf = () => { const c = cardFor(anchor); return c ? c.getBoundingClientRect().top : null; };
    const before = topOf();
    const y = window.scrollY;
    if (loading) {
      if (!keptCards) keptCards = [...listWrap.childNodes];
      clear(listWrap);
      listWrap.appendChild(readState({ state: "loading" }));
    }
    try {
      const r = await call("work.today");
      if (mine !== asked) return true;
      items = r.items;
      ctx.setWork(r);
      for (const f of FILTERS) {
        const pill = buttons[f].querySelector(".count-pill");
        pill.textContent = String(r.counts[f] || 0);
        pill.classList.toggle("is-todo", f === "action" && !!r.counts[f]);
      }
      setStamp(r.at);
      draw();
      if (mailCard) {
        try {
          const r2 = await call("supporter.assignments");
          mail = mailboxCounts(r2.assignments);
          const next = mailboxCard();
          if (next) { mailCard.replaceWith(next); mailCard = next; }
        } catch { /* the list above is already up to date; the card keeps its counts until the next load */ }
      }
    } catch (e) {
      if (mine !== asked) return true;
      if (keptCards) { clear(listWrap); listWrap.append(...keptCards); keptCards = null; }
      showError(e, status); return false;
    }
    clear(status);
    const card = cardFor(key);
    const where = card ? noteOn(card) : status;
    if (error) showError(error, where);
    // What a reload confirms ("Refreshed", "Taken", "Released") clears itself away after a while (the
    // owner, 21 November 2026: "The refreshed should disappear after a while"). Six seconds is the
    // portal's standing auto-dismiss, the mail pop-up's timing; errors stay until the next reload.
    else if (message) where.appendChild(notice(message, "success", { dismissAfter: 6000 }));
    const after = topOf();
    if (before !== null && after !== null) window.scrollBy({ top: after - before, behavior: "instant" });
    else window.scrollTo({ top: y, behavior: "instant" });
    const next = card && (card.querySelector(".task-claim") || card.querySelector(".task-actions a, .task-actions button"));
    if (next) next.focus({ preventScroll: true });
    return true;
  }
  refresh.addEventListener("click", () => reload(t("portal.today.refreshed"), { loading: true }));

  /* The cards' take / hand-back controls are the case list's own (case-list.js), shared
   * with the Case Queue; `small` stays here, so the buttons keep this page's behaviour. */
  function claimButtons(it) {
    return caseClaimButtons(it, { me, small });
  }
  function small(label, run, done, icon) {
    const b = h("button", { type: "button", class: "btn btn-small btn-secondary task-claim" }, icon ? [iconSpan(icon, 16), label] : label);
    b.addEventListener("click", async () => {
      const key = b.closest(".task-card").dataset.key;
      const old = [...b.childNodes];
      const ready = () => { b.disabled = false; b.removeAttribute("aria-busy"); b.replaceChildren(...old); };
      b.disabled = true;
      b.setAttribute("aria-busy", "true");
      b.replaceChildren(t("portal.working"));
      try { await run(); }
      catch (e) {
        ready();
        // Someone else got there first, or it has moved on: the list as it is now, and why, on the card.
        if (e instanceof ApiError && ["version.conflict", "work.taken", "work.gone"].includes(e.code)) await reload(null, { key, error: e });
        else showError(e, noteOn(b.closest(".task-card")));
        return;
      }
      if (!(await reload(done, { key }))) ready();
    });
    return b;
  }

  // The list a task is opened from, in the order it is on screen: the strip above the task counts
  // through it and offers the next one.
  const listOf = (it) => {
    if (sortMode !== "received" || it.state === "done") {
      return it.state === "action" ? actionOrder(items) : AREAS.flatMap((a) => items.filter((x) => x.state === it.state && x.area === a));
    }
    // The walk under the received sort keeps each task once: the urgent band first, then the
    // day buckets of the rest, each bucket longest-waiting first. An urgent task's second
    // showing in its bucket opens this same walk — in the walk it stands once, at its band place.
    const seq = [];
    if (it.state === "action") seq.push(...byReceived(items.filter((x) => x.state === "action" && x.urgent)));
    for (const b of whenGroups(items.filter((x) => x.state === it.state && !(it.state === "action" && x.urgent)))) seq.push(...b.items);
    return seq;
  };
  const open = (it) => trail.start(listOf(it), it, filter);

  function draw() {
    keptCards = null;
    clear(listWrap);
    sortBtn.disabled = filter === "done";
    sortWrap.classList.toggle("claim-hint", sortBtn.disabled);
    const shown = items.filter((x) => x.state === filter);
    // Urgent work (leadership review, a delivery problem) stands on top of the To Do list, whose
    // count includes it. The band is a second showing, not a move (the owner, 6 December 2026):
    // the same work also stands in its own place in the sections below — inside its category
    // under By Category, at its received place among the day sections under First Received — so
    // a coordinator working the ordinary queue in order still meets it there. It is one piece of
    // work drawn twice, never two pieces of work: the filters' counts are the server's, over
    // the work itself, and acting on either showing redraws the whole list from the server's
    // next answer, so the two showings cannot disagree or be taken twice over. A section's own
    // pill counts the cards standing in it, the band's second showing included. The band stands
    // on the To Do list only: the Waiting and Completed counts never include urgent work, so
    // the strip is not drawn there (the filter fix, 21 November 2026).
    const urgent = byReceived(filter === "action" ? items.filter((x) => x.urgent && x.state === "action") : []);
    const rest = shown;
    // First Received sections its list by day (see WHEN above); the other orders keep
    // the areas. Completed is never day-sectioned: its work carries no received time.
    const timeGrouped = sortMode === "received" && filter !== "done";
    const areas = timeGrouped ? [] : AREAS.filter((a) => rest.some((x) => x.area === a));
    const buckets = timeGrouped ? whenGroups(rest) : [];
    // The lead step (the blue button), worked out before the cards are drawn. Under By Category
    // the first card of every section carries it — the band's first card and each area's first
    // card in turn (the owner, 6 December 2026: the blue button should appear in every section,
    // not just once in the urgent band). The SPILLs area is itself sectioned by workflow stage
    // (spillsBody below), and a stage section is a section a coordinator works: its first card
    // carries the blue button too (the owner, 6 December 2026, on the live Choose Student
    // Supporters queue, whose eight rows carried none: "Missing the blue buttons"). Under
    // First Received it stands on the band's first
    // card and on the ordinary queue's first card, so a coordinator who passes the band by
    // still starts at a lead. The lead belongs to a showing, not to the work: an urgent card
    // standing in both places is judged in each place on its own, so the band's lead never
    // leaks onto the same card's placed showing further down, and a card that is first in both
    // places wears the blue button twice.
    const drawnIn = (a, group) => {
      if (a !== "spills") return group;
      const staged = group.filter((it) => CASE_STAGE_ORDER.includes(it.kind));
      const others = group.filter((it) => !CASE_STAGE_ORDER.includes(it.kind));
      return [...stageGroups(staged).flatMap((g) => g.items), ...others];
    };
    const sectionLists = timeGrouped ? buckets.map((b) => b.items) : areas.map((a) => drawnIn(a, byReceived(rest.filter((x) => x.area === a))));
    const bandLead = leadKey([urgent]);
    const sectionLeads = new Set();
    if (timeGrouped) {
      const k = leadKey(sectionLists); if (k) sectionLeads.add(k);
    } else {
      for (const l of sectionLists) { const k = leadKey([l]); if (k) sectionLeads.add(k); }
      // The stage sections inside the SPILLs area, each with its own lead: the same groups
      // spillsBody draws, from the same list, so the lead worked out here is the first card
      // each stage section shows. The area's own lead above already names the first stage
      // section's first card; this adds every later stage section's.
      const spillsStaged = byReceived(rest.filter((x) => x.area === "spills")).filter((it) => CASE_STAGE_ORDER.includes(it.kind));
      for (const g of stageGroups(spillsStaged)) { const k = leadKey([g.items]); if (k) sectionLeads.add(k); }
    }
    // One card, drawn for the order in use. Every card is stamped with the time its work
    // was received, in both orders (the owner, 3 December 2026, later: "Be sure to have
    // time indications to be sure what things are stale" — a card carrying no time cannot
    // be judged in either order). The category a card is sorted under stands in the
    // heading over its group, not on the card: a pill on the card once named it there
    // too, and the pill repeated the heading, so it came off (the owner, 6 December 2026).
    const card = (it, placed = false) => taskCard(it, me, { extra: claimButtons(it), onOpen: open, lead: placed ? sectionLeads.has(it.key) : it.key === bandLead, showRef: showIds,
      showReceived: true, idSuffix: placed && it.urgent ? "-placed" : "" });
    if (urgent.length) {
      listWrap.appendChild(h("section", { class: "today-urgent", "aria-labelledby": "today-urgent-h" },
        h("h2", { id: "today-urgent-h" }, iconSpan("alert", 20), t("portal.today.urgent", { count: String(urgent.length) })),
        h("ul", { class: "task-list" }, urgent.map((it) => h("li", {}, card(it))))));
    }
    if (!rest.length) {
      listWrap.appendChild(h("div", { class: "empty-state today-empty" }, spillArt("large"),
        h("h2", {}, t(`portal.today.empty.${filter}.heading`)), h("div", { class: "muted", html: md(`portal.today.empty.${filter}.body`) })));
      return;
    }
    const cardList = (group) => h("ul", { class: "task-list" }, group.map((it) => h("li", {}, card(it, true))));
    /* The SPILLs list grouped by workflow stage, in workflow order (the owner, 25 November 2026):
     * each stage under a heading carrying the stage's own name — the words its cards use, read from
     * the same copy, never written here — and a pill with the number of SPILLs at that stage. The
     * heading row is the stage's fold: pressed, the stage's cards fold away to the heading alone.
     * Work in the area that is not a case at a stage (a reply to triage, an inbound message) keeps
     * its place after the stages, unfolded, as it stood. */
    const stageSection = (a, kind, group) => {
      const sid = `today-${a}-${kind.replace(/[^a-z]+/gi, "-")}`;
      const fold = h("details", { class: "today-stage", "aria-labelledby": sid, open: collapsedStages.has(kind) ? undefined : true },
        h("summary", {}, h("h3", { id: sid, class: "today-stage-h" }, h("span", { class: "today-stage-name" }, stageName(kind, group[0])),
          h("span", { class: `count-pill${filter === "action" ? " is-todo" : ""}` }, String(group.length)), h("span", { class: "today-stage-ind", "aria-hidden": "true" }))),
        cardList(group));
      fold.addEventListener("toggle", () => { if (fold.open) collapsedStages.delete(kind); else collapsedStages.add(kind); });
      return fold;
    };
    const spillsBody = (a, group) => {
      const staged = group.filter((it) => CASE_STAGE_ORDER.includes(it.kind));
      const others = group.filter((it) => !CASE_STAGE_ORDER.includes(it.kind));
      const kids = stageGroups(staged).map(({ kind, items: g }) => stageSection(a, kind, g));
      if (others.length) kids.push(cardList(others));
      return kids;
    };
    if (timeGrouped) {
      for (const b of buckets) {
        const hid = `today-when-${b.id}`;
        listWrap.appendChild(h("section", { class: "today-group", "aria-labelledby": hid },
          h("h2", { id: hid, class: "today-group-h" }, t(`portal.today.when.${b.id}`), h("span", { class: `count-pill${filter === "action" ? " is-todo" : ""}` }, String(b.items.length))),
          cardList(b.items)));
      }
      return;
    }
    for (const a of areas) {
      const group = byReceived(rest.filter((x) => x.area === a));
      const hid = `today-${a}`;
      listWrap.appendChild(h("section", { class: "today-group", "aria-labelledby": hid },
        // A lone SPILLs area's heading stands hidden under the other orders; under By
        // Category it stands like the rest, because the areas are the categories in view.
        sortMode === "category" || areas.length > 1 || a !== "spills" ? h("h2", { id: hid, class: "today-group-h" }, t(`portal.today.area.${a}`), h("span", { class: `count-pill${filter === "action" ? " is-todo" : ""}` }, String(group.length))) : h("h2", { id: hid, class: "visually-hidden" }, t(`portal.today.area.${a}`)),
        ...(a === "spills" ? spillsBody(a, group) : [cardList(group)])));
    }
  }

  const parts = [];
  // A master admin account has an account name, not a person's name: it gets the plain greeting, unless it is linked to
  // Connect, when it carries that account's name (people.mjs › applyConnectProfileToAdmins).
  const named = !me.master || (me.connect && me.connect.linked);
  const welcome = h("p", { class: "today-hello" }, named ? t("portal.today.hello", { name: me.person.preferredName || me.person.name }) : t("portal.today.helloPlain"));
  const tools = h("div", { class: "today-tools" }, sortWrap, showIdsToggle, h("span", { class: "today-fresh" }, stamp, refresh));
  parts.push(h("div", { class: "today-head" }, welcome));
  parts.push(h("div", { class: "today-bar" }, filterBar, tools));
  const back = trail.returned(items);
  if (back) parts.push(back);
  if (me.readiness && me.stage !== "active" && !me.master) parts.push(myJourney(ctx, me));
  if (mailCard) parts.push(mailCard);
  const tour = ctx.tourPrompt();
  if (tour) parts.push(tour);
  parts.push(status, listWrap);
  draw();
  const y = trail.returnScroll();
  page(t("portal.today.title"), ...parts);
  // Back through the strip above a task that isn't finished: the list where it was.
  if (!back && y) window.scrollTo({ top: y, behavior: "instant" });
}

/* A trainee's own onboarding, as one journey: what is done, what is next, and who does it. */
function myJourney(ctx, me) {
  const steps = onboardingSteps({ personStage: me.stage, readiness: me.readiness });
  for (const s of steps) {
    if (s.id === "forms" && s.state !== "done") s.href = "#/myforms";
    if (s.id === "practice" && ctx.can("practice.own") && ["offered", "accepted", "revision_requested"].includes(me.stage)) s.href = "#/practice";
    if (s.id === "training" && me.training) s.extra = trainingBox(me.training);
  }
  return section(t("portal.journey.mine"), journey(steps, { self: true }));
}
