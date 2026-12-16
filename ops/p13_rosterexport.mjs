/* Export the roster, upload it again, and lose nothing.
 *
 * WHY THIS EXISTS. Export roster wrote nine headers typed by hand and three of them matched no
 * column the importer knows — the importer lowercases and trims a header, it does not strip
 * underscores, so `roster_name` and `role_level` matched nothing and `last_sign_in` is not a
 * field. A role level edited in the exported file was dropped in silence on the way back in,
 * and eighteen fields were never in the file to edit. Nothing failed. Nothing went red.
 *
 * WHAT NO OTHER CHECK COVERS. `adminRosterExport` is the newest action and every gate that
 * touched it drove the Mock in a browser. The Mock is not Postgres: a `profile` column arrives
 * here as jsonb, `active` as a real boolean, and `name` with the brackets a nickname lives in.
 * This suite drives the deployed function against a real database, which is the half that
 * ships.
 *
 * THE ASSERTION THAT MATTERS is the last one: seed a person with a value in EVERY field, export,
 * build the file, upload it, and require the review to report NO CHANGES. A round trip that
 * loses a field reports that field as a change, so "no changes" is the only statement that
 * covers all twenty-two of them at once and cannot be satisfied by a partial export.
 *
 * Run:  SITE=http://127.0.0.1:8888 node ops/p13_rosterexport.mjs
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, export it and import it again");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

const { FIELDS, templateCsv } = await import("../netlify/lib/fields.mjs");
/* THE REAL QUOTER, 29 August 2026 — and it is the reason this suite went green through a
   regression it is named after. It used to assemble the file with a `cell` of its own that
   quoted and nothing else, so the file it round-tripped was not the file the site produces:
   since 28 August every export puts a leading apostrophe on a cell that would open a formula,
   and nothing took it off on the way back in. A member's Instagram handle came home as
   `'@katiebell` and this check said "the round trip changes nothing". */
const { csvCell } = await import("../netlify/lib/csv.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nThe roster export, and uploading it again — ${SITE}\n${"=".repeat(64)}`);

let COOKIE = "";
async function api(action, body = {}) {
  const r = await fetch(`${SITE}/api`, { method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}) },
    body: JSON.stringify({ action, ...body }) });
  const set = r.headers.get("set-cookie");
  if (set) COOKIE = set.split(";")[0];
  return r.json();
}

/* ---- 0 · the tier is the server's, not the screen's ---- */
const refused = await api("adminRosterExport", {});
check("signed out, the export is refused", refused && refused.ok !== true,
      JSON.stringify(refused).slice(0, 160));

const USER = "build@wisc.edu";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const inRes = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
check("signed in as the seeded director", inRes && inRes.ok === true, JSON.stringify(inRes).slice(0, 200));
/* The notice gate answers first, or every assertion below fails in the words of the notice and
   reads exactly like the export being broken. */
if ((await api("noticeState")).outstanding) await api("acceptNotice");
/* CF-5, 21 November 2026: the seeded director signs in on the demo password, which now stands
   as a must-change, and the router gate lets a must-change session do nothing but change it.
   The remedy is completed here, once, as a member would; the sections below then run on the
   chosen password. The bootstrap above re-seeds the account on every run, so the next run
   starts from the demo password again. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });

/* ---- 1 · one person carrying a value in every field the upload accepts ---- */
const TARGET = "roundtrip@wisc.edu";
/* Already NORMALISED on purpose. The importer tidies a graduation, a phone and a payroll slot on
   the way in; seeding untidy values would make the round trip report a change that is the tidy
   doing its job, not the export losing something. What is under test here is loss, not tidying —
   ops/p9_importtidy.mjs owns the tidying. */
