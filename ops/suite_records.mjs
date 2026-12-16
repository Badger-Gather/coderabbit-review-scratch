/* ops/suite_records.mjs — A MEMBER'S OWN RECORDS REQUEST (RECORDS-REQUEST, 5 December 2026).
 *
 * What is proved here, each in a numbered section, every person fictional (example.org
 * cannot receive email):
 *   1 · ACCESS ASSEMBLES AND EMAILS THE COPY. A member with records in several stores
 *       files an access request: the request lands `done`, exactly one rec_copy email is
 *       queued to the member's own address — approved, from directors@ — and its body
 *       carries the member's own data (profile facts, points, a form answer). Nothing
 *       is shown back through recordsMine beyond states and dates.
 *   2 · CORRECTION WAITS FOR THE SUPER ADMIN, THEN THE NOTICE GOES IN HIS WORDS. A
 *       correction with no words is refused; with words it lands `needs_coordinator`;
 *       the super admin's queue count names it and a director's does not; the super
 *       admin's notice queues one rec_notice carrying his own words and settles the
 *       request; a second notice is refused; another request is closed with no email.
 *       (His ruling of 6 December 2026: records requests go to the super admin
 *       account — he is the handler and the decision-maker.)
 *   3 · DELETION PURGES, KEEPS WHAT IT MUST, AND SAYS SO. A member with data across the
 *       map files a deletion: the plain stores are gone, the people row is a husk
 *       (inactive, nameless, empty profile), the deletion notice is queued naming what
 *       was kept, the kept stores (Change History, acceptances, sign-ins) still hold
 *       their rows, the sender may take the notice although the account is inactive,
 *       and once the notice is settled the sweep deletes the husk and scrubs the
 *       request's own row.
 *   4 · THE GUARDS. A bad kind is refused; the day limit refuses a fourth filing; the
 *       last active super admin cannot delete their own account from here; signed out
 *       is the router's session answer; a handler action by a plain member is refused,
 *       and by a director too — through the router, only the super admin reads it.
 *   5 · HONESTY (Q-1207, the tier-2 review's N1–N4). The copy covers the stores the
 *       data map names (section 1: goals, Compass and quiz records, project
 *       assignments and requests, shoutouts authored, event sign-up detail); the
 *       deletion notice states the cascaded stores' real timing (section 3); a copy
 *       with a failed section names the missing section in the email and on the
 *       pane's record; and the sender's inactive-account exception is bound to the
 *       notice's own account and kind.
 *
 *   node ops/suite_records.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process
 * on an in-memory Postgres (BSI_LOCAL_DB); it opens no network connection and sends
 * nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.VOL_BACKUP_KEY;
process.env.MAIL_TRANSPORT_KEY = "suite-records-key";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_records: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nRecords requests — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const R = (await imp("netlify/actions/records.mjs")).recordsRoutes;
const RC = await imp("netlify/actions/records.mjs");
const QC = (await imp("netlify/actions/queuecounts.mjs")).queueCountsRoutes;
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

const DIR = "records.director@example.org", SUPER = "records.super@example.org";
const AVA = "records.ava@example.org", BEN = "records.ben@example.org", CAL = "records.cal@example.org";
const DAN = "records.dan@example.org";
const CAST = [[DIR, "Records Director", "director"], [SUPER, "Records Super", "super"],
  [AVA, "Records Ava", "member"], [BEN, "Records Ben", "member"], [CAL, "Records Cal", "member"],
  [DAN, "Records Dan", "member"]];
for (const [u, n, t] of CAST)
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify({ pronouns: "she/her", majors: "Fictional Studies" })}::jsonb)`;
const sess = (u) => { const t = (CAST.find((x) => x[0] === u) || [u, "", "member"])[2]; return { u, t, a: t !== "member" }; };
const outbox = async (kind, u) => sql`SELECT * FROM mail_outbox WHERE kind = ${kind} AND username = ${u} ORDER BY created_at`;
const reqRow = async (id) => (await sql`SELECT * FROM records_requests WHERE id = ${id}`)[0];

/* Ava's records, across the map: points, a form answer, an onboarding answer, a suggestion. */
await sql`INSERT INTO rewards (username, source, ref, dkey, points, coins, earned_on)
          VALUES (${AVA}, 'suite', '', 'suite-records-ava-1', 40, 5, CURRENT_DATE)`;
