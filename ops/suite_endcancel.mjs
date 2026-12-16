/* ops/suite_endcancel.mjs — END / CANCEL AN EVENT (13 November 2026; his ruling of the same
 * day, 17:02 CST, on the email).
 *
 * What is proved here, each in a numbered section, every person and event fictional
 * (example.org cannot receive email):
 *   1 · A CANCEL EMAILS EVERYONE SIGNED UP, ONCE EACH. A future event with its own sign-up:
 *       one member signed up for two shifts, another for one. Cancelling it marks the event
 *       cancelled with who and when on the record, queues exactly one ev_cancel email per
 *       signed-up member — approved, from directors@, naming the event and its day and times
 *       and saying it is cancelled — and the sender takes them only while it runs as
 *       directors@. The sign-up, setup and credit records are byte-identical afterwards,
 *       and no other kind of email was queued by the cancel.
 *   2 · A CANCEL WITH NOBODY SIGNED UP QUEUES NOTHING, and still marks the event cancelled.
 *   3 · AN END SENDS NOTHING, EVER: an event under way (with sign-ups) and an event already
 *       over both come back ended, with no email of any kind queued.
 *   4 · NEVER TWICE, AND THE NEIGHBOURS HOLD. A second End / Cancel on a closed event is
 *       refused in plain words and queues nothing more; Hide refuses a closed event too and
 *       leaves its state alone; a copy of a cancelled event starts open, with no stamp and
 *       no email; Hide still works on an ordinary event.
 *   5 · WHO MAY — through the real router. A plain member is refused and the event is
 *       untouched; a member holding the events grant (the grant that names Hide's other
 *       door) can cancel; a director can; signed out is the router's session answer.
 *   6 · THE BULK SENDING HOLD TAKES A CANCELLATION BURST WHOLE. Twelve members signed up:
 *       the twelve emails are held by the burst guard at the claim, none is handed out,
 *       and approving the queue lets the same twelve go.
 *   7 · ONE EVENT AT A TIME. Closing one member of a series leaves the other published.
 *
 *   node ops/suite_endcancel.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an
 * in-memory Postgres (BSI_LOCAL_DB); it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.VOL_BACKUP_KEY;
process.env.MAIL_TRANSPORT_KEY = "suite-endcancel-key";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_endcancel: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nEnd / Cancel — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const V = (await imp("netlify/actions/volunteer.mjs")).volunteerRoutes;
const VC = await imp("netlify/lib/volcore.mjs");
const { readEventOne } = await imp("netlify/lib/evstore.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

const DIR = "endcancel.director@example.org", SUPER = "endcancel.super@example.org";
const AVA = "endcancel.ava@example.org", BEN = "endcancel.ben@example.org";
const GRANT = "endcancel.grant@example.org", PLAIN = "endcancel.plain@example.org";
const CAST = [[DIR, "Endcancel Director", "director", {}], [SUPER, "Endcancel Super", "super", {}],
  [AVA, "Endcancel Ava", "member", {}], [BEN, "Endcancel Ben", "member", {}],
  [GRANT, "Endcancel Grant", "member", { grants: ["events"] }], [PLAIN, "Endcancel Plain", "member", {}]];
const BURST = [];
for (let i = 1; i <= 12; i++) {
  const u = "endcancel.burst" + String(i).padStart(2, "0") + "@example.org";
  BURST.push(u); CAST.push([u, "Burst Member " + i, "member", {}]);
}
for (const [u, n, t, profile] of CAST)
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify(profile)}::jsonb)`;
const sess = (u) => { const t = (CAST.find((x) => x[0] === u) || [u, "", "member"])[2]; return { u, t, a: t !== "member" }; };
const TYPE = (await eventRoutes.events.run({ body: {}, session: sess(DIR) })).types[0].id;
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const saveEvent = async (e, vol) => eventRoutes.adminSaveEvent.run({ body: { event: { location: "Fictional Room 1", type: TYPE, tags: [], ...e }, ...(vol ? { vol } : {}) }, session: sess(DIR) });
const fixedSetup = (tag, roles) => ({ roles: roles.map((r) => ({ id: "r" + tag + r, name: "Greeter " + r, shifts: [{ id: "s" + tag + r, kind: "fixed", from: { at: "start", min: 0, day: 0 }, to: { at: "end", min: 0, day: 0 }, capacity: 4 }] })) });
const evRows = async (eventId) => sql`SELECT * FROM mail_outbox WHERE kind = 'ev_cancel' AND ref_event = ${eventId} ORDER BY to_addr`;
const otherRows = async () => sql`SELECT id, kind, username, to_addr, state, subject, body FROM mail_outbox WHERE kind <> 'ev_cancel' ORDER BY id`;
const snapVol = async () => JSON.stringify({
  signups: await sql`SELECT * FROM vol_signups ORDER BY id`,
  setups: await sql`SELECT * FROM vol_setups ORDER BY event_id`,
  credits: await sql`SELECT * FROM vol_credits ORDER BY id`,
});
const seedSignup = async (id, eventId, who, date, start, end) => sql`
  INSERT INTO vol_signups (id, event_id, role_id, shift_id, role_name, username, status, date, start_time, end_date, end_time, starts_at, ends_at, request_key)
  VALUES (${id}, ${eventId}, 'rseed', 'sseed', 'Greeter', ${who}, 'active', ${date}, ${start}, ${date}, ${end},
          (${date} || 'T' || ${start} || ':00Z')::timestamptz, (${date} || 'T' || ${end} || ':00Z')::timestamptz, '')`;

/* ---------------------------------------------------------------- 1 */
head("1 · A cancel emails everyone signed up, once each — and changes no record");
const c1 = await saveEvent({ name: "Fictional Cancel Event", date: day(30), start: "18:00", end: "19:30" },
  { mode: "volunteer", setup: fixedSetup("cancel01", ["a", "b"]) });
