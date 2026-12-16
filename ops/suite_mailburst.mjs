#!/usr/bin/env node
/*
 * suite_mailburst.mjs — THE BURST HOLD: more than 10 emails about to go out within 5 minutes are
 * held whole for approval, never sent, until an admin approves them in Admin › Mail.
 *
 * The owner's words (12 November 2026): "a hold where if more than 10 messages are about to be
 * sent in less than 5 minutes, they are placed in a queue to double check and approve; this can be
 * turned off in settings" — and, on the whole-burst rule: "No. If there are about to be more than
 * 10 emails then ALL of them go to the queue."
 *
 * The guard this file rides on (netlify/actions/mail.mjs, "THE BURST HOLD"): every email leaves by
 * one of two doors — the Send press (approveMail) for manual kinds and the transport claim for
 * everything — and both doors count BEFORE anything goes out: at the press, the rows the press
 * makes due at once; at the claim, the whole due pool against the emails already out or on their
 * way inside the rolling 5-minute window. Over the limit, the whole burst is held under
 * held_by = "burst-hold" (the mail-flatten hold's own flag), and the Held for Approval queue
 * (adminMailBurst, adminMailBurstSet) works it: Approve one, Discard one, or Release All — an
 * approval marks the email so the guard never holds that email again. The setting is the mail
 * setting burstHold (on by default); the numbers are constants, not settings.
 *
 * The shape: in-process like suite_mailcenter — the local PGlite store, migrations applied by the
 * runner, the routes imported and called with their normal shapes, the transport driven through
 * its own public door. Real rows in mail_outbox the whole way; nothing is sent anywhere (the
 * result op is the sender script's half of the door, exactly as suite_mail drives it).
 *
 *   1 the setting: on by default, saved as a mail setting, refuses a value that is not a choice
 *   2 a burst of 12 at the claim: all 12 held, 0 handed out, the queue lists them with their rows
 *   3 approve one: it alone sends; the other 11 stay held behind a hot window
 *   4 Release All: the rest go out, the queue empties
 *   5 discard: the email is closed as removed and never sends; a fresh one beside a hot window
 *     stays held until approved, then sends in that same window
 *   6 the switch off: a burst of 12 all send, nothing is queued
 *   7 spaced sends are never held: a window that has closed lets everything through
 *   8 the press is counted as a batch: 12 due at once are approved, then held whole; a small
 *     press of 3 sends untouched
 *   9 a hold survives the switch going off: nothing auto-sends until it is released
 *  10 one at a time: under the limit everything sends; the moment a later batch would cross it,
 *     the still-unsent batch is held (what already went out cannot be pulled back)
 *  11 the client carries the queue and the switch (source level, as the rig covers the render)
 *  12 the burst exemption (13 December 2026, Nicholas's ruling): a run the site woke — it says
 *     via: "wake" (sender version 5) — sends a 50-message burst in full, holds nothing, and the
 *     set-aside hold is answered in the claim and beaten where the wake's beats live; the same
 *     queue under a hand run (no via, or via: "hand") is held whole, exactly as before
 *
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection and sends
 * no email.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-burst-in-process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const imp = (p) => import(path.join(HERE, "..", p));

if (process.argv.length > 2) { console.log("suite_mailburst: REFUSED — it takes no arguments"); process.exit(0); }

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("  FAIL " + msg); } };
const eq = (a, b, msg) => ok(a === b, msg + " (got " + JSON.stringify(a) + ", want " + JSON.stringify(b) + ")");

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet, kvGet, kvDel } = await imp("netlify/lib/store.mjs");
const T = await imp("netlify/lib/mailtpl.mjs");
const VC = await imp("netlify/lib/volcore.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");

const KEY = process.env.MAIL_TRANSPORT_KEY;
const SU = VC.VOL_SENDER;                                   // the super admin on the owners list
const sS = { u: SU, t: "super", a: true };

const door = (op, extra) => mailRoutes.mailTransport.run({
  body: Object.assign({ key: KEY, op, account: VC.VOL_SENDER, version: 2 }, extra || {}), session: null });
const run = (route, body, session) => mailRoutes[route].run({ body: body || {}, session: session || sS });

/* Drive the claim like the sender script: take what is handed out, report each as sent. */
const claimSend = async () => {
  const c = await door("claim", { max: 10 });
  const out = [];
  for (const e of (c.emails || [])) { await door("result", { id: e.id, lease: c.lease, outcome: "sent" }); out.push(e.id); }
  return out;
};
/* The same drive, as a run the site woke: sender version 5 says via: "wake" on every call when
   the wake's own door started the run. The claim itself is returned too, for its answer. */
