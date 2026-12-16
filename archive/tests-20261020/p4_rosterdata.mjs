/* What the roster upload does to the values people actually type.
 *
 * Every shape below was taken from the real upload on 30 July 2026 — seven ways of writing a
 * graduation, a payroll column holding an internal slot for some people and "N/A" for others,
 * a spreadsheet formula error sitting where a graduation term should be, phone numbers in five
 * formats, and four training columns that landed on profiles as text instead of filling in the
 * training plan. The people here are invented; only the shapes are real.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people and save person records over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { normaliseTerm, normalisePhone, normaliseSlot, isBlank, readTraining, readTier, resolvePayroll } =
  await import("../netlify/lib/fields.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nWhat the upload does to real-world values — ${SITE}\n${"=".repeat(64)}`);

/* ---- reading a cell, with no server involved ---- */

/* CHANGED 31 July 2026, in the open, on Nicholas's instruction: "if it's just a year ...
   default to Spring of that year, to keep the list of graduation years concise". The line
   below used to read ["2027", "2027"] — a bare year stayed bare, so one graduation sat in the
   dashboard under two names. The expectation was rewritten in place rather than deleted,
   because the old value is the thing a reader will want explained. */
const GRADS = [
  ["Spring 2028", "Spring 2028"],
  ["spring 2028", "Spring 2028"],
  ["SPRING 2028", "Spring 2028"],
  ["spring2028", "Spring 2028"],
  ["Spring-2028", "Spring 2028"],
  ["2027", "Spring 2027"],
  ["'27", "Spring 2027"],
  ["Fall 27", "Fall 2027"],
  ["2029 spring", "Spring 2029"],
  ["May 2027", "Spring 2027"],
  ["Spring of 2027 (Master's)", "Spring 2027"],
  ["2029, May", "Spring 2029"],
  ["Fall 2026", "Fall 2026"],
  ["December 2026", "Fall 2026"],
  ["12/2026", "Fall 2026"],
  ["5/2028", "Spring 2028"],
  ["Spring", "Spring"],                    // no year: kept as written, never guessed
];
const gradBad = GRADS.filter(([raw, want]) => normaliseTerm(raw) !== want)
  .map(([raw, want]) => `${JSON.stringify(raw)} -> ${JSON.stringify(normaliseTerm(raw))}, wanted ${JSON.stringify(want)}`);
check(`all ${GRADS.length} ways of writing a graduation come out the same`, gradBad.length === 0, gradBad.join("; "));

/* The assertion the change exists to make: N spellings, ONE entry in the list. */
const ONE = ["Spring 2028", "spring 2028", "SPRING 2028", "spring2028", "May 2028",
             "2028 spring", "Spring of 2028", "5/2028", "2028"];
const collapsed = new Set(ONE.map(normaliseTerm));
check(`${ONE.length} ways of writing one graduation collapse to one entry`, collapsed.size === 1,
  [...collapsed].map((s) => JSON.stringify(s)).join(", "));

/* ---- the shared fixture, backend half ----
   gates/fixtures/cell-reading.json is ONE list that both halves are held to. This is the
   server's run of it; ops/_probe_rosterimport.mjs drives the same file through the demo's own
   import screen in a browser. app.js carries a port of these rules because a folded file://
   preview cannot import an ES module, and this pair is what makes it a PORT rather than a
   second copy nobody compares. Added 31 July 2026 with the demo roster import, which had been
   throwing a ReferenceError on every upload since it was written. */
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "..", "gates", "fixtures", "cell-reading.json"), "utf8"));
const READERS = {
  term: normaliseTerm, phone: normalisePhone, slot: normaliseSlot,
  training: readTraining, tier: readTier, blank: isBlank,
};
for (const [kind, fn] of Object.entries(READERS)) {
  const bad = (FX[kind] || []).filter(([raw, want]) => fn(raw) !== want)
    .map(([raw, want]) => `${JSON.stringify(raw)} -> ${JSON.stringify(fn(raw))}, wanted ${JSON.stringify(want)}`);
  check(`the shared fixture's ${(FX[kind] || []).length} ${kind} cells read as the fixture says`,
    bad.length === 0, bad.join("; "));
}

check("a spreadsheet's error text is not stored as somebody's graduation",
  isBlank("ERROR: No onboarding email match for [x@wisc.edu]") && normaliseTerm("ERROR: No onboarding email match for [x@wisc.edu]") === "");
