/* ops/suite_limitwindows.mjs — LIMIT WINDOWS ON THE WHOLE-TABLE READS (Q-1336, 14 December
 * 2026; Nicholas's ruling of the same day on the deep credit audit's finding C-F6: "Add LIMIT
 * windows, keep the sign-ins list as decided").
 *
 * What is proved here, each in a numbered section, every person and record fictional:
 *   1 · THE MEMBER EVENTS WINDOW. A member's events payload carries every future event, the
 *       recent past inside the window, a multi-day event whose last day is inside it, and an
 *       event with no date at all — and not an event whose last day fell outside it. A
 *       director's payload is the whole list, unchanged.
 *   2 · THE MEMBER CHALLENGES WINDOW. A member sees a challenge that started inside thirteen
 *       months and one that started long ago but has not ended; a challenge that started and
 *       ended outside the window is gone from the payload, and a draft never appears.
 *   3 · THE ADMIN CHALLENGE READ. At ordinary sizes it returns every challenge with its own
 *       entries attached, exactly as before; past the 500 ceiling the oldest challenge drops
 *       out with its entries, and every returned challenge keeps its entries.
 *   4 · THE PROJECT BOARD CEILING. The board's main read returns at most 5,000 items.
 *   5 · THE ROSTER CEILING. adminRoster returns at most 10,000 people.
 *   6 · THE READS THAT KEEP THEIR SHAPE. The two training people reads carry the same 10,000
 *       ceiling in source (their per-person cost makes a 10,001-row behavioural run the
 *       wrong proof), and adminSigninsIps still reads the whole signins log with no LIMIT —
 *       the recorded product decision the ruling kept.
 *
 *   node ops/suite_limitwindows.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an
 * in-memory Postgres (BSI_LOCAL_DB); it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_limitwindows: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nLimit windows — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { acadYear } = await imp("netlify/lib/store.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const { recognitionRoutes } = await imp("netlify/actions/recognition.mjs");
const { peopleRoutes } = await imp("netlify/actions/people.mjs");
const { projectRoutes } = await imp("netlify/actions/projects.mjs");

const DIR = "limitwindows.director@example.org", MEM = "limitwindows.member@example.org";
for (const [u, n, t] of [[DIR, "Limitwindows Director", "director"], [MEM, "Limitwindows Member", "member"]])
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${n}, ${t}, TRUE, FALSE, ${JSON.stringify({})}::jsonb)`;
const sess = (u) => { const t = u === DIR ? "director" : "member"; return { u, t, a: t !== "member" }; };

const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const iso = (n) => new Date(Date.now() + n * 86400000).toISOString();
const mins = (n) => new Date(Date.now() + n * 60000).toISOString();

/* ---------- 1 · the member events window ---------- */
head("1 · the member events window");
const EV = (id, extra) => ({ id, name: "Limitwindows " + id, status: "published", type: "", tags: [], team: "other", location: "Fictional Room 1", start: "10:00", end: "11:00", ...extra });
const seedEvent = async (id, ord, data) => sql`INSERT INTO events (id, ord, data) VALUES (${id}, ${ord}, ${JSON.stringify(data)}::jsonb)`;
await seedEvent("lw-ev-future", 1, EV("lw-ev-future", { date: day(30) }));
await seedEvent("lw-ev-recent", 2, EV("lw-ev-recent", { date: day(-30) }));
await seedEvent("lw-ev-old", 3, EV("lw-ev-old", { date: day(-400) }));
await seedEvent("lw-ev-span", 4, EV("lw-ev-span", { date: day(-380), endDate: day(-360) }));
await seedEvent("lw-ev-spanout", 5, EV("lw-ev-spanout", { date: day(-390), endDate: day(-371) }));
await seedEvent("lw-ev-nodate", 6, EV("lw-ev-nodate", {}));
const memEv = await eventRoutes.events.run({ body: {}, session: sess(MEM) });
const memIds = new Set((memEv.events || []).map((e) => e.id));
check("the member payload answers", memEv.ok === true, J(memEv.error || memEv));
check("a future event is in the member payload", memIds.has("lw-ev-future"));
check("a recent past event is in the member payload", memIds.has("lw-ev-recent"));
check("an event whose last day fell 400 days ago is not", !memIds.has("lw-ev-old"));
check("a multi-day event whose last day is inside the window is in", memIds.has("lw-ev-span"));
check("a multi-day event whose last day fell outside it is not", !memIds.has("lw-ev-spanout"));
check("an event with no date at all is still in", memIds.has("lw-ev-nodate"));
const dirEv = await eventRoutes.events.run({ body: {}, session: sess(DIR) });
const dirIds = new Set((dirEv.events || []).map((e) => e.id));
check("a director's payload is the whole list, the old events included",
  ["lw-ev-future", "lw-ev-recent", "lw-ev-old", "lw-ev-span", "lw-ev-spanout", "lw-ev-nodate"].every((id) => dirIds.has(id)), J([...dirIds]));

/* ---------- 2 · the member challenges window ---------- */
head("2 · the member challenges window");
/* The member is exempt from this year's assigned training, so the challenges door opens:
   assignedTrainingDone counts an exempt requirement as satisfied. The lock itself is
   suite_trainingexempt's subject; here it would only stand between the suite and the read
   it is proving. */
await sql`INSERT INTO training_exemptions (username, acad_year, year_label, set_by) VALUES (${MEM}, ${acadYear()}, 'suite', ${DIR})`;
const seedChallenge = async (id, starts, ends, state = "published") =>
  sql`INSERT INTO challenges (id, title, starts_at, ends_at, audience, state) VALUES (${id}, ${"Limitwindows " + id}, ${starts}, ${ends}, ${JSON.stringify({ kind: "all" })}::jsonb, ${state})`;