await sql`INSERT INTO public_form_submissions (ref, form, form_title, answers, received_at, status)
          VALUES ('suite-records-ref-1', 'fictional-form', 'Fictional Form',
                  ${JSON.stringify({ email: AVA, note: "Ava fictional answer" })}::jsonb, NOW(), 'new')`;
await sql`INSERT INTO onboarding_responses (username, year, form_version, answers)
          VALUES (${AVA}, '2026', 1, ${JSON.stringify({ q1: "Ava onboarding words" })}::jsonb)`;
await sql`INSERT INTO resource_suggestions (username, res, field, words, status) VALUES (${AVA}, 'fictional-res', 'name', 'Ava fictional suggestion', 'open')`;
/* Ava in the stores the data map names and the first copy left out (N3): a goal and
   her own update on it, Compass answers and a game, a people-quiz game, a project
   assignment and request, a shoutout she authored, and an event sign-up in detail. */
await sql`INSERT INTO goals (id, username, title, info, due, set_by, pct, state)
          VALUES ('suite-goal-ava', ${AVA}, 'Ava fictional goal', '', '2027-03-01', 'Records Director', 25, 'active')`;
await sql`INSERT INTO goal_updates (goal_id, author, from_pct, to_pct, body)
          VALUES ('suite-goal-ava', ${AVA}, 0, 25, 'Ava fictional goal update')`;
await sql`INSERT INTO compass_self (username, rid, fam, exp) VALUES (${AVA}, 'suite-res-1', 'know', '{}')`;
await sql`INSERT INTO compass_attempts (player, aid, qid, obj, level, earned, points, ok)
          VALUES (${AVA}, 'suite-aid-1', 'suite-q1', 'Ava fictional objective', 'easy', 1, 5, TRUE)`;
await sql`INSERT INTO people_quiz (player, level, mode, points) VALUES (${AVA}, 'easy', 'practice', 7)`;
await sql`INSERT INTO proj_boards (id, key) VALUES ('suite-board-1', 'suite-board')`;
await sql`INSERT INTO proj_items (id, board_id, name, status) VALUES ('suite-item-1', 'suite-board-1', 'Ava fictional project', 'open')`;
await sql`INSERT INTO proj_item_assignees (item_id, username, is_lead) VALUES ('suite-item-1', ${AVA}, FALSE)`;
await sql`INSERT INTO proj_requests (id, board_id, requester, answers, status)
          VALUES ('suite-req-1', 'suite-board-1', ${AVA}, ${JSON.stringify({ title: "Ava fictional request" })}::jsonb, 'pending')`;
await sql`INSERT INTO kv (key, value) VALUES ('shout:2026-12-01T00:00:00.000Z_suite1',
          ${JSON.stringify({ id: "suite1", who: "The Team", text: "Ava fictional shoutout", by: AVA, byName: "Records Ava", ts: "2026-12-01T00:00:00.000Z" })}::jsonb)`;
await sql`INSERT INTO vol_signups (id, event_id, role_id, shift_id, role_name, username, status, date, start_time, end_date, end_time, starts_at, ends_at)
          VALUES ('suite-signup-1', 'suite-event-1', 'r1', 's1', 'Suite Greeter', ${AVA}, 'active',
                  '2026-12-20', '10:00', '2026-12-20', '12:00', '2026-12-20T16:00:00Z', '2026-12-20T18:00:00Z')`;

/* ---------------------------------------------------------------- 1 */
head("1 · Access assembles and emails the copy");
const f1 = await R.recordsFile.run({ body: { kind: "access", words: "" }, session: sess(AVA) });
check("the filing answers ok, done, with the email on its way",
  f1.ok === true && f1.request.state === "done" && f1.outcome.emailed === true, J(f1));