const ev1 = c1.savedId;
check("the event was created with its own sign-up", !!ev1, J(c1));
const su1 = await V.volSignUp.run({ body: { id: ev1, roleId: "rcancel01a", shiftId: "scancel01a", key: "kecancel0001" }, session: sess(AVA) });
const su2 = await V.volSignUp.run({ body: { id: ev1, roleId: "rcancel01b", shiftId: "scancel01b", key: "kecancel0002", acceptOverlap: true }, session: sess(AVA) });
const su3 = await V.volSignUp.run({ body: { id: ev1, roleId: "rcancel01a", shiftId: "scancel01a", key: "kecancel0003" }, session: sess(BEN) });
check("Ava signed up for two shifts and Ben for one", su1.ok !== false && su2.ok !== false && su3.ok !== false,
  J({ su1: su1.error, su2: su2.error, su3: su3.error }));
const volBefore = await snapVol();
const otherBefore = JSON.stringify(await otherRows());
const closed1 = await eventRoutes.adminEndCancelEvent.run({ body: { id: ev1 }, session: sess(DIR) });
check("the answer names the outcome: cancelled", closed1.ok === true && closed1.closed === "cancelled", J(closed1.error || closed1.closed));
check("the answer counts the emails: two people, not three shifts", closed1.emailed === 2, J(closed1.emailed));
const rec1 = await readEventOne(ev1);
check("the record carries the state and its stamp", rec1.status === "cancelled" && rec1.closedBy === DIR && !!rec1.closedAt, J({ status: rec1.status, closedBy: rec1.closedBy }));
const rows1 = await evRows(ev1);
check("exactly one cancellation email per signed-up member", rows1.length === 2 &&
  rows1.map((r) => r.to_addr).join(",") === [AVA, BEN].sort().join(","), J(rows1.map((r) => r.to_addr)));
check("each is approved as queued, from the usual sender, under the event",
  rows1.every((r) => r.state === "approved" && r.reply_to === VC.VOL_SENDER && r.from_name === VC.VOL_FROM_NAME && r.ref_event === ev1));
check("each names the event and its day, and says it is cancelled",
  rows1.every((r) => r.subject === "Cancelled: Fictional Cancel Event" && r.body.includes("Fictional Cancel Event") &&
    r.body.includes("has been cancelled") && /day|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/.test(r.body)), J(rows1[0] && rows1[0].body));
check("each carries its never-twice key", rows1.every((r) => r.dedupe_key === "evcancel:" + ev1 + ":" + r.username));
check("the sign-up, setup and credit records are byte-identical after the cancel", (await snapVol()) === volBefore);
check("no other kind of email was queued by the cancel", JSON.stringify(await otherRows()) === otherBefore);
const memberList = await eventRoutes.events.run({ body: {}, session: sess(AVA) });
check("a member's event list no longer carries it", !(memberList.events || []).some((e) => e.id === ev1));
const dirList = await eventRoutes.events.run({ body: {}, session: sess(DIR) });
const dirRow = (dirList.events || []).find((e) => e.id === ev1);
check("a director's list carries it, with its stamp", !!dirRow && dirRow.status === "cancelled" && dirRow.closedBy === DIR);
const door = (op, extra) => mailRoutes.mailTransport.run({
  body: Object.assign({ key: "suite-endcancel-key", op, account: VC.VOL_SENDER, version: 2 }, extra || {}), session: null });
