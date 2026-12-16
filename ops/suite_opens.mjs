/* ops/suite_opens.mjs — HOW OFTEN EACH KIND OF EMAIL IS OPENED (EMAIL-OPENS, addendum 14; his ruling of 16 October 2026).
 *
 * The addendum's proof list, each below:
 *   1 · THE PICTURE. Always a 43-byte transparent GIF with status 200 and the four headers, whatever the address — a
 *       good one, a wrong type, an unknown send, a malformed code, HEAD — through the function's own entry point. It
 *       counts only a send that exists under its own type; a code's first fetch is a unique open and every counted
 *       fetch adds to the total; a fetch within a minute of the last is not counted, a code counts at most twenty
 *       times, a send counts no more codes than it handed out, and the day's ceiling stops all counting. Nothing from
 *       the request is kept, and nothing about it is written to the function log.
 *   2 · THE NEWSLETTER'S DOOR. registerEmailSend and markEmailSent do not exist without EMAIL_SENDS_KEY, and answer a
 *       wrong key as an unknown action; with it they register, reuse an unsent send, and mark.
 *   3 · WHO MAY. Every Email Opens action and every action that sends refuses a super admin who is not on the Email
 *       Senders list; the list holds super admins only, at most twenty; and the migration seeds it with the account
 *       nicholas@badgersupports.org signs in to, by username or by alias, and EMPTY when there is none.
 *   4 · THE FIGURES. The floor, opens fetched before a send went, a manual code's quiet minutes, the period, the
 *       summary and the chart.
 *   5 · THE MOCK IS THE SERVER. The Mock's helpers and handlers, cut out of app.js and run here, answer one scripted
 *       sequence as the real handlers do. A deliberately broken copy is caught.
 *   6 · NO RECIPIENT BESIDE A CODE. After a real send through Admin › Email, its claim and a fetch of every picture,
 *       no column of any table holds a code but email_opens.code and email_codes.code, neither of those tables has a
 *       column that could hold an address, Change History keeps no code, and every statement in netlify/ that writes
 *       a code writes to one of those two tables. The lines marked PROOF are what the run's ledger carries.
 *   7 · OVER HTTP, on a local rig only: the picture's headers as a mail reader receives them.
 *
 *   node ops/suite_opens.mjs        (SITE=http://127.0.0.1:8888 adds 7; any other SITE is skipped, and says so)
 * Prints "N passed, M failed" — the stdout is the result. Sections 1–6 run in this process on a Postgres of its own,
 * in memory. Every person here is fictional and at example.org, a domain that cannot receive email.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
if (process.argv.slice(2).length) { console.log("suite_opens: REFUSED — it takes no arguments"); process.exit(0); }
const { isLoopback, hostOf } = await import("./target.mjs");
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
console.log(`\nEmail open counts — in this process${isLoopback(SITE) ? `, and ${SITE}` : ""}\n${"=".repeat(70)}`);

/* THE KEYS THIS PROCESS USES ARE ITS OWN. The newsletter's is set only after section 2 has proved the door shut. */
delete process.env.EMAIL_SENDS_KEY;
process.env.MAIL_TRANSPORT_KEY = "suite-opens-transport";
const SENDS_KEY = "suite-opens-sends";

const { sql, trackWrites } = await imp("netlify/lib/db.mjs");
const { kvGet } = await imp("netlify/lib/store.mjs");
const T = await imp("netlify/lib/mailtpl.mjs");
const O = await imp("netlify/actions/opens.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const editlog = await imp("netlify/lib/editlog.mjs");
const { default: handler } = await imp("netlify/functions/api.mjs");
const { shownName } = await imp("netlify/lib/store.mjs");
const { levelOf } = await imp("netlify/actions/training.mjs");
const R = O.opensRoutes;
const raw = (text) => sql(Object.assign([text], { raw: [text] }));

const SU = "opens-super@example.org", SU2 = "opens-super-two@example.org", DIR = "opens-director@example.org";
const MEMS = ["opens-a@example.org", "opens-b@example.org", "opens-c@example.org", "opens-d@example.org", "opens-e@example.org", "opens-f@example.org"];
const NAMES = { [SU]: "Oona Fictional", [SU2]: "Otto Fictional", [DIR]: "Dora Fictional" };
for (const [u, tier] of [[SU, "super"], [SU2, "super"], [DIR, "director"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${NAMES[u]}, ${tier}, TRUE, FALSE)`;
}
for (const [i, u] of MEMS.entries()) {
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
            VALUES (${u}, ${"Member" + i + " Fictional"}, 'member', TRUE, FALSE, ${JSON.stringify({ memberType: "Staff" })}::jsonb)`;
}
const session = { u: SU, t: "super", a: true };
const run = (action, body = {}, s = session) => (R[action] || mailRoutes[action]).run({ body: { action, ...body }, session: s });
const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: "suite-opens-transport", op, ...extra } });

/* the picture, through the function's entry point, as Netlify hands it a request */
const EXPECT_GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");
const MARK = { ip: "203.0.113.77", ua: "Fictional-Reader/9.9 (marker-ua-7f3)", cookie: "bsi_sess=marker-cookie-7f3", ref: "https://marker-ref-7f3.example.org/" };
const logged = [];
const fetchPic = async (p, method = "GET") => {
  const keep = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(keep)) console[k] = (...a) => { logged.push(a.map(String).join(" ")); };
  try {
    const res = await handler(new Request("https://home.badgersupports.org" + p, { method,
      headers: { "x-forwarded-for": MARK.ip, "x-nf-client-connection-ip": MARK.ip, "user-agent": MARK.ua, cookie: MARK.cookie, referer: MARK.ref } }), {});
    const body = method === "HEAD" ? Buffer.alloc(0) : Buffer.from(await res.arrayBuffer());
    return { status: res.status, h: Object.fromEntries([...res.headers.entries()]), body };
  } finally { Object.assign(console, keep); }
};
const isPic = (r, head = false) => r.status === 200 && r.h["content-type"] === "image/gif" &&
  r.h["cache-control"] === "no-store, no-cache, must-revalidate, private" && r.h.pragma === "no-cache" && r.h.expires === "0" &&
  !("set-cookie" in r.h) && (head ? r.body.length === 0 : r.body.equals(EXPECT_GIF));
const opensOf = async (id) => (await sql`SELECT COUNT(*)::int AS total, COUNT(DISTINCT code)::int AS uniq FROM email_opens WHERE send_id = ${id}`)[0];
const code = (c) => (c + "x".repeat(22)).slice(0, 22).replace(/[^A-Za-z0-9_-]/g, "x");
const addr = (type, id, c) => `/o/${type}/${id}/${c}.gif`;

