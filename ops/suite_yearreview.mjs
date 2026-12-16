/* ops/suite_yearreview.mjs — START OF YEAR, THE C-9 PASS: THE ACCESS REVIEW AND THE UNDO RECORD.
 *
 * The guided pass's fourth part (audit proposal C-9, approved 13 November 2026): a five-item
 * access review a super admin ticks and signs off, read live off the roster and the code, and
 * the record of the last apply that the screen's undo offers. This suite drives the real
 * handlers through the function's entry point as fictional signed-in callers and proves:
 *   · tiers — the two new actions are super-only, as yearSetup itself is; a director, a member
 *     and a signed-out caller are refused, and nothing is stored for them;
 *   · the read — the five items arrive in the decision's order; super admins are counted
 *     ACTIVE with the inactive ones listed beside the count; grant holders are listed with
 *     the catalogue's own labels, member or director, stepped down or not; SPILL Admin
 *     holders mirror the cap's own counting, with the limit beside them; the Concerns holder
 *     is the address the code names, with no name invented for it; the ownership item
 *     carries nobody;
 *   · the ticks — each item ticks and unticks with who and when; an item that is not one of
 *     the five is refused by name and stored nowhere;
 *   · the sign-off — refused until every item is ticked; then recorded with a snapshot of
 *     what the five items held at that moment; unticking any item afterwards takes the
 *     sign-off back;
 *   · the apply record — a version and its sheets are stored and read back by yearSetup,
 *     sheet ids that are not sheets are dropped, an empty record is refused, and clearing
 *     takes the offer away;
 *   · the Mock — app.js carries both handlers with the same refusals in the same words (the
 *     deep parity is gates/parity.mjs's, run in the full check).
 *
 *   node ops/suite_yearreview.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory
 * Postgres (BSI_LOCAL_DB); no network. Every person and address below is fictional, except
 * the Concerns owner's address, which the code names and which is asserted as an address
 * only — no fictional name is ever attached to it.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_yearreview: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_yearreview"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nStart of Year C-9: the access review, its sign-off, and the apply record — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { kvGet } = await imp("netlify/lib/store.mjs");
const { createSession } = await imp("netlify/lib/auth.mjs");
const { CONCERN_OWNERS } = await imp("netlify/actions/usage.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;
const { APP_JS } = await imp("ops/where.mjs");
const app = fs.readFileSync(APP_JS, "utf8");

/* The academic year, computed here from America/Chicago — never by importing the function
   under test (the p3_yearsetup rule). */
const chicagoAcadYear = (d = new Date()) => {
  const p = {};
  for (const part of new Intl.DateTimeFormat("en-US",
      { timeZone: "America/Chicago", year: "numeric", month: "2-digit" }).formatToParts(d)) p[part.type] = part.value;
  return Number(p.month) >= 7 ? Number(p.year) : Number(p.year) - 1;
};
const YEAR = chicagoAcadYear();

/* ---------------------------------------------------------------- callers, all fictional */
const SUPER = "yr-super@example.org", SUPER2 = "yr-super2@example.org",
      SUPER_OFF = "yr-retired@example.org", DIR = "yr-director@example.org",
      MEM = "yr-member@example.org", PLAIN = "yr-plain@example.org";
