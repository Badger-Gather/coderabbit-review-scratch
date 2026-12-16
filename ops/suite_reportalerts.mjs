#!/usr/bin/env node
/* ops/suite_reportalerts.mjs — report alerts (CONNECT-NOTIFICATION-SETTINGS parts 1 and 2), in-process on an in-memory
 * database, through the same routes the site calls.
 *
 *   1 · Off queues nothing; a kind switched off queues nothing.
 *   2 · At once: one email per report, and the same report delivered twice is still one.
 *   3 · Once a day: one email per day, counted in place, never changed once the sender has taken it.
 *   4 · The sender: none of these to an account that is not directors@ at version 2 or later, nor while the switch
 *       is off; directors@ at version 2 takes them, with no open-count picture.
 *   5 · A failure: retried the way a hiring email is, then shown on the screen, then Try Again.
 *   6 · What an alert says: the kind, the resource and the link; never the sender's name, address or words.
 *   7 · The Email pane's counts, list and log are the same with these emails as without.
 *   8 · Settings refusals, in words.
 *   9 · The Mock is the server: one script through both halves gives the same replies, and a broken Mock is caught.
 *  10 · Two recipients: every alert reaches both the recipient and the director, at once and once a day; a server or
 *       Mock that sends to one address fails here.
 *
 *   node ops/suite_reportalerts.mjs
 * Prints "N passed, M failed" — the stdout is the result. Opens no network connection and sends nothing. Every person
 * here is fictional and at example.org; recipients are fictional addresses on the two allowed domains.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-rpt-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_reportalerts: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nReport alerts — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const RA = await imp("netlify/actions/reportalerts.mjs");
const { reportRoutes } = await imp("netlify/actions/reports.mjs");
const { suggestionRoutes, fileWebsiteReport, websiteReportRow } = await imp("netlify/actions/suggestions.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const { VOL_MAX_TRIES } = await imp("netlify/actions/volunteer.mjs");
const { VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays } = await imp("netlify/lib/volcore.mjs");
const { kvDel, shownName } = await imp("netlify/lib/store.mjs");
const { MAIL_TZ } = await imp("netlify/lib/mailtpl.mjs");

const SU = "rpt-super@example.org", M = "rpt-member@example.org";
/* Planted where only the sender of a report could put them: a name, an address and the words. */
const NAME_MARK = "Zebulon Plantedname", WORD_MARK = "PLANTED-REPORT-WORDS-7731";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [M, NAME_MARK, "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
const sS = { u: SU, t: "super", a: true }, sM = { u: M, t: "member", a: false };
const admin = (a, body = {}) => RA.reportAlertRoutes[a].run({ body: { action: a, ...body }, session: sS });
const rows = () => sql`SELECT * FROM mail_outbox WHERE kind = 'rpt_alert' ORDER BY created_at, id`;
const count = async () => (await rows()).length;
const ALL = { resource: true, website: true, issue: true };
async function save(over) {
  const cur = (await admin("adminReportAlerts")).settings;
  return admin("adminSaveReportAlerts", { on: cur.on, recipient: cur.recipient, director: cur.director, categories: cur.categories, timing: cur.timing, hour: cur.hour,
    ...over, expectedVersion: cur.version });
}
const report = (words = WORD_MARK) => reportRoutes.sendReport.run({ body: { words, page: "#/module/help" }, session: sM });
/* The alert's resource name comes from the library (effectiveCatalog), never from the report, so the two fictional
   resources are a saved runtime library; the names the reports carry below differ on purpose. */
await sql`INSERT INTO kv (key, value) VALUES ('resources', ${JSON.stringify({ items: [
  { id: "fictional-pantry", name: "Fictional Food Pantry" }, { id: "fictional-clinic", name: "Fictional Clinic" }] })}::jsonb)
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
const TYPED_MARK = "TYPED-NAME-7f3 Zebulon";
const suggest = (rname = TYPED_MARK) => suggestionRoutes.sendResourceSuggestion.run({
  body: { res: "fictional-pantry", rname, field: "hours", was: "9-5", words: WORD_MARK }, session: sM });
const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: process.env.MAIL_TRANSPORT_KEY, op, ...extra } });
const DIRECTORS = { account: VOL_SENDER, version: 2 };
const TO = "alerts-to@badgersupports.org", DIR = "alerts-director@badgersupports.org";
const toBoth = (list) => J(list.map((x) => x.to_addr).sort()) === J([DIR, TO].sort());

/* ---------------------------------------------------------------- 1 */
head("1 · Off, and a kind switched off");
const first = await admin("adminReportAlerts");
check("starts on, at once, to nicholas@badgersupports.org with directors@badgersupports.org as the director, every kind ticked, nothing saved",
  first.ok && first.settings.on === true && first.settings.timing === "now" && first.settings.recipient === "nicholas@badgersupports.org" &&
  first.settings.director === "directors@badgersupports.org" &&
  J(first.settings.categories) === J(ALL) && first.settings.version === 0, J(first));
let r = await save({ on: false, recipient: TO, director: DIR });
check("saving the settings queues nothing", r.ok && (await count()) === 0 && (await sql`SELECT COUNT(*)::int AS n FROM mail_outbox`)[0].n === 0, J(r));
r = await report();
check("a report with the switch off is sent, and queues nothing", r.ok && (await count()) === 0, J(r));
r = await save({ on: true, categories: { resource: true, website: true, issue: false } });
check("switched on with issue reports unticked", r.ok && r.settings.on && r.settings.categories.issue === false, J(r));
r = await report();
check("an issue report queues nothing while its kind is off", r.ok && (await count()) === 0);

/* ---------------------------------------------------------------- 2 */
head("2 · At once");
await save({ categories: ALL });
r = await report();
const issueId = r.id;
let got = await rows();
check("one issue report, one alert to each address, approved, due now, from directors@, under the saving super admin",
  got.length === 2 && toBoth(got) && got.every((x) => x.state === "approved" && x.reply_to === VOL_SENDER &&
  x.from_name === VOL_FROM_NAME && x.username === SU && x.dedupe_key === "rpt:issue:" + issueId + ":" + x.to_addr &&
  Date.parse(x.send_after) <= Date.now() + 1000) && got[0].subject === got[1].subject && got[0].body === got[1].body, J(got));
await RA.queueReportAlert({ category: "issue", ref: issueId, res: "" });
check("the same report queued a second time is still one alert to each address", (await count()) === 2);
r = await suggest();
check("a member's resource suggestion queues its own alert to each address", r.ok && (await count()) === 4);
const web = websiteReportRow("resource-problem", { problem: WORD_MARK, resource: TYPED_MARK }, { resource: "fictional-clinic" });
const w1 = await fileWebsiteReport("WEBREF-0001", web), w2 = await fileWebsiteReport("WEBREF-0001", web);
got = await rows();
check("a website report delivered twice is one row and one alert to each address", w1 === "new" && w2 === "already" && got.length === 6 &&
  toBoth(got.filter((x) => x.dedupe_key.startsWith("rpt:website:WEBREF-0001:"))), J([w1, w2, got.length]));

/* ---------------------------------------------------------------- 6 (on the three just queued) */
head("6 · What an alert says");
const words = (x) => [x.subject, x.html, x.body].join("\n");
const byKey = (k) => got.find((x) => x.dedupe_key === k);
const aIssue = byKey("rpt:issue:" + issueId + ":" + TO), aRes = got.find((x) => x.dedupe_key.startsWith("rpt:resource:")), aWeb = byKey("rpt:website:WEBREF-0001:" + TO);
check("the issue alert names its kind and links to Issue Reports",
  /Issue report/.test(aIssue.subject) && aIssue.body.includes("https://home.badgersupports.org/#/admin/reports") && aIssue.html.includes('href="https://home.badgersupports.org/#/admin/reports"'), aIssue.body);
check("the member's suggestion names its kind and resource and links to Resource Suggestions",
  /Resource suggestion from a member/.test(aRes.subject) && aRes.body.includes("Resource: Fictional Food Pantry") &&
  aRes.body.includes("https://home.badgersupports.org/#/admin/suggestions"), aRes.body);
check("the website report names its kind and resource", /a problem with a resource/.test(aWeb.subject) && aWeb.body.includes("Fictional Clinic"), aWeb.body);
const leaks = got.filter((x) => [NAME_MARK, "Zebulon", M, WORD_MARK, TYPED_MARK].some((m) => words(x).includes(m)));
check("no alert carries the sender's name, address, words or the resource name they typed (planted markers searched in subject, HTML and text)", leaks.length === 0,
  leaks.map((x) => x.id).join(", "));
check("…and the search finds a planted marker, so it can fail", [NAME_MARK, WORD_MARK].every((m) => words({ subject: m, html: "", body: "" }).includes(m)));
check("no alert stores anything about the sender in its row", got.every((x) => !J(x.meta).includes(M) && x.ref_event === "" && x.send_id === null), J(got.map((x) => x.meta)));

/* ---------------------------------------------------------------- 7 */
head("7 · The Email pane does not see them");
const pane = await mailRoutes.adminMail.run({ body: { brief: true }, session: sS });
const list = await mailRoutes.adminMail.run({ body: {}, session: sS });
const log = await mailRoutes.adminMailLog.run({ body: {}, session: sS });
check("Email pane counts are all zero with six report alerts waiting", J(pane.counts) === J({ pending: 0, approved: 0, sending: 0, sent: 0, failed: 0, removed: 0 }) && pane.waiting === 0, J(pane));
check("the Email pane's list carries none of them", list.ok && list.emails.length === 0, J(list.emails));
const one = await mailRoutes.adminMail.run({ body: { id: aIssue.id }, session: sS });
check("…nor opens one by id", one.ok === false);
const rm = await mailRoutes.adminMailSet.run({ body: { to: "removed", ids: [aIssue.id] }, session: sS });
check("…nor removes one", rm.ok && rm.changed === 0 && (await sql`SELECT state FROM mail_outbox WHERE id = ${aIssue.id}`)[0].state === "approved", J(rm));

/* ---------------------------------------------------------------- 4 */
head("4 · Who may take them");
const claimedIds = (res) => (res.emails || []).map((e) => e.id);
const rptIds = new Set(got.map((x) => x.id));
let c = await door("check", { account: "someone@badgersupports.org", version: 2 });
check("check: due counts none of them for another account", c.ok && c.due === 0, J(c));
c = await door("claim", { account: "someone@badgersupports.org", version: 2, max: 10 });
check("claim: another account at version 2 takes none", c.ok && claimedIds(c).filter((i) => rptIds.has(i)).length === 0, J(c));
c = await door("claim", { account: VOL_SENDER, version: 1, max: 10 });
check("claim: directors@ at version 1 takes none", c.ok && claimedIds(c).length === 0, J(c));
await save({ on: false });
c = await door("check", { ...DIRECTORS });
const cl = await door("claim", { ...DIRECTORS, max: 10 });
check("switched off: directors@ at version 2 is told none are due and takes none", c.due === 0 && claimedIds(cl).length === 0, J([c, cl]));
await save({ on: true });
c = await door("check", { ...DIRECTORS });
check("switched on: directors@ at version 2 is told all six are due", c.due === 6, J(c));
const claim = await door("claim", { ...DIRECTORS, max: 10 });
check("…and takes all six, each from directors@, three to each address", claimedIds(claim).length === 6 && claim.emails.every((e) => e.from === VOL_SENDER) &&
  claim.emails.filter((e) => e.to === TO).length === 3 && claim.emails.filter((e) => e.to === DIR).length === 3, J(claim));
check("no claimed alert carries the open-count picture, and none has a send to count", claim.emails.every((e) => !e.html.includes("/o/") && !/width="1" height="1"/.test(e.html)) &&
  (await rows()).every((x) => x.send_id === null), J(claim.emails.map((e) => e.html.slice(-200))));

/* ---------------------------------------------------------------- 5 */
head("5 · A failure");
const [e1, e2, e3, ...eRest] = claim.emails || [];
/* The other three were sent an hour ago, so the one sent below is the last alert sent and none waits. */
if (eRest.length) await sql`UPDATE mail_outbox SET state = 'sent', sent_at = NOW() - INTERVAL '1 hour', lease = '' WHERE id = ANY(${eRest.map((e) => e.id)})`;
if (!check("six alerts were claimed, so the failures can be driven", !!(e1 && e2 && e3) && eRest.length === 3)) {
  /* nothing to drive: the failures above are the finding */
} else {
  await door("result", { ...DIRECTORS, id: e1.id, lease: e1.lease, outcome: "sent" });
  let f = await door("result", { ...DIRECTORS, id: e2.id, lease: e2.lease, outcome: "failed", error: "Service unavailable, try later" });
  let row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("a passing refusal goes back in the queue, a little later, as a hiring email does", f.ok && row2.state === "approved" && Date.parse(row2.send_after) > Date.now(), J(row2.state));
  await sql`UPDATE mail_outbox SET send_after = NOW() - INTERVAL '1 minute', tries = ${VOL_MAX_TRIES - 1} WHERE id = ${e2.id}`;
  const again = (await door("claim", { ...DIRECTORS, max: 10 })).emails.find((e) => e.id === e2.id);
  f = await door("result", { ...DIRECTORS, id: e2.id, lease: again.lease, outcome: "failed", error: "Service unavailable, try later" });
  row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("…until the last try, which stays failed", row2.state === "failed", J(row2.state));
  await door("result", { ...DIRECTORS, id: e3.id, lease: e3.lease, outcome: "failed", error: "Invalid recipient address" });
  check("a refusal about the address stays failed at once", (await sql`SELECT state FROM mail_outbox WHERE id = ${e3.id}`)[0].state === "failed");
  let view = await admin("adminReportAlerts");
  check("the screen shows the last alert sent, and both failures with their reasons",
    view.last && view.last.id === e1.id && view.failed.length === 2 && view.failed.every((x) => x.error) && view.waiting === 0, J(view));
  r = await admin("adminRetryReportAlert", { id: e2.id });
  row2 = (await sql`SELECT * FROM mail_outbox WHERE id = ${e2.id}`)[0];
  check("Try Again puts it back in the queue, due now, its tries counted afresh", r.ok && row2.state === "approved" && row2.tries === 0, J([r, row2.state]));
  r = await admin("adminRetryReportAlert", { id: e2.id });
  check("Try Again on one that is not failed is refused in words", !r.ok && r.error === "Unable to Try Again. That alert is no longer waiting to be tried again.", J(r));
  r = await admin("adminRetryReportAlert", { id: "m-000000000000" });
  check("…and on an id that is not an alert", !r.ok);
  const pane2 = await mailRoutes.adminMail.run({ body: { brief: true }, session: sS });
  const log2 = await mailRoutes.adminMailLog.run({ body: {}, session: sS });
  check("the Email pane's counts and log are unchanged by a sent and two failed alerts", J(pane2.counts) === J(pane.counts) && log2.total === log.total, J([pane2.counts, log2.total, log.total]));
}

/* ---------------------------------------------------------------- 3 */
head("3 · Once a day");
await sql`UPDATE mail_outbox SET state = 'removed' WHERE kind = 'rpt_alert' AND state = 'approved'`;
r = await save({ timing: "daily", hour: 8 });
check("saved as once a day at 8", r.ok && r.settings.timing === "daily" && r.settings.hour === 8, J(r));
const before = await count();
const NOON = Date.parse(volInstant("2026-11-09", "12:00")), DAWN = Date.parse(volInstant("2026-11-10", "06:00"));
await RA.queueReportAlert({ category: "issue", ref: 9001 }, NOON);
await RA.queueReportAlert({ category: "resource", ref: 9002, res: "x" }, NOON);
await RA.queueReportAlert({ category: "issue", ref: 9003 }, DAWN);
let day = await sql`SELECT * FROM mail_outbox WHERE dedupe_key = ${"rpt:day:2026-11-10:alerts-to@badgersupports.org"}`;
const dayDir = await sql`SELECT * FROM mail_outbox WHERE dedupe_key = ${"rpt:day:2026-11-10:" + DIR}`;
check("three reports after 8:00 on one day and before 8:00 the next make one email to each address, due at 8:00 Madison time the next day",
  (await count()) === before + 2 && day.length === 1 && dayDir.length === 1 && new Date(day[0].send_after).toISOString() === volInstant("2026-11-10", "08:00") &&
  new Date(dayDir[0].send_after).toISOString() === volInstant("2026-11-10", "08:00") && J(dayDir[0].meta.counts) === J({ issue: 2, resource: 1 }) &&
  dayDir[0].subject === day[0].subject, J([day, dayDir]));
check("…counted in place and drawn from the counts", J(day[0].meta.counts) === J({ issue: 2, resource: 1 }) &&
  day[0].subject === "Connect reports for Tuesday, November 10: 3 new" && day[0].body.includes("Issue reports: 2") && !day[0].body.includes("x\n"), J(day[0].subject));
await sql`UPDATE mail_outbox SET state = 'sending' WHERE id = ${day[0].id}`;
const frozen = (await sql`SELECT subject, html, body, meta FROM mail_outbox WHERE id = ${day[0].id}`)[0];
await RA.queueReportAlert({ category: "issue", ref: 9004 }, DAWN);
const after = (await sql`SELECT subject, html, body, meta FROM mail_outbox WHERE id = ${day[0].id}`)[0];
const nextDay = await sql`SELECT * FROM mail_outbox WHERE dedupe_key = ${"rpt:day:2026-11-11:alerts-to@badgersupports.org"}`;
check("once the sender has taken it, it is never changed, and the next report goes into the next day's", J(frozen) === J(after) &&
  nextDay.length === 1 && J(nextDay[0].meta.counts) === J({ issue: 1 }), J([after.meta, nextDay.length]));
await save({ categories: { resource: false, website: true, issue: true } });
const n0 = await count();
await RA.queueReportAlert({ category: "resource", ref: 9005 }, DAWN);
check("once a day with a kind unticked queues nothing for it", (await count()) === n0 &&
  J((await sql`SELECT meta FROM mail_outbox WHERE id = ${nextDay[0].id}`)[0].meta.counts) === J({ issue: 1 }));
await save({ on: false });
await RA.queueReportAlert({ category: "issue", ref: 9006 }, DAWN);
check("once a day switched off queues nothing", (await count()) === n0 &&
  J((await sql`SELECT meta FROM mail_outbox WHERE id = ${nextDay[0].id}`)[0].meta.counts) === J({ issue: 1 }));
check("a failure to queue is caught and the report stands", (await RA.queueReportAlert(null)).queued === 0);

/* ---------------------------------------------------------------- 8 */
head("8 · Settings refusals");
const cur = (await admin("adminReportAlerts")).settings;
const base = { expectedVersion: cur.version, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "now", hour: 8 };
const refusals = [
  [{ ...base, expectedVersion: cur.version + 3 }, "Unable to Save. Somebody changed the report alerts since you opened them. Reload and make your change again."],
  [{ ...base, on: "yes" }, "Unable to Save. Choose On or Off."],
  [{ ...base, recipient: "someone@gmail.com" }, "Unable to Save. Enter one badgersupports.org or wisc.edu email address."],
  [{ ...base, recipient: "rpt.one@badgersupports.org, rpt.two@badgersupports.org" }, "Unable to Save. Enter one badgersupports.org or wisc.edu email address."],
  [{ ...base, recipient: "" }, "Unable to Switch On. Enter the address the alerts go to."],
  [{ ...base, director: "someone@gmail.com" }, "Unable to Save. Enter one badgersupports.org or wisc.edu email address for the director."],
  [{ ...base, director: undefined }, "Unable to Save. Enter one badgersupports.org or wisc.edu email address for the director."],
  [{ ...base, director: "" }, "Unable to Switch On. Enter the director's address as well."],
  [{ ...base, director: " RPT.Fictional@badgersupports.org " }, "Unable to Save. Enter a different address for the director."],
  [{ ...base, categories: { resource: true, website: true } }, "Unable to Save. Tick or untick each kind of report."],
  [{ ...base, timing: "weekly" }, "Unable to Save. Choose At Once or Once a Day."],
  [{ ...base, timing: "daily", hour: 24 }, "Unable to Save. Choose an hour from 0 to 23."],
  [{ ...base, timing: "daily", hour: "8" }, "Unable to Save. Choose an hour from 0 to 23."],
];
for (const [b, want] of refusals) {
  const x = await admin("adminSaveReportAlerts", b);
  check(`refused: ${want}`, x.ok === false && x.error === want, J(x));
}
check("none of those refusals changed the settings", J((await admin("adminReportAlerts")).settings) === J(cur));
const off = await admin("adminSaveReportAlerts", { ...base, on: false, recipient: "", director: "" });
check("empty addresses are accepted while off", off.ok && off.settings.recipient === "" && off.settings.director === "" && off.settings.on === false, J(off));

/* ---------------------------------------------------------------- 9 */
head("9 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const cut = (a, b) => { const i = appSrc.indexOf(a), j = i === -1 ? -1 : appSrc.indexOf(b, i); return i === -1 || j === -1 ? "" : appSrc.slice(i, j); };
const helpers = cut("    /* ---------- REPORT ALERTS — the Mock's half of netlify/actions/reportalerts.mjs", "    /* ---------- REPORT ALERTS END");
const handlers = cut("      /* ------------------------------------------------- REPORT ALERTS (Mock half)\n", "      /* ------------------------------------------------- REPORT ALERTS (Mock half) END");
check("the Mock's helpers and handlers are found in app.js", helpers.includes("function mockQueueReportAlert") && handlers.includes('action === "adminSaveReportAlerts"'));
const oi = appSrc.indexOf("  function ovText(key) {"), oj = oi === -1 ? -1 : appSrc.indexOf("\n  }\n", oi);
const fe = oi === -1 ? -1 : appSrc.indexOf("  function fmt(key, tpl, vars) {", oi), fj = fe === -1 ? -1 : appSrc.indexOf("\n  }\n", fe);
const mockFmt = oi === -1 || oj === -1 || fj === -1 ? null : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fe, fj + 4) + "\nreturn fmt;")();
check("the Mock's fmt is found in app.js", typeof mockFmt === "function");
const NOW = Date.parse(volInstant("2026-11-12", "15:00"));
const SCRIPT = [
  ["adminReportAlerts", {}],
  ["adminSaveReportAlerts", { expectedVersion: 4, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "a@gmail.com", director: "rpt.director@badgersupports.org", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: " ", director: "rpt.director@badgersupports.org", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: 1, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: [], timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "hourly", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "daily", hour: 7.5 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: " Rpt.Fictional@BadgerSupports.ORG ", director: " RPT.Director@BadgerSupports.org ", categories: { resource: true, website: false, issue: true }, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.fictional@badgersupports.org", categories: ALL, timing: "now", hour: 8 }],
  ["adminSaveReportAlerts", { expectedVersion: 0, on: true, recipient: "rpt.fictional@badgersupports.org", director: "d@gmail.com", categories: ALL, timing: "now", hour: 8 }],
  ["__queue", { category: "issue", ref: 11 }],
  ["__queue", { category: "issue", ref: 11 }],
  ["__queue", { category: "website", ref: "W-2", detail: "new" }],
  ["__queue", { category: "resource", ref: 12, res: "R" }],
  ["adminReportAlerts", {}],
  ["adminSaveReportAlerts", { expectedVersion: 1, on: true, recipient: "rpt.fictional@badgersupports.org", director: "rpt.director@badgersupports.org", categories: ALL, timing: "daily", hour: 9 }],
  ["__queue", { category: "issue", ref: 13 }],
  ["__queue", { category: "website", ref: "W-3", detail: "problem" }],
  ["adminRetryReportAlert", { id: "m-0123456789ab" }],
  ["adminReportAlerts", {}],
];
/* Compared without the ids each half mints and the times each half stamps. */
const norm = (o) => JSON.stringify(o, (k, v) => (k === "updatedAt" && v ? "<when>" : k === "id" && typeof v === "string" && /^m-/.test(v) && v !== "m-0123456789ab" ? "<id>" : v));
const outboxOf = (list) => list.map((x) => ({ kind: x.kind, to: x.to_addr, state: x.state, subject: x.subject, key: x.dedupe_key,
  at: x.meta.timing === "daily" ? new Date(x.send_after).toISOString() : "at once", from: x.reply_to, by: x.username, counts: x.meta.counts || null }))
  .sort((a, b) => a.key.localeCompare(b.key));
async function runServer() {
  await sql`DELETE FROM mail_outbox`;
  await kvDel(RA.RPT_KEY);
  await kvDel("mail_transport");
  const out = [];
  for (const [a, p] of SCRIPT) {
    if (a === "__queue") out.push((await RA.queueReportAlert(p, NOW)).queued);
    else out.push(await admin(a, JSON.parse(JSON.stringify(p))));
  }
  return { replies: out, outbox: outboxOf(await rows()) };
}
function runMock(helperSrc, handlerSrc) {
  const fn = new Function("action", "p", "s", "rec", "u", "done", "put", "fmt", "shownName", "mockMailBox", "mockMailId",
    "VOL_SENDER", "VOL_FROM_NAME", "volInstant", "volLocal", "volAddDays", "MAIL_TZ",
    helperSrc + "\nif (action === \"__queue\") return mockQueueReportAlert(s, p, " + NOW + ");\n" + handlerSrc + "\nreturn null;");
  const s = { users: { [SU]: { name: "Sam Fictional", tier: "super", active: true } }, mailOutbox: [] };
  let seq = 0;
  const box = (st) => (st.mailOutbox = st.mailOutbox || []);
  const mint = () => "m-" + (++seq).toString(16).padStart(12, "0");
  const out = SCRIPT.map(([a, p]) => fn(a, JSON.parse(JSON.stringify(p)), s, { tier: "super", admin: true }, SU, (o) => o, () => {}, mockFmt,
    shownName, box, mint, VOL_SENDER, VOL_FROM_NAME, volInstant, volLocal, volAddDays, MAIL_TZ));
  return { replies: out, outbox: outboxOf(s.mailOutbox) };
}
const server = await runServer();
const mock = runMock(helpers, handlers);
SCRIPT.forEach(([a], i) => {
  check(`step ${i + 1} (${a}${server.replies[i] && server.replies[i].ok === false ? ", refused" : ""}): the Mock's reply is the server's`,
    norm(server.replies[i]) === norm(mock.replies[i]), `server ${norm(server.replies[i]).slice(0, 240)}\n         mock   ${norm(mock.replies[i]).slice(0, 240)}`);
});
check("the alerts each half queued are the same: kind, address, state, subject, key, time, sender, counts",
  norm(server.outbox) === norm(mock.outbox) && server.outbox.length === 6, server.outbox.map((x, i) => norm(x) === norm(mock.outbox[i]) ? "" : `server ${norm(x)}\n         mock   ${norm(mock.outbox[i])}`).filter(Boolean).join("\n         "));
check("the script exercised ten settings refusals, a Try Again refusal and two saves", server.replies.filter((x) => x && x.ok === false).length === 11 &&
  server.replies.filter((x, i) => SCRIPT[i][0] === "adminSaveReportAlerts" && x.ok).length === 2);
const broken = helpers.replace('if (b.on && !to) return { problem: "needRecipient" };', "");
const brokeMock = broken !== helpers ? runMock(broken, handlers) : null;
check("a Mock that lets alerts switch on with no address is caught by this comparison",
  !!brokeMock && SCRIPT.some((_, i) => norm(server.replies[i]) !== norm(brokeMock.replies[i])), broken === helpers ? "the planted break found nothing to replace" : "");
const broken2 = helpers.replace("if (!cat || !st.on || !st.categories[cat]", "if (!cat || !st.on");
const brokeMock2 = broken2 !== helpers ? runMock(broken2, handlers) : null;
check("a Mock that ignores an unticked kind is caught by this comparison",
  !!brokeMock2 && norm(server.outbox) !== norm(brokeMock2.outbox), broken2 === helpers ? "the planted break found nothing to replace" : "");
const broken3 = helpers.replace("[st.recipient, st.director].forEach", "[st.recipient].forEach");
const brokeMock3 = broken3 !== helpers ? runMock(broken3, handlers) : null;
check("a Mock that sends each alert to the recipient only is caught by this comparison",
  !!brokeMock3 && norm(server.outbox) !== norm(brokeMock3.outbox), broken3 === helpers ? "the planted break found nothing to replace" : "");

/* ---------------------------------------------------------------- 10 */
head("10 · Two recipients");
{
  await sql`UPDATE mail_outbox SET state = 'removed' WHERE kind = 'rpt_alert' AND state IN ('approved', 'failed', 'sending')`;
  const cur = (await admin("adminReportAlerts")).settings;
  const two = await admin("adminSaveReportAlerts", { on: true, recipient: TO, director: DIR, categories: ALL, timing: "now", hour: 8, expectedVersion: cur.version });
  check("saved, switched on, with the recipient and the director", two.ok && two.settings.recipient === TO && two.settings.director === DIR, J(two));
  check("the addresses an alert goes to are exactly the two", J(RA.rptAddresses(two.settings)) === J([TO, DIR]), J(RA.rptAddresses(two.settings)));
  const q = await RA.queueReportAlert({ category: "issue", ref: "two-1", res: "" });
  const sent = await sql`SELECT id, to_addr, subject FROM mail_outbox WHERE dedupe_key LIKE 'rpt:issue:two-1:%'`;
  check("at once: one report queues one alert to each of the two addresses, and fails if only one is sent",
    q.queued === 2 && sent.length === 2 && toBoth(sent) && sent[0].subject === sent[1].subject, J({ q, sent }));
  const cl = await door("claim", { ...DIRECTORS, max: 10 });
  const ids = new Set(sent.map((x) => x.id));
  const handed = (cl.emails || []).filter((e) => ids.has(e.id));
  check("…and the sender is handed both, one to each address", handed.length === 2 && toBoth(handed.map((e) => ({ to_addr: e.to }))), J(cl.emails));
  const cur2 = (await admin("adminReportAlerts")).settings;
  await admin("adminSaveReportAlerts", { on: true, recipient: TO, director: DIR, categories: ALL, timing: "daily", hour: 8, expectedVersion: cur2.version });
  const LATE = Date.parse(volInstant("2026-11-20", "12:00"));
  const qd = await RA.queueReportAlert({ category: "website", ref: "two-2", detail: "new" }, LATE);
  const days = await sql`SELECT to_addr, meta FROM mail_outbox WHERE dedupe_key LIKE 'rpt:day:2026-11-21:%'`;
  check("once a day: one report is counted into each address's own daily email, and fails if only one is",
    qd.queued === 2 && days.length === 2 && toBoth(days) && days.every((x) => J(x.meta.counts) === J({ website: 1 })), J({ qd, days }));
}

/* ---------------------------------------------------------------- 11 */
head("11 · When the saver's account goes");
{
  const SU2 = "rpt-super-two@example.org", SAVER = "rpt-saver@example.org";
  for (const [u, n] of [[SU2, "Second Fictional"], [SAVER, "Saver Fictional"]]) {
    await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, 'super', TRUE, FALSE) ON CONFLICT (username) DO NOTHING`;
  }
  await sql`UPDATE mail_outbox SET state = 'removed' WHERE kind = 'rpt_alert' AND state IN ('approved', 'failed', 'sending')`;
  const cur = (await admin("adminReportAlerts")).settings;
  const saved = await RA.reportAlertRoutes.adminSaveReportAlerts.run({ body: { action: "adminSaveReportAlerts", on: true, recipient: cur.recipient,
    director: cur.director, categories: ALL, timing: "now", hour: cur.hour, expectedVersion: cur.version }, session: { u: SAVER, t: "super", a: true } });
  check("a second super admin saves the settings, switched on, at once", saved.ok === true, J(saved));
  await RA.queueReportAlert({ category: "issue", ref: "saver-1", res: "" });
  const mine = (await sql`SELECT username FROM mail_outbox WHERE dedupe_key LIKE 'rpt:issue:saver-1:%'`)[0] || {};
  check("an alert is filed under the saver while they are active", mine.username === SAVER, J(mine));
  await sql`UPDATE people SET active = FALSE WHERE username = ${SAVER}`;
  await RA.queueReportAlert({ category: "issue", ref: "saver-2", res: "" });
  const next = (await sql`SELECT username FROM mail_outbox WHERE dedupe_key LIKE 'rpt:issue:saver-2:%'`)[0] || {};
  check("with the saver switched off, a new alert is filed under the first active super admin by address", [SU, SU2].sort()[0] === next.username, J(next));
  const chk = await door("check", { ...DIRECTORS });
  const cl = await door("claim", { ...DIRECTORS, max: 10 });
  const ids = (cl.emails || []).map((e) => e.id);
  const both = await sql`SELECT id, username FROM mail_outbox WHERE dedupe_key LIKE 'rpt:issue:saver-1:%' OR dedupe_key LIKE 'rpt:issue:saver-2:%' ORDER BY dedupe_key`;
  check("the alerts filed under the switched-off saver are moved to an active owner and handed out, with the new ones",
    both.length === 4 && both.every((r) => ids.includes(r.id)) && both.every((r) => r.username !== SAVER), J({ ids, both }));
  check("the check counted what the claim then handed out", chk.ok && chk.due >= 4 && ids.length >= 4, J({ due: chk.due, n: ids.length }));
  await sql`DELETE FROM people WHERE username = ${SAVER}`;
  await RA.queueReportAlert({ category: "issue", ref: "saver-3", res: "" });
  const after = (await sql`SELECT username FROM mail_outbox WHERE dedupe_key LIKE 'rpt:issue:saver-3:%'`)[0] || {};
  check("with the saver's account removed altogether, a report still queues its alert", !!after.username && after.username !== SAVER, J(after));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
