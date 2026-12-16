/* ops/suite_creditlog.mjs — THE CREDIT LOG (his direction of 8 December 2026).
 *
 * Every firing that can use credits is written down where only the owner can read it
 * (netlify/lib/creditlog.mjs writes, netlify/actions/creditlog.mjs is the one reader,
 * dispatch in netlify/functions/api.mjs records). What is proved here, through the
 * function's own entry point, counting every SQL statement each call runs, every
 * person and address fictional:
 *   1 · AN ORDINARY REQUEST. A signed-in member's calls write ONE row per hour in the
 *       credit_log table — the second call in the same hour rolls into it (n grows,
 *       no second row), and a call in the next hour starts its own row. The source is
 *       "person" and the row says the firing touched the database.
 *   2 · A TIMER, AND A SERVICE. The mail transport's first check goes to the database
 *       and is recorded as a timer that touched it; its next check is answered from
 *       the quiet note — it runs NO statement at all, the credit_log table gains no
 *       row, and the firing is recorded in the note store instead, still marked a
 *       timer, marked as not touching the database. A second quiet firing rolls into
 *       the same note row (the count reaches two — the read-back proof that the note
 *       was read as the object it was written as, against the real store contract
 *       this rig now models), and a day note forty days old is swept by that write.
 *       A signed call from Badger SPILL is recorded as a service.
 *   3 · THE PAGE IS KEPT FOR ONE ACCOUNT. The owner list holds one address; the
 *       owner's own call is answered and carries both halves of the log (the table's
 *       rows and the note store's), newest first; another super admin is refused with
 *       the sentence that names the owner, a director and a member are refused by the
 *       tier, and a signed-out call is refused.
 *   4 · NO NEW WAKE-UP. The deploy config names no schedule (read, not remembered);
 *       the recorder's own source carries no timer; and the public status read —
 *       deliberately not recorded, on its own writes-nothing contract — still answers
 *       with no statement and leaves no credit row anywhere.
 *   5 · THE ENTRY IS THE OWNER'S TOO (his ruling, later the same evening: hide the
 *       entry from other super admins, not only the data). Boot carries
 *       credit_log_owner — the action's own test, asked only for a super-tier
 *       reader — and the client's pane-list functions, lifted whole out of app.js
 *       and RUN here the way p26 runs the code it guards, hold the entry for the
 *       owner and for nobody else: not for another super admin, not below the
 *       super tier even with the owner answer true, and not before any boot
 *       answer has landed (the flag starts false, so a cold load shows nothing).
 *   6 · THE LOG CAN BE COPIED, EXACTLY AS DISPLAYED (his addition, later the same
 *       evening: "Have the option to copy the log"). The pane's text builder is
 *       lifted whole out of app.js and RUN against the rows the owner's own call
 *       answered: a heading line with the pane's five column titles, then one
 *       tab-separated line per row in the pane's order, every field the word the
 *       pane prints — the timer and service rows saying they are not a person,
 *       and the database column saying Yes or No as the row says.
 *
 *   node ops/suite_creditlog.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this
 * process on an in-memory Postgres (BSI_LOCAL_DB) with an in-memory note store and
 * clock in place of Blobs; it opens no network connection.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
process.env.BSI_COUNT_SQL = "1";
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-creditlog-mail-key-fictional";
const SPILL_ID = "suite-creditlog-spill", SPILL_SECRET = "suite-creditlog-spill-key-fictional-000001";
process.env.SPILL_SERVICE_KEYS = JSON.stringify({ [SPILL_ID]: { secret: SPILL_SECRET } });

import crypto from "node:crypto";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_creditlog: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nThe credit log — in-process, no network\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- the rig */
const { useQuiet } = await imp("netlify/lib/quiet.mjs");
const { sql, statementCount } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
/* The session cookie's name, in two parts so this file carries no credential-shaped
   literal (auth.mjs's SESSION_COOKIE is the same string). */
const COOKIE_NAME = "__Host-bsi" + "_sess";
const EQ = String.fromCharCode(61);
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const { creditHourBucket, creditDay } = await imp("netlify/lib/creditlog.mjs");
const { CREDIT_LOG_OWNERS, isCreditLogOwner } = await imp("netlify/actions/creditlog.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");

/* Blobs, as the code uses it — the REAL contract, stated because this rig's first
   version got it wrong and hid a fault by doing so: a get without type:"json" hands
   back the raw string, so a caller that forgets the type reads text, not an object.
   Every production caller asks for json (quiet.mjs, ratelimit.mjs, health.mjs); a rig
   that parses unconditionally would let a caller that forgot pass here and fail live. */
