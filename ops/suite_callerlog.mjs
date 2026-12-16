/* ops/suite_callerlog.mjs — WHICH SCRIPT CALLED, BY ID (11 December 2026).
 *
 * His direction after Netlify Support named a five-minute Apps Script caller for us:
 * "set up a system to be able to identify calls by ID #". Proved here, through the
 * function's own entry point, counting every SQL statement, every person fictional:
 *   1 · THE REGISTRY. The mail sender's registered ID is known, event-driven with
 *       no cadence expected (the sender holds no timer; the site wakes it on demand,
 *       Q-1303); a
 *       stated ID the registry does not hold for the door is unknown; no ID stated is
 *       known by its door; an invalid ID is unknown and its raw text is never stored;
 *       the fingerprint is a hash prefix and the key itself appears nowhere.
 *   2 · THE RECORDING. A proven mail check is identified in a Blobs day note; its
 *       quiet repeat runs no statement at all and is counted, cadence read back from
 *       first/last/count; an unknown caller is flagged first in the owner's read; an
 *       unproven call is recorded nowhere; the user-agent is capped.
 *   3 · THE OWNER GATE. The log opens for the one named account only — another super
 *       admin, a director, a member and a signed-out call are refused — and boot
 *       carries caller_log_owner so the entry itself is hidden from the others.
 *   4 · BOUNDS. Writes coalesce inside a minute with the count kept; a day note
 *       forty days old is pruned on write; a Blobs write that throws leaves the
 *       quiet answer standing at no statement.
 *
 *   node ops/suite_callerlog.mjs
 * In-process on an in-memory Postgres (BSI_LOCAL_DB) with an in-memory note store
 * and clock in place of Blobs; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.BSI_COUNT_SQL = "1";
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-callerlog-mail-key-fictional";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_callerlog: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nWhich script called, by ID — in-process, no network\n${"=".repeat(70)}`);

const { useQuiet } = await imp("netlify/lib/quiet.mjs");
const { useSrvText } = await imp("netlify/lib/srvtext.mjs");
const { sql, statementCount } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { volInstant } = await imp("netlify/lib/volcore.mjs");
const caller = await imp("netlify/lib/callerlog.mjs");
const { CALLER_LOG_OWNERS } = await imp("netlify/actions/callerlog.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

/* Blobs as the code uses it, list/delete included for the retention sweep. */
const notes = new Map();
let failCallerWrites = false;
const store = {
  async get(k, o) { if (!notes.has(k)) return null; return o && o.type === "json" ? JSON.parse(notes.get(k)) : notes.get(k); },
  async setJSON(k, v) {
    if (failCallerWrites && k.startsWith("callerlog/")) throw new Error("fictional blobs failure");
    notes.set(k, JSON.stringify(v));
  },
  async list({ prefix }) { return { blobs: [...notes.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
  async delete(k) { notes.delete(k); },
};
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const BASE = Date.parse(volInstant(CHI.format(new Date(Date.now() + 86400000)), "15:00"));
let clock = BASE;
useQuiet({ store, now: () => clock });
caller.resetCallerLog();

async function door(action, body = {}, o = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.headers || {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: "suite-callerlog-deploy-1" } });
  const n = statementCount();
  return { r: JSON.parse(await res.text()), n };
}
const ACCOUNT = "callerlog-sender@example.org";
const KNOWN_ID = "1nQC4VZr0Rt28ApyARPVOXlbNH88mro--6ETUmzR4pw9tcrgo7DI5qiLu";
const mail = (extra = {}, o = {}) => door("mailTransport",
  { key: process.env.MAIL_TRANSPORT_KEY, op: "check", account: ACCOUNT, version: 3, ...extra }, o);

async function signIn(username, tier) {
  await sql`INSERT INTO people (username, name, tier, active, must_change)
            VALUES (${username}, 'Quinn Fictional', ${tier}, TRUE, FALSE)
            ON CONFLICT (username) DO NOTHING`;
  const cookie = "bsi_sess=" + (await createSession(username, tier));
  const st = await door("noticeState", {}, { cookie });
  if (st.r.outstanding) await door("acceptNotice", {}, { cookie });
  return cookie;
}
const ownerCookie = await signIn(CALLER_LOG_OWNERS[0], "super");
const super2Cookie = await signIn("callerlog-other-super@example.org", "super");
const directorCookie = await signIn("callerlog-director@example.org", "director");
const memberCookie = await signIn("callerlog-member@example.org", "member");

const callerRows = () => {
  const out = [];
  for (const [k, v] of notes) {
    if (!k.startsWith("callerlog/")) continue;
    for (const row of Object.values(JSON.parse(v).rows || {})) out.push(row);
  }
  return out;
};

/* ---------------------------------------------------------------- 1 · registry */
head("1 · The registry, the stated ID, and the fingerprint");
{
  const known = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: KNOWN_ID, key: "k" } });
  check("the mail sender's registered ID is known, event-driven with no cadence expected",
    known.known === true && known.everyMin === null && known.callerId === KNOWN_ID, JSON.stringify(known));
  const stranger = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: "fictional-script-9999", key: "k" } });
  check("a stated ID the registry does not hold for the door is unknown", stranger.known === false);
  const silent = caller.identify({ action: "mailTransport", bucket: "__send", body: { key: "k" } });
  check("no ID stated is known by its door, as the deployed scripts call today",
    silent.known === true && silent.callerId === "");
  const bad = caller.identify({ action: "mailTransport", bucket: "__send", body: { callerId: "<script>alert(1)</script>", key: "k" } });
  check("an invalid stated ID is unknown, flagged, and never kept as raw text",
    bad.known === false && bad.badId === true && bad.callerId === "");
  check("an over-long stated ID is refused whole, not truncated into a false match",
    caller.cleanCallerId("a".repeat(81)) === "" && caller.cleanCallerId("a".repeat(80)) === "a".repeat(80));
  const fp = caller.fingerprint("the-key-itself");
  check("the fingerprint is a twelve-character hash prefix, never the key",
    /^[0-9a-f]{12}$/.test(fp) && !fp.includes("key"));
  const spill = caller.classify("spillAccountFeed", "__spill", "");
  check("Badger SPILL's hourly identity feed is registered at sixty minutes",
    spill.known === true && spill.everyMin === 60);
  check("the registry holds the timer doors and their cadences",
    ["ingestNewsletter", "volBackup", "formSyncPush", "policySyncMappings", "policySyncFromDoc"]
      .every((d) => caller.KNOWN_CALLERS.some((k) => k.door === d && k.everyMin > 0)));
}

