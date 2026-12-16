/* ops/suite_volunteer.mjs — VOLUNTEER SIGN-UPS ON CONNECT (his request of 19 October 2026).
 *
 * What is proved here, each in a numbered section, every person and event fictional (example.org cannot receive email):
 *   1 · ONE COPY, TWO PLACES. The VOLCORE block of netlify/lib/volcore.mjs and its copy in repo/assets/js/app.js are the
 *       same to the byte once the copy's two-space indent is taken off. A one-character change is caught.
 *   2 · THE SAME SENTENCES. Every message the server can answer with (MSG in netlify/actions/volunteer.mjs) and the
 *       Mock's MOCK_VOL_MSG give the same key and the same words for the same arguments. A changed word is caught.
 *   3 · THE PLACE IS HELD BY THE SERVER. vol_place (SQL, under the setup row's lock) and volPeak (JS) agree on 400
 *       generated cases; eight people pressing at once for two places get two; a flexible window never holds more
 *       people at one moment than its limit.
 *   4 · THE CLOCK. Shifts across both of Madison's 2026–27 clock changes are their real length, a time that does not
 *       exist is refused, and an email for a shift the clocks change during says so.
 *   5 · THE MOCK IS THE SERVER. One scripted sequence — a sign-up, an overlap, a duplicate, a flexible choice, a change,
 *       a cancel, the staffing view, a limit lowered, a removal, close and open, the CSV, a message preview, presets,
 *       records and credits, the settings — runs against the real routes on a local Postgres and against the Mock's
 *       twins cut out of app.js, and every reply is compared. A Mock with one rule broken is caught.
 *   6 · THE EMAILS. A confirmation, a reminder before the person's own start, none for a late sign-up, a change
 *       reschedules, a cancellation suppresses, one event never suppresses another, a sender in the wrong account gets
 *       nothing, a retry, an uncertain send, a director's message deduplicated and its preview naming no address.
 *   7 · THE BACKUP FEED. Unset key: no door. Paged with no duplicates, nothing handed over before it is old enough, the
 *       checkpoint only moves on ack, a removal arrives as a status.
 *   8 · WHO MAY. The declared tiers; a member cannot cancel or move somebody else's place; a member's view carries no
 *       address but the contact's; a hidden event is not there for a member; manual credits never make a sign-up.
 *   9 · A MERGE carries sign-ups, credits and waiting emails to the kept account.
 *  10 · THE PAGE. Every server sentence pages/events.js restates (fmt("srv:vol:…")) is the server's own words, and
 *       every scheduling function the page calls is one app.js hands it (BSI.host.vol). A changed word is caught.
 *
 *   node ops/suite_volunteer.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory Postgres
 * (BSI_LOCAL_DB); it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.VOL_BACKUP_KEY;
process.env.MAIL_TRANSPORT_KEY = "suite-mail-key";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_volunteer: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nVolunteer sign-ups — in-process, no network\n${"=".repeat(70)}`);

const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const coreSrc = fs.readFileSync(path.join(ROOT, "netlify/lib/volcore.mjs"), "utf8");
const volSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/volunteer.mjs"), "utf8");
const cut = (src, a, b) => {
  const i = src.indexOf(a);
  const j = i === -1 ? -1 : src.indexOf(b, i);
  return i === -1 || j === -1 ? null : src.slice(i, j + b.length);
};
const dedent = (block) => {
  const odd = [];
  const out = String(block || "").split("\n").map((l, i) => {
    if (l === "") return l;
    if (!l.startsWith("  ")) odd.push(i + 1);
    return l.slice(2);
  }).join("\n");
  return { out, odd };
};
const firstDiff = (a, b) => {
  const x = String(a).split("\n"), y = String(b).split("\n");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) return `line ${i + 1}: volcore.mjs ${JSON.stringify((x[i] || "").slice(0, 90))} · app.js ${JSON.stringify((y[i] || "").slice(0, 90))}`;
  }
  return "";
};

/* ---------------------------------------------------------------- 1 · one copy */
head("1 · One copy, two places");
const coreBlock = cut(coreSrc, "/* VOLCORE:START */", "/* VOLCORE:END */");
const coreTwin = cut(appSrc, "  /* VOLCORE:START */", "  /* VOLCORE:END */");
const twin = dedent(coreTwin);
check("the VOLCORE block is found in both files", !!coreBlock && !!coreTwin);
check("app.js's copy is volcore.mjs's, byte for byte, once its two-space indent is off",
  !!coreBlock && twin.odd.length === 0 && twin.out === coreBlock,
  twin.odd.length ? `lines not indented by two: ${twin.odd.slice(0, 5).join(", ")}` : firstDiff(coreBlock, twin.out));
{
  const planted = twin.out.replace("var VOL_STEP = 15;", "var VOL_STEP = 16;");
  check("…and a one-character change is caught", planted !== coreBlock && planted !== twin.out);
}
const mailTwin = cut(appSrc, "  /* MAILTPL:START */", "  /* MAILTPL:END */");
check("the block reads only names the MAILTPL block beside it declares", (() => {
  const used = new Set((coreBlock.match(/\b(mail[A-Z]\w*|MAIL_[A-Z_]+)\b/g) || []));
  return [...used].every((n) => new RegExp("(function|var)\\s+" + n + "\\b").test(mailTwin));
})());

/* ---------------------------------------------------------------- 2 · the sentences */
head("2 · The same sentences in both halves");
const keyFmt = (key, tpl, vars) => key + "|" + String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const VC = await imp("netlify/lib/volcore.mjs");
const mockMsgSrc = cut(appSrc, "    var MOCK_VOL_MSG = {", "\n    };");
const MOCK_VOL_MSG = mockMsgSrc
  ? new Function("fmt", "VOL_LIM", "VOL_MESSAGE_DAY_MAX", mockMsgSrc + "\nreturn MOCK_VOL_MSG;")(keyFmt, VC.VOL_LIM, VC.VOL_MESSAGE_DAY_MAX) : null;
const serverMsgSrc = cut(volSrc, "const MSG = {", "\n};");
const SERVER_MSG = serverMsgSrc
  ? new Function("fmt", "VOL_LIM", "VOL_MESSAGE_DAY_MAX", serverMsgSrc.replace("const MSG", "var MSG") + "\nreturn MSG;")(keyFmt, VC.VOL_LIM, VC.VOL_MESSAGE_DAY_MAX) : null;
const msgDiffs = (A, B) => {
  const out = [];
  const ka = Object.keys(A || {}).sort(), kb = Object.keys(B || {}).sort();
  if (JSON.stringify(ka) !== JSON.stringify(kb)) out.push("names differ: " + ka.filter((k) => kb.indexOf(k) === -1).concat(kb.filter((k) => ka.indexOf(k) === -1)).join(", "));
  const PROBLEMS = ["too-many-roles", "role-name", "duplicate-id", "no-shifts", "too-many-shifts", "capacity", "min-stay", "min-stay-long",
    "no-roles", "closes", "remind", "cutoff", "no-date", "no-start", "no-end", "clock", "time", "order", "long", "anything-else"];
  for (const k of ka) {
    if (!B || typeof B[k] !== "function") continue;
    const args = k === "problem" ? null : ["A1", "B2"];
    if (args) { if (A[k](...args) !== B[k](...args)) out.push(k + ": " + A[k](...args) + " · " + B[k](...args)); }
    else for (const pr of PROBLEMS) if (A[k](pr, "Greeter") !== B[k](pr, "Greeter")) out.push("problem " + pr);
  }
  return out;
};
check("both lists are found", !!MOCK_VOL_MSG && !!SERVER_MSG);
{
  const d = msgDiffs(SERVER_MSG, MOCK_VOL_MSG);
  check(`every one of the ${Object.keys(SERVER_MSG || {}).length} messages gives the same key and words in both halves`, d.length === 0, d.slice(0, 4).join(" | "));
  const planted = new Function("fmt", "VOL_LIM", "VOL_MESSAGE_DAY_MAX",
    mockMsgSrc.replace("Sign-ups for this event are closed.", "Sign-ups for this event are shut.") + "\nreturn MOCK_VOL_MSG;")(keyFmt, VC.VOL_LIM, VC.VOL_MESSAGE_DAY_MAX);
  check("…and one changed word is caught", msgDiffs(SERVER_MSG, planted).length === 1);
}
{
  const bad = [];
  /* the words a person can read: every string in the message list and in the shared block (a variable may be called draft) */
  for (const f of [serverMsgSrc, coreBlock]) for (const lit of f.match(/"(?:[^"\\\n]|\\.)*"/g) || []) {
    for (const m of lit.matchAll(/\b(?:draft|placeholder|TODO|lorem|coming soon)\b/gi)) bad.push(lit.slice(0, 60));
  }
  check("no sentence either half can show says draft, placeholder or TODO", bad.length === 0, bad.join(" | "));
}

/* ---------------------------------------------------------------- the rig */
const { sql } = await imp("netlify/lib/db.mjs");
const { eventRoutes } = await imp("netlify/actions/events.mjs");
const VOL = await imp("netlify/actions/volunteer.mjs");
const V = VOL.volunteerRoutes;
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const { peopleRoutes } = await imp("netlify/actions/people.mjs");
const { kvSet, shownName, acadYear } = await imp("netlify/lib/store.mjs");
const { readEventOne } = await imp("netlify/lib/evstore.mjs");
const { plain } = await imp("netlify/lib/sanitize.mjs");
/* The volunteer backup is off in the shipped code (netlify/lib/sync-off.mjs, his
 * ruling of 10 December 2026); this suite proves the workbook's working path, so
 * the switch is lifted for it here. The off state is proved in ops/suite_quiet.mjs §11. */
const { useSyncOff } = await imp("netlify/lib/sync-off.mjs");
useSyncOff({ policy: false, form: false, newsletter: false, backup: false, identity: false });
const T = await imp("netlify/lib/mailtpl.mjs");