/* ---------------------------------------------------------------- 1 · the picture */
head("1 · The picture");
check("the picture is 43 bytes, a GIF, one pixel, with its one colour transparent",
      EXPECT_GIF.length === 43 && EXPECT_GIF.slice(0, 6).toString("latin1") === "GIF89a" && EXPECT_GIF.readUInt16LE(6) === 1 &&
      EXPECT_GIF.readUInt16LE(8) === 1 && EXPECT_GIF[19] === 0x21 && EXPECT_GIF[20] === 0xf9 && (EXPECT_GIF[22] & 1) === 1 && EXPECT_GIF[25] === 0,
      [...EXPECT_GIF].map((x) => x.toString(16).padStart(2, "0")).join(" "));
const sNews = await O.createSend({ type: "internal", label: "A fictional issue", source: "newsletter", issued: 2 });
await sql`UPDATE email_sends SET sent_at = NOW() - INTERVAL '1 hour' WHERE id = ${sNews}`;
const BAD = [
  ["an address for a send that does not exist", addr("internal", "s-000000000000", code("nobody"))],
  ["a type that is not one of the three", addr("marketing", sNews, code("a"))],
  ["the wrong type for this send", addr("external", sNews, code("a"))],
  ["a code too short to be one", addr("internal", sNews, "short")],
  ["a code with characters a code never has", addr("internal", sNews, "a".repeat(21) + "$")],
  ["a .png", `/o/internal/${sNews}/${code("a")}.png`],
  ["nothing after /o/", "/o/"],
  ["a path a thousand characters long", "/o/" + "x".repeat(1000)],
];
for (const [what, p] of BAD) check(`${what}: still the picture, status 200`, isPic(await fetchPic(p)));
const hd = await fetchPic(addr("internal", sNews, code("a")), "HEAD");
check("HEAD: status 200, the four headers, no body, and nothing counted", isPic(hd, true) && (await opensOf(sNews)).total === 0, JSON.stringify(hd.h));
check("none of those counted an open", (await opensOf(sNews)).total === 0 && (await sql`SELECT COUNT(*)::int AS n FROM email_opens`)[0].n === 0);
const A = code("alpha"), B = code("bravo"), C = code("charlie");
const first = await fetchPic(addr("internal", sNews, A) + "?u=marker-query-7f3");
check("a good address, with a query string after it: the picture, and one open counted", isPic(first) && (await opensOf(sNews)).total === 1, JSON.stringify(first.h));
await fetchPic(addr("internal", sNews, A));
check("the same code again within a minute is not counted again", (await opensOf(sNews)).total === 1);
await sql`UPDATE email_opens SET at = at - INTERVAL '2 minutes' WHERE send_id = ${sNews}`;
await fetchPic(addr("internal", sNews, A));
const o1 = await opensOf(sNews);
check("…a minute later it is: one unique open, two in total", o1.uniq === 1 && o1.total === 2, JSON.stringify(o1));
await fetchPic(addr("internal", sNews, B));
await fetchPic(addr("internal", sNews, C));
const o2 = await opensOf(sNews);
check("a send that handed out two pictures counts two codes and no third", o2.uniq === 2 && o2.total === 3, JSON.stringify(o2));
await sql`UPDATE email_opens SET at = at - INTERVAL '2 minutes' WHERE send_id = ${sNews}`;
await sql`INSERT INTO email_opens (type, send_id, code, at)
          SELECT 'internal', ${sNews}, ${B}, NOW() - (g || ' minutes')::interval FROM generate_series(3, 20) AS g`;
await fetchPic(addr("internal", sNews, B));
const capB = (await sql`SELECT COUNT(*)::int AS n FROM email_opens WHERE send_id = ${sNews} AND code = ${B}`)[0].n;
await sql`UPDATE email_opens SET at = at - INTERVAL '2 minutes' WHERE send_id = ${sNews}`;
await fetchPic(addr("internal", sNews, B));
const capB2 = (await sql`SELECT COUNT(*)::int AS n FROM email_opens WHERE send_id = ${sNews} AND code = ${B}`)[0].n;
check(`one code counts at most ${O.OPEN_CODE_MAX} times, however often it is fetched`, capB === O.OPEN_CODE_MAX && capB2 === O.OPEN_CODE_MAX, JSON.stringify([capB, capB2]));
const dayKeyRow = (await sql`SELECT key, value FROM kv WHERE key LIKE 'rate:d:%' ORDER BY key DESC LIMIT 1`)[0];
check("every fetch of a good address is on the day's meter, under its own name", !!dayKeyRow && Number(dayKeyRow.value.__open) >= 6, JSON.stringify(dayKeyRow && dayKeyRow.value));
const { OPEN_DAY_MAX } = await imp("netlify/lib/ratelimit.mjs");
await sql`UPDATE kv SET value = jsonb_set(value, '{__open}', ${JSON.stringify(OPEN_DAY_MAX)}::jsonb) WHERE key = ${dayKeyRow.key}`;
const before = (await opensOf(sNews)).total;
const over = await fetchPic(addr("internal", sNews, code("delta")));
check(`past the day's ceiling (${OPEN_DAY_MAX} fetches) nothing is counted, and the picture still comes back`,
      isPic(over) && (await opensOf(sNews)).total === before);
await sql`UPDATE kv SET value = jsonb_set(value, '{__open}', '0'::jsonb) WHERE key = ${dayKeyRow.key}`;
const cols = (await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'email_opens' ORDER BY ordinal_position`).map((r) => r.column_name);
check("an open row holds exactly the type, the send, the code and the time", JSON.stringify(cols) === JSON.stringify(["type", "send_id", "code", "at"]), cols.join(","));
const everything = JSON.stringify(await (async () => {
  const out = {};
  for (const { table_name: t } of await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`) {
    out[t] = await raw(`SELECT * FROM "${t}"`);
  }
  return out;
})());
const leaked = Object.entries(MARK).filter(([, v]) => everything.includes(v)).map(([k]) => k).concat(everything.includes("marker-query-7f3") ? ["query"] : []);
check("nothing the request carried — address, browser, cookie, referrer, query — is in any table", leaked.length === 0, leaked.join(", "));
check("…and nothing at all was written to the function log", logged.length === 0, logged.slice(0, 3).join(" | "));
const src = fs.readFileSync(path.join(ROOT, "netlify/actions/opens.mjs"), "utf8");
const noComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
const pic = noComments(src.slice(src.indexOf("export async function openPicture"), src.indexOf("export async function recordOpen")));
const api = fs.readFileSync(path.join(ROOT, "netlify/functions/api.mjs"), "utf8");
const branch = noComments(api.slice(api.indexOf("THE OPEN-COUNT PICTURE") - 3, api.indexOf('if (req.method !== "POST")')));
check("the code reads the path and the method and nothing else: no header, no address, no cookie",
      /openPicture\(pathname, method\)/.test(pic) && !/\b(req|request|headers|ip|cookie|referer|userAgent|context)\b/i.test(pic.replace(/headers: OPEN_HEADERS/g, "")) &&
      /openPicture\(path, req\.method\)/.test(branch) && !/headers|clientIp|cookie|context/i.test(branch), pic + "\n" + branch);
