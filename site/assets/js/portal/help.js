/* Help & Tutorials (#/help): a tutorial for every task a coordinator or supporter does, grouped by role — the owner,
 * 17 October 2026: "I want a tutorial for every single workflow a coordinator might take, build a seperate help
 * feature that is shown in the general tutorial ... the assocaite director and admin should see all of the tutorials".
 *
 * Everyone sees Show Me Around and the tutorials for the work their permissions cover, their own roles first; an
 * Associate Director or an Admin sees every role's, to show anyone how their part works. Each runs in the practice copy
 * (tutorial.js), so seeing a tutorial never needs the permission it is about, and nothing in one is real. Reached from
 * the header's Help button, More › Help and the account menu; Show Me Around ends there. */

import { page, h, t, md, section, listBar } from "./ui.js";
import { value } from "../lib/content.js";
import { iconSvg, ICON_KEYS } from "/shared/icons.mjs";
import { GROUPS, TUTORIALS, tutorialById, titleKey, summaryKey, wordsKey } from "./tutorials.js";
import { runTutorial } from "./tutorial.js";

export const routes = [{ pattern: /^\/help$/, render }];

const seesAll = (ctx) => !!ctx.me && (ctx.me.admin || ctx.me.master || (ctx.me.roles || []).includes("associate_director"));
const holds = (ctx, x) => !x.caps || ctx.can(...x.caps);

/* The tutorials this person sees, and whether each is for work they do: those an editor has listed (help.tut.<id>.visible),
 * in the editor's order (help.order). */
export function tutorialsFor(ctx) {
  const all = seesAll(ctx);
  const order = value("help.order");
  const at = (x) => { const n = Array.isArray(order) ? order.indexOf(x.id) : -1; return n < 0 ? TUTORIALS.indexOf(x) + 1000 : n; };
  return TUTORIALS.filter((x) => value(`help.tut.${x.id}.visible`) !== false && (all || holds(ctx, x)))
    .sort((a, b) => at(a) - at(b)).map((x) => ({ ...x, mine: holds(ctx, x) }));
}
export const iconOf = (x) => { const k = value(`help.tut.${x.id}.icon`); return ICON_KEYS.includes(k) ? k : "help"; };

/* Open one: Show Me Around on the page itself, any other in the practice copy. */
export async function startTutorial(ctx, id, opener = null) {
  const x = tutorialById(id);
  if (!x) return false;
  if (x.live) { ctx.openTour(); return true; }
  return runTutorial(ctx, x, { opener });
}

/* A card's words with the searched word marked, the way Search All Text marks its matches (editor/find.js). */
function marked(text, q) {
  if (!q) return [text];
  const out = [];
  const low = text.toLowerCase();
  let at = 0;
  for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, at)) {
    if (i > at) out.push(text.slice(at, i));
    out.push(h("mark", {}, text.slice(i, i + q.length)));
    at = i + q.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out.length ? out : [text];
}

/* A word's stem, lightly taken: enough for a search to land on the manual's own word forms —
 * "confidentiality" finds "confidential", the word the manual uses — the same word-form tolerance the
 * portal search has. Only a trailing ending comes off, so a stem is always the start of its word. */
const stemOf = (w) => {
  for (const suf of ["ity", "ies", "ing", "ed", "es", "s"]) if (w.length - suf.length >= 4 && w.endsWith(suf)) return w.slice(0, w.length - suf.length);
  return w;
};
const stemText = (s) => s.replace(/[a-z]+/g, (w) => stemOf(w));

/* What a search of this page looks in: the tutorial's title and summary, and the heading and words of every
 * stop — the manual's own text, so a word only a passage uses still finds its tutorial. Each field is kept
 * twice: as written, and with its words stemmed, so either form of a word finds it. */
function passages(x) {
  return (x.stops || []).map((s) => {
    const k = wordsKey(x, s);
    const heading = t(`${k}.heading`);
    const text = `${heading} ${t(`${k}.body`)}`.toLowerCase();
    return { heading, text, stemmed: stemText(text) };
  });
}

