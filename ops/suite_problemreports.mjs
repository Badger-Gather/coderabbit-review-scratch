/* ops/suite_problemreports.mjs — PROBLEM REPORTS (14 November 2026; his direction of the same day: a problem
 * shown with a reference ID is reported automatically, recorded in Admin, and a burst emails once).
 *
 * What is proved here, each in a numbered section, every person fictional (example.org cannot receive email):
 *   1 · AN INDUCED ERROR, THROUGH THE REAL ROUTER, IS RECORDED EXACTLY ONCE, under the very reference the
 *       reply carried; a second failure is a second record with its own reference.
 *   2 · THE CRASH SCREEN'S OWN REPORT: a reference the server already holds adds no second row; a new one is
 *       recorded as a browser report, under the signed-in member when there is a session, anonymous without.
 *   3 · THE ADMIN VIEW lists the reports with their references and counts them; a member is refused it
 *       through the real router (the pane is a super admin's).
 *   4 · THE SETTINGS: refusals in words and in the server's order; a stale save refused; the addresses in
 *       force fall back to the Report Alerts routing when this card's are blank.
 *   5 · A BURST SENDS ONE EMAIL: nothing below the threshold, exactly one per address at it, and no second
 *       one while the burst continues inside the window; switched off, nothing queues and nothing is claimed.
 *   6 · THE SENDER AND THE HOLD: the burst email is claimed only for a sender running as directors@, from
 *       directors@; while the Sending Hold stands, a claim is handed nothing.
 *   7 · THE MOCK IS THE SERVER: one script through both halves gives the same replies.
 *
 *   node ops/suite_problemreports.mjs
 * Prints "N passed, M failed" — the stdout is the result. Runs entirely in this process on an in-memory
 * Postgres (BSI_LOCAL_DB); it opens no network connection and sends nothing.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.DEPLOY_ID;
process.env.MAIL_TRANSPORT_KEY = "suite-prob-in-process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_problemreports: REFUSED — it takes no arguments"); process.exit(0); }
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const J = (v) => String(JSON.stringify(v)).slice(0, 300);
console.log(`\nProblem reports — in-process, no network\n${"=".repeat(70)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvSet, kvDel, shownName } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const PB = await imp("netlify/actions/problems.mjs");
const { mailRoutes } = await imp("netlify/actions/mail.mjs");
const { VOL_SENDER, VOL_FROM_NAME } = await imp("netlify/lib/volcore.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

const SU = "prob-super@example.org", M = "prob-member@example.org";
for (const [u, n, t] of [[SU, "Sam Fictional", "super"], [M, "Mel Fictional", "member"]]) {
  await sql`INSERT INTO people (username, name, tier, active, must_change) VALUES (${u}, ${n}, ${t}, TRUE, FALSE)`;
}
const sS = { u: SU, t: "super", a: true }, sM = { u: M, t: "member", a: false };
const admin = (a, body = {}, session = sS) => PB.problemRoutes[a].run({ body: { action: a, ...body }, session });
const probRows = () => sql`SELECT * FROM problem_reports ORDER BY created_at, id`;
const mailRows = () => sql`SELECT * FROM mail_outbox WHERE kind = 'prob_alert' ORDER BY created_at, id`;
const wipe = async () => { await sql`DELETE FROM problem_reports`; await sql`DELETE FROM mail_outbox`; await kvDel(PB.PROB_KEY); await kvDel("report_alerts"); await kvDel("mail_hold"); await kvDel("mail_transport"); };
async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  let parsed = {}; try { parsed = JSON.parse(text); } catch { parsed = { ok: false, error: text }; }
  return { ...parsed, _rid: res.headers.get("x-request-id") || "" };
}
const cookieFor = async (u) => "bsi_sess=" + (await createSession(u, u === SU ? "super" : "member"));

/* ---------------------------------------------------------------- 1 */
head("1 · An induced error is recorded exactly once, under its own reference");
await wipe();
/* A route that only this suite has: the failure is induced, the router, the reference and the recording are
   the site's own. */
api.ROUTES.__probBoom = { tier: "public", run() { throw new Error("suite-induced failure"); } };
const b1 = await post("__probBoom");
let rows = await probRows();
check("the reply is the failure reply, carrying a reference",
  b1.ok === false && b1.failed === true && /^[0-9a-f]{6}$/.test(b1._rid), J(b1));
check("exactly one problem is recorded, with that reference, from the server, naming the action",
  rows.length === 1 && rows[0].ref === b1._rid && rows[0].source === "server" && rows[0].action === "__probBoom" &&
  rows[0].detail.includes("suite-induced failure"), J(rows));
const b2 = await post("__probBoom");
rows = await probRows();
check("a second failure is a second record, with its own reference",
  rows.length === 2 && b2._rid !== b1._rid && rows.some((r) => r.ref === b2._rid), J(rows.map((r) => r.ref)));