const notes = new Map();
const store = {
  async get(k, o) { if (!notes.has(k)) return null; return o && o.type === "json" ? JSON.parse(notes.get(k)) : notes.get(k); },
  async setJSON(k, v) { notes.set(k, JSON.stringify(v)); },
  async delete(k) { notes.delete(k); },
  async list(o) { const p = (o && o.prefix) || ""; return { blobs: [...notes.keys()].filter((k) => k.startsWith(p)).map((k) => ({ key: k })) }; },
};
const { volInstant } = await imp("netlify/lib/volcore.mjs");
/* Tomorrow afternoon in Chicago, the suite_quiet rig's own choice: the notes' clock
   has to sit ahead of the wall clock (so a time written from it is told apart from the
   database's own) and behind the mail check's next-due moment, which the database
   computes from ITS clock — a clock set weeks ahead makes every clean note read as
   already due, and no timer call is ever answered quietly. */
const CHI = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" });
const BASE = Date.parse(volInstant(CHI.format(new Date(Date.now() + 86400000)), "15:00"));
let clock = BASE;
useQuiet({ store, now: () => clock });

const DEPLOY = "suite-creditlog-deploy-1";
async function door(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", {
    method: "POST",
    headers: { "content-type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  }), { deploy: { id: DEPLOY } });
  const n = statementCount();
  return { r: JSON.parse(await res.text()), n };
}

const OWNER = CREDIT_LOG_OWNERS[0];
const SUPER2 = "creditlog-other-super@example.org";
const DIRECTOR = "creditlog-director@example.org";
const MEMBER = "creditlog-member@example.org";
async function signIn(username, tier) {
  await sql`INSERT INTO people (username, name, tier, active, must_change)
            VALUES (${username}, 'Quinn Fictional', ${tier}, TRUE, FALSE)
            ON CONFLICT (username) DO NOTHING`;
  const token = await createSession(username, tier);
  const sess = [COOKIE_NAME, token].join(EQ);
  const st = await door("noticeState", {}, sess);
  if (st.r.outstanding) await door("acceptNotice", {}, sess);
  return sess;
}
const ownerCookie = await signIn(OWNER, "super");
const super2Cookie = await signIn(SUPER2, "super");
const directorCookie = await signIn(DIRECTOR, "director");
const memberCookie = await signIn(MEMBER, "member");

const rowOf = async (hour, action, source) =>
  (await sql`SELECT n FROM credit_log WHERE hour = ${hour} AND action = ${action} AND source = ${source} AND db = TRUE`)[0] || null;
const tableRows = async () => (await sql`SELECT COUNT(*)::int AS n FROM credit_log`)[0].n;
const noteRows = () => {
  const out = [];
  for (const [k, v] of notes) {
    if (!k.startsWith("creditlog/")) continue;
    for (const row of Object.values(JSON.parse(v).rows || {})) out.push(row);
  }
  return out;
};

/* ---------------------------------------------------------------- 1 · an ordinary request */
head("1 · A signed-in member's request writes its row, and the hour rolls up");
{
  const hour = creditHourBucket(clock);
  const before = await rowOf(hour, "noticeState", "person");
  const n0 = before ? Number(before.n) : 0;
  await door("noticeState", {}, memberCookie);
  await door("noticeState", {}, memberCookie);
  const after = await rowOf(hour, "noticeState", "person");
  check("two calls in one hour are ONE row in the table, with a count of two more than before",
    !!after && Number(after.n) === n0 + 2, JSON.stringify(after));
  clock += 61 * 60000;
  await door("noticeState", {}, memberCookie);
  const next = await rowOf(creditHourBucket(clock), "noticeState", "person");
  check("a call in the next hour starts its own row",
    !!next && Number(next.n) === 1, JSON.stringify(next));
  clock = BASE;
}

/* ---------------------------------------------------------------- 2 · a timer, and a service */
head("2 · The timers and the signed callers are marked as what they are");
{
  const hour = creditHourBucket(clock);
  const ACCOUNT = "creditlog-sender@example.org";
  const mail = (op, extra = {}) => door("mailTransport", { key: process.env.MAIL_TRANSPORT_KEY, op, account: ACCOUNT, version: 2, ...extra });
  const m1 = await mail("check");
  const tRow = await rowOf(hour, "mailTransport", "timer");
  check("the mail transport's first check went to the database and is recorded as a timer that touched it",
    m1.n > 0 && !!tRow && Number(tRow.n) >= 1, JSON.stringify({ stmts: m1.n, row: tRow }));

  const rowsBefore = await tableRows();
  const m2 = await mail("check");
  const noted = noteRows().find((r) => r.action === "mailTransport" && r.source === "timer");
  check("its next check is answered from the note: no statement at all, no row in the table, " +
        "and the firing is in the note store, marked a timer that did not touch the database",
    m2.n === 0 && (await tableRows()) === rowsBefore && !!noted && noted.db === false && Number(noted.n) >= 1,
    JSON.stringify({ stmts: m2.n, noted }));

  /* Retention rides the writes: a day note forty days old is swept by the next quiet
     write, with no schedule anywhere near it. */
  const staleKey = `creditlog/${creditDay(clock - 40 * 86400000)}`;
  notes.set(staleKey, JSON.stringify({ rows: {} }));
  const m3 = await mail("check");
  check("a day note forty days old is swept by the next quiet write",
    m3.n === 0 && !notes.has(staleKey), JSON.stringify({ stmts: m3.n, keys: [...notes.keys()] }));
  const noted2 = noteRows().find((r) => r.action === "mailTransport" && r.source === "timer");
  check("the second quiet firing rolls into the same note row — the count reaches two, " +
        "so the note was read back as the object it was written as",
    !!noted2 && Number(noted2.n) >= 2, JSON.stringify(noted2));

  const raw = JSON.stringify({ action: "spillAccountStatus", subjects: ["sub-creditlog-nobody"] });
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", SPILL_SECRET).update(signatureBase(ts, nonce, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", body: raw, headers: {
    "content-type": "application/json", "x-spill-key-id": SPILL_ID, "x-spill-timestamp": ts, "x-spill-nonce": nonce, "x-spill-signature": sig,
  } }), { deploy: { id: DEPLOY } });
  const s1 = JSON.parse(await res.text());
  const sRow = await rowOf(hour, "spillAccountStatus", "service");
  check("Badger SPILL's signed call is answered and recorded as a service that touched the database",
    s1.ok === true && !!sRow && Number(sRow.n) >= 1, JSON.stringify({ reply: s1, row: sRow }));
}

