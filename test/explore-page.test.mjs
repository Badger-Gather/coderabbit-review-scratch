/* The Explore page switch (owner, 12 November 2026): one setting, three states, default Hidden.
 * The rule itself is unit-tested from site/shared/explore.mjs; the server half proves the setting is
 * registered, permissioned, seeded by migration 042, and carried by the public bundle — which is the
 * only channel the pages read it through. What each state does to navigation and serving is proven in
 * test/explore-page-browser.test.mjs. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";
import { EXPLORE_DEFAULT, EXPLORE_STATES, EXPLORE_PRIMARY_TOPICS, EXPLORE_REFERRALS, exploreMenuGroups, exploreState, exploreServes, exploreInNav, isExploreState } from "../site/shared/explore.mjs";
import { EXPLORE_QUIZ_WEIGHTS, exploreQuizRank } from "../site/shared/explore.mjs";
import { SETTING_RULES } from "../netlify/lib/settings.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const bundle = async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  return (await handle(new Request("http://localhost:8888/api/public/bundle"))).json();
};

test("the shared rule: three states, Hidden the default, anything unreadable falls back to Hidden", () => {
  assert.deepEqual(EXPLORE_STATES, ["on", "hidden", "off"]);
  assert.equal(EXPLORE_DEFAULT, "hidden");
  for (const s of EXPLORE_STATES) assert.equal(isExploreState(s), true);
  for (const bad of ["loud", "", null, undefined, true, 1]) assert.equal(isExploreState(bad), false);
  assert.equal(exploreState("bogus"), "hidden");
  // The state matrix, as the pages apply it.
  assert.deepEqual([exploreServes("on"), exploreInNav("on")], [true, true]);
  assert.deepEqual([exploreServes("hidden"), exploreInNav("hidden")], [true, false]);
  assert.deepEqual([exploreServes("off"), exploreInNav("off")], [false, false]);
});

test("the menu's first screen is the catalog topics SPILL's own forms cover; the rest keep catalog order", () => {
  const groups = exploreMenuGroups(["transportation", "mental_emotional_health", "legal_rights", "housing", "transportation", "ungrouped"]);
  assert.deepEqual(groups.primary, ["mental_emotional_health", "housing"]);
  assert.deepEqual(groups.more, ["transportation", "legal_rights", "ungrouped"]);
  // A primary topic the catalog does not carry never appears, and an empty catalog makes an empty menu.
  assert.deepEqual(exploreMenuGroups([]), { primary: [], more: [] });
  assert.ok(EXPLORE_PRIMARY_TOPICS.length >= 7 && EXPLORE_PRIMARY_TOPICS.length <= 10, "the first screen stays a small menu");
});

test("point-of-need referrals: Badger Supports addresses only, inside the needs they fit, no keys", () => {
  assert.deepEqual(Object.keys(EXPLORE_REFERRALS).sort(), ["academic_learning", "housing", "identity_belonging", "navigation_general", "transportation"]);
  const hrefs = Object.values(EXPLORE_REFERRALS).flat().map((r) => r.href);
  assert.ok(hrefs.length >= 5);
  for (const href of hrefs) assert.ok(href.startsWith("https://badgersupports.org/"), href);
  const flat = JSON.stringify(EXPLORE_REFERRALS).toLowerCase();
  for (const word of ["key", "token", "madgrades_api", "bus_api", ".env"]) assert.ok(!flat.includes(word), word);
  // The API-backed tools sit inside the needs a SPILL visitor has at that moment.
  assert.deepEqual(EXPLORE_REFERRALS.academic_learning.map((r) => r.id), ["navigator", "classes"]);
  assert.deepEqual(EXPLORE_REFERRALS.housing.map((r) => r.id), ["housing", "bus"]);
  assert.deepEqual(EXPLORE_REFERRALS.transportation.map((r) => r.id), ["bus"]);
});

test("the setting is registered under the program area, with the shared validator", () => {
  const rule = SETTING_RULES["site.explore_page"];
  assert.ok(rule, "site.explore_page has a rule");
  assert.equal(rule.perm, "settings.program");
  assert.equal(rule.valid, isExploreState);
});

test("the bundle carries the state, Hidden out of the box (migration 042 seeds it)", async () => {
  assert.equal((await bundle()).explore.state, "hidden");
});

test("flipping the switch changes the bundle with no deploy; a fourth state is refused", async () => {
  const tech = await sessionFor("taylor.brooks@example.org");
  assert.equal((await api("ops.setting.save", { key: "site.explore_page", value: "on", reason: "owner testing Explore" }, { cookie: tech })).ok, true);
  assert.equal((await bundle()).explore.state, "on");
  assert.equal((await api("ops.setting.save", { key: "site.explore_page", value: "off", reason: "owner testing Explore" }, { cookie: tech })).ok, true);
  assert.equal((await bundle()).explore.state, "off");
  assert.equal((await api("ops.setting.save", { key: "site.explore_page", value: "loud", reason: "no" }, { cookie: tech })).ok, false);
  assert.equal((await bundle()).explore.state, "off", "a refused value changes nothing");
  assert.equal((await api("ops.setting.save", { key: "site.explore_page", value: "hidden", reason: "back to the shipped state" }, { cookie: tech })).ok, true);
  assert.equal((await bundle()).explore.state, "hidden");
});

test("a Student Supporter cannot flip the switch (it needs the program settings permission)", async () => {
  const supporter = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("ops.setting.save", { key: "site.explore_page", value: "on", reason: "x" }, { cookie: supporter })).ok, false);
  assert.equal((await bundle()).explore.state, "hidden");
});

test("the quiz's ranking rule: the main topic counts most, then the rest, then the way of reaching support", () => {
  const R = (id, categories, modality = []) => ({ id, name: id, categories, modality });
  const catalog = [
    R("main-only", ["mental_emotional_health"]),
    R("also-only", ["food_essential_needs"]),
    R("main-access", ["mental_emotional_health"], ["virtual"]),
    R("access-only", ["transportation"], ["virtual"]),
    R("none", ["housing"]),
  ];
  const answers = { main: "mental_emotional_health", also: ["food_essential_needs"], access: { values: ["virtual"] } };
  const ranked = exploreQuizRank(catalog, answers);
  assert.deepEqual(ranked.map((m) => m.resource.id), ["main-access", "main-only", "also-only", "access-only"]);
  assert.deepEqual(ranked.map((m) => m.score), [
    EXPLORE_QUIZ_WEIGHTS.main + EXPLORE_QUIZ_WEIGHTS.access,
    EXPLORE_QUIZ_WEIGHTS.main,
    EXPLORE_QUIZ_WEIGHTS.also,
    EXPLORE_QUIZ_WEIGHTS.access,
  ]);
  assert.deepEqual(ranked[0].topics, ["mental_emotional_health"]);
  assert.equal(ranked[0].access, true);
  // Ties keep the catalog's own order, and a support matching nothing is never a "match".
  const ties = exploreQuizRank([R("a", ["housing"]), R("b", ["housing"]), R("c", ["transportation"])], { main: "housing", also: [], access: null });
  assert.deepEqual(ties.map((m) => m.resource.id), ["a", "b"]);
  // No answers at all → no matches; an access pick alone still ranks its carriers.
  assert.deepEqual(exploreQuizRank(catalog, { main: null, also: [], access: null }), []);
  const byAccess = exploreQuizRank(catalog, { main: null, also: [], access: { values: ["virtual"] } });
  assert.deepEqual(byAccess.map((m) => m.resource.id), ["main-access", "access-only"]);
  // A support under both the main topic and another picked topic scores once per picked topic, main first.
  const both = exploreQuizRank([R("both", ["food_essential_needs", "mental_emotional_health"])], answers);
  assert.deepEqual(both[0].topics, ["mental_emotional_health", "food_essential_needs"]);
  assert.equal(both[0].score, EXPLORE_QUIZ_WEIGHTS.main + EXPLORE_QUIZ_WEIGHTS.also);
});
