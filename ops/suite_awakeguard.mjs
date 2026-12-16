/* ops/suite_awakeguard.mjs — THE DATABASE-AWAKE GUARD (13 December 2026).
 *
 * Nicholas's direction: "can we build a hard guard that prevents excessive
 * calls?" A non-interactive caller that keeps proceeding to the database on
 * a steady cadence holds it awake against its five-minute suspend
 * (netlify/lib/awakeguard.mjs). Proved here, through the function's own
 * entry point, counting every SQL statement, every person fictional:
 *   1 · THE EPISODE MATH. Calls inside the five-minute gap are one episode;
 *       a new episode opens after it; episodes older than the rolling hour
 *       stop counting; the budget is six, and the seventh episode is
 *       refused by the guard itself, in Blobs, at no statement.
 *   2 · THE CADENCE CUT. A mail sender claiming every five and a half
 *       minutes proceeds six times and is then answered the door's
 *       quiet/no-work answer at no statement — the refusal recorded in
 *       the Caller Log with its ID and the episode count; the budget
 *       admits again only as the oldest episode leaves the rolling hour,
 *       and a cut call is still refused with the wording cache cold.
 *   3 · A SIGNED-IN MEMBER IS NOT A CALLER. Every guarded door is a
 *       signed-out door; a member's own requests, spread over hours, are
 *       answered as they always are and record no refusal.
 *   4 · THE BURST DRAIN (the mail wake's shape, Q-1302). Fifty approved
 *       emails, five wakes of check + claim + reports inside a few
 *       minutes: every message goes, and the whole drain counts as ONE
 *       episode — bursts and drains are cheap, cadence trips.
 *
 *   node ops/suite_awakeguard.mjs
 * In-process on an in-memory Postgres (BSI_LOCAL_DB) with an in-memory
 * note store and clock in place of Blobs; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.BSI_COUNT_SQL = "1";
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-awakeguard-mail-key-fictional";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_awakeguard: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe database-awake guard — in-process, no network\n${"=".repeat(70)}`);

const { useQuiet } = await imp("netlify/lib/quiet.mjs");
const { useSrvText } = await imp("netlify/lib/srvtext.mjs");
const { sql, statementCount } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { volInstant } = await imp("netlify/lib/volcore.mjs");
const { kvSet } = await imp("netlify/lib/store.mjs");
const caller = await imp("netlify/lib/callerlog.mjs");
const guard = await imp("netlify/lib/awakeguard.mjs");
const { default: handler, ROUTES } = await imp("netlify/functions/api.mjs");

/* Blobs as the code uses it, list/delete included for the retention sweep. */
const notes = new Map();
const store = {
  async get(k, o) { if (!notes.has(k)) return null; return o && o.type === "json" ? JSON.parse(notes.get(k)) : notes.get(k); },
  async setJSON(k, v) { notes.set(k, JSON.stringify(v)); },
  async list({ prefix }) { return { blobs: [...notes.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
  async delete(k) { notes.delete(k); },
};
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const BASE = Date.parse(volInstant(CHI.format(new Date(Date.now() + 86400000)), "15:00"));
let clock = BASE;
useQuiet({ store, now: () => clock });
caller.resetCallerLog();
const MIN = 60000;

/* The router resets the statement counter at the head of every request
   (netlify/functions/api.mjs), so the count read after a call is that
   call's own — the suite_quiet convention. */
async function door(action, body = {}, o = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.headers || {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: "suite-awakeguard-deploy-1" } });
  return { r: JSON.parse(await res.text()), n: statementCount() };
}

const KEY = process.env.MAIL_TRANSPORT_KEY;
const KNOWN_ID = "UAEmdDd-gNhQK9gZZolNFToauA84Nb-oOQg";
const claim = (callerId) => door("mailTransport",
  { key: KEY, op: "claim", account: "awake-sender@example.org", version: 3, max: 10, callerId });

/* ------------------------------------------------- 1 · the episode math */
head("1 · Episodes: bursts are one, cadence is many, the hour rolls");
{
  check("the budget in its one named place is six episodes a rolling hour, five-minute gap",
    guard.AWAKE_GUARD.maxEpisodesPerHour === 6 && guard.AWAKE_GUARD.windowMs === 60 * MIN &&
    guard.AWAKE_GUARD.episodeGapMs === 5 * MIN, JSON.stringify(guard.AWAKE_GUARD));
  check("the stranded-mail sweep caller is registered in the caller registry the guard works from",
    caller.KNOWN_CALLERS.some((k) => k.door === "mailStrandedSweep" && (k.callerIds || []).includes("mailStrandedSweep")),
    caller.KNOWN_CALLERS.map((k) => k.door).join(","));
  const id = caller.identify({ action: "volBackup", bucket: "__backup", body: { callerId: "fictional-unit-0001", key: "k" } });
  const t0 = BASE;
  let v = await guard.guardProceed(id, t0);
  check("a first proceeding call opens episode one", v.allowed && v.episodes === 1, JSON.stringify(v));
  v = await guard.guardProceed(id, t0 + 4 * MIN);
  check("a call four minutes later is the same episode", v.allowed && v.episodes === 1, JSON.stringify(v));
  v = await guard.guardProceed(id, t0 + 8 * MIN);
  check("…and four minutes after that, still — a drain stays open while it works", v.allowed && v.episodes === 1, JSON.stringify(v));
  v = await guard.guardProceed(id, t0 + 14 * MIN);
  check("six quiet minutes open episode two", v.allowed && v.episodes === 2, JSON.stringify(v));
  for (const dt of [20, 26, 32, 38]) v = await guard.guardProceed(id, t0 + dt * MIN);
  check("four more spaced calls reach the budget of six", v.allowed && v.episodes === 6, JSON.stringify(v));
  v = await guard.guardProceed(id, t0 + 44 * MIN);
  check("the seventh episode inside the hour is refused",
    !v.allowed && v.episodes === 6, JSON.stringify(v));
  v = await guard.guardProceed(id, t0 + 69 * MIN);
  check("once the oldest episode leaves the rolling hour, a call proceeds again",
    v.allowed, JSON.stringify(v));
  const st = await guard.guardState(id, t0 + 69 * MIN);
  check("the guard note kept the refusal on the caller's count", st.refusals === 1, JSON.stringify(st));
}

/* --------------------------------------------------- 2 · the cadence cut */
head("2 · A five-minute cadence is cut to quiet inside the first hour");
{
  clock = BASE;
  const idForState = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: KNOWN_ID, key: KEY } });
  let proceeded = 0, firstCut = -1;
  for (let i = 0; i < 12; i++) {
    clock = BASE + i * 5.5 * MIN;
    const { r, n } = await claim(KNOWN_ID);
    const st = await guard.guardState(idForState);
    /* A proceeded claim carries a real lease; the guard's no-work answer
       carries none, and runs no statement at all. The twelfth call lands
       at minute 60.5: the first episode has left the rolling hour, so the
       budget admits one more — the window rolls, it does not reset (the
       unit proof is §1; here it is through the door). */
    if (r.lease) {
      proceeded++;
      check(`call ${i + 1} proceeded (episode ${st.episodes}) and was handed the claim's answer`,
        r.ok === true && Array.isArray(r.emails) && st.episodes === Math.min(proceeded, 6), JSON.stringify([r, st]));
    } else if (firstCut < 0) {
      firstCut = i;
      check(`call ${i + 1} is the cut: the no-work answer, no statement`,
        n === 0 && r.ok === true && Array.isArray(r.emails) && r.emails.length === 0 && st.episodes === 6,
        JSON.stringify([r, st, n]));
    } else {
      check(`call ${i + 1} after the cut still runs no statement`, n === 0 && r.ok === true && st.episodes === 6, JSON.stringify([r, st, n]));
    }
  }
  check("six calls proceeded — the budget — the cut came inside the first hour, and the twelfth proceeded as the window rolled",
    proceeded === 7 && firstCut === 6 && (firstCut * 5.5) < 60, `proceeded=${proceeded} firstCut=${firstCut}`);
  const id = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: KNOWN_ID, key: KEY } });
  const st = await guard.guardState(id);
  check("the caller's guard note shows six episodes and its refusals", st.episodes === 6 && st.refusals >= 1, JSON.stringify(st));
  const rows = [];
  for (const [k, v] of notes) {
    if (!k.startsWith("callerlog/")) continue;
    for (const row of Object.values(JSON.parse(v).rows || {})) if (row.guard) rows.push(row);
  }
  check("the refusal is recorded in the Caller Log with the caller ID and the episode count",
    rows.some((row) => row.callerId === KNOWN_ID && row.episodes === 6 && row.refusals >= 1), JSON.stringify(rows));
  const log = await caller.readCallerLog(30);
  const mine = (log.callers || []).find((c) => c.callerId === KNOWN_ID);
  check("the owner's read rolls the refusal up under the caller", !!mine && mine.refusals >= 1 && mine.guardEpisodes === 6, JSON.stringify(mine));
  /* Drive the caller back over the budget — the admissions at minutes
     66–88 refill the window as the first cluster leaves it — then, with
     the wording cache cold, a cut call still costs no statement. */
  for (const m of [66, 71.5, 77, 82.5, 88]) { clock = BASE + m * MIN; await claim(KNOWN_ID); }
  useSrvText();
  clock = BASE + 93.5 * MIN;
  const cold = await claim(KNOWN_ID);
  check("with the wording cache cold, a cut call still runs no statement at all",
    cold.n === 0 && cold.r.ok === true && !cold.r.lease, JSON.stringify(cold));
}