delete api.ROUTES.__probBoom;

/* ---------------------------------------------------------------- 2 */
head("2 · The crash screen's own report");
const dup = await post("reportProblem", { ref: b1._rid, message: "the same crash, reported by the screen", page: "#/admin" });
rows = await probRows();
check("a reference the server already holds adds no second row", dup.ok && dup.recorded === false && rows.length === 2, J(dup));
const anon = await post("reportProblem", { ref: "c0ffee", message: "paint failed", page: "#/signin" });
rows = await probRows();
const crow = rows.find((r) => r.ref === "c0ffee");
check("a new reference is recorded as a browser report, anonymous, with its page and words",
  anon.ok && anon.recorded === true && !!crow && crow.source === "client" && crow.username === "" &&
  crow.page === "#/signin" && crow.detail === "paint failed", J(crow));
const signed = await post("reportProblem", { ref: "beef42", message: "render failed", page: "#/home" }, await cookieFor(M));
rows = await probRows();
const srow = rows.find((r) => r.ref === "beef42");
check("signed in, the report names the member — read from the session, not the body",
  signed.ok && signed.recorded === true && !!srow && srow.username === M, J(srow));
const again = await post("reportProblem", { ref: "beef42", message: "render failed", page: "#/home" }, await cookieFor(M));
rows = await probRows();
check("the same browser report twice is still one row", again.ok && again.recorded === false && rows.filter((r) => r.ref === "beef42").length === 1);
const junk = await post("reportProblem", { ref: "not-a-ref", message: "x", page: "#/" });
check("a reference that is not a reference records nothing, and is still answered",
  junk.ok && junk.recorded === false && (await probRows()).length === rows.length, J(junk));

/* ---------------------------------------------------------------- 3 */
head("3 · The Admin view");
const view = await admin("adminProblems");
check("the view lists the recorded problems with references, people and counts",
  view.ok && view.reports.length === 4 && view.reports.every((r) => /^[0-9a-f]{6}$/.test(r.ref)) &&
  view.counts.total === 4 && view.counts.hour === 4 &&
  view.reports.find((r) => r.ref === "beef42").name === shownName("Mel Fictional") &&
  view.reports.find((r) => r.ref === b1._rid).action === "__probBoom", J(view.counts));
check("the settings stand as built: on, 10 problems, 60 minutes, the Report Alerts address in force",
  view.settings.on === true && view.settings.threshold === 10 && view.settings.windowMin === 60 &&
  J(view.addresses) === J(["nicholas@badgersupports.org", "directors@badgersupports.org"]), J(view.settings) + " " + J(view.addresses));
const refused = await post("adminProblems", {}, await cookieFor(M));
check("a member is refused the view through the real router", refused.ok === false && !refused.reports, J(refused));

/* ---------------------------------------------------------------- 4 */
head("4 · The settings");
let r = await admin("adminSaveProblems", { expectedVersion: 0, on: true, threshold: 1, windowMin: 60, recipient: "", director: "" });
check("a threshold below the floor is refused in words", !r.ok && /whole number of problems from 2 to 500/.test(r.error), J(r));
r = await admin("adminSaveProblems", { expectedVersion: 0, on: true, threshold: 10, windowMin: 60, recipient: "not-an-address", director: "" });
check("a bad address is refused in words", !r.ok && /email address/.test(r.error), J(r));
r = await admin("adminSaveProblems", { expectedVersion: 0, on: true, threshold: 10, windowMin: 60, recipient: "same@badgersupports.org", director: "same@badgersupports.org" });
check("the same address twice is refused in words", !r.ok && /different address/.test(r.error), J(r));
const TO = "alerts-to@badgersupports.org", DIR = "alerts-director@badgersupports.org";
r = await admin("adminSaveProblems", { expectedVersion: 0, on: true, threshold: 3, windowMin: 60, recipient: TO, director: DIR });
check("a good save lands, and the addresses in force are its own two",
  r.ok && r.settings.threshold === 3 && J(r.addresses) === J([TO, DIR]), J(r));
r = await admin("adminSaveProblems", { expectedVersion: 0, on: true, threshold: 3, windowMin: 60, recipient: TO, director: DIR });
check("a save against a stale version is refused", !r.ok && /changed the problem alerts/.test(r.error), J(r));