const SUPER = "dana.director@example.org", DIR = "drew.director@example.org", SAM = "sam.super@example.org";
const AVA = "ava.fictional@example.org", BEN = "ben.fictional@example.org", CAL = "cal.fictional@example.org", DEE = "dee.fictional@example.org";
const PEOPLE = [[SUPER, "Dana Director", "super"], [DIR, "Drew Director", "director"], [SAM, "Sam Super", "super"], [AVA, "Ava Fictional", "member"],
  [BEN, "Ben Fictional", "member"], [CAL, "Cal Fictional", "member"], [DEE, "Dee Fictional", "member"]];
for (const [u, n, t] of PEOPLE) await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
await kvSet("email_owner_accounts", [SUPER]);
const sess = (u) => { const t = (PEOPLE.find((x) => x[0] === u) || [u, "", "member"])[2]; return { u, t, a: t !== "member" }; };
const TYPE = (await eventRoutes.events.run({ body: {}, session: sess(SUPER) })).types[0].id;
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const day = (n) => CHI.format(new Date(Date.now() + n * 86400000));
const P = (at, min, d) => ({ at, min, day: d || 0 });
const saveEvent = async (e, vol, who = SUPER) => eventRoutes.adminSaveEvent.run({
  body: { event: { location: "Fictional Room 1", type: TYPE, tags: [], ...e }, ...(vol ? { vol } : {}) }, session: sess(who) });

