/* P2 acceptance — the roster upload, against our own live project.
 *
 * Every "done when" line in the phase, checked end to end. Down to the re-seed it writes to
 * nobody but the fictional build account: creating test people would leave rows on a roster
 * that is about to receive the real one, and this organisation's rule is that a departure is
 * marked inactive rather than deleted — so a test row would be permanent. Create is therefore proven
 * in the dry run, and update / no-change / refuse are proven all the way through Apply.
 *
 * The last section, what the upload does to real-world values, does create two fictional
 * people, and says why where it starts. Against the local rig that is a fresh database.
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
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people over the one that is there, add two fictional people who stay on it, and save person records over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));

/* The local rig (ops/dev.mjs) uses its own key and its own demo password, so these can be
   overridden without editing the fixture the deployed site uses. */
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const USER = "director@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;

let pass = 0, fail = 0;
const results = [];
const check = (name, ok, detail = "") => {
  results.push(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
  ok ? pass++ : fail++;
  return ok;
};

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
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

console.log(`\nP2 acceptance — the roster upload — ${SITE}\n${"=".repeat(64)}`);

/* Known starting state: the build account, with its starting password and nothing else. */
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
                         name: "Demo Director", tier: "super", replace: true });
const signedIn = await api("login", { username: USER, password: STARTER });
if (!signedIn.ok) { console.log("could not sign in:", JSON.stringify(signedIn)); process.exit(1); }
/* CF-5, 21 November 2026: the build account signs in on its starting password, which stands
   as a must-change, and the router gate lets a must-change session do nothing but change it.
   The remedy is completed here, once, and the sections below run on the chosen password;
   the re-seed further down puts the starting password back, and the remedy is completed
   again there. */
await api("changePassword", { current: STARTER, next: STARTER + "-chosen-1" });

/* ---- the template ---- */

const reg = await api("fieldRegistry");
check("the site can be asked what a roster field is", reg.ok === true && Array.isArray(reg.fields) && reg.fields.length > 0);
const template = reg.templateCsv || "";
const headerRow = template.trim().split("\n")[0];
check("the template is a header row and nothing else", template.trim().split("\n").length === 1, JSON.stringify(template));

/* Fill the template in exactly as somebody would — no edits but the values. */
const filled = `${headerRow}\n` +
  reg.fields.map((f) => {
    if (f.key === "username") return USER;
    if (f.key === "name") return "Demo Director";
    if (f.key === "tier") return "super";
    if (f.key === "active") return "TRUE";
    if (f.key === "startingPassword") return "";
    if (f.key === "directorate") return "Programs";
    if (f.key === "internalTitle") return "Test Director";
    if (f.key === "pronouns") return "they/them";
    return "";
  }).join(",");

const firstRun = await api("adminImportPeople", { csv: filled, apply: false });
check("the filled-in template is understood with no edits beyond the filling in",
  firstRun.ok === true && (firstRun.problems || []).length === 0,
  JSON.stringify(firstRun).slice(0, 200));
check("the dry run says it is a dry run", firstRun.preview === true);
check("the dry run names the row, with its row number",
  (firstRun.rows || []).length === 1 && firstRun.rows[0].row === 2 && firstRun.rows[0].username === USER,
  JSON.stringify(firstRun.rows));
check("the dry run says which fields it would change",
  firstRun.rows[0].state === "update" && (firstRun.rows[0].changes || []).length > 0,
  JSON.stringify(firstRun.rows[0]));

/* ---- nothing is written until Apply ---- */

const beforeApply = await api("adminRoster");
const beforeRow = (beforeApply.roster || []).find((r) => r.username === USER);
check("the dry run wrote nothing — the roster is untouched",
  (beforeRow || {}).directorate !== "Programs", `directorate is ${JSON.stringify((beforeRow || {}).directorate)}`);

const applied = await api("adminImportPeople", { csv: filled, apply: true });
check("Apply writes it", applied.ok === true && applied.imported === 1, JSON.stringify(applied).slice(0, 160));
const afterApply = await api("adminRoster");
const afterRow = (afterApply.roster || []).find((r) => r.username === USER);
check("the roster now shows what was uploaded",
  (afterRow || {}).directorate === "Programs" && afterRow.title === "Test Director",
  JSON.stringify(afterRow));