/* ---------------------------------------------------------------- 5 */
head("5 · A burst sends one email");
await sql`DELETE FROM problem_reports`; await sql`DELETE FROM mail_outbox`;
const ref = (i) => "aa" + String(i).padStart(4, "0");
await PB.recordProblem({ ref: ref(1), source: "server", username: M, action: "saveThing", detail: "boom 1" });
await PB.recordProblem({ ref: ref(2), source: "server", username: "", action: "loadThing", detail: "boom 2" });
check("below the threshold, no email is queued", (await mailRows()).length === 0);
await PB.recordProblem({ ref: ref(3), source: "server", username: M, action: "saveThing", detail: "boom 3" });
let box = await mailRows();
check("at the threshold, exactly one email per address, approved, from directors@, naming the count and the newest reference",
  box.length === 2 && box.every((x) => x.state === "approved" && x.reply_to === VOL_SENDER && x.from_name === VOL_FROM_NAME &&
  x.username === SU && x.subject === "Connect problems: 3 in the last 60 minutes" && x.body.includes("Most recent reference: " + ref(3))),
  J(box.map((x) => [x.to_addr, x.subject])));
for (let i = 4; i <= 7; i++) await PB.recordProblem({ ref: ref(i), source: "server", username: M, action: "saveThing", detail: "boom " + i });
box = await mailRows();
check("the burst continuing inside the window queues no second email", box.length === 2, J(box.length));
const off = await admin("adminSaveProblems", { expectedVersion: 1, on: false, threshold: 3, windowMin: 60, recipient: TO, director: DIR });
await sql`DELETE FROM mail_outbox`;
for (let i = 8; i <= 11; i++) await PB.recordProblem({ ref: ref(i), source: "server", username: M, action: "saveThing", detail: "boom " + i });
check("switched off, a fresh burst queues nothing and the claim list is empty",
  off.ok && (await mailRows()).length === 0 && (await PB.probClaimable(10)).length === 0);
await admin("adminSaveProblems", { expectedVersion: 2, on: true, threshold: 3, windowMin: 60, recipient: TO, director: DIR });

/* ---------------------------------------------------------------- 6 */
head("6 · The sender and the hold");
await sql`DELETE FROM problem_reports`; await sql`DELETE FROM mail_outbox`;
for (let i = 1; i <= 3; i++) await PB.recordProblem({ ref: ref(i), source: "server", username: M, action: "saveThing", detail: "boom " + i });
box = await mailRows();
check("a fresh burst has queued its two emails again", box.length === 2, J(box.length));
const door = (op, extra = {}) => mailRoutes.mailTransport.run({ body: { key: process.env.MAIL_TRANSPORT_KEY, op, ...extra }, session: null });
let claim = await door("claim", { account: "someone@badgersupports.org", version: 2, max: 10 });
check("a sender that is not directors@ is handed none of them", !claim.emails.some((e) => box.some((b) => b.id === e.id)), J(claim.emails.length));
await kvSet("mail_hold", { on: true });
claim = await door("claim", { account: VOL_SENDER, version: 2, max: 10 });
check("while the Sending Hold stands, the claim is handed nothing", claim.held === true && claim.emails.length === 0, J(claim));
await kvDel("mail_hold");
claim = await door("claim", { account: VOL_SENDER, version: 2, max: 10 });
const got = claim.emails.filter((e) => box.some((b) => b.id === e.id));
check("the directors@ sender takes both, each from directors@",
  got.length === 2 && got.every((e) => e.from === VOL_SENDER), J(got.map((e) => [e.to, e.from])));
const chk = await door("check", { account: VOL_SENDER, version: 2 });
check("the sender's due count is back to nothing once they are taken", chk.ok && chk.due === 0, J(chk));

/* ---------------------------------------------------------------- 7 */
head("7 · The Mock is the server");
const appSrc = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf8");
const cut = (from, to) => { const i = appSrc.indexOf(from), j = appSrc.indexOf(to, i); return i === -1 || j === -1 ? "" : appSrc.slice(i, j + to.length); };
const rptHelpers = cut("    /* ---------- REPORT ALERTS — the Mock's half of netlify/actions/reportalerts.mjs", "    /* ---------- REPORT ALERTS END ---------- */");
const probHelpers = cut("    /* ---------- PROBLEM REPORTS — the Mock's half of netlify/actions/problems.mjs", "    /* ---------- PROBLEM REPORTS END ---------- */");
const probHandlers = cut("      /* ------------------------------------------------- PROBLEM REPORTS (Mock half)\n", "      /* ------------------------------------------------- PROBLEM REPORTS (Mock half) END */");
check("the Mock's problem helpers and handlers are found in app.js",
  probHelpers.includes("function mockQueueProblemAlert") && probHandlers.includes('action === "adminSaveProblems"') && rptHelpers.includes("function rptViewM"));
