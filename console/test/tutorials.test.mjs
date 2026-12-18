/* The console's tutorials (21 November 2026), after the instance portal's
 * Help & Tutorials: the stops live as data in the client (console.js),
 * their words are console text lines, so an admin edits a tutorial's
 * wording in Text like any other line. These tests hold the two halves
 * together: every tutorial the client lists has its title, summary and
 * every stop's heading and body in the text defaults, and every stop
 * names a section the console really has. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEXT_DEFAULTS } from "../lib/text.mjs";

const CLIENT = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "site", "console.js"), "utf8");

function tutorials() {
  const start = CLIENT.indexOf("const TUTORIALS = ");
  assert.ok(start >= 0, "the client carries the TUTORIALS data");
  const open = CLIENT.indexOf("[", start);
  let depth = 0;
  for (let i = open; i < CLIENT.length; i++) {
    if (CLIENT[i] === "[") depth++;
    if (CLIENT[i] === "]" && --depth === 0) return JSON.parse(CLIENT.slice(open, i + 1).replace(/,(\s*[\]}])/g, "$1"));
  }
  throw new Error("TUTORIALS array not closed");
}

function sectionIds() {
  return [...CLIENT.matchAll(/\{ id: "(\w+)", labelKey: "nav\.[\w.]+"/g)].map((m) => m[1]);
}

test("the tutorials section is in the navigation, with its wording", () => {
  assert.ok(sectionIds().includes("tutorials"), "a tutorials section exists");
  assert.equal(TEXT_DEFAULTS["nav.tutorials"], "Tutorials");
  for (const key of ["tutorials.heading", "tutorials.intro", "tutorials.steps", "tutorials.start", "tutorials.position", "tutorials.back", "tutorials.next", "tutorials.done", "tutorials.end"]) {
    assert.ok(TEXT_DEFAULTS[key], `${key} has a default`);
  }
});

test("every section's navigation label is a text line", () => {
  for (const m of CLIENT.matchAll(/\{ id: "\w+", labelKey: "(nav\.[\w.]+)"/g)) {
    assert.ok(TEXT_DEFAULTS[m[1]], `${m[1]} has a default`);
  }
});

test("one tutorial per console job, each with all its words", () => {
  const list = tutorials();
  assert.deepEqual(list.map((x) => x.id), ["signin", "register", "health", "shares", "disables", "releases", "backups", "pack", "admins", "text"]);
  const sections = sectionIds();
  for (const tut of list) {
    assert.ok(TEXT_DEFAULTS[`tut.${tut.id}.title`], `${tut.id} title`);
    assert.ok(TEXT_DEFAULTS[`tut.${tut.id}.summary`], `${tut.id} summary`);
    assert.ok(tut.stops.length >= 3, `${tut.id} has at least three stops`);
    const seen = new Set();
    for (const stop of tut.stops) {
      assert.ok(sections.includes(stop.section), `${tut.id}.${stop.key} names a real section (${stop.section})`);
      assert.ok(!seen.has(stop.key), `${tut.id}.${stop.key} is not repeated`);
      seen.add(stop.key);
      assert.ok(TEXT_DEFAULTS[`tut.${tut.id}.${stop.key}.heading`], `${tut.id}.${stop.key} heading`);
      assert.ok(TEXT_DEFAULTS[`tut.${tut.id}.${stop.key}.body`], `${tut.id}.${stop.key} body`);
    }
  }
});
