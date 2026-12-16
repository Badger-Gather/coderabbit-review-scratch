/* ops/suite_emailcheck.mjs — THE EMAIL LIST CHECK (ENG-EMAIL-CHECK), BOTH HALVES.
 *
 * What is proved here, every person fictional:
 *   1 · THE GATE, ON THE SERVER. Through the real router: the Engagement team (by assigned
 *       area, and by an exact Directorate cell with no area set), a director by role in
 *       another directorate, a coordinator, a SPILL coordinator, a SPILL director and a
 *       tier director are answered; a plain facilitator, a plain staff member, a volunteer,
 *       an advisor and a SPILL supporter are refused with the tool's own sentence and are
 *       sent no population and nobody's address. Signed out, the router's own answer.
 *   2 · THE POPULATIONS, ON THE SERVER. Each population's count and membership against a
 *       cast whose expected membership is written out below by hand — including who is in
 *       none of them: an inactive account, a test account and a supporter Badger SPILL has
 *       not activated.
 *   3 · THE TWO HALVES AGREE. The client rule cut out of repo/assets/js/app.js (the
 *       EMAILCHECK section) answers the gate and every population for the same cast exactly
 *       as the server does, and the Director test in it agrees with the server's levelOf().
 *   4 · THE READER (client). Header variants, tabs against commas, a headerless sheet, a
 *       sheet whose address column has no header, duplicates in another case, rows that are
 *       not addresses counted as skipped, and a quotation mark left open making the whole
 *       file unreadable rather than half-read.
 *   5 · THE DIFFERENCE (client). Who is missing, in the population's order, matching
 *       addresses without regard to case.
 *   6 · THE MOCK. The Mock's emailCheck, cut from app.js and run beside the server over
 *       the same cast: the same refusals in the same words, the same counts, the same
 *       people, the same shapes.
 *
 *   node ops/suite_emailcheck.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory
 * Postgres (BSI_LOCAL_DB); no network.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_emailcheck: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_emailcheck"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nThe Email List Check: the gate, the populations, the reader, the difference — both halves, in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { AREAS } = await imp("netlify/lib/store.mjs");
const { levelOf } = await imp("netlify/actions/training.mjs");
const { emailCheckAllowed, EMAILCHECK_POPULATIONS } = await imp("netlify/actions/emailcheck.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default;

/* ---------------------------------------------------------------- the cast
   Expected membership is written out by hand under the cast, not derived from the code
   under test: a population that quietly gained or lost a person fails against a list a
   reader can check against the profiles above it. */
