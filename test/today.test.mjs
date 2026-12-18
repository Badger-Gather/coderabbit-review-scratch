/* Today, the notification centre and the portal search: each person sees only work their own
 * capabilities open; nothing returned carries SPILL text, a reply or an address; reading or dismissing
 * an update never completes the work, doing it does; repeated updates to one SPILL group; a SPILL
 * someone else takes leaves the others' "needs action". Fictional people only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw, sessionFor, seedMasterAccount, cookieValue } from "./helpers.mjs";
import { newCase, caseDetail, screenAndClear, claim, RC } from "./flow.mjs";

let db;
const SECOND_RC = "sam.okafor@example.org";   // the second Response Coordinator
const SUPPORTER = "alex.moreno@example.org";
const LEAD = "priya.natarajan@example.org";
const MEMBERSHIP = "morgan.lee@example.org";
const S = {};

before(async () => {
  db = await freshDatabase();
  await loadApp();
  await seed();
  const { tx } = await import("../netlify/lib/db.mjs");
  const { seedFictionalTraining } = await import("../netlify/lib/domain/training.mjs");
  await tx((t) => seedFictionalTraining(t));
  await setSettingRaw("applications.open", true);
  await setSettingRaw("applications.review", "manual");
  await setSettingRaw("intake.enabled", true);
  await setSettingRaw("mail.mode", "paused");
});
after(async () => { await db.close(); await closeAdmin(); });

const today = async (who) => { const r = await api("work.today", {}, { cookie: await sessionFor(who) }); assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const itemFor = (r, key) => r.items.find((x) => x.key === key);
const notes = async (who) => { const r = await api("notify.list", {}, { cookie: await sessionFor(who) }); assert.equal(r.ok, true, JSON.stringify(r)); return r; };

test("a new SPILL is on the coordinators' Today, with its reference and nothing of what it says", async () => {
  S.c = await newCase({ email: "fictional.today@wisc.edu" });
  const r = await today(RC);
  const it = itemFor(r, `case:${S.c.caseId}`);
  assert.ok(it, "the new SPILL is listed");
  assert.equal(it.kind, "case.screen");
  assert.equal(it.state, "action");
  assert.equal(it.ref, S.c.spillId);
  assert.equal(it.owner, null, "nobody has it yet");
  assert.equal(it.href, `#/cases/${S.c.caseId}`);
  const raw = JSON.stringify(r);
  assert.ok(!raw.includes(S.c.message.slice(0, 40)), "no SPILL text");
  assert.ok(!raw.includes("fictional.today@wisc.edu"), "no address");
  assert.ok(r.counts.action >= 1);
  for (const who of [SUPPORTER, MEMBERSHIP]) assert.equal(itemFor(await today(who), `case:${S.c.caseId}`), undefined, `${who} does not see it`);
});

test("a SPILL's item carries when it was received, apart from when it was last acted on", async () => {
  const c = await newCase({ email: "fictional.today.received@wisc.edu" });
  const rows = await sql(`SELECT received_at FROM cases WHERE id = $1`, [c.caseId]);
  const it = itemFor(await today(RC), `case:${c.caseId}`);
  assert.ok(it, "the new SPILL is listed");
  assert.ok(it.receivedAt, "the received time is carried");
  assert.equal(new Date(it.receivedAt).getTime(), new Date(rows[0].received_at).getTime(), "and it is the SPILL's own received time");
});

test("reading and dismissing an update leave the work open; doing it moves it on", async () => {
  let n = await notes(SECOND_RC);
  const mine = n.notifications.find((x) => x.key === `case:${S.c.caseId}`);
  assert.ok(mine && mine.unread, "a new SPILL is an unread update");
  assert.ok(!JSON.stringify(n).includes(S.c.message.slice(0, 40)));
  const open = n.open;
  const cookie = await sessionFor(SECOND_RC);
  let r = await api("notify.read", { ids: [mine.id] }, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  n = await notes(SECOND_RC);
  assert.equal(n.notifications.find((x) => x.id === mine.id).unread, false);
  assert.equal(n.open, open, "reading does not complete the task");
  r = await api("notify.dismiss", { id: mine.id }, { cookie });
  n = await notes(SECOND_RC);
  assert.equal(n.notifications.find((x) => x.id === mine.id), undefined, "dismissed from the list");
  assert.equal(n.open, open, "dismissing does not resolve the work");
  assert.equal(itemFor(await today(SECOND_RC), `case:${S.c.caseId}`).state, "action");

  // The coordinator screens and clears it, then stops working on it: the same issue, a new step for anyone.
  // One row, two updates.
  await screenAndClear(S.c.caseId);
  const rcCookie = await sessionFor(RC);
  const held = await caseDetail(S.c.caseId, rcCookie);
  assert.equal((await api("coord.claim", { caseId: S.c.caseId, version: held.case.version, personId: null }, { cookie: rcCookie })).ok, true);
  n = await notes(SECOND_RC);
  const again = n.notifications.find((x) => x.key === `case:${S.c.caseId}`);
  assert.ok(again, "a change brings a dismissed update back");
  assert.equal(again.id, mine.id, "grouped on the same row");
  assert.equal(again.updates, 2);
  assert.equal(again.reason, "step");
  assert.equal(again.unread, true);
  assert.equal(again.kind, "case.offer");
  // The coordinator who did it is not told about their own change: doing it counts as having seen it.
  const rcNote = (await notes(RC)).notifications.find((x) => x.key === `case:${S.c.caseId}`);
  assert.equal(rcNote.unread, false);
  assert.equal(rcNote.kind, "case.offer");
});

test("a SPILL someone takes is theirs: everyone else sees who has it, and is told", async () => {
  const rc = await sessionFor(RC);
  const d = await caseDetail(S.c.caseId, rc);
  const claim = await api("coord.claim", { caseId: S.c.caseId, version: d.case.version }, { cookie: rc });
  assert.equal(claim.ok, true, JSON.stringify(claim));
  const mine = itemFor(await today(RC), `case:${S.c.caseId}`);
  assert.equal(mine.state, "action");
  assert.equal(mine.mine, true);
  const theirs = itemFor(await today(SECOND_RC), `case:${S.c.caseId}`);
  assert.equal(theirs.state, "waiting");
  assert.equal(theirs.waitingOn, "owner");
  assert.match(theirs.owner.name, /Jordan/);
  const note = (await notes(SECOND_RC)).notifications.find((x) => x.key === `case:${S.c.caseId}`);
  assert.equal(note.resolved, true);
  assert.equal(note.reason, "taken");
  assert.equal(note.unread, true, "a handoff is news");
});

test("flagged: leadership sees it first and urgent; supporters never see it", async () => {
  const c = await newCase({ email: "fictional.today.flag@wisc.edu" });
  const rc = await sessionFor(RC);
  const d = await caseDetail(c.caseId, rc);
  const f = await api("coord.flag", { caseId: c.caseId, version: d.case.version, reason: "Fictional: a safety concern.", urgency: "Urgent" }, { cookie: rc });
  assert.equal(f.ok, true, JSON.stringify(f));
  const r = await today(LEAD);
  const it = itemFor(r, `lead:${c.caseId}`);
  assert.ok(it && it.urgent && it.state === "action");
  assert.equal(r.items[0].urgent, true, "urgent work comes first");
  assert.ok(!JSON.stringify(r).includes("safety concern"), "no flag reason in Today");
  assert.equal(itemFor(await today(SUPPORTER), `lead:${c.caseId}`), undefined);
});

test("applications: a task with no owner column can be taken and handed back", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'apply%'`);
  const a = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Rory Today", pronouns: "they/them", email: "fictional.rory.today@wisc.edu", phone: "608-555-0101",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(a.ok, true, JSON.stringify(a));
  const applicantRow = (await sql(`SELECT id, ref, display_id FROM applicants WHERE email = 'fictional.rory.today@wisc.edu'`))[0];
  const id = applicantRow.id;
  const key = `applicant:${id}`;
  let r = await today(MEMBERSHIP);
  let it = itemFor(r, key);
  assert.equal(it.kind, "applicant.review");
  assert.equal(it.vars.name, "Rory Today");
  // The review card carries the applicant's sequential number for Today's Show Email IDs
  // checkbox (Nicholas, 21 November 2026); the random AP code appears nowhere in the payload.
  assert.match(applicantRow.display_id, /^AP-\d{4}$/, "the fixture applicant has a sequential number");
  assert.equal(it.ref, applicantRow.display_id, "the sequential number is the review card's reference");
  const aref = applicantRow.ref;
  assert.ok(aref && aref.startsWith("AP-"), "the fixture applicant has a random application ID");
  assert.ok(!JSON.stringify(r).includes(aref), "no random application ID anywhere in Today");
  assert.ok(!JSON.stringify(r).includes("608-555-0101") && !JSON.stringify(r).includes("fictional.rory.today@"), "no contact details");

  const cookie = await sessionFor(MEMBERSHIP);
  assert.equal((await api("work.claim", { key }, { cookie: await sessionFor(SUPPORTER) })).code, "work.gone", "only someone who can see the task can take it");
  assert.equal((await api("work.claim", { key: "case:not a key" }, { cookie })).code, "request.invalid");
  assert.equal((await api("work.claim", { key }, { cookie })).ok, true);
  it = itemFor(await today(MEMBERSHIP), key);
  assert.equal(it.mine, true);
  assert.equal(it.state, "action");
  assert.equal((await api("work.release", { key }, { cookie })).ok, true);
  assert.equal(itemFor(await today(MEMBERSHIP), key).owner, null);

  // Deciding it completes it: off "needs action", into done.
  const inv = await api("applicants.decide", { id, decision: "invite" }, { cookie });
  assert.equal(inv.ok, true, JSON.stringify(inv));
  r = await today(MEMBERSHIP);
  assert.notEqual((itemFor(r, key) || {}).kind, "applicant.review");
  assert.ok(itemFor(r, `done:applicant:${id}`));
  const note = (await notes(MEMBERSHIP)).notifications.find((x) => x.key === key);
  assert.equal(note.resolved, true);
  assert.equal(note.reason, "done");
});

test("search: references and names the person may open, never text or contact details", async () => {
  const rc = await sessionFor(RC);
  let r = await api("portal.search", { q: S.c.spillId.slice(-5) }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.ok(r.spills.some((x) => x.ref === S.c.spillId && x.href === `#/cases/${S.c.caseId}`));
  assert.ok(!JSON.stringify(r).includes(S.c.message.slice(0, 40)));
  r = await api("portal.search", { q: S.c.spillId }, { cookie: await sessionFor(SUPPORTER) });
  assert.deepEqual(r.spills, [], "a supporter finds only their own assignments");
  r = await api("portal.search", { q: "Rory" }, { cookie: await sessionFor(MEMBERSHIP) });
  const p = r.people.find((x) => x.name === "Rory Today");
  assert.ok(p, JSON.stringify(r));
  assert.deepEqual(Object.keys(p).sort(), ["href", "id", "kind", "name", "ref", "status", "test"]);
  r = await api("portal.search", { q: "Rory" }, { cookie: await sessionFor(SUPPORTER) });
  assert.deepEqual(r.people, []);
  r = await api("portal.search", { q: "x" }, { cookie: rc });
  assert.deepEqual([r.spills, r.people, r.practice], [[], [], []], "too short to search");
});

test("search: resources and directory people for the roles that may open them", async () => {
  const rc = await sessionFor(RC);
  // A coordinator finds a catalog resource by the word a student would type.
  let r = await api("portal.search", { q: "tutoring" }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const guts = r.resources.find((x) => x.id === "greater-university-tutoring-service");
  assert.ok(guts, JSON.stringify(r.resources));
  assert.equal(guts.name, "Greater University Tutoring Service (GUTS)");
  assert.equal(guts.href, "/resources/");
  // …and a supporter by name, through the Directory: a name and their roles, never an address.
  // (The Directory names people by their preferred name, so Alex Moreno is "Alex" there.)
  r = await api("portal.search", { q: "Alex" }, { cookie: rc });
  const alex = r.people.find((x) => x.kind === "directory");
  assert.ok(alex, JSON.stringify(r.people));
  assert.equal(alex.name, "Alex");
  assert.deepEqual(Object.keys(alex).sort(), ["href", "id", "kind", "name", "roles", "test"]);
  assert.ok(alex.roles.includes("supporter"));
  assert.equal(alex.href, "#/directory?q=Alex");
  assert.ok(!JSON.stringify(r).includes("alex.moreno@example.org"), "no address in search results");
  // A supporter finds the same person the same way — the Directory is open to them too —
  // and finds the resource too: supporters browse the catalog.
  r = await api("portal.search", { q: "Alex" }, { cookie: await sessionFor(SUPPORTER) });
  assert.ok(r.people.some((x) => x.name === "Alex" && x.kind === "directory"), JSON.stringify(r.people));
  r = await api("portal.search", { q: "tutoring" }, { cookie: await sessionFor(SUPPORTER) });
  assert.ok(r.resources.some((x) => x.id === "greater-university-tutoring-service"), JSON.stringify(r.resources));
  // The membership coordinator's people still come from the membership pages, never the
  // Directory branch — and they find the resource too: the resource list is part of what every
  // SPILL role holds (roles.mjs › PRACTICE_CAPS), so the group follows resources.browse, which
  // today is every signed-in role. A signed-out caller is refused the action outright.
  r = await api("portal.search", { q: "Alex" }, { cookie: await sessionFor(MEMBERSHIP) });
  assert.ok(r.people.some((x) => x.name === "Alex" && x.kind === "member"), JSON.stringify(r.people));
  assert.ok(r.people.every((x) => x.kind !== "directory"), JSON.stringify(r.people));
  r = await api("portal.search", { q: "tutoring" }, { cookie: await sessionFor(MEMBERSHIP) });
  assert.ok(r.resources.some((x) => x.id === "greater-university-tutoring-service"), JSON.stringify(r.resources));
  r = await api("portal.search", { q: "tutoring" });
  assert.equal(r.ok, false, "signed out, the search refuses");
  assert.equal(r.resources, undefined, "and returns nothing");
});

test("search: a supporter by their address, a conversation by what it says — only for someone who may open them", async () => {
  const mem = await sessionFor(MEMBERSHIP);
  // A supporter's address finds them and lands on their membership record; the address itself is never returned.
  let r = await api("portal.search", { q: "alex.moreno@example.org" }, { cookie: mem });
  const alex = r.people.find((x) => x.ref === "#9001");
  assert.ok(alex, JSON.stringify(r));
  assert.equal(alex.name, "Alex");
  assert.equal(alex.href, `#/membership/${alex.id}`);
  assert.ok(!JSON.stringify(r.people).includes("alex.moreno@example.org"), "the address matches but is not carried back");
  assert.deepEqual(Object.keys(alex).sort(), ["href", "id", "kind", "name", "ref", "test"], "the result is the name and SSID, nothing more");
  r = await api("portal.search", { q: "alex.moreno@example.org" }, { cookie: await sessionFor(SUPPORTER) });
  assert.deepEqual(r.people, [], "without membership.read an address finds nobody");

  // A conversation is found by what it says, only by a case.read holder — the capability coord.case checks.
  const c = await newCase({ message: "Fictional search SPILL: my landlord keeps entering without notice and I feel unsafe in my own room." });
  const rc = await sessionFor(RC);
  r = await api("portal.search", { q: "landlord keeps entering" }, { cookie: rc });
  assert.ok(r.spills.some((x) => x.ref === c.spillId && x.href === `#/cases/${c.caseId}`), JSON.stringify(r));
  assert.ok(!JSON.stringify(r.spills).includes("landlord"), "the result carries the reference, never the words matched");
  assert.deepEqual(Object.keys(r.spills.find((x) => x.ref === c.spillId)).sort(), ["href", "id", "ref", "status", "test"], "a text match is the same reference and status as a reference match");
  for (const who of [MEMBERSHIP, SUPPORTER]) {
    r = await api("portal.search", { q: "landlord keeps entering" }, { cookie: await sessionFor(who) });
    assert.deepEqual(r.spills, [], `${who} may not open the conversation, so search does not surface it`);
    assert.ok(!JSON.stringify(r).includes(c.spillId), "not even its reference leaks");
  }
});

test("summary counts unread updates apart from open work", async () => {
  const cookie = await sessionFor(SECOND_RC);
  const s = await api("notify.summary", {}, { cookie });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal(typeof s.unread, "number");
  assert.equal(typeof s.open, "number");
  await api("notify.readAll", {}, { cookie });
  const after = await api("notify.summary", {}, { cookie });
  assert.equal(after.unread, 0);
  assert.equal(after.open, s.open, "reading everything leaves the work where it was");
});

/* The counts beside Supporters › Practice and its tabs (the owner, 19 October 2026): from the same items as Today, so
 * nobody is counted work their capabilities don't open. */