check("its one log line is a fixed sentence with nothing of the request in it",
      (pic.match(/console\.\w+\(/g) || []).length === 1 && /console\.error\("email open count unavailable"\)/.test(pic));

/* ---------------------------------------------------------------- 2 · the newsletter's door */
head("2 · The newsletter's door");
const unknown = { ok: false, error: "Unknown action." };
const shut = [await run("registerEmailSend", { key: "", label: "x" }), await run("registerEmailSend", { key: SENDS_KEY, label: "x" }),
              await run("markEmailSent", { key: SENDS_KEY, id: sNews, count: 1 })];
check("with EMAIL_SENDS_KEY unset, both actions answer as an unknown action whatever key is sent",
      shut.every((r) => JSON.stringify(r) === JSON.stringify(unknown)), JSON.stringify(shut));
process.env.EMAIL_SENDS_KEY = SENDS_KEY;
const wrong = [await run("registerEmailSend", { key: "not-it", label: "x" }), await run("markEmailSent", { key: "not-it", id: sNews, count: 1 }),
               await run("registerEmailSend", { label: "x" })];
check("set, a wrong key or none is answered the same way", wrong.every((r) => JSON.stringify(r) === JSON.stringify(unknown)), JSON.stringify(wrong));
const reg = await run("registerEmailSend", { key: SENDS_KEY, label: "October 2026", recipients: 30 });
const regRow = reg.ok ? (await sql`SELECT * FROM email_sends WHERE id = ${reg.id}`)[0] : null;
check("with the key: a send, type internal unless it says otherwise, its pictures counted as handed out, not yet sent",
      reg.ok === true && T.EMAIL_SEND_RE.test(reg.id) && reg.type === "internal" && reg.reused === false && !!regRow &&
      regRow.source === "newsletter" && regRow.issued === 30 && regRow.recipients === 0 && regRow.sent_at === null && regRow.label === "October 2026",
      JSON.stringify([reg, regRow]));
const again = await run("registerEmailSend", { key: SENDS_KEY, id: reg.id, label: "October 2026", recipients: 2 });
check("drafting the issue again adds to the same send", again.ok === true && again.id === reg.id && again.reused === true &&
      (await sql`SELECT issued FROM email_sends WHERE id = ${reg.id}`)[0].issued === 32, JSON.stringify(again));
const refusedReg = [
  [await run("registerEmailSend", { key: SENDS_KEY, type: "marketing", label: "x" }), "srv:opens:type"],
  [await run("registerEmailSend", { key: SENDS_KEY, label: "  <b></b> " }), "label"],
  [await run("registerEmailSend", { key: SENDS_KEY, label: "x", recipients: -1 }), "count"],
];
check("refused by name: a type that is not one, no label, a count that is not one", refusedReg.every(([r]) => r.ok === false && r.error !== "Unknown action."),
      JSON.stringify(refusedReg.map(([r]) => r.error)));
const m1 = await run("markEmailSent", { key: SENDS_KEY, id: reg.id, count: 29 });
const m2 = await run("markEmailSent", { key: SENDS_KEY, id: reg.id, count: 1 });
const mRow = (await sql`SELECT recipients, sent_at FROM email_sends WHERE id = ${reg.id}`)[0];
check("marking it sent adds each run's count, and its time is the first run's",
      m1.ok === true && m2.ok === true && mRow.recipients === 30 && m1.sentAt === m2.sentAt && !!m1.sentAt, JSON.stringify([m1, m2, mRow]));
check("…and an issue that has gone is not reused: drafting it again makes a new send",
      (await run("registerEmailSend", { key: SENDS_KEY, id: reg.id, label: "October 2026", recipients: 1 })).reused === false);
const sHand = await O.createSend({ type: "personal", label: "Made by hand", source: "manual", sentNow: true });
const markHand = await run("markEmailSent", { key: SENDS_KEY, id: sHand, count: 5 });
const markNone = await run("markEmailSent", { key: SENDS_KEY, id: "s-000000000000", count: 1 });
check("a send the newsletter did not register, or one that does not exist, is not marked",
      markHand.ok === false && markNone.ok === false && (await sql`SELECT recipients FROM email_sends WHERE id = ${sHand}`)[0].recipients === 0,
      JSON.stringify([markHand, markNone]));
await sql`DELETE FROM email_sends WHERE id = ${sHand}`;

/* ---------------------------------------------------------------- 3 · who may */
head("3 · Who may");
check("on a database where nicholas@badgersupports.org signs in to no super admin account, the list starts empty",
      JSON.stringify(await kvGet("email_owner_accounts", null)) === "[]");
const OPENS_ACTS = [["adminEmailOpens", {}], ["adminEmailSendNew", { type: "external", label: "x" }], ["adminEmailPicture", { id: sNews }],
                    ["adminEmailSendSave", { id: sNews, label: "x" }], ["adminEmailSendRemove", { id: sNews }]];
const SEND_ACTS = [["adminMailQueue", { usernames: [MEMS[0]] }], ["adminMailSend", { ids: [] }], ["adminMailTest", { kind: "welcome" }]];
const ownerMsg = "Unable to Continue. Your account is not listed under Who Can Send in Admin › Email.";
const ownerSendMsg = "Unable to Send. Your account is not listed under Who Can Send in Admin › Email.";
const asNotListed = [];
for (const [a, b] of OPENS_ACTS) asNotListed.push([a, await run(a, b)]);
check("a super admin not on the list is refused at every Email Opens action, and nothing changed",
      asNotListed.every(([, r]) => r.ok === false && r.error === ownerMsg && !("sends" in r)) &&
      (await sql`SELECT label FROM email_sends WHERE id = ${sNews}`)[0].label === "A fictional issue",
      JSON.stringify(asNotListed.map(([a, r]) => [a, r.error])));
const sendNotListed = [];
for (const [a, b] of SEND_ACTS) sendNotListed.push([a, await run(a, b)]);
check("…and at every action that sends email: Send, a test, an announcement",
      sendNotListed.every(([, r]) => r.ok === false && r.error === ownerSendMsg) && (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n === 0,
      JSON.stringify(sendNotListed.map(([a, r]) => [a, r.error])));
check("the Email pane still opens, and says the account cannot send", (await run("adminMail", {})).canSend === false);
const notSuper = await run("adminEmailOwners", { owners: [SU, DIR] });
const tooMany = await run("adminEmailOwners", { owners: Array.from({ length: 21 }, (_, i) => `x${i}@example.org`) });
const nobody = await run("adminEmailOwners", { owners: ["opens-nobody@example.org"] });
check("only a super admin's account can be on the list, and at most twenty",
      notSuper.ok === false && nobody.ok === false && tooMany.ok === false && JSON.stringify(await kvGet("email_owner_accounts", null)) === "[]",
      JSON.stringify([notSuper.error, nobody.error, tooMany.error]));
const added = await run("adminEmailOwners", { owners: [" " + SU.toUpperCase() + " ", SU] });
check("a super admin adds an account: trimmed, lowercased, once, with the list before and after for Change History",
      added.ok === true && JSON.stringify(await kvGet("email_owner_accounts", null)) === JSON.stringify([SU]) &&
      JSON.stringify(added._log) === JSON.stringify({ target: "email_owner_accounts", prev: { owners: [] }, next: { owners: [SU] } }),
      JSON.stringify(added));
check("…and the reply names who is on it and which super admins could be", JSON.stringify(added.owners) === JSON.stringify([{ username: SU, name: "Oona Fictional", known: true }]) &&
      JSON.stringify(added.supers.map((x) => x.username)) === JSON.stringify([SU, SU2]), JSON.stringify([added.owners, added.supers]));
check("on the list, the account opens the dashboard", (await run("adminEmailOpens", {})).ok === true);
check("a super admin who is not on it still is not", (await run("adminEmailOpens", {}, { u: SU2, t: "super", a: true })).error === ownerMsg);
await sql`UPDATE people SET active = FALSE WHERE username = ${SU}`;
check("a suspended account on the list is refused, and shown as not active", (await run("adminEmailOpens", {})).error === ownerMsg &&
      (await run("adminMail", {}, { u: SU2, t: "super", a: true })).senders.owners[0].known === false);
await sql`UPDATE people SET active = TRUE WHERE username = ${SU}`;
/* THE SEED, read out of the migration and run again on states the rig can make */
const mig = fs.readFileSync(path.join(ROOT, "netlify/database/migrations/030_email_opens/migration.sql"), "utf8");
const seed = mig.slice(mig.indexOf("INSERT INTO kv (key, value, updated_at)"), mig.indexOf("ON CONFLICT (key) DO NOTHING;") + "ON CONFLICT (key) DO NOTHING;".length);
const reseed = async () => { await sql`DELETE FROM kv WHERE key = 'email_owner_accounts'`; await raw(seed); return kvGet("email_owner_accounts", null); };
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('opens-seed@example.org', 'Seed Fictional', 'super', TRUE, FALSE)`;
await sql`INSERT INTO person_alias (alias, username) VALUES ('nicholas@badgersupports.org', 'opens-seed@example.org')`;
const byAlias = await reseed();
await sql`UPDATE people SET tier = 'director' WHERE username = 'opens-seed@example.org'`;
const notSup = await reseed();
await sql`DELETE FROM person_alias WHERE alias = 'nicholas@badgersupports.org'`;
await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES ('nicholas@badgersupports.org', 'Seed Two Fictional', 'super', TRUE, FALSE)`;
const byName = await reseed();
await sql`UPDATE kv SET value = ${JSON.stringify([SU])}::jsonb WHERE key = 'email_owner_accounts'`;
await raw(seed);
const kept = await kvGet("email_owner_accounts", null);
check("the seed takes the super admin account that address is an alias of", JSON.stringify(byAlias) === JSON.stringify(["opens-seed@example.org"]), JSON.stringify(byAlias));
check("…takes nothing when that account is not a super admin", JSON.stringify(notSup) === "[]", JSON.stringify(notSup));
check("…takes the account when the address is its username", JSON.stringify(byName) === JSON.stringify(["nicholas@badgersupports.org"]), JSON.stringify(byName));
check("…and never overwrites a list a super admin has already set", JSON.stringify(kept) === JSON.stringify([SU]), JSON.stringify(kept));
await sql`DELETE FROM people WHERE username IN ('nicholas@badgersupports.org', 'opens-seed@example.org')`;

/* ---------------------------------------------------------------- 4 · the figures */
head("4 · The figures");
const fresh = await run("adminEmailOpens", {});
const fNews = (fresh.sends || []).find((x) => x.id === sNews) || {};
check(`a send that reached fewer than ${O.OPEN_FLOOR} people shows no figure at all — not its opens, its rate or its days`,
      fNews.shown === false && fNews.unique === null && fNews.total === null && fNews.rate === null && fNews.curve === null, JSON.stringify(fNews));
await sql`UPDATE email_sends SET recipients = 8 WHERE id = ${sNews}`;
const f8 = ((await run("adminEmailOpens", {})).sends || []).find((x) => x.id === sNews) || {};
check(`a send that reached ${O.OPEN_FLOOR} or more shows them: unique opens, every counted open, the rate unique ÷ people, the first days`,
      f8.shown === true && f8.unique === 2 && f8.total === O.OPEN_CODE_MAX + 2 && f8.rate === 25 && Array.isArray(f8.curve) &&
      f8.curve[0] === O.OPEN_CODE_MAX + 2, JSON.stringify(f8));
const sx = (await run("registerEmailSend", { key: SENDS_KEY, label: "A fictional draft", recipients: 6 })).id;
await fetchPic(addr("internal", sx, code("early")));
await run("markEmailSent", { key: SENDS_KEY, id: sx, count: 6 });
const fx = ((await run("adminEmailOpens", {})).sends || []).find((x) => x.id === sx) || {};
check("an open fetched before the send went — a draft read in Gmail — is kept out of its figures",
      (await opensOf(sx)).total === 1 && fx.unique === 0 && fx.total === 0, JSON.stringify([await opensOf(sx), fx.unique, fx.total]));
const man = await run("adminEmailSendNew", { type: "personal", label: "A note to six", recipients: 6 });
check("New Send gives a picture for one email at once", man.ok === true && man.type === "personal" &&
      man.picture === T.mailOpenPicture("personal", man.id, man.code) && T.EMAIL_CODE_RE.test(man.code), JSON.stringify(man).slice(0, 200));
const pic2 = await run("adminEmailPicture", { id: man.id });
check("Copy a Picture gives a new code every press", pic2.ok === true && pic2.code !== man.code);
await fetchPic(addr("personal", man.id, man.code));
check("a manual code is not counted in its first ten minutes — the compose window's own fetch", (await opensOf(man.id)).total === 0);
await sql`UPDATE email_codes SET minted_at = minted_at - INTERVAL '11 minutes' WHERE send_id = ${man.id}`;
await fetchPic(addr("personal", man.id, man.code));
await fetchPic(addr("personal", man.id, code("never-minted")));
check("…after them it is, and a code the dashboard never made is not", (await opensOf(man.id)).total === 1);
const shared = await run("adminEmailSendNew", { type: "external", label: "A mailing tool's issue", recipients: 400 });
await sql`UPDATE email_codes SET minted_at = minted_at - INTERVAL '11 minutes' WHERE send_id = ${shared.id}`;
await sql`UPDATE email_sends SET sent_at = NOW() - INTERVAL '2 hours' WHERE id = ${shared.id}`;
for (let i = 0; i < 30; i++) { await fetchPic(addr("external", shared.id, shared.code)); await sql`UPDATE email_opens SET at = at - INTERVAL '2 minutes' WHERE send_id = ${shared.id}`; }
const sh = ((await run("adminEmailOpens", {})).sends || []).find((x) => x.id === shared.id) || {};
check(`one picture shared by a whole send counts 1 unique open and at most ${O.OPEN_CODE_MAX} in total — what the screen says`,
      sh.unique === 1 && sh.total === O.OPEN_CODE_MAX, JSON.stringify([sh.unique, sh.total]));
const board = await run("adminEmailOpens", { days: 30 });
const sum = Object.fromEntries((board.summary || []).map((x) => [x.type, x]));
check("the period is one of three, and anything else is ninety days", board.days === 30 && (await run("adminEmailOpens", { days: 7 })).days === 90 &&
      JSON.stringify(board.periods) === JSON.stringify([30, 90, 365]));
check("the summary adds up each type's shown sends", sum.internal && sum.internal.unique === 2 && sum.personal.unique === 1 && sum.external.unique === 1 &&
      sum.external.total === O.OPEN_CODE_MAX && sum.personal.recipients === 6, JSON.stringify(board.summary));
const series = board.chart || {};
check("the chart has a day for each of the thirty, today last, and its opens are the shown sends'",
      (series.days || []).length === 30 && series.days[29] === new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date()) &&
      series.series.external.reduce((a, b) => a + b, 0) === O.OPEN_CODE_MAX && series.series.personal.reduce((a, b) => a + b, 0) === 1,
      JSON.stringify([series.days && series.days.slice(-2), series.series && Object.keys(series.series)]));
check("…and marks each shown send on the day it went", (series.marks || []).some((m) => m.id === shared.id && m.type === "external"));
const fixed = await run("adminEmailSendSave", { id: shared.id, recipients: 380, label: "A mailing tool's issue, corrected" });
check("a send made here takes a corrected count and label, with both before and after for Change History",
      fixed.ok === true && fixed._log.prev.recipients === 400 && fixed._log.next.recipients === 380 && fixed._log.next.label === "A mailing tool's issue, corrected");

/* ---------------------------------------------------------------- 5 · the Mock is the server */
head("5 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const acorn = await import("acorn"), walk = await import("acorn-walk");
function mockParts(src2) {
  const ast = acorn.parse(src2, { ecmaVersion: 2022 });
  let fnEnd = -1, ifEnd = -1;
  walk.full(ast, (n) => {
    if (n.type === "FunctionDeclaration" && n.id && n.id.name === "mockQueueWelcomes") fnEnd = n.end;
    if (n.type === "IfStatement" && n.test && n.test.type === "BinaryExpression" && n.test.operator === "===" &&
        n.test.left.type === "Identifier" && n.test.left.name === "action" && n.test.right.type === "Literal" &&
        n.test.right.value === "adminEmailOwners") ifEnd = n.end;
  });
  const hStart = src2.indexOf("/* ---------- WELCOME-EMAIL — the Mock's half of netlify/actions/mail.mjs");
  const rStart = src2.indexOf("/* THE INTRANET'S EMAIL — twin of netlify/actions/mail.mjs");
  const a = src2.indexOf("  /* MAILTPL:START */"), b = src2.indexOf("  /* MAILTPL:END */");
  const ka = src2.indexOf("  /* MAILKINDS:START */"), kb = src2.indexOf("  /* MAILKINDS:END */");
  if (hStart === -1 || rStart === -1 || fnEnd < hStart || ifEnd < rStart || a === -1 || b === -1 || ka === -1 || kb === -1) return null;
  return { twin: src2.slice(a, b), kinds: src2.slice(ka, kb), helpers: src2.slice(hStart, fnEnd), handlers: src2.slice(rStart, ifEnd) };
}
function buildMock(parts) {
  const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  const body = parts.twin + "\n" + parts.kinds + "\n" + parts.helpers +
    "\nreturn { handle: function (action, p, s, rec, u) {\n" + parts.handlers + "\nreturn undefined; } };";
  return new Function("fmt", "edt", "shownName", "levelIdOf", "put", "quietPut", "done", body)(fmt, (_key, text) => text, shownName, levelOf, () => {}, () => {}, (o) => o);
}
const parts = mockParts(appSrc);
check("the Mock's helpers and its mail and open-count handlers are found in app.js", !!parts &&
      ["adminEmailOpens", "adminEmailSendNew", "adminEmailPicture", "adminEmailSendSave", "adminEmailSendRemove", "adminEmailOwners", "adminMailSend"]
        .every((a) => parts.handlers.includes(`action === "${a}"`)));
/* a database of its own for this section's server half, so section 1–4's sends do not stand in the comparison */
const P5 = { S: "five-super@example.org", S2: "five-super-two@example.org", D: "five-director@example.org", M: ["five-a@example.org", "five-b@example.org"] };
const clone = (v) => JSON.parse(JSON.stringify(v));
async function serverSide5() {
  await sql`DELETE FROM email_sends`;
  await sql`DELETE FROM kv WHERE key = 'email_owner_accounts'`;
  await sql`UPDATE people SET tier = 'member' WHERE tier = 'super' AND username NOT LIKE 'five-%'`;
  for (const [u, n, t] of [[P5.S, "Fae Fictional", "super"], [P5.S2, "Fen Fictional", "super"], [P5.D, "Fia Fictional", "director"]]) {
    await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE) ON CONFLICT (username) DO NOTHING`;
  }
  for (const u of P5.M) {
    await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${"Five Fictional"}, 'member', TRUE, FALSE,
              ${JSON.stringify({ memberType: "Staff" })}::jsonb) ON CONFLICT (username) DO NOTHING`;
  }
  const s5 = { u: P5.S, t: "super", a: true };
  return { call: async (a, b) => clone(await (R[a] || mailRoutes[a]).run({ body: { action: a, ...clone(b) }, session: s5 })) };
}
function mockSide5(p) {
  const M = buildMock(p);
  const s = { users: {}, mailSettings: {}, mailOutbox: [] };
  s.users[P5.S] = { name: "Fae Fictional", active: true, profile: {}, tier: "super", admin: true };
  s.users[P5.S2] = { name: "Fen Fictional", active: true, profile: {}, tier: "super", admin: true };
  s.users[P5.D] = { name: "Fia Fictional", active: true, profile: {}, tier: "director", admin: true };
  for (const u of P5.M) s.users[u] = { name: "Five Fictional", active: true, profile: { memberType: "Staff" }, tier: "member" };
  const rec = { tier: "super", admin: true };
  return { M, s, call: async (a, b) => { const r = M.handle(a, clone(b), s, rec, P5.S); if (r === undefined) throw new Error(`the Mock did not answer ${a}`); return clone(r); } };
}
const WHEN = new Date(Date.now() - 3 * 86400000).toISOString();
async function script5(side) {
  const steps = [], ids = {};
  const rec = (name, r) => { steps.push([name, r]); return r; };
  rec("the dashboard, before anybody is on the list", await side.call("adminEmailOpens", { days: 90 }));
  rec("New Send, before anybody is on the list", await side.call("adminEmailSendNew", { type: "external", label: "x" }));
  rec("Send, before anybody is on the list", await side.call("adminMailSend", { ids: [] }));
  rec("a director put on the list", await side.call("adminEmailOwners", { owners: [P5.D] }));
  rec("twenty-one put on the list", await side.call("adminEmailOwners", { owners: Array.from({ length: 21 }, (_, i) => `f${i}@example.org`) }));
  rec("both super admins, one in capitals and twice", await side.call("adminEmailOwners", { owners: [P5.S, " " + P5.S2.toUpperCase(), P5.S] }));
  rec("the list cut to one", await side.call("adminEmailOwners", { owners: [P5.S] }));
  rec("the dashboard, empty", await side.call("adminEmailOpens", { days: 90 }));
  rec("New Send of an internal type", await side.call("adminEmailSendNew", { type: "internal", label: "x" }));
  rec("New Send with no label", await side.call("adminEmailSendNew", { type: "external", label: "  " }));
  rec("New Send with a count that is not one", await side.call("adminEmailSendNew", { type: "external", label: "x", recipients: "2.5" }));
  const e = rec("New Send, external, with markup in its label", await side.call("adminEmailSendNew", { type: "external", label: "<b>Fall</b> partner newsletter", recipients: 40 }));
  ids[e.id] = "SEND-E";
  const pn = rec("New Send, personal, to three", await side.call("adminEmailSendNew", { type: "personal", label: "A note to three", recipients: 3 }));
  ids[pn.id] = "SEND-P";
  rec("Copy a Picture for the external send", await side.call("adminEmailPicture", { id: e.id }));
  rec("Copy a Picture for a send that does not exist", await side.call("adminEmailPicture", { id: "s-000000000000" }));
  const q = await side.call("adminMailQueue", { usernames: P5.M });
  const sent = await side.call("adminMailSend", { ids: q.ids || [] });
  rec("Admin › Email's Send", { ok: sent.ok, approved: sent.approved });
  const b1 = await side.call("adminEmailOpens", { days: 90 });
  const a = (b1.sends || []).find((x) => x.source === "admin-email") || {};
  ids[a.id] = "SEND-A";
  rec("Copy a Picture for Admin › Email's send", await side.call("adminEmailPicture", { id: a.id }));
  rec("a count for Admin › Email's send", await side.call("adminEmailSendSave", { id: a.id, recipients: 5 }));
  rec("a new label for Admin › Email's send", await side.call("adminEmailSendSave", { id: a.id, label: "Renamed" }));
  rec("a sent time that is not one", await side.call("adminEmailSendSave", { id: e.id, sentAt: "not a date" }));
  rec("a sent time two days ahead", await side.call("adminEmailSendSave", { id: e.id, sentAt: new Date(Date.now() + 2 * 86400000).toISOString() }));
  rec("a count and a sent time three days ago", await side.call("adminEmailSendSave", { id: e.id, recipients: 41, sentAt: WHEN }));
  rec("the dashboard over thirty days", await side.call("adminEmailOpens", { days: 30 }));
  rec("the dashboard over seven days, which is not a period", await side.call("adminEmailOpens", { days: 7 }));
  rec("the personal send removed", await side.call("adminEmailSendRemove", { id: pn.id }));
  rec("…and removed again", await side.call("adminEmailSendRemove", { id: pn.id }));
  rec("the dashboard at the end", await side.call("adminEmailOpens", { days: 365 }));
  rec("the list emptied", await side.call("adminEmailOwners", { owners: [] }));
  rec("the dashboard after", await side.call("adminEmailOpens", {}));
  return { steps, ids };
}
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function norm5(v, ids, key = "") {
  if (Array.isArray(v)) {
    let a = v.map((x) => norm5(x, ids));
    if (key === "sends") a = a.slice().sort((x, y) => String(x.label).localeCompare(String(y.label)));
    if (key === "marks") a = a.slice().sort((x, y) => String(x.id).localeCompare(String(y.id)));
    return a;
  }
  if (v && typeof v === "object") {
    const o = {};
    for (const k of Object.keys(v).sort()) {
      if (k === "keySet") continue;
      o[k] = k === "code" ? "CODE" : norm5(v[k], ids, k);
    }
    return o;
  }
  if (typeof v === "string") {
    let s = v;
    for (const [id, name] of Object.entries(ids)) if (id && id !== "undefined") s = s.split(id).join(name);
    s = s.replace(/\/o\/(\w+)\/([\w-]+)\/[A-Za-z0-9_-]{22,64}\.gif/g, "/o/$1/$2/CODE.gif");
    if (ISO.test(s)) return "T";
    return s;
  }
  return v;
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) { const d = firstDiff(a[k], b[k], `${p}.${k}`); if (d) return d; }
  }
  return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
}
const compare5 = (srv, mock) => srv.steps.map(([name, r], i) => [name, firstDiff(norm5(r, srv.ids), norm5(mock.steps[i] ? mock.steps[i][1] : null, mock.ids))]);
if (parts) {
  let srv = null, mock = null, why = "";
  try { srv = await script5(await serverSide5()); } catch (e) { why = "the server: " + (e && e.stack || e); }
  try { mock = await script5(mockSide5(parts)); } catch (e) { why = why || "the Mock: " + (e && e.stack || e); }
  check("the same script ran to its end on the server and in the Mock", !!srv && !!mock && srv.steps.length === mock.steps.length, why);
  if (srv && mock) {
    for (const [name, diff] of compare5(srv, mock)) check(`same answer: ${name}`, !diff, diff || "");
    const st = Object.fromEntries(srv.steps);
    check("…and the facts under it: refused before the list, a director and twenty-one refused, the send counted from Admin › Email",
          st["the dashboard, before anybody is on the list"].error === ownerMsg && st["Send, before anybody is on the list"].error === ownerSendMsg &&
          st["a director put on the list"].ok === false && st["twenty-one put on the list"].ok === false &&
          st["Admin › Email's Send"].approved === 2 && st["Copy a Picture for Admin › Email's send"].ok === false &&
          (st["the dashboard over thirty days"].chart.marks || []).length === 1, JSON.stringify(st["Admin › Email's Send"]));
    const broken = { ...parts, handlers: parts.handlers.replace('if (sn.source !== "manual") return done(', 'if (false) return done(') };
    let caught = false;
    try { caught = broken.handlers !== parts.handlers && compare5(srv, await script5(mockSide5(broken))).some(([, d]) => d); } catch { caught = true; }
    check("…and a Mock that hands out a picture for Admin › Email's own send is caught", caught);
  }
  await sql`UPDATE people SET tier = 'super' WHERE username IN (${SU}, ${SU2})`;
  const dm = mockSide5(parts);
  const asDirector = ["adminEmailOpens", "adminEmailSendNew", "adminEmailPicture", "adminEmailSendSave", "adminEmailSendRemove", "adminEmailOwners"]
    .map((a) => dm.M.handle(a, {}, dm.s, { tier: "director", admin: true }, P5.D));
  check("the Mock refuses a director at all six, as the router does", asDirector.every((r) => r && r.ok === false && r.error === "This is a super admin job."),
        JSON.stringify(asDirector.map((r) => r && r.error)));
}