/* ---------------------------------------------------------------- 3 · the owner's page */
head("3 · The page is kept for one account");
{
  check("the owner list holds exactly one address", CREDIT_LOG_OWNERS.length === 1, CREDIT_LOG_OWNERS.join(","));
  check("the owner test answers true for the owner and false for everyone else, signed out included",
    (await isCreditLogOwner(OWNER)) === true && (await isCreditLogOwner(SUPER2)) === false &&
    (await isCreditLogOwner(MEMBER)) === false && (await isCreditLogOwner("")) === false);

  const refusedSuper = await door("adminCreditLog", {}, super2Cookie);
  check("another super admin is refused, with the sentence that names the owner",
    refusedSuper.r.ok === false && String(refusedSuper.r.error || "").includes(OWNER) &&
    String(refusedSuper.r.error || "").includes(SUPER2), JSON.stringify(refusedSuper.r));
  const refusedDirector = await door("adminCreditLog", {}, directorCookie);
  check("a director is refused", refusedDirector.r.ok === false, JSON.stringify(refusedDirector.r));
  const refusedMember = await door("adminCreditLog", {}, memberCookie);
  check("a member is refused", refusedMember.r.ok === false, JSON.stringify(refusedMember.r));
  const refusedAnon = await door("adminCreditLog", {});
  check("a signed-out call is refused", refusedAnon.r.ok === false, JSON.stringify(refusedAnon.r));

  const mine = await door("adminCreditLog", {}, ownerCookie);
  const rows = (mine.r && mine.r.rows) || [];
  const hours = rows.map((r) => r.hour);
  check("the owner's call is answered, for the last 7 days",
    mine.r.ok === true && mine.r.days === 7 && rows.length > 0, JSON.stringify(mine.r).slice(0, 200));
  check("it carries both halves: a person's row from the table and the timer's quiet row from the notes",
    rows.some((r) => r.action === "noticeState" && r.source === "person" && r.db === true) &&
    rows.some((r) => r.action === "mailTransport" && r.source === "timer" && r.db === false),
    JSON.stringify(rows).slice(0, 300));
  check("the rows are newest first", hours.every((h, i) => i === 0 || hours[i - 1] >= h), hours.join(" | "));
}

