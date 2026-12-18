/* A coordinator response sent back for revision (audit stage 08, HIGH 2): the response
 * has no supporter to resubmit it, so the ways on are the ones addCoordinatorResponse
 * names — correct it (coordinatorEdit) or mark it not usable (markNotUsable). Before
 * the fix, markNotUsable refused the state and the portal offered no buttons for it,
 * so the response sat in revision_requested forever. These tests pin the ways forward
 * at the domain level, and pin that a supporter's response in the same state is
 * unchanged: mid-revision with its supporter, it still cannot be marked not usable.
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

const RC = "jordan.rivera@example.org";
const RC2 = "sam.okafor@example.org";
const ALEX = "alex.moreno@example.org";
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);
const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me. I don't think he's doing it on purpose but I'm honestly tired of correcting him.`;
const BODY = `Thank you for writing this out so clearly. You should not have to keep proving a basic fact about yourself before you can learn. One thing that helped someone I know was a short, specific email after class: here is the name to use, and here is what happens for me when the other one is used. Specific gave him something to act on.`;
const COORD_BODY = `You do not have to keep correcting him before you can learn. If a short email after class does not change it, the department office can help: you can ask them to note the name you use on the class roster, so it is settled once instead of every lecture.`;

let db, world;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "coord-response-revision-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("coord-response-revision test: mail did not settle");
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
    // Case A: a coordinator response sent back for revision — the correction path.
    const caseA = await clearedCase(11);
    const respA = await addCoordinatorResponse(db, rc, { caseId: caseA, body: COORD_BODY });
    await requestRevision(db, rc2, { responseId: respA.id, feedback: "Say what the SPILLer can do next." });
    // Case B: the same state — the mark-not-usable path.
    const caseB = await clearedCase(12);
    const respB = await addCoordinatorResponse(db, rc, { caseId: caseB, body: COORD_BODY });
    await requestRevision(db, rc2, { responseId: respB.id, feedback: "Say what the SPILLer can do next." });
    // Case C: a supporter's response sent back for revision — the guard case.
    const caseC = await clearedCase(13);
    const alex = await offerTo(caseC, ALEX);
    const respC = await submitResponse(db, { assignmentId: alex.a.id, actorId: alex.a.person_id, body: BODY, source: "portal", at: hoursAgo(9) });
    await requestRevision(db, rc, { responseId: respC.id, feedback: "Say what the SPILLer can do next." });
    return { rc, rc2, caseA, respA, caseB, respB, caseC, respC };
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

const statusOf = async (id) => (await sql(`SELECT review_status FROM responses WHERE id = $1`, [id]))[0].review_status;

test("from revision_requested, a coordinator response is corrected, not approved or sent back again", async () => {
  const { rc, rc2, caseA, respA } = world;
  assert.equal(await statusOf(respA.id), "revision_requested");
  await assert.rejects(tx((db) => approveResponse(db, rc2, { responseId: respA.id })),
    (e) => e.code === "assignment.wrong_state", "the sent-back text is not approved as it stands");
  await assert.rejects(tx((db) => requestRevision(db, rc2, { responseId: respA.id, feedback: "Again." })),
    (e) => e.code === "assignment.wrong_state", "it is already sent back");
  await assert.rejects(tx((db) => addCoordinatorResponse(db, rc, { caseId: caseA, body: COORD_BODY })),
    (e) => e.code === "response.coordinator_exists", "no second coordinator response alongside it");
  const v2 = await tx((db) => coordinatorEdit(db, rc, { responseId: respA.id, body: `${COORD_BODY} Start with the roster.` }));
  assert.equal(v2.review_status, "pending", "the correction goes back to review");
  await tx((db) => approveResponse(db, rc2, { responseId: v2.id }));
  assert.equal(await statusOf(v2.id), "approved");
});

test("a coordinator response sent back for revision can be marked not usable, freeing the case", async () => {
  const { rc, rc2, caseB, respB } = world;
  assert.equal(await statusOf(respB.id), "revision_requested");
  await tx((db) => markNotUsable(db, rc2, { responseId: respB.id }));
  assert.equal(await statusOf(respB.id), "not_usable");
  const fresh = await tx((db) => addCoordinatorResponse(db, rc, { caseId: caseB, body: COORD_BODY }));
  assert.equal(fresh.review_status, "pending", "a fresh coordinator response can be written");
});

test("a supporter's response sent back for revision still cannot be marked not usable", async () => {
  const { rc, respC } = world;
  assert.equal(await statusOf(respC.id), "revision_requested");
  await assert.rejects(tx((db) => markNotUsable(db, rc, { responseId: respC.id })),
    (e) => e.code === "assignment.wrong_state", "the supporter is mid-revision; the state is theirs to move");
  assert.equal(await statusOf(respC.id), "revision_requested", "the refusal changed nothing");
});