test("summary counts practice SPILLs to send and to review, from Today's own items", async () => {
  for (const who of [RC, MEMBERSHIP, SUPPORTER]) {
    const cookie = await sessionFor(who);
    const s = await api("notify.summary", {}, { cookie });
    const items = (await today(who)).items;
    assert.deepEqual(s.practice, { send: items.filter((x) => x.kind === "person.practice").length, review: items.filter((x) => x.kind === "practice.review").length }, who);
  }
  assert.deepEqual((await api("notify.summary", {}, { cookie: await sessionFor(RC) })).practice, { send: 0, review: 0 }, "Practice SPILL is Admin-only (24 November 2026): a Response Coordinator is counted none");
  assert.deepEqual((await api("notify.summary", {}, { cookie: await sessionFor(SUPPORTER) })).practice, { send: 0, review: 0 }, "a Student Supporter is counted none");
});

/* Junk (the owner, 10 October 2026): skip every step, a reason from a pop-up, a Junk tab, and a way back. */
test("junk: a SPILL waiting for screening moves to the Junk tab with a reason, leaves Today, and can come back", async () => {
  const c = await newCase({ email: "fictional.today.junk@wisc.edu" });
  const rc = await sessionFor(RC);
  await claim(c.caseId, rc);
  let d = await caseDetail(c.caseId, rc);
  const other = await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "other", note: "  " }, { cookie: rc });
  assert.equal(other.ok, true, JSON.stringify(other));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "junk");
  assert.equal(d.case.junk.reason, "other", "Something Else needs no word on why");
  const restored = await api("coord.unjunk", { caseId: c.caseId, version: d.case.version }, { cookie: rc });
  assert.equal(restored.ok, true, JSON.stringify(restored));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "awaiting_screening");
  const v2 = await claim(c.caseId, rc);
  const bad = await api("coord.junk", { caseId: c.caseId, version: v2, reason: "boring" }, { cookie: rc });
  assert.equal(bad.code, "request.invalid");
  const j = await api("coord.junk", { caseId: c.caseId, version: v2, reason: "spam" }, { cookie: rc });
  assert.equal(j.ok, true, JSON.stringify(j));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "junk");
  assert.equal(d.case.junk.reason, "spam");
  const tab = async (name) => (await api("coord.queue", { tab: name }, { cookie: rc })).cases.map((x) => x.id);
  assert.ok((await tab("junk")).includes(c.caseId));
  assert.ok(!(await tab("screening")).includes(c.caseId));
  assert.equal(itemFor(await today(RC), `case:${c.caseId}`), undefined, "nothing to do about junk");
  assert.equal((await api("coord.junk", { caseId: c.caseId, version: d.case.version, reason: "spam" }, { cookie: rc })).code, "case.wrong_state");
  const back = await api("coord.unjunk", { caseId: c.caseId, version: d.case.version }, { cookie: rc });
  assert.equal(back.ok, true, JSON.stringify(back));
  d = await caseDetail(c.caseId, rc);
  assert.equal(d.case.status, "awaiting_screening");
  assert.equal(d.case.junk, null);
  assert.equal(d.case.coordinator, null, "back in screening with nobody working on it");
  // Screened as possibly urgent: flag it, never junk it.
  const v = await claim(c.caseId, rc);
  const s = await api("coord.screen", { caseId: c.caseId, version: v, urgency: "Urgent" }, { cookie: rc });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal((await api("coord.junk", { caseId: c.caseId, version: s.version, reason: "spam" }, { cookie: rc })).code, "case.junk_urgent");
  // A Student Supporter can't.
  const sup = await sessionFor("alex.moreno@example.org");
  assert.equal((await api("coord.junk", { caseId: c.caseId, version: s.version, reason: "spam" }, { cookie: sup })).code, "perm.denied");
});

