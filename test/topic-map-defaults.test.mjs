/* Match Topics to Resources — checked-by-default (owner direction, 21 November 2026). The map
 * moved to Operations › Settings and gained, per topic/category, whether that category's
 * resources open a coordinator's review already in the package. These tests pin the server
 * half: a save stores the flag and the read returns it; a save naming no defaults keeps the
 * behaviour rows have always had (everything checked by default, as the migration seeds
 * existing rows); a case's suggestions carry the flag from its topics' rows; and the map
 * stays behind resources.map — the move changed where it is edited, not who may edit it.
 * Fictional people and resources only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, setSettingRaw } from "./helpers.mjs";
import { newCase, screenAndClear, caseDetail, RC } from "./flow.mjs";

const SUPPORTER = "morgan.lee@example.org";
let db, rc, supporter;

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("intake.enabled", true);
  rc = await sessionFor(RC);
  supporter = await sessionFor(SUPPORTER);
});
after(async () => { await db.close(); await closeAdmin(); });

test("a save stores which categories are checked by default, and the read returns them", async () => {
  const s = await api("coord.topicMap.save", { topic: "academic-stress", categories: ["academic_learning", "navigation_general"], defaultChecked: ["academic_learning"] }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const m = await api("coord.topicMap", {}, { cookie: rc });
  assert.equal(m.ok, true, JSON.stringify(m));
  const rows = m.map.filter((r) => r.topic_key === "academic-stress");
  assert.deepEqual(rows.map((r) => [r.category, r.checked_by_default]), [["academic_learning", true], ["navigation_general", false]]);
});

test("a save naming no defaults keeps every category checked by default", async () => {
  const s = await api("coord.topicMap.save", { topic: "family", categories: ["navigation_general"] }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const rows = await sql(`SELECT checked_by_default FROM topic_resource_map WHERE topic_key = 'family'`);
  assert.deepEqual(rows.map((r) => r.checked_by_default), [true]);
});

test("rows written without the flag read as checked by default, as existing rows do", async () => {
  await sql(`INSERT INTO topic_resource_map (topic_key, category) VALUES ('identity', 'identity_belonging')`);
  const rows = await sql(`SELECT checked_by_default FROM topic_resource_map WHERE topic_key = 'identity'`);
  assert.equal(rows[0].checked_by_default, true);
});

test("a case's suggestions carry the flag from its topics' rows", async () => {
  const s = await api("coord.topicMap.save", { topic: "academic-stress", categories: ["academic_learning", "mental_emotional_health"], defaultChecked: ["academic_learning"] }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  const { caseId } = await newCase({ email: "fictional.topicmap@wisc.edu" });
  await screenAndClear(caseId, { primary: "academic-stress", secondary: "loneliness-and-isolation" });
  const d = await caseDetail(caseId, rc);
  assert.ok(d.suggestions.length >= 2, JSON.stringify(d.suggestions));
  const byId = new Map(d.suggestions.map((x) => [x.id, x]));
  assert.equal(byId.get("greater-university-tutoring-service").checkedByDefault, true);
  assert.equal(byId.get("mental-health-services").checkedByDefault, false);
});

test("someone without resources.map can neither read nor save the map", async () => {
  const r = await api("coord.topicMap", {}, { cookie: supporter });
  assert.equal(r.ok, false, JSON.stringify(r));
  const s = await api("coord.topicMap.save", { topic: "family", categories: [] }, { cookie: supporter });
  assert.equal(s.ok, false, JSON.stringify(s));
});