const CAST = [
  ["eng@example.org",       "Emma Engagement",  "member",   true,  { memberType: "Staff", area: "engagement", directorate: "Engagement" }],
  ["engword@example.org",   "Erin Engagement",  "member",   true,  { memberType: "Staff", directorate: "Engagement" }],
  ["dirprog@example.org",   "Dana Director",    "member",   true,  { memberType: "Staff", area: "programs", roleLevel: "Director", internalTitle: "Director of Programs" }],
  ["coordbiz@example.org",  "Cory Coordinator", "member",   true,  { memberType: "Staff", area: "business", roleLevel: "Coordinator" }],
  ["spillresp@example.org", "Rae Response",     "member",   true,  { memberType: "Staff", area: "wellness", spillRole: "SPILL Response Coordinator" }],
  ["spilldir@example.org",  "Sid Spilldir",     "member",   true,  { memberType: "Staff", area: "spill", directorate: "Badger SPILL", spillRole: "Associate Director of Badger SPILL" }],
  ["tierdir@example.org",   "Tess Tierdir",     "director", true,  { memberType: "Staff", area: "executive" }],
  ["plainfac@example.org",  "Faye Facilitator", "member",   true,  { memberType: "Staff", area: "programs", roleLevel: "Peer Facilitator", peerFacilitator: "Yes" }],
  ["staffwell@example.org", "Wanda Wellness",   "member",   true,  { memberType: "Staff", area: "wellness" }],
  ["volone@example.org",    "Vic Volunteer",    "member",   true,  { memberType: "Volunteer", roleLevel: "Volunteer" }],
  ["advisor@example.org",   "Ada Advisor",      "member",   true,  { memberType: "Advisor", roleLevel: "Advisor" }],
  ["spillsup@example.org",  "Sue Supporter",    "member",   true,  { memberType: "Staff", area: "wellness", spillRole: "SPILL Student Supporter" }],
  ["testacct@example.org",  "Tom Test",         "member",   true,  { memberType: "Staff", area: "engagement", test: true }],
  ["unlisted@example.org",  "Uma Unlisted",     "member",   true,  { memberType: "Staff", spillRole: "SPILL Student Supporter", spillUnlisted: true }],
  ["inactive@example.org",  "Ian Inactive",     "member",   false, { memberType: "Staff", area: "engagement" }],
];
const EXPECTED = {
  "staff":         ["eng@example.org", "engword@example.org", "dirprog@example.org", "coordbiz@example.org", "spillresp@example.org", "spilldir@example.org", "tierdir@example.org", "plainfac@example.org", "staffwell@example.org", "spillsup@example.org"],
  "volunteers":    ["volone@example.org"],
  "spill":         ["spillresp@example.org", "spilldir@example.org", "spillsup@example.org"],
  "everyone":      ["eng@example.org", "engword@example.org", "dirprog@example.org", "coordbiz@example.org", "spillresp@example.org", "spilldir@example.org", "tierdir@example.org", "plainfac@example.org", "staffwell@example.org", "volone@example.org", "advisor@example.org", "spillsup@example.org"],
  "advisors":      ["advisor@example.org"],
  "directors":     ["dirprog@example.org"],
  "coordinators":  ["coordbiz@example.org", "spillresp@example.org"],
  "facilitators":  ["plainfac@example.org"],
  "area:engagement": ["eng@example.org", "engword@example.org"],
  "area:programs":   ["dirprog@example.org", "plainfac@example.org"],
  "area:wellness":   ["spillresp@example.org", "staffwell@example.org", "spillsup@example.org"],
  "area:business":   ["coordbiz@example.org"],
  "area:spill":      ["spilldir@example.org"],
  "area:executive":  ["tierdir@example.org"],
};
const ALLOWED = ["eng@example.org", "engword@example.org", "dirprog@example.org", "coordbiz@example.org", "spillresp@example.org", "spilldir@example.org", "tierdir@example.org"];
const REFUSED = ["plainfac@example.org", "staffwell@example.org", "volone@example.org", "advisor@example.org", "spillsup@example.org"];
const NOT_ALLOWED = "This tool is for the Engagement team, directors and coordinators.";
const NO_POPULATION = "Unable to Check. That group is not one this tool knows.";

for (const [u, name, tier, active, profile] of CAST)
  await sql`INSERT INTO people (username, name, tier, active, must_change, profile) VALUES (${u}, ${name}, ${tier}, ${active}, FALSE, ${JSON.stringify(profile)}::jsonb)`;

async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _text: text }; } catch { return { ok: false, error: text, _text: text }; }
}
const cookies = {};
for (const [u, , tier, active] of CAST) {
  cookies[u] = `bsi_sess=${await createSession(u, tier)}`;
  if (!active) continue; /* an inactive account holds no session at all — proved below, not assumed */
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${u} agrees to the notice`, false, agreed._text);
}
const as = (u) => (action, body) => post(action, body, cookies[u]);

/* ---------------------------------------------------------------- 1 · the gate, on the server */
head("1 · Who may use it, through the router");
for (const u of ALLOWED) {
  const r = await as(u)("emailCheck", {});
  check(`${u} is answered, with the populations and no addresses`, r.ok === true && Array.isArray(r.populations) && !("people" in r), r._text.slice(0, 160));
}
for (const u of REFUSED) {
  const r = await as(u)("emailCheck", {});
  check(`${u} is refused in the tool's own words, and sent nothing`, r.ok === false && r.error === NOT_ALLOWED && !("populations" in r) && !("people" in r), r._text.slice(0, 160));
  const r2 = await as(u)("emailCheck", { population: "staff" });
  check(`${u} is refused for a named population too`, r2.ok === false && r2.error === NOT_ALLOWED && !("people" in r2), r2._text.slice(0, 160));
}
const anon = await post("emailCheck", {}, "");
check("signed out, the answer is the router's session answer, flagged", anon.ok === false && anon.auth === true, anon._text.slice(0, 160));
const inactive = await as("inactive@example.org")("emailCheck", {});
check("an inactive account reaches nothing either — its session is not live", inactive.ok === false && inactive.auth === true, inactive._text.slice(0, 160));