/* ---------------------------------------------------------------- 6 · no recipient beside a code */
head("6 · No recipient beside a code");
await sql`DELETE FROM kv WHERE key = 'email_owner_accounts'`;
const own6 = await run("adminEmailOwners", { owners: [SU] });
const q6 = await run("adminMailQueue", { usernames: MEMS });
const s6 = await run("adminMailSend", { ids: q6.ids || [] });
const claimed = await door("claim", { max: 20 });
/* the comparison above left two approved announcements of its own in the outbox; they go out in this claim too */
const codes = [], mine = (claimed.emails || []).filter((e) => MEMS.includes(e.to));
for (const e of claimed.emails || []) {
  const m = /\/o\/internal\/(s-[0-9a-f]{12})\/([A-Za-z0-9_-]{22,64})\.gif"/.exec(e.html);
  if (m) { if (mine.includes(e)) codes.push(m[2]); await fetchPic(`/o/internal/${m[1]}/${m[2]}.gif`); }
  await door("result", { id: e.id, lease: e.lease, outcome: "sent" });
}
const send6 = (await sql`SELECT * FROM email_sends WHERE source = 'admin-email' ORDER BY created_at DESC LIMIT 1`)[0] || {};
check("a real send: six announcements approved, claimed with one picture each, sent, and each picture fetched",
      own6.ok === true && s6.ok === true && s6.approved === MEMS.length && mine.length === MEMS.length && codes.length === MEMS.length &&
      new Set(codes).size === MEMS.length && send6.recipients === MEMS.length && send6.issued === MEMS.length && send6.type === "internal",
      JSON.stringify([s6, (claimed.emails || []).length, mine.length, codes.length, send6]));