const doorOther = (op, extra) => mailRoutes.mailTransport.run({
  body: Object.assign({ key: "suite-endcancel-key", op, account: "someone-else@example.org", version: 2 }, extra || {}), session: null });
const claimOther = await doorOther("claim", { max: 10 });
check("a sender running as another account is handed none of them",
  !(claimOther.emails || []).some((e) => rows1.some((r) => r.id === e.id)), J((claimOther.emails || []).length));
const claim1 = await door("claim", { max: 10 });
const got1 = (claim1.emails || []).filter((e) => rows1.some((r) => r.id === e.id));
check("the sender, running as directors@, is handed both, replying to directors@",
  got1.length === 2 && got1.every((e) => e.replyTo === VC.VOL_SENDER && e.subject === "Cancelled: Fictional Cancel Event"), J(got1.map((e) => e.id)));

/* ---------------------------------------------------------------- 2 */
head("2 · A cancel with nobody signed up queues nothing");
const c2 = await saveEvent({ name: "Fictional Empty Event", date: day(31), start: "10:00", end: "11:00" });
const closed2 = await eventRoutes.adminEndCancelEvent.run({ body: { id: c2.savedId }, session: sess(DIR) });
check("it still cancels, and says nobody was emailed",
  closed2.ok === true && closed2.closed === "cancelled" && closed2.emailed === 0, J(closed2.error || closed2.emailed));
check("and the outbox holds no cancellation email for it", (await evRows(c2.savedId)).length === 0);

/* ---------------------------------------------------------------- 3 */
head("3 · An end sends nothing, ever");
const c3 = await saveEvent({ name: "Fictional Underway Event", date: day(0), start: "00:01", end: "23:59" });
await sql`INSERT INTO vol_setups (event_id, state, config) VALUES (${c3.savedId}, 'open', ${JSON.stringify({ roles: [] })}::jsonb)`;
await seedSignup("vs-ec-underway-1", c3.savedId, AVA, day(0), "10:00", "12:00");
await seedSignup("vs-ec-underway-2", c3.savedId, BEN, day(0), "10:00", "12:00");
const closed3 = await eventRoutes.adminEndCancelEvent.run({ body: { id: c3.savedId }, session: sess(DIR) });
check("an event under way is ended, with sign-ups standing", closed3.ok === true && closed3.closed === "ended" && closed3.emailed === 0,
  J(closed3.error || closed3.closed));
check("…and no email was queued for it", (await evRows(c3.savedId)).length === 0 &&
  (await readEventOne(c3.savedId)).status === "ended");
const c4 = await saveEvent({ name: "Fictional Past Event", date: day(-7), start: "10:00", end: "11:00" });
const closed4 = await eventRoutes.adminEndCancelEvent.run({ body: { id: c4.savedId }, session: sess(DIR) });
check("an event already over is ended too, silently", closed4.ok === true && closed4.closed === "ended" && (await evRows(c4.savedId)).length === 0);

/* ---------------------------------------------------------------- 4 */
head("4 · Never twice — and the neighbours hold");
const again = await eventRoutes.adminEndCancelEvent.run({ body: { id: ev1 }, session: sess(DIR) });
check("a second End / Cancel is refused in plain words", again.ok === false && /already been cancelled/.test(again.error || ""), J(again.error));
check("…and queues nothing more", (await evRows(ev1)).length === 2);
const hideClosed = await eventRoutes.adminHideEvent.run({ body: { id: ev1 }, session: sess(DIR) });
check("Hide refuses a closed event and leaves its state alone",
  hideClosed.ok === false && (await readEventOne(ev1)).status === "cancelled", J(hideClosed.error));
const dup = await eventRoutes.adminDuplicateEvent.run({ body: { id: ev1 }, session: sess(DIR) });
const dupRow = (dup.events || []).find((e) => e.name === "Fictional Cancel Event (copy)");
check("a copy of a cancelled event starts open, with no closed stamp",
  !!dupRow && dupRow.status === "published" && !dupRow.closedBy && !dupRow.closedAt, J(dupRow && dupRow.status));