async function render(ctx) {
  const list = tutorialsFor(ctx);
  const entries = [];
  const card = (x) => {
    const title = x.live ? t("help.tour.title") : t(titleKey(x));
    const sk = x.live ? null : summaryKey(x);
    const summary = x.live ? "" : (value(sk) !== undefined ? t(sk) : "");
    const go = h("button", { type: "button", class: `btn btn-small ${x.mine ? "btn-primary" : "btn-secondary"}`, ...(summary ? { "aria-describedby": `tut-${x.id}-s` } : {}) }, t("help.start"));
    go.addEventListener("click", (e) => startTutorial(ctx, x.id, e.currentTarget));
    const titleEl = h("h3", { id: `tut-${x.id}-h` }, title);
    const summaryEl = summary ? h("p", { id: `tut-${x.id}-s`, class: "help-card-summary" }, summary) : null;
    const inLine = h("p", { class: "help-card-in muted small", hidden: true });
    const li = h("li", { class: "card help-card", "data-group": x.group },
      h("span", { class: "help-card-i", "aria-hidden": "true", html: iconSvg(iconOf(x), { size: 24, strokeWidth: 2 }) }),
      h("div", { class: "help-card-body" },
        titleEl,
        summaryEl,
        inLine,
        h("div", { class: "help-card-foot" },
          x.stops ? h("span", { class: "muted small" }, t("help.steps", { n: String(x.stops.length) })) : null, go)));
    entries.push({ x, li, titleEl, summaryEl, inLine, title, summary, titleStem: stemText(title.toLowerCase()), summaryStem: stemText(summary.toLowerCase()), stops: passages(x) });
    return li;
  };
  // Their own roles' groups first, then the rest in the usual order.
  const groups = GROUPS.map((g) => ({ g, items: list.filter((x) => x.group === g) })).filter((x) => x.items.length)
    .sort((a, b) => (a.g === "everyone" ? -1 : b.g === "everyone" ? 1 : Number(b.items.some((x) => x.mine && x.caps)) - Number(a.items.some((x) => x.mine && x.caps))));
  const sections = groups.map(({ g, items }) => {
    const s = section(t(`help.group.${g}`), h("ul", { class: "help-cards" }, items.map(card)));
    if (g !== "everyone" && items.some((x) => x.mine && x.caps)) s.querySelector("h2")?.append(" ", h("span", { class: "badge help-yours" }, t("help.yourRole")));
    s.classList.add("help-group");
    s.dataset.group = g;
    return { g, s };
  });
  /* The page's own search (the owner, 15 November 2026): it filters the cards to the tutorials whose title,
   * summary or passages hold the word, marks the word on the card, and names the passage it is in, so one
   * rule can be found without scanning the whole manual. Clearing it brings every card back. */
  const search = h("input", { type: "search", id: "help-q", autocomplete: "off", spellcheck: "false" });
  const count = h("span", { class: "list-count", "aria-live": "polite" });
  const none = h("p", { class: "muted", hidden: true });
  const draw = () => {
    const q = search.value.replace(/\s+/g, " ").trim().toLowerCase();
    // The stemmed form of the search, used when the words as typed are not the manual's own forms.
    const qs = stemText(q);
    const alt = qs !== q && qs.replace(/\s/g, "").length >= 4 ? qs : "";
    const markOf = (text, stemmed) => (text.toLowerCase().includes(q) ? q : alt && stemmed.includes(alt) ? q.split(" ").map(stemOf).find((w) => w.length >= 4 && text.toLowerCase().includes(w)) || "" : "");
    let shown = 0;
    for (const e of entries) {
      const inTitle = !!q && (e.title.toLowerCase().includes(q) || (!!alt && e.titleStem.includes(alt)));
      const inSummary = !!q && (e.summary.toLowerCase().includes(q) || (!!alt && e.summaryStem.includes(alt)));
      const hits = q ? e.stops.filter((s) => s.text.includes(q) || (!!alt && s.stemmed.includes(alt))) : [];
      const on = !q || inTitle || inSummary || hits.length > 0;
      e.li.hidden = !on;
      if (on) shown++;
      e.titleEl.replaceChildren(...marked(e.title, inTitle ? markOf(e.title, e.titleStem) : ""));
      if (e.summaryEl) e.summaryEl.replaceChildren(...marked(e.summary, inSummary ? markOf(e.summary, e.summaryStem) : ""));
      e.inLine.hidden = !(q && hits.length);
      if (q && hits.length) e.inLine.textContent = t("help.search.in", { headings: hits.map((s) => s.heading).filter(Boolean).join(", ") });
    }
    for (const { g, s } of sections) s.hidden = !!q && !entries.some((e) => e.x.group === g && !e.li.hidden);
    count.textContent = q ? t("help.search.count", { n: String(shown), total: String(entries.length) }) : "";
    none.hidden = !(q && !shown);
    if (q && !shown) none.textContent = t("help.search.none", { q: search.value.trim() });
  };
  search.addEventListener("input", draw);
  page(t("help.heading"),
    h("div", { class: "help-intro", html: md("help.intro") }),
    ctx.can("content.edit") ? h("p", { class: "muted small help-edit-hint" }, h("span", { class: "i", "aria-hidden": "true", html: iconSvg("pencil", { size: 16, strokeWidth: 2.2 }) }), " ", t("help.editHint")) : null,
    entries.length ? listBar({ search, searchLabel: t("help.search.label"), end: [count] }) : null,
    ...sections.map((x) => x.s),
    none,
    groups.length ? null : h("p", { class: "muted" }, t("help.none")));
}