const copy = await outbox("rec_copy", AVA);
check("exactly one rec_copy is queued, approved, to the member's own address",
  copy.length === 1 && copy[0].state === "approved" && copy[0].to_addr === AVA, J(copy.map((r) => [r.state, r.to_addr])));
check("the copy carries the member's own data — profile, points, the form answer",
  copy.length === 1 && copy[0].body.includes("she/her") && copy[0].body.includes("Points earned in total: 40") &&
  copy[0].body.includes("Ava fictional answer") && copy[0].body.includes("Ava onboarding words"),
  copy.length ? copy[0].body.slice(0, 200) : "no copy");
check("the copy is addressed from directors@",
  copy.length === 1 && copy[0].reply_to === "directors@badgersupports.org", J(copy.map((r) => r.reply_to)));
check("the copy covers the stores the data map names (N3) — goals, Compass and quiz, projects, shoutouts, sign-up detail",
  copy.length === 1 && copy[0].body.includes("Ava fictional goal") && copy[0].body.includes("Ava fictional goal update") &&
  copy[0].body.includes("suite-res-1") && copy[0].body.includes("Ava fictional objective") && copy[0].body.includes("People quiz") &&
  copy[0].body.includes("Ava fictional project") && copy[0].body.includes("Ava fictional request") &&
  copy[0].body.includes("Ava fictional shoutout") && copy[0].body.includes("Suite Greeter"),
  copy.length ? copy[0].body.slice(0, 300) : "no copy");
const mine1 = await R.recordsMine.run({ session: sess(AVA) });
check("recordsMine shows the member their request's state and no record content",
  mine1.ok === true && mine1.requests.length === 1 && mine1.requests[0].kind === "access" &&
  !JSON.stringify(mine1).includes("Ava fictional"), J(mine1.requests));
const claim1 = await RC.recordsClaimable(10);
check("the sender may take the copy while the member is active", copy.length === 1 && claim1.includes(copy[0].id), J(claim1));

/* ---------------------------------------------------------------- 2 */
head("2 · Correction waits for a person, then the notice goes in their words");
const f2a = await R.recordsFile.run({ body: { kind: "correction", words: "  " }, session: sess(BEN) });
check("a correction with no words is refused and files nothing",
  f2a.ok === false && (await sql`SELECT COUNT(*)::int AS n FROM records_requests WHERE username = ${BEN}`)[0].n === 0, J(f2a));
const f2 = await R.recordsFile.run({ body: { kind: "correction", words: "My pronouns should read he/him." }, session: sess(BEN) });
check("a correction with words lands waiting for the super admin",
  f2.ok === true && f2.request.state === "needs_coordinator" && f2.outcome.handler === true, J(f2));
const counts = (await QC.adminQueueCounts.run({ session: sess(SUPER) })).counts;
check("the super admin's tile count names the waiting correction", counts.records === 1, J(counts));
const dirCounts = (await QC.adminQueueCounts.run({ session: sess(DIR) })).counts;
check("a director's tile counts carry no records count — the queue is the super admin's",
  dirCounts.records === undefined, J(dirCounts));
/* Tier is the router's job; section 4 proves a member and a director are refused
   through the router. Here the action itself is exercised by the super admin. */
const n2 = await R.adminRecordsNotice.run({ body: { id: f2.request.id, words: "Your pronouns now read he/him, as you asked." }, session: sess(SUPER) });
check("the super admin's notice settles the request, customised",
  n2.ok === true && n2.request.state === "done" && n2.request.noticeState === "customised" &&
  n2.request.handledBy === SUPER, J(n2.request));
const notice2 = await outbox("rec_notice", BEN);
check("one rec_notice is queued carrying the super admin's own words",
  notice2.length === 1 && notice2[0].body.includes("Your pronouns now read he/him, as you asked."), J(notice2.map((r) => r.kind)));