test("last action: a case card carries when someone last acted on it, from its recorded events", async () => {
  const c = await newCase({ email: "fictional.today.lastaction@wisc.edu" });
  const HOUR = 3600 * 1000;
  const acted = new Date(Date.now() + HOUR);          // a real action on the case
  const reminded = new Date(Date.now() + 2 * HOUR);   // the system reminding: not an action
  const viewed = new Date(Date.now() + 3 * HOUR);     // someone opening the case: not an action
  await sql(`INSERT INTO case_events (case_id, event, at) VALUES ($1, 'cleared', $2), ($1, 'reminder_sent', $3), ($1, 'case_viewed', $4)`,
    [c.caseId, acted.toISOString(), reminded.toISOString(), viewed.toISOString()]);
  let it = itemFor(await today(RC), `case:${c.caseId}`);
  assert.ok(it, "the SPILL is listed");
  assert.equal(it.lastActionAt, acted.toISOString(), "the last action is the clearing, not the later reminder or view");
  // Under the manual completion rule, the sent SPILL's close card (WF-9) carries the send as its last action.
  await setSettingRaw("completion.rule", "manual");
  try {
    const sent = new Date(Date.now() + 4 * HOUR);
    await sql(`UPDATE cases SET status = 'sent', final_sent_at = $2 WHERE id = $1`, [c.caseId, sent.toISOString()]);
    it = itemFor(await today(RC), `case:${c.caseId}`);
    assert.ok(it, "the sent SPILL is listed");
    assert.equal(it.kind, "case.close");
    assert.equal(it.lastActionAt, sent.toISOString(), "the send is the last action");
  } finally {
    await setSettingRaw("completion.rule", "on_provider_acceptance");
  }
});