const minted = (await sql`SELECT code FROM email_codes`).map((r) => r.code);
const allCodes = [...new Set(codes.concat(minted, (await sql`SELECT DISTINCT code FROM email_opens`).map((r) => r.code)))];
/* every text and json column of every table, read whole, for every code this run made or fetched */
const textCols = await sql`SELECT table_name, column_name FROM information_schema.columns
                            WHERE table_schema = 'public' AND data_type IN ('text', 'character varying', 'jsonb', 'json')`;
const scan = async () => {
  const found = new Set();
  for (const { table_name: t, column_name: c } of textCols) {
    const vals = (await raw(`SELECT "${c}"::text AS v FROM "${t}" WHERE "${c}" IS NOT NULL`)).map((r) => r.v);
    for (const v of vals) if (allCodes.some((k) => v.includes(k))) found.add(`${t}.${c}`);
  }
  return found;
};
const hits = await scan();
const allowed = new Set(["email_opens.code", "email_codes.code"]);
const extra = [...hits].filter((h) => !allowed.has(h));
console.log(`  PROOF rig query: ${allCodes.length} codes (${codes.length} from this send's claim, ${allCodes.length - codes.length - minted.length} from the comparison's own announcements, ${minted.length} minted on the dashboard) searched for in ${textCols.length} text and json columns of every table; found only in: ${[...hits].sort().join(", ") || "nowhere"}`);
check("no column of any table holds a code but email_opens.code and email_codes.code", hits.size > 0 && extra.length === 0, extra.join(", "));
/* CALIBRATION: one code planted beside an address in the outbox is found, then taken out again */
const plant = (await sql`SELECT id, body FROM mail_outbox WHERE send_id = ${send6.id} LIMIT 1`)[0];
await sql`UPDATE mail_outbox SET body = ${plant.body + " " + codes[0]} WHERE id = ${plant.id}`;
const planted = await scan();
await sql`UPDATE mail_outbox SET body = ${plant.body} WHERE id = ${plant.id}`;
check("…and the search finds a code planted in one stored email, so it can fail", planted.has("mail_outbox.body") && !(await scan()).has("mail_outbox.body"));
const codeTables = await sql`SELECT table_name, column_name FROM information_schema.columns WHERE table_name IN ('email_opens', 'email_codes') ORDER BY table_name, ordinal_position`;
const shape = codeTables.map((r) => `${r.table_name}.${r.column_name}`).join(" ");
console.log(`  PROOF columns beside a code: ${shape}`);
check("…and neither of those tables has a column that could hold an address or a person",
      shape === "email_codes.code email_codes.send_id email_codes.minted_at email_opens.type email_opens.send_id email_opens.code email_opens.at", shape);
