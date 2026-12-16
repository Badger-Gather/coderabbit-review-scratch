/* _probe_areaimport — the roster upload assigns a directorate on an EXACT match, and cannot be
 * used to hand one out.
 *
 * Nicholas settled this on 11 August 2026, choosing between two options put to him in these
 * words: "The upload sets the team when the directorate column matches one of the five exactly.
 * Faster onboarding, but a typo silently leaves someone with no team, which looks like a bug
 * rather than a missing step." He took that trade-off knowingly, over C's "no area at all until
 * a super sets one". So this file proves three separate things, and a green run means all three:
 *
 *   THE RULE          an exact, case-insensitive, trimmed match against the five area ids and
 *                     the five directorate titles assigns `profile.area`. NOTHING ELSE DOES —
 *                     and in particular the substring match is gone and stays gone. "not the
 *                     executive team, honestly" is the sentence that promoted somebody on the
 *                     running router before S2 was fixed; it is asserted here by name.
 *   NOT AN ESCALATION a DIRECTOR's upload never writes an area — not for somebody else, not for
 *                     themselves. adminImportPeople is `tier: "admin"` because uploading the
 *                     roster is a director's ordinary job; assigning a directorate is what
 *                     adminSetPersonArea is `tier: "super"` for, and a two-column CSV must not
 *                     be a way round it. Proved at the end by actually trying to edit the
 *                     Executive area's page afterwards, which is the thing the tier buys.
 *   NOT SILENT        a cell that named something outside the five is counted, listed by row and
 *                     written out in words — the trade-off he accepted is visible on the screen
 *                     rather than left as a person who quietly has no directorate. And a
 *                     director whose file WOULD have assigned one is told it did not.
 *
 * Driven against the real router and a real database, because reading the source is exactly what
 * missed S2 the first time.
 *
 * Needs a rig with a seeded super:  node ops/dev.mjs --seed
 *   SITE=http://127.0.0.1:8888 node ops/_probe_areaimport.mjs
 * A probe's result is what it prints.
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
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, save areas, set tiers and run the start-of-year changeover");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

const SUPER = "director@wisc.edu";          // the seeded build account; its tier is super
const DIR = "area-director@wisc.edu";       // fictional, created here, tier director
const STARTER = fx.DEMO_PASSWORD;
const DIR_PW = "area-dir-Start1";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
  return ok;
};
const bail = (why) => { console.log(` FAIL  ${why}`); console.log(`\n  ${pass} passed, ${fail + 1} failed\n`); process.exit(0); };

/* One session per jar, so the director's session and the super's are never confused for one
   another — which is the whole subject of this probe. */
async function post(jar, action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar.c ? { cookie: jar.c } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar.c = `bsi_sess=${m[1]}`;
  const out = await res.json();
  /* The notice gate refuses every other action until this account has agreed to the current
     one, so a rig that signs in and never agrees measures the gate rather than the upload. */
  if (action === "login" && out && out.ok) {
    if ((await post(jar, "noticeState")).outstanding) await post(jar, "acceptNotice");
  }
  return out;
}
const jarFor = () => ({ c: "" });
const csv = (rows) => `Email,Name,Permission,Directorate\n${rows.map((r) => r.join(",")).join("\n")}\n`;
const areaOf = async (jar, who) => ((await post(jar, "adminPerson", { username: who })) || {}).area;

console.log(`\nthe roster upload and the directorate assignment — ${SITE}\n${"=".repeat(70)}`);

const sup = jarFor();
await post(sup, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: STARTER,
                               name: "Demo Director", tier: "super", replace: true });
if (!(await post(sup, "login", { username: SUPER, password: STARTER })).ok) bail("could not sign in as the super admin");
/* CF-5, 21 November 2026 — the bootstrapped accounts carry must_change from the bootstrap
   password, and the router gate holds every non-remedy action until each chooses its own.
   Both admins complete the remedy here (changePassword is on the gate's allowlist); the
   STARTER password is not used again below. */
await post(sup, "changePassword", { current: STARTER, next: STARTER + "-chosen-1" });

/* The Web Administrator (WEB-ADMIN-TIER, 14 November 2026), bootstrapped second while the
   roster is still under the ceiling: the demotion at the end of this file is theirs to make,
   because a super admin no longer moves another super admin. The pinned account is the only
   one that can hold the tier at all, so it is the account used. */
const wa = jarFor();
await post(wa, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: "sinn@badgersupports.org", password: STARTER,
                              name: "Web Administrator", tier: "webadmin", replace: true });
if (!(await post(wa, "login", { username: "sinn@badgersupports.org", password: STARTER })).ok) bail("could not sign in as the web administrator");
await post(wa, "changePassword", { current: STARTER, next: STARTER + "-chosen-1" });