check("…and the copy queued no email", (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind = 'ev_cancel' AND ref_event = ${dupRow ? dupRow.id : ""}`)[0].n === 0);
const c5 = await saveEvent({ name: "Fictional Ordinary Event", date: day(32), start: "10:00", end: "11:00" });
const hid5 = await eventRoutes.adminHideEvent.run({ body: { id: c5.savedId }, session: sess(DIR) });
check("Hide still works on an ordinary event", hid5.ok === true && (await readEventOne(c5.savedId)).status === "withdrawn");

/* ---------------------------------------------------------------- 5 */
head("5 · Who may — through the real router");
async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _text: text }; } catch { return { ok: false, error: text, _text: text }; }
}
const cookies = {};
for (const [u, , t] of CAST) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${u} agrees to the notice`, false, agreed._text);
}
const c6 = await saveEvent({ name: "Fictional Router Event", date: day(33), start: "10:00", end: "11:00" });
const plainTry = await post("adminEndCancelEvent", { id: c6.savedId }, cookies[PLAIN]);
check("a plain member — no hide permission — is refused", plainTry.ok === false, plainTry._text.slice(0, 160));
check("…and the event is untouched", (await readEventOne(c6.savedId)).status === "published");
const grantTry = await post("adminEndCancelEvent", { id: c6.savedId }, cookies[GRANT]);
check("a member holding the events grant can cancel — the same people who can hide today",
  grantTry.ok === true && grantTry.closed === "cancelled", grantTry._text.slice(0, 160));
const c7 = await saveEvent({ name: "Fictional Router Event Two", date: day(34), start: "10:00", end: "11:00" });
const dirTry = await post("adminEndCancelEvent", { id: c7.savedId }, cookies[DIR]);
check("a director can, through the router", dirTry.ok === true && dirTry.closed === "cancelled", dirTry._text.slice(0, 160));
const anonTry = await post("adminEndCancelEvent", { id: c7.savedId }, "");
check("signed out is the router's session answer", anonTry.ok === false && anonTry.auth === true, anonTry._text.slice(0, 160));

/* ---------------------------------------------------------------- 6 */
head("6 · The bulk Sending Hold takes a cancellation burst whole");
await sql`DELETE FROM mail_outbox`;
const c8 = await saveEvent({ name: "Fictional Burst Event", date: day(35), start: "18:00", end: "19:00" },
  { mode: "volunteer", setup: fixedSetup("c8", ["a"]) });
for (let i = 0; i < BURST.length; i++)
  await seedSignup("vs-ec-burst-" + (i + 1), c8.savedId, BURST[i], day(35), "18:00", "19:00");
const closed8 = await eventRoutes.adminEndCancelEvent.run({ body: { id: c8.savedId }, session: sess(DIR) });
check("the cancel queued one email for each of the twelve", closed8.ok === true && closed8.emailed === 12, J(closed8.emailed));
const claimBurst = await door("claim", { max: 20 });
check("the claim hands out none of the twelve — the burst is held whole",
  !(claimBurst.emails || []).some((e) => e.subject === "Cancelled: Fictional Burst Event"), J((claimBurst.emails || []).length));
const heldRows = await evRows(c8.savedId);
check("all twelve stand held for approval, still approved underneath",
  heldRows.length === 12 && heldRows.every((r) => r.held_by === "burst-hold" && r.state === "approved"),
  J(heldRows.map((r) => r.held_by)));
const released = await mailRoutes.adminMailBurstSet.run({ body: { all: true, to: "approve" }, session: sess(SUPER) });
check("Release All lets them go", released.ok === true && released.changed === 12, J(released.changed));
const claimAfter = await door("claim", { max: 20 });
const gotBurst = (claimAfter.emails || []).filter((e) => e.subject === "Cancelled: Fictional Burst Event");
check("the next claim hands out the same twelve", gotBurst.length === 12, J(gotBurst.length));

/* ---------------------------------------------------------------- 7 */
head("7 · One event at a time");
const s1 = await saveEvent({ name: "Fictional Series One", date: day(40), start: "10:00", end: "11:00", series: "srendcancel01", seriesUntil: day(47) });
const s2 = await saveEvent({ name: "Fictional Series Two", date: day(47), start: "10:00", end: "11:00", series: "srendcancel01", seriesUntil: day(47) });
const closedS1 = await eventRoutes.adminEndCancelEvent.run({ body: { id: s1.savedId }, session: sess(DIR) });
check("one member of a series cancels", closedS1.ok === true && closedS1.closed === "cancelled", J(closedS1.error || closedS1.closed));
check("…and the other member of the series is untouched", (await readEventOne(s2.savedId)).status === "published");

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
