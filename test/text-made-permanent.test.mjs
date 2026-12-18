/* The published website text made the shipped text (ops/make-permanent.mjs, migration 027): every value the migration
 * clears is its file's default word for word, so clearing it changes nothing anyone reads; a value published since,
 * that differs, stays; a second run does nothing. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { freshDatabase, closeAdmin, loadApp, seed, sql } from "./helpers.mjs";

const SQL = fs.readFileSync(new URL("../netlify/database/migrations/027_text_made_permanent/migration.sql", import.meta.url), "utf8");
const BAKED = JSON.parse(/\$baked\$(.*)\$baked\$/s.exec(SQL)[1]);

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

test("every value the migration clears is the shipped default, so nobody sees a word change", async () => {
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  // Keys no screen shows any more (each named, so a typo can't hide here): clearing them changes nothing anyone reads.
  // coord.practice.queueEmpty: Practice › Review says "No Practice SPILLs to Review" instead (the owner, 19 October 2026).
  // applicants.decide.note: the decision dialog's "Note for the team" field was removed with the why-recording
  // prompts (the owner, 14 November 2026); decisions no longer record a note.
  const RETIRED = new Set(["coord.practice.queueEmpty", "applicants.decide.note",
    // The helper-text cuts (the owner's ruling, 22 November 2026) removed these lines and the screens
    // that showed them: the membership and editor home lines, the leadership-review and replies list
    // lines, and the account page's password line.
    "member.help", "editor.help", "lead.list.help", "coord.triage.help",
    "portal.master.password.body",
    // The case page crisis banner: the owner directed its removal (25 November 2026); the banner
    // and the line it showed are gone.
    "coord.screen.urgentHelp",
    // The Overview header's pills (the owner's Preview G, 25 November 2026) replaced the case
    // header's "No Coordinator Assigned" line: the key and its one use went away in that build.
    "coord.case.nobody",
    // The short date form (25 November 2026) replaced the mail queue's "Accepted:" column line
    // with ops.queue.sentAt ("Sent {{when}}"); the old column key went away in that build.
    "ops.queue.col.sent"]);
  for (const k of RETIRED) assert.ok(k in BAKED && !FIELD_BY_KEY[k], `${k} is baked and retired`);
  // Keys the owner has reworded since (each named too): clearing the baked value shows the newer line, as intended.
  // panel.policy.effective: the owner replaced the policies on 24 October 2026 ("Amend these terms"), so it says Version 2.0.
  // The text fixes of 24 October 2026 (the owner's round of stray spaces, Title Case, typos, the dash fields made blank,
  // the plural "responses" and the policy slips) reworded these again.
  const REWORDED = new Set(["panel.policy.effective", "panel.about.alumni",
    "lead.urgent", "lead.soc.help", "response.intro", "testing.banner", "home.break.body", "panel.ai.points",
    "home.form.closed", "coord.claim.first", "home.process.steps", "home.crisis.heading",
    "home.process.safety", "member.col.intranet", "portal.updates.note", "apply.closed.heading", "applicants.state.auto",
    "panel.resources.intro", "portal.people.journey", "portal.tour.help.body", "applicants.emptyFilter",
    "panel.testimonials.all", "home.form.message.label", "portal.today.helloPlain",
    "panel.testimonials.intro", "panel.testimonials.share", "portal.tour.updates.body", "response.oneTime.heading",
    // The helper-text cuts (22 November 2026) shortened the testing-mode people line.
    "testing.people.help",
    "panel.confidential.points", "response.feedback.notLinked", "response.feedback.notMonitored",
    // The helper-text cuts (docs/HELPER-TEXT-CUT-PROPOSAL.md, rows 8 and 20) shortened this one.
    "member.activate.help",
    // The Mail Transport alert's never-checked-in line shipped as an error placeholder
    // ("Error: Main Transport Status Error."); it now says what is wrong (13 November 2026).
    "portal.alert.mail.transport.never",
    // The vocabulary pass (15 November 2026) renamed the queue's unassigned label:
    // "Not Assigned" became "No Coordinator Assigned".
    "coord.queue.nobody",
    // The owner's revised wording (22 November 2026) reworded the account profile line.
    "portal.home.profile.body",
    // The tutorials redraw (the owner's approval, 23 November 2026) restored three Show Me Around stop
    // bodies the helper-text cuts of 22 November 2026 had removed, reversing that part of the cut.
    "portal.tour.today.body", "portal.tour.places.body", "portal.tour.pencil.body",
    // The Today view labels (the owner's ruling, 24 November 2026): "Pending" became "To Do" and
    // "Hold" became "Waiting"; "Completed" stayed.
    "portal.today.filter.action", "portal.today.filter.waiting",
    // The Assign rename (the owner's ruling, 25 November 2026): "Hand Off" became "Assign".
    "coord.case.handoff",
    // The expand button's state word (25 November 2026): the button reads "Collapse" while pressed,
    // where the baked value is the unpressed word "Expand".
    "portal.steps.oneAtATime",
    // The Development Mode rename (the owner's ruling, carried out 28 November 2026): "Test mode"
    // became "Development Mode" across the portal, so the baked "Testing Mode - Email
    // Restrictions On" now reads "Development Mode - Email Restrictions On".
    "portal.testmode",
    // The apply-without-sessions build (98049eec, set 7, 6 December 2026): applying without
    // choosing a session became possible, so the no-sessions line invites the application and
    // promises an email when a session opens, where the baked line pointed at the hiring inbox.
    "apply.noSessions",
    // The Consistency set (5ac59bca, 3 December 2026) reworded two more: the tour's later
    // button "Clear" became "Dismiss", and the triage heading "Mail Errors" became "Exceptions".
    "portal.tour.later", "coord.triage.exceptionsHeading"]);
  for (const k of REWORDED) assert.ok(k in BAKED && FIELD_BY_KEY[k] && !isDeepStrictEqual(FIELD_BY_KEY[k].default, BAKED[k]), `${k} is baked and reworded`);
  const keys = Object.keys(BAKED).filter((k) => !RETIRED.has(k) && !REWORDED.has(k));
  assert.ok(keys.length > 100);
  for (const k of keys) {
    assert.ok(FIELD_BY_KEY[k], `${k} is a registry key`);
    assert.ok(isDeepStrictEqual(FIELD_BY_KEY[k].default, BAKED[k]), k);
  }
});

async function publishSite(data) {
  const v = ((await sql(`SELECT COALESCE(MAX(version), 0)::int AS v FROM content_versions WHERE scope = 'site'`))[0].v) + 1;
  await sql(`INSERT INTO content_versions (scope, version, data, source) VALUES ('site', $1, $2, 'publish')`, [v, JSON.stringify(data)]);
  await sql(`INSERT INTO content_heads (scope, version) VALUES ('site', $1) ON CONFLICT (scope) DO UPDATE SET version = $1`, [v]);
  return v;
}
const head = async () => (await sql(`SELECT h.version, v.data, v.based_on, v.note FROM content_heads h JOIN content_versions v ON v.scope = h.scope AND v.version = h.version WHERE h.scope = 'site'`))[0];

test("the migration publishes the website text without what now matches its file; other edits stay; once", async () => {
  const [k1, k2] = Object.keys(BAKED).filter((k) => typeof BAKED[k] === "string");
  const list = Object.keys(BAKED).find((k) => Array.isArray(BAKED[k]));
  // The list as JSONB keeps it, whatever order its objects' keys come in.
  const reordered = BAKED[list].map((o) => Object.fromEntries(Object.entries(o).reverse()));
  const v = await publishSite({ [k1]: BAKED[k1], [k2]: "A fictional edit published after the copy was made.", [list]: reordered, "home.form.heading": "Write It Here" });
  await sql(SQL);
  const now = await head();
  assert.equal(now.version, v + 1, "a new version, so Rollback keeps the old one");
  assert.equal(now.based_on, v);
  assert.match(now.note, /027_text_made_permanent/);
  assert.deepEqual(now.data, { [k2]: "A fictional edit published after the copy was made.", "home.form.heading": "Write It Here" });
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM content_versions WHERE scope = 'site' AND version = $1`, [v]))[0].n, 1, "the old version is kept");

  await sql(SQL);
  assert.equal((await head()).version, v + 1, "nothing matches the second time, so nothing is published");

  // The public bundle serves what is left; the page reads the shipped default for the rest.
  const { publishedBundle } = await import("../netlify/lib/content.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  const b = await tx((d) => publishedBundle(d));
  assert.equal(b.siteVersion, v + 1);
  assert.ok(!(k1 in b.content) && !(list in b.content));
});
