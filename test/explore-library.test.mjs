/* EXPLORE-E — the shared library beside the response editor. The acceptance checks from SPILL's queue:
 * 1) the panel's only network call is the resources search, and it carries no case id or SPILL text;
 * 2) a link enters the draft only by the explicit Insert Link action, and inserting never replaces
 *    unsent text; 3) an entry whose approval status is not approved never reaches the panel;
 * 4) the panel is behind the same capability as the rest of the catalog, so only the roles that
 *    write responses can use it; 5) the shared-library fields Connect sends (EXPLORE-X: source,
 *    publisher, official link, referral, review state) survive the sync and reach the search the
 *    panel reads — and a stale or missing catalog pauses the panel without touching the editor. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, sql } from "./helpers.mjs";
import { projectResource, applyExport, search, freshness } from "../netlify/lib/domain/resources.mjs";

const { tx } = await import("../netlify/lib/db.mjs");

const SUPPORTER = "alex.moreno@example.org";   // writes responses; holds resources.browse

const KB_ENTRY = {
  id: "kb-letting-go", name: "Letting Go of Guilt", summary: "A KnowledgeBase article.",
  referral: "For someone blaming themselves for a friend's hard week, this article is a gentle place to start.",
  source: "knowledge-base", publisher: "Badger Supports KnowledgeBase",
  officialUrl: "https://example.org/kb/letting-go", externalId: "KB-104",
  reviewedAt: "2026-11-01", reviewedByRole: "Wellness & Support", approvalStatus: "approved",
  categories: ["coping"], primaryCategory: "coping",
};
const UNAPPROVED = { id: "kb-still-in-review", name: "Still In Review", approvalStatus: "pending", categories: [] };
const PLAIN = { id: "osas", name: "Office of Student Assistance and Support", categories: [] };

let db;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

test("the projection carries the shared-library fields Connect sends, and only those", () => {
  const full = projectResource(KB_ENTRY);
  for (const k of ["source", "publisher", "officialUrl", "externalId", "reviewedAt", "reviewedByRole", "approvalStatus", "referral"])
    assert.equal(full[k], KB_ENTRY[k], k);
  const plain = projectResource(PLAIN);
  for (const k of ["source", "publisher", "officialUrl", "externalId", "reviewedAt", "reviewedByRole", "approvalStatus", "referral"])
    assert.ok(!(k in plain), `${k} stays absent when Connect sends nothing, so stored revisions do not churn`);
  const nulled = projectResource({ ...KB_ENTRY, source: null, referral: "" });
  assert.ok(!("source" in nulled) && !("referral" in nulled), "null and empty values are not stored");
});

test("the sync stores the export the panel reads", async () => {
  const res = await tx((t) => applyExport(t, {
    schema: 1, catalogVersion: "explore-e-fixture", sourceUpdatedAt: "2026-11-12T00:00:00Z",
    publication: { version: 1, count: 3 }, resources: [KB_ENTRY, UNAPPROVED, PLAIN],
  }));
  assert.equal(res.count, 3);
});

test("the panel's search hides an entry whose approval status is not approved; other searches are unchanged", async () => {
  const panel = await tx((t) => search(t, { approvedOnly: true, pageSize: 50 }));
  assert.deepEqual(panel.resources.map((r) => r.id).sort(), ["kb-letting-go", "osas"]);
  const all = await tx((t) => search(t, { pageSize: 50 }));
  assert.equal(all.total, 3, "the recommend picker and the public page keep seeing the whole published catalog");
  const entry = panel.resources.find((r) => r.id === "kb-letting-go");
  assert.equal(entry.source, "knowledge-base");
  assert.equal(entry.publisher, "Badger Supports KnowledgeBase");
  assert.equal(entry.officialUrl, "https://example.org/kb/letting-go");
  assert.equal(entry.reviewedByRole, "Wellness & Support");
  assert.equal(entry.approvalStatus, "approved");
});

test("the panel's search finds an entry by the words of its referral guidance", async () => {
  const r = await tx((t) => search(t, { q: "blaming themselves", approvedOnly: true }));
  assert.deepEqual(r.resources.map((x) => x.id), ["kb-letting-go"]);
});

test("the search the panel calls is staff-only, and a response writer can use it", async () => {
  const anon = await api("resources.search", { q: "", approvedOnly: true }, {});
  assert.ok(!anon.ok, "signed out is refused");
  const allowed = await api("resources.search", { q: "", approvedOnly: true }, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(allowed.ok, true);
  assert.deepEqual(allowed.resources.map((r) => r.id).sort(), ["kb-letting-go", "osas"], "end to end, the unapproved fixture stays hidden");
});

test("a stale catalog pauses the panel and nothing else", async () => {
  await sql(`UPDATE resource_snapshots SET fetched_at = NOW() - INTERVAL '30 days' WHERE is_current`);
  try {
    const f = await tx((t) => freshness(t));
    assert.equal(f.status, "stale");
    assert.equal(f.usable, false, "past resources.max_age_days the detail payloads report the panel unusable, so it shows its paused note");
    const r = await tx((t) => search(t, { approvedOnly: true }));
    assert.equal(r.total, 2, "the data path still answers; only the panel pauses, and the editor is untouched");
  } finally {
    await sql(`UPDATE resource_snapshots SET fetched_at = NOW() WHERE is_current`);
  }
});

test("the panel sends nothing about the SPILL, and a link enters the draft only by its button", async () => {
  const src = await readFile(new URL("../site/assets/js/portal/supporter.js", import.meta.url), "utf8");
  const panel = src.slice(src.indexOf("function librarySection"), src.indexOf("/* ---------------- one assignment"));
  const callAt = panel.indexOf('call("resources.search"');
  assert.ok(callAt > -1, "the panel reads the catalog through resources.search");
  const callText = panel.slice(callAt, panel.indexOf(");", callAt));
  assert.match(callText, /approvedOnly: true/);
  assert.doesNotMatch(callText, /assignment|spillId|recordId|caseId|message|body/, "no case identifier or SPILL text rides along");
  assert.match(panel, /addEventListener\("click", \(\) => insertLink\(url\)\)/, "insertion hangs off the explicit button");
  assert.equal(panel.match(/textarea\.value =/g).length, 1, "the draft is written in exactly one place: the insert");
  assert.match(panel, /textarea\.value\.slice\(end\)/, "text after the cursor is kept, not replaced");
  // Placement is the role boundary: the panel is built only while writing is open, in both flows,
  // and the stepper renders it only inside the Write step, beside the editor.
  assert.equal(src.match(/OPEN_FOR_WRITING\.includes\(a\.status\)\n\s+\? librarySection/g).length, 2, "both detail flows gate the panel on writing being open");
  const steps = src.slice(src.indexOf("function taskSteps"), src.indexOf("/* Questions for the coordinators"));
  assert.match(steps, /id: "write"[\s\S]*?library \? h\("div", \{ class: "split" \}/, "the panel renders only in the Write step");
});