const oi = appSrc.indexOf("function ovText("), oj = appSrc.indexOf("\n  }", oi);
const fi = appSrc.indexOf("function fmt("), fj = appSrc.indexOf("\n  }", fi);
const mockFmt = oi === -1 || oj === -1 || fi === -1 || fj === -1 ? null : new Function(appSrc.slice(oi, oj + 4) + "\n" + appSrc.slice(fi, fj + 4) + "\nreturn fmt;")();
check("the Mock's fmt is found in app.js", typeof mockFmt === "function");
const NOW = Date.now();
const SCRIPT = [
  ["adminProblems", {}],
  ["adminSaveProblems", { expectedVersion: 0, on: true, threshold: 1, windowMin: 60, recipient: "", director: "" }],
  ["adminSaveProblems", { expectedVersion: 0, on: true, threshold: 3, windowMin: 60, recipient: TO, director: DIR }],
  ["__record", { ref: "dd0001", source: "server", username: M, action: "saveThing", page: "", detail: "boom 1" }],
  ["__record", { ref: "dd0002", source: "server", username: M, action: "saveThing", page: "", detail: "boom 2" }],
  ["__record", { ref: "dd0003", source: "server", username: "", action: "loadThing", page: "", detail: "boom 3" }],
  ["adminProblems", {}],
];
const norm = (o) => JSON.stringify(o, (k, v) => (k === "updatedAt" && v ? "<when>" : k === "at" && v ? "<when>" :
  k === "id" && typeof v === "string" && /^[mp]-/.test(v) ? "<id>" : v));
async function runServer() {
  await wipe();
  const out = [];
  for (const [a, p] of SCRIPT) {
    if (a === "__record") out.push(await PB.recordProblem(JSON.parse(JSON.stringify(p)), NOW));
    else out.push(await admin(a, JSON.parse(JSON.stringify(p))));
  }
  const box2 = (await mailRows()).map((x) => ({ kind: x.kind, to: x.to_addr, state: x.state, subject: x.subject, key: x.dedupe_key, from: x.reply_to, by: x.username }))
    .sort((a, b) => a.key.localeCompare(b.key));
  return { replies: out, outbox: box2, reports: (await probRows()).map((x) => ({ ref: x.ref, source: x.source, username: x.username, action: x.action, detail: x.detail })) };
}
function runMock() {
  const fn = new Function("action", "p", "s", "rec", "u", "done", "put", "fmt", "shownName", "mockMailBox", "mockMailId",
    "VOL_SENDER", "VOL_FROM_NAME",
    rptHelpers + "\n" + probHelpers +
    "\nif (action === \"__record\") return mockRecordProblem(s, p, " + NOW + ");\n" + probHandlers + "\nreturn null;");
  const s = { users: { [SU]: { name: "Sam Fictional", tier: "super", active: true }, [M]: { name: "Mel Fictional", tier: "member", active: true } }, mailOutbox: [] };
  let seq = 0;
  const boxFn = (st) => (st.mailOutbox = st.mailOutbox || []);
  const mint = () => "m-" + (++seq).toString(16).padStart(12, "0");
  const out = SCRIPT.map(([a, p]) => fn(a, JSON.parse(JSON.stringify(p)), s, { tier: "super", admin: true }, SU, (o) => o, () => {}, mockFmt,
    shownName, boxFn, mint, VOL_SENDER, VOL_FROM_NAME));
  const box2 = s.mailOutbox.map((x) => ({ kind: x.kind, to: x.to_addr, state: x.state, subject: x.subject, key: x.dedupe_key, from: x.reply_to, by: x.username }))
    .sort((a, b) => a.key.localeCompare(b.key));
  return { replies: out, outbox: box2, reports: (s.problemRows || []).map((x) => ({ ref: x.ref, source: x.source, username: x.username, action: x.action, detail: x.detail })) };
}
const serverRun = await runServer();
const mockRun = runMock();
/* The newest-first list's order inside one stamped second is each half's own; the rows compared are the same. */
const normReply = (o) => { const c = JSON.parse(JSON.stringify(o || {})); if (Array.isArray(c.reports)) c.reports.sort((a, b) => a.ref.localeCompare(b.ref)); return norm(c); };
SCRIPT.forEach(([a], i) => {
  check(`step ${i + 1} (${a}): the Mock's reply is the server's`,
    normReply(serverRun.replies[i]) === normReply(mockRun.replies[i]),
    `server ${normReply(serverRun.replies[i]).slice(0, 1600)}\n         mock   ${normReply(mockRun.replies[i]).slice(0, 1600)}`);
});
check("both halves recorded the same three problems", norm(serverRun.reports) === norm(mockRun.reports),
  `server ${norm(serverRun.reports)}\n         mock   ${norm(mockRun.reports)}`);
check("both halves queued the same burst email, one per address", norm(serverRun.outbox) === norm(mockRun.outbox) && serverRun.outbox.length === 2,
  `server ${norm(serverRun.outbox)}\n         mock   ${norm(mockRun.outbox)}`);

console.log(`\n${"=".repeat(70)}\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