/* ------------------------------------------- 3 · a member is not a caller */
head("3 · Signed-in members are never guarded");
{
  check("every guarded door is a signed-out (public tier) door — no session action is on the list",
    guard.AWAKE_GUARD.doors.every((a) => ROUTES[a] && ROUTES[a].tier === "public"),
    guard.AWAKE_GUARD.doors.filter((a) => !ROUTES[a] || ROUTES[a].tier !== "public").join(","));
  const U = "awake-member@example.org";
  await sql`INSERT INTO people (username, name, tier, active, must_change)
            VALUES (${U}, 'Quinn Fictional', 'member', TRUE, FALSE)
            ON CONFLICT (username) DO NOTHING`;
  const cookie = "bsi_sess=" + (await createSession(U, "member"));
  let allOk = true, anyStatements = false;
  for (let i = 0; i < 8; i++) {
    clock = BASE + i * 10 * MIN;
    const { r, n } = await door("noticeState", {}, { cookie });
    if (r.ok !== true) allOk = false;
    if (n > 0) anyStatements = true;
    if (i === 0 && r.outstanding) await door("acceptNotice", {}, { cookie });
  }
  check("a member's requests, ten minutes apart for eighty minutes, are answered as they always are",
    allOk && anyStatements);
  const rows = [];
  for (const [k, v] of notes) {
    if (!k.startsWith("callerlog/")) continue;
    for (const row of Object.values(JSON.parse(v).rows || {})) if (row.guard) rows.push(row);
  }
  check("no guard refusal names the member or any session action",
    rows.every((row) => row.action === "mailTransport"), JSON.stringify(rows.map((r) => r.action)));
}

