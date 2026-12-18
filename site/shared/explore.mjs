/* The Explore page switch (owner, 12 November 2026): one setting, three states, and the one place the
 * rule lives, so the server (netlify/lib/settings.mjs), the public bundle (netlify/actions/public.mjs)
 * and the pages themselves (site/assets/js/lib/info-pages.js) can never disagree about what a state
 * means.
 *
 *   on     — Explore is the site's resources destination: the top bar points to Explore, not Resources.
 *   hidden — (the default) Explore serves at /explore/ for anyone who has the link, but appears in no
 *            navigation; Resources keeps its top-bar place and stays the default.
 *   off    — Explore does not serve: the page renders the site's unavailable notice, as other switched-off
 *            surfaces do (the apply page while applications are closed). Resources is the default.
 *
 * Resources itself is never deleted and its route never changes, in any state. */

import { CAMPUS } from "./campus.generated.mjs";

export const EXPLORE_PAGE_SETTING = "site.explore_page";
export const EXPLORE_STATES = ["on", "hidden", "off"];
export const EXPLORE_DEFAULT = "hidden";

export const isExploreState = (v) => EXPLORE_STATES.includes(v);

/* Anything unreadable is the default: a page the owner has not switched on stays out of the way. */
export const exploreState = (v) => (isExploreState(v) ? v : EXPLORE_DEFAULT);

/* Whether /explore/ renders its content at all. */
export const exploreServes = (state) => exploreState(state) !== "off";

/* Whether the top bar points to Explore (and, in that state, no longer to Resources). */
export const exploreInNav = (state) => exploreState(state) === "on";

/* The menu's first screen (redesign, owner, 12 November 2026). These are the catalog topics that also
 * appear in SPILL's own Coverage & Comfort topics and Student Supporters' resource-experience areas:
 * academic concerns, loneliness and belonging, financial concerns and basic needs, housing and
 * roommate struggles, physical health, safety, and stress about the future and work. The page follows
 * the catalog, not this list: a named topic with no published resources is left out, and every other
 * catalog topic stays reachable behind More Topics, in the catalog's own order. */
export const EXPLORE_PRIMARY_TOPICS = [
  "mental_emotional_health",
  "academic_learning",
  "identity_belonging",
  "food_essential_needs",
  "financial_support",
  "housing",
  "physical_health",
  "safety_survivor_support",
  "career_employment",
];

/* Split catalog topic ids into the menu's first screen and the rest, keeping each side's own order:
 * the first screen follows EXPLORE_PRIMARY_TOPICS; the rest follow the order the catalog gave. */
export const exploreMenuGroups = (ids) => {
  const present = [...new Set(ids || [])];
  return {
    primary: EXPLORE_PRIMARY_TOPICS.filter((id) => present.includes(id)),
    more: present.filter((id) => !EXPLORE_PRIMARY_TOPICS.includes(id)),
  };
};

/* Point-of-need referrals to Badger Supports' own Explore tools (the Public website's front-door
 * brief, 12 November 2026). SPILL and Badger Supports are separate identities: these are links out,
 * named as Badger Supports tools on the page, never embedded and never presented as SPILL's. Only
 * addresses are kept here — no key or credential of the Public site's is read, held or needed: the
 * class tool's breadth and grade-history data and the bus tool's route data are served by the Public
 * site itself, behind its own server-side keys. The words are editable copy
 * (panel.explore.referral.<id>.label / .text). */
const UW_EXPLORE_REFERRALS = {
  academic_learning: [
    { id: "navigator", href: "https://badgersupports.org/explore/academic-support/" },
    { id: "classes", href: "https://badgersupports.org/explore/classes/" },
  ],
  identity_belonging: [
    { id: "people", href: "https://badgersupports.org/explore/events/" },
  ],
  housing: [
    { id: "housing", href: "https://badgersupports.org/join/request-a-workshop/behind-the-workshop/navigating-housing/" },
    { id: "bus", href: "https://badgersupports.org/explore/bus-routes/" },
  ],
  transportation: [
    { id: "bus", href: "https://badgersupports.org/explore/bus-routes/" },
  ],
  navigation_general: [
    { id: "frontdoor", href: "https://badgersupports.org/explore/" },
  ],
};

/* The referrals are Badger Supports’ own Explore tools, named as that organisation’s on the
 * page: they are UW–Madison’s content, not a platform default. Another campus starts with
 * none and adds its own (multi-campus Phase 1, W6). */
export const EXPLORE_REFERRALS = CAMPUS.content.profile === "badger" ? UW_EXPLORE_REFERRALS : {};

/* The optional questions' ranking (refinement, owner, 12 November 2026). The questions ask three
 * things, all from data the site already carries: the topic weighing on the visitor most (one of the
 * menu's first-screen topics — the catalog topics SPILL's Coverage & Comfort form covers), any other
 * topics going on, and how they would like to reach support (the Resources page's own Access group:
 * in person, online, by phone, by text or chat, by email). The rule is deliberately simple enough to
 * say out loud, and the results screen says it: a support under the main topic scores 3, a support
 * under each other picked topic scores 2, and a support reachable the picked way scores 1 more.
 * Supports that match nothing the visitor picked are not "matches" and stay out of the list; equal
 * scores keep the catalog's own order. The answers are ranked here, in the page, from the catalog the
 * page already loaded: nothing is stored, sent or recorded anywhere. */
export const EXPLORE_QUIZ_WEIGHTS = { main: 3, also: 2, access: 1 };

/* answers: { main: topicId|null, also: [topicId], access: { values: [modality codes] }|null }.
 * Returns [{ resource, score, topics, access }] best first: topics holds the picked topic ids the
 * resource sits under (main first), access whether the picked way of reaching support matched. */
export function exploreQuizRank(resources, answers = {}) {
  const main = answers.main || null;
  const also = [...new Set(answers.also || [])].filter((id) => id && id !== main);
  const accessValues = answers.access && Array.isArray(answers.access.values) ? answers.access.values : null;
  const ranked = [];
  (resources || []).forEach((resource, order) => {
    const cats = resource.categories || [];
    const topics = [];
    let score = 0;
    if (main && cats.includes(main)) { score += EXPLORE_QUIZ_WEIGHTS.main; topics.push(main); }
    for (const id of also) if (cats.includes(id)) { score += EXPLORE_QUIZ_WEIGHTS.also; topics.push(id); }
    const access = !!(accessValues && accessValues.length && (resource.modality || []).some((m) => accessValues.includes(m)));
    if (access) score += EXPLORE_QUIZ_WEIGHTS.access;
    if (score > 0) ranked.push({ resource, score, topics, access, order });
  });
  return ranked.sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ resource, score, topics, access }) => ({ resource, score, topics, access }));
}