/* ---- re-importing the same file changes nothing ---- */

/* A row added one at a time goes through this same action, so this is also the proof for it.
   Until 20 October 2026 a second check sent this same file again under that name; the request
   was byte-identical, so it proved nothing this one does not. */
const secondRun = await api("adminImportPeople", { csv: filled, apply: false });
check("re-importing the same file changes nothing, and says so",
  secondRun.unchanged === 1 && secondRun.updated === 0 && secondRun.created === 0
    && secondRun.rows[0].state === "nochange",
  JSON.stringify(secondRun.rows));

/* ---- the create path, and the refusals, in one file ---- */

const messy = `${headerRow}
not-an-email,Nobody,member,TRUE,,,,,,,,,,,,,,,,,,,
brand-new-person@wisc.edu,New Person,member,TRUE,,,,,,,,,,,,,,,,,,,
brand-new-person@wisc.edu,Twice Over,member,TRUE,,,,,,,,,,,,,,,,,,,
someone@wisc.edu,Bad Tier,archduke,TRUE,,,,,,,,,,,,,,,,,,,
someone-else@wisc.edu,Bad Active,member,perhaps,,,,,,,,,,,,,,,,,,,`;
const mess = await api("adminImportPeople", { csv: messy, apply: false });
const byRow = Object.fromEntries((mess.rows || []).map((r) => [r.row, r]));
check("a row with no usable address is refused, with its row number and a reason",
  byRow[2]?.state === "reject" && /not an email address/i.test(byRow[2].reason || ""),
  JSON.stringify(byRow[2]));
check("a genuinely new person is shown as new", byRow[3]?.state === "create", JSON.stringify(byRow[3]));
check("the same address twice is refused, naming the other row",
  byRow[4]?.state === "reject" && /row 3/i.test(byRow[4].reason || ""), JSON.stringify(byRow[4]));
check("an unknown permission is refused, quoting what was written",
  byRow[5]?.state === "reject" && /archduke/.test(byRow[5].reason || ""), JSON.stringify(byRow[5]));
check("an unreadable Active cell is refused, quoting what was written",
  byRow[6]?.state === "reject" && /perhaps/.test(byRow[6].reason || ""), JSON.stringify(byRow[6]));
check("the counts add up", mess.created === 1 && mess.rejected === 4, JSON.stringify({ c: mess.created, r: mess.rejected }));

const rosterAfterMess = await api("adminRoster");
check("none of that was written — a dry run with refusals still writes nothing",
  !(rosterAfterMess.roster || []).some((r) => r.username === "brand-new-person@wisc.edu"));

/* ---- a bad column name is reported by name ---- */

const oddColumn = `Email,Name,Favourite biscuit\n${USER},Demo Director,Hobnob`;
const odd = await api("adminImportPeople", { csv: oddColumn, apply: false });
check("an unknown column is reported by name, not as a generic failure",
  (odd.problems || []).some((p) => p.includes("Favourite biscuit")), JSON.stringify(odd.problems));
check("the rest of that row is still read", odd.rows?.[0]?.username === USER);

const noEmail = `Name,Directorate\nSomebody,Programs`;
const missing = await api("adminImportPeople", { csv: noEmail, apply: false });
check("a file with no email column is refused, and the message says which column to add",
  missing.ok === false && /email column/i.test(missing.error || ""), missing.error);

/* ---- a starting password is hashed on arrival and never readable ---- */

const SECRET = "hobnob-ostrich-4417";
/* The row names a fictional person, not the build account (CF-5, 21 November 2026): the
   build account has chosen its own password above, and an own password outranks a starter
   (the H15 rule), so an upload can no longer mark it — the marking this section proves can
   only be read on a person who has never chosen a password of their own. */
const PW_PERSON = "pwupload@wisc.edu";
const withPw = `Email,Name,Starting password\n${PW_PERSON},Fictional Upload,${SECRET}`;
const pwPreview = await api("adminImportPeople", { csv: withPw, apply: false });
check("the dry run says a password will be set without repeating it",
  pwPreview.rows?.[0]?.hasPassword === true && !JSON.stringify(pwPreview).includes(SECRET));
