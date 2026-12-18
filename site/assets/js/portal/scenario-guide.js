/* The scenario guide card (Option C, the step-through card; the owner chose it
 * 7 December 2026): a persistent, non-modal card on the coach pattern that walks a
 * tester through one Development Mode scenario — a Start screen (objective, Jump to
 * shortcuts, starting state, precautions), one step at a time with its Expected
 * beneath the action, an All steps view of the whole walkthrough, and a Reset screen
 * (the seeded Reset scenario, or the guided scenario's manual restoration).
 *
 * The card opens ONLY from the scenario ID pill (scenarioGuidePill below): the pill
 * glows, and it is a real button with a proper label, so the glow is never the only
 * signal. It launches from the case page (coordinator.js › scenarioPill) and from
 * the Scenario Library (testing.js › catalogueBody).
 *
 * Progress — which steps are ticked, and where the walkthrough stands — is held in
 * sessionStorage, the Development Mode session's own store (the portal's session
 * pattern: editor.js's spill.mailReturn, stepup.js's spill.passkeyName), so it
 * survives moving around the portal and reloads within the tab session. Restart
 * walkthrough clears the ticks and nothing else; Reset scenario is the library's
 * existing reset and is a separate thing.
 *
 * Placement: bottom left, above the floating accessibility button, and at phone
 * width above the phone tab bar's stack as well, so the card never covers the
 * accessibility button or the Safety Exit (base.css owns those corners; while the
 * content editor's bar is open the Safety Exit waits in the bottom left, and the
 * card rides higher still — portal.css › .sg-card).
 *
 * The content is the catalogue's own: ops/scenario-guides.mjs, carried on the
 * scenario definition through the catalogue and the case payload. Its text markup
 * is **bold** for a real page, button, step or status name and `code` for a config
 * key or identifier; a mention of another scenario (SC-24) is a button that opens
 * that scenario's guide where the catalogue is at hand, and goes to the Scenario
 * Library with the guide named where it is not.
 *
 * Rework (the owner, 9 December 2026): this card is the guide's presentation
 * again — the all-at-once drawer of 8 December 2026 is retired, and the Scenario
 * Library panel that stood on Today the same day is removed; the library in
 * Development Tools and the pill on the scenario's own case are the entry
 * points. On the case page the pill carries the scenario's ID and name together
 * (scenarioPill in coordinator.js passes pillText) and stands only while
 * Development Mode is on for a reader holding the testing cap.
 *
 * Minimize (the owner, 9 December 2026): the card's header carries a Minimize
 * control beside Close. Minimized, the card folds to a slim tab on the same
 * bottom-left edge carrying the scenario ID alone; one press on the tab — or
 * on the scenario's pill, which always opens the full card — restores the
 * exact step and ticks. The folded state rides in the same session store as
 * the ticks; minimizing is not closing, and Escape still dismisses the guide
 * from either state. The card's surface is the solid --c-bg in every theme,
 * so nothing of the page behind it reads through, open or folded. */

import { call } from "../lib/api.js";
import { h, t, confirmDialog, announce, showError } from "./ui.js";

const STORE_KEY = "spill.scenarioGuide.v1";
const CHECK = "✓";

const loadStore = () => {
  try { return JSON.parse(sessionStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
};
const saveStore = (all) => {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(all)); } catch { /* a full or closed store leaves the card working from memory */ }
};

/* The catalogue the card can open cross-references from, registered by the Scenario
 * Library when it draws (testing.js). A Map of scenario id to the row's source. */
let catalogueSources = null;
export function registerGuideCatalogue(sources) { catalogueSources = sources; }

/* ------------------------------------------------------------------ the pill */

/* The scenario ID pill: the guide's only launch point. A real button carrying the
 * scenario ID, labelled and titled for keyboard and screen-reader users; the glow
 * (portal.css › .scenario-id-pill) is the visual invitation, never the only signal.
 * A source may carry `pillText` for the pill's visible words when the ID alone
 * does not say enough where the pill stands — on the case page the pill names
 * the scenario it belongs to, ID and name together.
 * `source` is everything the card needs: { id, name, workflow, guide, link, spillId,
 * viewAs, guided, actAs, canReset, onAfterReset }. */