/* ---------------------------------------------------------------- the rule, on a super's file */
console.log("\nWhat a super's upload does with a Directorate cell");

const first = await post(sup, "adminImportPeople", {
  csv: csv([
    [`id@wisc.edu`, "By Id", "member", "programs"],
    [`title@wisc.edu`, "By Title", "member", "Wellness & Support"],
    [`case@wisc.edu`, "By Case", "member", "  ExEcUtIvE  "],
    [`typo@wisc.edu`, "By Typo", "member", "Executiv"],
    [`sub@wisc.edu`, "By Substring", "member", "not the executive team"],
    [`long@wisc.edu`, "By Longer", "member", "Business Development Team"],
    [`blank@wisc.edu`, "By Blank", "member", ""],
  ]),
  apply: false,
});
check("the dry run is understood", first.ok === true, JSON.stringify(first).slice(0, 200));

/* THE PREVIEW SHOWS THE ASSIGNMENT BEFORE ANYTHING IS WRITTEN. Everything else on this screen
   says what would change; an assignment that only appeared after Apply would be the one write
   nobody approved. */
const rowFor = (r, who) => (r.rows || []).find((x) => x.username === who) || {};
check("the dry run shows the directorate it would assign, beside the label",
  (rowFor(first, "title@wisc.edu").diff || []).some((d) => d.label === "Directorate page" && d.to === "Wellness & Support")
  || rowFor(first, "title@wisc.edu").state === "create",
  JSON.stringify(rowFor(first, "title@wisc.edu")).slice(0, 240));

const applied = await post(sup, "adminImportPeople", {
  csv: csv([
    [`id@wisc.edu`, "By Id", "member", "programs"],
    [`title@wisc.edu`, "By Title", "member", "Wellness & Support"],
    [`case@wisc.edu`, "By Case", "member", "  ExEcUtIvE  "],
    [`typo@wisc.edu`, "By Typo", "member", "Executiv"],
    [`sub@wisc.edu`, "By Substring", "member", "not the executive team"],
    [`long@wisc.edu`, "By Longer", "member", "Business Development Team"],
    [`blank@wisc.edu`, "By Blank", "member", ""],
  ]),
  apply: true,
});
check("the file applied", applied.ok === true && applied.imported === 7, JSON.stringify(applied).slice(0, 200));

check("an area id, exactly, assigns that directorate", (await areaOf(sup, "id@wisc.edu")) === "programs");
check("a directorate title, exactly, assigns it too", (await areaOf(sup, "title@wisc.edu")) === "wellness");
check("case and surrounding spaces do not decide it", (await areaOf(sup, "case@wisc.edu")) === "executive");
check("a near miss assigns nothing — one letter short is not a match",
  (await areaOf(sup, "typo@wisc.edu")) === "");
check("S2's own sentence assigns nothing — \"not the executive team\" is not a match",
  (await areaOf(sup, "sub@wisc.edu")) === "",
  "this is the substring escalation; a non-empty area here means it is back");
check("a cell that CONTAINS a title assigns nothing either",
  (await areaOf(sup, "long@wisc.edu")) === "");
check("a blank cell assigns nothing", (await areaOf(sup, "blank@wisc.edu")) === "");

/* --------------------------------------------------------------------------- and it says so */
console.log("\nWhat the file says about the cells that assigned nothing");

check("every non-match is counted", applied.areaNotSet === 3, JSON.stringify(applied.areaNotSetRows));
check("…and named by row", JSON.stringify(applied.areaNotSetRows) === JSON.stringify([5, 6, 7]),
  JSON.stringify(applied.areaNotSetRows));
check("…and written out, count first, with the rows in the sentence",
  /^3 people have no directorate set from this upload\./.test(applied.areaNotSetNote || "")
  && /rows 5, 6, 7/.test(applied.areaNotSetNote || ""),
  applied.areaNotSetNote);
check("…and the sentence lists all five names it matches against",
  ["Engagement", "Programs", "Wellness & Support", "Business Development", "Executive"]
    .every((t) => (applied.areaNotSetNote || "").includes(t)),
  applied.areaNotSetNote);
check("…and it is NOT in `problems` — a file with an unrecognised directorate is not a bad file",
  (applied.problems || []).length === 0, JSON.stringify(applied.problems));

/* ------------------------------------------------------------- an import tops up, never empties */
console.log("\nA second upload never takes a directorate away");

const again = await post(sup, "adminImportPeople", {
  csv: csv([[`id@wisc.edu`, "By Id", "member", "programs"]]), apply: true });
check("re-uploading the same row changes nothing and says nothing",
  again.unchanged === 1 && again.areaNotSet === 0 && (again.problems || []).length === 0,
  JSON.stringify(again).slice(0, 200));