test("Development Mode: fictional work is marked test on Today, real work is not, and the mark follows the mode", async () => {
  // The SPILLs are filed first, with the mode off: while Development Mode is on the intake form
  // refuses submissions outright (actions/recipient.mjs), so a test SPILL is made by marking a
  // filed one, which is also what coord.testCase does.
  const real = await newCase({ email: "fictional.today.pill.real@wisc.edu" });
  const fic = await newCase({ email: "fictional.today.pill.fic@wisc.edu" });
  await sql(`UPDATE cases SET is_test = TRUE WHERE id = $1`, [fic.caseId]);
  // A reply to review and an exception about each SPILL, filed the way the mail worker files them.
  for (const [c, tag] of [[real, "real"], [fic, "fic"]]) {
    await sql(`INSERT INTO triage_items (case_id, kind, body, restricted) VALUES ($1, 'recipient_reply', 'A fictional reply.', FALSE)`, [c.caseId]);
    await sql(`INSERT INTO inbound_messages (provider_message_id, received_at, subject, from_kind, classification, status, case_id)
               VALUES ($1, NOW(), 'Fictional', 'unknown', 'unmatched', 'exception', $2)`, [`pill-${tag}`, c.caseId]);
  }
  // Two more SPILLs, one of each kind, already sent: they stand in Completed.
  const sentReal = await newCase({ email: "fictional.today.pill.sentreal@wisc.edu" });
  const sentFic = await newCase({ email: "fictional.today.pill.sentfic@wisc.edu" });
  await sql(`UPDATE cases SET is_test = TRUE WHERE id = $1`, [sentFic.caseId]);
  for (const c of [sentReal, sentFic]) await sql(`UPDATE cases SET status = 'closed', final_sent_at = NOW() WHERE id = $1`, [c.caseId]);

  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    const r = await today(RC);
    const byKindRef = (kind, ref) => r.items.find((x) => x.kind === kind && x.ref === ref);
    assert.equal(itemFor(r, `case:${real.caseId}`).test, false, "a real SPILL is unmarked");
    assert.equal(itemFor(r, `case:${fic.caseId}`).test, true, "a test SPILL is marked");
    assert.equal(byKindRef("reply", real.spillId).test, false, "a real SPILL's reply is unmarked");
    assert.equal(byKindRef("reply", fic.spillId).test, true, "a test SPILL's reply is marked");
    assert.equal(byKindRef("inbound", real.spillId).test, false, "a real SPILL's exception is unmarked");
    assert.equal(byKindRef("inbound", fic.spillId).test, true, "a test SPILL's exception is marked");
    assert.equal(byKindRef("done.sent", sentReal.spillId).test, false, "a sent real SPILL is unmarked in Completed");
    assert.equal(byKindRef("done.sent", sentFic.spillId).test, true, "a sent test SPILL is marked in Completed");

    // The mode off, the mark goes with it, though the record still says the SPILL is a test one:
    // the pill is a Development Mode signal, as on the case page (actions/coordinator.mjs).
    await setSettingRaw("testing.enabled", false);
    const off = await today(RC);
    assert.equal(itemFor(off, `case:${fic.caseId}`).test, false, "no mark while Development Mode is off");
    await setSettingRaw("testing.enabled", true);
    assert.equal(itemFor(await today(RC), `case:${fic.caseId}`).test, true, "and it returns with the mode");
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("Development Mode: fictional feedback is marked, and fictional ratings stay out of the summary (migration 076)", async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    // A fictional pending testimonial on its own: the Today card is marked, under the aggregate
    // convention every other count card follows.
    await sql(`INSERT INTO testimonial_submissions (body, month, is_test) VALUES ('A fictional testimonial for the marking test.', date_trunc('month', NOW())::date, TRUE)`);
    let it = itemFor(await today(LEAD), "testimonials");
    assert.ok(it, "the testimonials card is listed for the Associate Director");
    assert.equal(it.test, true, "every pending testimonial fictional: the card is marked");

    // A real one joins it: the mark goes, the count stays.
    await sql(`INSERT INTO testimonial_submissions (body, month) VALUES ('A real testimonial for the marking test.', date_trunc('month', NOW())::date)`);
    it = itemFor(await today(LEAD), "testimonials");
    assert.equal(it.test, false, "a real testimonial among them: the card is unmarked");
    assert.equal(it.vars.count, 2, "both are still counted");

    // The review list carries the flag on each submission, so the screen can draw the badge.
    const subs = await api("feedback.submissions", {}, { cookie: await sessionFor(LEAD) });
    assert.equal(subs.ok, true, JSON.stringify(subs));
    assert.equal(subs.submissions.find((s) => s.body.startsWith("A fictional testimonial")).is_test, true, "the fictional submission carries its flag");
    assert.equal(subs.submissions.find((s) => s.body.startsWith("A real testimonial")).is_test, false, "the real submission does not");

    // The ratings summary leaves fictional ratings out of the counts, the breakdown and the average.
    await sql(`INSERT INTO experience_ratings (rating, month, is_test) VALUES (1, date_trunc('month', NOW())::date, TRUE)`);
    await sql(`INSERT INTO experience_ratings (rating, month) VALUES (5, date_trunc('month', NOW())::date)`);
    const sum = await api("feedback.summary", {}, { cookie: await sessionFor(LEAD) });
    assert.equal(sum.ok, true, JSON.stringify(sum));
    assert.equal(sum.overall.n, 1, "only the real rating is counted");
    assert.equal(sum.overall.average, 5, "and the fictional 1-star does not drag the average");
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("Development Mode: an unmatched test email is marked though it links to nothing (migration 080)", async () => {
  // Filed the way the mail worker files it while the mode is on: no token, no thread, no
  // reference — an exception with no case, assignment or sender record to inherit a mark
  // from. Its own row's marker is the only one it can carry.
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    const { tx } = await import("../netlify/lib/db.mjs");
    const inbound = await import("../netlify/lib/domain/inbound.mjs");
    const filed = await tx((t) => inbound.processInbound(t, {
      gmailMessageId: "pill-unmatched-filed", from: "unmatched.sender@wisc.edu",
      to: ["spill@badgerspill.org"], subject: "Did my SPILL go through?",
      plainBody: "hi, i submitted a spill last week and never heard back. did it go through? thanks",
      date: new Date(), authenticationResults: "mx.google.com; dmarc=pass (p=REJECT) header.from=wisc.edu",
    }));
    assert.equal(filed.disposition, "exception", "the message stands unmatched");
    const row = (await sql(`SELECT id, is_test FROM inbound_messages WHERE provider_message_id = 'pill-unmatched-filed'`))[0];
    assert.equal(row.is_test, true, "the filed row carries its own test marker");

    const r = await today(RC);
    assert.equal(itemFor(r, `inbound:${row.id}`).test, true, "Today marks the unmatched test email");

    const tri = await api("coord.triage", {}, { cookie: await sessionFor(RC) });
    assert.equal(tri.ok, true, JSON.stringify(tri));
    assert.equal(tri.exceptions.find((x) => x.id === row.id).is_test, true, "Replies & Exceptions carries the mark too");
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("Development Mode: the leadership count cards mark only when every counted row is a fixture person's", async () => {
  process.env.SPILL_TESTING_ALLOWED = "1";
  (await import("../netlify/lib/config.mjs")).resetConfig();
  await setSettingRaw("testing.enabled", true);
  try {
    const [alex] = await sql(`INSERT INTO people (email, name, account_kind) VALUES ('fixture.advancement@example.org', 'Fixture Applicant', 'fixture') RETURNING id`);
    const [real] = await sql(`INSERT INTO people (email, name, account_kind) VALUES ('real.advancement@example.org', 'Real Applicant', 'intranet') RETURNING id`);
    // A fixture person's application waits for review: that position's card is marked.
    await sql(`INSERT INTO leadership_applications (person_id, position, status, submitted_at) VALUES ($1, 'coordinator', 'submitted', NOW())`, [alex.id]);
    let it = itemFor(await today(LEAD), "advancement-review:coordinator");
    assert.ok(it, "the review card is listed");
    assert.equal(it.test, true, "every application a fixture person's: marked");
    // A real person's application for the same position joins it: the card is unmarked.
    await sql(`INSERT INTO leadership_applications (person_id, position, status, submitted_at) VALUES ($1, 'coordinator', 'submitted', NOW())`, [real.id]);
    it = itemFor(await today(LEAD), "advancement-review:coordinator");
    assert.equal(it.test, false, "a real application among them: unmarked");

    // An appointment of a fixture person waiting to be switched on: the activation card is marked.
    const [app] = await sql(`INSERT INTO leadership_applications (person_id, position, status, submitted_at) VALUES ($1, 'associate_director', 'appointed', NOW()) RETURNING id`, [alex.id]);
    await sql(`INSERT INTO leadership_appointments (application_id, person_id, position, effective_date, connect_ref, sync_status) VALUES ($1, $2, 'associate_director', '2027-01-05', '', 'confirmed')`, [app.id, alex.id]);
    it = itemFor(await today(LEAD), "advancement-activation:associate_director");
    assert.ok(it, "the activation card is listed");
    assert.equal(it.test, true, "the waiting appointment is a fixture person's: marked");
  } finally {
    await setSettingRaw("testing.enabled", false);
    process.env.SPILL_TESTING_ALLOWED = "";
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

/* Time indications (the owner, 3 December 2026: "Be sure to have time indications to be sure
 * what things are stale"): every item Today builds carries a time it can be judged by — when
 * its work was received (receivedAt, or `at` for work that arrives as a time), or when it was
 * last acted on. The one exception is the testimonials aggregate: its table holds no time at
 * all, and none is invented for it. */
test("every item on Today carries a time it can be judged by", async () => {
  for (const who of [RC, SECOND_RC, SUPPORTER, LEAD, MEMBERSHIP]) {
    const r = await today(who);
    for (const it of r.items) {
      if (it.kind === "content.testimonials") continue;
      assert.ok(it.receivedAt || it.at || it.lastActionAt, `${who}: ${it.kind} (${it.key}) carries no time`);
    }
  }
});

test("a ready trainee's practice card is judged by the trainee's own last action", async () => {
  // The practice area is Admin-only (the owner's ruling, c9be044b, 24 November 2026), and the
  // cards ride on practice.send, a master-only capability: a coordinator's Today lists none.
  const rcItems = (await today(RC)).items.filter((x) => x.kind === "person.practice");
  assert.deepEqual(rcItems, [], "no practice cards on a coordinator's Today: the practice area is Admin-only");
  // On the master admin's Today the fictional ready trainees are listed, each card judged by
  // the trainee's own last action (the master sign-in follows practice-admin-only.test.mjs).
  const ACCOUNT = "fictional.today.master@example.org", START = "fictional-start-today";
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  (await import("../netlify/lib/config.mjs")).resetConfig();
  try {
    await seedMasterAccount(ACCOUNT, START);
    await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
    const r = await api("auth.master", { user: ACCOUNT, password: START });
    assert.equal(r.ok, true, JSON.stringify(r));
    const cookie = cookieValue(r.setCookies, "__Host-spill_staff");
    const t = await api("work.today", {}, { cookie });
    assert.equal(t.ok, true, JSON.stringify(t).slice(0, 200));
    const items = t.items.filter((x) => x.kind === "person.practice");
    assert.ok(items.length > 0, "the fictional ready trainees are listed");
    for (const it of items) assert.ok(it.lastActionAt, `${it.key}: the trainee's last action is carried`);
  } finally {
    delete process.env.SPILL_MASTER_ADMINS;
    (await import("../netlify/lib/config.mjs")).resetConfig();
  }
});

test("an application's review card carries its last action; a stage's waiting card its oldest arrival", async () => {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE $1`, ["apply%"]);
  const a = await api("apply.submit", { captchaToken: "ok", answers: { eligibility: true, name: "Robin Today", pronouns: "they/them", email: "fictional.robin.today@wisc.edu", phone: "608-555-0102",
    graduation: "Spring 2028", why: "A fictional reason for applying, long enough to read like a real answer.", resource: "A fictional campus resource.", commitment: true, session: "fx-training-1", ai: true } });
  assert.equal(a.ok, true, JSON.stringify(a));
  const row = (await sql(`SELECT id, created_at FROM applicants WHERE email = 'fictional.robin.today@wisc.edu'`))[0];
  const review = itemFor(await today(MEMBERSHIP), `applicant:${row.id}`);
  assert.equal(review.kind, "applicant.review");
  assert.equal(new Date(review.lastActionAt).getTime(), new Date(row.created_at).getTime(), "a new application's last action is its arrival");
  assert.equal((await api("applicants.decide", { id: row.id, decision: "invite" }, { cookie: await sessionFor(MEMBERSHIP) })).ok, true);
  // The waiting cards, checked against the same rows the producer counts, read its own way.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { progressRows } = await import("../netlify/lib/domain/applicants.mjs");
  const { testingOn } = await import("../netlify/lib/testing-flag.mjs");
  const rows = await tx(async (t) => progressRows(t, { includeTest: await testingOn(t) }));
  const oldest = {};
  for (const r of rows) {
    if (!["invited", "no_show", "forms", "connect"].includes(r.stage)) continue;
    const t = new Date(r.created_at).getTime();
    if (oldest[r.stage] === undefined || t < oldest[r.stage]) oldest[r.stage] = t;
  }
  const waiting = (await today(MEMBERSHIP)).items.filter((x) => x.kind === "applicants.waiting");
  assert.ok(waiting.length > 0, "a stage's waiting card is listed");
  for (const it of waiting) assert.equal(new Date(it.at).getTime(), oldest[it.key.split(":")[1]], `${it.key}: the card's time is its oldest waiting application's arrival`);
});

test("my own onboarding cards carry when my application arrived and when I last acted", async () => {
  const me = (await sql(`SELECT id, email FROM people WHERE email = 'morgan.lee@example.org'`))[0];
  const forms = (await today(MEMBERSHIP)).items.find((x) => x.key === "me:forms");
  assert.ok(forms, "Membership's own forms card is listed");
  const arrived = (await sql(`SELECT COALESCE((SELECT MAX(created_at) FROM applicants WHERE person_id = $1), (SELECT created_at FROM people WHERE id = $1)) AS arrived`, [me.id]))[0].arrived;
  assert.equal(new Date(forms.at).getTime(), new Date(arrived).getTime(), "the card's time is when her application arrived");
  // One form's evidence lands, nine days old: the count drops by one and the last action is that day.
  const { tx } = await import("../netlify/lib/db.mjs");
  const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
  const req = await tx((t) => readinessFor(t, me.id));
  const missingForm = ["rrr", "agreement", "topic_form", "resource_form", "onboarding_form"].find((k) => req.requirements[k] && req.requirements[k].required && !req.requirements[k].done);
  assert.ok(missingForm, "a form is still missing");
  const acted = new Date(Date.now() - 9 * 864e5);
  await sql(`INSERT INTO readiness_events (source_event_id, person_id, email, kind, value, occurred_at, detail, source, applied_at) VALUES ($1, $2, $3, $4, true, $5, '{}'::jsonb, 'workbook', NOW())`,
    [`today-times-${missingForm}`, me.id, me.email, missingForm, acted.toISOString()]);
  const after = (await today(MEMBERSHIP)).items.find((x) => x.key === "me:forms");
  assert.equal(after.vars.count, forms.vars.count - 1, "one fewer form to fill in");
  assert.equal(new Date(after.lastActionAt).getTime(), acted.getTime(), "the last action is the day the evidence is from");
});