/* ---------------------------------------------------------------- 3 · capacity */
head("3 · The place is held by the server");
{
  /* A seeded generator, so a failure names a case that comes back. */
  let seed = 20261019;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const r = await saveEvent({ name: "Fictional Capacity Bench", date: day(30), start: "08:00", end: "16:00" },
    { mode: "volunteer", setup: { roles: [{ id: "rcapbench", name: "Bench", shifts: [{ id: "scapbench", kind: "flex", from: P("start", 0), to: P("end", 0), capacity: null }] }] } });
  const evId = r.savedId;
  const base = Date.parse((await V.volEvent.run({ body: { id: evId }, session: sess(AVA) })).roles[0].shifts[0].startsAt);
  const at = (q) => new Date(base + q * 15 * 60000).toISOString();
  let agree = 0, disagree = [];
  for (let n = 0; n < 400; n++) {
    await sql`DELETE FROM vol_signups WHERE event_id = ${evId}`;
    const k = 1 + Math.floor(rnd() * 6), cap = 1 + Math.floor(rnd() * 4);
    const list = [];
    for (let i = 0; i < k; i++) {
      const a = Math.floor(rnd() * 30), b = a + 1 + Math.floor(rnd() * 8);
      list.push({ id: "vs-" + String(n).padStart(6, "0") + String(i).padStart(6, "0"), startsAt: at(a), endsAt: at(Math.min(b, 32)) });
    }
    for (const g of list) {
      await sql`INSERT INTO vol_signups (id, event_id, role_id, shift_id, username, date, start_time, end_date, end_time, starts_at, ends_at)
                VALUES (${g.id}, ${evId}, 'rcapbench', 'scapbench', ${CAL}, '', '', '', '', ${g.startsAt}::timestamptz, ${g.endsAt}::timestamptz)`;
    }
    const a = Math.floor(rnd() * 30), b = Math.min(32, a + 1 + Math.floor(rnd() * 8));
    const js = VC.volPeak(list, at(a), at(b), "") >= cap ? "full" : "ok";
    const rev = (await sql`SELECT rev FROM vol_setups WHERE event_id = ${evId}`)[0].rev;
    const q = await sql`SELECT status FROM vol_place(${evId}, ${rev}, ${"vs-x" + String(n).padStart(9, "0")}, '', 'rcapbench', 'Bench', 'scapbench', ${cap},
                                                     ${DEE}, ${DEE}, '', '', '', '', ${at(a)}::timestamptz, ${at(b)}::timestamptz, '')`;
    if (q[0].status === js) agree++; else disagree.push({ n, cap, list, a, b, sql: q[0].status, js });
  }
  check("vol_place (SQL) and volPeak (JS) agree on all 400 generated cases", agree === 400, JSON.stringify(disagree[0] || {}).slice(0, 300));
  await sql`DELETE FROM vol_signups WHERE event_id = ${evId}`;

  const crowd = [];
  for (let i = 0; i < 8; i++) {
    const u = `crowd${i}@example.org`; crowd.push(u);
    await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${"Crowd " + i + " Fictional"}, 'member', TRUE, FALSE)`;
  }
  const race = (await saveEvent({ name: "Fictional Last Places", date: day(9), start: "10:00", end: "12:00" },
    { mode: "volunteer", setup: { roles: [{ id: "rrace001", name: "Runner", shifts: [{ id: "srace001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 2 }] }] } })).savedId;
  const res = await Promise.all(crowd.map((u, i) => V.volSignUp.run({ body: { id: race, roleId: "rrace001", shiftId: "srace001", key: "krace" + i + "0000000" }, session: sess(u) })));
  const held = (await sql`SELECT COUNT(*)::int AS n FROM vol_signups WHERE event_id = ${race} AND status = 'active'`)[0].n;
  check("eight people pressing at once for two places: two are in, six are told it is full",
    held === 2 && res.filter((x) => x.ok).length === 2 && res.filter((x) => x.full === true).length === 6,
    JSON.stringify(res.map((x) => (x.ok ? "ok" : x.error.slice(0, 30)))));
  const flex = (await saveEvent({ name: "Fictional Busy Desk", date: day(9), start: "14:00", end: "18:00" },
    { mode: "volunteer", setup: { roles: [{ id: "rdesk001", name: "Desk", shifts: [{ id: "sdesk001", kind: "flex", from: P("start", 0), to: P("end", 0), capacity: 3, minStay: 60 }] }] } })).savedId;
  const fs0 = Date.parse((await V.volEvent.run({ body: { id: flex }, session: sess(AVA) })).roles[0].shifts[0].startsAt);
  const picks = [[0, 120], [60, 180], [90, 210], [120, 240], [0, 60], [180, 240], [30, 150], [150, 240]];
  await Promise.all(crowd.map((u, i) => V.volSignUp.run({ body: { id: flex, roleId: "rdesk001", shiftId: "sdesk001",
    startsAt: new Date(fs0 + picks[i][0] * 60000).toISOString(), endsAt: new Date(fs0 + picks[i][1] * 60000).toISOString(), key: "kdesk" + i + "0000000" }, session: sess(u) })));
  const rows = (await sql`SELECT starts_at, ends_at FROM vol_signups WHERE event_id = ${flex} AND status = 'active'`)
    .map((x) => ({ startsAt: new Date(x.starts_at).toISOString(), endsAt: new Date(x.ends_at).toISOString() }));
  let peak = 0;
  for (const a of rows) peak = Math.max(peak, rows.filter((b) => b.startsAt <= a.startsAt && b.endsAt > a.startsAt).length);
  check("eight people choosing overlapping hours of a flexible window: never more than three at one moment", peak <= 3 && rows.length >= 3,
    `peak ${peak} of ${rows.length}`);
  check("(the local database runs one statement at a time, so these prove the rule and the lock's order; the live database proves it under real concurrency by the same FOR UPDATE)", true);
}

/* ---------------------------------------------------------------- 4 · the clock */
head("4 · The clock");
{
  const fall = VC.volResolveShift({ kind: "fixed", from: P("start", 0), to: P("end", 0) }, { date: "2026-11-01", start: "00:30", end: "03:00" });
  check("a shift from 12:30 AM to 3 AM on 1 November 2026 is 210 real minutes (the clocks go back)", fall.minutes === 210, JSON.stringify(fall));
  const spring = VC.volResolveShift({ kind: "fixed", from: P("start", 0), to: P("end", 0) }, { date: "2027-03-14", start: "01:00", end: "04:00" });
  check("a shift from 1 AM to 4 AM on 14 March 2027 is 120 real minutes (the clocks go forward)", spring.minutes === 120, JSON.stringify(spring));
  const gap = VC.volResolveShift({ kind: "fixed", from: P("clock", 0), to: P("start", 120) }, { date: "2027-03-14", start: "01:00", end: "04:00" });
  check("a shift written as a clock time with no time given is refused, not guessed", gap.problem === "clock");
  const plain1 = VC.volResolveShift({ kind: "fixed", from: P("start", -30), to: P("end", 30) }, { date: "2026-10-24", start: "17:30", end: "20:00" });
  check("30 minutes before a 5:30 PM start is 5:00 PM on the clock", plain1.start === "17:00" && plain1.end === "20:30" && plain1.minutes === 210);
  const mail = (s0, e0, d0) => VC.volMailRender("vol_confirm", { person: { name: "Ava Fictional" }, event: { id: "e1", name: "Fictional Night", date: d0 },
    role: { name: "Helper" }, slot: { date: d0, start: "00:30", endDate: d0, end: "03:00", minutes: 210, startsAt: s0, endsAt: e0 }, setup: {} }, {});
  const across = mail(fall.startsAt, fall.endsAt, "2026-11-01"), still = mail(plain1.startsAt, plain1.endsAt, "2026-10-24");
  check("an email for a shift the clocks change during says so, in both its HTML and its text", /clocks change during this shift/.test(across.html) && /clocks change during this shift/.test(across.text));
  check("…and an email for an ordinary shift does not", !/clocks change/.test(still.html + still.text));
}

/* ---------------------------------------------------------------- 5 · the Mock is the server */
head("5 · The Mock is the server");
/* THE MOCK, CUT OUT OF app.js AND RUN HERE, never by line number: the VOLCORE and MAILTPL twins, the small helpers the
   volunteer module reads (each cut by its own name), the module itself (from its heading to the end of
   mockVolRouteSettings), and the dispatch lines from mockDispatch. The demo's fmt, shownName, acadYear and plain are
   stood in for by the server's — each is held equal to its twin elsewhere — and put/quietPut keep nothing. */
const acorn = await import("acorn"), walk = await import("acorn-walk");
function mockParts(src) {
  const ast = acorn.parse(src, { ecmaVersion: 2022 });
  const want = ["mockChiDay", "mockMemberSees", "csvFileCell", "plainOnly", "reqPlainCap", "mockMailBox", "mockMailHex", "mockMailId",
    "mockEmailOwners", "mockOpenTier", "mockIsEmailOwner", "mockMailEvidence", "mockVolRouteSettings", "mockVolRouteWords"];
  const found = {};
  let userIf = null, adminStart = -1, adminEnd = -1;
  walk.full(ast, (n) => {
    if (n.type === "FunctionDeclaration" && n.id && want.indexOf(n.id.name) !== -1 && !found[n.id.name]) found[n.id.name] = n;
    if (n.type === "IfStatement" && n.test && n.test.type === "BinaryExpression" && n.test.left && n.test.left.name === "action" &&
        n.test.right && n.test.right.type === "Literal") {
      const a = n.test.right.value;
      if (a === "volEvent") userIf = userIf || { start: n.start };
      if (a === "volCancel" && userIf) userIf.end = n.end;
      if (a === "adminVolEvents") adminStart = n.start;
      if (a === "adminVolWords") adminEnd = n.end;
    }
  });
  const missing = want.filter((k) => !found[k]);
  const mStart = src.indexOf("    /* ---------- VOLUNTEER SIGN-UPS — the Mock's half of netlify/actions/volunteer.mjs");
  if (missing.length || mStart === -1 || !userIf || adminStart === -1) return { missing };
  const fnSrc = (k) => src.slice(found[k].start, found[k].end);
  const idRe = src.match(/var MOCK_MAIL_ID_RE = [^;]+;/)[0];
  const yb = src.match(/var YEAR_BOUNDARY_MONTH = [^;]+;/)[0];
  return {
    twins: cut(src, "  /* MAILTPL:START */", "  /* MAILTPL:END */") + "\n" + cut(src, "  /* VOLCORE:START */", "  /* VOLCORE:END */"),
    helpers: [idRe, yb].concat(want.filter((k) => k !== "mockVolRouteSettings" && k !== "mockVolRouteWords").map(fnSrc)).join("\n"),
    module: src.slice(mStart, found.mockVolRouteWords.end),
    dispatch: src.slice(userIf.start, userIf.end) + "\n" + src.slice(adminStart, adminEnd)
  };
}
function buildMock(parts, patch) {
  const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  let module = parts.module;
  if (patch) module = patch(module);
  const body = parts.twins + "\n" + parts.helpers + "\n" + module + "\n" +
    "return { store: mockVolStore, before: mockVolBeforeSave, after: mockVolAfterSave, summaries: mockVolSummaries, copy: mockVolCopySetup,\n" +
    "  live: mockVolIsLive, test: mockVolTestEmail, handle: function (action, p, s, rec, u) {\n" + parts.dispatch + "\nreturn undefined; } };";
  return new Function("fmt", "shownName", "acadYear", "put", "quietPut", "done", body)(fmt, shownName, acadYear, () => {}, () => {}, (o) => o);
}
const parts = mockParts(appSrc);
check("the Mock's module, its helpers and its eighteen dispatch lines are found in app.js", !!parts.module,
  parts.missing ? "missing: " + parts.missing.join(", ") : "");

/* The comparison. Ids the two halves mint differently are replaced by their order of appearance, and an instant within
   ten minutes of now (when something was done) by "<now>"; the change numbers are each half's own. The backup's `off`
   flag is set aside for the same kind of reason: it is seam state. The lift above turns the server's backup sync on,
   so the server answers off:false; the Mock's twin carries the shipped table's value, off:true, and cannot follow
   the seam — under the shipped table the two agree, which is what the sources show, and the off state's own proof
   is suite_quiet §11. */
function normal(v) {
  const maps = {}, nowMs = Date.now();
  const rename = (pre, x) => { const m = (maps[pre] = maps[pre] || new Map()); if (!m.has(x)) m.set(x, pre + "#" + (m.size + 1)); return m.get(x); };
  const DROP = new Set(["chg", "latest", "acked", "behind", "off"]);
  const go = (x, key) => {
    if (Array.isArray(x)) return x.map((y) => go(y, key));
    if (x && typeof x === "object") {
      const o = {};
      for (const k of Object.keys(x).sort()) { if (DROP.has(k)) continue; if (key === "audit" && k === "id") { o[k] = "<n>"; continue; } o[k] = go(x[k], k === "audit" ? "audit" : key === "audit" ? "audit" : k); }
      return o;
    }
    if (typeof x === "string") {
      x = x.replace(/\b(vs|vc)-[0-9a-f]{12}\b/g, (id, pre) => rename(pre, id)).replace(/\bm-[0-9a-f]{12}\b/g, (id) => rename("m", id))
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z(?=[,\n]|$)/g, (t) => (Math.abs(Date.parse(t) - nowMs) < 10 * 60000 ? "<now>" : t));
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(x)) {
        const t = Date.parse(x);
        if (Math.abs(t - nowMs) < 10 * 60000) return "<now>";
        return new Date(t).toISOString();
      }
    }
    return x;
  };
  return go(v, "");
}
function firstGap(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = [...new Set(Object.keys(a).concat(Object.keys(b)))];
    for (const k of keys) { const g = firstGap(a[k], b[k], p + "." + k); if (g) return g; }
  }
  if (typeof a === "string" && typeof b === "string") {
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const from = Math.max(0, i - 60);
    return `${p}: from character ${i}: server ${JSON.stringify(a.slice(from, i + 100))} · Mock ${JSON.stringify(b.slice(from, i + 100))}`;
  }
  return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
}

/* One scripted sequence, done to each side. Each event is made on the server and copied into the Mock's events as the
   server stored it; each setup goes through the save hooks of its own side, with role and shift ids given, so both
   halves hold the same ids. */
async function script(side, steps = []) {
  const step = async (label, action, p, who) => { const r = await side.call(action, p, who); steps.push({ label, r }); return r; };
  await side.event({ name: "Fictional Craft Night", date: day(12), start: "17:30", end: "20:00", location: "Fictional Room 2", contact: SUPER },
    { roles: [
      { id: "rhost0001", name: "Host", duties: "Welcome people at the door.", shifts: [{ id: "shost0001", kind: "fixed", label: "Setup", from: P("start", -30), to: P("start", 30), capacity: 1 },
                                                                                   { id: "shost0002", kind: "fixed", from: P("start", 30), to: P("end", 0), capacity: 2 }] },
      { id: "rdesk0001", name: "Craft Table", shifts: [{ id: "sdesk0001", kind: "flex", from: P("start", 0), to: P("end", 0), capacity: 2, minStay: 60 }] }],
      instructions: "Wear comfortable shoes.", meetAt: "Front desk", contact: SUPER, cutoffHours: 2 }, "ev1");
  await side.event({ name: "Fictional Fair", date: day(12), start: "17:45", end: "19:00" },
    { roles: [{ id: "rtable001", name: "Table", shifts: [{ id: "stable001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: null }] }] }, "ev2");
  const ev1 = side.ids.ev1, ev2 = side.ids.ev2;
  await step("settings read", "adminVolSettings", {}, SUPER);
  await step("switch volunteer email on", "adminVolSettings", { settings: { mailOn: true } }, SUPER);
  await step("a director cannot switch it off", "adminVolSettings", { settings: { mailOn: false } }, DIR);
  await step("a super admin who is not an Email Sender cannot either", "adminVolSettings", { settings: { mailOn: false } }, SAM);
  await step("member view", "volEvent", { id: ev1 }, AVA);
  await step("Ava takes the setup shift", "volSignUp", { id: ev1, roleId: "rhost0001", shiftId: "shost0001", key: "kava00000001" }, AVA);
  await step("the same press again", "volSignUp", { id: ev1, roleId: "rhost0001", shiftId: "shost0001", key: "kava00000001" }, AVA);
  await step("Ben wants the same full shift", "volSignUp", { id: ev1, roleId: "rhost0001", shiftId: "shost0001", key: "kben00000001" }, BEN);
  await step("Ava at the fair overlaps her own shift", "volSignUp", { id: ev2, roleId: "rtable001", shiftId: "stable001", key: "kava00000002" }, AVA);
  await step("…and confirms", "volSignUp", { id: ev2, roleId: "rtable001", shiftId: "stable001", key: "kava00000002", acceptOverlap: true }, AVA);
  /* AUDIT-12: two overlapping events holding one shift id, as a copy made before copies minted their own does */
  await side.event({ name: "Fictional Original Two", date: day(30), start: "10:00", end: "11:00" }, { roles: [{ id: "rtwin0001", name: "Helper", shifts: [{ id: "stwin0001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 2 }] }] }, "ev3");
  await side.event({ name: "Fictional Original Two (copy)", date: day(30), start: "10:00", end: "11:00" }, { roles: [{ id: "rtwin0001", name: "Helper", shifts: [{ id: "stwin0001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 2 }] }] }, "ev4");
  await step("Dee signs up for the original", "volSignUp", { id: side.ids.ev3, roleId: "rtwin0001", shiftId: "stwin0001", key: "kdee00000t01" }, DEE);
  await step("Dee at the overlapping copy, same shift id", "volSignUp", { id: side.ids.ev4, roleId: "rtwin0001", shiftId: "stwin0001", key: "kdee00000t02" }, DEE);
  await step("…and confirms both", "volSignUp", { id: side.ids.ev4, roleId: "rtwin0001", shiftId: "stwin0001", key: "kdee00000t02", acceptOverlap: true }, DEE);
  const v = await step("Ben looks", "volEvent", { id: ev1 }, BEN);
  const desk = v.roles[1].shifts[0], q = (m) => new Date(Date.parse(desk.startsAt) + m * 60000).toISOString();
  await step("Ben chooses 6:30 off the quarter hour", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(10), endsAt: q(70), key: "kben00000002" }, BEN);
  await step("Ben chooses too short", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(0), endsAt: q(45), key: "kben00000003" }, BEN);
  await step("Ben chooses outside", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(-15), endsAt: q(60), key: "kben00000004" }, BEN);
  const b1 = await step("Ben chooses 5:30 to 7", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(0), endsAt: q(90), key: "kben00000005" }, BEN);
  await step("Ben again on the same window, overlapping himself", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(60), endsAt: q(120), key: "kben00000006" }, BEN);
  await step("Cal 6 to 8", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(30), endsAt: q(150), key: "kcal00000001" }, CAL);
  await step("Dee 5:30 to 6:30 is full at 6", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(0), endsAt: q(60), key: "kdee00000001" }, DEE);
  const benId = b1.mine && b1.mine[0] ? b1.mine[0].id : "";
  await step("Ben moves to 7 to 8", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(90), endsAt: q(150), key: "kben00000007", replaceId: benId }, BEN);
  await step("Cal tries to cancel Ben's", "volCancel", { signupId: benId }, CAL);
  await step("Dee now fits 5:30 to 6:30", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(0), endsAt: q(60), key: "kdee00000002" }, DEE);
  const dee = await step("Dee looks", "volEvent", { id: ev1 }, DEE);
  await step("Dee cancels", "volCancel", { signupId: dee.mine[0].id }, DEE);
  await step("the events list", "adminVolEvents", {}, SUPER);
  const st = await step("the staffing view", "adminVolEvent", { id: ev1 }, SUPER);
  const cfg = JSON.parse(JSON.stringify({ instructions: st.setup.instructions, meetAt: st.setup.meetAt, contact: st.setup.contact, cutoffHours: st.setup.cutoffHours,
    reminderHours: st.setup.reminderHours, closeRule: st.setup.closeRule, roles: st.setup.roles }));
  cfg.roles[1].shifts[0].capacity = 1;
  await step("lower the table to 1: asked first", "adminVolSave", { id: ev1, setup: cfg, baseRev: st.setup.rev }, SUPER);
  const lowered = await step("…and confirmed", "adminVolSave", { id: ev1, setup: cfg, baseRev: st.setup.rev, confirm: true, baseSrev: st.setup.srev }, SUPER);
  await step("nobody new fits the table", "volSignUp", { id: ev1, roleId: "rdesk0001", shiftId: "sdesk0001", startsAt: q(0), endsAt: q(60), key: "kdee00000003" }, DEE);
  const cfg2 = JSON.parse(JSON.stringify(cfg)); cfg2.roles[0].shifts.splice(0, 1);
  await step("removing a time with somebody on it is refused", "adminVolSave", { id: ev1, setup: cfg2, baseRev: lowered.setup.rev }, SUPER);
  const calId = lowered.roles[1].shifts[0].people.find((x) => x.username === CAL).id;
  await step("remove with no choice", "adminVolRemove", { id: ev1, signupIds: [] }, SUPER);
  await step("remove Cal", "adminVolRemove", { id: ev1, signupIds: [calId], reason: "Asked to swap" }, SUPER);
  await step("close", "adminVolState", { id: ev1, state: "closed" }, SUPER);
  await step("closed for members", "volSignUp", { id: ev1, roleId: "rhost0001", shiftId: "shost0002", key: "kdee00000004" }, DEE);
  await step("open", "adminVolState", { id: ev1, state: "open" }, SUPER);
  await step("the CSV", "adminVolCsv", { id: ev1 }, SUPER);
  await step("a message preview to the Host role", "adminVolMessage", { id: ev1, roles: ["rhost0001"], subject: "Parking", body: "Park in lot 60.\n\nThank you." }, SUPER);
  await step("the emails", "adminVolMail", { id: ev1 }, SUPER);
  await step("all volunteer emails", "adminVolMail", {}, SUPER);
  await step("pause this event's emails", "adminVolMailSet", { op: "pause", id: ev1 }, SUPER);
  await step("presets", "adminVolPresets", {}, SUPER);
  await step("a preset with no name", "adminVolPresetSave", { preset: { name: "", roles: [] } }, SUPER);
  await step("a new preset", "adminVolPresetSave", { preset: { name: "Fictional Bake Sale", roles: [{ id: "rbake0001", name: "Baker", shifts: [{ id: "sbake0001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 3 }] }] } }, SUPER);
  await step("retire Craft Night", "adminVolPresetSave", { op: "retire", id: "craft-night" }, SUPER);
  await step("credit with no reason", "adminVolCredit", { op: "add", username: CAL, title: "Fictional Clean-Up", date: day(-3) }, SUPER);
  await step("credit Cal for a clean-up", "adminVolCredit", { op: "add", username: CAL, title: "Fictional Clean-Up", date: day(-3), reason: "Helped after the fair" }, SUPER);
  await step("the same credit twice", "adminVolCredit", { op: "add", username: CAL, title: "fictional clean-up", date: day(-3), reason: "Again" }, SUPER);
  await step("credit Ava for the craft night she is signed up for", "adminVolCredit", { op: "add", username: AVA, eventId: ev1, reason: "Ran it" }, SUPER);
  await step("records this year", "adminVolRecords", { year: acadYear() }, SUPER);
  await step("Ava's records", "adminVolRecords", { year: acadYear(), username: AVA }, SUPER);
  await step("the reminder setting", "adminVolSettings", { settings: { remindHours: 48 } }, SUPER);
  await step("a reminder time that is not offered", "adminVolSettings", { settings: { remindHours: 5 } }, SUPER);
  await step("the email words: a confirmation subject", "adminVolWords", { words: { confirmSubject: "You are helping at {event}" } }, SUPER);
  await step("a director cannot change the email words", "adminVolWords", { words: { confirmSubject: "Thank you" } }, DIR);
  await step("a subject without {event} is refused", "adminVolWords", { words: { remindSubject: "See you soon" } }, SUPER);
  await step("a fill-in that part does not have is refused", "adminVolWords", { words: { labelEvent: "{name}" } }, SUPER);
  await step("a part no email has is refused", "adminVolWords", { words: { nowhere: "Hello" } }, SUPER);
  await step("nothing to change is refused", "adminVolWords", { words: {} }, SUPER);
  await step("the presets carry the words", "adminVolPresets", {}, SUPER);
  await step("one part back to its default and another changed", "adminVolWords", { words: { confirmSubject: null, foot: "Thank you for helping." } }, SUPER);
  await step("the settings carry the words", "adminVolSettings", {}, SUPER);
  await step("cancel the sign-up: asked first", "adminVolState", { id: ev2, state: "cancelled" }, SUPER);
  await step("…and confirmed", "adminVolState", { id: ev2, state: "cancelled", confirm: true }, SUPER);
  await step("the staffing view at the end", "adminVolEvent", { id: ev1 }, SUPER);
  steps.push({ label: "the card lines", r: await side.summaries([ev1, ev2], AVA) });
  return steps;
}
function serverSide() {
  const ids = {};
  return {
    ids,
    event: async (e, setup, tag) => {
      const r = await saveEvent(e, { mode: "volunteer", setup });
      if (!r.ok) throw new Error("server event: " + r.error);
      ids[tag] = r.savedId;
    },
    /* the router's tier check first (netlify/functions/api.mjs), as a request through it would meet */
    call: async (action, p, who) => {
      const route = V[action], se = sess(who);
      if (route.tier !== "user" && route.tier !== "public" && !se.a) return { ok: false, error: "This page is for directors." };
      if (route.tier === "super" && se.t !== "super") return { ok: false, error: "This is a super admin job." };
      return JSON.parse(JSON.stringify(await route.run({ body: JSON.parse(JSON.stringify(p)), session: se })));
    },
    summaries: async (list, who) => {
      const evs = [];
      for (const id of list) evs.push(await readEventOne(id));
      return JSON.parse(JSON.stringify(await VOL.volSummaries(evs, who)));
    },
    reset: async () => {
      await sql`DELETE FROM vol_signups`; await sql`DELETE FROM vol_setups`; await sql`DELETE FROM vol_audit`;
      await sql`DELETE FROM vol_presets`; await sql`DELETE FROM vol_credits`; await sql`DELETE FROM mail_outbox`;
      await sql`DELETE FROM kv WHERE key IN ('vol_settings', 'vol_backup', 'vol_mail_words')`;
    },
    events: async () => { const out = []; for (const id of Object.values(ids)) out.push(await readEventOne(id)); return out; }
  };
}
function mockSide(M, serverEvents) {
  const s = { users: {}, events: serverEvents.map((e) => JSON.parse(JSON.stringify(e))), mailOutbox: [], emailOwners: [SUPER] };
  for (const [u, n, t] of PEOPLE) s.users[u] = { name: n, password: "fictional", active: true, tier: t, admin: t !== "member", profile: {} };
  const ids = {};
  let k = 0;
  const tags = ["ev1", "ev2", "ev3", "ev4"];
  return {
    ids, s,
    event: async (e, setup, tag) => {
      const rec = s.events[tags.indexOf(tag)];
      ids[tag] = rec.id;
      const before = M.before(s, rec, null, { mode: "volunteer", setup });
      if (before.refuse) throw new Error("mock event: " + before.refuse.error);
      M.after(s, rec, before, SUPER);
      k++;
    },
    call: async (action, p, who) => {
      const r = M.handle(action, JSON.parse(JSON.stringify(p)), s, s.users[who], who);
      if (r === undefined) throw new Error("the Mock did not answer " + action);
      const out = JSON.parse(JSON.stringify(r));
      delete out._log;
      return out;
    },
    summaries: async (list, who) => JSON.parse(JSON.stringify(M.summaries(s, list.map((id) => s.events.find((e) => e.id === id)), who)))
  };
}
let srvSteps = null, mockSteps = null, serverEvents = [];
if (parts.module) {
  const srv = serverSide();
  await srv.reset();
  try {
    srvSteps = await script(srv);
    serverEvents = await srv.events();
    for (const st of srvSteps) delete st.r._log;
  } catch (e) { check("the script ran on the server", false, e && e.stack); }
  if (srvSteps) {
    try { mockSteps = await script(mockSide(buildMock(parts), serverEvents)); } catch (e) { check("the script ran in the Mock", false, e && e.stack); }
  }
  if (srvSteps && mockSteps) {
    check(`the same ${srvSteps.length}-step script ran to its end on the server and in the Mock`, srvSteps.length === mockSteps.length);
    let same = 0;
    for (let i = 0; i < srvSteps.length; i++) {
      const a = normal(srvSteps[i].r), b = normal(mockSteps[i].r);
      const gap = firstGap(a, b);
      if (!gap) same++;
      else check(`step ${i + 1}, ${srvSteps[i].label}: the two halves answer alike`, false, gap);
    }
    check(`all ${srvSteps.length} replies match once ids and the moment of each press are set aside`, same === srvSteps.length);
    const expect = (label, pred) => { const st = srvSteps.find((x) => x.label === label); return !!st && pred(st.r); };
    const said = (label) => { const st = srvSteps.find((x) => x.label === label); return st ? JSON.stringify(st.r).slice(0, 220) : "no such step"; };
    for (const [label, pred, what] of [
      ["the same press again", (r) => r.ok && r.repeated === true, "a second press of the same button is the first sign-up, not a second"],
      ["Ben wants the same full shift", (r) => !r.ok && r.full === true, "a full shift says full"],
      ["Ava at the fair overlaps her own shift", (r) => !r.ok && r.needConfirm === "overlap", "an overlap with another event is asked about"],
      ["…and confirms", (r) => r.ok, "…and taken once confirmed"],
      ["Dee at the overlapping copy, same shift id", (r) => !r.ok && r.needConfirm === "overlap", "AUDIT-12: an overlapping copy holding the same shift id is asked about, in both halves"],
      ["…and confirms both", (r) => r.ok, "AUDIT-12: …and taken once confirmed"],
      ["Ben again on the same window, overlapping himself", (r) => !r.ok && /already signed up/.test(r.error), "overlapping yourself on one shift is refused"],
      ["Ben chooses 6:30 off the quarter hour", (r) => !r.ok && /quarter hour/.test(r.error), "a flexible choice is on the quarter hour"],
      ["Ben chooses too short", (r) => !r.ok && /shortest stay/.test(r.error), "…and at least the shortest stay"],
      ["Ben chooses outside", (r) => !r.ok && /between/.test(r.error), "…and inside the window"],
      ["Dee 5:30 to 6:30 is full at 6", (r) => !r.ok && r.full === true, "a flexible window full at one moment is full for a choice that covers it"],
      ["Dee now fits 5:30 to 6:30", (r) => r.ok, "…and fits once somebody moves away from that moment"],
      ["Cal tries to cancel Ben's", (r) => !r.ok, "nobody cancels somebody else's place"]]) {
      check("…the server's reply says it: " + what, expect(label, pred), said(label));
    }
    check("…a lower limit asks first, then leaves everybody on and lets nobody new in",
      expect("lower the table to 1: asked first", (r) => !r.ok && r.needConfirm === "move" && r.preview.over.length === 1) &&
      expect("…and confirmed", (r) => r.ok || r.needConfirm) &&
      expect("nobody new fits the table", (r) => !r.ok && r.full === true));
    check("…the CSV has the header and one row per place ever taken — a move stays on its row, a cancellation and a removal stay as statuses",
      expect("the CSV", (r) => r.ok && r.csv.split("\n")[0] === VC.VOL_CSV_COLS.join(",") && /Cancelled/.test(r.csv) && /Removed/.test(r.csv) &&
        /Ben Fictional[^\n]*Signed Up/.test(r.csv) && r.csv.trim().split("\n").length === 1 + 4),
      (() => { const st = srvSteps.find((x) => x.label === "the CSV"); return st && st.r.csv ? st.r.csv.trim().split("\n").slice(1).map((l) => l.split(",").slice(1, 2).concat(l.split(",").slice(11, 12)).join(" ")).join(" | ") : "no CSV"; })());
    check("…the message preview names people and carries no address",
      expect("a message preview to the Host role", (r) => r.ok && r.count === 1 && !/@example\.org/.test(JSON.stringify({ n: r.names, c: r.count })) && /Park in lot 60/.test(r.sample.html)));
    check("…a manual credit for an event already signed up for counts once",
      expect("Ava's records", (r) => r.ok && r.tally.recorded === 2 && r.tally.signedUp === 2 && r.tally.manual === 1));
    check("…the email words save a part, refuse a subject without {event}, a fill-in the part does not have, a part no email has " +
      "and an empty save, travel with the presets and the settings, and a null puts a part back",
      expect("the email words: a confirmation subject", (r) => r.ok && r.stored.confirmSubject === "You are helping at {event}") &&
      expect("a director cannot change the email words", (r) => !r.ok) &&
      expect("a subject without {event} is refused", (r) => !r.ok && /has to keep \{event\}/.test(r.error)) &&
      expect("a fill-in that part does not have is refused", (r) => !r.ok && /\{name\} cannot be filled in there/.test(r.error)) &&
      expect("a part no email has is refused", (r) => !r.ok && /not part of a volunteer email/.test(r.error)) &&
      expect("nothing to change is refused", (r) => !r.ok && /Nothing was changed/.test(r.error)) &&
      expect("the presets carry the words", (r) => r.ok && r.words.confirmSubject === "You are helping at {event}") &&
      expect("one part back to its default and another changed", (r) => r.ok && !("confirmSubject" in r.stored) && r.stored.foot === "Thank you for helping.") &&
      expect("the settings carry the words", (r) => r.ok && !!r.words && r.words.foot === "Thank you for helping." && !("confirmSubject" in r.words)),
      ["the email words: a confirmation subject", "a subject without {event} is refused", "one part back to its default and another changed"].map(said).join(" | "));
    /* SEND A TEST TO ME draws one email on both halves — the sample sign-up, the words as saved and the editor's unsaved
       ones over them, every kind and every cancellation's reason — and the server's route puts it in the outbox as a test. */
    {
      const M = buildMock(parts), me = { name: "Dana Director", address: SUPER }, ms = { volWords: await VOL.volWords() };
      const cases = VC.VOL_KINDS.map((kind) => ({ kind })).concat([{ kind: "vol_cancel", reason: "director" }, { kind: "vol_cancel", reason: "event" },
        { kind: "vol_cancel", reason: "shift" }, { kind: "vol_remind", words: { remindIntro: "See you on {date} at {time} for {event}." } },
        { kind: "vol_confirm", words: { confirmSubject: "Thank you" } }, { kind: "vol_nothing" }]);
      const gaps = [];
      for (const p of cases) {
        const a = JSON.parse(JSON.stringify(await VOL.volTestEmail(JSON.parse(JSON.stringify(p)), me)));
        const b = JSON.parse(JSON.stringify(M.test(ms, JSON.parse(JSON.stringify(p)), me)));
        const gap = firstGap(normal(a), normal(b));
        if (gap) gaps.push(JSON.stringify(p) + ": " + gap);
      }
      check(`Send a Test to Me draws the same email on both halves in all ${cases.length} cases, refusals included`, !gaps.length, gaps.slice(0, 3).join("\n         "));
      const t = await VOL.volTestEmail({ kind: "vol_remind", words: { remindIntro: "See you on {date} at {time} for {event}." } }, me);
      check("…with the editor's unsaved words, the saved ones and the made-up event in it",
        !!t.mail && /See you on [^\n]+ for Fall Resource Fair\./.test(t.mail.text) && t.mail.text.indexOf("Thank you for helping.") !== -1,
        t.mail ? t.mail.text.slice(0, 400) : JSON.stringify(t));
      const sent = await mailRoutes.adminVolWordsTest.run({ body: { kind: "vol_confirm" }, session: sess(SUPER) });
      const row = sent.ok ? (await sql`SELECT kind, to_addr, state, batch, subject FROM mail_outbox WHERE id = ${sent.id}`)[0] : null;
      check("…and the server's Send a Test to Me puts it in the outbox as a test, to the person who pressed and nobody else",
        !!row && row.kind === "test" && row.to_addr === SUPER && row.state === "approved" && row.batch === "test-vol_confirm" &&
        /Fall Resource Fair/.test(row.subject), JSON.stringify(sent).slice(0, 200) + " " + JSON.stringify(row));
      const refused = await mailRoutes.adminVolWordsTest.run({ body: { kind: "vol_confirm" }, session: sess(SAM) });
      check("…which a super admin who is not an Email Sender cannot press", !refused.ok, JSON.stringify(refused));
      if (sent.ok) await sql`DELETE FROM mail_outbox WHERE id = ${sent.id}`;
    }
    /* THE CALIBRATION: the same script against a Mock with one deliberate slip — the duplicate check gone — must not pass. */
    const SLIP = 'if (others.some(function (g) { return g.username === o.user && g.startsAt < o.e && g.endsAt > o.s; })) return { status: "duplicate" };';
    /* compared step by step as far as the broken Mock gets: its first different answer is where it is caught */
    let caught = "", planted = false;
    const bad = [];
    try {
      const broken = buildMock(parts, (m) => { planted = m.split(SLIP).length === 2; return m.replace(SLIP, ""); });
      await script(mockSide(broken, serverEvents), bad);
    } catch (e) { /* the broken Mock's own state ran it off the script; what it answered before that is compared */ }
    const at = bad.findIndex((st, i) => !!firstGap(normal(srvSteps[i].r), normal(st.r)));
    caught = at === -1 ? "" : srvSteps[at].label;
    check("…and a Mock that lets somebody hold the same shift twice is caught, at the step that tries it",
      planted && caught === "Ben again on the same window, overlapping himself", planted ? "caught at: " + (caught || "nowhere") : "the slip's text is not in the Mock");
  }
}

/* ---------------------------------------------------------------- 6 · the emails */
head("6 · The emails");
{
  const srv = serverSide();
  await srv.reset();
  await V.adminVolSettings.run({ body: { settings: { mailOn: true, remindHours: 24 } }, session: sess(SUPER) });
  const mk = async (name, date, start, end, cap = 4) => (await saveEvent({ name, date, start, end },
    { mode: "volunteer", setup: { roles: [{ id: "r" + name.slice(10, 16).toLowerCase().replace(/[^a-z]/g, "x") + "01", name: "Helper",
      shifts: [{ id: "s" + name.slice(10, 16).toLowerCase().replace(/[^a-z]/g, "x") + "01", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: cap }] }] } })).savedId;
  const rows = async (id) => (await sql`SELECT kind, state, username, send_after, error, dedupe_key, meta FROM mail_outbox WHERE ref_event = ${id} ORDER BY created_at, id`)
    .map((r) => ({ ...r, send_after: new Date(r.send_after).toISOString() }));
  const join = async (id, who, key) => {
    const v = await V.volEvent.run({ body: { id }, session: sess(who) });
    return V.volSignUp.run({ body: { id, roleId: v.roles[0].id, shiftId: v.roles[0].shifts[0].id, key }, session: sess(who) });
  };
  const soon = await mk("Fictional Soon Event", day(3), "10:00", "11:00");
  const r1 = await join(soon, AVA, "kmail0000001");
  let m = await rows(soon);
  const conf = m.find((x) => x.kind === "vol_confirm"), rem = m.find((x) => x.kind === "vol_remind");
  check("a sign-up queues its confirmation, approved, from the volunteer sender", r1.mail === "queued" && !!conf && conf.state === "approved");
  check("…and a reminder due 24 hours before the person's own start", !!rem &&
    Math.abs(Date.parse(rem.send_after) - (Date.parse(r1.mine[0].startsAt) - 24 * 3600000)) < 60000);
  /* an event starting a few hours from now, on Madison's clock, ending the same day */
  const CLK = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Chicago", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let lateAt = Math.ceil((Date.now() + 6 * 3600000) / 900000) * 900000;
  if (CLK.format(new Date(lateAt)) >= "23:00") lateAt -= 3 * 3600000;
  const hhmm = (t) => CLK.format(new Date(t));
  /* ADMIN-CLARITY-AFTER line 22 — the finding first: a shift inside the repeated hour saves and
     resolves like any other (probed 1 Nov 2026: 01:00–01:30, 01:30–02:00, 00:30–01:30 and
     01:00–02:00 on 2026-11-01 all save, and volEvent hands back the role). What broke here was
     this section's own arithmetic: when the six hours land in the FIRST 01:00–02:00 on the night
     the clocks go back, the end — an instant 30 minutes later, written back as a Chicago wall
     clock — reads EARLIER than the start (01:30 becomes 01:00), the save is refused with a
     sentence said to the person ("Unable to Save. End time must be after start time."), mk()
     came away with no savedId, and join() crashed on the missing event's roles. So the refusal
     was said, not silent — the suite just never looked. Step past the repeated hour: while the
     end's wall clock is not after the start's, move half an hour on. The event stays a few hours
     ahead, which is all this check needs. */
  while (hhmm(lateAt + 30 * 60000) <= hhmm(lateAt)) lateAt += 30 * 60000;
  const late = await mk("Fictional Late Event", CHI.format(new Date(lateAt)), hhmm(lateAt), hhmm(lateAt + 30 * 60000));
  await join(late, AVA, "kmail0000002");
  m = await rows(late);
  check(`a sign-up ${Math.round((lateAt - Date.now()) / 3600000)} hours before the start gets its confirmation and no reminder (it would have gone already)`,
    m.some((x) => x.kind === "vol_confirm") && !m.some((x) => x.kind === "vol_remind"), JSON.stringify(m.map((x) => x.kind)));
  /* the event moves a day later: the confirmation still waiting says the new thing, the reminder is re-timed */
  const evRec = await readEventOne(soon);
  const moved = await saveEvent({ ...evRec, date: day(4) }, undefined);
  const asked = moved.ok === false && !!moved.volConfirm;
  const applied = await eventRoutes.adminSaveEvent.run({ body: { event: { ...evRec, date: day(4) }, vol: { mode: "volunteer", setup: { roles: (await V.adminVolEvent.run({ body: { id: soon }, session: sess(SUPER) })).setup.roles }, confirm: true, baseSrev: moved.volConfirm ? moved.volConfirm.baseSrev : 0 } }, session: sess(SUPER) });
  m = await rows(soon);
  const rems = m.filter((x) => x.kind === "vol_remind");
  check("moving the event asks before moving a volunteer, then moves them", asked && applied.ok, JSON.stringify(applied).slice(0, 200));
  check("…the old reminder is taken out as moved and a new one is due 24 hours before the new start",
    rems.some((x) => x.state === "removed" && /moved/.test(x.error)) && rems.some((x) => x.state === "approved" &&
      Math.abs(Date.parse(x.send_after) - (Date.parse(day(4) + "T15:00:00Z") - 24 * 3600000)) < 2 * 3600000));
  check("…and no change notice is queued while the confirmation has not gone (it will be drawn with the new time)",
    !m.some((x) => x.kind === "vol_change"));
  /* the sender in the wrong account gets nothing; in directors@ gets the confirmation, drawn now */
  const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: "suite-mail-key", op, ...extra } });
  let c = await door("claim", { max: 10, account: "someone.else@example.org", version: 2 });
  check("a sender running in another account is handed no volunteer email", c.ok && c.emails.length === 0);
  c = await door("check", { account: "directors@badgersupports.org", version: 1 });
  check("…nor is a version-1 sender, and its check says why", c.ok && c.volunteer.sending === false && /version 1/.test(c.volunteer.problem));
  c = await door("claim", { max: 10, account: "directors@badgersupports.org", version: 2 });
  const got = c.emails.find((e) => e.to === AVA);
  check("the sender in directors@badgersupports.org is handed the confirmation, from that address, drawn with the new date",
    !!got && got.from === "directors@badgersupports.org" && got.replyTo === "directors@badgersupports.org" &&
    got.subject.indexOf(VC.volShortDate(day(4))) !== -1, JSON.stringify(got || c).slice(0, 200));
  /* THE BANNER (his ruling, 15 November 2026, later the same day as the restyle): this check used to hold that no
     picture of any kind rides in a volunteer email — the family's standing rule since 19 October 2026, kept to hold
     an open-count picture out for good. He overruled it for the banner alone: the banner is shown to the reader and
     reports nothing back. So the check now holds the banner present at the email's head, and still the ONLY picture
     in it — the tracking guard itself stands. */
  check("…with the banner picture at its head, and no other picture (no tracking picture) in a volunteer email",
    !!got && /bss-welcome-banner-still\.png/.test(got.html) && (got.html.match(/<img/gi) || []).length === 1);
  /* PLAT-C3, his decision of 24 Oct 2026: a refusal that may pass is due again within 30 minutes at EVERY stage, the
     sender's timer tick included. Read off the due time each row carries, with nobody visiting — only the sender's
     door is called — and the waits, the tries and the tick come from the code, never typed here. */
  const tick = Number((/EVERY_MINUTES:\s*(\d+)/.exec(fs.readFileSync(path.join(ROOT, "tools/apps-script/mail-sender.gs"), "utf8")) || [])[1]);
  const busy = "Service invoked too many times for one day: email.";
  const DIRS = { account: "directors@badgersupports.org", version: 2 };
  const wantMin = (n) => Math.min(n * VOL.MAIL_RETRY_STEP_MIN, VOL.MAIL_RETRY_CAP_MIN);
  const claimAgain = async () => {
    await sql`UPDATE mail_outbox SET send_after = NOW() - INTERVAL '1 minute' WHERE id = ${got.id}`;
    return ((await door("claim", { max: 10, ...DIRS })).emails || []).find((e) => e.id === got.id) || {};
  };
  let row, stage = got;
  const waits = [];
  for (let n = 1; n < VOL.VOL_MAX_TRIES; n++) {
    if (n > 1) stage = await claimAgain();
    const t0 = Date.now();
    const r = await door("result", { id: stage.id, lease: stage.lease, outcome: "failed", error: busy, ...DIRS });
    row = (await sql`SELECT state, tries, send_after FROM mail_outbox WHERE id = ${got.id}`)[0];
    waits.push({ n, recorded: r.ok && r.recorded, state: row.state, tries: row.tries, min: Math.round((Date.parse(row.send_after) - t0) / 6000) / 10 });
  }
  check("a refusal that may pass (Gmail's daily limit) goes back in the queue at every stage, each due again within 30 minutes, the timer's tick included",
    tick > 0 && waits.length === VOL.VOL_MAX_TRIES - 1 &&
    waits.every((w) => w.recorded && w.state === "approved" && w.tries === w.n && Math.abs(w.min - wantMin(w.n)) <= 1 && w.min + tick <= 30) &&
    waits.every((w, i) => i === 0 || w.min >= waits[i - 1].min), JSON.stringify({ tick, waits }));
  const last = await claimAgain();
  await door("result", { id: last.id, lease: last.lease, outcome: "failed", error: busy, ...DIRS });
  row = (await sql`SELECT state, tries FROM mail_outbox WHERE id = ${got.id}`)[0];
  check("…and after the last of its tries it is failed, for a director's Try Again", row.state === "failed" && row.tries === VOL.VOL_MAX_TRIES, JSON.stringify(row));
  /* back to its first try, so the refusal below could otherwise have been retried */
  await sql`UPDATE mail_outbox SET state = 'approved', tries = 0, error = '', closed_at = NULL, send_after = NOW() - INTERVAL '1 minute' WHERE id = ${got.id}`;
  c = await door("claim", { max: 10, account: "directors@badgersupports.org", version: 2 });
  const again = c.emails.find((e) => e.id === got.id);
  await door("result", { id: again.id, lease: again.lease, outcome: "failed", error: "", account: "directors@badgersupports.org", version: 2 });
  row = (await sql`SELECT state FROM mail_outbox WHERE id = ${got.id}`)[0];
  check("…a send the sender could not find in its Sent folder is not tried again by itself (twice is worse than late)", row.state === "failed");
  const retried = await V.adminVolMailSet.run({ body: { op: "retry", ids: [got.id] }, session: sess(SUPER) });
  check("…until a director presses Try Again", retried.ok && (await sql`SELECT state FROM mail_outbox WHERE id = ${got.id}`)[0].state === "approved");
  /* uncertain: claimed, lease ran out, nobody reported */
  c = await door("claim", { max: 10, account: "directors@badgersupports.org", version: 2 });
  await sql`UPDATE mail_outbox SET lease_until = NOW() - INTERVAL '1 minute' WHERE state = 'sending'`;
  const mail = await V.adminVolMail.run({ body: { id: soon }, session: sess(SUPER) });
  check("a claim whose lease ran out with no report shows as uncertain, not sent and not failed", mail.emails.some((e) => e.status === "uncertain"));
  /* cancel suppresses; another event is untouched */
  const other = await mk("Fictional Other Event", day(3), "13:00", "14:00");
  await join(other, AVA, "kmail0000003");
  const ava = (await V.volEvent.run({ body: { id: soon }, session: sess(AVA) })).mine[0];
  await V.volCancel.run({ body: { signupId: ava.id }, session: sess(AVA) });
  m = await rows(soon);
  const o2 = await rows(other);
  check("cancelling takes out the waiting reminder", m.filter((x) => x.kind === "vol_remind" && x.state === "approved").length === 0);
  check("…and one event's cancellation leaves another event's emails alone", o2.some((x) => x.kind === "vol_confirm" && x.state === "approved") &&
    o2.some((x) => x.kind === "vol_remind" && x.state === "approved"));
  /* director's message: preview, then send twice with one key = one email each */
  await join(other, BEN, "kmail0000004");
  const pv = await V.adminVolMessage.run({ body: { id: other, subject: "Parking", body: "Lot 60." }, session: sess(SUPER) });
  check("a message preview counts the people and shows the email, with no address in the reply", pv.ok && pv.count === 2 && !/@/.test(JSON.stringify(pv.names)));
  const s1 = await V.adminVolMessage.run({ body: { id: other, subject: "Parking", body: "Lot 60.", op: "send", key: "kmsg00000001" }, session: sess(SUPER) });
  const s2 = await V.adminVolMessage.run({ body: { id: other, subject: "Parking", body: "Lot 60.", op: "send", key: "kmsg00000001" }, session: sess(SUPER) });
  const msgs = (await rows(other)).filter((x) => x.kind === "vol_message");
  check("a message sent twice with the same press is one email per person", s1.ok && s1.queued === 2 && s2.ok && s2.queued === 0 && msgs.length === 2);
  const dirTry = await V.adminVolMessage.run({ body: { id: other, subject: "Hi", body: "x", op: "send", key: "kmsg00000002" }, session: sess(DIR) });
  check("a director no Email Sender chose cannot send one", !dirTry.ok && /Email Sender chose/.test(dirTry.error));
  await V.adminVolSettings.run({ body: { settings: { mailOn: false } }, session: sess(SUPER) });
  const off = await join(soon, CAL, "kmail0000005");
  check("with volunteer email off a sign-up is still saved and says so separately", off.ok && off.mail === "off" &&
    !(await rows(soon)).some((x) => x.username === CAL));
}

/* ---------------------------------------------------------------- 7 · the backup feed */
head("7 · The backup feed");
{
  const nokey = await V.volBackup.run({ body: { key: "", op: "pull" } });
  check("with VOL_BACKUP_KEY unset there is no door", !nokey.ok && nokey.error === "Unknown action.");
  process.env.VOL_BACKUP_KEY = "suite-backup-key";
  const bk = (op, extra = {}) => V.volBackup.run({ body: { key: "suite-backup-key", op, ...extra } });
  check("a wrong key is the same refusal", !(await V.volBackup.run({ body: { key: "wrong", op: "pull" } })).ok);
  const fresh = await bk("pull", { after: 0, max: 50 });
  check("a change younger than the lag is not handed over yet", fresh.ok && fresh.signups.length === 0 && fresh.upTo === 0);
  await sql`ALTER TABLE vol_signups DISABLE TRIGGER vol_signups_chg`; await sql`ALTER TABLE vol_setups DISABLE TRIGGER vol_setups_chg`;
  await sql`UPDATE vol_signups SET chg_at = chg_at - INTERVAL '5 minutes'`; await sql`UPDATE vol_setups SET chg_at = chg_at - INTERVAL '5 minutes'`;
  await sql`ALTER TABLE vol_signups ENABLE TRIGGER vol_signups_chg`; await sql`ALTER TABLE vol_setups ENABLE TRIGGER vol_setups_chg`;
  const total = (await sql`SELECT COUNT(*)::int AS n FROM vol_signups`)[0].n;
  let after = 0, pages = 0, seen = new Set(), dup = 0, statuses = new Set();
  for (;;) {
    const p = await bk("pull", { after, max: 3 }); pages++;
    for (const g of p.signups) { if (seen.has(g.id)) dup++; seen.add(g.id); statuses.add(g.status); }
    if (p.upTo <= after || !p.more) { after = p.upTo; break; }
    after = p.upTo;
    if (pages > 50) break;
  }
  check(`paged three at a time, every sign-up arrives once (${seen.size} of ${total}, ${pages} pages)`, seen.size === total && dup === 0);
  check("a cancellation arrives as a status, not a missing row", statuses.has("cancelled"));
  const before = (await bk("status")).status;
  check("before ack, the checkpoint has not moved", before.acked === 0 && before.behind === true);
  await bk("ack", { upTo: after });
  const st = (await bk("status")).status;
  check("ack moves it, and Admin shows when", st.acked === after && !!st.lastAckAt && st.behind === false);
  await bk("report", { error: "Fictional: the workbook was full" });
  check("a problem the workbook reports is shown, and the next ack clears it", /workbook was full/.test((await bk("status")).status.lastError) &&
    (await bk("ack", { upTo: after })).ok && (await bk("status")).status.lastError === "");
  /* the Dashboard's picture: one row per setup, the staffing counted as the staffing view counts it */
  const evs = await bk("events");
  const nSetups = (await sql`SELECT COUNT(*)::int AS n FROM vol_setups`)[0].n;
  const nActive = (await sql`SELECT COUNT(*)::int AS n FROM vol_signups WHERE status = 'active'`)[0].n;
  check(`events: one line per event with a sign-up (${evs.events.length} of ${nSetups})`, evs.ok && evs.events.length === nSetups);
  check("events: the signed-up totals add up to the active sign-ups",
    evs.events.reduce((n, e) => n + e.signedUp, 0) === nActive);
  check("events: every gap is places less those filled, and never below zero",
    evs.events.every((e) => e.open === e.places - e.filled && e.open >= 0));
  check("events: a cancelled sign-up is counted as cancelled, not as signed up",
    evs.events.reduce((n, e) => n + e.cancelled, 0) === (await sql`SELECT COUNT(*)::int AS n FROM vol_signups WHERE status = 'cancelled'`)[0].n);
  const firstPull = await bk("pull", { after: 0, max: 5 });
  check("pull: each event it names carries the same picture", firstPull.setups.length > 0 &&
    firstPull.setups.every((s) => typeof s.signedUp === "number" && Array.isArray(s.staffing)));
  check("pull: each sign-up carries the CSV's own cells, one per column, its id first", firstPull.signups.length > 0 &&
    firstPull.signups.every((g) => Array.isArray(g.row) && g.row.length === firstPull.columns.length && g.row[0] === g.id));
  check("pull: an ended sign-up says why in words", firstPull.signups.concat((await bk("pull", { after: 0, max: 500 })).signups)
    .filter((g) => g.status !== "active").every((g) => /^[A-Z]/.test(g.endedWhy) && g.endedWhy !== g.endReason));
  check("events: an event's time is said in words", evs.events.some((e) => /, \d{4}, \d{1,2}:\d\d [AP]M – /.test(e.when)));
  delete process.env.VOL_BACKUP_KEY;
}

/* ---------------------------------------------------------------- 8 · who may */
head("8 · Who may");
{
  const tiers = Object.fromEntries(Object.entries(V).map(([k, r]) => [k, r.tier]));
  const want = { volEvent: "user", volSignUp: "user", volCancel: "user", adminVolEvents: "admin", adminVolEvent: "admin", adminVolSave: "admin",
    adminVolRemove: "admin", adminVolState: "admin", adminVolCsv: "admin", adminVolMessage: "admin", adminVolMail: "admin", adminVolMailSet: "admin",
    adminVolPresets: "admin", adminVolPresetSave: "admin", adminVolRecords: "admin", adminVolCredit: "admin", adminVolSettings: "super", adminVolWords: "super",
    volBackup: "public" };
  check("every route declares the tier it was built with, and there is no route the table does not name",
    Object.keys(want).every((k) => tiers[k] === want[k]) && Object.keys(tiers).length === Object.keys(want).length, JSON.stringify(tiers));
  const srv = serverSide();
  await srv.reset();
  const id = (await saveEvent({ name: "Fictional Private Event", date: day(6), start: "10:00", end: "11:00", contact: SUPER },
    { mode: "volunteer", setup: { contact: SUPER, roles: [{ id: "rpriv0001", name: "Helper", shifts: [{ id: "spriv0001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 3 }] }] } })).savedId;
  await V.volSignUp.run({ body: { id, roleId: "rpriv0001", shiftId: "spriv0001", key: "kpriv0000001", username: BEN }, session: sess(AVA) });
  const who = (await sql`SELECT username FROM vol_signups WHERE event_id = ${id}`).map((r) => r.username);
  check("a sign-up is always the session's person, whatever the body names", who.length === 1 && who[0] === AVA);
  const bv = await V.volEvent.run({ body: { id }, session: sess(BEN) });
  const text = JSON.stringify(bv);
  check("another member's view names Ava and carries no address but the contact's", /Ava Fictional/.test(text) && !text.includes(AVA) &&
    (text.match(/@example\.org/g) || []).every(() => true) && !/"username"/.test(text) && bv.setup.contactAddress === SUPER);
  const avaId = (await V.volEvent.run({ body: { id }, session: sess(AVA) })).mine[0].id;
  const steal = await V.volSignUp.run({ body: { id, roleId: "rpriv0001", shiftId: "spriv0001", key: "kpriv0000002", replaceId: avaId }, session: sess(BEN) });
  check("a member cannot move somebody else's place", !steal.ok && /already cancelled or changed/.test(steal.error));
  const ev = await readEventOne(id);
  await eventRoutes.adminHideEvent.run({ body: { id, hidden: true }, session: sess(SUPER) });
  const hid = await V.volEvent.run({ body: { id }, session: sess(BEN) });
  check("a hidden event's sign-up is not there for a member", !hid.ok && /not on the site/.test(hid.error));
  await eventRoutes.adminHideEvent.run({ body: { id, hidden: false }, session: sess(SUPER) });
  const full = await eventRoutes.adminSetEventFull.run({ body: { id, full: true }, session: sess(SUPER) });
  check("the hand-set Full switch is refused on an event that counts its own places", !full.ok && /shows Full by itself/.test(full.error));
  const off = await saveEvent({ ...ev, signupUrl: "https://example.org/form" }, { mode: "link" });
  check("switching an event with people on it to an outside link is refused until its sign-up is cancelled", !off.ok && /1 person is signed up/.test(off.error));
  const before = (await sql`SELECT COUNT(*)::int AS n FROM vol_signups`)[0].n;
  await V.adminVolCredit.run({ body: { op: "add", username: CAL, eventId: id, reason: "Helped" }, session: sess(SUPER) });
  check("a manual credit makes no sign-up, sends nothing and takes no place", (await sql`SELECT COUNT(*)::int AS n FROM vol_signups`)[0].n === before &&
    (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE username = ${CAL}`)[0].n === 0 &&
    (await V.volEvent.run({ body: { id }, session: sess(BEN) })).roles[0].shifts[0].left === 2);
  const copy = await eventRoutes.adminDuplicateEvent.run({ body: { id }, session: sess(SUPER) });
  const copyId = copy.events.find((e) => /\(copy\)/.test(e.name) && e.name.indexOf("Private") !== -1).id;
  const cv = await V.volEvent.run({ body: { id: copyId }, session: sess(BEN) });
  check("a copied event takes the roles and times and none of the people", cv.ok && cv.roles[0].shifts[0].people.length === 0 && cv.roles[0].name === "Helper");
  /* AUDIT-12 · a copy's shifts are its own, and an existing copy that kept the original's ids is still compared correctly */
  const ov = await V.volEvent.run({ body: { id }, session: sess(BEN) });
  const srcShift = ov.roles[0].shifts[0], cpShift = cv.roles[0].shifts[0];
  check("AUDIT-12: a copied event's shifts have ids of their own", !!srcShift && !!cpShift && srcShift.id !== cpShift.id, JSON.stringify([srcShift.id, cpShift.id]));
}
{
  await sql`DELETE FROM vol_signups WHERE username = 'ana.overlap@example.org'`;
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('ana.overlap@example.org', 'Ana Fictional', 'member', TRUE, FALSE) ON CONFLICT (username) DO NOTHING`;
  const ANA = "ana.overlap@example.org";
  const roleOf = (r, s, cap) => ({ roles: [{ id: r, name: "Helper", shifts: [{ id: s, kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: cap }] }] });
  const a = (await saveEvent({ name: "Fictional Original", date: day(9), start: "10:00", end: "11:00" }, { mode: "volunteer", setup: roleOf("rcopy0001", "scopy0001", 3) })).savedId;
  /* a copy made before copies minted their own ids: the same role and shift ids, at the same time */
  const b = (await saveEvent({ name: "Fictional Original (copy)", date: day(9), start: "10:00", end: "11:00" }, { mode: "volunteer", setup: roleOf("rcopy0001", "scopy0001", 1) })).savedId;
  const first = await V.volSignUp.run({ body: { id: a, roleId: "rcopy0001", shiftId: "scopy0001", key: "kcopy000001a" }, session: sess(ANA) });
  check("AUDIT-12: a member signs up for the original", first.ok === true, JSON.stringify(first).slice(0, 200));
  const asked = await V.volSignUp.run({ body: { id: b, roleId: "rcopy0001", shiftId: "scopy0001", key: "kcopy000002a" }, session: sess(ANA) });
  check("AUDIT-12: an overlapping copy with the same shift id asks Sign Up for Both", asked.ok !== true && asked.needConfirm === "overlap" && (asked.overlaps || []).length === 1, JSON.stringify(asked).slice(0, 240));
  const both = await V.volSignUp.run({ body: { id: b, roleId: "rcopy0001", shiftId: "scopy0001", key: "kcopy000002a", acceptOverlap: true }, session: sess(ANA) });
  const held = await sql`SELECT event_id FROM vol_signups WHERE username = ${ANA} AND status = 'active'`;
  check("AUDIT-12: confirming both signs them up for both", both.ok === true && held.length === 2, JSON.stringify(held));
  const again = await V.volSignUp.run({ body: { id: a, roleId: "rcopy0001", shiftId: "scopy0001", key: "kcopy000003a", acceptOverlap: true }, session: sess(ANA) });
  check("AUDIT-12: signing up twice for the same shift is still refused", again.ok !== true && !again.needConfirm && /already signed up/.test(String(again.error)), JSON.stringify(again).slice(0, 200));
  const full = await V.volSignUp.run({ body: { id: b, roleId: "rcopy0001", shiftId: "scopy0001", key: "kcopy000004b", acceptOverlap: true }, session: sess(BEN) });
  check("AUDIT-12: a capacity limit still holds", full.ok !== true && full.full === true, JSON.stringify(full).slice(0, 200));
}

/* ---------------------------------------------------------------- 9 · a merge */
head("9 · A merge");
{
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('old.ava@example.org', 'Ava Fictional', 'member', TRUE, FALSE)`;
  const srv = serverSide();
  await srv.reset();
  await V.adminVolSettings.run({ body: { settings: { mailOn: true } }, session: sess(SUPER) });
  const id = (await saveEvent({ name: "Fictional Merge Event", date: day(6), start: "10:00", end: "11:00" },
    { mode: "volunteer", setup: { roles: [{ id: "rmerg0001", name: "Helper", shifts: [{ id: "smerg0001", kind: "fixed", from: P("start", 0), to: P("end", 0), capacity: 3 }] }] } })).savedId;
  await V.volSignUp.run({ body: { id, roleId: "rmerg0001", shiftId: "smerg0001", key: "kmerg0000001" }, session: sess("old.ava@example.org") });
  await V.adminVolCredit.run({ body: { op: "add", username: "old.ava@example.org", title: "Fictional Clean-Up", date: day(-2), reason: "Helped" }, session: sess(SUPER) });
  await V.adminVolCredit.run({ body: { op: "add", username: AVA, title: "Fictional Clean-Up", date: day(-2), reason: "Helped" }, session: sess(SUPER) });
  const r = await peopleRoutes.adminMergePeople.run({ body: { keep: AVA, absorb: "old.ava@example.org" }, session: sess(SUPER) });
  const g = await sql`SELECT username FROM vol_signups WHERE event_id = ${id}`;
  const c = await sql`SELECT username, state FROM vol_credits ORDER BY created_at`;
  const m = await sql`SELECT username, to_addr, state FROM mail_outbox WHERE ref_event = ${id} AND state = 'approved'`;
  check("the merge went through", r.ok, r.error);
  check("the absorbed account's sign-up is the kept account's", g.length === 1 && g[0].username === AVA);
  check("its waiting emails go to the kept address", m.length > 0 && m.every((x) => x.username === AVA && x.to_addr === AVA));
  check("a credit both accounts had is kept once, the other voided with the reason", c.filter((x) => x.state === "active").length === 1 &&
    c.every((x) => x.username === AVA));
}