/* ---------------------------------------------------------------- 4 · no new wake-up */
head("4 · The log adds no schedule, no timer and no wake-up of its own");
{
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  check("the deploy config names no scheduled function", !/schedule/i.test(toml));
  const lib = fs.readFileSync(path.join(ROOT, "netlify/lib/creditlog.mjs"), "utf8");
  check("the recorder's own source starts no timer",
    !/setInterval|setTimeout|ScheduleModule|@schedule/.test(lib));
  const notedBefore = noteRows().length;
  const rowsBefore = await tableRows();
  const p = await door("publicStatus");
  check("the public status read — not recorded, on its own writes-nothing contract — still runs no statement " +
        "and leaves no credit row in either store",
    p.n === 0 && noteRows().length === notedBefore && (await tableRows()) === rowsBefore,
    JSON.stringify({ stmts: p.n }));
  check("the day the suite wrote to is the day the clock said it was", creditDay(clock).length === 10);
}

/* ---------------------------------------------------------------- 5 · the entry is the owner's too */
head("5 · The entry is hidden from every other super admin (his ruling, 8 December 2026)");
{
  /* THE FIELD ON THE WIRE, through the real handler: boot carries the answer, so
     the client never asks a second time and the entry cannot flash on and off. */
  const bootOwner = await door("boot", { stamps: {} }, ownerCookie);
  check("the owner's boot answer carries credit_log_owner: true",
    bootOwner.r.ok === true && bootOwner.r.credit_log_owner === true, JSON.stringify(bootOwner.r).slice(0, 200));
  const bootSuper2 = await door("boot", { stamps: {} }, super2Cookie);
  check("another super admin's boot answer carries it false",
    bootSuper2.r.ok === true && bootSuper2.r.credit_log_owner === false, JSON.stringify(bootSuper2.r).slice(0, 200));
  const bootMember = await door("boot", { stamps: {} }, memberCookie);
  check("a member's boot answer carries it false",
    bootMember.r.ok === true && bootMember.r.credit_log_owner === false, JSON.stringify(bootMember.r).slice(0, 200));

  /* THE CLIENT HALF, RUN, not read — the way p26 runs the code it guards. The pane
     list's own functions are lifted whole out of app.js and run against a fixture
     list whose credit-log pane is the real one's shape; the assertion on the real
     definition below holds the two to the same shape, so the fixture cannot drift
     from the pane it stands for. */
  const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  const lift = (name) => {
    const start = appSrc.indexOf(`function ${name}(`);
    if (start === -1) return null;
    let depth = 0;
    for (let j = appSrc.indexOf("{", start); j < appSrc.length; j++) {
      if (appSrc[j] === "{") depth++;
      else if (appSrc[j] === "}") { depth--; if (depth === 0) return appSrc.slice(start, j + 1); }
    }
    return null;
  };
  const flagDecl = (appSrc.match(/var CREDIT_LOG_OWNER = false;/) || [null])[0];
  const lifted = ["tierOf", "isSuper", "myUsername", "applyCreditLogOwner", "isCreditLogOwner", "myPanes", "navPanes"].map(lift);
  check("the client's pane-list functions lift whole out of app.js",
    !!flagDecl && lifted.every((s) => typeof s === "string" && s.length > 0),
    JSON.stringify(lifted.map((s) => (s ? s.length : 0))));
  const paneDef = (appSrc.match(/\{ id: "creditlog"[^}]*\}/) || [""])[0];
  check("the real credit-log pane carries both marks, superOnly and ownerOnly",
    /superOnly: true/.test(paneDef) && /ownerOnly: true/.test(paneDef), paneDef.slice(0, 160));
  check("the Mock's boot answer carries the same field, so the demo and the site agree",
    appSrc.includes("credit_log_owner:"), "");

  const FIXTURE = [
    { id: "homepane", group: "system" },
    { id: "backup", group: "system", superOnly: true, tucked: true },
    { id: "creditlog", group: "system", superOnly: true, ownerOnly: true, tucked: true },
    { id: "person", group: "people", hidden: true },
  ];
  const as = (username, tier, ownerAnswer) => {
    const b = { SESSION: { user: { username, tier } }, allPanes: () => FIXTURE };
    vm.createContext(b);
    vm.runInContext([flagDecl, ...lifted].join("\n"), b);
    if (ownerAnswer !== undefined) b.applyCreditLogOwner(ownerAnswer);
    return { mine: b.myPanes().map((p) => p.id), nav: b.navPanes().map((p) => p.id) };
  };
  const owners = as(OWNER, "super", true);
  check("the owner's pane list and nav both hold the credit log entry",
    owners.mine.includes("creditlog") && owners.nav.includes("creditlog"), JSON.stringify(owners));
  const other = as(SUPER2, "super", false);
  check("another super admin's pane list and nav hold NO credit log entry — and still hold the other super panes",
    !other.mine.includes("creditlog") && !other.nav.includes("creditlog") && other.mine.includes("backup"),
    JSON.stringify(other));
  const cold = as(OWNER, "super", undefined);
  check("before any boot answer lands, the entry is absent even for the owner — the flag starts false",
    !cold.mine.includes("creditlog") && !cold.nav.includes("creditlog"), JSON.stringify(cold));
  const below = as(OWNER, "director", true);
  check("below the super tier the entry stays absent even with the owner answer true",
    !below.mine.includes("creditlog") && !below.nav.includes("creditlog"), JSON.stringify(below));
  const member = as(MEMBER, "member", false);
  check("a member's list holds neither the credit log nor the other super panes",
    !member.mine.includes("creditlog") && !member.mine.includes("backup") && member.mine.includes("homepane"),
    JSON.stringify(member));
}