/* ---------------------------------------------------------------- 2 · recording */
head("2 · A proven call is identified; the quiet repeat costs no statement");
{
  const m1 = await mail({ callerId: KNOWN_ID }, { headers: { "user-agent": "Mozilla/5.0 (compatible; Google-Apps-Script)" } });
  check("the first check reads the database and answers as before", m1.n > 0 && m1.r.ok === true, JSON.stringify(m1));
  clock += 5 * 60000;
  useSrvText(); /* wording cache cold, production's shape on a timer turn */
  const m2 = await mail({ callerId: KNOWN_ID }, { headers: { "user-agent": "Mozilla/5.0 (compatible; Google-Apps-Script)" } });
  check("the quiet repeat runs no statement at all, recorder live, cache cold",
    m2.n === 0 && m2.r.ok === true, `${m2.n} statements`);
  const rows = callerRows().filter((r) => r.callerId === KNOWN_ID);
  check("both checks are in the day note as one hourly row, count two, known, no cadence registered",
    rows.length === 1 && rows[0].n === 2 && rows[0].known === true && rows[0].action === "mailTransport"
      && rows[0].everyMin === null,
    JSON.stringify(rows));
  check("the key itself is nowhere in the note",
    ![...notes.values()].some((v) => v.includes(process.env.MAIL_TRANSPORT_KEY)));
  const read = await caller.readCallerLog(30);
  const me = read.callers.find((c) => c.callerId === KNOWN_ID);
  check("the cadence reads back from first/last/count as five minutes",
    !!me && me.cadenceMin === 5 && me.n === 2 && me.actions[0].action === "mailTransport", JSON.stringify(me));

  clock += 5 * 60000;
  const u1 = await mail({}, { headers: { "x-badger-caller-id": "fictional-script-9999", "user-agent": "x".repeat(300) } });
  check("an unknown caller on a proven door is still answered quietly", u1.n === 0 && u1.r.ok === true, `${u1.n}`);
  const read2 = await caller.readCallerLog(30);
  check("the unknown caller is flagged first in the owner's read, user-agent capped",
    read2.callers[0].callerId === "fictional-script-9999" && read2.callers[0].known === false
      && read2.callers[0].userAgent.length === 160, JSON.stringify(read2.callers[0]));

  const before = callerRows().reduce((a, r) => a + r.n, 0);
  const forged = await door("mailTransport", { key: "wrong-key", op: "check", account: ACCOUNT, callerId: "fictional-forged-1" });
  check("an unproven call is answered as an unknown action and recorded nowhere",
    forged.r.ok === false && callerRows().reduce((a, r) => a + r.n, 0) === before
      && !callerRows().some((r) => r.callerId === "fictional-forged-1"));
  clock = BASE;
}

