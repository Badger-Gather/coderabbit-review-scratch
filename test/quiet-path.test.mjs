/* Letting the database sleep (netlify/lib/quiet.mjs; the owner, 20 October 2026). A timed call with nothing to do answers
 * without the database, and goes back to it after anything writes, the next morning, or once a queued email comes due;
 * a replayed call is still refused; Health and the alerts still see the check-ins; and the Connect sync runs half-hourly
 * from 09:00 to 21:00 Madison, after the day's first run only once someone has used the portal. Without Blobs, every
 * call goes to the database as before. An in-memory store and clock stand in for Netlify Blobs. Fictional data only. */

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, service, SERVICE, setSettingRaw, sql } from "./helpers.mjs";

const TECH = "taylor.brooks@example.org";
const INBOX = "fictional.inbox@badgersupports.org";

/* Netlify Blobs as lib/quiet.mjs uses it: JSON values, etags, conditional writes and listing by prefix. */
function memoryStore() {
  const m = new Map();
  let n = 0;
  return {
    async get(key) { return m.has(key) ? JSON.parse(m.get(key).v) : null; },
    async getWithMetadata(key) { return m.has(key) ? { data: JSON.parse(m.get(key).v), etag: m.get(key).etag } : null; },
    async setJSON(key, value, { onlyIfNew, onlyIfMatch } = {}) {
      const cur = m.get(key);
      if ((onlyIfNew && cur) || (onlyIfMatch && (!cur || cur.etag !== onlyIfMatch))) return { modified: false };
      m.set(key, { v: JSON.stringify(value), etag: `e${++n}` });
      return { modified: true };
    },
    async list({ prefix = "" } = {}) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    async delete(key) { m.delete(key); },
  };
}
function brokenStore() {
  const fail = async () => { throw new Error("fictional Blobs outage"); };
  return { get: fail, getWithMetadata: fail, setJSON: fail, list: fail };
}

