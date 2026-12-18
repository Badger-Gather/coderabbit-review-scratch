/* The Review Responses step is done only when every submitted response has a decision
 * (the owner, 25 November 2026): approving one of two submitted responses used to flip the
 * derived stage to ready_to_compile, so the stepper marked Review Responses done and the
 * view moved to Build Response while the second response still waited. caseStage now holds
 * the case at awaiting_review until no submitted response is left undecided. A response
 * still out with a supporter (accepted, nothing submitted) never holds the stage, and a
 * single-response case still completes the step on its one approval. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, seed, setSettingRaw, personId } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator, caseStage } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";
import { submitResponse, approveResponse, requestRevision, markNotUsable } from "../netlify/lib/domain/responses.mjs";

const RC = "jordan.rivera@example.org";
const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);
const MSG = `I started going by a different name sophomore year. Most of my professors have been really good about it. One of my professors this semester keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture so every time it happens I feel like everyone is looking at me. I don't think he's doing it on purpose but I'm honestly tired of correcting him.`;
const BODY = `Thank you for writing this out so clearly. You should not have to keep proving a basic fact about yourself before you can learn. One thing that helped someone I know was a short, specific email after class: here is the name to use, and here is what happens for me when the other one is used. Specific gave him something to act on.`;

let db, world;

async function flushMail(db) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "review-step-stage-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("review-step-stage test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    async function makeCase(n, writers) {
      const r = await recordIntake(db, { address: `fictional.spiller.rs${n}@wisc.edu`, message: MSG, isTest: true, now: hoursAgo(30) });
      const caseId = r.caseId;
      let k = await fresh(caseId);
      const s = await saveScreening(db, rc, { caseId, version: k.version, urgency: "Non-Urgent", primaryTopic: "adjusting-to-college", secondaryTopic: "identity", screenedText: MSG, reviewed: true });
      await clearCase(db, rc, { caseId, version: s.version });
      k = await fresh(caseId);
      await setCoordinator(db, rc, { caseId, version: k.version, personId: rc.personId });
      const ids = [];
      for (const w of writers) ids.push((await person(w.email)).personId);
      k = await fresh(caseId);
      const p = await propose(db, rc, { caseId, version: k.version, personIds: ids });
      k = await fresh(caseId);
      await approveDispatch(db, rc, { caseId, version: k.version, assignmentIds: p.created.map((a) => a.id) });
      await flushMail(db);
      const resps = {};
      for (const w of writers) {
        const sup = await person(w.email);
        const a = (await db.query(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [caseId, sup.personId])).rows[0];
        await accept(db, sup, { assignmentId: a.id, at: hoursAgo(10) });
        if (w.body) {
          resps[w.email] = await submitResponse(db, { assignmentId: a.id, actorId: a.person_id, body: w.body, source: "portal", at: hoursAgo(9) });
          if (w.decision === "approve") await approveResponse(db, rc, { responseId: resps[w.email].id });
        }
      }
      return { caseId, resps };
    }
    return {
      rc,
      twoApprove: await makeCase(1, [{ email: ALEX, body: BODY }, { email: BLAKE, body: BODY }]),
      twoRevise: await makeCase(2, [{ email: ALEX, body: BODY }, { email: BLAKE, body: BODY }]),
      twoUnusable: await makeCase(3, [{ email: ALEX, body: BODY }, { email: BLAKE, body: BODY }]),
      single: await makeCase(4, [{ email: ALEX, body: BODY }]),
      stillWriting: await makeCase(5, [{ email: ALEX, body: BODY, decision: "approve" }, { email: CHARLIE, body: null }]),
    };
  });
}

const stageOf = async (caseId) => tx(async (db) => {
  const c = (await db.query(`SELECT * FROM cases WHERE id = $1`, [caseId])).rows[0];
  return caseStage(db, c);
});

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

test("approving one of two submitted responses holds the case at review; the second approval completes it", async () => {
  const { rc, twoApprove } = world;
  assert.equal(await stageOf(twoApprove.caseId), "awaiting_review", "two undecided responses: at review");
  await tx((db) => approveResponse(db, rc, { responseId: twoApprove.resps[ALEX].id }));
  assert.equal(await stageOf(twoApprove.caseId), "awaiting_review", "one approved, one still undecided: still at review");
  await tx((db) => approveResponse(db, rc, { responseId: twoApprove.resps[BLAKE].id }));
  assert.equal(await stageOf(twoApprove.caseId), "ready_to_compile", "every submitted response decided: ready to compile");
});

test("a revision request on the last undecided response also completes the step", async () => {
  const { rc, twoRevise } = world;
  await tx((db) => approveResponse(db, rc, { responseId: twoRevise.resps[ALEX].id }));
  assert.equal(await stageOf(twoRevise.caseId), "awaiting_review", "one approved, one still undecided: still at review");
  await tx((db) => requestRevision(db, rc, { responseId: twoRevise.resps[BLAKE].id, feedback: "Please say more about what the SPILLer could do next." }));
  assert.equal(await stageOf(twoRevise.caseId), "ready_to_compile", "a revision request is a decision: ready to compile");
});

test("marking the last undecided response not usable also completes the step", async () => {
  const { rc, twoUnusable } = world;
  await tx((db) => approveResponse(db, rc, { responseId: twoUnusable.resps[ALEX].id }));
  assert.equal(await stageOf(twoUnusable.caseId), "awaiting_review", "one approved, one still undecided: still at review");
  await tx((db) => markNotUsable(db, rc, { responseId: twoUnusable.resps[BLAKE].id }));
  assert.equal(await stageOf(twoUnusable.caseId), "ready_to_compile", "not usable is a decision: ready to compile");
});

test("a single-response case still completes the step on its one approval", async () => {
  const { rc, single } = world;
  assert.equal(await stageOf(single.caseId), "awaiting_review", "one undecided response: at review");
  await tx((db) => approveResponse(db, rc, { responseId: single.resps[ALEX].id }));
  assert.equal(await stageOf(single.caseId), "ready_to_compile", "the only response approved: ready to compile");
});

test("a response still out with a supporter does not hold the stage", async () => {
  assert.equal(await stageOf(world.stillWriting.caseId), "ready_to_compile", "one approved, one still being written: ready to compile");
});