/* ---------------------------------------------------------------- 2 · the populations, on the server */
head("2 · The populations and their people");
const eng = as("eng@example.org");
const list = await eng("emailCheck", {});
const counts = {};
for (const p of list.populations || []) counts[p.id] = p.count;
check("the population list is the fourteen, in the pop-up's order",
  JSON.stringify((list.populations || []).map((p) => p.id)) ===
  JSON.stringify(["staff", "volunteers", "spill", "everyone", "advisors", "directors", "coordinators", "facilitators",
                  "area:engagement", "area:programs", "area:wellness", "area:business", "area:spill", "area:executive"]),
  JSON.stringify((list.populations || []).map((p) => p.id)));
check("the short list is the four, All Staff first",
  JSON.stringify((list.populations || []).filter((p) => p.short).map((p) => p.id)) === JSON.stringify(["staff", "volunteers", "spill", "everyone"]));
check("every count matches the hand-written membership",
  Object.keys(EXPECTED).every((id) => counts[id] === EXPECTED[id].length),
  JSON.stringify(counts));
check("the teams are labelled from the one AREAS table, and the kinds split groups from teams",
  (list.populations || []).filter((p) => p.kind === "team").every((p) => p.label === (AREAS.find((a) => `area:${a.id}` === p.id) || {}).title) &&
  (list.populations || []).filter((p) => p.kind !== "team").length === 8);
for (const id of Object.keys(EXPECTED)) {
  const r = await eng("emailCheck", { population: id });
  const got = (r.people || []).map((p) => p.email).sort();
  check(`${id}: exactly the expected people`, r.ok === true && JSON.stringify(got) === JSON.stringify(EXPECTED[id].slice().sort()),
    JSON.stringify(got));
  check(`${id}: each person is a name and an address and nothing else`,
    (r.people || []).every((p) => JSON.stringify(Object.keys(p).sort()) === JSON.stringify(["email", "name"])));
}
const nope = await eng("emailCheck", { population: "the-board" });
check("a population the tool does not know is refused in its own words", nope.ok === false && nope.error === NO_POPULATION, nope._text.slice(0, 160));

/* ---------------------------------------------------------------- 3 · the client rule, cut from app.js */
head("3 · The client half answers the same");
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
function cutFn(src, name) {
  const at = src.indexOf(`function ${name}(`);
  if (at === -1) return "";
  let depth = 0, i = src.indexOf("{", at);
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (!depth) return src.slice(at, i + 1); }
  }
  return "";
}
const A = appSrc.indexOf("/* EMAILCHECK-START */"), B = appSrc.indexOf("/* EMAILCHECK-END */");
check("the EMAILCHECK section is found in app.js", A !== -1 && B > A);
const idsLine = (appSrc.match(/var AREA_IDS = \[[^\]]*\];/) || [""])[0];
const titlesLine = (appSrc.match(/var AREA_TITLES = \[[^\]]*\];/) || [""])[0];
check("the client's area table matches the server's AREAS, id for id and title for title",
  idsLine === `var AREA_IDS = [${AREAS.map((a) => `"${a.id}"`).join(", ")}];` &&
  titlesLine === `var AREA_TITLES = [${AREAS.map((a) => `"${a.title}"`).join(", ")}];`,
  idsLine + " / " + titlesLine);
const client = new Function("AREA_IDS", "AREA_TITLES",
  appSrc.slice(A, B) +
  `\nreturn { emailCheckAllowed, emailCheckParse, emailCheckMissing, emailCheckIsDirector, EMAILCHECK_POPS, EMAILCHECK_TEMPLATE };`);