let db, useQuiet, resetConfig, alertsNow, viaPool, enqueue, tx, runSync, tech;
let clock = null;
const now = () => (clock == null ? Date.now() : clock);
const at = (isoUtc) => Date.parse(isoUtc);

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ useQuiet } = await import("../netlify/lib/quiet.mjs"));
  ({ resetConfig } = await import("../netlify/lib/config.mjs"));
  ({ alertsNow } = await import("../netlify/lib/domain/alerts.mjs"));
  ({ viaPool, tx } = await import("../netlify/lib/db.mjs"));
  ({ enqueue } = await import("../netlify/lib/mail/queue.mjs"));
  ({ default: runSync } = await import("../netlify/functions/sync.mjs"));
  await setSettingRaw("mail.mode", "live");
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: INBOX, label: "Fictional test inbox" }]);
  await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE status = 'queued'`);
  tech = await sessionFor(TECH);
});
beforeEach(() => {
  clock = null;
  useQuiet({ store: memoryStore(), now });
});
after(async () => { useQuiet(); await db.close(); await closeAdmin(); });

const nonces = async () => (await sql(`SELECT COUNT(*)::int AS n FROM service_nonces`))[0].n;
/* A signed call, and whether it reached the database (every call that does records its nonce there). */
async function timed(op, body, key) {
  const n = await nonces();
  const r = await service(op, body, key);
  return { r, woke: (await nonces()) > n };
}
const CLAIM = { worker: "mail-transport", max: 10, leaseSeconds: 60 };
const claimMail = () => timed("mail.claim", CLAIM, SERVICE.mail);
/* One signed request, to send as often as a replaying attacker likes. */
async function replayable(op, body, key) {
  const { handle } = await import("../netlify/lib/router.mjs");
  const { signHeaders } = await import("../netlify/lib/service-auth.mjs");
  const raw = JSON.stringify({ op, ...body });
  const h = signHeaders({ keyId: key.id, secret: key.secret, path: "/api/service", body: raw });
  return async () => {
    const res = await handle(new Request("http://localhost:8888/api/service", { method: "POST", headers: { "content-type": "application/json", ...h }, body: raw }));
    return { status: res.status, ...(await res.json()) };
  };
}
const sync = async () => { const text = await (await runSync()).text(); return text.startsWith("{") ? "ran" : text; };
async function setEnv(vars) {
  for (const [k, v] of Object.entries(vars)) { if (v === null) delete process.env[k]; else process.env[k] = v; }
  resetConfig();
}

test("a Mail Transport call with nothing to send answers without the database until something is written", async () => {
  const first = await claimMail();
  assert.equal(first.woke, true, "the first call looks");
  const second = await claimMail();
  assert.deepEqual([second.woke, second.r], [false, first.r], "the same answer, without the database");

  assert.equal((await api("ops.health", {}, { cookie: tech })).ok, true);
  assert.equal((await claimMail()).woke, true, "any portal action, and it looks again");
  assert.equal((await claimMail()).woke, false);

  assert.equal((await service("readiness.events", { events: [] }, SERVICE.sync)).ok, true);
  assert.equal((await claimMail()).woke, true, "a service call that writes, and it looks again");
  assert.equal((await claimMail()).woke, false);

  await setEnv({ DEPLOY_ID: "fictional-deploy-2" });
  try {
    assert.equal((await claimMail()).woke, true, "a new deploy looks again");
  } finally {
    await setEnv({ DEPLOY_ID: null });
  }
});

test("an email queued for later is claimed on the first call after it comes due", async () => {
  const due = Date.now() + 2000;
  const id = (await tx((t) => enqueue(t, { kind: "test_send", templateKey: "final_response", dedupeKey: `quiet:${crypto.randomUUID()}`,
    recipient: { kind: "test", ref: "t1" }, notBefore: new Date(due) }))).id;
  const early = await claimMail();
  assert.deepEqual([early.woke, early.r.messages.length], [true, 0], "not due yet");
  assert.deepEqual([(await claimMail()).woke, (await claimMail()).woke], [false, false], "still not due: no need to look");

  await new Promise((r) => setTimeout(r, Math.max(0, due - Date.now()) + 100));
  const ontime = await claimMail();
  assert.equal(ontime.woke, true, "due now: it looks");
  assert.deepEqual(ontime.r.messages.map((m) => m.id), [id]);
});

test("a clean answer from before 09:00 Madison is not trusted after it", async () => {
  clock = at("2026-10-21T13:58:00Z"); // 08:58 in Madison
  assert.equal((await claimMail()).woke, true);
  assert.equal((await claimMail()).woke, false);
  clock = at("2026-10-21T14:01:00Z"); // 09:01
  assert.equal((await claimMail()).woke, true, "a new day: it looks again");
  assert.equal((await claimMail()).woke, false);
});

test("a replayed call is refused, even one that was answered without the database", async () => {
  await claimMail();
  const send = await replayable("mail.claim", CLAIM, SERVICE.mail);
  const n = await nonces();
  const once = await send();
  assert.deepEqual([once.ok, await nonces()], [true, n], "answered here");
  const again = await send();
  assert.deepEqual([again.status, again.code], [401, "service.unauthorized"]);
});

test("Health and the Mail Transport alert count the check-ins answered without the database", async () => {
  await setEnv({ SPILL_MAIL_TRANSPORT: "apps_script" });
  try {
    const transportAlert = async () => (await alertsNow(viaPool())).find((a) => a.kind === "mail.transport");
    await claimMail();
    await sql(`UPDATE integration_status SET last_success_at = NOW() - INTERVAL '2 hours' WHERE component = 'apps-script.mail-transport.claim'`);
    // On demand (13 Dec 2026): silence alone is not an alert — mail has to be waiting.
    assert.equal(await transportAlert(), undefined, "two hours silent, but no mail waiting");
    const waiting = (await tx((t) => enqueue(t, { kind: "test_send", templateKey: "final_response", dedupeKey: `quiet:${crypto.randomUUID()}`,
      recipient: { kind: "test", ref: "t1" }, notBefore: new Date(Date.now() - 3600e3) }))).id;
    assert.ok(await transportAlert(), "mail waiting, and no check-in since it became due, by the database alone");
    assert.equal((await claimMail()).woke, false);
    assert.equal(await transportAlert(), undefined, "it checked in a moment ago");
    await sql(`UPDATE outbound_messages SET status = 'cancelled' WHERE id = $1`, [waiting]);

    const beat = await timed("sync.heartbeat", { project: "fictional-quiet", version: "1.0.0" }, SERVICE.sync);
    assert.deepEqual([beat.woke, beat.r.ok], [false, true], "a check-in never needs the database");

    // Workbook Sync: pull everything, acknowledge it, then pull and acknowledge nothing new.
    let cursor = null;
    for (let more = true; more;) {
      const p = await service("sync.pull", { cursor, limit: 2000 }, SERVICE.sync);
      assert.equal((await service("sync.ack", { cursor: p.cursor, appliedCount: p.changes.length }, SERVICE.sync)).ok, true);
      ({ cursor, more } = p);
    }
    assert.ok(Number(cursor) > 0, "the fixtures left changes to pull");
    const looked = await timed("sync.pull", { cursor, limit: 2000 }, SERVICE.sync);
    assert.deepEqual([looked.woke, looked.r.changes], [true, []]);
    await sql(`UPDATE sync_cursors SET last_pull_at = NOW() - INTERVAL '1 hour', acked_at = NOW() - INTERVAL '1 hour', acked_seq = 0 WHERE consumer = 'workbook-sync'`);
    const pulled = await timed("sync.pull", { cursor, limit: 2000 }, SERVICE.sync);
    assert.deepEqual([pulled.woke, pulled.r], [false, looked.r]);
    assert.equal((await timed("sync.ack", { cursor, appliedCount: 0 }, SERVICE.sync)).woke, false);

    const h = await api("ops.health", {}, { cookie: tech });
    const recent = (x) => x && Date.now() - Date.parse(x) < 60000;
    const component = (c) => h.components.find((x) => x.component === c);
    assert.ok(recent(component("apps-script.mail-transport.claim").last_success_at));
    assert.ok(recent(component("apps-script.fictional-quiet").last_success_at), "a check-in with no database row at all");
    assert.ok(recent(component("apps-script.workbook-sync.ack").last_success_at));
    const rows = h.sync.filter((r) => r.consumer === "workbook-sync");
    assert.ok(rows.length);
    for (const r of rows) {
      assert.ok(recent(r.last_pull_at) && recent(r.acked_at), r.topic);
      assert.equal(r.acked_seq, String(cursor), r.topic);
    }
  } finally {
    await setEnv({ SPILL_MAIL_TRANSPORT: null });
  }
});

test("the Connect sync runs half-hourly 09:00–21:00 Madison: the day's first run always, after that once the portal is used", async () => {
  clock = at("2026-10-21T02:30:00Z"); // 21:30 on the 20th in Madison
  assert.equal(await sync(), "outside 09:00–21:00 Central");
  clock = at("2026-10-21T13:30:00Z"); // 08:30
  assert.equal(await sync(), "outside 09:00–21:00 Central");
  clock = at("2026-10-21T14:00:00Z"); // 09:00
  assert.equal(await sync(), "ran", "the first run of the day");
  clock = at("2026-10-21T14:30:00Z");
  assert.equal(await sync(), "nobody has used the portal since the last sync");

  clock = at("2026-10-21T14:40:00Z");
  assert.equal((await api("ops.health", {}, { cookie: tech })).ok, true);
  clock = at("2026-10-21T15:00:00Z");
  assert.equal(await sync(), "ran", "someone used the portal since");
  clock = at("2026-10-21T15:30:00Z");
  assert.equal(await sync(), "nobody has used the portal since the last sync");

  clock = at("2026-10-22T14:00:00Z"); // 09:00 the next day
  assert.equal(await sync(), "ran", "every day's first run, with nobody about");
});

test("without Blobs, or when it fails, every call goes to the database as before", async () => {
  useQuiet({ store: brokenStore(), now });
  const errors = console.error;
  console.error = () => {};
  try {
    assert.deepEqual([(await claimMail()).woke, (await claimMail()).woke], [true, true]);
    const send = await replayable("mail.claim", CLAIM, SERVICE.mail);
    assert.equal((await send()).ok, true);
    assert.equal((await send()).status, 401, "the database refuses the replay");
    clock = at("2026-10-21T14:30:00Z");
    assert.equal(await sync(), "ran", "unsure whether anyone is about: it runs");
  } finally {
    console.error = errors;
  }
  useQuiet({ store: null, now });
  assert.deepEqual([(await claimMail()).woke, (await claimMail()).woke], [true, true]);
});

test("Identity Sync's calls with nothing to do answer without the database, and a purge wakes them (NC-2)", async () => {
  const ID = SERVICE.identity;
  // Pull everything the fixtures left, to the end of the outbox.
  let cursor = null;
  for (let page = 0; page < 50; page += 1) {
    const p = await service("identity.pull", { cursor, limit: 200 }, ID);
    assert.equal(p.ok, true, JSON.stringify(p));
    cursor = p.cursor;
    if (!p.more) break;
  }
  const looked = await timed("identity.pull", { cursor, limit: 200 }, ID);
  assert.deepEqual(looked.r.changes, [], "nothing past the end of the outbox");
  const quietPull = await timed("identity.pull", { cursor, limit: 200 }, ID);
  assert.deepEqual([quietPull.woke, quietPull.r], [false, looked.r], "the repeat answers without the database, exactly as it did");
  assert.equal((await timed("identity.ack", { cursor, appliedCount: 0, errors: [] }, ID)).woke, false, "acking the empty pull is quiet too");
  assert.equal((await timed("identity.ack", { cursor, appliedCount: 3, errors: [] }, ID)).woke, true, "an ack that applied changes goes to the database");

  // Tombstones and the ledger read by cursor now; a cursor-less call keeps the whole table.
  const t0 = await timed("identity.tombstones", { cursor: "0" }, ID);
  assert.equal(t0.woke, true);
  const ta = await timed("identity.tombstones", { cursor: t0.r.cursor }, ID);
  const tb = await timed("identity.tombstones", { cursor: t0.r.cursor }, ID);
  assert.deepEqual([tb.woke, tb.r], [false, ta.r], "at the end of the tombstones, the repeat is quiet");
  assert.deepEqual(tb.r.purged, []);
  const legacyT = await timed("identity.tombstones", {}, ID);
  assert.equal(legacyT.woke, true, "a cursor-less tombstone call always goes to the database");
  assert.equal("cursor" in legacyT.r, false, "and gets the whole table in the shape it has always had");
  assert.deepEqual(legacyT.r.purged.map((t) => t.spillId).sort(), t0.r.purged.map((t) => t.spillId).sort(), "the same tombstones the cursored read served");

  const l0 = await timed("identity.ledger", { cursor: "0" }, ID);
  assert.equal(l0.woke, true);
  const la = await timed("identity.ledger", { cursor: l0.r.cursor }, ID);
  const lb = await timed("identity.ledger", { cursor: l0.r.cursor }, ID);
  assert.deepEqual([lb.woke, lb.r], [false, la.r], "at the end of the ledger, the repeat is quiet");
  const legacyL = await timed("identity.ledger", {}, ID);
  assert.equal(legacyL.woke, true);
  assert.equal("cursor" in legacyL.r, false);

  // A purge, as purge.execute writes it (the tombstone and the outbox touch in one transaction),
  // then the portal action a real purge is: the token moves and every identity call looks again.
  const c = (await sql(`INSERT INTO cases (spill_id, program_year, status, received_at, submitter_ref) VALUES ('SPILL-NC2-TEST', '2026-27', 'closed', NOW(), 'fictional-ref') RETURNING id, spill_id`))[0];
  const someone = (await sql(`SELECT id FROM people LIMIT 1`))[0].id;
  const purgeId = (await sql(`INSERT INTO identity_purges (performed_by, selection, case_count, preview_hash) VALUES ($1, '{}'::jsonb, 1, 'fictional') RETURNING id`, [someone]))[0].id;
  await sql(`INSERT INTO identity_tombstones (case_id, purge_id, spill_id) VALUES ($1, $2, $3)`, [c.id, purgeId, c.spill_id]);
  await sql(`INSERT INTO sync_outbox (topic, record_key) VALUES ('identity', $1)`, [c.id]);
  assert.equal((await api("ops.health", {}, { cookie: tech })).ok, true);

  const woken = await timed("identity.pull", { cursor, limit: 200 }, ID);
  assert.equal(woken.woke, true, "the pull looks again after a purge");
  const change = woken.r.changes.find((x) => x.caseKey === c.id);
  assert.deepEqual([change.status, change.email], ["purged", null], "and the purged case comes back with no address");
  const t1 = await timed("identity.tombstones", { cursor: t0.r.cursor }, ID);
  assert.equal(t1.woke, true);
  assert.deepEqual(t1.r.purged.map((t) => t.spillId), [c.spill_id], "the delta past the old cursor is the new tombstone alone");
  assert.ok(Number(t1.r.cursor) > Number(t0.r.cursor));
  const l1 = await timed("identity.ledger", { cursor: l0.r.cursor }, ID);
  assert.equal(l1.woke, true);
  assert.deepEqual(l1.r.purges.map((p) => [p.purgeId, p.spillIds]), [[purgeId, [c.spill_id]]], "the purge is served whole");
});

test("a quiet pull with per-topic floors answers exactly as the database did (13.7.0)", async () => {
  const all = await service("sync.pull", { cursor: null, limit: 2000 }, SERVICE.sync);
  const names = Object.keys(all.cursors).filter((t) => Number(all.cursors[t]) > 0);
  assert.ok(names.length >= 2, "the fixtures left changes on at least two topics");
  const [a, b] = names.slice(0, 2);
  const body = { cursor: String(Math.min(Number(all.cursors[a]), Number(all.cursors[b]))),
    cursors: { [a]: all.cursors[a], [b]: all.cursors[b] }, topics: [a, b], limit: 2000 };
  const fromDb = await timed("sync.pull", body, SERVICE.sync);
  assert.equal(fromDb.woke, true, "the first pull at these floors reaches the database");
  assert.deepEqual(fromDb.r.changes, []);
  const quiet = await timed("sync.pull", body, SERVICE.sync);
  assert.equal(quiet.woke, false, "the repeat is answered without the database");
  assert.deepEqual(quiet.r, fromDb.r, "the shared cursor and each topic's own floor alike");
});

/* The cold-cache proof (the Connect Q-1272 shape, audited here 11 December 2026): Connect's timer
 * doors each ran one SELECT before their quiet answer, behind a ten-second in-process cache, so a
 * suite that calls twice in a row counted nothing while production, calling minutes apart, reset
 * the database's suspend clock on every turn. The wake check above (a nonce row appearing) cannot
 * see a pure read before the quiet answer, so this counts statements at the adapter instead: every
 * timer door is primed live, the clock moves past any short in-process cache, and the repeat must
 * run zero statements — no query, no transaction. */
test("every timer door answers cold-cache with zero database statements", async () => {
  const { useAdapter } = await import("../netlify/lib/db.mjs");
  const { note, activity, markActivity } = await import("../netlify/lib/quiet.mjs");
  const { default: runWorker } = await import("../netlify/functions/worker.mjs");
  /* Caller identification records into Blobs on every one of these doors; with its store
   * installed, the zero-statement counts below also prove recording wakes nothing. */
  const { useCallerLog, callerRows } = await import("../netlify/lib/caller-log.mjs");
  useCallerLog({ store: memoryStore(), now });
  let statements = 0;
  const counting = {
    kind: db.adapter.kind,
    async query(text, params) { statements += 1; return db.adapter.query(text, params); },
    async transaction(fn) { statements += 1; return db.adapter.transaction(fn); },
    async end() { return db.adapter.end(); },
  };
  useAdapter(counting);
  const cold = async (label, call) => {
    statements = 0;
    const r = await call();
    assert.equal(statements, 0, `${label} ran ${statements} statement(s) on its quiet answer`);
    return r;
  };
  try {
    /* The two scheduled functions first: their gates are Blobs notes, read before any database
     * statement. The sync outside its hours, and the worker with a due note carrying no moment
     * and an unmoved activity token. */
    clock = at("2026-10-21T02:30:00Z"); // 21:30 Madison, outside the sync's hours
    assert.equal(await cold("sync function", () => sync()), "outside 09:00–21:00 Central");
    await markActivity("cold-cache proof");
    await note("worker-due", { nextDue: null, token: await activity() });
    await setEnv({ SPILL_SCHEDULER_ENABLED: "1" });
    try {
      const res = await cold("worker tick", () => runWorker());
      assert.equal(await res.text(), "nothing due yet");
    } finally {
      await setEnv({ SPILL_SCHEDULER_ENABLED: null });
    }

    /* Prime every signed timer door live at a fixed moment, so each leaves its clean mark. */
    clock = at("2026-10-21T18:00:00Z"); // 13:00 Madison
    await service("ping", {}, SERVICE.mail);
    await service("sync.heartbeat", { project: "mail-transport", version: "cold", triggers: [] }, SERVICE.mail);
    await service("mail.claim", CLAIM, SERVICE.mail);
    await service("mail.uncertainList", {}, SERVICE.mail);
    const drained = await service("sync.pull", { cursor: null, limit: 2000 }, SERVICE.sync);
    const pullBody = { cursor: drained.cursor, cursors: drained.cursors, topics: Object.keys(drained.cursors), limit: 2000 };
    assert.deepEqual((await service("sync.pull", pullBody, SERVICE.sync)).changes, []);
    const files = await service("files.pending", { limit: 5 }, SERVICE.files);
    assert.deepEqual(files.files, [], "no upload waits in the fixtures, so files.pending can go quiet");
    let idCursor = null;
    for (let page = 0; page < 50; page += 1) {
      const r = await service("identity.pull", { cursor: idCursor, limit: 200 }, SERVICE.identity);
      idCursor = r.cursor;
      if (!r.more) break;
    }
    assert.deepEqual((await service("identity.pull", { cursor: idCursor, limit: 200 }, SERVICE.identity)).changes, []);
    const tomb = await service("identity.tombstones", { cursor: "0" }, SERVICE.identity);
    await service("identity.tombstones", { cursor: tomb.cursor }, SERVICE.identity);
    const ledger = await service("identity.ledger", { cursor: "0" }, SERVICE.identity);
    await service("identity.ledger", { cursor: ledger.cursor }, SERVICE.identity);

    /* Cold: past the thirty-second ban-list cache and any shorter in-process cache, well inside
     * every timer's cadence. Each repeat is the production shape — minutes after the last call,
     * nothing written since — and must not touch the database at all. */
    clock += 61 * 1000;
    await cold("ping", () => service("ping", {}, SERVICE.mail));
    await cold("sync.heartbeat", () => service("sync.heartbeat", { project: "mail-transport", version: "cold", triggers: [] }, SERVICE.mail));
    await cold("mail.claim", () => service("mail.claim", CLAIM, SERVICE.mail));
    await cold("mail.uncertainList", () => service("mail.uncertainList", {}, SERVICE.mail));
    await cold("sync.pull", () => service("sync.pull", pullBody, SERVICE.sync));
    await cold("sync.ack", () => service("sync.ack", { ...pullBody, appliedCount: 0, errors: [] }, SERVICE.sync));
    await cold("files.pending", () => service("files.pending", { limit: 5 }, SERVICE.files));
    await cold("identity.pull", () => service("identity.pull", { cursor: idCursor, limit: 200 }, SERVICE.identity));
    await cold("identity.ack", () => service("identity.ack", { cursor: idCursor, appliedCount: 0, errors: [] }, SERVICE.identity));
    await cold("identity.tombstones", () => service("identity.tombstones", { cursor: tomb.cursor }, SERVICE.identity));
    await cold("identity.ledger", () => service("identity.ledger", { cursor: ledger.cursor }, SERVICE.identity));
    const callers = await callerRows();
    assert.ok(callers.some((r) => r.callerId === "netlify-worker" && r.known), "the worker tick named itself");
    assert.ok(callers.some((r) => r.callerId === "mail-transport" && r.action === "mail.claim" && r.known), "the signed mail door named its caller");
  } finally {
    useCallerLog();
    useAdapter(db.adapter);
  }
});

/* Junk refused before anything is looked at (burn hunt, 11 December 2026): an unknown
 * address, an unknown action, a cross-site or malformed body and an unsigned service call
 * each used to write an audit row after the answer — two statements a turn, so a scanner
 * under the edge rate limit held the database awake flat. With a production-shaped
 * context (waitUntil collected and awaited), each must now run zero statements and still
 * carry its error reference; the log line is the record for these. */
test("junk requests answer with zero database statements", async () => {
  const { useAdapter } = await import("../netlify/lib/db.mjs");
  const { handle } = await import("../netlify/lib/router.mjs");
  let statements = 0;
  const counting = {
    kind: db.adapter.kind,
    async query(text, params) { statements += 1; return db.adapter.query(text, params); },
    async transaction(fn) { statements += 1; return db.adapter.transaction(fn); },
    async end() { return db.adapter.end(); },
  };
  useAdapter(counting);
  const ask = async (label, req, status) => {
    const later = [];
    statements = 0;
    const res = await handle(req, { waitUntil: (p) => later.push(p) });
    await Promise.all(later);
    assert.equal(res.status, status, label);
    const body = await res.json();
    assert.ok(body.reference, `${label} still carries its reference`);
    assert.equal(statements, 0, `${label} ran ${statements} statement(s)`);
  };
  try {
    await ask("unknown address", new Request("http://localhost:8888/api/made-up"), 404);
    await ask("unknown address, POST", new Request("http://localhost:8888/api/made-up", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), 404);
    await ask("wrong method", new Request("http://localhost:8888/api", { method: "DELETE" }), 405);
    await ask("unsigned service call", new Request("http://localhost:8888/api/service", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "ping" }) }), 401);
    await ask("unknown action", new Request("http://localhost:8888/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: JSON.stringify({ action: "made.up" }) }), 404);
    await ask("missing request header", new Request("http://localhost:8888/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "me" }) }), 403);
    await ask("malformed body", new Request("http://localhost:8888/api", { method: "POST", headers: { "content-type": "application/json", "x-spill-request": "1" }, body: "not json" }), 400);
  } finally {
    useAdapter(db.adapter);
  }
});

/* The recruitment state and the sign-in quotes are edge-cached for a minute like the other
 * public reads (burn hunt, 11 December 2026): answered no-store, each paid a rate-limit
 * write on every ask. The browser still stores nothing. */
test("recruitment and sign-in quotes carry the public edge cache", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  for (const path of ["/api/public/recruitment", "/api/public/signin"]) {
    const res = await handle(new Request(`http://localhost:8888${path}`));
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("netlify-cdn-cache-control") || "", /s-maxage=60/, `${path} is held at the edge for a minute`);
    assert.equal(res.headers.get("cache-control"), "no-store", `${path} is never stored by the browser`);
    await res.json();
  }
});