const SEED = {
  username: TARGET, name: "Katherine (Katie) Bell", tier: "member", active: "TRUE",
  memberType: "Staff", status: "Active", internalTitle: "Coordinator of Nothing",
  /* SPILL-INTRANET, 9 Oct 2026: the six SPILL roles are stored by their full names, so the old "Student Supporter"
     comes back as "SPILL Student Supporter" — tidying, not loss — and the seed carries the stored spelling. */
  directorate: "Programs", roleLevel: "Coordinator", spillRole: "SPILL Student Supporter",
  gssfTitle: "Programme Coordinator", psgSlot: "M 5:00", peerFacilitator: "Yes",
  payrollSlot: "01 ED", workdayId: "123456", minHrs: "5", maxHrs: "10",
  /* THE WISCARD NUMBER, ADDED HERE 15 NOVEMBER 2026, the day after the field itself. The same
     story as the biography below: the registry gained `wiscard` and this table did not, so the
     seed sent `undefined` and the comparison read `"" not "undefined"` — the check doing its
     job. The seed upload runs as the super, so the field's core-toned gate lets the value
     through and the number round-trips like any other; ops/p2_accept.mjs owns the proof that
     a director's upload cannot set it. */
  wiscard: "654321",
  /* THE SUPPORTER ID, ADDED HERE 21 NOVEMBER 2026, the day the field joined the registry in
     the CF pass (CF-28). The same story as the wiscard number above: the registry gained
     `supporterId` and this table did not, so the seed sent `undefined` and the comparison
     read `"" not "undefined"` — the check doing its job. */
  supporterId: "1042",
  pronouns: "she/her", phone: "(608) 555-0100", expectedGrad: "Spring 2029",
  /* FOOD PREFERENCES, ADDED HERE 21 NOVEMBER 2026, the day the field joined the registry in
     the CF pass (CF-14) — it had been a workbook answer Connect stored nowhere. The same
     story as the supporter id above. */
  foodPreferences: "Vegetarian; no peanuts",
  /* THREE OF THESE OPEN A SPREADSHEET FORMULA, on purpose, 29 August 2026. A handle begins `@`,
     a majors cell somebody has emptied reads `- none -`, and a fun fact is free text a member
     owns. The export guards all three with a leading apostrophe; if nothing takes it off again
     the round trip below reports three changes, which is what it did before csvUncell existed.
     They are still NORMALISED values — the tidying is ops/p9_importtidy.mjs's subject, and what
     is under test here is loss. */
  /* AM7-16, 5 Oct 2026: LinkedIn now takes only a profile address on linkedin.com (a bare "katie-bell" names no site and
     is left out), so the fixture carries one; the handle still opens with `@` */
  tshirt: "M", majors: "- none -", instagram: "@katiebell", linkedin: "https://www.linkedin.com/in/katie-bell",
  funFact: "=1+2 lakes in Dane County", favProgram: "Craft Nights",
  /* THE BIOGRAPHY, ADDED HERE 15 SEPTEMBER 2026, the day after the field itself. The registry
     gained `bio` and this table did not, so the seed sent `undefined`, the cell went out empty,
     and the comparison below read `"" not "undefined"` — the check above did its job and named
     a field the fixture had never exercised, which is exactly what it was calibrated for.
     A SENTENCE WITH COMMAS IN IT, on purpose. fields.mjs states that "the CSV holds a paragraph
     in one quoted cell perfectly well"; that was a claim and this is the measurement. */
  bio: "Katie coordinates nothing in particular, which she does well. Outside it she reads, walks the lakeshore path, and makes a lot of soup.",
  /* PROF DEV INTERESTS, ADDED HERE 15 NOVEMBER 2026, the day the field joined the pass.
     The same story as wiscard and bio above: the registry gained `profDevInterests` and this
     table did not, so the seed sent `undefined` and the comparison read `"" not "undefined"`.
     Two tags from the fixed list, in the list's own order, so the importer's canonical word
     (tags joined with ", " in vocabulary order) is the value that went in. */
  profDevInterests: "COMM, PSYCH",
  /* THE TWO FOOD FIELDS, ADDED HERE 23 NOVEMBER 2026, the day they joined the registry with
     the Leadership Onboarding form port. The same story as wiscard, bio and profDevInterests
     above: the registry gained `foodPreferences` and `foodAllergies` and this table did not,
     so the seed sent `undefined` for both. A preference carrying a comma (one quoted cell,
     like the biography), and the allergen half in the plain shape the form collects it. */
  foodPreferences: "Pepperoni, extra cheese; oatmeal raisin cookies",
  foodAllergies: "Peanuts",
};
const cell = csvCell;
const seedCsv = templateCsv() + FIELDS.map((f) => cell(SEED[f.key])).join(",") + "\n";
const seeded = await api("adminImportPeople", { csv: seedCsv, apply: true, only: [TARGET] });
check("the person was created with every field filled in", seeded && seeded.ok === true,
      JSON.stringify(seeded).slice(0, 300));