/* ---------------------------------------------------------------- 3 · owner gate */
head("3 · The log opens for the one named account only");
{
  check("the owner list holds exactly one address", CALLER_LOG_OWNERS.length === 1);
  const own = await door("adminCallerLog", {}, { cookie: ownerCookie });
  check("the owner's call returns the callers and the registry",
    own.r.ok === true && Array.isArray(own.r.callers) && own.r.callers.length >= 2 && own.r.registry.length >= 6,
    JSON.stringify(own.r).slice(0, 200));
  const otherSuper = await door("adminCallerLog", {}, { cookie: super2Cookie });
  check("another super admin is refused, with the sentence naming the owner",
    otherSuper.r.ok === false && /kept for/.test(otherSuper.r.error || ""), JSON.stringify(otherSuper.r));
  for (const [who, cookie] of [["a director", directorCookie], ["a member", memberCookie]]) {
    const r = await door("adminCallerLog", {}, { cookie });
    check(`${who} is refused at the tier, before the owner test`, r.r.ok === false, JSON.stringify(r.r));
  }
  const anon = await door("adminCallerLog", {});
  check("a signed-out call is refused", anon.r.ok === false);
  const bootOwn = await door("boot", {}, { cookie: ownerCookie });
  const bootOther = await door("boot", {}, { cookie: super2Cookie });
  const bootMember = await door("boot", {}, { cookie: memberCookie });
  check("boot carries caller_log_owner: true for the owner, false for every other reader",
    bootOwn.r.caller_log_owner === true && bootOther.r.caller_log_owner === false && bootMember.r.caller_log_owner === false,
    `${bootOwn.r.caller_log_owner}/${bootOther.r.caller_log_owner}/${bootMember.r.caller_log_owner}`);
  const app = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  check("the pane is ownerOnly in the list every listing reads, and the Mock answers the action",
    /id: "callerlog"[^}]*ownerOnly: true/.test(app) && app.includes('action === "adminCallerLog"')
      && app.includes("caller_log_owner"));
}

/* ---------------------------------------------------------------- 4 · bounds */
head("4 · Coalescing, retention, and a Blobs failure");
{
  caller.resetCallerLog();
  const id = caller.identify({ action: "publicTeam", bucket: "__public", body: {} });
  const t0 = BASE + 2 * 3600000;
  const w1 = await caller.recordCaller(id, t0);
  const w2 = await caller.recordCaller(id, t0 + 10000);
  const w3 = await caller.recordCaller(id, t0 + 20000);
  const w4 = await caller.recordCaller(id, t0 + 70000);
  const row = callerRows().find((r) => r.action === "publicTeam");
  check("calls inside a minute coalesce into one write, and the count is kept whole",
    w1 === true && w2 === false && w3 === false && w4 === true && !!row && row.n === 4,
    `${w1}/${w2}/${w3}/${w4} ${JSON.stringify(row)}`);

  const oldDay = new Date(BASE - 40 * 86400000).toISOString().slice(0, 10);
  notes.set(`callerlog/${oldDay}`, JSON.stringify({ rows: {} }));
  caller.resetCallerLog();
  await caller.recordCaller(caller.identify({ action: "volBackup", bucket: "__backup", body: {} }), BASE + 3 * 3600000);
  check("a day note forty days old is pruned on write", !notes.has(`callerlog/${oldDay}`));

  failCallerWrites = true;
  clock = BASE + 10 * 60000;
  const m = await mail({ callerId: KNOWN_ID });
  failCallerWrites = false;
  check("a Blobs write that throws leaves the quiet answer standing at no statement",
    m.n === 0 && m.r.ok === true, `${m.n} statements ${JSON.stringify(m.r)}`);
  clock = BASE;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