await post(sup, "adminImportPeople", { csv: csv([[`id@wisc.edu`, "By Id", "member", ""]]), apply: true });
check("a blank cell does not clear an assigned directorate", (await areaOf(sup, "id@wisc.edu")) === "programs");
await post(sup, "adminImportPeople", { csv: csv([[`id@wisc.edu`, "By Id", "member", "Progams"]]), apply: true });
check("a misspelt cell does not clear one either", (await areaOf(sup, "id@wisc.edu")) === "programs");

/* --------------------------------------------------------- and it is not a way round the tier */
console.log("\nA director's upload, which is the whole point of the guard");

await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission,Starting password\n${DIR},Area Director,director,${DIR_PW}\n`, apply: true });
const dir = jarFor();
if (!(await post(dir, "login", { username: DIR, password: DIR_PW })).ok) bail("could not sign in as the director");
/* CF-5: the director completes the must-change remedy too; her later fresh sign-in below
   uses the chosen password. */
await post(dir, "changePassword", { current: DIR_PW, next: DIR_PW + "-chosen-1" });
check("the director is a director, not a super",
  (await post(dir, "adminSetTier", { username: DIR, tier: "super" })).ok === false);

const byDir = await post(dir, "adminImportPeople", {
  csv: csv([
    [DIR, "Area Director", "director", "Executive"],
    [`victim@wisc.edu`, "Some Body", "member", "Executive"],
  ]),
  apply: true,
});
check("a director may still upload the roster — the job the action exists for still works",
  byDir.ok === true, JSON.stringify(byDir).slice(0, 200));
check("A DIRECTOR CANNOT ASSIGN SOMEBODY ELSE A DIRECTORATE BY UPLOAD",
  (await areaOf(sup, "victim@wisc.edu")) === "",
  "an exact match on a director's file must assign nothing");
check("A DIRECTOR CANNOT ASSIGN THEMSELVES ONE EITHER — a self-import raises nothing",
  (await areaOf(sup, DIR)) === "",
  "this is S2 with the substring swapped for a spelling");
check("…and the label was still stored, because the Directorate column is still a roster field",
  String((((await post(sup, "adminPerson", { username: DIR })) || {}).person || {}).profile.directorate || "") === "Executive");

check("the director is told the column did nothing, by count", byDir.areaIgnored === 2, JSON.stringify(byDir.areaIgnoredRows));
check("…and by row", JSON.stringify(byDir.areaIgnoredRows) === JSON.stringify([2, 3]), JSON.stringify(byDir.areaIgnoredRows));
check("…in `problems`, where the Permission column's own refusal already is",
  (byDir.problems || []).some((p) => /Only a super admin can assign somebody to a directorate/.test(p)),
  JSON.stringify(byDir.problems));

/* THE TIER ITSELF, not the column. This is what the assignment buys, so this is what proves it
   was not handed out: the area gate in netlify/functions/api.mjs reads `profile.area` off the
   caller's own record. */
check("…and the page the assignment buys is still refused to them",
  (await post(dir, "adminSaveArea", { area: "executive", cards: [], tabs: [] })).ok === false,
  "a director whose upload named Executive must not be able to edit the Executive page");

/* THE DOOR NEXT TO THIS ONE. `adminSavePerson` is the other writer of a Directorate cell and is
   also `tier: "admin"` — it is the one-person edit form, and it was the FIRST of the two routes
   S2 was proved on. It must not have learned the upload's new trick: it builds its profile from
   FIELDS alone and `area` is not a FIELD (this backend refuses to start if one is declared), so
   there is nothing to write. Asserted rather than reasoned, because "by construction" is what
   the substring match was said to be too. */
const savedSelf = await post(dir, "adminSavePerson", { username: DIR, fields: { directorate: "Executive" } });
check("editing one person's Directorate still assigns nothing, on either the caller or the target",
  savedSelf.ok === true && (await areaOf(sup, DIR)) === "",
  JSON.stringify(savedSelf).slice(0, 200));

/* ---------------------------------------------------------------- the right caller, same file */
console.log("\nThe same file, uploaded by a super");

const bySuper = await post(sup, "adminImportPeople", {
  csv: csv([[DIR, "Area Director", "director", "Executive"]]), apply: true });
check("a super's upload of the identical row assigns it — the feature is not broken, only guarded",
  bySuper.ok === true && (await areaOf(sup, DIR)) === "executive");
check("…and it was reported as a change rather than written in silence",
  ((bySuper.rows || [])[0] || {}).state === "update"
  && (((bySuper.rows || [])[0] || {}).diff || []).some((d) => d.label === "Directorate page" && d.to === "Executive"),
  JSON.stringify((bySuper.rows || [])[0]).slice(0, 300));
check("…and nothing was flagged as ignored on a super's file", (bySuper.areaIgnored || 0) === 0);

const dir2 = jarFor();
await post(dir2, "login", { username: DIR, password: DIR_PW + "-chosen-1" });
check("…and now that same director really can edit the Executive page",
  (await post(dir2, "adminSaveArea", { area: "executive", cards: [], tabs: [] })).ok === true,
  "if this fails the assignment is not the thing the area tier reads");
check("…but still only their own", (await post(dir2, "adminSaveArea", { area: "programs", cards: [], tabs: [] })).ok === false);


/* ============================================================================================
   A4 · A PERMISSION CHANGE REACHES A SESSION THAT IS ALREADY OPEN — 20 August 2026.

   netlify/lib/auth.mjs's readSession() answers `t: rows[0].tier` off the SESSIONS row; `people`
   is joined only for `active`. So a tier written to `people` and not to `sessions` does not
   reach anybody who is already signed in. adminSetTier has run `UPDATE sessions SET tier` since
   it was written; the roster upload, which writes the same column on every row it touches, did
   not — so a super admin demoted by upload kept the super surface for as long as their session
   lasted, up to twelve hours, which is long enough to promote another account.

   H15 · AND A ROSTER FILE CANNOT SET A PASSWORD ON A SUPER ADMIN. adminResetPassword refuses
   exactly this and says so in MSG_SUPER_RESET; the import was a second, unguarded credential
   writer for the same table, so a director's two-column file could plant a starting password on
   the one account with nothing above it.

   THIS FILE, not ops/p2_accept.mjs, because both are about what one session can still do after
   another session's upload wrote something — the same subject as everything above — and because
   p2_accept ends by re-seeding the build account through `bootstrap`, whose CEILING is two
   people (netlify/functions/api.mjs). Four more accounts there push the roster past it, and
   bootstrap DELETES the account before it checks the ceiling, so the re-seed leaves no build
   account at all. Worth writing down: that trap is armed for anybody who adds a person to that
   file.
   ============================================================================================ */
console.log("\nWhat an upload does to a session that is already open");

const DEMOTE = "demote-me@wisc.edu", DEMOTE_PW = "demote-Start1";
const TARGET = "target-super@wisc.edu", TARGET_PW = "target-Start1";
const OWNPW = "own-password@wisc.edu", OWN_STARTER = "own-Start1", OWN_CHOSEN = "own-Chosen2";
const PLANTED = "planted-Start9";

await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission,Starting password\n` +
       `${DEMOTE},Demote Me,super,${DEMOTE_PW}\n` +
       `${TARGET},Target Super,super,${TARGET_PW}\n` +
       `${OWNPW},Own Password,member,${OWN_STARTER}\n`,
  apply: true });

