/* The review gate on the server (the owner, 28 November 2026): compose() refuses to build a
 * package while any submitted response on the case has no decision, and the refusal names the
 * supporters whose responses are still waiting. The portal has held this line since the
 * SPILL-0219 fix (stageFromFacts in cases.mjs: a live assignment in 'submitted' is undecided);
 * the server is the last line for every caller, so it holds the same line with the same
 * definitions. A response still out with a supporter (accepted, nothing submitted) never
 * blocks composing. Fictional data only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, seed, setSettingRaw, personId, sql } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { claim, recordResult } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept } from "../netlify/lib/domain/assignments.mjs";
import { submitResponse, approveResponse, requestRevision } from "../netlify/lib/domain/responses.mjs";
import { compose } from "../netlify/lib/domain/packages.mjs";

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
    const claimed = await claim(db, { max: 200, worker: "compose-gate-test", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
        [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent", gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test.invalid>`, error: "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("compose-gate test: mail did not settle");
}

async function buildWorld() {
  return tx(async (db) => {
    const person = async (email) => loadPrincipal(db, (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0].id);
    const rc = await person(RC);
    const fresh = async (id) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [id])).rows[0];
    async function makeCase(n, writers) {
      const r = await recordIntake(db, { address: `fictional.spiller.cg${n}@wisc.edu`, message: MSG, isTest: true, now: hoursAgo(30) });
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
      gate: await makeCase(1, [{ email: ALEX, body: BODY, decision: "approve" }, { email: BLAKE, body: BODY }]),
      revise: await makeCase(2, [{ email: ALEX, body: BODY, decision: "approve" }, { email: BLAKE, body: BODY }]),
      writing: await makeCase(3, [{ email: ALEX, body: BODY, decision: "approve" }, { email: CHARLIE, body: null }]),
    };
  });
}

const displayName = async (email) => {
  const p = (await sql(`SELECT preferred_name, name FROM people WHERE lower(email) = $1`, [email]))[0];
  return p.preferred_name || p.name;
};
const packageCount = async (caseId) => (await sql(`SELECT COUNT(*)::int AS n FROM final_packages WHERE case_id = $1`, [caseId]))[0].n;

async function tryCompose(caseId, responseIds) {
  return tx(async (db) => {
    const k = (await db.query(`SELECT * FROM cases WHERE id = $1`, [caseId])).rows[0];
    return compose(db, world.rc, { caseId, version: k.version, responseIds });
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

test("compose refuses while a submitted response has no decision, and names the supporter still waiting", async () => {
  const { gate } = world;
  const blake = await displayName(BLAKE);
  const alex = await displayName(ALEX);
  let err = null;
  try { await tryCompose(gate.caseId, [gate.resps[ALEX].id]); } catch (e) { err = e; }
  assert.ok(err, "compose refused");
  assert.equal(err.code, "package.undecided_responses");
  assert.ok(err.extra && err.extra.detail.includes(blake), `the refusal names the undecided supporter (got: ${err.extra && err.extra.detail})`);
  assert.ok(!err.extra.detail.includes(alex), "the refusal does not name the decided supporter");
  assert.ok(err.message.includes(blake), "the refusal's message names the undecided supporter too");
  assert.equal(await packageCount(gate.caseId), 0, "no package was built over the undecided response");
});

test("once the last undecided response is approved, compose builds the package", async () => {
  const { rc, gate } = world;
  await tx((db) => approveResponse(db, rc, { responseId: gate.resps[BLAKE].id }));
  const pkg = await tryCompose(gate.caseId, [gate.resps[ALEX].id]);
  assert.equal(pkg.status, "draft");
  assert.deepEqual(pkg.response_ids, [gate.resps[ALEX].id]);
});

test("a revision request is a decision too: compose succeeds after it", async () => {
  const { rc, revise } = world;
  let err = null;
  try { await tryCompose(revise.caseId, [revise.resps[ALEX].id]); } catch (e) { err = e; }
  assert.equal(err && err.code, "package.undecided_responses", "refused while the second response waits");
  await tx((db) => requestRevision(db, rc, { responseId: revise.resps[BLAKE].id, feedback: "Please say more about what the SPILLer could do next." }));
  const pkg = await tryCompose(revise.caseId, [revise.resps[ALEX].id]);
  assert.equal(pkg.status, "draft");
});

test("a response still out with a supporter does not block composing", async () => {
  const { writing } = world;
  const pkg = await tryCompose(writing.caseId, [writing.resps[ALEX].id]);
  assert.equal(pkg.status, "draft");
});