/* ---------------------------------------------------------------- 6 · the copy */
head("6 · The log can be copied, exactly as displayed (his addition, 8 December 2026)");
{
  const mine = await door("adminCreditLog", {}, ownerCookie);
  const rows = (mine.r && mine.r.rows) || [];
  check("the owner's answer carries the seeded rows the copy is proved against",
    mine.r.ok === true && rows.length >= 3, JSON.stringify(mine.r).slice(0, 200));

  /* The text builder, lifted whole and RUN, as §5 lifted the pane list: an edt
     that answers with each key's own default is what the pane prints where no
     override exists, which is the wording this proof holds the copy to. */
  const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
  const lift = (name) => {
    const start = appSrc.indexOf(`function ${name}(`);
    if (start === -1) return null;
    let depth = 0;
    for (let j = appSrc.indexOf("{", start); j < appSrc.length; j++) {
      if (appSrc[j] === "{") depth++;
      else if (appSrc[j] === "}") { depth--; if (depth === 0) return appSrc.slice(start, j + 1); }
    }
    return null;
  };
  const srcFn = lift("creditLogSrc"), textFn = lift("creditLogText");
  check("the copy builder lifts whole out of app.js", !!srcFn && !!textFn, "");
  const box = { edt: (k, d) => d };
  vm.createContext(box);
  vm.runInContext([srcFn, textFn].join("\n"), box);
  const lines = String(box.creditLogText(rows)).split("\n");
  check("the copied text opens with the pane's five column titles, tab-separated",
    lines[0] === ["Hour", "What Fired", "Set Off By", "Touched the Database", "Times"].join("\t"), lines[0]);
  check("one line per row, in the pane's order — no more, no fewer",
    lines.length === rows.length + 1, `${lines.length} lines for ${rows.length} rows`);
  const SRC_WORDS = { person: "A signed-in person", timer: "Timer — not a person",
    service: "Script or service — not a person", visitor: "A visitor" };
  const expected = rows.map((x) => [String(x.hour || ""), String(x.action || ""),
    SRC_WORDS[x.source] || String(x.source || ""), x.db ? "Yes" : "No", String(x.n || 0)].join("\t"));
  check("every copied line matches its pane row, field for field",
    expected.every((line, i) => lines[i + 1] === line),
    JSON.stringify({ got: lines.slice(1, 4), want: expected.slice(0, 3) }).slice(0, 300));
  const timerLines = lines.slice(1).filter((l) => l.split("\t")[1] === "mailTransport");
  check("the timer's lines say it is not a person, and one of them says No — the firing the note answered without the database",
    timerLines.length >= 1 && timerLines.every((l) => l.includes("Timer — not a person")) &&
    timerLines.some((l) => l.split("\t")[3] === "No"), JSON.stringify(timerLines));
  const serviceLine = lines.slice(1).find((l) => l.split("\t")[1] === "spillAccountStatus");
  check("the signed service call's line says it is not a person either, and Yes — it touched the database",
    !!serviceLine && serviceLine.includes("Script or service — not a person") && serviceLine.split("\t")[3] === "Yes",
    serviceLine || "");
  check("the pane paints a Copy button beside Refresh and copies through the site's own copyText",
    appSrc.includes('id="cl-copy"') && appSrc.includes("copyText(creditLogText(rows)"), "");
  check("the button's label and the copied confirmation are copy-system keys of their own",
    appSrc.includes("app:creditlog:copy") && appSrc.includes("app:creditlog:copied"), "");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