check("N/A, None and #N/A all read as blank",
  ["N/A", "n/a", "None", "#N/A", "  ", "-"].every(isBlank));

const PHONES = [
  ["(414)-758-5306", "(414) 758-5306"],
  ["9525295124", "(952) 529-5124"],
  ["608-751-6168", "(608) 751-6168"],
  ["1-608-751-6168", "(608) 751-6168"],
  ["60850177663", "60850177663"],          // eleven digits and not a country code: left alone
];
const phoneBad = PHONES.filter(([raw, want]) => normalisePhone(raw) !== want)
  .map(([raw, want]) => `${JSON.stringify(raw)} -> ${JSON.stringify(normalisePhone(raw))}, wanted ${JSON.stringify(want)}`);
check("phone numbers come out in one shape, and a wrong one is left looking wrong",
  phoneBad.length === 0, phoneBad.join("; "));

check("a payroll slot is tidied to match its tab in the tracker",
  normaliseSlot(" 10i pf ") === "10I PF" && normaliseSlot("01 ed") === "01 ED" && normaliseSlot("N/A") === "");

check("a training cell has three answers, not two",
  readTraining("Yes") === "done" && readTraining("Needs training") === "todo"
    && readTraining("Not required") === "excused" && readTraining("") === "blank");

/* The real roster's "Payroll ID" column held Workday numbers — the workbook has always called
   the internal slot by that name, so the header cannot decide which number it is. The value
   can: a slot looks like 10I PF, a Workday number is six or more digits. */
const wdInSlot = { payrollSlot: "1081263" };
const wdMoved = resolvePayroll(wdInSlot);
check("a Workday number written under \"Payroll ID\" is filed as a Workday number",
  wdInSlot.workdayId === "1081263" && !wdInSlot.payrollSlot && wdMoved.length === 1,
  JSON.stringify({ profile: wdInSlot, said: wdMoved }));

const slotInWd = { workdayId: "10I PF" };
const slotMoved = resolvePayroll(slotInWd);
check("…and a slot written under \"Workday ID\" is filed as a slot",
  slotInWd.payrollSlot === "10I PF" && !slotInWd.workdayId && slotMoved.length === 1,
  JSON.stringify({ profile: slotInWd, said: slotMoved }));

const bothGiven = { payrollSlot: "10I PF", workdayId: "1081263" };
check("when both are filled in, neither is touched",
  resolvePayroll(bothGiven).length === 0 && bothGiven.payrollSlot === "10I PF" && bothGiven.workdayId === "1081263",
  JSON.stringify(bothGiven));

const onlySlot = { payrollSlot: "01 ED" };
check("a real slot on its own is left where it is",
  resolvePayroll(onlySlot).length === 0 && onlySlot.payrollSlot === "01 ED", JSON.stringify(onlySlot));

/* ---- and end to end ---- */

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const c = /bsi_sess=([^;]*)/.exec(sc);
  if (c) jar = `bsi_sess=${c[1]}`;
  const out = await res.json();
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}

const USER = "director@wisc.edu";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const signedIn = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }

/* Invented people, real value shapes — including the two columns that were being confused. */
const csv = [
  "Email,Name,Permission,Payroll ID,Workday ID,Expected graduation,Phone,W2M,Signer training,Reading info verified",
  `${USER},Demo Director,super,10I PF,10024971,2029 spring,9525295124,Yes,Not required,Yes`,
].join("\n");

const dry = await api("adminImportPeople", { csv, apply: false });
check("the upload says what it tidied instead of doing it silently",
  (dry.rows?.[0]?.tidied || []).some((t) => /Expected graduation/.test(t))
    && (dry.rows[0].tidied || []).some((t) => /Phone/.test(t)),
  JSON.stringify(dry.rows?.[0]?.tidied));