const outbox = await sql`SELECT html, body, to_addr FROM mail_outbox WHERE send_id = ${send6.id}`;
console.log(`  PROOF mail_outbox: ${outbox.length} rows of this send hold an address; rows whose html or text holds a picture address: ${outbox.filter((r) => /\/o\//.test(r.html + r.body)).length}`);
check("the emails as stored, each beside its address, carry no picture and no code",
      outbox.length === MEMS.length && outbox.every((r) => !/\/o\//.test(r.html + r.body) && !codes.some((k) => (r.html + r.body).includes(k))));
const man6 = await run("adminEmailSendNew", { type: "personal", label: "A note to five", recipients: 5 });
const picRes = await trackWrites(async () => {
  const r = await run("adminEmailPicture", { id: man6.id });
  await editlog.record({ session, action: "adminEmailPicture", body: { action: "adminEmailPicture", id: man6.id }, result: r, name: "Oona Fictional", tier: "super" });
  return r;
});
const editRows = await sql`SELECT * FROM edits WHERE action = 'adminEmailPicture'`;
check("Copy a Picture is in Change History by its send, never its code",
      picRes.ok === true && editRows.length === 1 && !JSON.stringify(editRows).includes(picRes.code) && JSON.stringify(editRows).includes(man6.id),
      JSON.stringify(editRows).slice(0, 200));
/* THE WRITE PATHS, read out of every server file: each statement that names a code, and the table it writes */
const files = [];
const walkDir = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walkDir(p); else if (/\.(m?js)$/.test(f.name)) files.push(p); } };
walkDir(path.join(ROOT, "netlify"));
const writes = [];
for (const f of files) {
  const text = fs.readFileSync(f, "utf8");
  for (const m of text.matchAll(/sql`([\s\S]*?)`/g)) {
    const stmt = m[1];
    const w = /^\s*(?:WITH[\s\S]*?\)\s*)?(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(\w+)/i.exec(stmt);
    if (!w) continue;
    if (/\bcode\b/i.test(stmt.replace(/\$\{[^}]*\}/g, (x) => (/code/i.test(x) ? " code " : " ")))) {
      writes.push({ file: path.relative(ROOT, f), verb: w[1].split(/\s+/)[0].toUpperCase(), table: w[2] });
    }
  }
}
/* An open code exists only in a file that makes one, draws one or reads one off a path; every other `code` in netlify/ is
   another kind (a starting code for a password, a Badger SPILL sign-in code) and is listed, not judged. */