const pwApplied = await api("adminImportPeople", { csv: withPw, apply: true });
check("applying it does not echo the password back either",
  pwApplied.ok === true && !JSON.stringify(pwApplied).includes(SECRET));

const logs = await api("adminSignins");
check("the password is not in the sign-in log", !JSON.stringify(logs).includes(SECRET));
const roster2 = await api("adminRoster");
check("the password is not anywhere in the roster", !JSON.stringify(roster2).includes(SECRET));

/* It has to actually work, or "hashed on arrival" would be indistinguishable from "discarded".
   The uploaded person has never chosen a password, so the roster flag is the proof the write
   happened; the build account is then re-seeded for the sections below. */
check("the person is marked as needing to change it",
  (roster2.roster || []).find((r) => r.username === PW_PERSON)?.mustChange === true);

/* ---- put the build account back ---- */
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
                         name: "Demo Director", tier: "super", replace: true });
const restored = await api("login", { username: USER, password: STARTER });
check("the build account is back to its starting state for the next run", restored.ok === true);
/* CF-5: the re-seed leaves the account on its starting password again, so the remedy is
   completed again before the sections below. */
await api("changePassword", { current: STARTER, next: STARTER + "-chosen-1" });

/* ---- the Wiscard column is a door number, not a password ----
 *
 * Until 14 November 2026 "wiscard" and "wiscard #" were aliases of the Starting password
 * field — a leftover from the old sign-in sheet, where the number WAS the starter password —
 * so the workbook's Wiscard # column, uploaded exactly as it stands, would have set people's
 * first passwords to their door numbers. His ruling of 14 November 2026: fix it. The column
 * has its own field now, and this section uploads the workbook's exact header, as the super
 * the re-seed above left signed in. */
const DOOR = "654321";
const doorCsv = `Email,Name,Wiscard #\n${USER},Demo Director,${DOOR}`;
/* The build account's mustChange mark BEFORE the upload, so the check after Apply compares
   the upload against the account's own starting state rather than assuming one: bootstrap
   seeds this account with a starting password of its own, so the mark is already set when
   the suite arrives, and an assertion that it be unset would fail on the seed, not the code. */
const doorRosterBefore = await api("adminRoster");
const mustChangeBefore = (doorRosterBefore.roster || []).find((r) => r.username === USER)?.mustChange;
const doorDry = await api("adminImportPeople", { csv: doorCsv, apply: false });
check("a \"Wiscard #\" column is a field the site knows, not an unknown column",
  doorDry.ok === true && !(doorDry.problems || []).some((x) => /Wiscard/.test(x)),
  JSON.stringify(doorDry.problems));
check("…and it is not read as a starting password",
  doorDry.rows?.[0]?.hasPassword === false
    && !(doorDry.rows?.[0]?.changes || []).includes("Starting password"),
  JSON.stringify(doorDry.rows?.[0]));
check("…the change it names is the Wiscard number itself",
  (doorDry.rows?.[0]?.changes || []).includes("Wiscard number"),
  JSON.stringify(doorDry.rows?.[0]?.changes));
const doorApplied = await api("adminImportPeople", { csv: doorCsv, apply: true });
check("applying it writes the row", doorApplied.ok === true && doorApplied.imported === 1,
  JSON.stringify(doorApplied).slice(0, 160));
const doorPerson = await api("adminPerson", { username: USER });
check("the number lands in the Wiscard field",
  doorPerson.person?.profile?.wiscard === DOOR, JSON.stringify(doorPerson.person?.profile?.wiscard));
const doorRoster = await api("adminRoster");
check("…and no starting password was set by it — the account's change-your-password mark is exactly as it was",
  (doorRoster.roster || []).find((r) => r.username === USER)?.mustChange === mustChangeBefore,
  JSON.stringify((doorRoster.roster || []).find((r) => r.username === USER)));
const doorLogin = await api("login", { username: USER, password: DOOR });
check("the door number does not sign anybody in",
  doorLogin.ok === false, JSON.stringify(doorLogin).slice(0, 120));