await seedChallenge("lwm-recent", iso(-60), iso(-30));
await seedChallenge("lwm-old", iso(-425), iso(-410));
await seedChallenge("lwm-long", iso(-600), iso(30));
await seedChallenge("lwm-draft", iso(-10), iso(10), "draft");
const memCh = await recognitionRoutes.challenges.run({ body: {}, session: sess(MEM) });
const memChIds = new Set((memCh.challenges || []).map((c) => c.id));
check("the member challenges payload answers, neither off nor locked", memCh.ok === true && !memCh.off && !memCh.locked, J(memCh.error || { off: memCh.off, locked: memCh.locked }));
check("a challenge that started inside thirteen months is in", memChIds.has("lwm-recent"));
check("a challenge that started and ended outside the window is not", !memChIds.has("lwm-old"));
check("a challenge that started long ago but has not ended is in", memChIds.has("lwm-long"));
check("a draft never appears", !memChIds.has("lwm-draft"));

/* ---------- 3 · the admin challenge read ---------- */
head("3 · the admin challenge read");
await seedChallenge("lwch-001", mins(1), iso(2));
await seedChallenge("lwch-002", mins(2), iso(2));
await seedChallenge("lwch-003", mins(3), iso(2));
await sql`INSERT INTO challenge_entries (challenge, username, body, link) VALUES ('lwch-001', ${MEM}, 'first entry', ''), ('lwch-002', ${DIR}, 'second entry', '')`;
const admA = await recognitionRoutes.adminChallenges.run({ session: sess(DIR) });
const aList = (admA.challenges || []).filter((c) => c.id.startsWith("lwch-"));
check("at ordinary sizes every challenge comes back", aList.length === 3, J(aList.map((c) => c.id)));
check("each challenge carries its own entries",
  (aList.find((c) => c.id === "lwch-001") || {}).entries?.length === 1 &&
  (aList.find((c) => c.id === "lwch-001") || {}).entries?.[0]?.body === "first entry" &&
  (aList.find((c) => c.id === "lwch-002") || {}).entries?.length === 1 &&
  (aList.find((c) => c.id === "lwch-003") || {}).entries?.length === 0, J(aList.map((c) => [c.id, (c.entries || []).length])));
await sql`INSERT INTO challenges (id, title, starts_at, ends_at, audience, state)
  SELECT 'lwch-' || LPAD(g::text, 3, '0'), 'Limitwindows bulk ' || g, NOW() + (g || ' minutes')::interval, NOW() + (g || ' minutes')::interval + INTERVAL '2 days', '{"kind":"all"}'::jsonb, 'published'
  FROM generate_series(4, 501) g`;
await sql`INSERT INTO challenge_entries (challenge, username, body, link) VALUES ('lwch-501', ${MEM}, 'newest entry', '')`;
const admB = await recognitionRoutes.adminChallenges.run({ session: sess(DIR) });
const bList = (admB.challenges || []).filter((c) => c.id.startsWith("lwch-"));
check("past the ceiling the read returns 500 challenges", bList.length === 500, J(bList.length));
check("the oldest challenge drops out", !bList.some((c) => c.id === "lwch-001"));
check("the returned challenges keep their entries, the dropped one's entries go with it",
  bList.reduce((n, c) => n + (c.entries || []).length, 0) === 2 &&
  (bList.find((c) => c.id === "lwch-002") || {}).entries?.length === 1 &&
  (bList.find((c) => c.id === "lwch-501") || {}).entries?.length === 1,
  J(bList.reduce((n, c) => n + (c.entries || []).length, 0)));

/* ---------- 4 · the project board ceiling ---------- */
head("4 · the project board ceiling");
await sql`INSERT INTO proj_boards (id, key) VALUES ('engagement', 'engagement')`;
await sql`INSERT INTO proj_items (id, board_id, name) SELECT 'lw-item-' || g, 'engagement', 'Limitwindows item ' || g FROM generate_series(1, 5001) g`;
const board = await projectRoutes.projBoard.run({ body: { inspect: true }, session: sess(DIR) });
check("the board's main read returns at most 5,000 items", board.inspected === true && (board.items || []).length === 5000,
  J({ inspected: board.inspected, n: (board.items || []).length, error: board.error }));

/* ---------- 5 · the roster ceiling ---------- */
head("5 · the roster ceiling");
await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
  SELECT 'lwbulk' || g || '@example.org', 'Limitwindows Bulk ' || g, 'member', TRUE, FALSE, '{}'::jsonb FROM generate_series(1, 10001) g`;
const rr = await peopleRoutes.adminRoster.run({});
check("adminRoster returns at most 10,000 people", (rr.roster || []).length === 10000, J((rr.roster || []).length));

/* ---------- 6 · the reads that keep their shape ---------- */
head("6 · the reads that keep their shape");
const trainingSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/training.mjs"), "utf8");
check("the training matrix read carries the ceiling", trainingSrc.includes("SELECT * FROM people WHERE active = TRUE LIMIT 10000"));
check("the training CSV read carries the ceiling", trainingSrc.includes("SELECT * FROM people WHERE active = TRUE ORDER BY username LIMIT 10000"));
const apiSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/api.mjs"), "utf8");
check("adminSigninsIps still reads the whole signins log, no LIMIT — the decision the ruling kept",
  apiSrc.includes("SELECT id, ip FROM signins ORDER BY ts DESC, id DESC"));

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
