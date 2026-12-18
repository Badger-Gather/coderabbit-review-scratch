/* RESOURCE SEARCH MATCHING — SPILL QOL proposal 1 (second research run), ruled BUILD
 * 2026-11-15. The research battery, kept as the regression: the words students type
 * ("therapy", "food", "loneliness", "dean", "talk to someone") returned nothing on all
 * four catalog searches, because every search required the whole typed phrase to appear
 * in a resource's name/summary/bestFor/referral — no synonyms, no stemming, categories
 * unsearched. The fix is one shared matcher (site/shared/resource-search.mjs) used by the
 * server search (portal library, recommend and Build pickers) and by the public
 * Resources and Explore pages in the browser.
 *
 * The three searches that already worked are pinned exactly — same results, same
 * order — so the wider net can never quietly change them:
 *   counseling → Mental Health Services (UHS), Psychology Today
 *   tutoring   → Greater University Tutoring Service (GUTS)
 *   gym        → RecWell student gym membership */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed } from "./helpers.mjs";
import { search, projectResource } from "../netlify/lib/domain/resources.mjs";
import { FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { resourceMatches, stemWord, RESOURCE_SYNONYMS } from "../site/shared/resource-search.mjs";

const { tx } = await import("../netlify/lib/db.mjs");

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

const serverNames = async (q, extra = {}) => {
  const r = await tx((t) => search(t, { q, pageSize: 50, ...extra }));
  return { names: r.resources.map((x) => x.name), total: r.total };
};

/* The public pages run the same matcher in the browser over the catalog the API hands
 * them, in catalog order — the projected fixtures are exactly what the API returns. */
const clientNames = (q) => FIXTURE_RESOURCES.map(projectResource).filter((r) => resourceMatches(r, q)).map((r) => r.name);

test("the stem folds the forms of a word together, on both sides alike", () => {
  assert.equal(stemWord("counseling"), "counsel");
  assert.equal(stemWord("counsel"), "counsel");
  assert.equal(stemWord("tutors"), "tutor");
  assert.equal(stemWord("tutoring"), "tutor");
  assert.equal(stemWord("groups"), "group");
  assert.equal(stemWord("therapy"), "therapi");
  assert.equal(stemWord("therapies"), "therapi");
  assert.equal(stemWord("gym"), "gym");
  assert.equal(stemWord("crisis"), stemWord("crisis"));
});

test("the typed-word map is small enough to read at a glance", () => {
  assert.ok(Object.keys(RESOURCE_SYNONYMS).length <= 25, "the map stays curated, not a dictionary");
});

test("the words that returned nothing now answer — server search (library, recommend, Build)", async () => {
  assert.deepEqual((await serverNames("therapy")).names,
    ["Mental Health Services (UHS)", "Psychology Today"]);
  assert.deepEqual((await serverNames("food")).names,
    ["KidsKare: Hourly/Back-Up Child Care"]);   // the seeded catalog's one Food & Essential Needs entry
  assert.deepEqual((await serverNames("dean")).names,
    ["Office of Student Assistance and Support"]);
  assert.deepEqual((await serverNames("talk to someone")).names,
    ["Crisis Text Line", "Let’s Talk (UHS)"]);
  const lonely = await serverNames("loneliness");
  assert.ok(lonely.names.includes("Badger Supports Peer Support Groups"), "peer groups answer loneliness");
  assert.ok(lonely.names.includes("Student Organization Office"), "the involvement office answers loneliness");
});

test("the words that returned nothing now answer — the public pages' matcher", () => {
  assert.deepEqual(clientNames("therapy"), ["Mental Health Services (UHS)", "Psychology Today"]);
  assert.deepEqual(clientNames("food"), ["KidsKare: Hourly/Back-Up Child Care"]);
  assert.deepEqual(clientNames("dean"), ["Office of Student Assistance and Support"]);
  assert.deepEqual(clientNames("talk to someone"), ["Let’s Talk (UHS)", "Crisis Text Line"]);
  assert.ok(clientNames("loneliness").includes("Badger Supports Peer Support Groups"));
});

test("the searches that already worked return the same results in the same order", async () => {
  assert.deepEqual((await serverNames("counseling")).names, ["Mental Health Services (UHS)", "Psychology Today"]);
  assert.deepEqual((await serverNames("tutoring")).names, ["Greater University Tutoring Service (GUTS)"]);
  assert.deepEqual((await serverNames("gym")).names, ["RecWell student gym membership"]);
  assert.deepEqual(clientNames("counseling"), ["Mental Health Services (UHS)", "Psychology Today"]);
  assert.deepEqual(clientNames("tutoring"), ["Greater University Tutoring Service (GUTS)"]);
  assert.deepEqual(clientNames("gym"), ["RecWell student gym membership"]);
});

test("searching by a category's own words finds the category's resources", async () => {
  const r = await serverNames("mental health");
  assert.ok(r.names.includes("Mental Health Services (UHS)"));
  assert.ok(r.names.includes("Tellurian Behavioral Health"));   // in the category, though its text never says the words
  assert.ok(r.names.includes("Let’s Talk (UHS)"));
});

test("paging, totals and the other filters still behave over the wider matching", async () => {
  const page1 = await tx((t) => search(t, { q: "mental health", pageSize: 2, page: 1 }));
  const page2 = await tx((t) => search(t, { q: "mental health", pageSize: 2, page: 2 }));
  assert.equal(page1.total, page2.total);
  assert.ok(page1.total > 2, "the wider net has more than a page of matches to cut");
  assert.equal(page1.resources.length, 2);
  assert.equal(page2.resources.length, 2);
  assert.notDeepEqual(page1.resources.map((r) => r.id), page2.resources.map((r) => r.id));
  const approved = await serverNames("counseling", { approvedOnly: true });
  assert.deepEqual(approved.names, ["Mental Health Services (UHS)", "Psychology Today"]);
  const inCategory = await tx((t) => search(t, { q: "counseling", category: "mental_emotional_health", pageSize: 50 }));
  assert.deepEqual(inCategory.resources.map((r) => r.name), ["Mental Health Services (UHS)", "Psychology Today"]);
  const all = await tx((t) => search(t, { pageSize: 50 }));
  assert.equal(all.total, FIXTURE_RESOURCES.length, "an empty search still lists the whole catalog");
});