export function scenarioGuidePill(ctx, source, openerExtra = {}) {
  const label = t("testing.guide.open", { id: source.id });
  const pill = h("button", { type: "button", class: "badge badge-accent scenario-id-pill", "data-data": "",
    "aria-label": label, title: label, ...openerExtra }, source.pillText || source.id);
  pill.addEventListener("click", () => openScenarioGuide(ctx, source, pill, { expand: true }));
  return pill;
}

/* ---------------------------------------------------------------- rich text */

/* His library's markup, rendered as nodes (never as raw HTML): **bold**, `code`,
 * and SC-## cross-references as buttons. */
function rich(text, onRef) {
  const frag = document.createDocumentFragment();
  const pushChunk = (parent, chunk) => {
    String(chunk).split(/\b(SC-\d{2})\b/g).forEach((part, i) => {
      if (!part) return;
      if (i % 2 === 1) {
        const b = h("button", { type: "button", class: "sg-xref", "data-data": "" }, part);
        b.addEventListener("click", () => onRef(part));
        parent.appendChild(b);
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    });
  };
  for (const seg of String(text ?? "").split(/(\*\*[^*]+\*\*|`[^`]+`)/g)) {
    if (!seg) continue;
    if (seg.startsWith("**") && seg.endsWith("**")) {
      const strong = h("strong", {});
      pushChunk(strong, seg.slice(2, -2));
      frag.appendChild(strong);
    } else if (seg.startsWith("`") && seg.endsWith("`")) {
      frag.appendChild(h("code", {}, seg.slice(1, -1)));
    } else {
      pushChunk(frag, seg);
    }
  }
  return [...frag.childNodes];
}

/* ----------------------------------------------------------------- jump to */

/* Every Jump to label in the library, resolved against the portal's real routes.
 * A label with no direct route is shown as the navigation path instead — the card
 * never invents a route and never bypasses the destination's own authorisation:
 * each link lands on the real page, which applies its own caps as always. */
const PAGE_ROUTES = {
  "Case Queue": "#/queue",
  "Case Queue → Junk": "#/queue?tab=junk",
  "Case Queue → Sent & Closed": "#/queue?tab=done",
  "Coverage": "#/coverage",
  "Practice": "#/practice",
  "Practice Review": "#/practice-review",
  "Applicants": "#/applicants",
  "Membership": "#/membership",
  "Membership → Alumni": "#/membership?tab=alumni",
  "Membership → Campus Roster": "#/membership?tab=roster",
  "Membership → Recruitment": "#/membership?tab=recruitment",
  "Leadership Applications": "#/advancement/review",
  "My Assignments": "#/assignments",
  "More → Reminders": "#/reminders",
  "Replies & Exceptions": "#/triage",
  "Replies & Exceptions → Exceptions": "#/triage",
  "Triage": "#/triage",
  "Identity Mappings": "#/purge",
  "Operations → Settings": "#/ops/settings",
  "Operations → Settings → Declines": "#/ops/settings",
  "Operations → Development": "#/ops/testing",
  "Operations → Development → Test Mailbox": "#/ops/testing",
  "Operations → Mail Queue": "#/mail",
  "Operations → Roles & Permissions": "#/ops/roles",
  "Operations → Bug Reports": "#/ops/bugs",
  "Operations → Health": "#/ops/health",
  "Operations → Health → Workbook Reports": "#/ops/health",
  "Website & Email → Website": "#/content?tab=site",
  "Website & Email → Email Templates": "#/content?tab=email",
  "Website & Email → Forms": "#/content?tab=forms",
  "Testimonials & Reviews": "#/content?tab=feedback",
  "Testimonials & Reviews → Testimonials Waiting for a Decision": "#/content?tab=feedback",
  "Mail → Write an Email": "#/write",
  "Onboarding form responses": "#/content?tab=forms",
};
const PUBLIC_ROUTES = {
  "Public home page": "/",
  "Public Status page": "/status/",
  "Public Alumni page": "/alumni/",
  "Apply": "/apply/",
};

function resolveJump(label, source) {
  if (label === "Open case" || label.startsWith("Open case · ") || label === "Clear It for Supporters" || label === "Offer to Supporters") {
    return source.link ? { kind: "link", href: source.link } : { kind: "path" };
  }
  if (label.startsWith("Today → ")) return { kind: "link", href: "#/" };
  if (label.startsWith("View · ")) return source.actAs ? { kind: "actas" } : { kind: "path" };
  if (PUBLIC_ROUTES[label]) return { kind: "link", href: PUBLIC_ROUTES[label], external: true };
  if (PAGE_ROUTES[label]) return { kind: "link", href: PAGE_ROUTES[label] };
  return { kind: "path" };
}

/* -------------------------------------------------------------------- card */

let card = null;
let current = null; // { ctx, source, opener, state: { done:Set, node, view } }
let escListener = null;

function persist() {
  if (!current) return;
  const all = loadStore();
  all[current.source.id] = { done: [...current.state.done], node: current.state.node, view: current.state.view, min: current.state.min === true };
  saveStore(all);
}

function clearProgress(id) {
  const all = loadStore();
  delete all[id];
  saveStore(all);
}

export function closeScenarioGuide() {
  if (card) card.remove();
  card = null;
  if (escListener) { document.removeEventListener("keydown", escListener); escListener = null; }
  const opener = current && current.opener;
  current = null;
  if (opener && opener.isConnected) opener.focus();
}

export function openScenarioGuide(ctx, source, opener, opts = {}) {
  if (!source || !source.guide) return;
  if (card) { card.remove(); if (escListener) { document.removeEventListener("keydown", escListener); escListener = null; } }
  const saved = loadStore()[source.id] || {};
  current = { ctx, source, opener: opener || null,
    state: { done: new Set(saved.done || []), node: Number.isInteger(saved.node) ? saved.node : 0, view: saved.view === "list" ? "list" : "step",
      min: opts.expand ? false : saved.min === true } };
  card = h("section", { class: "sg-card", "aria-label": t("testing.guide.cardLabel", { id: source.id }) });
  document.body.appendChild(card);
  escListener = (e) => {
    if (e.key !== "Escape" || !card) return;
    if (document.querySelector("dialog[open]")) return; // a dialog on top owns Escape
    e.preventDefault();
    closeScenarioGuide();
  };
  document.addEventListener("keydown", escListener);
  render();
  const focusTarget = card.querySelector(".sg-title") || card.querySelector(".sg-tab");
  if (focusTarget) focusTarget.focus();
}

function openReference(id) {
  if (!current || id === current.source.id) return;
  const found = catalogueSources && catalogueSources.get(id);
  if (found) { openScenarioGuide(current.ctx, { ...found }, current.opener); return; }
  const ctx = current.ctx;
  closeScenarioGuide();
  if (ctx && ctx.navigate) ctx.navigate(`/ops/testing?guide=${id}`);
  else location.hash = `#/ops/testing?guide=${id}`;
}

function render() {
  if (!card || !current) return;
  const { source, state } = current;
  const g = source.guide;
  const total = g.steps.length;
  const node = Math.min(state.node, total + 1);

  if (state.min) {
    /* Minimized: the card folds to a slim tab on the same edge, carrying the
     * scenario ID alone; the card's own solid surface is the tab's ground, so
     * nothing of the page shows through it either. One press restores the
     * walkthrough exactly where it stood. */
    card.classList.add("is-min");
    const tab = h("button", { type: "button", class: "sg-tab", "aria-label": t("testing.guide.open", { id: source.id }) },
      h("span", { class: "sg-tab-id", "aria-hidden": "true" }, source.id),
      h("span", { "aria-hidden": "true" }, "›"));
    tab.addEventListener("click", () => {
      state.min = false;
      persist();
      render();
      const title = card.querySelector(".sg-title");
      if (title) title.focus();
    });
    card.replaceChildren(tab);
    return;
  }
  card.classList.remove("is-min");

  const close = h("button", { type: "button", class: "sg-close", "aria-label": t("testing.guide.close") }, "✕");
  close.addEventListener("click", closeScenarioGuide);
  const minBtn = h("button", { type: "button", class: "sg-min", "aria-label": t("testing.guide.minimize"), title: t("testing.guide.minimize") }, "–");
  minBtn.addEventListener("click", () => {
    state.min = true;
    persist();
    render();
    const tab = card.querySelector(".sg-tab");
    if (tab) tab.focus();
  });
  const viewBtn = h("button", { type: "button", class: "btn btn-small btn-secondary" },
    state.view === "list" ? t("testing.guide.stepByStep") : t("testing.guide.allSteps"));
  viewBtn.addEventListener("click", () => { state.view = state.view === "list" ? "step" : "list"; persist(); render(); });

  const head = h("div", { class: "sg-head" },
    h("p", { class: "sg-kicker" }, t("testing.guide.kicker")),
    h("p", { class: "sg-badges" },
      h("span", { class: "badge badge-accent", "data-data": "" }, source.id),
      h("span", { class: "badge badge-primary", "data-data": "" }, source.workflow || g.workflow || "")),
    h("h2", { class: "sg-title", tabindex: "-1", "data-data": "" }, source.name || g.title || source.id),
    minBtn,
    close,
    h("div", { class: "sg-head-row" },
      h("p", { class: "sg-progress-line" }, t("testing.guide.progress", { done: String(state.done.size), total: String(total) })),
      viewBtn));

  const bodyEl = body(total, node);
  card.replaceChildren(head, stepMap(total, node), bodyEl);
  // The screen's action row stands below the scrolling body as the card's own
  // footer, so the walkthrough's main action is always on screen.
  const foot = bodyEl.querySelector(".sg-card-foot");
  if (foot) card.appendChild(foot);
}

function stepMap(total, node) {
  const { state } = current;
  const nodes = [{ label: t("testing.guide.nodeStart"), mark: "›" }];
  for (let i = 1; i <= total; i++) nodes.push({ label: t("testing.guide.nodeStep", { n: String(i) }), mark: String(i), step: i - 1 });
  nodes.push({ label: current.source.guide.cleanupType === "restore" ? t("testing.guide.nodeRestore") : t("testing.guide.nodeReset"), mark: "↺" });
  const map = h("div", { class: "sg-map" });
  nodes.forEach((n, i) => {
    if (i > 0) map.appendChild(h("span", { class: "sg-link", "aria-hidden": "true" }));
    const doneStep = n.step !== undefined && state.done.has(n.step);
    const cls = `sg-node${doneStep || i < node ? " is-done" : ""}${i === node && current.state.view !== "list" ? " is-current" : ""}`;
    const b = h("button", { type: "button", class: cls, "aria-label": n.label },
      h("span", { class: "sg-dot", "aria-hidden": "true" }, doneStep || i < node ? CHECK : n.mark),
      h("span", { class: "sg-node-label", "aria-hidden": "true" }, n.label));
    b.addEventListener("click", () => { state.node = i; state.view = "step"; persist(); render(); });
    map.appendChild(b);
  });
  return map;
}

function body(total, node) {
  const { source, state } = current;
  const g = source.guide;
  const wrap = h("div", { class: "sg-body" });
  if (state.view === "list") { wrap.appendChild(allSteps(total)); return wrap; }
  if (node === 0) wrap.appendChild(startScreen(total));
  else if (node >= 1 && node <= total) wrap.appendChild(stepScreen(total, node));
  else wrap.appendChild(resetScreen(total));
  return wrap;
}

function secHead(text) { return h("h3", { class: "sg-sec-h" }, text); }

function jumpChips() {
  const { source } = current;
  const g = source.guide;
  if (!g.jumpTo || !g.jumpTo.length) return null;
  const row = h("div", { class: "sg-jumps" });
  for (const label of g.jumpTo) {
    const r = resolveJump(label, source);
    if (r.kind === "link") {
      row.appendChild(h("a", { class: "btn btn-small btn-secondary", href: r.href,
        ...(r.external ? { target: "_blank", rel: "noopener" } : {}) }, label));
    } else if (r.kind === "actas") {
      const b = h("button", { type: "button", class: "btn btn-small btn-secondary" }, label);
      b.addEventListener("click", async () => {
        b.disabled = true;
        try { await call("testing.actAs", { personId: source.actAs.personId }); location.hash = "#/"; location.reload(); }
        catch (e) { showError(e, row); b.disabled = false; }
      });
      row.appendChild(b);
    } else {
      row.appendChild(h("span", { class: "sg-path" }, label));
    }
  }
  return h("div", {}, secHead(t("testing.guide.jumpTo")), row);
}

function startScreen(total) {
  const { source } = current;
  const g = source.guide;
  const parts = [];
  const meta = [];
  if (source.spillId) meta.push(h("span", {}, t("testing.guide.metaCase"), " ", h("code", {}, source.spillId)));
  const viewAs = (source.viewAs && source.viewAs.length ? source.viewAs : g.viewAs) || [];
  if (viewAs.length) {
    if (meta.length) meta.push(document.createTextNode(" · "));
    meta.push(h("span", {}, t("testing.guide.metaViewAs", { roles: viewAs.join(", ") })));
  }
  if (meta.length) parts.push(h("p", { class: "sg-meta" }, ...meta));
  if (g.objective) parts.push(h("div", {}, secHead(t("testing.guide.objective")), h("p", { class: "sg-text" }, ...rich(g.objective, openReference))));
  const jumps = jumpChips();
  if (jumps) parts.push(jumps);
  if (g.startingState) parts.push(h("div", {}, secHead(t("testing.guide.startingState")), h("p", { class: "sg-text", "data-data": "" }, ...rich(g.startingState, openReference))));
  if (g.precautions && g.precautions.length) {
    parts.push(h("div", {}, secHead(t("testing.guide.beforeYouStart")),
      ...g.precautions.map((p) => h("p", { class: "sg-warn", "data-data": "" }, ...rich(p, openReference)))));
  }
  if (g.notes && g.notes.length) {
    parts.push(h("div", {}, secHead(t("testing.guide.notes")),
      ...g.notes.map((n) => h("p", { class: "sg-text", "data-data": "" }, ...rich(n, openReference)))));
  }
  const begin = h("button", { type: "button", class: "btn btn-primary" }, t("testing.guide.begin"));
  begin.addEventListener("click", () => { current.state.node = 1; persist(); render(); });
  parts.push(h("div", { class: "sg-card-foot" }, begin,
    h("span", { class: "sg-spacer" }),
    h("span", { class: "sg-meta" }, t("testing.guide.stepsCount", { total: String(total) }))));
  return h("div", {}, ...parts);
}

function stepScreen(total, node) {
  const { state } = current;
  const g = current.source.guide;
  const st = g.steps[node - 1];
  const isDone = state.done.has(node - 1);
  const parts = [h("p", { class: "sg-kicker sg-step-kicker" }, t("testing.guide.stepOf", { n: String(node), total: String(total) })),
    h("p", { class: "sg-action", "data-data": "" }, ...rich(st.action, openReference))];
  if (st.expected) {
    parts.push(h("p", { class: "sg-expected", "data-data": "" },
      h("strong", {}, t("testing.guide.expected")), ...rich(st.expected, openReference)));
  }
  const back = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.guide.back"));
  back.addEventListener("click", () => { state.node = node - 1; persist(); render(); });
  const foot = h("div", { class: "sg-card-foot" }, back, h("span", { class: "sg-spacer" }));
  if (isDone) {
    const undo = h("button", { type: "button", class: "btn btn-small btn-secondary" }, `${t("testing.guide.stepDone")} ${CHECK}`);
    undo.addEventListener("click", () => { state.done.delete(node - 1); persist(); render(); });
    const next = h("button", { type: "button", class: "btn btn-primary" }, node === total ? t("testing.guide.finish") : t("testing.guide.next"));
    next.addEventListener("click", () => { state.node = node + 1; persist(); render(); });
    foot.append(undo, next);
  } else {
    const doneNext = h("button", { type: "button", class: "btn btn-primary" },
      node === total ? t("testing.guide.markDoneFinish") : t("testing.guide.markDoneNext"));
    doneNext.addEventListener("click", () => {
      state.done.add(node - 1);
      state.node = node + 1;
      persist();
      announce(t("testing.guide.progress", { done: String(state.done.size), total: String(total) }));
      render();
    });
    foot.append(doneNext);
  }
  parts.push(foot);
  return h("div", {}, ...parts);
}

function allSteps(total) {
  const { state } = current;
  const g = current.source.guide;
  const parts = [h("p", { class: "sg-progress-line" },
    t("testing.guide.progress", { done: String(state.done.size), total: String(total) }))];
  const list = h("ol", { class: "sg-steps" });
  g.steps.forEach((st, i) => {
    const isDone = state.done.has(i);
    const tick = h("button", { type: "button", class: "sg-tick", "aria-pressed": isDone ? "true" : "false",
      "aria-label": t("testing.guide.markStepDone", { n: String(i + 1) }) }, isDone ? CHECK : String(i + 1));
    tick.addEventListener("click", () => {
      if (state.done.has(i)) state.done.delete(i); else state.done.add(i);
      persist(); render();
    });
    const go = h("button", { type: "button", class: "sg-goto", "aria-label": t("testing.guide.goToStep", { n: String(i + 1) }) }, "›");
    go.addEventListener("click", () => { state.node = i + 1; state.view = "step"; persist(); render(); });
    list.appendChild(h("li", { class: `sg-step${isDone ? " is-done" : ""}` }, tick,
      h("div", { class: "sg-step-body" },
        h("p", { class: "sg-action", "data-data": "" }, ...rich(st.action, openReference)),
        st.expected ? h("p", { class: "sg-expected", "data-data": "" },
          h("strong", {}, t("testing.guide.expected")), ...rich(st.expected, openReference)) : null),
      go));
  });
  parts.push(list);
  return h("div", {}, ...parts);
}

function resetScreen(total) {
  const { source, state } = current;
  const g = source.guide;
  const restore = g.cleanupType === "restore";
  const parts = [h("p", { class: "sg-progress-line" },
    state.done.size === total
      ? t("testing.guide.allDone")
      : t("testing.guide.progress", { done: String(state.done.size), total: String(total) })),
    h("div", {}, secHead(restore ? t("testing.guide.restoreHeading") : t("testing.guide.resetHeading")),
      h("p", { class: "sg-text", "data-data": "" }, ...rich(g.cleanup || "", openReference)))];
  if (!restore && source.canReset) {
    const out = h("div", { "aria-live": "polite" });
    const btn = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.catalogue.reset"));
    btn.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("testing.catalogue.reset"), body: () => t("testing.catalogue.resetConfirm"), confirmLabel: () => t("testing.catalogue.reset") });
      if (!ok) return;
      btn.disabled = true;
      try {
        await call("testing.resetScenario", { scenarioId: source.id });
        clearProgress(source.id);
        state.done.clear();
        state.node = 0;
        announce(t("testing.guide.resetDone", { id: source.id }));
        if (source.onAfterReset) source.onAfterReset();
        render();
      } catch (e) { showError(e, out); btn.disabled = false; }
    });
    parts.push(h("div", { class: "btn-row" }, btn), out);
  }
  const back = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.guide.back"));
  back.addEventListener("click", () => { state.node = total; state.view = "step"; persist(); render(); });
  const restart = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.guide.restart"));
  restart.addEventListener("click", () => {
    clearProgress(source.id);
    state.done.clear();
    state.node = 0;
    state.view = "step";
    render();
  });
  parts.push(h("div", { class: "sg-card-foot" }, back, h("span", { class: "sg-spacer" }), restart));
  return h("div", {}, ...parts);
}