const OPEN_CODE_FILES = new Set(files.filter((f) => /\b(newOpenCode|pictureFor|mailOpenPicture|mailOpenAddress|mailWithPicture|recordOpen|openPicture|mintManual)\b/
  .test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f)));
const openWrites = writes.filter((x) => OPEN_CODE_FILES.has(x.file));
const otherWrites = [...new Set(writes.filter((x) => !OPEN_CODE_FILES.has(x.file)).map((x) => `${x.table} (${x.file})`))].sort();
console.log(`  PROOF files that can hold an open code: ${[...OPEN_CODE_FILES].sort().join(", ")}`);
console.log(`  PROOF statements in them that write a code: ${[...new Set(openWrites.map((x) => `${x.verb} ${x.table}`))].sort().join(" · ")}`);
console.log(`  PROOF other codes written elsewhere, in files that never touch an open code: ${otherWrites.join(" · ") || "none"}`);
const offTable = openWrites.filter((x) => !["email_opens", "email_codes"].includes(x.table) && x.verb !== "DELETE");
check("every statement that writes an open code writes to email_opens or email_codes", openWrites.length >= 2 && offTable.length === 0,
      offTable.map((x) => `${x.verb} ${x.table} in ${x.file}`).join("; "));
const mailSrc = fs.readFileSync(path.join(ROOT, "netlify/actions/mail.mjs"), "utf8");
const outboxWrites = [...mailSrc.matchAll(/sql`([\s\S]*?)`/g)].map((m) => m[1]).filter((t) => /(INSERT INTO|UPDATE)\s+mail_outbox/i.test(t));
check("no statement that writes mail_outbox carries the picture", outboxWrites.length > 0 && outboxWrites.every((t) => !/pictureFor|mailOpenPicture|mailWithPicture|newOpenCode/.test(t)),
      String(outboxWrites.length));