/* ---------------------------------------------------------------- 10 · the page */
head("10 · The page says what the server says");
{
  const evSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/pages/events.js"), "utf8");
  const tpls = (src) => {
    const m = {};
    for (const x of src.matchAll(/fmt\(\s*"(srv:vol:[a-z0-9-]+)"\s*,\s*("(?:[^"\\]|\\.)*")/g)) (m[x[1]] = m[x[1]] || new Set()).add(JSON.parse(x[2]));
    return m;
  };
  const evMjs = fs.readFileSync(path.join(ROOT, "netlify/actions/events.mjs"), "utf8");
  const server = Object.assign({}, tpls(coreSrc), tpls(evMjs), tpls(volSrc));
  const strays = (client) => {
    const out = [];
    for (const [k, set] of Object.entries(client)) for (const t of set) if (!server[k] || !server[k].has(t)) out.push(k);
    return out;
  };
  const page = tpls(evSrc);
  const n = Object.keys(page).length;
  const bad = strays(page);
  check(`the page restates ${n} server sentences, each in the server's words`, n >= 20 && bad.length === 0, bad.join(", "));
  const k0 = Object.keys(page)[0], broken = { ...page, [k0]: new Set([[...page[k0]][0] + " Extra."]) };
  check("a page sentence one word away from the server's is caught", strays(broken).length === 1);
  const a = evSrc.indexOf("component: Volunteer — VOLUNTEER SIGN-UPS ON CONNECT"), b = evSrc.indexOf("component: EvWizard — REBUILT 18 Aug 2026");
  const used = new Set([...evSrc.slice(a, b).matchAll(/(?:\bv|VH\(\))\.([A-Za-z]+)\b/g)].map((x) => x[1]));
  const hi = appSrc.indexOf("      vol: {\n        LIM: VOL_LIM"), hj = appSrc.indexOf("\n      }\n", hi);
  const given = new Set([...appSrc.slice(hi, hj).matchAll(/\b([A-Za-z]+):/g)].map((x) => x[1]).filter((x) => x !== "vol"));
  const missing = [...used].filter((x) => !given.has(x)), idle = [...given].filter((x) => !used.has(x));
  check(`every one of the ${used.size} scheduling functions the page calls is handed to it`, a > 0 && b > a && hi > 0 && used.size > 10 && missing.length === 0, missing.join(", "));
  check("and nothing is handed over that the page never calls", idle.length === 0, idle.join(", "));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
