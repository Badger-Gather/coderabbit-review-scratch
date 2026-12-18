/* The mail send pace (lib/mail/cadence.mjs; Nicholas, 3 December 2026): queued mail goes out in
 * batches at the pace Settings holds — 30 minutes by default, or hourly — the transport's claim
 * honours the batch window, Send Now (flushQueue) opens it at once, and the pace is locked: only
 * the site owner changes it, directly or by approving a request. And NC-1 (ruled 21 November
 * 2026): a finished worker run leaves a due note in Blobs, with the activity token, so the tick
 * can stay out of the database until something is due. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, personId } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { claim, flushQueue } from "../netlify/lib/mail/queue.mjs";
import { cadenceMinutes, cadenceState, queueSendState, requestCadence, decideCadenceRequest, setCadence, CADENCE_OWNER_EMAIL } from "../netlify/lib/mail/cadence.mjs";
import { setSetting } from "../netlify/lib/settings.mjs";
import { applyIntranetPerson } from "../netlify/lib/people.mjs";
import { useQuiet, noteOf, activity, markActivity } from "../netlify/lib/quiet.mjs";
import { refreshDueNote, computeNextDue, finishRunNote } from "../netlify/lib/domain/worker.mjs";

const PRIYA = "priya.natarajan@example.org";
let db, priyaId;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  priyaId = await personId(PRIYA);
});
after(async () => { useQuiet(); await db.close(); await closeAdmin(); });

const inTx = (fn) => tx(fn);
/* A principal in the owner's shape: the owner's account, a fixture person's id for the audit. */
const ownerPrincipal = () => ({ email: CADENCE_OWNER_EMAIL, personId: priyaId, has: () => true });
const base = (sub, email, name) => ({ sub, email, name, active: true, spillRoles: ["SPILL Student Supporter"], profileVersion: "v1" });
async function removalQueued(sub, email, name) {
  await inTx((t) => applyIntranetPerson(t, base(sub, email, name)));
  await inTx((t) => applyIntranetPerson(t, { ...base(sub, email, name), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" }));
  const rows = await sql(`SELECT id FROM outbound_messages WHERE kind = 'account_removed' AND status = 'queued'`);
  assert.equal(rows.length, 1, "one removal email waiting");
}

test("the pace defaults to 30 minutes and only the offered paces validate", async () => {
  assert.equal(await inTx((d) => cadenceMinutes(d)), 30);
  await assert.rejects(() => inTx((d) => setSetting(d, "mail.send_cadence", 45, { actorId: priyaId })), /invalid value/);
  await inTx((d) => setSetting(d, "mail.send_cadence", 60, { actorId: priyaId }));
  assert.equal(await inTx((d) => cadenceMinutes(d)), 60);
  await inTx((d) => setSetting(d, "mail.send_cadence", 30, { actorId: priyaId }));
  assert.equal(await inTx((d) => cadenceMinutes(d)), 30);
});

test("the transport's claim honours the batch window; an ungated claim and Send Now do not wait", async () => {
  await removalQueued("sub_fx_cad_a", "fictional.cadence.a@example.org", "Fictional Cadence A");
  const first = await inTx((d) => claim(d, { gate: true }));
  assert.equal(first.messages.length, 1, "the first claim of a window hands the mail out");

  await removalQueued("sub_fx_cad_b", "fictional.cadence.b@example.org", "Fictional Cadence B");
  const state = await inTx((d) => queueSendState(d));
  assert.equal(state.waiting, 1, "one email waits on the pace");
  assert.ok(state.nextAt && new Date(state.nextAt).getTime() > Date.now(), "the next send is ahead of now");
  const gated = await inTx((d) => claim(d, { gate: true }));
  assert.equal(gated.messages.length, 0, "inside the pace, the claim is handed nothing");
  assert.equal((await sql(`SELECT status FROM outbound_messages WHERE kind = 'account_removed' AND status = 'queued'`)).length, 1, "and the email still waits");

  const ungated = await inTx((d) => claim(d, {}));
  assert.equal(ungated.messages.length, 1, "a claim that does not ask for the gate is never paced");

  await removalQueued("sub_fx_cad_c", "fictional.cadence.c@example.org", "Fictional Cadence C");
  const flushed = await inTx((d) => flushQueue(d, priyaId));
  assert.equal(flushed.sent, 1, "Send Now makes the waiting email due");
  const afterFlush = await inTx((d) => claim(d, { gate: true }));
  assert.equal(afterFlush.messages.length, 1, "and the window stands open for the transport's next claim");
});

test("the pace is locked: an admin asks, only the owner decides, an approval changes it once", async () => {
  const ck = await sessionFor(PRIYA);
  const read = await api("ops.mailCadence", {}, { cookie: ck });
  assert.equal(read.ok, true, JSON.stringify(read));
  assert.deepEqual([read.cadence.minutes, read.cadence.isOwner, read.cadence.canRequest], [30, false, true]);

  const asked = await api("ops.mailCadence.request", { minutes: 60 }, { cookie: ck });
  assert.equal(asked.ok, true, JSON.stringify(asked));
  assert.equal(asked.cadence.pending.minutes, 60);
  assert.equal(asked.cadence.pending.by, priyaId);
  const again = await api("ops.mailCadence.request", { minutes: 60 }, { cookie: ck });
  assert.equal(again.code, "request.invalid", "one request at a time");
  const decideMine = await api("ops.mailCadence.decide", { approve: true }, { cookie: ck });
  assert.equal(decideMine.code, "perm.denied", "the person who asked cannot approve their own ask");

  const decided = await inTx((d) => decideCadenceRequest(d, ownerPrincipal(), { approve: true }));
  assert.equal(decided.minutes, 60, "the approval set the pace that was asked for");
  assert.equal(decided.pending, null, "and the request is spent — the setting is locked again");
  assert.equal(await inTx((d) => cadenceMinutes(d)), 60);

  const mine = await inTx((d) => cadenceState(d, { email: PRIYA, personId: priyaId, has: (c) => c === "settings.mail" }));
  assert.equal(mine.isOwner, false);
  await assert.rejects(() => inTx((d) => setCadence(d, { email: PRIYA, personId: priyaId, has: () => true }, { minutes: 30 })), /site owner/);
  const direct = await inTx((d) => setCadence(d, ownerPrincipal(), { minutes: 30, version: decided.version }));
  assert.equal(direct.minutes, 30, "the owner changes it directly");

  const withdrawn = await api("ops.mailCadence.request", { minutes: 60 }, { cookie: ck });
  assert.equal(withdrawn.ok, true, JSON.stringify(withdrawn));
  const back = await api("ops.mailCadence.withdraw", {}, { cookie: ck });
  assert.equal(back.ok, true, JSON.stringify(back));
  assert.equal(back.cadence.pending, null, "a request can be taken back");
});

test("a finished run leaves its due note in Blobs, with no moment at all when nothing event-driven is due, with the activity token", async () => {
  const m = new Map(); let n = 0;
  useQuiet({
    store: {
      async get(key) { return m.has(key) ? JSON.parse(m.get(key).v) : null; },
      async getWithMetadata(key) { return m.has(key) ? { data: JSON.parse(m.get(key).v), etag: m.get(key).etag } : null; },
      async setJSON(key, value, { onlyIfNew, onlyIfMatch } = {}) {
        const cur = m.get(key);
        if ((onlyIfNew && cur) || (onlyIfMatch && (!cur || cur.etag !== onlyIfMatch))) return { modified: false };
        m.set(key, { v: JSON.stringify(value), etag: `e${++n}` });
        return { modified: true };
      },
      async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    },
    now: () => Date.now(),
  });
  // Nothing else due: the gate test's claimed mail is stood down, so no lease expiry competes.
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE status = 'claimed'`);
  await markActivity("worker");
  const before = Date.now();
  await inTx((d) => refreshDueNote(d));
  const due = await noteOf("worker-due");
  assert.ok(due, "the note is there");
  assert.equal(due.nextDue, null,
    "nothing event-driven is due on a fresh portal, so the note carries no moment — no scheduled wake stands (the worker fully on-demand, 8 December 2026)");
  assert.equal(String(due.token), String(await activity()), "the note carries the activity token as the run left it");
  useQuiet();
});

/* An in-memory Blobs seam in the shape of the due-note test's, for the tick-sequence tests. */
function quietSeam() {
  const m = new Map(); let n = 0;
  useQuiet({
    store: {
      async get(key) { return m.has(key) ? JSON.parse(m.get(key).v) : null; },
      async getWithMetadata(key) { return m.has(key) ? { data: JSON.parse(m.get(key).v), etag: m.get(key).etag } : null; },
      async setJSON(key, value, { onlyIfNew, onlyIfMatch } = {}) {
        const cur = m.get(key);
        if ((onlyIfNew && cur) || (onlyIfMatch && (!cur || cur.etag !== onlyIfMatch))) return { modified: false };
        m.set(key, { v: JSON.stringify(value), etag: `e${++n}` });
        return { modified: true };
      },
      async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    },
    now: () => Date.now(),
  });
}

/* The gate predicate, exactly as the tick (netlify/functions/worker.mjs) applies it. */
async function gateSkips() {
  const due = await noteOf("worker-due");
  if (!due || !(due.nextDue == null || Number(due.nextDue) > Date.now())) return false;
  const token = await activity();
  return token !== undefined && due.token !== undefined && String(token) === String(due.token);
}

test("the tick's own activity mark does not spoil the due note; a write during the run does", async () => {
  quietSeam();
  // Nothing else due: any claimed mail is stood down, so no lease expiry competes.
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE status = 'claimed'`);
  await markActivity("test");
  await inTx((d) => refreshDueNote(d));
  assert.equal(await gateSkips(), true, "the note a run leaves would let the next tick skip");

  await markActivity("worker");
  assert.equal(await gateSkips(), false, "a bare activity mark after the note spoils it — the fault finishRunNote exists to settle");

  await inTx((d) => refreshDueNote(d));
  await finishRunNote({ seal: true });
  assert.equal(await gateSkips(), true, "settled together, the mark leaves the note live");

  await inTx((d) => refreshDueNote(d));
  await markActivity("someone's action");
  await finishRunNote({ seal: true });
  assert.equal(await gateSkips(), false, "a write during the run keeps the note spoiled");

  await inTx((d) => refreshDueNote(d));
  await finishRunNote({ seal: false });
  assert.equal(await gateSkips(), false, "a run that did not complete does not seal");
  useQuiet();
});

test("a reminder moment already past does not drag the due note into the past", async () => {
  await inTx((d) => setSetting(d, "reminders", { decision_before_hours: 4, response_before_hours: 6 }, { actorId: priyaId }));
  await removalQueued("sub_fx_cad_d", "fictional.cadence.d@example.org", "Fictional Cadence D");
  const claimed = await inTx((d) => claim(d, {}));
  assert.equal(claimed.messages.length, 1, "the removal email is claimed, on a lease");
  await sql(`UPDATE outbound_messages SET lease_until = now() + interval '2 hours' WHERE status = 'claimed'`);
  const nextDue = await inTx((d) => computeNextDue(d));
  assert.ok(nextDue > Date.now(), "the note is never left in the past — the earliest moment less the reminder offset would be hours behind");
  assert.ok(nextDue <= Date.now() + 2 * 3600000 + 60000, "and the claimed mail's lease expiry (2 hours out) still bounds it — an event candidate, unchanged");
});