const n2b = await R.adminRecordsNotice.run({ body: { id: f2.request.id, words: "Again." }, session: sess(SUPER) });
check("a second notice on a settled request is refused", n2b.ok === false, J(n2b));
const f2c = await R.recordsFile.run({ body: { kind: "correction", words: "My major is misspelled." }, session: sess(BEN) });
const c2 = await R.adminRecordsClose.run({ body: { id: f2c.request.id }, session: sess(SUPER) });
check("a request can be closed with no email, and the record says so",
  c2.ok === true && c2.request.state === "done" && c2.request.noticeState === "none" &&
  (await outbox("rec_notice", BEN)).length === 1, J(c2.request));

/* ---------------------------------------------------------------- 3 */
head("3 · Deletion purges, keeps what it must, and says so");
/* Cal's trail: the plain stores the purge must take, and the kept stores it must not. */
await sql`INSERT INTO onboarding_responses (username, year, form_version, answers)
          VALUES (${CAL}, '2026', 1, ${JSON.stringify({ q1: "Cal onboarding words" })}::jsonb)`;
await sql`INSERT INTO public_form_submissions (ref, form, form_title, answers, received_at, status)
          VALUES ('suite-records-ref-2', 'fictional-form', 'Fictional Form',
                  ${JSON.stringify({ email: CAL, note: "Cal fictional answer" })}::jsonb, NOW(), 'new')`;
await sql`INSERT INTO public_form_files (ref, file_id, data) VALUES ('suite-records-ref-2', 'suite-records-file-1', 'fictional')`;
await sql`INSERT INTO account_invites (id, username, tier, state, token_hash, created_by, expires_at)
          VALUES ('suite-records-inv-1', ${CAL}, 'member', 'sent', 'fictional-hash', ${DIR}, NOW() + INTERVAL '1 day')`;
await sql`INSERT INTO kv (key, value) VALUES (${"photo:" + CAL}, ${JSON.stringify({ data: "fictional" })}::jsonb)`;
await sql`INSERT INTO edits (actor, actor_name, target, action) VALUES (${CAL}, 'Records Cal', ${CAL}, 'suite-seed')`;
await sql`INSERT INTO acceptances (username, doc_id, version, text_sha256, assent_method) VALUES (${CAL}, 'privacy', '1.0', 'fictional-sha', 'click')`;
await sql`INSERT INTO signins (username, ok) VALUES (${CAL}, TRUE)`;
const calSess = await createSession(CAL, "member");
const f3 = await R.recordsFile.run({ body: { kind: "deletion", words: "" }, session: sess(CAL) });
check("the deletion answers ok, done, with the notice on its way",
  f3.ok === true && f3.request.state === "done" && f3.outcome.emailed === true, J(f3));
const gone = async (q) => (await q)[0].n === 0;
check("the plain stores are purged — onboarding, the form answer and its file, the invite, the photo",
  (await gone(sql`SELECT COUNT(*)::int AS n FROM onboarding_responses WHERE username = ${CAL}`)) &&
  (await gone(sql`SELECT COUNT(*)::int AS n FROM public_form_submissions WHERE ref = 'suite-records-ref-2'`)) &&
  (await gone(sql`SELECT COUNT(*)::int AS n FROM public_form_files WHERE ref = 'suite-records-ref-2'`)) &&
  (await gone(sql`SELECT COUNT(*)::int AS n FROM account_invites WHERE id = 'suite-records-inv-1'`)) &&
  (await gone(sql`SELECT COUNT(*)::int AS n FROM kv WHERE key = ${"photo:" + CAL}`)));
const husk = (await sql`SELECT * FROM people WHERE username = ${CAL}`)[0];
check("the people row is a husk — inactive, nameless, empty profile — and its sessions are gone",
  !!husk && husk.active === false && husk.name === "" && JSON.stringify(husk.profile) === "{}" &&
  (await gone(sql`SELECT COUNT(*)::int AS n FROM sessions WHERE username = ${CAL}`)), J(husk && [husk.active, husk.name]));
