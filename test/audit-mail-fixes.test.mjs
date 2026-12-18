/* AUDIT FIXES F-03 AND F-04 (Stage 03 of the Neon audit; Nicholas, 4 December 2026).
 * F-03: nextDue — the answer a transport's "nothing to send" holds on — is the earliest moment
 * queued mail can move: mail already due waits only on the batch window, never on a future
 * message's own time (the audit's proof: a due row, a row 12 hours out and a window 30 minutes
 * out answered ~720 minutes).
 * F-04: the Mail Queue's Send Now (flushQueue) no longer drags future mail to now — only mail
 * due and waiting on the pace is pressed — and a per-row or set Send Now (sendNow /
 * sendNowMany) opens the batch window, without which the transport's gated claim would still
 * hand the pressed mail nothing. Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, sql, setSettingRaw, personId } from "./helpers.mjs";
import { tx } from "../netlify/lib/db.mjs";
import { enqueue, nextDue, flushQueue, sendNow, sendNowMany, claim } from "../netlify/lib/mail/queue.mjs";
import { markReleased, openWindowNow, gateOpen } from "../netlify/lib/mail/cadence.mjs";
import { applyIntranetPerson } from "../netlify/lib/people.mjs";

const PRIYA = "priya.natarajan@example.org";
let db, priyaId;
before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  await setSettingRaw("mail.mode", "live");
  priyaId = await personId(PRIYA);
});
after(async () => { await db.close(); await closeAdmin(); });

const inTx = (fn) => tx(fn);
const cancelWaiting = () => sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE status IN ('queued', 'sending')`);

const base = (sub, email, name) => ({ sub, email, name, active: true, spillRoles: ["SPILL Student Supporter"], profileVersion: "v1" });
/* A removal email waiting in the queue, the way the cadence suite makes one; returns its id. */
async function removalRow(sub, email, name) {
  const beforeIds = new Set((await sql(`SELECT id FROM outbound_messages WHERE kind = 'account_removed'`)).map((r) => r.id));
  await inTx((t) => applyIntranetPerson(t, base(sub, email, name)));
  await inTx((t) => applyIntranetPerson(t, { ...base(sub, email, name), active: false, spillRoles: [], removedFromSpill: true, profileVersion: "v2" }));
  const fresh = (await sql(`SELECT id FROM outbound_messages WHERE kind = 'account_removed' AND status = 'queued'`)).filter((r) => !beforeIds.has(r.id));
  assert.equal(fresh.length, 1, "one removal email waiting");
  return fresh[0].id;
}

test("F-03: due mail falls due at the batch window, not at a future message's time", async () => {
  await cancelWaiting();
  const now = new Date();
  await inTx((d) => markReleased(d, now)); // a batch just went out: the window opens one pace (30 min) from now
  await inTx((d) => enqueue(d, { kind: "account_removed", dedupeKey: "audit-f03:due", recipient: { kind: "person", ref: priyaId } }));
  await inTx((d) => enqueue(d, { kind: "account_removed", dedupeKey: "audit-f03:future", recipient: { kind: "person", ref: priyaId }, notBefore: new Date(now.getTime() + 12 * 3600e3) }));

  const at = await inTx((d) => nextDue(d));
  assert.ok(at != null, "the transport is told to hold while the window is shut");
  const mins = (at - Date.now()) / 60000;
  assert.ok(mins > 20 && mins < 35, `due mail falls due at the window (~30 min), not at the future row's time — got ~${Math.round(mins)} min`);

  await inTx((d) => openWindowNow(d));
  assert.equal(await inTx((d) => nextDue(d)), null, "window open and mail due: nothing to wait for");
  await cancelWaiting();
});

test("F-03: future mail alone still waits for the later of its time and the window", async () => {
  await cancelWaiting();
  const now = new Date();
  await inTx((d) => markReleased(d, now));
  await inTx((d) => enqueue(d, { kind: "account_removed", dedupeKey: "audit-f03:future-only", recipient: { kind: "person", ref: priyaId }, notBefore: new Date(now.getTime() + 2 * 3600e3) }));
  const at = await inTx((d) => nextDue(d));
  const mins = (at - Date.now()) / 60000;
  assert.ok(mins > 110 && mins < 130, `the future row's own time governs — got ~${Math.round(mins)} min`);
  await cancelWaiting();
});

test("F-04: Send Now on the Mail Queue leaves future mail at its time", async () => {
  await cancelWaiting();
  const futureAt = new Date(Date.now() + 7 * 24 * 3600e3);
  const due = await inTx((d) => enqueue(d, { kind: "account_removed", dedupeKey: "audit-f04:due", recipient: { kind: "person", ref: priyaId } }));
  const future = await inTx((d) => enqueue(d, { kind: "account_removed", dedupeKey: "audit-f04:future", recipient: { kind: "person", ref: priyaId }, notBefore: futureAt }));

  const flushed = await inTx((d) => flushQueue(d, priyaId));
  assert.equal(flushed.sent, 1, "only the mail waiting on the pace is counted as pressed");

  const kept = (await sql(`SELECT status, not_before FROM outbound_messages WHERE id = $1`, [future.id]))[0];
  assert.equal(kept.status, "queued", "the future reminder still waits");
  assert.equal(new Date(kept.not_before).getTime(), futureAt.getTime(), "and it keeps its time");
  const pressed = (await sql(`SELECT status FROM outbound_messages WHERE id = $1`, [due.id]))[0];
  assert.equal(pressed.status, "queued", "the due email waits for the transport, as the press promises");
  assert.equal(await inTx((d) => gateOpen(d)), true, "the window stands open for the transport's next claim");
  await cancelWaiting();
});

test("F-04: a per-row Send Now opens the batch window, so the gated claim takes the mail", async () => {
  await cancelWaiting();
  const id = await removalRow("sub_fx_f04_a", "fictional.f04.a@example.org", "Fictional F04 A");
  await inTx((d) => markReleased(d, new Date())); // a batch just went out: the window is shut for a pace
  assert.equal(await inTx((d) => gateOpen(d)), false, "the window is shut");
  const gated = await inTx((d) => claim(d, { gate: true }));
  assert.equal(gated.messages.length, 0, "inside the pace, the claim is handed nothing");

  await inTx((d) => sendNow(d, id, priyaId));
  assert.equal(await inTx((d) => gateOpen(d)), true, "the press opened the window");
  const after = await inTx((d) => claim(d, { gate: true }));
  assert.equal(after.messages.length, 1, "the transport's next claim takes the pressed mail");
  assert.equal(after.messages[0].id, id);
  await cancelWaiting();
});

test("F-04: a set Send Now opens the batch window too", async () => {
  await cancelWaiting();
  const a = await removalRow("sub_fx_f04_b", "fictional.f04.b@example.org", "Fictional F04 B");
  const b = await removalRow("sub_fx_f04_c", "fictional.f04.c@example.org", "Fictional F04 C");
  await inTx((d) => markReleased(d, new Date()));
  assert.equal(await inTx((d) => gateOpen(d)), false, "the window is shut");

  const r = await inTx((d) => sendNowMany(d, [a, b], priyaId));
  assert.equal(r.sent, 2, "both emails were pressed");
  assert.equal(await inTx((d) => gateOpen(d)), true, "the press opened the window");
  const after = await inTx((d) => claim(d, { gate: true, max: 10 }));
  assert.deepEqual(new Set(after.messages.map((m) => m.id)), new Set([a, b]), "the claim takes both");
  await cancelWaiting();
});