/* ---------------------------------------------------------------- 7 · over HTTP */
if (isLoopback(SITE)) {
  head("7 · Over HTTP, on this machine");
  let r = null;
  try { r = await fetch(`${SITE}/o/internal/s-000000000000/${"A".repeat(22)}.gif`, { headers: { cookie: MARK.cookie, "user-agent": MARK.ua } }); } catch { r = null; }
  if (!r) {
    console.log(`  SKIPPED 7 — nothing is answering at ${SITE}. Start the rig (node ops/dev.mjs) for it.`);
  } else {
    const b = Buffer.from(await r.arrayBuffer());
    const hh = Object.fromEntries([...r.headers.entries()]);
    console.log("  " + ["HTTP " + r.status, ...["content-type", "content-length", "cache-control", "pragma", "expires"].map((k) => `${k}: ${hh[k]}`)].join(" · "));
    check("the rig serves the picture: 200, 43 bytes, the four headers, no cookie set",
          r.status === 200 && b.equals(EXPECT_GIF) && hh["content-type"] === "image/gif" && hh["cache-control"] === "no-store, no-cache, must-revalidate, private" &&
          hh.pragma === "no-cache" && hh.expires === "0" && !("set-cookie" in hh), JSON.stringify(hh));
  }
} else {
  console.log(`\n  SKIPPED 7 — ${hostOf(SITE)} is not this machine. Section 7 reads a local rig only.`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
