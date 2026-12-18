/* One-time migration: dry runs change nothing; counters only move forward; supporters link to
 * intranet-synced people, keep their SSIDs and legacy response counts, and are never overwritten. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, sql, service, SERVICE, setTestEnv } from "./helpers.mjs";

const MIG = { id: "migration-test", secret: crypto.randomBytes(32).toString("hex"), scopes: ["migration:import"] };
let db;
before(async () => {
  db = await freshDatabase();
  const keys = JSON.parse(process.env.SPILL_SERVICE_KEYS);
  keys[MIG.id] = { secret: MIG.secret, scopes: MIG.scopes };
  process.env.SPILL_SERVICE_KEYS = JSON.stringify(keys);
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await loadApp(); await seed();
});
after(async () => { await db.close(); await closeAdmin(); });

test("only the migration scope may call it", async () => {
  assert.equal((await service("migration.setSequences", { nextSpill: 50 }, SERVICE.sync)).status, 401);
});

test("sequences: dry run changes nothing, apply only moves forward", async () => {
  const dry = await service("migration.setSequences", { spillFormat: "SPILL-{0000}", nextSpill: 143, nextSsid: 1077 }, MIG);
  assert.equal(dry.ok, true, JSON.stringify(dry));
  assert.equal((await sql(`SELECT next_value FROM id_sequences WHERE name = 'spill'`))[0].next_value, "1");
  await service("migration.setSequences", { nextSpill: 143, nextSsid: 1077, dryRun: false }, MIG);
  await service("migration.setSequences", { nextSpill: 20, dryRun: false }, MIG);
  const seq = Object.fromEntries((await sql(`SELECT name, next_value FROM id_sequences`)).map((r) => [r.name, Number(r.next_value)]));
  assert.equal(seq.spill, 143);
  assert.equal(seq.ssid, 1077);
  assert.equal((await service("migration.setSequences", { spillFormat: "no-placeholder" }, MIG)).code, "request.invalid");
});

test("supporters: linked by intranet address, SSIDs kept, legacy counts used in ranking, nothing overwritten", async () => {
  const rows = [
    { ssid: "#1042", email: "harper.quinn@example.org", originalStartDate: "2025-02-01T15:00:00Z", recordStatus: "Active", year: { annualStatus: "Active", availability: "Available", participation: "Returning", responsesThisYear: 7, lastResponseAt: new Date(Date.now() - 10 * 86400000).toISOString() } },
    { ssid: "#1043", email: "nobody.on.intranet@example.org", year: { annualStatus: "Active" } },
    { ssid: "#9001", email: "indigo.reyes@example.org", year: { annualStatus: "Active" } },   // #9001 already belongs to Alex
    { ssid: "bad", email: "x@example.org" },
  ];
  const dry = await service("migration.importSupporters", { rows }, MIG);
  assert.equal(dry.ok, true, JSON.stringify(dry));
  assert.equal(dry.imported, 1);
  assert.equal(dry.unmatched.length, 1);
  assert.equal(dry.conflicts.length, 1);
  assert.equal(dry.invalid.length, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM supporters WHERE ssid = '#1042'`))[0].n, 0, "dry run wrote nothing");
  const applied = await service("migration.importSupporters", { rows, dryRun: false }, MIG);
  assert.equal(applied.imported, 1);
  const sup = await sql(`SELECT s.ssid, sy.annual_status, sy.legacy_responses FROM supporters s JOIN supporter_years sy ON sy.person_id = s.person_id JOIN people p ON p.id = s.person_id WHERE p.email = 'harper.quinn@example.org'`);
  assert.deepEqual(sup.map((r) => [r.ssid, r.annual_status, r.legacy_responses]), [["#1042", "Active", 7]]);
  const again = await service("migration.importSupporters", { rows: rows.slice(0, 1), dryRun: false }, MIG);
  assert.equal(again.alreadyImported, 1);
  assert.equal(again.imported, 0);
  // Matching also needs the intranet's SPILL Student Supporter role (the intranet owns roles).
  await sql(`UPDATE people SET intranet_roles = ARRAY['SPILL Student Supporter'] WHERE email = 'harper.quinn@example.org'`);
  // And, since the matching gate (17 November 2026), both forms' information on file: a migrated
  // supporter who had completed them carries a Coverage & Comfort row and a filed Resource
  // Experience response, so file both for Harper before asking who is eligible.
  const harperId = (await sql(`SELECT id FROM people WHERE email = 'harper.quinn@example.org'`))[0].id;
  await sql(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES ($1, 'adjusting-to-college', 1, 'Somewhat Comfortable', NOW(), 'migration-test') ON CONFLICT DO NOTHING`, [harperId]);
  await sql(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, person_id, email, answers, is_test, submitted_at) VALUES ('F-MIGRATION-HARPER', 'resource_form', 1, (SELECT label FROM program_years WHERE is_current), $1, 'harper.quinn@example.org', '{"sessions": "Library study rooms, weekly"}', FALSE, NOW()) ON CONFLICT (response_ref) DO NOTHING`, [harperId]);
  const { tx } = await import("../netlify/lib/db.mjs");
  const { eligibleSupporters } = await import("../netlify/lib/domain/assignments.mjs");
  const list = await tx((t) => eligibleSupporters(t, { caseId: null, primaryTopic: "adjusting-to-college", secondaryTopic: null, ignoreTopicMinimum: true }));
  const harper = list.find((x) => x.email === "harper.quinn@example.org");
  assert.equal(harper.responsesThisYear, 7, "legacy responses count toward fairness ranking");
  assert.ok(harper.daysSinceResponse < 31);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM legacy_imports`))[0].n >= 3, true);
  assert.equal(JSON.stringify(await sql(`SELECT summary FROM legacy_imports`)).includes("@"), false, "import log holds counts, not addresses");
});
