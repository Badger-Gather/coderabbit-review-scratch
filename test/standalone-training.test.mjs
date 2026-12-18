/* Standalone training (multi-campus Phase 2, W5): the campus's own sessions, exported
 * in Connect's shape so the homepage snapshot machinery is unchanged, and attendance
 * recorded as readiness evidence — the training requirement reads it, and recording
 * twice records once. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql, api, loadApp, sessionFor } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

let db1, tx, local, provider, training, readiness;
const COORD = { personId: null };

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ tx } = await import("../netlify/lib/db.mjs"));
  local = await import("../netlify/lib/domain/local-training.mjs");
  provider = await import("../netlify/lib/providers/standalone-training.mjs");
  training = await import("../netlify/lib/domain/training.mjs");
  readiness = await import("../netlify/lib/domain/readiness.mjs");
  await loadApp();
  const rows = await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:coord@example.edu', 'coord@example.edu', '{}', 'Coord', 'Coord', '', TRUE,
                     ARRAY['SPILL Membership Coordinator'], FALSE, '', TRUE, 'local'),
                    ('local:trainee@example.edu', 'trainee@example.edu', '{}', 'Trainee', 'Trainee', '', TRUE,
                     ARRAY[]::text[], FALSE, '', TRUE, 'local') RETURNING id, email`);
  COORD.personId = rows.find((r) => r.email === "coord@example.edu").id;
  // A program year that contains today, and training as the one new-supporter requirement.
  const now = new Date();
  await sql(`INSERT INTO program_years (label, starts_at) VALUES ($1, $2)`, [`${now.getUTCFullYear()}`, new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1)).toISOString()]);
  const { setSetting } = await import("../netlify/lib/settings.mjs");
  await tx((db) => setSetting(db, "membership.new_requirements", { training: true }));
});
after(async () => { await db1.close(); await closeAdmin(); });

test("sessions export in the contract shape and reach the homepage snapshot", async () => {
  const soon = new Date(Date.now() + 7 * 86400000);
  const date = soon.toISOString().slice(0, 10);
  const made = await tx((db) => local.createSession(db, COORD, { name: "New Supporter Training", date, start: "17:30", end: "19:00",
    location: "Room 12", whoFor: "New supporters", signupUrl: "https://example.edu/signup" }));
  assert.ok(made.session.id.startsWith("trn-"));
  const out = await tx((db) => provider.trainingEvents(db, null));
  assert.equal(out.schema, 1);
  assert.equal(out.tz, "America/Chicago");
  assert.equal(out.events.length, 1);
  assert.equal(out.events[0].name, "New Supporter Training");
  const again = await tx((db) => provider.trainingEvents(db, out.version));
  assert.equal(again.unchanged, true);
  await tx((db) => training.syncTraining(db));
  const upcoming = await tx((db) => training.upcomingTraining(db));
  assert.equal(upcoming.events.length, 1);
  assert.equal(upcoming.events[0].signupUrl, "https://example.edu/signup");
  await assert.rejects(() => tx((db) => local.createSession(db, COORD, { name: "Bad", date, signupUrl: "http://example.edu/x" })),
    (e) => e.code === "training.url");
});

test("attendance is readiness evidence: the training requirement reads it, once", async () => {
  const trainee = (await sql(`SELECT id FROM people WHERE email = 'trainee@example.edu'`))[0];
  const sessions = await tx((db) => local.listSessions(db));
  const sessionId = sessions.sessions[0].id;
  const beforeState = await tx((db) => readiness.readinessFor(db, trainee.id));
  assert.equal(beforeState.requirements.training.required, true);
  assert.equal(beforeState.requirements.training.done, false);
  const first = await tx((db) => local.recordAttendance(db, COORD, { sessionId, personId: trainee.id }));
  assert.equal(first.recorded, "applied");
  const second = await tx((db) => local.recordAttendance(db, COORD, { sessionId, personId: trainee.id }));
  assert.equal(second.recorded, "duplicate");
  const afterState = await tx((db) => readiness.readinessFor(db, trainee.id));
  assert.equal(afterState.requirements.training.done, true);
  assert.equal(afterState.readyForPractice, true);
});

test("the actions answer through the router for Membership", async () => {
  const cookie = await sessionFor("coord@example.edu");
  const soon = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const made = await api("training.local.create", { name: "Refresher", date: soon, start: "12:00", end: "13:00" }, { cookie });
  assert.equal(made.ok, true, JSON.stringify(made));
  const list = await api("training.local.list", {}, { cookie });
  assert.ok(list.sessions.some((s) => s.id === made.session.id));
  const removed = await api("training.local.remove", { id: made.session.id }, { cookie });
  assert.equal(removed.ok, true, JSON.stringify(removed));
});