const open = jarFor();
const demoteIn = await post(open, "login", { username: DEMOTE, password: DEMOTE_PW });
/* CF-5: the remedy first — yearSetup is exactly the kind of action the gate holds. */
if (demoteIn.ok) await post(open, "changePassword", { current: DEMOTE_PW, next: DEMOTE_PW + "-chosen-1" });
check("a super admin signs in and holds the super surface",
  demoteIn.ok === true
  && (await post(open, "yearSetup")).ok === true,
  "the start-of-year checklist is tier super — it is the surface being measured");

/* WEB-ADMIN-TIER (14 November 2026): the same file in a super admin's hands is now held —
   a super admin does not move another super admin, by upload any more than by Set Role —
   and the open session keeps the surface because nothing was written. The Web
   Administrator's upload of the identical file is the one that lands. */
const held = await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission\n${DEMOTE},Demote Me,member\n`, apply: true });
check("a super's file demoting another super admin is held, and the open session keeps the surface",
  held.ok === true && held.imported === 0 && (await post(open, "yearSetup")).ok === true,
  JSON.stringify(held).slice(0, 200));

const demoted = await post(wa, "adminImportPeople", {
  csv: `Email,Name,Permission\n${DEMOTE},Demote Me,member\n`, apply: true });
check("a Web Administrator's file demoting them is applied", demoted.ok === true && demoted.imported === 1,
  JSON.stringify(demoted).slice(0, 200));

check("and the session they already had is refused a super-only action straight away",
  (await post(open, "yearSetup")).ok !== true,
  "the demoted account kept the super surface on its open session — the same hole adminSetTier closed");

/* --------------------------------------------- H15 · the Starting password column ---------- */
console.log("\nWhat a director's file may do to a super admin's password");

const plantPreview = await post(dir, "adminImportPeople", {
  csv: `Email,Name,Starting password\n${TARGET},Target Super,${PLANTED}\n`, apply: false });
check("the PREVIEW says the column was refused, before anything is written",
  (plantPreview.problems || []).some((t) => /Starting password column was left as it is/.test(t)),
  JSON.stringify(plantPreview.problems || []).slice(0, 240));

const planted = await post(dir, "adminImportPeople", {
  csv: `Email,Name,Starting password\n${TARGET},Target Super,${PLANTED}\n`, apply: true });
check("and the write names the row rather than skipping it in silence",
  planted.superPasswordsIgnored === 1 && (planted.superPasswordsIgnoredRows || []).length === 1,
  JSON.stringify({ n: planted.superPasswordsIgnored, rows: planted.superPasswordsIgnoredRows }));

check("the planted password does not sign anybody in as the super admin",
  (await post(jarFor(), "login", { username: TARGET, password: PLANTED })).ok !== true,
  "a director's spreadsheet set a super admin's password");
check("…and the super admin's own starting password still works",
  (await post(jarFor(), "login", { username: TARGET, password: TARGET_PW })).ok === true,
  "the guard removed the account's real credential instead of refusing the file's");

/* WEAKEN THE GUARD, DO NOT DELETE THE FEATURE. The same file from a SUPER must still land, or
   this is a check an import that refuses everybody would pass. */
const bySuperPlant = await post(sup, "adminImportPeople", {
  csv: `Email,Name,Starting password\n${TARGET},Target Super,${PLANTED}\n`, apply: true });
check("a SUPER admin's file may still set a super admin's password",
  bySuperPlant.ok === true && !bySuperPlant.superPasswordsIgnored
  && (await post(jarFor(), "login", { username: TARGET, password: PLANTED })).ok === true,
  JSON.stringify({ ignored: bySuperPlant.superPasswordsIgnored }));

/* ------------------- H15 · and must_change belongs to somebody with no password of their own */
const owner = jarFor();
await post(owner, "login", { username: OWNPW, password: OWN_STARTER });
check("a member chooses their own password",
  (await post(owner, "changePassword", { current: OWN_STARTER, next: OWN_CHOSEN })).ok === true);

await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission,Starting password\n${OWNPW},Own Password,member,${OWN_STARTER}\n`,
  apply: true });