const C = client(AREAS.map((a) => a.id), AREAS.map((a) => a.title));
check("the template is the one Email header and nothing else", C.EMAILCHECK_TEMPLATE === "Email\n", JSON.stringify(C.EMAILCHECK_TEMPLATE));
let gateAgree = 0, popAgree = 0;
for (const [u, , tier, , profile] of CAST) {
  if (C.emailCheckAllowed(profile, tier) === emailCheckAllowed({ tier, profile })) gateAgree++;
  for (const pop of EMAILCHECK_POPULATIONS) {
    const twin = C.EMAILCHECK_POPS.find((p) => p.id === pop.id);
    if (twin && twin.has(profile) === pop.has({ username: u, profile })) popAgree++;
  }
}
check(`the gate agrees on all ${CAST.length} fictional people, both halves`, gateAgree === CAST.length, `${gateAgree}/${CAST.length}`);
check(`every population agrees on every fictional person, both halves`, popAgree === CAST.length * EMAILCHECK_POPULATIONS.length,
  `${popAgree}/${CAST.length * EMAILCHECK_POPULATIONS.length}`);
const DIRECTOR_CASES = [
  [{ memberType: "Staff", roleLevel: "Associate Director" }, true],
  [{ memberType: "Staff", roleLevel: "", internalTitle: "Executive Director" }, true],
  [{ memberType: "Volunteer", roleLevel: "Director" }, false],
  [{ memberType: "Advisor", internalTitle: "Executive Director" }, false],
  [{ memberType: "Staff", roleLevel: "Coordinator", internalTitle: "Executive Director" }, false],
  [{ memberType: "Staff", roleLevel: "Peer Facilitator" }, false],
  [{ memberType: "", roleLevel: "Director" }, true],
];
check("the Director test agrees with levelOf() on the cases where the two could part",
  DIRECTOR_CASES.every(([p, want]) => C.emailCheckIsDirector(p) === want && (levelOf(p) === "Director") === want),
  JSON.stringify(DIRECTOR_CASES.map(([p]) => [levelOf(p), C.emailCheckIsDirector(p)])));

/* ---------------------------------------------------------------- 4 · the reader */
head("4 · The reader, on the client's own parser");
const P = C.emailCheckParse;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let r = P("Email\nEmma@Example.org\n erin@example.org \nEMMA@example.org\n");
check("a CSV under its header: trimmed, lower-cased, the duplicate in another case dropped",
  same(r.emails, ["emma@example.org", "erin@example.org"]) && r.skipped === 0, JSON.stringify(r));
r = P("email address,Name\ncory@example.org,Cory\n");
check("the header is matched loosely and in any case, and the address column is the one read",
  same(r.emails, ["cory@example.org"]) && r.skipped === 0, JSON.stringify(r));
r = P("Wisc Email\nrae@example.org\n");
check("a Wisc Email header is an address column", same(r.emails, ["rae@example.org"]), JSON.stringify(r));
r = P("Email\tName\nsid@example.org\tSid\n");
check("a tab-separated sheet is read as tabs, because the tabs outnumber the commas",
  same(r.emails, ["sid@example.org"]), JSON.stringify(r));
r = P("tess@example.org\nfaye@example.org\n");
check("a headerless sheet is one column of addresses", same(r.emails, ["tess@example.org", "faye@example.org"]), JSON.stringify(r));
r = P("Wanda Wellness,wanda@example.org\nVic Volunteer,vic@example.org\n");
check("a headerless sheet of two columns is read down the column that holds addresses",
  same(r.emails, ["wanda@example.org", "vic@example.org"]), JSON.stringify(r));
r = P("Email\nnot-an-address\nada@example.org\n\n,ignored\n");
check("a row that is not an address is counted as skipped, and a blank row is not",
  same(r.emails, ["ada@example.org"]) && r.skipped === 1, JSON.stringify(r));
r = P('Email\n"uma@example.org\n');
check("a quotation mark left open makes the file unreadable, not half-read", r.error === "unreadable", JSON.stringify(r));
r = P("﻿Email\r\nsue@example.org\r\n");
check("a byte-order mark and Windows line endings read clean", same(r.emails, ["sue@example.org"]), JSON.stringify(r));
r = P("");
check("an empty file reads as no addresses", same(r.emails, []) && r.skipped === 0, JSON.stringify(r));

