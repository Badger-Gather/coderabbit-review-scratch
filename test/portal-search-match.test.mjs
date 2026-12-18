/* The shared search matcher (site/shared/search-match.mjs) and portal.search ranking with it:
 * word forms, word order, joined words and small typos find their page or person, an exact
 * match outranks a near one, and the look-alike fallback for names reaches nobody the plain
 * search could not — the same capabilities gate it, and a supporter still finds no people.
 * Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { searchScore, rankSearch } from "../site/shared/search-match.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor } from "./helpers.mjs";

const MEMBERSHIP = "morgan.lee@example.org";   // Membership Coordinator: membership.read, applicants.read
const SUPPORTER = "alex.moreno@example.org";    // a Student Supporter: neither

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

test("matcher: the phrase, then every word in any order, then word forms and typos", () => {
  assert.equal(searchScore("settings", "Settings"), 100);
  assert.ok(searchScore("sign in", "Sign-ins · Operations") > 0, "a hyphen is not a different word");
  assert.ok(searchScore("signins", "Sign-ins · Operations") > 0, "joined words spell it");
  assert.ok(searchScore("queue case", "Case Queue") > 0, "word order is free");
  assert.ok(searchScore("sent closed", "Sent & Closed · Case Queue") > 0, "the & is not a word");
  assert.ok(searchScore("announcement", "Announcements") > 0, "singular finds plural");
  assert.ok(searchScore("emails", "Email Templates · Website & Email") > 0, "plural finds singular");
  assert.ok(searchScore("oneill", "Blake O’Neill · #9002") > 0, "an apostrophe is not a letter");
  assert.ok(searchScore("colors", "Colours & Type · Website & Email") > 0, "the other spelling is a typo away");
  assert.ok(searchScore("anouncements", "Announcements") > 0, "a missing letter still finds it");
  assert.ok(searchScore("saftey exit", "Safety Exit destination") > 0, "swapped letters still find it");
  assert.equal(searchScore("safety exit", "Settings · Operations"), -1, "unrelated words do not match");
  assert.equal(searchScore("zanzibar", "Case Queue"), -1);
  assert.equal(searchScore("", "Case Queue"), -1);
  assert.equal(searchScore("sent closed", "Send Practice"), -1, "one word of two is not a match");
  assert.equal(searchScore("0001", "Alex Moreno #9001"), -1, "one digit off is a different reference, not a typo");
  assert.ok(searchScore("emails", "Email Templates · Website & Email") > searchScore("emails", "Website & Email · Operations"),
    "the thing named by the word outranks the thing merely filed under it");
});

test("matcher: rankSearch puts the meant one first and keeps the given order among equals", () => {
  const pages = [{ label: "Mail Queue" }, { label: "Case Queue" }, { label: "Held Mail" }];
  const out = rankSearch("queue case", pages, (p) => p.label);
  assert.equal(out[0].label, "Case Queue");
  const tied = rankSearch("mail", pages, (p) => p.label);
  assert.deepEqual(tied.map((p) => p.label), ["Mail Queue", "Held Mail"], "both hold the phrase; the earlier stays earlier");
  assert.deepEqual(rankSearch("zanzibar", pages, (p) => p.label), []);
});

test("search: a name spelled a letter off, or without its apostrophe, still finds the person", async () => {
  const cookie = await sessionFor(MEMBERSHIP);
  let r = await api("portal.search", { q: "morenoo" }, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.people.some((x) => x.ref === "#9001"), JSON.stringify(r.people), "Alex Moreno, a letter off");
  r = await api("portal.search", { q: "oneill" }, { cookie });
  assert.ok(r.people.some((x) => x.ref === "#9002"), JSON.stringify(r.people), "Blake O’Neill, apostrophe left out");
  r = await api("portal.search", { q: "zanzibar" }, { cookie });
  assert.deepEqual(r.people, [], "nothing like it, nobody offered");
});

test("search: the look-alike fallback opens nothing new — a supporter still finds no people", async () => {
  const r = await api("portal.search", { q: "morenoo" }, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.people, []);
});