for (const [u, name, tier, active, profile] of [
  [SUPER, "Sasha Fictional", "super", true, {}],
  [SUPER2, "Sky Fictional", "super", true, {}],
  [SUPER_OFF, "Rue Fictional", "super", false, {}],
  [DIR, "Dana Fictional", "director", true, { grants: ["events", "links"], spillAdmin: true }],
  [MEM, "Mika Fictional", "member", true, { grants: ["links"], spillAdmin: true }],
  [PLAIN, "Paz Fictional", "member", true, {}],
]) await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
             VALUES (${u}, ${name}, ${tier}, ${active}, FALSE, ${JSON.stringify(profile)}::jsonb)`;

async function post(action, body = {}, cookie = "") {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status }; } catch { return { ok: false, error: text, _status: res.status }; }
}
const cookies = {};
for (const [u, t] of [[SUPER, "super"], [DIR, "director"], [MEM, "member"]]) {
  cookies[u] = `bsi_sess=${await createSession(u, t)}`;
  const agreed = await post("acceptNotice", {}, cookies[u]);
  if (!agreed.ok) check(`setup: ${t} agrees to the notice`, false, agreed.error || "");
}
const asSuper = (a, b) => post(a, b, cookies[SUPER]);
const asDir = (a, b) => post(a, b, cookies[DIR]);
const asMem = (a, b) => post(a, b, cookies[MEM]);
const anon = (a, b) => post(a, b, "");
const SUPER_ONLY = "This is a super admin job.";
const item = (review, id) => (review.items || []).find((i) => i.id === id) || {};

/* ---------------------------------------------------------------- 1 · tiers */
head("1 · Tiers — the whole pass is a super admin's");
check("the four Start of Year actions are all tier super",
  ROUTES.yearSetup?.tier === "super" && ROUTES.adminMarkYearSetup?.tier === "super" &&
  ROUTES.adminMarkYearReview?.tier === "super" && ROUTES.adminRecordYearApply?.tier === "super",
  `yearSetup=${ROUTES.yearSetup?.tier} adminMarkYearReview=${ROUTES.adminMarkYearReview?.tier} adminRecordYearApply=${ROUTES.adminRecordYearApply?.tier}`);
const anonRead = await anon("yearSetup");
check("signed out, the pass says nothing at all", anonRead.ok === false && anonRead.auth === true, JSON.stringify(anonRead).slice(0, 140));
const dirTick = await asDir("adminMarkYearReview", { item: "supers", done: true });
check("a director cannot tick a review item", dirTick.ok === false && dirTick.error === SUPER_ONLY, dirTick.error);
const memRecord = await asMem("adminRecordYearApply", { version: 3, sheets: ["events"] });
check("a member cannot record an apply — the framework's director gate stops them first",
  memRecord.ok === false && memRecord.error === "This page is for directors.", memRecord.error);
check("and nothing was stored for either refusal",
  (await kvGet(`yearsetup_review_${YEAR}`, null)) === null && (await kvGet(`yearsetup_apply_${YEAR}`, null)) === null);

/* ---------------------------------------------------------------- 2 · the read */
head("2 · The read — five items, live, in the decision's order");
const first = await asSuper("yearSetup");
check("a super admin gets the pass", first.ok === true, first.error || "");
const review = first.review || {};
check("the items arrive in the order the decision names them",
  JSON.stringify((review.items || []).map((i) => i.id)) ===
  JSON.stringify(["supers", "grants", "spill", "concerns", "ownership"]),
  JSON.stringify((review.items || []).map((i) => i.id)));
const supers = item(review, "supers");
check("super admins are counted ACTIVE — two, not three",
  supers.count === 2, `count=${supers.count}`);
check("and all three super-tier accounts are listed, the inactive one flagged",
  (supers.people || []).length === 3 &&
  (supers.people || []).filter((p) => p.active).length === 2 &&
  (supers.people || []).some((p) => p.username === SUPER_OFF && p.active === false),
  JSON.stringify(supers.people));
const grants = item(review, "grants");
const gDir = (grants.holders || []).find((h) => h.username === DIR) || {};
const gMem = (grants.holders || []).find((h) => h.username === MEM) || {};
check("grant holders are listed with the catalogue's own labels",
  (grants.holders || []).length === 2 &&
  JSON.stringify(gDir.grants) === JSON.stringify(["Post and edit events", "Keep the links list"]) &&
  JSON.stringify(gMem.grants) === JSON.stringify(["Keep the links list"]),
  JSON.stringify(grants.holders));
check("a member holding a grant is listed beside a director — the creep is the point",
  gMem.tier === "member" && gDir.tier === "director", `member=${gMem.tier} director=${gDir.tier}`);
const spill = item(review, "spill");
check("SPILL Admin holders mirror the cap's counting, with the limit beside them",
  spill.limit === 2 && (spill.holders || []).length === 2 &&
  (spill.holders || []).every((h) => h.username === DIR || h.username === MEM),
  JSON.stringify(spill));
const concerns = item(review, "concerns");
check("the Concerns holder is the address the code names, and no name is invented for it",
  (concerns.holders || []).length === CONCERN_OWNERS.length &&
  (concerns.holders || []).every((h, i) => h.username === CONCERN_OWNERS[i] && h.name === ""),
  JSON.stringify(concerns.holders));
const ownership = item(review, "ownership");
check("the ownership item carries nobody — its list lives in the runbook",
  !("holders" in ownership) && !("people" in ownership), JSON.stringify(ownership));
check("nothing is ticked and nothing is signed on a first read",
  Object.keys(review.ticks || {}).length === 0 && review.signed === null);
check("and no apply is on offer yet", first.lastApply === null);

/* ---------------------------------------------------------------- 3 · ticks and refusals */
head("3 · Ticks — recorded with who and when; a non-item refused by name");
const bogus = await asSuper("adminMarkYearReview", { item: "roster", done: true });
check("an old checklist step id is refused by name, not stored and forgotten",
  bogus.ok === false && bogus.error === "That is not one of the review items.", bogus.error);
const early = await asSuper("adminMarkYearReview", { item: "signoff", done: true });
check("signing off before every item is ticked is refused",
  early.ok === false && early.error === "Check every item before signing off.", early.error);
for (const id of ["supers", "grants", "spill", "concerns", "ownership"]) {
  const t = await asSuper("adminMarkYearReview", { item: id, done: true });
  if (!check(`the ${id} item ticks`, t.ok === true && !!(t.review.ticks || {})[id], t.error || "")) break;
}
const stored = await kvGet(`yearsetup_review_${YEAR}`, {});
check("the tick records who and when, against the academic year",
  stored.ticks?.supers?.by === SUPER && !!stored.ticks?.supers?.at &&
  Object.keys(stored.ticks || {}).length === 5, JSON.stringify(stored).slice(0, 200));

/* ---------------------------------------------------------------- 4 · the sign-off */
head("4 · The sign-off — a snapshot of what was signed, withdrawn by an untick");
const signed = await asSuper("adminMarkYearReview", { item: "signoff", done: true });
const sgn = signed.review?.signed || {};
check("with all five ticked, the sign-off is recorded with who and when",
  signed.ok === true && sgn.by === SUPER && !!sgn.at, JSON.stringify(sgn).slice(0, 160));
check("and it snapshots what the items held at that moment",
  sgn.snapshot?.supers === 2 && sgn.snapshot?.grantHolders === 2 &&
  sgn.snapshot?.spillAdmins === 2 &&
  JSON.stringify(sgn.snapshot?.concerns) === JSON.stringify(CONCERN_OWNERS),
  JSON.stringify(sgn.snapshot));
const untick = await asSuper("adminMarkYearReview", { item: "grants", done: false });
check("unticking an item afterwards takes the sign-off back",
  untick.ok === true && untick.review.signed === null && !(untick.review.ticks || {}).grants,
  JSON.stringify(untick.review?.signed));
const resign = await asSuper("adminMarkYearReview", { item: "grants", done: true });
const unsign = await asSuper("adminMarkYearReview", { item: "signoff", done: true });
const withdrawn = await asSuper("adminMarkYearReview", { item: "signoff", done: false });
check("a sign-off can also be taken back on its own",
  resign.ok === true && unsign.ok === true && withdrawn.ok === true && withdrawn.review.signed === null);

/* ---------------------------------------------------------------- 5 · the apply record */
head("5 · The apply record — what the undo offers, and what it refuses");
const badRec = await asSuper("adminRecordYearApply", { version: 0, sheets: ["events"] });
check("a record with no restore point is refused",
  badRec.ok === false && badRec.error === "There is no apply to record.", badRec.error);
const rec = await asSuper("adminRecordYearApply", { version: 7, sheets: ["people", "events", "not-a-sheet"] });
check("the record stores the point and the sheets that are sheets",
  rec.ok === true && rec.lastApply?.version === 7 &&
  JSON.stringify(rec.lastApply?.sheets) === JSON.stringify(["people", "events"]),
  JSON.stringify(rec.lastApply));
const reread = await asSuper("yearSetup");
check("yearSetup reads the record back as the last apply, with who and when",
  reread.lastApply?.version === 7 && reread.lastApply?.by === SUPER && !!reread.lastApply?.at,
  JSON.stringify(reread.lastApply));
const cleared = await asSuper("adminRecordYearApply", { clear: true });
const after = await asSuper("yearSetup");
check("clearing takes the offer away",
  cleared.ok === true && cleared.lastApply === null && after.lastApply === null);

/* ---------------------------------------------------------------- 6 · the Mock's shape */
head("6 · The Mock — both handlers present, the same refusals in the same words");
check("app.js carries a Mock handler for each new action",
  /if \(action === "adminMarkYearReview"\)/.test(app) && /if \(action === "adminRecordYearApply"\)/.test(app));
check("and the Mock refuses in the server's words",
  app.includes("That is not one of the review items.") &&
  app.includes("Check every item before signing off.") &&
  app.includes("There is no apply to record."));
check("and the screen's fourth step and undo are drawn from the reply, not a second list",
  /data-soy-access/.test(app) && /api\("adminMarkYearReview"/.test(app) &&
  /api\("adminRecordYearApply"/.test(app) && /api\("adminRollbackSite"/.test(app));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