const ownRow = ((await post(sup, "adminRoster", {})).roster || []).find((r) => r.username === OWNPW) || {};
check("re-uploading the roster does not send somebody who has their own password to the change-password screen",
  ownRow.mustChange === false,
  `mustChange is ${JSON.stringify(ownRow.mustChange)} — the whole organisation would meet that screen on every re-upload`);
check("…and the password they chose still signs them in",
  (await post(jarFor(), "login", { username: OWNPW, password: OWN_CHOSEN })).ok === true);

/* ---------------------------------------------------------------- several SPILL roles (MR-2 to MR-5)
   His addendum of 4 October 2026: "A person must be able to hold Response Coordinator and Student
   Supporter at the same time", and "a later single-role import never silently erases other roles.
   The import preview shows what it would add and what it would remove." The flows the demo's walk
   proves in a browser, here against the real router and a real database. Every person is fictional. */
console.log("\nSeveral SPILL roles, kept together");
const ROLES = "roles@wisc.edu", ROLES_PW = "roles-Start-1";
const roleCsv = (cell) => `Email,Name,Permission,SPILL role\n${ROLES},Role Holder,member,${cell}\n`;
await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission,SPILL role,Starting password\n${ROLES},Role Holder,member,Student Supporter,${ROLES_PW}\n`, apply: true });
const rolesOf = async () => ((((await post(sup, "adminPerson", { username: ROLES })) || {}).person || {}).profile || {}).spillRole || "";
/* THE SIX ROLES, his ruling of 9 October 2026. Every value below is a role's own name or a spelling
   store.mjs reads as one — "Student Supporter" is how every record saved before that date spells
   SPILL Student Supporter — and the general "Coordinator" is no role at all. */
const SS = "SPILL Student Supporter", RC = "SPILL Response Coordinator";
check("a person starts with one role, stored under its new name", (await rolesOf()) === SS, await rolesOf());
await post(sup, "adminSavePerson", { username: ROLES, fields: { spillRole: "Response Coordinator; student supporter" } });
check("the editor's set holds both, in the roster's order", (await rolesOf()) === `${RC}, ${SS}`, await rolesOf());
await post(sup, "adminSavePerson", { username: ROLES, fields: { pronouns: "Ze/Zir" } });
check("an unrelated save keeps both", (await rolesOf()) === `${RC}, ${SS}`, await rolesOf());
const oneDry = await post(sup, "adminImportPeople", { csv: roleCsv("Student Supporter"), apply: false });
check("a single-role file in the old spelling changes nothing: it adds, it never erases", rowFor(oneDry, ROLES).state === "nochange",
  JSON.stringify(rowFor(oneDry, ROLES).diff));
const rplDry = await post(sup, "adminImportPeople", { csv: roleCsv(SS), apply: false, spillMode: "replace" });
const rplD = (rowFor(rplDry, ROLES).diff || []).find((d) => d.removes) || {};
check("replace mode's preview names the role it would remove", JSON.stringify(rplD.removes) === JSON.stringify([RC]), JSON.stringify(rplD));
const addDry = await post(sup, "adminImportPeople", { csv: roleCsv("SPILL Operations Coordinator"), apply: false });
const addD = (rowFor(addDry, ROLES).diff || []).find((d) => d.adds) || {};
check("add mode's preview names the role it would add, and removes none",
  JSON.stringify(addD.adds) === '["SPILL Operations Coordinator"]' && !(addD.removes || []).length, JSON.stringify(addD));
const genDry = await post(sup, "adminImportPeople", { csv: roleCsv("Coordinator"), apply: false });
check("the general Coordinator is no SPILL role: a file naming it changes nothing and says so",
  rowFor(genDry, ROLES).state === "nochange" && /is not a SPILL role/.test(JSON.stringify(rowFor(genDry, ROLES).tidied || [])),
  JSON.stringify(rowFor(genDry, ROLES)).slice(0, 300));
await post(sup, "adminImportPeople", { csv: roleCsv("Student Supporter"), apply: true });
check("…and applying the single-role file keeps both", (await rolesOf()) === `${RC}, ${SS}`, await rolesOf());
const expRow = (((await post(sup, "adminRosterExport", {})).rows) || []).find((r) => r.username === ROLES) || {};
check("the roster export carries both", expRow.spillRole === `${RC}, ${SS}`, JSON.stringify(expRow.spillRole));
check("roles.add adds one and keeps the rest",
  (await post(sup, "adminSavePerson", { username: ROLES, roles: { spillRole: { add: ["SPILL Operations Coordinator"] } } })).ok
  && (await rolesOf()) === `SPILL Operations Coordinator, ${RC}, ${SS}`, await rolesOf());
check("roles.remove removes only that one, named the short way",
  (await post(sup, "adminSavePerson", { username: ROLES, roles: { spillRole: { remove: ["Operations Coordinator"] } } })).ok
  && (await rolesOf()) === `${RC}, ${SS}`, await rolesOf());
const badRole = await post(sup, "adminSavePerson", { username: ROLES, roles: { spillRole: { add: ["Wizard"] } } });
check("an unknown role is refused in words", !badRole.ok && /SPILL role/.test(badRole.error || ""), badRole.error);
const genRole = await post(sup, "adminSavePerson", { username: ROLES, roles: { spillRole: { add: ["Coordinator"] } } });
check("…and so is the general Coordinator, which names no role", !genRole.ok && /SPILL role/.test(genRole.error || "")
  && (await rolesOf()) === `${RC}, ${SS}`, genRole.error);
const dirTry = await post(dir, "adminSavePerson", { username: ROLES, roles: { spillRole: { remove: ["Response Coordinator"] } } });
check("who may assign a role has not changed: a director's roles.remove is named back, not applied",
  (dirTry.ignored || []).length === 1 && (await rolesOf()) === `${RC}, ${SS}`, JSON.stringify(dirTry));
const OLD = "roles-old@wisc.edu";
await post(sup, "adminImportPeople", { csv: `Email,Name,Permission,SPILL role\n${OLD},Role Holder Old,member,Technical Coordinator\n`, apply: true });
await post(sup, "adminMergePeople", { keep: ROLES, absorb: OLD });
check("a merge keeps both accounts' roles", (await rolesOf()) === `${RC}, SPILL Technical Coordinator, ${SS}`, await rolesOf());
const hist = ((await post(sup, "adminEdits", { what: "adminSavePerson", limit: 50 })).edits || []).filter((e) => e.target === ROLES);
check("a history row's before and after name the same fields",
  hist.length > 0 && hist.every((e) => JSON.stringify(Object.keys(e.prev || {}).sort()) === JSON.stringify(Object.keys(e.next || {}).sort())),
  JSON.stringify(hist.map((e) => [e.prev, e.next])).slice(0, 300));
check("…and carries the person's name for the sentence", hist.some((e) => e.target_name === "Role Holder"), JSON.stringify(hist.map((e) => e.target_name)));
/* PLAT-C4, 25 October 2026 — several action names in one read: Recognition's own history asks once, not once an action. */
{
  const one = async (what) => (await post(sup, "adminEdits", { what, limit: 1 })).total;
  const both = await post(sup, "adminEdits", { whats: "adminSavePerson, adminMergePeople", limit: 500 });
  const acts = new Set((both.edits || []).map((e) => e.action));
  const nSave = await one("adminSavePerson"), nMerge = await one("adminMergePeople");
  check("one read names several actions: it returns those two and no other, newest first, and counts both",
    both.ok === true && acts.size === 2 && acts.has("adminSavePerson") && acts.has("adminMergePeople")
      && nSave > 0 && nMerge > 0 && both.total === nSave + nMerge
      && (both.edits || []).every((e, i, a) => i === 0 || String(a[i - 1].ts) >= String(e.ts)),
    JSON.stringify({ acts: [...acts], total: both.total, nSave, nMerge }));
}
await post(sup, "adminSavePerson", { username: ROLES, roles: { spillRole: { remove: ["Student Supporter", "Technical Coordinator"] } } });
const holder = jarFor();
check("the person signs in", (await post(holder, "login", { username: ROLES, password: ROLES_PW })).ok === true);
/* CF-5: the remedy, so the two answers below measure the role and not the gate. */
await post(holder, "changePassword", { current: ROLES_PW, next: ROLES_PW + "-chosen-1" });
check("access follows the role that is left: the Response Coordinator's desk opens", (await post(holder, "spillDesk", {})).ok === true);
check("training still answers for them", (await post(holder, "trainingPlan", {})).ok === true);

/* ---------------------------------------------- PW-GEN · six generated digits as a starting password (8 Oct 2026)
   His ask: a Generate button that makes six digits for a new account's starting password. The page draws them by
   sixDigitCode()'s rule (100000 plus a number below 900000); this proves the server takes such a code through the
   same import both Add an Account screens use, signs the person in with it, sends them to choose their own, and
   never hands the digits back. */
const PWGEN = "pwgen-start@wisc.edu", PWGEN_CODE = "730514";
const pwg = await post(sup, "adminImportPeople", {
  csv: `Email,Name,Permission,Starting password\n${PWGEN},Generated Start,member,${PWGEN_CODE}\n`, apply: true, only: [PWGEN] });
check("PW-GEN: an account added with six generated digits as its starting password is created", pwg.ok === true,
  JSON.stringify(pwg).slice(0, 300));
check("PW-GEN: …and the reply never carries the digits back", !JSON.stringify(pwg).includes(PWGEN_CODE));
check("PW-GEN: the six digits sign them in",
  (await post(jarFor(), "login", { username: PWGEN, password: PWGEN_CODE })).ok === true);
const pwgRow = ((await post(sup, "adminRoster", {})).roster || []).find((r) => r.username === PWGEN) || {};
check("PW-GEN: …and they are sent to choose their own", pwgRow.mustChange === true, JSON.stringify(pwgRow.mustChange));

/* ---------------------------------------------- SOY-SPILL-ROLES · the year's People sheet sets SPILL roles (10 Oct 2026)
   His pick, "Replace; None clears (Recommended)". The Start of Year Wizard sends its People sheet as a replace
   (ops/p3_yearsetup.mjs proves it asks): the roles a cell names are the person's whole set, the word None takes every
   one off, and a blank cell keeps what is held. Last year's three SPILL members, then this year's sheet, through the
   importer the wizard calls, and then Badger SPILL's sign-in. Every person is fictional. */
console.log("\nThe year's People sheet sets each member's SPILL roles");
const SOY_MOVED = "soy-moved@wisc.edu", SOY_LEFT = "soy-left@wisc.edu", SOY_KEPT = "soy-kept@wisc.edu";
const SOY_PW = "soy-spill-Start-1", SOY_OWN = "soy-spill-Own-22";
await post(sup, "adminImportPeople", { apply: true, csv: "Email,Name,Permission,SPILL role,Starting password\n" +
  `${SOY_MOVED},Moved Supporter,member,${SS},${SOY_PW}\n${SOY_LEFT},Left Coordinator,member,${RC},${SOY_PW}\n` +
  `${SOY_KEPT},Kept Supporter,member,${SS},${SOY_PW}\n` });
const spillOf = async (who) => ((((await post(sup, "adminPerson", { username: who })) || {}).person || {}).profile || {}).spillRole || "";
check("SOY-SPILL-ROLES: last year's three SPILL members",
  (await spillOf(SOY_MOVED)) === SS && (await spillOf(SOY_LEFT)) === RC && (await spillOf(SOY_KEPT)) === SS);
const yearSheet = "Email,Name,Permission,SPILL role\n" +
  `${SOY_MOVED},Moved Supporter,member,${RC}\n${SOY_LEFT},Left Coordinator,member,None\n${SOY_KEPT},Kept Supporter,member,\n`;
const removesOf = (r, who) => ((rowFor(r, who).diff || []).find((d) => d.removes) || {}).removes || [];
const soyDry = await post(sup, "adminImportPeople", { csv: yearSheet, apply: false, spillMode: "replace" });
check("SOY-SPILL-ROLES: the review names the role the moved member loses",
  JSON.stringify(removesOf(soyDry, SOY_MOVED)) === JSON.stringify([SS]), JSON.stringify(rowFor(soyDry, SOY_MOVED).diff));
check("SOY-SPILL-ROLES: …and the role None takes off the member who left",
  JSON.stringify(removesOf(soyDry, SOY_LEFT)) === JSON.stringify([RC]) && rowFor(soyDry, SOY_LEFT).state === "update",
  JSON.stringify(rowFor(soyDry, SOY_LEFT)).slice(0, 300));
check("SOY-SPILL-ROLES: a blank cell changes nothing", rowFor(soyDry, SOY_KEPT).state === "nochange",
  JSON.stringify(rowFor(soyDry, SOY_KEPT)).slice(0, 300));
check("SOY-SPILL-ROLES: …and the review wrote nothing", (await spillOf(SOY_MOVED)) === SS && (await spillOf(SOY_LEFT)) === RC);
const soyAdd = await post(sup, "adminImportPeople", { csv: yearSheet, apply: false, spillMode: "add" });
check("SOY-SPILL-ROLES: the same file through Import Roster with Add removes nothing; None reads as blank there",
  [SOY_MOVED, SOY_LEFT, SOY_KEPT].every((w) => !removesOf(soyAdd, w).length) && rowFor(soyAdd, SOY_LEFT).state === "nochange",
  JSON.stringify((soyAdd.rows || []).map((x) => [x.username, x.state, x.diff])).slice(0, 300));
const soyDir = await post(dir, "adminImportPeople", { csv: yearSheet, apply: true, spillMode: "replace" });
check("SOY-SPILL-ROLES: a director's sheet takes no SPILL role off, and says so",
  (await spillOf(SOY_LEFT)) === RC && (await spillOf(SOY_MOVED)) === SS
    && /The SPILL role column was left as it is/.test(JSON.stringify(soyDir.problems || [])),
  JSON.stringify(soyDir.problems || soyDir).slice(0, 300));
const soyRun = await post(sup, "adminImportPeople", { csv: yearSheet, apply: true, spillMode: "replace" });
check("SOY-SPILL-ROLES: a super admin's sheet applies", soyRun.ok === true, JSON.stringify(soyRun).slice(0, 200));
check("SOY-SPILL-ROLES: the moved member holds only the new role", (await spillOf(SOY_MOVED)) === RC, await spillOf(SOY_MOVED));
check("SOY-SPILL-ROLES: the member marked None holds none", (await spillOf(SOY_LEFT)) === "", await spillOf(SOY_LEFT));
check("SOY-SPILL-ROLES: the blank cell kept the role held", (await spillOf(SOY_KEPT)) === SS, await spillOf(SOY_KEPT));
const soyAgain = await post(sup, "adminImportPeople", { csv: yearSheet, apply: false, spillMode: "replace" });
check("SOY-SPILL-ROLES: the same sheet a second time changes nothing",
  [SOY_MOVED, SOY_LEFT, SOY_KEPT].every((w) => rowFor(soyAgain, w).state === "nochange"),
  JSON.stringify((soyAgain.rows || []).map((x) => [x.username, x.state])));
/* Badger SPILL's sign-in, step 2, as spill-sso.html sends it. A starting password does not open it, so each member
   chooses their own first, which is what makes the refusal below about the role and nothing else. */
const soySso = async (who) => {
  const j = jarFor();
  await post(j, "login", { username: who, password: SOY_PW });
  await post(j, "changePassword", { current: SOY_PW, next: SOY_OWN });
  await post(j, "login", { username: who, password: SOY_OWN });
  return post(j, "spillSsoAuthorize", { client: "badger-spill", redirect: "http://localhost:8888/api/auth/callback",
    state: "soy-spill-roles-state-01", challenge: "C".repeat(43) });
};
const leftSso = await soySso(SOY_LEFT), movedSso = await soySso(SOY_MOVED);
check("SOY-SPILL-ROLES: the member marked None cannot sign in to Badger SPILL",
  leftSso.ok === false && leftSso.noSpillRole === true, JSON.stringify(leftSso).slice(0, 200));
check("SOY-SPILL-ROLES: …while the moved member still can",
  movedSso.ok === true && !!(movedSso.formPost && movedSso.formPost.fields.code), JSON.stringify(movedSso).slice(0, 200));

console.log(`\n  ${pass} passed, ${fail} failed\n`);