const notice3 = await outbox("rec_notice", CAL);
check("the deletion notice is queued, naming what was kept and why",
  notice3.length === 1 && notice3[0].state === "approved" &&
  notice3[0].body.includes("Kept, and why:") && notice3[0].body.includes("append-only"), J(notice3.map((r) => r.state)));
check("the notice states the cascaded stores' real timing (N1) — deleted when the account itself is removed, not 'were deleted' at filing",
  notice3.length === 1 && notice3[0].body.includes("are deleted when your account itself is removed") &&
  !notice3[0].body.includes("were deleted with the account itself"),
  notice3.length ? notice3[0].body.slice(0, 300) : "no notice");
check("the result names the kept codes and the purge counts",
  f3.request.result && Array.isArray(f3.request.result.kept) && f3.request.result.kept.includes("acceptances") &&
  Number(f3.request.result.deleted.onboarding) === 1 && f3.request.result.husk === true, J(f3.request.result));
check("the kept stores still hold their rows — Change History, acceptances, sign-ins",
  !(await gone(sql`SELECT COUNT(*)::int AS n FROM edits WHERE actor = ${CAL}`)) &&
  !(await gone(sql`SELECT COUNT(*)::int AS n FROM acceptances WHERE username = ${CAL}`)) &&
  !(await gone(sql`SELECT COUNT(*)::int AS n FROM signins WHERE username = ${CAL}`)));
const claim3 = await RC.recordsClaimable(10);
check("the sender may take the deletion notice although the account is inactive (the husk rule)",
  notice3.length === 1 && claim3.includes(notice3[0].id), J(claim3));
await sql`UPDATE mail_outbox SET state = 'sent', sent_at = NOW() WHERE id = ${notice3[0].id}`;
const pane3 = await R.adminRecordsRequests.run({ session: sess(SUPER) });
const rowAfter = pane3.requests.find((r) => r.id === f3.request.id);
check("once the notice settles, the sweep deletes the husk and scrubs the request's own row",
  (await gone(sql`SELECT COUNT(*)::int AS n FROM people WHERE username = ${CAL}`)) &&
  !!rowAfter && rowAfter.username === "" && rowAfter.result.purged === true, J(rowAfter));

/* ---------------------------------------------------------------- 4 */
head("4 · The guards");
const g1 = await R.recordsFile.run({ body: { kind: "everything", words: "" }, session: sess(AVA) });
check("a kind that is not a kind is refused", g1.ok === false, J(g1));
await R.recordsFile.run({ body: { kind: "access", words: "" }, session: sess(AVA) });
await R.recordsFile.run({ body: { kind: "access", words: "" }, session: sess(AVA) });
const g2 = await R.recordsFile.run({ body: { kind: "access", words: "" }, session: sess(AVA) });
check("a fourth filing in a day is refused (one was filed in section 1)", g2.ok === false, J(g2));
const g3 = await R.recordsFile.run({ body: { kind: "deletion", words: "" }, session: sess(SUPER) });
check("the last active super admin cannot delete their own account from here",
  g3.ok === false && (await sql`SELECT COUNT(*)::int AS n FROM people WHERE username = ${SUPER} AND active = TRUE`)[0].n === 1, J(g3));
async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _text: text }; } catch { return { ok: false, error: text, _text: text }; }
}
const anon = await post("recordsFile", { kind: "access" }, "");
check("signed out is the router's session answer", anon.ok === false, anon._text.slice(0, 160));
const benCookie = `bsi_sess=${await createSession(BEN, "member")}`;
await post("acceptNotice", {}, benCookie);
const memberAdmin = await post("adminRecordsRequests", {}, benCookie);
check("a plain member is refused the super admin's record", memberAdmin.ok === false, memberAdmin._text.slice(0, 160));
const dirCookie = `bsi_sess=${await createSession(DIR, "director")}`;
await post("acceptNotice", {}, dirCookie);
const dirRead = await post("adminRecordsRequests", {}, dirCookie);
check("a director is refused the record through the router — the handler is the super admin",
  dirRead.ok === false, dirRead._text.slice(0, 160));