/* ---- RELEASE C1 · THE FOUR TRAINING COLUMNS ARE DISCARDED ----
 *
 * REWRITTEN, not adjusted. Four assertions here used to state the opposite rule — that a W2M
 * cell "landed as a completed training", that "the training the roster carries now exists in
 * the plan" — and they were RIGHT for the release that wrote them. Nicholas's ruling of this
 * release reverses it: "Remove those, those are separate processes, they weren't meant to go
 * on the intranet", and, offered the softer reading of keeping the cells as ordinary
 * information on a person's record, he chose the stricter one. So the four columns are
 * DISCARDED — nothing from them reaches this site at all.
 *
 * The new rule, written out from the ruling and asserted below in the order somebody meets it:
 *   1. each column is NAMED as ignored, in the sentence this site already had for a column it
 *      does not know — not a new mechanism, and not silence;
 *   2. the file is still ACCEPTED, because the rest of it is perfectly good;
 *   3. no requirement is created and no plan row is written;
 *   4. no `req:` progress row is written;
 *   5. NOTHING LANDS ON THE PROFILE — re-derived from the ruling rather than by inverting the
 *      old check: a brand-new person is uploaded with the four columns and nothing else
 *      unusual, and the whole key set of their stored profile is compared against the columns
 *      this site DOES know. A cell filed under some other name would fail that; `!profile.w2m`
 *      would not.
 * Completions that already exist are a different question and are proved in
 * ops/_probe_trainowed.mjs, which can write one before the upload runs. */
const ROSTER_COLUMNS = ["W2M", "Signer training", "Reading info verified"];
const ROSTER_REQS = ["w2m", "online-rrrr", "signer-training", "reading-info"];
const IGNORED = (h) => `The column "${h}" is not a field this site knows, so it was ignored.`;
for (const h of ROSTER_COLUMNS) {
  check(`the "${h}" column is named as ignored, in the sentence this site already had`,
    (dry.problems || []).includes(IGNORED(h)), JSON.stringify(dry.problems));
}
check("the file carrying them is still ACCEPTED, not refused",
  dry.ok === true && (dry.rows || []).length === 1 && dry.rows[0].state !== "reject",
  JSON.stringify(dry).slice(0, 200));
check("and no row claims a training change any more",
  !(dry.rows?.[0]?.changes || []).some((c) => /^Training/.test(c)), JSON.stringify(dry.rows?.[0]?.changes));

/* The real file had one "Payroll ID" column and it held Workday numbers. Nobody is going to
   rename a column they have used for years, so the upload has to notice — and say so, because
   a silent correction to a payroll number is worse than a wrong one. */
const wrongHeader = [
  "Email,Name,Payroll ID",
  `${USER},Demo Director,1081263`,
].join("\n");
const wdDry = await api("adminImportPeople", { csv: wrongHeader, apply: false });
check("a Workday number filed under \"Payroll ID\" is caught before anything is written",
  (wdDry.rows?.[0]?.tidied || []).some((t) => /Workday number, not a tracker slot/.test(t)),
  JSON.stringify(wdDry.rows?.[0]?.tidied));

await api("adminImportPeople", { csv, apply: true });
const roster = await api("adminRoster");
const row = (roster.roster || []).find((r) => r.username === USER);
check("the graduation is stored in one shape", row?.expectedGrad === "Spring 2029", JSON.stringify(row?.expectedGrad));

const person = await api("adminPerson", { username: USER });
check("the internal payroll slot is kept, and matches its tracker tab",
  person.person?.profile?.payrollSlot === "10I PF", JSON.stringify(person.person?.profile?.payrollSlot));
check("the Workday number is kept as its own separate field",
  person.person?.profile?.workdayId === "10024971", JSON.stringify(person.person?.profile?.workdayId));
check("the phone number is stored in one shape",
  person.person?.profile?.phone === "(952) 529-5124", JSON.stringify(person.person?.profile?.phone));

/* ---- and now the four, after the file was really applied ---- */

const plan = await api("trainingPlan", { username: USER });
const ids = (plan.assigned || []).map((a) => a.id);
const catalogue = (plan.requirements || []).map((d) => d.id);
const planKeys = Object.keys(plan.plan || {});
check("no requirement was created from a roster column — none of the four is in the catalogue",
  ROSTER_REQS.every((id) => !catalogue.includes(id)), catalogue.join(", "));
check("…and none of the four holds a row in the training plan",
  ROSTER_REQS.every((id) => !planKeys.includes(id)), planKeys.join(", "));
check("…and none of the four is on the uploaded person's own list",
  ROSTER_REQS.every((id) => !ids.includes(id)), ids.join(", "));

/* No `req:` row either. adminRoster carries each person's own progress keys, which is the same
   table completeRequirement writes into — so this asks the store rather than a screen. */
const afterRoster = await api("adminRoster");
const myItems = ((afterRoster.roster || []).find((r) => r.username === USER) || {}).items || [];
check("no req: progress row was written by the upload",
  ROSTER_REQS.every((id) => !myItems.includes(`req:${id}`)), JSON.stringify(myItems));