const claimSendWake = async () => {
  const c = await door("claim", { max: 10, via: "wake" });
  const out = [];
  for (const e of (c.emails || [])) { await door("result", { id: e.id, lease: c.lease, outcome: "sent" }); out.push(e.id); }
  return { claim: c, sent: out };
};
const burst = () => run("adminMailBurst", {});
const burstSet = (body) => run("adminMailBurstSet", body);
const clearOutbox = () => sql`DELETE FROM mail_outbox`;
const countHeld = async () => (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox
  WHERE state = 'approved' AND held_by = 'burst-hold' AND held_at IS NOT NULL`)[0].n;
const countSent = async () => (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE state = 'sent'`)[0].n;
const countNotApproved = async () => (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE state <> 'approved'`)[0].n;
const countRowState = async (id, state) => (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox
  WHERE id = ${id} AND state = ${state}`)[0].n;

let seq = 0;
const nid = () => "m-bb" + String(++seq).padStart(10, "0");
const seedRow = async (to, state, extra) => {
  const x = Object.assign({ minutesAgo: 0, kind: "welcome", subject: "Fictional mail " + seq, meta: {} }, extra || {});
  const id = nid();
  /* mail_outbox.username is a foreign key into people — every fictional recipient exists. */
  await sql`INSERT INTO people (username, name, tier) VALUES (${to}, 'Fictional Person', 'member')
            ON CONFLICT (username) DO NOTHING`;
  await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at,
                                     send_after, sent_at, meta, reply_to, from_name, subject, html, body)
            VALUES (${id}, ${x.kind}, ${to}, ${to}, ${state}, ${SU}, ${SU}, NOW() - (${x.minutesAgo} * INTERVAL '1 minute'),
                    NOW() - INTERVAL '1 minute',
                    CASE WHEN ${state} = 'sent' THEN NOW() - (${x.minutesAgo} * INTERVAL '1 minute') ELSE NULL END,
                    ${JSON.stringify(x.meta)}::jsonb, ${VC.VOL_SENDER}, ${VC.VOL_FROM_NAME}, ${x.subject}, '<p>Fictional.</p>', 'Fictional.')`;
  return id;
};
const seedApproved = (n) => Promise.all(Array.from({ length: n }, (_, i) => seedRow("member" + (i + 1) + "@example.org", "approved")));
const seedSentAgo = (n, minutesAgo) => Promise.all(Array.from({ length: n }, (_, i) => seedRow("past" + (i + 1) + "@example.org", "sent", { minutesAgo })));

try {
  /* One super (the sender account, an email owner) and the mail settings, clean. The owners
     list alone is not enough — isEmailOwner also asks people for an active super of that name. */
  await sql`INSERT INTO people (username, name, tier) VALUES (${SU}, 'Fictional Sender', 'super')
            ON CONFLICT (username) DO NOTHING`;
  await kvSet("email_owner_accounts", [SU]);
  await kvDel("mail_settings");
  await kvDel("mail_hold");

  /* ============ 1 · the setting ============ */
  eq(T.mailEffective({}).burstHold, "on", "the burst hold is on by default");
  const bad = await run("adminMailSettings", { settings: { burstHold: "whenever" } });
  ok(bad && !bad.ok, "a value that is not on-or-off is refused");
  ok((await run("adminMailSettings", { settings: { burstHold: "off" } })).ok === true, "the switch saves off");
  eq(T.mailEffective(await kvGet("mail_settings", {})).burstHold, "off", "off is what takes effect");
  ok((await run("adminMailSettings", { settings: { burstHold: "on" } })).ok === true, "the switch saves back on");

  /* ============ 2 · a burst of 12 is held whole ============ */
  await clearOutbox();
  const ids12 = await seedApproved(12);
  eq((await door("check")).due, 12, "the check sees the 12 due");
  const c1 = await door("claim", { max: 10 });
  eq((c1.emails || []).length, 0, "the claim hands out nothing from an over-limit burst");
  eq(await countHeld(), 12, "all 12 are held under the guard's marker");
  eq(await countNotApproved(), 0, "nothing was sent, removed, or altered");
  const q1 = await burst();
  eq(q1.total, 12, "the queue lists all 12");
  ok(q1.emails[0].to && q1.emails[0].subject && q1.emails[0].kind === "welcome" && q1.emails[0].heldAt && q1.emails[0].code,
     "a queue row carries recipient, subject, kind, when it was held, and its ID");
  eq((await door("claim", { max: 10 })).emails.length, 0, "a second claim still hands out nothing");

  /* ============ 3 · approve one: it alone sends ============ */
  const one = ids12[2];
  eq((await burstSet({ ids: [one], to: "approve" })).changed, 1, "one approval is taken");
  const got1 = await claimSend();
  eq(got1.length === 1 && got1[0] === one, true, "the approved email is the one that goes out");
  eq(await countRowState(one, "sent"), 1, "and it is marked sent");
  eq((await burst()).total, 11, "the other 11 stay in the queue");
  eq((await claimSend()).length, 0, "and nothing else slips out behind it");

  /* ============ 4 · Release All ============ */
  eq((await burstSet({ all: true, to: "approve" })).changed, 11, "Release All takes the whole queue");
  eq((await burst()).total, 0, "the queue is empty");
  const rest = (await claimSend()).concat(await claimSend());
  eq(rest.length, 11, "all 11 send (the sender's own pace, ten at a time)");
  eq(await countSent(), 12, "all 12 of the burst are sent in the end");

  /* ============ 5 · discard, and a fresh email beside a hot window ============ */
  await clearOutbox();
  await seedSentAgo(10, 0);
  const two = await seedApproved(2);
  eq((await claimSend()).length, 0, "two more on top of ten just-sent are held, not sent");
  eq((await burst()).total, 2, "both wait in the queue");
  eq((await burstSet({ ids: [two[0]], to: "discard" })).changed, 1, "one discard is taken");
  eq(await countRowState(two[0], "removed"), 1, "the discarded email is closed as removed");
  eq((await claimSend()).length, 0, "it never sends");
  eq((await burst()).total, 1, "the other still waits — the window is still hot");
  eq((await burstSet({ ids: [two[1]], to: "approve" })).changed, 1, "it is approved");
  eq((await claimSend()).length, 1, "and an approved email sends even inside a hot window");

  /* ============ 6 · the switch off ============ */
  await clearOutbox();
  ok((await run("adminMailSettings", { settings: { burstHold: "off" } })).ok === true, "the switch goes off");
  await seedApproved(12);
  const off = (await claimSend()).concat(await claimSend());
  eq(off.length, 12, "with the switch off, a burst of 12 all send");
  eq((await burst()).total, 0, "and nothing is queued");
  ok((await run("adminMailSettings", { settings: { burstHold: "on" } })).ok === true, "the switch goes back on");

  /* ============ 7 · spaced sends are never held ============ */
  await clearOutbox();
  await seedSentAgo(10, 10);
  await seedApproved(3);
  eq((await claimSend()).length, 3, "sends ten minutes old no longer count: 3 go out");
  eq((await burst()).total, 0, "nothing was held");
  await clearOutbox();
  await seedSentAgo(6, 6);
  await seedApproved(4);
  eq((await claimSend()).length, 4, "six sends six minutes ago plus four new ones: all four go out");
  eq((await burst()).total, 0, "still nothing held");

  /* ============ 8 · the press is counted as a batch ============ */
  await clearOutbox();
  const pend = [];
  for (let i = 0; i < 12; i++) pend.push(await seedRow("press" + (i + 1) + "@example.org", "pending", { subject: "" }));
  const press = await run("adminMailSend", { ids: pend });
  eq(press.approved, 12, "the press approves all 12, as today");
  eq(press.held, 12, "and the whole burst is held at the press");
  eq((await claimSend()).length, 0, "so the claim hands out nothing");
  eq((await burst()).total, 12, "the 12 wait in the queue");
  eq((await burstSet({ all: true, to: "approve" })).changed, 12, "Release All takes them");
  eq((await claimSend()).concat(await claimSend()).length, 12, "and all 12 send");
  await clearOutbox();
  const pend3 = [];
  for (let i = 0; i < 3; i++) pend3.push(await seedRow("small" + (i + 1) + "@example.org", "pending", { subject: "" }));
  const press3 = await run("adminMailSend", { ids: pend3 });
  eq(press3.approved, 3, "a small press approves its 3");
  eq(press3.held, 0, "and holds none of them");
  eq((await claimSend()).length, 3, "they send as today");

  /* ============ 9 · a hold survives the switch going off ============ */
  await clearOutbox();
  await seedApproved(12);
  eq((await claimSend()).length, 0, "the burst is held");
  eq((await burst()).total, 12, "12 wait");
  ok((await run("adminMailSettings", { settings: { burstHold: "off" } })).ok === true, "the switch goes off");
  eq((await claimSend()).length, 0, "turning the switch off sends nothing on its own");
  eq((await burst()).total, 12, "the 12 still wait for an admin");
  eq((await burstSet({ all: true, to: "approve" })).changed, 12, "Release All still works with the switch off");
  eq((await claimSend()).concat(await claimSend()).length, 12, "and then all 12 send");
  ok((await run("adminMailSettings", { settings: { burstHold: "on" } })).ok === true, "the switch is left on, as found");

  /* ============ 10 · one at a time, then over the line ============ */
  await clearOutbox();
  await seedApproved(8);
  eq((await claimSend()).length, 8, "eight at a time is under the limit: all send");
  await seedApproved(5);
  eq((await claimSend()).length, 0, "five more inside the same window would cross it: the still-unsent five are held");
  eq(await countSent(), 8, "the eight that went out stay out — a sent email cannot be pulled back");
  eq((await burst()).total, 5, "the five wait for approval");

  /* ============ 11 · the client's half is present ============ */
  const app = fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "app.js"), "utf8");
  ok(app.includes('action === "adminMailBurst"') && app.includes('action === "adminMailBurstSet"'), "the demo carries the queue's two handlers");
  ok(app.includes('edb("app:mc:burst-release-all", "Release All")'), "the queue's Release All is on the client");
  ok(app.includes('burstHold: document.getElementById("mc-burst-on")'), "the settings switch saves burstHold");
  ok(app.includes('function () { return fmt("srv:mail:burst-set"'), "the demo carries the queue's refusal wording");

  /* ============ 12 · the burst exemption: a woken run sends its set whole ============ */
  /* The beats need a store: an in-memory seam for this section only, removed after it. */
  const Q = await imp("netlify/lib/quiet.mjs");
  const mem = new Map();
  Q.useQuiet({ store: {
    get: async (k) => (mem.has(k) ? mem.get(k) : null),
    setJSON: async (k, v) => { mem.set(k, v); },
    delete: async (k) => { mem.delete(k); },
  }, now: () => Date.now() });
  await clearOutbox();
  await seedApproved(50);
  let wakeSent = [], firstBypass = null, firstBeat = null;
  for (let i = 0; i < 5; i++) {
    const r = await claimSendWake();
    if (i === 0) { firstBypass = r.claim.burstBypassed; firstBeat = await Q.beatOf("mailburst"); }
    wakeSent = wakeSent.concat(r.sent);
    eq(await countHeld(), 0, "wake claim " + (i + 1) + " of the drain holds nothing");
  }
  eq(wakeSent.length, 50, "a 50-message burst fired by a wake sends in full, ten a claim");
  eq(firstBypass, 50, "the first claim answers that the hold was set aside for the whole set");
  eq(await countSent(), 50, "all 50 are marked sent");
  eq((await burst()).total, 0, "the Held for Approval queue stays empty");
  ok(!!firstBeat && firstBeat.details && firstBeat.details.bypassed === 50 && firstBeat.details.via === "wake",
     "the bypass is beaten where the wake's beats live (hb/mailburst)");
  Q.useQuiet();

  /* The same queue under a hand run: the hold stands exactly as it did. */
  await clearOutbox();
  await seedApproved(50);
  const hand1 = await door("claim", { max: 10 });
  eq((hand1.emails || []).length, 0, "a hand run's first claim is handed nothing of the burst");
  eq(hand1.burstBypassed, undefined, "and its answer carries no bypass");
  eq(await countHeld(), 50, "the whole 50 wait under the guard's marker");
  eq(await countSent(), 0, "nothing is sent");
  eq((await door("claim", { max: 10, via: "hand" })).emails.length, 0,
     "a claim that says \"hand\" is held the same way");
  eq((await burstSet({ all: true, to: "approve" })).changed, 50, "Release All takes the held 50");
  let released = [];
  for (let i = 0; i < 5; i++) released = released.concat(await claimSend());
  eq(released.length, 50, "and once approved, the 50 go out on hand runs too");

  await kvDel("mail_settings");
} catch (e) {
  fail++; console.log("  FAIL threw: " + (e && e.message));
}
console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
