/* CONFIDENTIAL CONCERNS (gap N4; Policies draft Art. VII.B, Policy Report Appendix G.6).
 *
 * The boundary is the feature, so the boundary is what is tested:
 *   - a named filing stores who filed it and when, on the record, and queues no mail and
 *     writes no audit row;
 *   - an anonymous filing stores no identity — not in the row (the database itself refuses
 *     an anonymous row carrying a filer), not in the leadership payload, not in any log;
 *   - every Coordinator tier — Response, Membership, Operations, Technical, confirmed or
 *     waiting — and a Student Supporter are refused on every read path: the list action, the
 *     handling action, their capabilities, Today, notifications, portal search, and the audit
 *     log the Technical Coordinator can read;
 *   - the permission rules fix the two capabilities to leadership: no role can be given them
 *     and they cannot be taken away, so a stored override naming them does nothing;
 *   - an Associate Director waiting for role confirmation waits for these too, like the rest
 *     of the leadership set;
 *   - handling records who and when, once. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, sessionFor, sql, personId, cookieValue, setSettingRaw } from "./helpers.mjs";

const AD = "priya.natarajan@example.org";
const AD2 = "avery.chen@example.org";
const RC = "jordan.rivera@example.org";
const RC2 = "sam.okafor@example.org";
const MC = "morgan.lee@example.org";
const TC = "casey.kim@example.org";
const OC = "taylor.brooks@example.org";
const RC_WAITING = "rowan.pending@example.org";
const SUP = "alex.moreno@example.org";
const OUTSIDER = "kai.outsider@example.org";
const MARK = "ZQX-concern-secret-4101";
const ACCOUNT = "fictional.concerns.master@example.org";
const START = "fictional-start-concerns";

let db; const S = {};
before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  db = await freshDatabase(); await loadApp(); await seed();
  await seedMasterAccount(ACCOUNT, START);
  await setSettingRaw("mail.mode", "paused");
});
after(async () => { await db.close(); await closeAdmin(); });

const rows = async () => sql(`SELECT * FROM concerns ORDER BY filed_at, about`);
const count = async (q, p = []) => (await sql(q, p))[0].n;

test("a named filing is stored with its filer and follow-up answer, and queues no mail and writes no audit row", async () => {
  const mailBefore = await count(`SELECT COUNT(*)::int AS n FROM outbound_messages`);
  const auditBefore = await count(`SELECT COUNT(*)::int AS n FROM audit_log`);
  const sup = await sessionFor(SUP);
  const r = await api("concern.file", { about: "response", description: `${MARK} named filing about a response.`, followUp: true, anonymous: false }, { cookie: sup });
  assert.equal(r.ok, true, JSON.stringify(r));
  const mine = (await rows()).find((c) => c.description.includes("named filing"));
  assert.ok(mine, "the filing is stored");
  assert.equal(mine.anonymous, false);
  assert.equal(mine.filed_by, await personId(SUP), "who filed it is on the record");
  assert.ok(mine.filed_at, "when they filed it is on the record");
  assert.equal(mine.follow_up, true);
  assert.equal(mine.status, "open");
  S.namedId = mine.id; S.namedVersion = mine.version;
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM outbound_messages`), mailBefore, "filing queues no email — held mail is readable by Coordinators");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM audit_log`), auditBefore, "filing writes no audit row — the audit log is readable by a Coordinator tier");
});

test("an anonymous filing stores no identity, and the database refuses one that would", async () => {
  const rc = await sessionFor(RC);
  const r = await api("concern.file", { about: "assignment", description: `${MARK} anonymous filing about an assignment.`, followUp: true, anonymous: true }, { cookie: rc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const mine = (await rows()).find((c) => c.description.includes("anonymous filing"));
  assert.ok(mine, "the filing is stored");
  assert.equal(mine.anonymous, true);
  assert.equal(mine.filed_by, null, "no filer is stored, though a follow-up answer was offered with the filing");
  assert.equal(mine.follow_up, null, "no follow-up answer is stored — there is nobody to follow up with");
  assert.equal(JSON.stringify(mine).includes(await personId(RC)), false, "the filer's id appears nowhere in the row");
  S.anonId = mine.id;
  // The guarantee is the table's, not only the filing code's: both directions are refused.
  await assert.rejects(sql(`INSERT INTO concerns (about, description, anonymous, filed_by) VALUES ('other', 'x', true, $1)`, [await personId(RC)]),
    "an anonymous row carrying a filer is refused by the database");
  await assert.rejects(sql(`INSERT INTO concerns (about, description, anonymous, filed_by) VALUES ('other', 'x', false, NULL)`),
    "a named row carrying no filer is refused by the database");
  assert.equal(await count(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action LIKE 'concern%' OR target_type = 'concern'`), 0,
    "no audit row names a concern, for either kind of filing");
});

test("a Coordinator may file, and still cannot read the route back", async () => {
  const mc = await sessionFor(MC);
  const r = await api("concern.file", { about: "practice", description: `${MARK} filed by a coordinator.`, followUp: false, anonymous: false }, { cookie: mc });
  assert.equal(r.ok, true, JSON.stringify(r));
  const list = await api("concern.list", {}, { cookie: mc });
  assert.equal(list.ok, false);
  assert.equal(list.code, "perm.denied", "the filer, a Coordinator, cannot read their own filing back");
});

test("leadership reads every filing; the anonymous one carries no name, id, or address", async () => {
  const ad = await sessionFor(AD);
  const r = await api("concern.list", {}, { cookie: ad });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.concerns.length, 3);
  const named = r.concerns.find((c) => c.id === S.namedId);
  assert.equal(named.filedBy.id, await personId(SUP));
  assert.equal(named.filedBy.name, "Alex");
  assert.equal(named.followUp, true);
  const anon = r.concerns.find((c) => c.id === S.anonId);
  assert.equal(anon.anonymous, true);
  assert.equal(anon.filedBy, null);
  assert.equal(anon.followUp, null);
  const today = await api("work.today", {}, { cookie: ad });
  const item = (today.items || []).find((it) => it.kind === "concern.open");
  assert.ok(item, "leadership's Today carries the waiting count");
  assert.equal(item.vars.count, "3");
  const text = JSON.stringify(anon);
  for (const leak of [await personId(RC), "Jordan", "jordan.rivera@example.org"]) {
    assert.equal(text.includes(leak), false, `the anonymous payload carries no ${leak}`);
  }
});

test("every Coordinator tier and a Student Supporter are refused on every read path", async () => {
  for (const who of [RC, RC2, MC, TC, OC, RC_WAITING, SUP]) {
    const s = await sessionFor(who);
    const list = await api("concern.list", {}, { cookie: s });
    assert.equal(list.ok, false, `${who} reads the list`);
    assert.equal(list.code, "perm.denied", `${who} reads the list`);
    const handle = await api("concern.handle", { concernId: S.namedId, version: S.namedVersion }, { cookie: s });
    assert.equal(handle.ok, false, `${who} handles a concern`);
    assert.equal(handle.code, "perm.denied", `${who} handles a concern`);
    const me = await api("me", {}, { cookie: s });
    assert.equal(me.caps.includes("concern.read"), false, `${who} holds concern.read`);
    assert.equal(me.caps.includes("concern.act"), false, `${who} holds concern.act`);
    const today = await api("work.today", {}, { cookie: s });
    assert.equal((today.items || []).some((it) => String(it.kind).includes("concern") || String(it.key).includes("concern")), false,
      `${who} sees a concern on Today — not even its count`);
    const notes = await api("notify.list", {}, { cookie: s });
    assert.equal(JSON.stringify(notes).includes(MARK), false, `${who} sees a concern in notifications`);
    const search = await api("portal.search", { q: "ZQX" }, { cookie: s });
    assert.equal(JSON.stringify(search).includes(MARK), false, `${who} finds a concern through search`);
  }
  // The audit log is the Technical Coordinator's to read: it must hold nothing about concerns.
  const tc = await sessionFor(TC);
  const audit = await api("ops.audit", {}, { cookie: tc });
  assert.equal(audit.ok, true, JSON.stringify(audit));
  assert.equal(JSON.stringify(audit.rows).includes("concern"), false, "the audit log names no concern");
  assert.equal(JSON.stringify(audit.rows).includes(MARK), false, "the audit log carries no concern text");
});

test("the permission rules fix the two capabilities to leadership", async () => {
  const { addRefusal, removeRefusal, cleanOverrides, effectiveCapabilities, isConfidentialCap } = await import("../netlify/lib/permissions.mjs");
  for (const role of ["response_coordinator", "membership_coordinator", "operations_coordinator", "technical_coordinator", "supporter"]) {
    assert.equal(addRefusal(role, "concern.read"), "concern", `${role} can never be given concern.read`);
    assert.equal(addRefusal(role, "concern.act"), "concern", `${role} can never be given concern.act`);
  }
  assert.equal(removeRefusal("associate_director", "concern.read"), "concern", "the capabilities cannot be taken from leadership either");
  assert.deepEqual(cleanOverrides({ response_coordinator: { add: ["concern.read", "concern.act"] } }), {},
    "a stored override naming them does nothing");
  const eff = effectiveCapabilities({ response_coordinator: { add: ["concern.read"] } });
  assert.equal(eff.response_coordinator.includes("concern.read"), false);
  assert.ok(eff.associate_director.includes("concern.read") && eff.associate_director.includes("concern.act"));
  assert.equal(isConfidentialCap("concern.read"), true, "concern.read waits for role confirmation");
  assert.equal(isConfidentialCap("concern.act"), true, "concern.act waits for role confirmation");
});

test("an Associate Director waiting for confirmation waits for the concern capabilities too", async () => {
  const id = await personId(AD2);
  await sql(`UPDATE role_confirmations SET status = 'pending' WHERE person_id = $1 AND role = 'associate_director'`, [id]);
  try {
    const s = await sessionFor(AD2);
    const me = await api("me", {}, { cookie: s });
    assert.equal(me.caps.includes("concern.read"), false, "concern.read waits for confirmation, like leadership.read");
    assert.equal(me.caps.includes("leadership.read"), false, "the rest of the leadership set waits the same way");
    const list = await api("concern.list", {}, { cookie: s });
    assert.equal(list.ok, false);
    assert.equal(list.code, "perm.denied");
  } finally {
    await sql(`UPDATE role_confirmations SET status = 'confirmed' WHERE person_id = $1 AND role = 'associate_director'`, [id]);
  }
  const s = await sessionFor(AD2);
  const list = await api("concern.list", {}, { cookie: s });
  assert.equal(list.ok, true, "confirmed, the same Associate Director reads the concerns");
});

test("handling records who and when, once; a master admin reads through the same door", async () => {
  const ad = await sessionFor(AD);
  const r = await api("concern.handle", { concernId: S.namedId, version: S.namedVersion }, { cookie: ad });
  assert.equal(r.ok, true, JSON.stringify(r));
  const row = (await rows()).find((c) => c.id === S.namedId);
  assert.equal(row.status, "handled");
  assert.equal(row.handled_by, await personId(AD), "who handled it is on the record");
  assert.ok(row.handled_at, "when they handled it is on the record");
  const again = await api("concern.handle", { concernId: S.namedId, version: row.version }, { cookie: ad });
  assert.equal(again.ok, false, "a handled concern is not handled twice");
  assert.equal(again.code, "concern.handled");
  const bad = await api("concern.handle", { concernId: "not-a-uuid", version: 1 }, { cookie: ad });
  assert.equal(bad.ok, false, "a malformed id is answered, not dropped on the database");
  assert.equal(bad.code, "concern.not_found");
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const m = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(m.ok, true, JSON.stringify(m));
  const masterCookie = cookieValue(m.setCookies, "__Host-spill_staff");
  const list = await api("concern.list", {}, { cookie: masterCookie });
  assert.equal(list.ok, true, "a master admin holds every staff role, so the same door opens");
  assert.equal(list.concerns.find((c) => c.id === S.namedId).handledBy, "Priya");
});

test("a platform (centre) session is refused at this door; its aggregate reads still work", async () => {
  const platform = await import("../netlify/lib/domain/platform.mjs");
  platform.setPlatformAdminsForTest([{ name: "Pat Platform", email: "pat.platform@example.edu" }]);
  const ask = await api("platform.request", { email: "pat.platform@example.edu" });
  assert.equal(ask.ok, true, JSON.stringify(ask).slice(0, 200));
  const mail = await sql(`SELECT render_spec FROM outbound_messages WHERE kind = 'platform_signin'`);
  assert.ok(mail.length, "the sign-in link was mailed");
  const token = new URL(mail[0].render_spec.vars.signin_link).searchParams.get("token");
  const ex = await api("platform.exchange", { token });
  assert.equal(ex.ok, true, JSON.stringify(ex).slice(0, 200));
  const cookie = (ex.setCookies || []).find((c) => c.startsWith("__Host-spill_platform=")).split(";")[0];
  const list = await api("concern.list", {}, { cookie });
  assert.equal(list.ok, false, "a platform session does not read concerns");
  assert.equal(list.code, "perm.denied");
  const queue = await api("coord.queue", { tab: "active" }, { cookie });
  assert.equal(queue.ok, false, "since the F-1 ruling (7 December 2026) the case queue is refused too — it is a record read");
  const metrics = await api("ops.metrics", {}, { cookie });
  assert.equal(metrics.ok, true, "what still works for a platform session is its aggregate reads");
  // The Today producer carries the same refusal: with a platform principal the concern item is
  // not produced at all, though the same capabilities without the platform flag produce it.
  // (work.today itself is not called here: on main it already fails for a platform session in
  // the notification reconcile, which stores per-person state a platform principal has none of.)
  const { tx } = await import("../netlify/lib/db.mjs");
  const work = await import("../netlify/lib/domain/work.mjs");
  const adId = await personId(AD);
  const asPlatform = { platform: true, personId: adId, roles: [], has: (c) => ["portal.access", "concern.read", "concern.act"].includes(c) };
  const asStaff = { ...asPlatform, platform: false };
  const platformItems = await tx((d) => work.workFor(d, asPlatform));
  assert.equal(platformItems.some((it) => String(it.kind).includes("concern")), false,
    "no concern count is produced for a platform principal");
  const staffItems = await tx((d) => work.workFor(d, asStaff));
  assert.equal(staffItems.some((it) => it.kind === "concern.open"), true,
    "the same capabilities, held as staff, do produce it — the flag is what closes the door");
});

test("filing validates its fields, and someone with no portal access cannot file", async () => {
  const sup = await sessionFor(SUP);
  for (const body of [
    { about: "everything", description: "x", followUp: false, anonymous: false },
    { about: "other", description: "   ", followUp: false, anonymous: false },
    { about: "other", description: "x".repeat(2001), followUp: false, anonymous: false },
  ]) {
    const r = await api("concern.file", body, { cookie: sup });
    assert.equal(r.ok, false, JSON.stringify(body).slice(0, 60));
  }
  const kai = await sessionFor(OUTSIDER);
  const r = await api("concern.file", { about: "other", description: "x", followUp: false, anonymous: true }, { cookie: kai });
  assert.equal(r.ok, false, "no portal access, no filing");
  assert.equal(r.code, "auth.no_spill_access", "an account with no SPILL access is refused at the session, before the action");
  assert.equal((await rows()).length, 3, "only the three real filings are stored");
});

test("a filing about a person is accepted, stored, and read back by leadership (owner ruling, 5 December 2026)", async () => {
  const sup = await sessionFor(SUP);
  const r = await api("concern.file", { about: "person", description: `${MARK} filing about a person.`, followUp: false, anonymous: false }, { cookie: sup });
  assert.equal(r.ok, true, JSON.stringify(r));
  const mine = (await rows()).find((c) => c.description.includes("filing about a person"));
  assert.ok(mine, "the person filing is stored");
  assert.equal(mine.about, "person", "the stored value is the new fifth answer");
  const ad = await sessionFor(AD);
  const list = await api("concern.list", {}, { cookie: ad });
  assert.equal(list.ok, true, JSON.stringify(list));
  const shown = list.concerns.find((c) => c.id === mine.id);
  assert.ok(shown, "leadership reads the person filing back");
  assert.equal(shown.about, "person", "the read-back carries the value the inbox labels from the copy keys");
  // The widened CHECK still bounds the field: a value outside the five is refused by the database.
  await assert.rejects(sql(`INSERT INTO concerns (about, description, anonymous, filed_by) VALUES ('everything', 'x', false, $1)`, [await personId(SUP)]),
    "a value outside the five answers is refused by the database");
});