/* ---------------------------------------------------- 4 · the burst drain */
head("4 · Fifty messages, five wakes, one episode (the mail wake's shape)");
{
  const P = "awake-drain@example.org";
  await sql`INSERT INTO people (username, name, tier, active, must_change)
            VALUES (${P}, 'Dana Fictional', 'member', TRUE, FALSE)
            ON CONFLICT (username) DO NOTHING`;
  await kvSet("mail_settings", { burstHold: "off" });
  for (let i = 0; i < 50; i++) {
    const id = "m-" + i.toString(16).padStart(12, "0");
    await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, subject, send_after)
              VALUES (${id}, 'test', ${P}, ${P}, 'approved', 'A fictional drain message', NOW() - INTERVAL '1 minute')`;
  }
  const WAKE_ID = "fictional-wake-sender-0001";
  const wake = (op, extra = {}) => door("mailTransport",
    { key: KEY, op, account: "awake-sender@example.org", version: 3, callerId: WAKE_ID, ...extra });
  clock = BASE + 3 * 60 * MIN;
  let handed = 0, reported = 0;
  for (let w = 0; w < 5; w++) {
    clock += 1 * MIN;
    const chk = await wake("check");
    if (w === 0) check("the first wake's check counts all fifty due", chk.r.ok === true && chk.r.due === 50, JSON.stringify(chk.r));
    const cl = await wake("claim", { max: 10 });
    const emails = (cl.r && cl.r.emails) || [];
    handed += emails.length;
    for (const e of emails) {
      const rep = await wake("result", { id: e.id, lease: cl.r.lease, outcome: "sent" });
      if (rep.r && rep.r.recorded) reported++;
    }
  }
  check("all fifty messages were handed over and reported sent", handed === 50 && reported === 50, `handed=${handed} reported=${reported}`);
  const id = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: WAKE_ID, key: KEY } });
  const st = await guard.guardState(id);
  check("the whole drain counts as ONE episode, with no refusal",
    st.episodes === 1 && st.refusals === 0, JSON.stringify(st));
  const left = await sql`SELECT COUNT(*)::int AS n FROM mail_outbox WHERE state = 'approved'`;
  check("nothing is left approved behind the drain", left[0].n === 0, JSON.stringify(left));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