/* ---- 2 · what the export returns ---- */
const exp = await api("adminRosterExport", {});
check("the export answers", exp && exp.ok === true, JSON.stringify(exp).slice(0, 200));
const row = ((exp && exp.rows) || []).find((r) => r.username === TARGET);
check("it carries the person", !!row, `rows: ${((exp && exp.rows) || []).length}`);

if (row) {
  const missing = FIELDS.filter((f) => f.key !== "startingPassword" && !(f.key in row)).map((f) => f.key);
  check("every field the upload accepts is a key on the row", missing.length === 0, missing.join(" "));
  check("the starting password is NOT in the response", !("startingPassword" in row),
        "a password the site scrambled on arrival cannot be read back, and must not look as if it can");
  /* shownName() would hand back "Katie Bell". Re-importing THAT erases the real name, which is
     the exact loss this action exists to close. */
  check("the name is the stored one, brackets and all", row.name === SEED.name, row.name);
  check("active is a boolean, not the string a cell holds", typeof row.active === "boolean", String(row.active));
  /* AND EVERY VALUE, not only every key. A field dropped from the export is INVISIBLE to the
     round trip below: a missing column is a blank cell, and a blank cell never replaces what is
     stored, so the upload reports no change and the loss reads as success. Proved by breaking
     it — removing `pronouns` from the export left "the round trip changes nothing" green. The
     file has to be checked for what is IN it, not only for what it can be fed back into. */
  const wrong = FIELDS.filter((f) => !f.core && String(row[f.key] == null ? "" : row[f.key]) !== String(SEED[f.key]))
                      .map((f) => `${f.key}: "${row[f.key]}" not "${SEED[f.key]}"`);
  check("every field comes back out carrying the value that went in", wrong.length === 0, wrong.join(" | "));
}

/* ---- 3 · the file, and uploading it again ---- */
const rows = (exp && exp.rows) || [];
const csv = [FIELDS.map((f) => cell(f.label)).join(",")].concat(rows.map((r) =>
  FIELDS.map((f) => f.key === "startingPassword" ? ""
    : f.key === "active" ? (r.active ? "TRUE" : "FALSE")
    : cell(r[f.key])).join(","))).join("\n") + "\n";

check("the file's header line IS the upload template's", csv.split("\n")[0] + "\n" === templateCsv(),
      csv.split("\n")[0]);

const back = await api("adminImportPeople", { csv, apply: false });
check("the upload reads the exported file", back && back.ok === true, JSON.stringify(back).slice(0, 200));
const unknown = (back.problems || []).filter((p) => /is not a field this site knows/.test(p));
check("no column in it is unrecognised", unknown.length === 0, unknown.join(" | "));
check("every row is accounted for", (back.rows || []).length === rows.length,
      `${(back.rows || []).length} read against ${rows.length} exported`);

const mine = (back.rows || []).find((r) => r.username === TARGET) || {};
check("the round trip changes nothing about the person",
      (mine.changes || []).length === 0 && mine.state !== "reject",
      `state ${mine.state} · ${(mine.changes || []).join(", ")} · ${(mine.reason || "")}`);
check("...and nobody else moved either",
      (back.rows || []).every((r) => (r.changes || []).length === 0),
      (back.rows || []).filter((r) => (r.changes || []).length).map((r) => `${r.username}: ${r.changes.join(",")}`).join(" | "));

/* ---- 4 · the browser's writer is derived, not typed ---- */
const app = fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "app.js"), "utf8");
check("app.js builds the header from the field registry",
      /function rosterCSV[\s\S]{0,900}?FIELD_REG\.fields/.test(app),
      "if this fails the two ends can drift again — a hand-typed header is what broke it");
check("the nine hand-typed headers are gone",
      !app.includes('"roster_name"') && !app.includes('"last_sign_in"'),
      "the old header list is still in app.js");

console.log(`\n${pass} passed, ${fail} failed\n`);