const superCookie = `bsi_sess=${await createSession(SUPER, "super")}`;
await post("acceptNotice", {}, superCookie);
const superRead = await post("adminRecordsRequests", {}, superCookie);
check("the super admin reads the record through the router",
  superRead.ok === true && Array.isArray(superRead.requests) && typeof superRead.waiting === "number", superRead._text.slice(0, 160));

/* ---------------------------------------------------------------- 5 */
head("5 · Honesty: a copy names its missing section (N2); the claim gate is bound (N4)");
/* N2 — one export section is made to fail by removing its table in this throwaway
   database. The copy must name the missing section: in the request's record (what
   the admin pane shows) and in the email itself. Runs last: nothing after this
   needs rrr_completions. */
await sql`DROP TABLE rrr_completions`;
const f5 = await R.recordsFile.run({ body: { kind: "access", words: "" }, session: sess(DAN) });
check("a copy with a failed section lands done, and its record names the missing section",
  f5.ok === true && f5.request.state === "done" && Array.isArray(f5.request.result.missing) &&
  f5.request.result.missing.includes("Your RRR completions"), J(f5.request && f5.request.result));
const copy5 = await outbox("rec_copy", DAN);
check("the copy email itself names the missing section",
  copy5.length === 1 && copy5[0].body.includes("missing: Your RRR completions"),
  copy5.length ? copy5[0].body.slice(-420) : "no copy");
const pane5 = await R.adminRecordsRequests.run({ session: sess(SUPER) });
const row5 = pane5.requests.find((r) => r.id === f5.request.id);
check("the admin pane's record carries the missing section for the pane to show",
  !!row5 && Array.isArray(row5.result.missing) && row5.result.missing.includes("Your RRR completions"),
  J(row5 && row5.result));
/* N4 — the inactive-account exception admits exactly one thing: the account's own
   deletion notice. Eve is inactive; Gus's deletion request is not hers, and a
   rec_copy is not a notice, so only the fourth seeded row may be claimed. */
const EVE = "records.eve@example.org", GUS = "records.gus@example.org";
await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
          VALUES (${EVE}, 'Records Eve', 'member', FALSE, FALSE, '{}'::jsonb),
                 (${GUS}, 'Records Gus', 'member', TRUE, FALSE, '{}'::jsonb)`;
const gusReq = (await sql`INSERT INTO records_requests (username, kind, words, state) VALUES (${GUS}, 'deletion', '', 'done') RETURNING id`)[0].id;
const eveReq = (await sql`INSERT INTO records_requests (username, kind, words, state) VALUES (${EVE}, 'deletion', '', 'done') RETURNING id`)[0].id;
const seedMail = (id, kind, username, reqId) => sql`
  INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, approved_by, approved_at, send_after,
                           meta, reply_to, from_name, subject, html, body)
  VALUES (${id}, ${kind}, ${username}, ${username}, 'approved', ${username}, ${username}, NOW(), NOW(),
          ${JSON.stringify({ request: String(reqId) })}::jsonb, 'directors@badgersupports.org', 'Badger Supports', 'Suite', '', 'Suite body')`;
await seedMail("suite-n4-a", "rec_copy", EVE, gusReq);
await seedMail("suite-n4-b", "rec_notice", EVE, gusReq);
await seedMail("suite-n4-c", "rec_notice", EVE, eveReq);
await seedMail("suite-n4-d", "rec_copy", EVE, eveReq);
const claim5 = await RC.recordsClaimable(50);
check("an inactive account's records mail is claimable only as its own deletion notice",
  claim5.includes("suite-n4-c") && !claim5.includes("suite-n4-a") &&
  !claim5.includes("suite-n4-b") && !claim5.includes("suite-n4-d"), J(claim5));

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
