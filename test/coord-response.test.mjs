/* Coordinator-authored responses (gap N3): a Coordinator holding a SPILL can write a
 * response themselves when too few arrive. The response carries no assignment, is
 * recorded as coordinator-authored with its author, and joins the same review and
 * package path as a supporter's response: it holds composing while undecided, and
 * once approved it compiles into the package and the package approves as usual.
 * Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, seed, setSettingRaw, personId, sql } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";
import { submitResponse, approveResponse, requestRevision, markNotUsable, coordinatorEdit, addCoordinatorResponse } from "../netlify/lib/domain/responses.mjs";
import { compose, approve, previewProof, packageView, send } from "../netlify/lib/domain/packages.mjs";
import { caseDetail, coordinatorActions } from "../netlify/actions/coordinator.mjs";

const RC = "jordan.rivera@example.org";
const RC2 = "sam.okafor@example.org";
const ALEX = "alex.moreno@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);
const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me. I don't think he's doing it on purpose but I'm honestly tired of correcting him.`;
const BODY = `Thank you for writing this out so clearly. You should not have to keep proving a basic fact about yourself before you can learn. One thing that helped someone I know was a short, specific email after class: here is the name to use, and here is what happens for me when the other one is used. Specific gave him something to act on.`;
const COORD_BODY = `You do not have to keep correcting him before you can learn. If a short email after class does not change it, the department office can help: you can ask them to note the name you use on the class roster, so it is settled once instead of every lecture.`;

let db, world;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "coord-response-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("coord-response test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const rc2 = await person(RC2);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    async function clearedCase(n) {
      const r = await recordIntake(db, { address: `fictional.spiller.cr${n}@wisc.edu`, message: MSG, isTest: true, now: hoursAgo(30) });
      const caseId = r.caseId;
      let k = await fresh(caseId);
      const s = await saveScreening(db, rc, { caseId, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
      await clearCase(db, rc, { caseId, version: s.version });
      k = await fresh(caseId);
      await setCoordinator(db, rc, { caseId, version: k.version, personId: rc.personId });
      return caseId;
    }
    async function offerTo(caseId, email) {
      const sup = await person(email);
      let k = await fresh(caseId);
      const p = await propose(db, rc, { caseId, version: k.version, personIds: [sup.personId] });
      k = await fresh(caseId);
      await approveDispatch(db, rc, { caseId, version: k.version, assignmentIds: p.created.map((a) => a.id) });
      await flushMail(db);
      const a = (await db.query(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [caseId, sup.personId])).rows[0];
      await accept(db, sup, { assignmentId: a.id, at: hoursAgo(10) });
      return { sup, a };
    }
    // Case 1: one approved supporter response; the coordinator adds their own.
    const main = await clearedCase(1);
    const alex = await offerTo(main, ALEX);
    const alexResp = await submitResponse(db, { assignmentId: alex.a.id, actorId: alex.a.person_id, body: BODY, source: "portal", at: hoursAgo(9) });
    await approveResponse(db, rc, { responseId: alexResp.id });
    // Case 2: a supporter accepted and never wrote — the fallback stands alone.
    const alone = await clearedCase(2);
    await offerTo(alone, CHARLIE);
    // Case 3: cleared, then flagged — no coordinator response may be added.
    const flagged = await clearedCase(3);
    await db.query(`UPDATE cases SET status = 'flagged' WHERE id = $1`, [flagged]);
    // Case 4: still awaiting screening — too early to add one.
    const early = (await recordIntake(db, { address: "fictional.spiller.cr4@wisc.edu", message: MSG, isTest: true, now: hoursAgo(30) })).caseId;
    return { rc, rc2, main, alone, flagged, early, alexResp };
  });
}

before(async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await seed();
  await setSettingRaw("mail.mode", "live");
  const testing = await import("../netlify/lib/testing.mjs");
  const rcId = await personId(RC);
  await tx((t) => testing.setTesting(t, { personId: rcId }, true));
  world = await buildWorld();
});
after(async () => { await db.close(); await closeAdmin(); });

test("the action sits behind the case claim and the review permission", async () => {
  const a = coordinatorActions["coord.response.add"];
  assert.ok(a, "the add action exists");
  assert.equal(a.perm, "case.review");
  assert.equal(a.holds, "case");
});

test("a coordinator response is recorded as coordinator-authored, with its author", async () => {
  const { rc, main } = world;
  const row = await tx((db) => addCoordinatorResponse(db, rc, { caseId: main, body: COORD_BODY }));
  world.coordResp = row;
  assert.equal(row.assignment_id, null);
  assert.equal(row.case_id, main);
  assert.equal(row.source, "coordinator");
  assert.equal(row.submitted_by, rc.personId);
  assert.equal(row.review_status, "pending");
  const detail = await tx((db) => caseDetail(db, main));
  const shown = detail.responses.find((r) => r.id === row.id);
  assert.ok(shown, "the case record lists the response");
  assert.equal(shown.assignmentId, null);
  assert.equal(shown.source, "coordinator");
  assert.equal(shown.submittedBy, "Jordan Rivera");
});

test("a second live coordinator response is refused", async () => {
  const { rc, main } = world;
  let err = null;
  try { await tx((db) => addCoordinatorResponse(db, rc, { caseId: main, body: "Another one." })); } catch (e) { err = e; }
  assert.equal(err && err.code, "response.coordinator_exists");
});

test("compose refuses while the coordinator response has no decision, and names its author", async () => {
  const { main, alexResp, coordResp } = world;
  let err = null;
  try {
    await tx(async (db) => {
      const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [main])).rows[0];
      return compose(db, world.rc, { caseId: main, version: k.version, responseIds: [alexResp.id] });
    });
  } catch (e) { err = e; }
  assert.ok(err, "compose refused");
  assert.equal(err.code, "package.undecided_responses");
  assert.ok(err.extra.detail.includes("Jordan"), `the refusal names the coordinator (got: ${err.extra.detail})`);
  assert.ok(coordResp, "the coordinator response is the one waiting");
});

test("once approved, the coordinator response compiles into the package and the package approves", async () => {
  const { rc, rc2, main, alexResp, coordResp } = world;
  await tx((db) => approveResponse(db, rc2, { responseId: coordResp.id }));
  const pkg = await tx(async (db) => {
    const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [main])).rows[0];
    return compose(db, rc, { caseId: main, version: k.version, responseIds: [alexResp.id, coordResp.id] });
  });
  assert.equal(pkg.status, "draft");
  assert.deepEqual(new Set(pkg.response_ids), new Set([alexResp.id, coordResp.id]));
  const view = await tx((db) => packageView(db, pkg.id));
  const bodies = view.responses.map((r) => r.body);
  assert.ok(bodies.includes(COORD_BODY), "the package carries the coordinator response's text");
  assert.ok(bodies.includes(BODY), "the package still carries the supporter's response");
  await tx(async (db) => {
    const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [main])).rows[0];
    const p = (await db.query(`SELECT * FROM final_packages WHERE id = $1`, [pkg.id])).rows[0];
    await approve(db, rc, { packageId: pkg.id, contentHash: p.content_hash, caseVersion: k.version, previewToken: previewProof(rc, p) });
  });
  const approvedRow = (await sql(`SELECT status FROM final_packages WHERE id = $1`, [pkg.id]))[0];
  assert.equal(approvedRow.status, "approved");
});

test("adding a coordinator response supersedes an approved package", async () => {
  const { rc } = world;
  const built = await tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    const r = await recordIntake(db, { address: "fictional.spiller.cr5@wisc.edu", message: MSG, isTest: true, now: hoursAgo(30) });
    const caseId = r.caseId;
    let k = await fresh(caseId);
    const s = await saveScreening(db, rc, { caseId, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
    await clearCase(db, rc, { caseId, version: s.version });
    k = await fresh(caseId);
    await setCoordinator(db, rc, { caseId, version: k.version, personId: rc.personId });
    const alex = await person(ALEX);
    k = await fresh(caseId);
    const p = await propose(db, rc, { caseId, version: k.version, personIds: [alex.personId] });
    k = await fresh(caseId);
    await approveDispatch(db, rc, { caseId, version: k.version, assignmentIds: p.created.map((a) => a.id) });
    await flushMail(db);
    const a = (await db.query(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [caseId, alex.personId])).rows[0];
    await accept(db, alex, { assignmentId: a.id, at: hoursAgo(10) });
    const resp = await submitResponse(db, { assignmentId: a.id, actorId: a.person_id, body: BODY, source: "portal", at: hoursAgo(9) });
    await approveResponse(db, rc, { responseId: resp.id });
    k = await fresh(caseId);
    const pkg = await compose(db, rc, { caseId, version: k.version, responseIds: [resp.id] });
    k = await fresh(caseId);
    const p2 = (await db.query(`SELECT * FROM final_packages WHERE id = $1`, [pkg.id])).rows[0];
    await approve(db, rc, { packageId: pkg.id, contentHash: p2.content_hash, caseVersion: k.version, previewToken: previewProof(rc, p2) });
    return { caseId, pkgId: pkg.id };
  });
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [built.caseId]))[0].status, "package_approved");
  await tx((db) => addCoordinatorResponse(db, rc, { caseId: built.caseId, body: COORD_BODY }));
  assert.equal((await sql(`SELECT status FROM final_packages WHERE id = $1`, [built.pkgId]))[0].status, "superseded",
    "the standing package is superseded by the addition, so it cannot be sent over an undecided response");
  assert.equal((await sql(`SELECT status FROM cases WHERE id = $1`, [built.caseId]))[0].status, "cleared",
    "the SPILL returns to cleared, to be composed again");
});

test("the fallback stands alone: revision without mail, a correction, then approval and a package", async () => {
  const { rc, rc2, alone } = world;
  const v1 = await tx((db) => addCoordinatorResponse(db, rc, { caseId: alone, body: COORD_BODY }));
  await tx((db) => requestRevision(db, rc2, { responseId: v1.id, feedback: "Say what the SPILLer can do next." }));
  const after = (await sql(`SELECT review_status, review_note FROM responses WHERE id = $1`, [v1.id]))[0];
  assert.equal(after.review_status, "revision_requested");
  assert.equal(after.review_note, "Say what the SPILLer can do next.");
  const mailed = (await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE case_id = $1 AND kind = 'revision_request'`, [alone]))[0].n;
  assert.equal(mailed, 0, "no revision mail is sent for a coordinator response");
  const v2 = await tx((db) => coordinatorEdit(db, rc, { responseId: v1.id, body: `${COORD_BODY} Start with the roster.` }));
  assert.equal(v2.version, 2);
  assert.equal(v2.source, "coordinator");
  assert.equal(v2.review_status, "pending");
  await tx((db) => approveResponse(db, rc2, { responseId: v2.id }));
  const pkg = await tx(async (db) => {
    const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [alone])).rows[0];
    return compose(db, rc, { caseId: alone, version: k.version, responseIds: [v2.id] });
  });
  assert.equal(pkg.status, "draft");
  assert.deepEqual(pkg.response_ids, [v2.id]);
});

test("a response marked not usable frees the case for a fresh coordinator response", async () => {
  const { rc, rc2, alone } = world;
  const rows = await sql(`SELECT id FROM responses WHERE case_id = $1 AND assignment_id IS NULL AND review_status = 'approved'`, [alone]);
  await tx((db) => markNotUsable(db, rc2, { responseId: rows[0].id }));
  const fresh = await tx((db) => addCoordinatorResponse(db, rc, { caseId: alone, body: COORD_BODY }));
  assert.equal(fresh.review_status, "pending");
  assert.ok(fresh.version > 2, "the fresh response continues the version sequence");
});

test("a package carrying a coordinator response sends, and the SPILL closes", async () => {
  const { rc, main } = world;
  const pkgRow = (await sql(`SELECT id FROM final_packages WHERE case_id = $1 AND status = 'approved'`, [main]))[0];
  assert.ok(pkgRow, "the approved package from the earlier test stands");
  await tx(async (db) => {
    const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [main])).rows[0];
    await send(db, rc, { packageId: pkgRow.id, caseVersion: k.version, cancel: [] });
  });
  await tx((db) => flushMail(db));
  const caseAfter = (await sql(`SELECT status FROM cases WHERE id = $1`, [main]))[0];
  assert.equal(caseAfter.status, "closed");
  const pkgAfter = (await sql(`SELECT status FROM final_packages WHERE id = $1`, [pkgRow.id]))[0];
  assert.equal(pkgAfter.status, "sent");
  const alexStatus = (await sql(`SELECT status FROM assignments WHERE case_id = $1`, [main]))[0].status;
  assert.equal(alexStatus, "included", "the supporter's assignment is kept and marked included");
});

test("adding is refused on a flagged SPILL and before the SPILL is cleared", async () => {
  const { rc, flagged, early } = world;
  let e1 = null;
  try { await tx((db) => addCoordinatorResponse(db, rc, { caseId: flagged, body: COORD_BODY })); } catch (e) { e1 = e; }
  assert.equal(e1 && e1.code, "case.flagged");
  let e2 = null;
  try { await tx((db) => addCoordinatorResponse(db, rc, { caseId: early, body: COORD_BODY })); } catch (e) { e2 = e; }
  assert.equal(e2 && e2.code, "case.wrong_state");
});