/* ---------------------------------------------------------------- 5 · the difference */
head("5 · Who is missing");
const people = [{ name: "Emma Engagement", email: "eng@example.org" }, { name: "Erin Engagement", email: "engword@example.org" }, { name: "Dana Director", email: "dirprog@example.org" }];
const missing = C.emailCheckMissing(people, ["ENG@example.org", "stranger@example.org"]);
check("the people not on the list, in the population's order, matched without regard to case",
  same(missing.map((p) => p.email), ["engword@example.org", "dirprog@example.org"]), JSON.stringify(missing));
check("everybody on the list means nobody is missing",
  C.emailCheckMissing(people, people.map((p) => p.email)).length === 0);

/* ---------------------------------------------------------------- 6 · the Mock */
head("6 · The Mock is the server");
const helpers = ["mockIsTest", "mockIsUnlisted", "nickParts", "shownName", "nameKey"].map((n) => cutFn(appSrc, n)).join("\n");
const areaTitleOf = appSrc.slice(appSrc.indexOf("var AREA_TITLE_OF = function"), appSrc.indexOf("};", appSrc.indexOf("var AREA_TITLE_OF = function")) + 2);
const mockAt = appSrc.indexOf('      if (action === "emailCheck") {');
let mockBlock = "";
if (mockAt !== -1) {
  let depth = 0, i = appSrc.indexOf("{", mockAt);
  for (; i < appSrc.length; i++) {
    if (appSrc[i] === "{") depth++;
    else if (appSrc[i] === "}") { depth--; if (!depth) { mockBlock = appSrc.slice(mockAt, i + 1); break; } }
  }
}
check("the Mock's emailCheck block and its helpers are found in app.js",
  !!mockBlock && helpers.length > 100 && areaTitleOf.startsWith("var AREA_TITLE_OF"), mockBlock.slice(0, 80));
const dispatch = new Function("fmt", "store", "put", "action", "p", "s", "rec", "u", "done",
  idsLine + "\n" + titlesLine + "\n" + areaTitleOf + "\n" + helpers + "\n" +
  appSrc.slice(A, B) + "\n" + mockBlock + "\nreturn done({ ok: false, error: 'not cut' });");
const mockState = { users: {} };
for (const [u, name, tier, active, profile] of CAST)
  mockState.users[u] = { name, tier, admin: tier !== "member", active, profile: JSON.parse(JSON.stringify(profile)) };
const fmt = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const mock = (u) => (action, p) => new Promise((resolve) => {
  const s = JSON.parse(JSON.stringify(mockState));
  dispatch(fmt, () => s, () => {}, action, p || {}, s, s.users[u], u, resolve);
});
const mRefused = await mock("plainfac@example.org")("emailCheck", {});
check("Mock: a plain facilitator is refused in the server's words", mRefused.ok === false && mRefused.error === NOT_ALLOWED, JSON.stringify(mRefused));
const mList = await mock("eng@example.org")("emailCheck", {});
check("Mock: the populations, their order and their counts are the server's",
  JSON.stringify((mList.populations || []).map((p) => [p.id, p.count])) === JSON.stringify((list.populations || []).map((p) => [p.id, p.count])) &&
  JSON.stringify((mList.populations || []).map((p) => p.label)) === JSON.stringify((list.populations || []).map((p) => p.label)),
  JSON.stringify(mList.populations || []).slice(0, 200));
const mStaff = await mock("coordbiz@example.org")("emailCheck", { population: "staff" });
const sStaff = await eng("emailCheck", { population: "staff" });
check("Mock: the staff population is the server's people, in the server's order",
  JSON.stringify(mStaff.people) === JSON.stringify(sStaff.people), JSON.stringify(mStaff).slice(0, 200));
const mNope = await mock("eng@example.org")("emailCheck", { population: "the-board" });
check("Mock: an unknown population is refused in the server's words", mNope.ok === false && mNope.error === NO_POPULATION, JSON.stringify(mNope));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(0);