/* NOTHING LANDS ON THE PROFILE. A brand-new person, so the stored profile is exactly what this
   one upload wrote and nothing an earlier one left. The whole key set is compared, not four
   named keys: a cell filed under some other name fails this, and that is the point. */
const FRESH = "roster-columns@wisc.edu";
const freshCsv = [
  "Email,Name,Internal title,W2M,Online RRRR,Signer training,Reading info verified",
  `${FRESH},Roster Columns,Peer Facilitator,Yes,Yes,Not required,Yes`,
].join("\n");
const freshDry = await api("adminImportPeople", { csv: freshCsv, apply: false });
check("all four columns are named as ignored when a file carries every one of them",
  ["W2M", "Online RRRR", "Signer training", "Reading info verified"]
    .every((h) => (freshDry.problems || []).includes(IGNORED(h))), JSON.stringify(freshDry.problems));
await api("adminImportPeople", { csv: freshCsv, apply: true });
const freshPerson = await api("adminPerson", { username: FRESH });
const freshProfile = freshPerson.person?.profile || {};
check("a person uploaded with all four columns has ONLY the fields this site knows on their profile",
  JSON.stringify(Object.keys(freshProfile).sort()) === JSON.stringify(["internalTitle"]),
  JSON.stringify(freshProfile));
check("…and no stored value on that profile is one of the four cells",
  !Object.values(freshProfile).some((v) => ["Yes", "Not required"].includes(String(v))),
  JSON.stringify(freshProfile));

/* ---- pushing part of a re-uploaded file ----
 *
 * The real workflow: somebody edits the spreadsheet, uploads the whole thing again, and wants
 * two of the forty rows to land. So the check has to say what each row would replace, and
 * Apply has to be able to take a subset. */

const twoPeople = [
  "Email,Name,Phone,Expected graduation",
  `${USER},Demo Director,608-555-0111,Spring 2029`,
  "second@wisc.edu,Second Person,608-555-0222,Spring 2030",
].join("\n");

const partial = await api("adminImportPeople", { csv: twoPeople, apply: false });
const mine = (partial.rows || []).find((r) => r.username === USER);
check("a re-uploaded file says what each row would REPLACE, not just which field moved",
  (mine?.diff || []).some((d) => /Phone/.test(d.label) && d.from === "(952) 529-5124" && d.to === "(608) 555-0111"),
  JSON.stringify(mine?.diff));
check("a row that is unchanged is still reported as unchanged, so a repeat upload reads as a no-op",
  mine?.state === "update" && partial.rows.length === 2, JSON.stringify({ state: mine?.state, rows: partial.rows?.length }));

const half = await api("adminImportPeople", { csv: twoPeople, apply: true, only: [USER] });
check("applying a subset writes only what was ticked",
  half.imported === 1 && half.skipped === 1, JSON.stringify({ imported: half.imported, skipped: half.skipped }));

const skippedPerson = await api("adminPerson", { username: "second@wisc.edu" });
check("the row that was left out was genuinely not written",
  skippedPerson.ok === false, JSON.stringify(skippedPerson.person?.username));

const tookIt = await api("adminPerson", { username: USER });
check("…and the row that was ticked did land",
  tookIt.person?.profile?.phone === "(608) 555-0111", JSON.stringify(tookIt.person?.profile?.phone));

const noList = await api("adminImportPeople", { csv: twoPeople, apply: true });
check("no list still means the whole file, so nothing older breaks",
  noList.imported === 1 && !noList.skipped, JSON.stringify({ imported: noList.imported, skipped: noList.skipped }));

/* ---- correcting one person ---- */

const fixed = await api("adminSavePerson", { username: USER, fields: { phone: "608-555-0100", expectedGrad: "may 2030" } });
check("one person can be corrected without re-uploading anything",
  fixed.ok === true && (fixed.changed || []).length === 2, JSON.stringify(fixed));
const after = await api("adminPerson", { username: USER });
check("the correction is tidied the same way the upload is",
  after.person?.profile?.phone === "(608) 555-0100" && after.person?.profile?.expectedGrad === "Spring 2030",
  JSON.stringify(after.person?.profile));

const cleared = await api("adminSavePerson", { username: USER, fields: { phone: "" } });
const afterClear = await api("adminPerson", { username: USER });
check("a field can be cleared on purpose here, which an upload never does",
  cleared.ok === true && !afterClear.person?.profile?.phone);

await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
