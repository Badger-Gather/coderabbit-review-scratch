/* The Explore page in a real browser (owner, 12 November 2026): what each of the switch's three states
 * does — Hidden serves the page at /explore/ with no navigation to it and Resources untouched; On puts
 * Explore in the top bar in Resources' place; Off serves the unavailable notice instead. The catalog is
 * fictional and hooked, in the pattern of test/public-queue-browser.test.mjs: eight resources in three
 * of the catalog's own categories — two on the menu's first screen and one behind More Topics — five of
 * them in one topic so the panel's own Show More is exercised.
 * Chromium only, to keep the run short; skipped where Playwright has no browser installed.
 *
 * Refinement round (owner, 12 November 2026): the page opens on a calm start screen — the optional
 * questions first, topics and browse-all one tap behind it. The Hidden test walks the whole path:
 * start → questions → tailored results → topics → panel/search/More Topics, and the On test proves
 * Browse All reaches the whole catalog and that skipping the questions costs nothing.
 *
 * Bottom list + wording round (owner, 12 November 2026, later): the headings are the plain ones,
 * and the whole catalog with the Resources page's filters sits at the foot of the page itself —
 * present on load with no tap, narrowed by its own search and filters where it sits, and the
 * Browse All buttons scroll to it instead of opening it. The Hidden test proves the list is there
 * before any tap and that its search narrows it; the On test proves a Browse All tap scrolls it
 * into view and that a filter narrows it.
 *
 * Folded filters round (owner, 12 November 2026, later still): the foot list's filter groups
 * start folded behind the Resources page's own folded line — search and the topics stay out
 * front, one tap opens the groups and another closes them, a pressed filter keeps applying
 * while folded, and the folded line carries the Filtered badge. The On test walks that too.
 *
 * Layout round two (owner, 12 November 2026, later again): everything moves into the one
 * card, the way Connect's Resource Finder keeps its search card — the search stretches the
 * whole width of the card; the topics fold away inside it behind their own line (a tap pulls
 * them up, another puts them away, and a picked topic keeps applying while folded); and the
 * Filter fold sits inside the same card under the topics, labelled just "Filter" — Explore's
 * own words, while the Resources page's line keeps reading "Search and Filter". The On test
 * proves the widths, the containment, both folds and the label. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused");
  site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

const CATALOG = {
  ok: true, total: 8, pageSize: 50, page: 1,
  resources: [
    ...Array.from({ length: 5 }, (_, i) => ({ id: `mind${i}`, name: `Mind Place ${i + 1}`, summary: "A calm fictional place.", nextStep: "Walk in.", modality: [i % 2 ? "virtual" : "in_person"], categories: ["mental_emotional_health"] })),
    ...Array.from({ length: 2 }, (_, i) => ({ id: `food${i}`, name: `Food Place ${i + 1}`, summary: "A filling fictional place.", modality: [i ? "virtual" : "in_person"], categories: ["food_essential_needs"] })),
    { id: "bus0", name: "Bus Place 1", summary: "A moving fictional place.", modality: ["virtual"], categories: ["transportation"] },
  ],
  facets: { categories: [{ id: "mental_emotional_health", n: 5 }, { id: "food_essential_needs", n: 2 }, { id: "transportation", n: 1 }] },
};

const opts = { skip: skipUnless("chromium") };
const run = async (state, fn) => {
  const browser = await playwright.chromium.launch();
  try {
    const s = await signedInPage(browser, "");
    s.hooks["/api/public/bundle"] = ({ fetch }) => rewritten(fetch, (j) => { j.announcements = []; j.explore = { state }; });
    s.hooks["/api/public/resources"] = () => ({ json: CATALOG });
    await fn(s);
    await s.context.unrouteAll({ behavior: "ignoreErrors" });
  } finally { await browser.close(); }
};
const navShown = async (page, id) => page.evaluate((pid) => {
  const li = document.querySelector(`.site-links a[data-page="${pid}"]`)?.closest("li");
  return !!li && !li.hidden && li.offsetParent !== null;
}, id);

test("Hidden (the shipped state): /explore/ serves, no navigation leads to it, and the questions tailor the list", opts, () => run("hidden", async ({ page }) => {
  await page.goto(`${site.origin}/explore/`);
  // The calm first screen (refinement round): one clear starting point and two quieter ways in —
  // no bubble menu and no search box until the reader chooses them, and exactly one stage on screen.
  await page.waitForSelector(".explore-quiz-card");
  assert.equal(await page.locator(".explore-stage").count(), 1, "exactly one stage is on screen");
  assert.equal(await page.locator(".explore-bubble").count(), 0, "no bubble menu on the first screen");
  assert.equal(await page.locator("#explore-search").count(), 0, "no search box on the first screen");
  // The whole list is already at the foot of the page: no tap stands between the reader and it,
  // and its own search narrows it where it sits (the questions below never touch it).
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "the whole list is on the page before any tap");
  await page.locator("#explore-all-search").fill("Food");
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 2, "the foot list's search narrows it");
  await page.locator("#explore-all-search").fill("");
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "clearing the search brings the whole list back");
  // The questions: one at a time, each skippable; the picks tailor the results that follow.
  await page.getByRole("button", { name: /Answer 3 Quick Questions/ }).click();
  await page.getByText("Question 1 of 3").waitFor();
  // The question buttons are scoped to the flow: the foot list's own chips and filters carry
  // some of the same words, and both are on the page at once.
  await page.locator(".explore-flow").getByRole("button", { name: /Mental & Emotional Health/ }).click();
  await page.getByText("Question 2 of 3").waitFor();
  await page.getByRole("button", { name: "Skip This Question" }).click();
  await page.getByText("Question 3 of 3").waitFor();
  await page.locator(".explore-flow").getByRole("button", { name: /^Online/ }).click();
  await page.getByRole("heading", { name: "Your Best Matches" }).waitFor();
  const results = page.locator(".explore-results");
  assert.equal(await results.locator(".resource-card").count(), 5, "the matches show five at a time");
  assert.equal((await results.locator(".resource-card .resource-name").first().textContent()).trim(), "Mind Place 2", "an online match under the main topic comes first");
  assert.match(await results.locator(".resource-card").first().textContent(), /Because you picked Mental & Emotional Health · Online/, "each match says why it is there");
  assert.doesNotMatch(await results.textContent(), /Food Place/, "supports under unpicked topics wait behind Show More");
  // From the results, the topics are one tap away — the bubble menu and its panel, whole and unchanged.
  await results.getByRole("button", { name: "Browse by Topic" }).click();
  await page.getByRole("heading", { name: "What Are You Looking For?" }).waitFor();
  const panel = page.locator(".explore-panel");
  await page.locator('.explore-bubble[data-topic="food_essential_needs"]').click();
  assert.match(await page.locator("#explore-panel-title").textContent(), /Food & Essential Needs/);
  assert.equal(await panel.locator(".resource-card").count(), 2);
  assert.doesNotMatch(await panel.textContent(), /Mind Place/);
  assert.doesNotMatch(await panel.textContent(), /null/, "no placeholder text leaks into the panel");
  // Switching back, the panel's own Show More opens the rest of that one topic — still nothing else.
  await page.locator('.explore-bubble[data-topic="mental_emotional_health"]').click();
  assert.equal(await panel.locator(".resource-card").count(), 3);
  await panel.getByRole("button", { name: "Show More" }).click();
  assert.equal(await panel.locator(".resource-card").count(), 5);
  // Search answers in the same panel, over the same catalog.
  await page.fill("#explore-search", "Food Place");
  await page.waitForFunction(() => document.querySelector("#explore-panel-title")?.textContent.includes("Matching Support"));
  assert.equal(await panel.locator(".resource-card").count(), 2);
  assert.doesNotMatch(await panel.textContent(), /Mind Place/);
  await page.getByRole("button", { name: "Clear Search" }).click();
  assert.match(await page.locator("#explore-panel-title").textContent(), /Mental & Emotional Health/);
  // More Topics swaps the menu's screen, and its bubble answers in the same panel.
  await page.getByRole("button", { name: "More Topics" }).click();
  assert.equal(await page.locator('.explore-bubble[data-topic="transportation"]:not([hidden])').count(), 1);
  assert.equal(await page.locator('.explore-bubble[data-topic="mental_emotional_health"]:not([hidden])').count(), 0);
  await page.locator('.explore-bubble[data-topic="transportation"]').click();
  assert.match(await page.locator("#explore-panel-title").textContent(), /Transportation/);
  assert.equal(await panel.locator(".resource-card").count(), 1);
  await page.getByRole("button", { name: "Main Topics" }).click();
  assert.equal(await page.locator('.explore-bubble[data-topic="mental_emotional_health"]:not([hidden])').count(), 1);
  // Every path ends at SPILL's own next step and the full list.
  assert.equal(await panel.locator('a[href="/#spill-form"]').textContent().then((x) => x.trim()), "Write Your SPILL");
  assert.equal(await panel.locator('a[href="/resources/"]').textContent().then((x) => x.trim()), "See the Full Resources List");
  // No navigation to Explore; Resources keeps its place — on this page and on the home page.
  assert.equal(await navShown(page, "explore"), false);
  assert.equal(await navShown(page, "resources"), true);
  await page.goto(`${site.origin}/`);
  await page.waitForSelector(".site-links");
  assert.equal(await navShown(page, "explore"), false);
  assert.equal(await navShown(page, "resources"), true);
}));



test("On: the top bar points to Explore in Resources' place; Resources itself still serves", opts, () => run("on", async ({ page }) => {
  await page.goto(`${site.origin}/explore/`);
  await page.waitForSelector(".explore-quiz-card");
  assert.equal(await navShown(page, "explore"), true);
  assert.equal(await navShown(page, "resources"), false);
  // The whole list sits at the foot of the page itself; Browse All scrolls to it — the flow
  // above it does not change (owner, 12 November 2026, later).
  await page.getByRole("heading", { name: "All Resources" }).waitFor();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "the whole catalog is on the page with no tap");
  await page.getByRole("button", { name: /Browse All Resources/ }).click();
  await page.waitForFunction(() => {
    const r = document.querySelector(".explore-catalog").getBoundingClientRect();
    return r.top < innerHeight && r.bottom > 0;
  }, null, { timeout: 5000 });
  assert.equal(await page.locator(".explore-stage").count(), 1, "the start stage is still the one stage after scrolling to the list");
  // Layout round two (owner, 12 November 2026, later again): one card holds the search, the
  // topics and the Filter fold. The search stretches the whole width of the card; the topics
  // start folded away behind their own line, as Connect's Resource Finder folds its topics,
  // and a picked topic keeps applying while folded; the Filter fold sits inside the card,
  // labelled just "Filter".
  const layout = await page.evaluate(() => {
    const card = document.querySelector(".explore-catalog .explore-filter-card");
    const body = card.querySelector(":scope > .res-filter-body");
    const cs = getComputedStyle(body);
    const inner = body.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return {
      input: document.querySelector("#explore-all-search").getBoundingClientRect().width, inner,
      topicsInside: card.contains(document.querySelector(".explore-topics-fold")),
      filterInside: card.contains(document.querySelector(".explore-filter-fold")),
    };
  });
  assert.ok(Math.abs(layout.input - layout.inner) < 2, "the foot list's search stretches across the whole card");
  assert.equal(layout.topicsInside, true, "the topics fold sits inside the card");
  assert.equal(layout.filterInside, true, "the Filter fold sits inside the topics container");
  const topicsFold = page.locator(".explore-catalog .explore-topics-fold");
  assert.equal(await topicsFold.evaluate((d) => d.open), false, "the topics start folded away");
  assert.equal(await page.locator(".explore-catalog .res-cats").isVisible(), false, "the topic buttons stay hidden until their line is tapped");
  const filterLine = await page.locator(".explore-filter-fold .res-filter-toggle").textContent();
  assert.match(filterLine, /Filter/, "the fold's line names the filter");
  assert.doesNotMatch(filterLine, /Search and Filter/, "Explore's line does not carry the Resources words");
  await page.locator(".explore-topics-fold .res-filter-toggle").click();
  assert.equal(await topicsFold.evaluate((d) => d.open), true, "one tap pulls the topics up");
  await page.locator('.explore-catalog .res-chip[data-cat="food_essential_needs"]').click();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 2, "a topic narrows the foot list");
  await page.locator(".explore-topics-fold .res-filter-toggle").click();
  assert.equal(await topicsFold.evaluate((d) => d.open), false, "another tap puts the topics away");
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 2, "the picked topic still applies while folded away");
  await page.locator(".explore-topics-fold .res-filter-toggle").click();
  await page.locator('.explore-catalog .res-chip[data-cat=""]').click();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "the All topic restores the foot list");
  await page.locator(".explore-topics-fold .res-filter-toggle").click();
  // The foot list's groups start folded (owner, 12 November 2026, later still): they sit
  // behind the card's Filter line — its options are not reachable until the line is tapped open.
  const catalogFold = page.locator(".explore-catalog .explore-filter-fold");
  assert.equal(await catalogFold.evaluate((d) => d.open), false, "the filter groups start folded away");
  assert.equal(await page.locator(".explore-catalog .res-groups").isVisible(), false, "the groups are not shown until the fold opens");
  // A filter narrows the foot list where it sits: Access → Online leaves the virtual four.
  await page.locator(".explore-filter-fold .res-filter-toggle").click();
  assert.equal(await catalogFold.evaluate((d) => d.open), true, "one tap opens the groups");
  await page.getByRole("button", { name: /^Online/ }).click();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 4, "the Access filter narrows the foot list");
  await page.getByRole("button", { name: /^Online/ }).click();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "pressing the filter again restores the list");
  // Folding the groups away with a filter still pressed keeps the narrowing, and the folded
  // line itself says a filter is on — the Filtered badge rides in it, as on Resources.
  await page.getByRole("button", { name: /^Online/ }).click();
  await page.locator(".explore-filter-fold .res-filter-toggle").click();
  assert.equal(await catalogFold.evaluate((d) => d.open), false, "another tap folds the groups back away");
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 4, "a pressed filter still applies while folded away");
  assert.equal(await page.locator(".explore-catalog .res-filter-on").isVisible(), true, "the folded line carries the Filtered badge");
  await page.locator(".explore-filter-fold .res-filter-toggle").click();
  await page.getByRole("button", { name: /^Online/ }).click();
  assert.equal(await page.locator(".explore-catalog .resource-card").count(), 8, "letting the filter go restores the list");
  // The questions are optional: the exit on the first question lands on the topics.
  await page.getByRole("button", { name: /Answer 3 Quick Questions/ }).click();
  await page.getByText("Question 1 of 3").waitFor();
  await page.getByRole("button", { name: /Skip the Questions/ }).click();
  await page.getByRole("heading", { name: "What Are You Looking For?" }).waitFor();
  await page.getByRole("button", { name: "Back to Start" }).click();
  // Skipping every question is an honest empty result with ways on, not a dead end.
  await page.getByRole("button", { name: /Answer 3 Quick Questions/ }).click();
  await page.getByRole("button", { name: "Skip This Question" }).click();
  await page.getByRole("button", { name: "Skip This Question" }).click();
  await page.getByRole("button", { name: "Skip This Question" }).click();
  await page.getByRole("heading", { name: "Your Best Matches" }).waitFor();
  assert.match(await page.locator(".explore-results").textContent(), /Nothing in the catalog matches those answers/);
  await page.goto(`${site.origin}/resources/`);
  await page.waitForSelector(".resource-card");
  assert.ok(await page.locator(".resource-card").count() >= 1, "the Resources page is untouched by the switch");
}));

test("Off: /explore/ does not serve its content — the unavailable notice and the way to Resources instead", opts, () => run("off", async ({ page }) => {
  await page.goto(`${site.origin}/explore/`);
  await page.waitForSelector(".panel-callout");
  assert.match(await page.locator(".panel-callout").textContent(), /not available right now/);
  assert.equal(await page.locator(".explore-group").count(), 0);
  assert.equal(await page.locator(".explore-bubble").count(), 0);
  assert.equal(await navShown(page, "explore"), false);
  assert.equal(await navShown(page, "resources"), true);
  await page.getByRole("link", { name: "Go to Resources" }).click();
  await page.waitForSelector(".resource-card");
  assert.ok((await page.url()).endsWith("/resources/"));
}));