const doorBack = await api("login", { username: USER, password: STARTER + "-chosen-1" });
check("the account's real password still signs it in", doorBack.ok === true);


/* ==== what the upload does to real-world values ====
 *
 * Merged in from ops/p4_rosterdata.mjs on 20 October 2026, with Nicholas's approval of the
 * test reductions (Q10b): the same build account, the same sign-in sequence and the same kind
 * of question, so one fresh database instead of two. Every assertion it carried is here
 * unchanged.
 *
 * IT RUNS AFTER THE RE-SEED, AND NOTHING RE-SEEDS AFTER IT. This section creates two
 * fictional people (roster-columns@wisc.edu, to read a profile nothing earlier wrote, and
 * second@wisc.edu, through the whole-file apply). Three people is over the bootstrap CEILING
 * of two in netlify/functions/api.mjs, so a re-seed after this point is refused — the
 * closing re-seed p4_rosterdata.mjs ended on had been refused, unchecked, on every run.
 * The build account is put back above, where it can be, and checked there.
 *
 * The header p4_rosterdata.mjs opened with, kept because it says where the shapes came from:
 *
 * What the roster upload does to the values people actually type.
 *
 * Every shape below was taken from the real upload on 30 July 2026 — seven ways of writing a
 * graduation, a payroll column holding an internal slot for some people and "N/A" for others,
 * a spreadsheet formula error sitting where a graduation term should be, phone numbers in five
 * formats, and four training columns that landed on profiles as text instead of filling in the
 * training plan. The people here are invented; only the shapes are real.
 */
results.push("", "  what the upload does to real-world values", "");

const { normaliseTerm, normalisePhone, normaliseSlot, isBlank, readTraining, readTier, resolvePayroll } =
  await import("../netlify/lib/fields.mjs");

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

/* ---- and end to end, signed in as the build account the re-seed above left ---- */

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

/* Add People uses the same importer, with an explicit membership instruction and creation-only writes. */
const memberA = "a2-member-a@example.org", memberB = "a2-member-b@example.org";
const supporter = "SPILL Student Supporter";
const memberCsv = `Email,Name,SPILL member\n${memberA},Aster Fictional,Yes\n${memberB},Birch Fictional,Yes`;
const memberPreview = await api("adminImportPeople", { csv: memberCsv });
check("explicit SPILL membership previews the default role without a second stored field",
  memberPreview.ok && memberPreview.created === 2 && !memberPreview.unknownColumns.length
    && memberPreview.rows.every((r) => r.tidied.includes(`SPILL member: ${supporter}.`)), JSON.stringify(memberPreview));
check("membership review still creates nothing", !(await api("adminPerson", { username: memberA })).ok);
const memberApply = await api("adminImportPeople", { csv: memberCsv, apply: true, only: [memberA] });
const memberRecord = await api("adminPerson", { username: memberA });
check("only the selected membership row is written", memberApply.imported === 1 && memberApply.skipped === 1
  && !(await api("adminPerson", { username: memberB })).ok);
check("membership defaults the canonical role without promoting permissions or storing an instruction",
  memberRecord.person?.profile?.spillRole === supporter && memberRecord.person?.tier === "member"
    && !Object.hasOwn(memberRecord.person.profile, "spillMember"));