/* Burn hunt round 3 (11 December 2026): a made-up suffix on a public/auth
 * route is an unknown address (zero statements, no audit row); the public
 * edge copies are durable and vary only on parameters that change the
 * answer, so junk query strings share the one copy; the minute counts poll
 * and `me` no longer spoil clean marks; a settings mirror survives portal
 * activity and dies on its save; a known action refused before any session
 * writes no audit row; a made-up session cookie costs no statement. */
test("round 3: suffix junk, edge copies, poll spoiling, mirror, unauth audit", async () => {
  const { useAdapter } = await import("../netlify/lib/db.mjs");
  const { handle } = await import("../netlify/lib/router.mjs");
  let statements = 0;
  const counting = {
    kind: db.adapter.kind,
    async query(text, params) { statements += 1; return db.adapter.query(text, params); },
    async transaction(fn) { statements += 1; return db.adapter.transaction(fn); },
    async end() { return db.adapter.end(); },
  };
  const ask = async (req) => {
    const later = [];
    statements = 0;
    const res = await handle(req, { waitUntil: (p) => later.push(p) });
    await Promise.all(later);
    return { res, statements };
  };
  useAdapter(counting);
  try {
    for (const path of ["/api/public/bundle/made-up", "/api/public/intake/x", "/api/auth/login/x", "/api/public/apply/x"]) {
      const { res, statements: n } = await ask(new Request(`http://localhost:8888${path}`));
      assert.equal(res.status, 404, path);
      assert.equal(n, 0, `${path} ran ${n} statement(s)`);
      await res.json();
    }
    // A made-up session cookie on the portal-code route: refused unread.
    const junkCookie = await ask(new Request("http://localhost:8888/api/portal/app.js", { headers: { cookie: "__Host-spill_staff=junk; __Host-spill_platform=junk" } }));
    assert.equal(junkCookie.res.status, 404);
    assert.equal(junkCookie.statements, 0, "junk cookies ran statements");
    await junkCookie.res.json();

    // Edge copies: durable, and the vary names only real parameters.
    const bundle = await handle(new Request("http://localhost:8888/api/public/bundle?junk=1"));
    assert.match(bundle.headers.get("netlify-cdn-cache-control") || "", /durable/, "bundle copy is durable");
    assert.equal(bundle.headers.get("netlify-vary"), "query=spill_cache");
    await bundle.json();
    const catalog = await handle(new Request("http://localhost:8888/api/public/resources?q=x&junk=1"));
    assert.equal(catalog.headers.get("netlify-vary"), "query=q|category|page|pageSize");
    await catalog.json();
    const status = await handle(new Request("http://localhost:8888/api/status?junk=1"));
    assert.match(status.headers.get("netlify-cdn-cache-control") || "", /durable/, "status copy is durable");
    assert.equal(status.headers.get("netlify-vary"), "query=spill_cache");
    await status.json();
  } finally {
    useAdapter(db.adapter);
  }

  // The poll and `me` leave a clean mark standing; a write still spoils it.
  assert.equal((await claimMail()).woke, true, "first claim looks");
  assert.equal((await claimMail()).woke, false, "sealed");
  assert.equal((await api("notify.summary", {}, { cookie: tech })).ok, true);
  assert.equal((await api("me", {}, { cookie: tech })).ok, true);
  assert.equal((await claimMail()).woke, false, "the poll and me do not spoil the mark");
  assert.equal((await api("ops.health", {}, { cookie: tech })).ok, true);
  assert.equal((await claimMail()).woke, true, "another portal action still spoils it");

  // A settings mirror survives activity; its save spoils it.
  const { getSetting, setSetting } = await import("../netlify/lib/settings.mjs");
  const { markActivity } = await import("../netlify/lib/quiet.mjs");
  await setSettingRaw("alerts.quiet_days", 3);
  assert.equal(await getSetting(viaPool(), "alerts.quiet_days", 0), 3, "first read mirrors");
  await markActivity("fictional write");
  useAdapter(counting);
  try {
    statements = 0;
    assert.equal(await getSetting(viaPool(), "alerts.quiet_days", 0), 3);
    assert.equal(statements, 0, "mirror answered after activity with no statement");
  } finally {
    useAdapter(db.adapter);
  }
  await setSetting(viaPool(), "alerts.quiet_days", 4, { actorId: null, reason: "fictional" });
  assert.equal(await getSetting(viaPool(), "alerts.quiet_days", 0), 4, "the save spoiled the mirror");

  // A known action with no session: refused, log line only, no audit row.
  const audits = async () => (await sql(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'error.reference'`))[0].n;
  const beforeAudits = await audits();
  const refused = await api("me", {});
  assert.equal(refused.ok, false);
  assert.ok(refused.reference, "the reference still stands");
  assert.equal(await audits(), beforeAudits, "no audit row for an unauthenticated refusal");
});