const multi = "SPILL Response Coordinator, SPILL Student Supporter";
await api("adminImportPeople", { csv: `Email,SPILL role\n${memberA},"${multi}"`, apply: true });
for (const spillMode of ["add", "replace"]) {
  const keep = await api("adminImportPeople", { csv: `Email,SPILL member,SPILL role\n${memberA},Yes,`, spillMode, apply: true });
  check(`membership with a blank role preserves all stored roles in ${spillMode} mode`, keep.ok
    && (await api("adminPerson", { username: memberA })).person?.profile?.spillRole === multi);
}
await api("adminImportPeople", { csv: `Email,SPILL member,SPILL role\n${memberA},Yes,SPILL Operations Coordinator`, spillMode: "replace", apply: true });
check("an explicit role wins over the membership default", (await api("adminPerson", { username: memberA })).person?.profile?.spillRole === "SPILL Operations Coordinator");
await api("adminImportPeople", { csv: `Email,SPILL member,SPILL role\n${memberA},Yes,None`, spillMode: "replace", apply: true });
check("explicit None still removes roles rather than being replaced by a default", !(await api("adminPerson", { username: memberA })).person?.profile?.spillRole);
await api("adminImportPeople", { csv: `Email,SPILL member\n${memberA},TRUE`, apply: true });
await api("adminImportPeople", { csv: `Email,SPILL member\n${memberA},No`, apply: true });
await api("adminImportPeople", { csv: `Email,SPILL member\n${memberA},`, apply: true });
check("No and a blank membership instruction leave the stored role alone", (await api("adminPerson", { username: memberA })).person?.profile?.spillRole === supporter);
await api("adminImportPeople", { csv: `Email,Directorate,SPILL member\n${memberB},Badger SPILL,No`, apply: true });
check("a directorate does not infer a SPILL role", !(await api("adminPerson", { username: memberB })).person?.profile?.spillRole);
const invalidMember = await api("adminImportPeople", { csv: "Email,SPILL member\na2-invalid@example.org,maybe", apply: true });
check("an unreadable membership instruction is reported and its row not written", invalidMember.rejected === 1
  && /Yes or No/.test(invalidMember.rows[0]?.reason || "") && !(await api("adminPerson", { username: "a2-invalid@example.org" })).ok);
const noReplace = await api("adminImportPeople", { csv: `Email,Name\n${memberA},Must Not Replace`, createOnly: true, apply: true });
check("the one-person create path never rewrites an account already present", noReplace.imported === 0
  && noReplace.rows[0]?.alreadyExists === true && (await api("adminPerson", { username: memberA })).person?.name === "Aster Fictional");
const raceCsv = "Email,Name\na2-race@example.org,Race Fictional";
const race = await Promise.all([1, 2].map((turn) => api("adminImportPeople", { csv: raceCsv, createOnly: true, apply: true,
  _rigOverlap: { key: "a2-create-only", turn } })));
check("overlapping one-person creates make one account and identify the later conflict", race.filter((r) => r.ok && r.imported === 1).length === 1
  && race.filter((r) => !r.ok && r.alreadyExists === true && r.username === "a2-race@example.org").length === 1, JSON.stringify(race));
await api("adminImportPeople", { csv: "Email,Name,Permission,Starting password\na2-director@example.org,Daphne Fictional,director,FictionalStarter1", apply: true });
await api("logout");
const directorLogin = await api("login", { username: "a2-director@example.org", password: "FictionalStarter1" });
/* CF-5: the flag rides on the reply's user, not the reply — read there, this line is the
   remedy it was always meant to be, and the director's session below is ungated. */
if (directorLogin.user && directorLogin.user.mustChange) await api("changePassword", { current: "FictionalStarter1", next: "FictionalDirector2" });
const deniedDefault = await api("adminImportPeople", { csv: "Email,SPILL member\na2-limited@example.org,Yes", apply: true });
const limited = await api("adminPerson", { username: "a2-limited@example.org" });
check("the default retains the existing super-only role boundary", deniedDefault.ok && deniedDefault.imported === 1
  && (deniedDefault.problems || []).some((s) => /SPILL role/.test(s)) && !limited.person?.profile?.spillRole, JSON.stringify(deniedDefault));

/* ---- and a director cannot hand out a door number ----
 *
 * The Wiscard field is `tone: "core"`, the registry's restriction for a value that grants
 * access, so the same upload in a director's hands — this session is the director created
 * above — leaves the column as it is and says so in the open, exactly as it does for the
 * SPILL role one check earlier. */
const doorDenied = await api("adminImportPeople", { csv: `Email,Wiscard #\n${memberA},999999`, apply: true });
check("a director's upload cannot set a Wiscard number, and says so in the open",
  (doorDenied.problems || []).some((x) => /Wiscard number/.test(x) && /super admin/.test(x)),
  JSON.stringify(doorDenied.problems));
const doorTarget = await api("adminPerson", { username: memberA });
check("…so no door number is on that person's record",
  !doorTarget.person?.profile?.wiscard, JSON.stringify(doorTarget.person?.profile));

console.log(results.join("\n"));
console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
