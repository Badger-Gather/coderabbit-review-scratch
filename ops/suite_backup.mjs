/* B-06 · THE BACKUP AND THE RESTORE, ON A DATABASE WITH SOMETHING IN IT
 * =============================================================================
 * 4 September 2026. This file exists because the proof that already existed was taken on a
 * near-empty database and therefore proved nothing about the two things that actually break.
 * `ops/suite_lists.mjs` §D drove one announcement, one override and one completion through a
 * download and a restore, byte-compared the stores, and reported green — on a database whose
 * whole backup was about 30 KB. Every assertion in that section is carried here unchanged,
 * and none of them could ever have failed the way the live site fails:
 *
 *   · the router refuses any request body over 1 MB before dispatch, and the restore posted
 *     the entire file as one body. A real backup is megabytes: `resources` alone is a 490 KB
 *     kv row and every director-tier save of it stores ANOTHER whole copy under `resver:NNNN`,
 *     twelve deep. So the way back from a mistake could never have run on the live site, and
 *     the sentence the director would have read is "That was too large to send. If you were
 *     adding a photo, try a smaller one."
 *   · the write was DELETE-then-per-row-INSERT over a per-statement HTTP driver inside one
 *     function invocation. Thirty rows finish; four thousand do not.
 *
 * SO THE FIRST THING THIS SUITE DOES IS FILL A DATABASE: a real roster, the shipped resource
 * list saved often enough to hold twelve stored versions of itself, photos, announcements,
 * events and a year of training progress. The size it reaches is PRINTED and ASSERTED — a run
 * whose backup came out under a megabyte has not tested anything here and says so under its
 * own name rather than passing.
 *
 *   SITE=http://127.0.0.1:8901 node ops/suite_backup.mjs
 *
 * Prints "N passed, M failed" and exits non-zero only on a failure — the stdout is the result.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REPO = path.join(ROOT, "repo");
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. This is the worst of the seventeen: it bootstraps with `replace: true`,
   fills the database it is pointed at with a whole fictional roster, then calls
   adminRestoreBackup, which rewrites every row. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of "
  + "fictional people, save the resource list twelve times, then take a backup and RESTORE it, which "
  + "rewrites every person row");

/* THE LABEL IS READ FROM THE FILE THAT OWNS IT, not restated here. netlify/lib/editlog.mjs's
   LABEL is the one copy of these words and ops/p5_editlog.mjs already requires the browser's
   half to match it exactly; a third copy in this file would be a third thing to keep in step,
   and it would turn a wording change into a red suite that names the wrong defect. What is
   asserted is what actually matters: the row carries THAT label rather than the name derived
   from the action, which is what a labelled export means. An action with no entry of its own
   reads back through derivedLabel() as "Previous backup" — three words that say nothing about a
   copy of every person's roster row leaving the building — so the entry being PRESENT is half
   of this assertion and is checked rather than assumed. */
const { LABEL: EDIT_LABEL } = await import(path.join(ROOT, "netlify", "lib", "editlog.mjs"));
const PREV_LABEL = EDIT_LABEL.adminPreviousBackup || "";
/* The field registry, read from the file that owns it: AUDIT-4 builds a file in the shape the backup had before it
   carried whole profiles, and that shape was the registry's fields plus `area` and `grants`. */
const { FIELDS } = await import(path.join(ROOT, "netlify", "lib", "fields.mjs"));
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }
const USER = "director@wisc.edu";
const PORTRAIT_THUMB = "data:image/jpeg;base64," + "QUFB".repeat(100);
const PORTRAIT_LARGE = "data:image/jpeg;base64," + "QUFB".repeat(10000);

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

/* THE SAME ROWS, WHATEVER ORDER THEIR KEYS ARRIVED IN — and this is what "row for row" has to
   mean here. The copy a restore saves of the site lives in `kv`, `kv.value` is `jsonb`, and
   Postgres stores an object's keys in ITS order rather than the one it was handed. So a file
   that IS the site, taken out of that row, carries the same fields in a different order, and a
   comparison on the bytes would report every row in it as different. The rows are the same rows;
   what changed is the spelling of the container. netlify/actions/content.mjs's sameRow() draws
   the same line for the same reason — and it did not, until this case was driven. */
const canon = (v) => Array.isArray(v) ? v.map(canon)
  : (v && typeof v === "object")
    ? Object.keys(v).sort().reduce((o, k) => { o[k] = canon(v[k]); return o; }, {})
    : v;
const sameRows = (x, y) => JSON.stringify(canon(x)) === JSON.stringify(canon(y));

/* One jar per principal. The suite drives four at once — the super admin doing the restore, a
   member whose device is remembered, a member who is demoted by the file, and a member whose
   only job is to have training progress — and a single shared cookie would make every
   assertion about "whose session ended" meaningless. */
const jars = {};
/* CF-5, 21 November 2026 — every account here arrives on a starting password, so
   must_change stands and the router gate holds every non-remedy action until the
   person chooses their own. The login branch below completes the remedy on a
   first sign-in (changePassword is on the gate's allowlist) and remembers the
   chosen password — in this Map only, never in a fixture — so a later sign-in
   uses the word that now works. A restore can put an account back on its starting
   password, so a sign-in the remembered word fails is retried on the word the
   caller passed, and the remedy is completed again there. */
const chosenPw = new Map();
const loginRetry = new Set();
async function call(who, action, payload = {}) {
  if (action === "login" && payload && payload.username && !loginRetry.has(who)) {
    const ch = chosenPw.get(payload.username);
    if (ch && payload.password && payload.password !== ch) {
      loginRetry.add(who);
      const first = await call(who, action, { ...payload, password: ch });
      loginRetry.delete(who);
      if (first && first.ok) return first;
    }
  }
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jars[who] ? { cookie: jars[who] } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jars[who] = `bsi_sess=${m[1]}`;
  let out;
  try { out = await res.json(); }
  catch { out = { ok: false, error: `not JSON (${res.status})`, status: res.status }; }
  out.status = res.status;
  if (action === "login" && out.ok) {
    if ((await call(who, "noticeState")).outstanding) await call(who, "acceptNotice");
    if (out.user && out.user.mustChange && payload.password) {
      await call(who, "changePassword", { current: payload.password, next: payload.password + "-chosen-1" });
      chosenPw.set(payload.username, payload.password + "-chosen-1");
    }
  }
  return out;
}
const api = (action, payload) => call("super", action, payload);

/* THE RAW POST, WITH THE HEADER A BROWSER SENDS. The ceiling in the router is read off
   `content-length` before a byte of the body is read, so a check on it has to go through
   fetch with a real body rather than through any helper that might not set one. */
async function rawPost(who, obj) {
  const body = JSON.stringify(obj);
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", "Content-Length": String(Buffer.byteLength(body)),
               ...(jars[who] ? { cookie: jars[who] } : {}) },
    body,
  });
  let out; try { out = await res.json(); } catch { out = { ok: false, error: `not JSON (${res.status})` }; }
  return { status: res.status, body: out, bytes: Buffer.byteLength(body) };
}

/* THE DOWNLOAD AND THE UPLOAD, THE WAY THE SCREEN DOES THEM. The file travels in parts in both
   directions and the size of a part is the SERVER's number, read out of its own reply — a suite
   that restated the ceiling here would keep passing after somebody changed it there.

   WHICH COPY IS AN ARGUMENT, and there is one walk. `adminSiteBackup` hands over the intranet as
   it is now and `adminPreviousBackup` hands over the copy a restore saved of it before writing
   anything; the screen walks them with one helper for the same reason (bkFullFetch in
   repo/assets/js/app.js), and a second copy here would be a second thing that has to agree with
   the server about how a part arrives. It also means the two actions are asserted to reply in
   the SAME shape — id, part, parts, chars, counts, text — rather than that being assumed.
   The metadata comes back on the result as well as in `lastDownload`, because two walks in one
   block would otherwise read each other's numbers. */
let lastDownload = { parts: 0, chars: 0, counts: {} };
async function download(action = "adminSiteBackup") {
  const first = await api(action, {});
  if (!first.ok) return { file: null, error: first.error || `${action} refused` };
  if (typeof first.text !== "string") return { file: null, error: "the reply carried no part of a file" };
  let text = first.text;
  for (let n = 1; n < Number(first.parts || 1); n++) {
    const r = await api(action, { id: first.id, part: n });
    if (!r.ok) return { file: null, error: `part ${n + 1}: ${r.error}` };
    text += String(r.text || "");
  }
  const meta = { parts: Number(first.parts || 1), chars: Number(first.chars || 0),
                 counts: first.counts || {}, id: first.id,
                 at: String(first.at || ""), by: String(first.by || "") };
  lastDownload = meta;
  try { return { file: JSON.parse(text), text, meta, error: "" }; }
  catch (e) { return { file: null, meta, error: `the parts did not reassemble: ${e.message}` }; }
}

/* `bytes: text.length`, WHICH IS WHAT THE BROWSER SENDS — corrected 16 September 2026 with
   EDIT-3. This helper declared `Buffer.byteLength(text, "utf8")` into a field the server calls
   `chars` while slicing the same text by CHARACTERS, so on any file holding one em dash — which
   is every real backup of this site — the number it declared was not the number of characters it
   then sent. Nothing read that field until today, so nothing said so. repo/assets/js/app.js's
   bkFullSend sends `bytes: text.length`; a test client that speaks a different dialect from the
   shipped one is a test of the wrong thing. */
async function upload(obj) {
  const text = JSON.stringify(obj);
  const begin = await api("adminRestoreBegin", { bytes: text.length });
  if (!begin.ok) return { id: "", parts: 0, error: begin.error || "adminRestoreBegin is not an action" };
  const size = Number(begin.partChars || 0);
  if (!size) return { id: "", parts: 0, error: "the server stated no part size" };
  const slices = [];
  for (let i = 0; i < text.length; i += size) slices.push(text.slice(i, i + size));
  for (let i = 0; i < slices.length; i++) {
    const r = await api("adminRestorePart", { id: begin.id, seq: i, of: slices.length, text: slices[i] });
    if (!r.ok) return { id: "", parts: slices.length, error: `part ${i + 1}: ${r.error}` };
  }
  return { id: begin.id, parts: slices.length, error: "" };
}

console.log(`\nB-06 — a backup you can actually put back — ${SITE}\n${"=".repeat(70)}`);

/* ======================= SEEDING A SITE THAT LOOKS LIKE THE SITE ======================= */
console.log("\n  filling the database — a roster, the resource list and its history, a year of training");

await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: fx.DEMO_PASSWORD,
                         name: "Demo Director", tier: "super", replace: true });
const si = await api("login", { username: USER, password: fx.DEMO_PASSWORD });
if (!si.ok) { console.log("could not sign in:", JSON.stringify(si)); process.exit(1); }

/* ---- a roster ----
   Forty fictional accounts, which is the size of the organisation. Names and addresses are
   invented; iron rule 4 keeps real member data out of every file in this repository. */
const AREAS = ["engagement", "operations", "training", "outreach", "wellness"];
const PEOPLE = [];
for (let i = 1; i <= 40; i++) {
  PEOPLE.push({
    username: `seed.person${String(i).padStart(2, "0")}@wisc.edu`,
    name: `Seed Person ${i}`,
    tier: i <= 3 ? "director" : "member",
    password: `seed-start-${i}-Aa1`,
    area: AREAS[i % AREAS.length],
  });
}
{
  const head = ["Email", "Name", "Permission", "Active", "Starting password", "Directorate",
                "Pronouns", "Phone", "Majors and certificates"];
  const rows = PEOPLE.map((p) => [p.username, p.name, p.tier, "yes", p.password, p.area,
                                  "they/them", "608-555-0100", "Psychology, Global Health"]);
  const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const dry = await api("adminImportPeople", { csv });
  const app = await api("adminImportPeople", { csv, apply: true });
  check("the roster imports", app.ok === true && !dry.error,
        JSON.stringify(app).slice(0, 240));
}

/* ---- AND ONE PERSON CARRYING THE TWO PROFILE KEYS THE FIELD REGISTRY DOES NOT DECLARE ----
 * SCHEMA-2 / EDIT-2, 16 September 2026, and this is the `bio` trap stated as a fixture rule:
 * a seed that never sets a field cannot notice the field being dropped, so "the round trip
 * changes nothing" is green on a file that carries nothing. ops/p13_rosterexport.mjs learned
 * this the day the registry gained `bio` and its seed table did not.
 *
 * `area` and `grants` both live inside `people.profile` and neither is in netlify/lib/fields.mjs,
 * so every loop over FIELDS steps past them and each has to be NAMED by backupPerson(). Neither
 * is set by the roster import above — the CSV's Directorate column is the registry's
 * `directorate`, not `area` — so before this block the seed exercised neither, and `grants` was
 * in fact missing from the file: a restore replaced the whole profile column and took every
 * narrow permission off every account, invisibly, because both sides of every comparison below
 * came through the same stripping function.
 *
 * TWO GRANTS, NOT ONE, so a reader that carried the key and lost the list would still fail. */
const GRANTED = PEOPLE[5];
const GRANTED_AREA = "wellness";
const GRANTED_GRANTS = ["events", "resources"];
{
  const a = await api("adminSetPersonArea", { username: GRANTED.username, area: GRANTED_AREA });
  const g = await api("adminSetGrants", { username: GRANTED.username, grants: GRANTED_GRANTS });
  const who = await api("adminPerson", { username: GRANTED.username });
  check("one person is given a directorate page to edit and two narrow permissions",
        a.ok === true && g.ok === true && who.ok === true &&
        String(who.area || "") === GRANTED_AREA &&
        JSON.stringify(who.grants || []) === JSON.stringify(GRANTED_GRANTS),
        `area ${JSON.stringify((who || {}).area)} · grants ${JSON.stringify((who || {}).grants)} · ` +
        `${JSON.stringify(a).slice(0, 80)} ${JSON.stringify(g).slice(0, 80)}`);
}

/* ---- the resource list, and twelve stored copies of it ----
   THIS IS THE WHOLE POINT OF THE SEED. `repo/modules/resources.json` is 490 KB and every
   director-tier save writes the whole thing to `resources` AND another whole copy to
   `resver:NNNN`, keeping twelve. A site a director has edited a dozen times therefore holds
   about six megabytes in kv before anything else is counted, and that is the number the
   1 MB request ceiling meets. */
const RESOURCES = JSON.parse(fs.readFileSync(path.join(REPO, "modules", "resources.json"), "utf8"));
{
  let saved = 0, err = "";
  for (let i = 0; i < 13; i++) {
    const d = JSON.parse(JSON.stringify(RESOURCES));
    d.items[0].what = `${d.items[0].what || ""} (edit ${i + 1})`;
    const r = await api("adminSaveResources", { resources: d });
    if (r.ok) saved++; else err = String(r.error || "").slice(0, 160);
  }
  const vers = await api("resourceVersions", {});
  check("the resource list is stored, and its history is twelve versions deep",
        saved === 13 && (vers.versions || []).length >= 12,
        `${saved} saves · ${(vers.versions || []).length} versions · ${err}`);
}

/* ---- announcements, photos, events ---- */
{
  for (let i = 0; i < 8; i++) {
    await api("adminPostAnnouncement", { title: `Notice ${i + 1}`,
      body: `<p>Something the whole organisation needed to know, number ${i + 1}.</p>` });
  }
  const portrait = await api("setPhoto", { dataUrl: PORTRAIT_THUMB, portrait: PORTRAIT_LARGE });
  check("larger portrait and small thumbnail seed through the authenticated upload", portrait.ok === true);
  const display = (await api("adminPublicTeamDisplay", {})).people.find((p) => p.name === GRANTED.name);
  check("public display fixture is available to the owner", !!display);
  if (display) {
    const saved = await api("adminSavePublicTeamDisplay", { id: display.id, expectedName: display.name, expectedVersion: display.display.version, expectedRoleVersion: display.sourceRoleVersion, display: { title: "", group: "staff", order: 7 } });
    check("role-bound public display seed saves", saved.ok === true);
  }
  for (let i = 0; i < 6; i++) {
    await api("adminSaveEvent", { event: { name: `Seeded Event ${i + 1}`, date: `2026-11-0${i + 1}`,
      type: "Training", location: "Union South", whoFor: "Everyone" } });
  }
  await api("adminSaveOverrides", { text: { "app:home:title": "Home, as a director reworded it" } });
}

/* ---- a year of training progress ----
   Twenty people who have walked the compliance training and part of the Skills Guide. Two
   thousand progress rows is what a term looks like, and it is the store whose per-row INSERT
   loop cannot finish inside one function invocation. */
{
  let rows = 0;
  for (const p of PEOPLE.slice(0, 20)) {
    const who = p.username;
    const inn = await call(who, "login", { username: who, password: p.password });
    if (!inn.ok) continue;
    const items = [];
    for (let m = 1; m <= 10; m++) for (let n = 1; n <= 10; n++) {
      items.push({ moduleId: `compliance:module-${m}`, itemId: `section-${n}`, done: true });
    }
    const w = await call(who, "saveProgress", { items });
    rows += Number(w.written || 0);
  }
  check("a year of training progress is in the database", rows >= 1800, `${rows} rows written`);
}

/* ---- AND ONE OF THOSE RECORDS CARRIES THE NAME SOMEBODY TYPED ----
 * SCHEMA-3, 16 September 2026. `progress.note` (migration 004_ack) is written by
 * netlify/lib/progress.mjs, read back by notesFor(), and reaches the member as `itemNotes` —
 * and it was not in the backup file. Two thousand rows above and not one of them had a note,
 * so the store this suite compares byte for byte could lose a whole column and stay green:
 * both sides of every comparison come out of readBackup(), and a column that reader never
 * selects is missing from both. Seeded here so the assertion further down has something to be
 * about. */
const NOTED = PEOPLE[7];
const NOTE_MODULE = "compliance", NOTE_ITEM = "s4";
const NOTE_TEXT = "Seed Person 8 acknowledged this on paper";
{
  const inn = await call("noted", "login", { username: NOTED.username, password: NOTED.password });
  const w = await call("noted", "complete",
    { moduleId: NOTE_MODULE, itemId: NOTE_ITEM, note: NOTE_TEXT });
  const back = await call("noted", "me", {});
  const got = ((back.itemNotes || {})[`${NOTE_MODULE}:${NOTE_ITEM}`] || {}).note || "";
  check("one training record carries the name somebody typed when they acknowledged it",
        inn.ok === true && w.ok === true && got === NOTE_TEXT,
        `read back as ${JSON.stringify(got)} · ${JSON.stringify(w).slice(0, 120)}`);
}

/* ---- one remembered device, and one person whose session is open ----
   Both are evidence for later assertions, and both have to exist BEFORE the copy is taken. */
const REMEMBERED = PEOPLE[30];
const KEPT = PEOPLE[32];
const DEMOTED = PEOPLE[31];
let rememberToken = "", keptToken = "";
{
  /* CF-5, 21 November 2026 — each of these two signs in TWICE. The first sign-in is
     the one the login branch above completes the must-change remedy on, and a
     password change sweeps every remembered device the account holds
     (netlify/lib/auth.mjs, SEC-AUDIT F1), so the token that first sign-in issued is
     already gone. The device each is remembered on for the checks below is the
     second sign-in's — issued after the remedy, on the chosen password the login
     branch substitutes — and the copy taken below therefore carries both accounts
     with the remedy already complete. */
  await call("remembered", "login",
    { username: REMEMBERED.username, password: REMEMBERED.password, remember: true });
  const inn = await call("remembered", "login",
    { username: REMEMBERED.username, password: REMEMBERED.password, remember: true });
  rememberToken = String(inn.remember || "");
  await call("kept", "login",
    { username: KEPT.username, password: KEPT.password, remember: true });
  const two = await call("kept", "login",
    { username: KEPT.username, password: KEPT.password, remember: true });
  keptToken = String(two.remember || "");
  check("two members' devices are remembered", !!rememberToken && !!keptToken,
        JSON.stringify(inn).slice(0, 160));
}

/* ======================= WHAT THE COPY WEIGHS ======================= */
console.log("\n  the copy, and what it weighs");
const dl = await download();
check("the backup downloads, in parts, and the parts reassemble into one file",
      !!dl.file && Number(dl.file.format) === 1,
      dl.error || JSON.stringify(dl).slice(0, 160));
if (!dl.file) { console.log(`\n${pass} passed, ${fail + 1} failed`); process.exit(1); }
const file = dl.file;
const FILE_BYTES = Buffer.byteLength(dl.text, "utf8");
console.log(`         the file is ${kb(FILE_BYTES)} in ${lastDownload.parts} part(s) · ${file.kv.length} stored rows · ` +
            `${file.people.length} people · ${file.progress.length} training records · ${file.events.length} events`);
check("  no reply on the way out was anywhere near the platform's own 6 MB cap",
      lastDownload.parts > 1 || FILE_BYTES < 1024 * 1024,
      `${lastDownload.parts} part(s) for ${kb(FILE_BYTES)}`);
/* FINDING 13, THE SECOND HALF · the file used to carry twelve months of sign-in rows that a
   restore never wrote. Either write them or leave them out — carrying a store nothing can put
   back inflates every download and every upload of the way back from a mistake, for a record
   the restore was right not to falsify. They are left out. */
check("the sign-in history is not in the file — a restore was never going to write it",
      file.signins === undefined && !/"signins"/.test(JSON.stringify(file)),
      `${(file.signins || []).length} row(s) still in it`);
check("  and the copy does not count a part of the site it did not take",
      lastDownload.counts && lastDownload.counts.signins === undefined,
      JSON.stringify(lastDownload.counts || {}));
check("THE SEED IS BIG ENOUGH TO TEST ANYTHING — the backup is over the 1 MB request ceiling",
      FILE_BYTES > 1024 * 1024,
      `${kb(FILE_BYTES)}: this run proves nothing about the ceiling, so it fails rather than passing`);

/* ================ WHAT IS IN THE FILE, ASKED OF THE FILE AND NOT OF A ROUND TRIP ============
 *
 * THE ONE ASSERTION EVERY OTHER CHECK IN THIS SUITE IS BLIND TO. Everything below compares the
 * file against what a restore put back, and both sides come out of readBackup() — so a column
 * that reader never selects is missing from BOTH and the comparison is green. A missing column
 * reads as a blank cell, a blank cell is a no-op, and the loss reads as success. That is the
 * `bio` defect of 15 September 2026 in a second place, and ops/p13_rosterexport.mjs's own
 * header is the model: seed a value into every part of a record, then name the part that does
 * not come back out.
 *
 * So these are read off the file DIRECTLY, against the values the seed above put in. They name
 * the missing part rather than a byte count. */
console.log("\n  every part of a record the file has to carry");
{
  const row = (file.people || []).find((r) => String(r.username) === GRANTED.username) || null;
  const prof = (row || {}).profile || {};
  check("the file carries the separate larger portrait byte for byte", (file.kv || []).find((r) => r.key === "portrait:" + USER)?.value === PORTRAIT_LARGE);
  check("the file carries the small thumbnail separately", (file.kv || []).find((r) => r.key === "photo:" + USER)?.value === PORTRAIT_THUMB);
  check("the file carries role-bound public presentation without a second roster", prof.publicDisplay?.group === "staff" && prof.publicDisplay?.order === 7 && typeof prof.publicDisplay?.sourceRole === "string");
  check("  the file carries that person at all", !!row, `${GRANTED.username} is not in the file`);
  for (const [key, want] of [["area", GRANTED_AREA], ["grants", GRANTED_GRANTS]]) {
    check(`  the file carries "${key}" — a profile key the field registry does not declare, so backupPerson() has to name it`,
          JSON.stringify(prof[key]) === JSON.stringify(want),
          `"${key}": the file has ${JSON.stringify(prof[key])}, the site was given ${JSON.stringify(want)} — ` +
          `a restore replaces the whole profile column, so a key missing here is a key taken off every account`);
  }

  /* AND THE `note` COLUMN ON A TRAINING RECORD — SCHEMA-3. Same shape of defect one table over:
     readBackup()'s progress SELECT did not name it, so the only copy of an acknowledgement the
     site can produce did not contain the acknowledgement. */
  const noted = (file.progress || []).find((r) =>
    String(r.username) === NOTED.username && String(r.module_id) === NOTE_MODULE &&
    String(r.item_id) === NOTE_ITEM) || null;
  check('  the file carries "note" on a training record — the name typed at the acknowledgement',
        !!noted && String(noted.note || "") === NOTE_TEXT,
        noted ? `the row is ${JSON.stringify(noted)}, the member typed ${JSON.stringify(NOTE_TEXT)}`
              : `no progress row for ${NOTED.username} ${NOTE_MODULE}:${NOTE_ITEM} is in the file at all`);
  check("  and it carries the key only on the rows that have one — an old file has no `note` at all, and a dry run of one must not read as every record changing",
        (file.progress || []).filter((r) => Object.prototype.hasOwnProperty.call(r, "note")).length === 1,
        `${(file.progress || []).filter((r) => Object.prototype.hasOwnProperty.call(r, "note")).length} ` +
        `of ${(file.progress || []).length} rows carry the key`);

  /* ---- AND THE TWO TABLES THE FILE DID NOT HAVE AT ALL — SCHEMA-4 / REQ-3 ----
     The pane told a super admin the file was "everything the intranet holds". It held six of
     the site's thirteen tables, and the two it omitted that cannot be rebuilt from anything
     else are the consent record and the exact words each version served. `notice_versions.body`
     is the only store of those words anywhere, so a file with acceptances and without revisions
     would record agreement to a document nobody can produce — which is why both are asserted
     here, together, off one download. */
  const acc = (file.acceptances || []).filter((r) => String(r.username) === USER);
  check("  the file carries the consent records — who agreed to the privacy notice and terms",
        acc.length >= 1 && acc.every((r) => Number(r.id) > 0 && r.doc_id && r.text_sha256 &&
                                            r.accepted_at && r.assent_method),
        `${(file.acceptances || []).length} row(s) in the file, ${acc.length} of them ${USER} · ` +
        JSON.stringify(acc[0] || null).slice(0, 220));
  const nv = file.notice_versions || [];
  check("  AND THE WORDS THOSE RECORDS POINT AT — every version of the notice, body and all",
        nv.length >= 1 && nv.every((r) => r.doc_id && r.text_sha256 && String(r.body || "").length > 0),
        `${nv.length} revision(s), bodies ` +
        `${nv.map((r) => String(r.body || "").length).join("/")} characters`);
  check("  and every acceptance names a version this file can actually produce",
        acc.length >= 1 &&
        acc.every((r) => nv.some((v) => v.doc_id === r.doc_id && v.text_sha256 === r.text_sha256)),
        acc.filter((r) => !nv.some((v) => v.doc_id === r.doc_id && v.text_sha256 === r.text_sha256))
           .map((r) => `${r.doc_id} ${String(r.text_sha256).slice(0, 12)}`).join(" ").slice(0, 200));
}

/* AND THE OTHER COPY — THE ONE A RESTORE SAVES — DOES NOT EXIST YET, which is only true here.
   No restore has run on this database, so this is the one moment in the file at which the empty
   case can be asked, and it is asked by name: a site that has never been restored has no copy
   from before one, and the reply has to SAY SO rather than hand back an empty file or fall over.
   Everything else about adminPreviousBackup is proved further down, once there is one. */
{
  const none = await api("adminPreviousBackup", {});
  check("and before any restore has run, the copy from before one is refused in a sentence that says when one appears",
        none.ok === false && /no copy from before a restore/i.test(String(none.error || "")) &&
        /restored from a file/i.test(String(none.error || "")),
        JSON.stringify(none).slice(0, 240));
}

/* ======================= FINDING 1 · CAN A REAL BACKUP BE SENT AT ALL? =======================
 *
 * The client posted the entire parsed file as one JSON body. `api.mjs` reads `content-length`
 * and refuses anything over BODY_MAX_BYTES = 1 MB with 413 before dispatch, so the dry run and
 * the apply both failed on any established site — and the sentence the director read pointed at
 * a photo. The ceiling is NOT the defect and is asserted here as working: what had to change is
 * the way the file gets to the server. */
console.log("\n  finding 1 · a file this size, sent to the server");
{
  const one = await rawPost("super", { action: "adminRestoreBackup", backup: file, apply: false });
  check("the whole file as one request body is still refused before dispatch — the ceiling stands",
        one.status === 413, `${one.status} · ${kb(one.bytes)} · ${JSON.stringify(one.body).slice(0, 120)}`);

  /* THE WAY THE RESTORE ACTUALLY SENDS IT. The file goes up in parts the server reassembles,
     each part far below the ceiling, and the restore is then addressed by the id of the upload
     rather than by a body carrying the site. */
  const up = await upload(file);
  check("a real backup can be uploaded in parts", !!up.id,
        `${up.parts} part(s) · ${up.error || ""}`);
  const dry = await api("adminRestoreBackup", { upload: up.id, apply: false });
  check("THE DRY RUN OF A REAL BACKUP IS ACCEPTED", dry.ok === true && dry.applied === false,
        `${dry.status} · ${JSON.stringify(dry).slice(0, 200)}`);
  check("  and it names, per part of the site, what would be added, changed and removed",
        dry.ok === true && Array.isArray((dry.preview || {}).stores) &&
        dry.preview.stores.length > 0 &&
        dry.preview.stores.every((x) => typeof x.label === "string" && typeof x.added === "number"),
        JSON.stringify((dry.preview || {}).stores || []).slice(0, 240));
  /* EVERY ROW ON THAT LIST IS A ROW THE RESTORE WRITES. It used to carry one that it did not —
     the sign-in history — printed as "N in the file, not written by a restore", which is a line
     asking a person to read past it. */
  check("  and every part it names is one the restore actually writes",
        (dry.preview.stores || []).every((x) => x.store !== "signins" && x.written !== false),
        JSON.stringify((dry.preview || {}).stores || []).slice(0, 240));
}

/* ============ FINDING 2 · IT HAS TO BE ABLE TO FINISH, AND TO SAY WHERE IT IS ============
 *
 * `writeBackup()` was DELETE-then-per-row-INSERT: four wholesale deletes, then a JavaScript
 * `for` loop awaiting one `sql` template per row. There is no transaction anywhere — db.mjs
 * exposes a tagged template and nothing else, and on the deployed site every statement is its
 * own HTTPS round trip — so a restore of the database seeded above was thousands of sequential
 * requests inside one function invocation with a hard limit, having ALREADY deleted everything.
 * What the contract requires instead: resumable across calls with a stated cursor, or a refusal
 * naming what it could not write, and never a database left half way. */
console.log("\n  finding 2 · the restore runs to the end, and says where it is while it does");
{
  /* Three stores moved after the copy was taken, so the restore has real work to do. */
  await api("adminPostAnnouncement", { title: "After the copy", body: "<p>Posted after the copy.</p>" });
  await api("adminSaveEvent", { event: { name: "Made After The Copy", date: "2026-12-01",
    type: "Training", location: "Union South", whoFor: "Everyone" } });
  await api("adminSaveOverrides", { text: { "app:home:title": "Reworded after the copy" } });

  const up = await upload(file);
  const steps = [];
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  steps.push(r);
  let guard = 0;
  while (r.ok && r.applied && !r.done && guard++ < 400) {
    r = await api("adminRestoreBackup", { upload: up.id, apply: true });
    steps.push(r);
  }
  const named = steps.filter((x) => typeof x.phase === "string" && x.phase);
  check("the restore finishes", r.ok === true && r.done === true,
        `${steps.length} call(s) · ${JSON.stringify(r).slice(0, 240)}`);
  check("  it took more than one call, and every call said which part it was on and how far",
        steps.length > 1 && named.length === steps.length &&
        named.every((x) => typeof x.at === "number" && typeof x.of === "number"),
        steps.map((x) => `${x.phase} ${x.at}/${x.of}`).join(" · ").slice(0, 300));
  check("  a copy of the site as it was is taken before the first write, and it says so",
        steps[0].restorePoint === true, JSON.stringify(steps[0]).slice(0, 200));
  check("  and that copy is really in the database, with the site inside it",
        !!r.restorePoint && Number(r.restorePoint.people) === file.people.length &&
        Number(r.restorePoint.kv) > 0,
        JSON.stringify((r || {}).restorePoint || null).slice(0, 200));
  check("  and it reads the site back and reports nothing left to change",
        r.done === true && Array.isArray(r.left) && r.left.length === 0,
        JSON.stringify(r.left || null).slice(0, 300));

  const back = await download();
  check("  the site came back", !!back.file, back.error);
  const after = back.file || {};
  for (const store of ["kv", "people", "person_alias", "prefs", "progress", "events",
                       "acceptances", "notice_versions"]) {
    check(`  "${store}" is byte-equal to the file`,
          JSON.stringify(after[store]) === JSON.stringify(file[store]),
          `${JSON.stringify(after[store] || null).length} B against ${JSON.stringify(file[store] || null).length} B`);
  }
  check("  the copy taken before the restore is not itself in the file",
        (after.kv || []).every((x) => x.key !== "backup_before_restore"),
        "it is in the file, which would nest a backup inside a backup");

  /* AND ASKED OF THE SITE RATHER THAN OF THE FILE. The byte comparisons above are file against
     file; this is the screen a super admin opens after a restore to see what somebody may do.
     It is the assertion EDIT-2 needed: a restore that revoked every grant passed every other
     check in this suite. */
  const who = await api("adminPerson", { username: GRANTED.username });
  check("  AND THE PERSON STILL HOLDS WHAT A SUPER ADMIN GAVE THEM — a restore is not a revocation",
        who.ok === true && JSON.stringify(who.grants || []) === JSON.stringify(GRANTED_GRANTS) &&
        String(who.area || "") === GRANTED_AREA,
        `grants ${JSON.stringify((who || {}).grants)} against ${JSON.stringify(GRANTED_GRANTS)} · ` +
        `area ${JSON.stringify((who || {}).area)} against ${JSON.stringify(GRANTED_AREA)}`);

  /* AND THE MEMBER'S OWN PAGE STILL SHOWS WHAT THEY TYPED. `me` is the read the member makes;
     asking it here is the difference between "the file and the database agree" and "the
     acknowledgement survived". */
  const theirs = await call("noted", "me", {});
  check("  AND THE ACKNOWLEDGEMENT IS STILL ON THE MEMBER'S OWN PAGE",
        theirs.ok === true &&
        ((theirs.itemNotes || {})[`${NOTE_MODULE}:${NOTE_ITEM}`] || {}).note === NOTE_TEXT,
        JSON.stringify((theirs.itemNotes || {})[`${NOTE_MODULE}:${NOTE_ITEM}`] || null));
}

/* ---- AN INTERRUPTED RESTORE IS NEVER A DATABASE MISSING SOMETHING ----
 * The order is the safety: every row the file carries is written before a single row is
 * removed. So a restore stopped part way holds everything in the file PLUS rows that should
 * have gone — never one where something has been deleted and not yet put back, which is what
 * DELETE-then-INSERT produced the moment it ran out of time. Driven by stopping the loop at
 * the sweep, which is the exact moment between the two halves. */
console.log("\n  and a restore that stops half way has still deleted nothing");
{
  await api("adminPostAnnouncement", { title: "Not in the file", body: "<p>Posted after the copy.</p>" });
  const mid = await download();
  const strays = (mid.file.kv || []).filter((r) => !(file.kv || []).some((f) => f.key === r.key))
                                    .map((r) => r.key);
  check("something is in the database that the file does not have", strays.length > 0,
        `${strays.length} row(s)`);

  const up = await upload(file);
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  let guard = 0;
  while (r.ok && !r.done && r.phase !== "sweep" && guard++ < 400) {
    r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  }
  check("  the restore reaches the point where everything has been written and nothing removed",
        r.ok === true && r.phase === "sweep" && Number(r.removed) === 0,
        JSON.stringify(r).slice(0, 200));

  const half = await download();
  const have = new Set((half.file.kv || []).map((x) => x.key));
  check("  every stored row the file carries is already in the database",
        (file.kv || []).every((x) => have.has(x.key)),
        (file.kv || []).filter((x) => !have.has(x.key)).map((x) => x.key).join(" ").slice(0, 200));
  check("  AND NOTHING THAT WAS THERE BEFORE HAS BEEN DELETED YET",
        r.phase === "sweep" && Number(r.removed) === 0 && strays.every((k) => have.has(k)),
        `stopped at ${r.phase}, ${r.removed} removed · ` +
        strays.filter((k) => !have.has(k)).join(" "));

  guard = 0;
  while (r.ok && !r.done && guard++ < 400) {
    r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  }
  check("  and once it finishes, what the file does not have is gone",
        r.ok === true && r.done === true && Number(r.removed) >= strays.length,
        `${(r || {}).removed} removed against ${strays.length} stray row(s)`);
  const end = await download();
  const left = new Set((end.file.kv || []).map((x) => x.key));
  check("  exactly the rows the file carries, and no others",
        strays.every((k) => !left.has(k)) && (file.kv || []).every((x) => left.has(x.key)),
        strays.filter((k) => left.has(k)).join(" "));
}

/* ============ FINDING 9 · A RESTORE MAY NOT RE-ARM A DEVICE THAT WAS SIGNED OUT ============
 *
 * issueRemember stores a 30-day credential as a kv row keyed `rem:<sha256(token)>`, and the
 * reader carried every kv row it did not name. So a member signs out on a shared machine — or
 * an account is absorbed by adminMergePeople, which deletes those rows by the account named
 * inside them — and weeks later a super admin restores a backup taken before that revocation to
 * undo a content mistake. Every revoked token is live again, and anyone still holding one calls
 * `resume` and gets a full session.
 *
 * `rem:` is now what `rate:` is: operational state, not the site's content or anybody's record.
 * The reader leaves it out and the sweep leaves it alone, so a restore neither resurrects a
 * revoked device nor signs out one that is still trusted. */
console.log("\n  finding 9 · remembered devices");
{
  check("no remember-me token is in the file", !/"rem:/.test(JSON.stringify(file.kv || [])),
        (file.kv || []).map((r) => r.key).filter((k) => /^rem:/.test(k)).join(" "));

  /* ONE DEVICE IS SIGNED OUT AFTER THE COPY WAS TAKEN, one is left alone. */
  const bye = await call("remembered", "forget", { remember: rememberToken });
  check("  a member signs out on a shared machine", bye.ok === true, JSON.stringify(bye).slice(0, 120));

  const up = await upload(file);
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  check("  the intranet is restored from a copy taken before they signed out", r.done === true,
        JSON.stringify(r).slice(0, 200));

  const back = await call("revoked", "resume", { remember: rememberToken });
  check("  THE DEVICE THEY SIGNED OUT ON IS STILL SIGNED OUT", back.ok === false,
        JSON.stringify(back).slice(0, 200));
  const still = await call("kept", "resume", { remember: keptToken });
  check("  and a device nobody signed out is still remembered — a restore is not a mass sign-out",
        still.ok === true, JSON.stringify(still).slice(0, 200));
}

/* ====== SWP-2 (SEC-5) · A RESTORE WRITES ONLY WHAT A BACKUP CARRIES, 5 October 2026 ======
 *
 * Finding 9 keeps every `rem:` row out of the file and out of the sweep. It did not stop a FILE from carrying one IN: a real
 * backup with one row added by hand wrote a remember-me token, and whoever held that token called `resume` and was signed in
 * as whoever the row named. The writer now takes only a row a backup would carry (backupKeyOk, content.mjs). */
console.log("\n  SWP-2 · a crafted row in a restored file");
{
  const { createHash } = await import("node:crypto");
  const TOK = "swp2-crafted-remember-token-0001";
  const crafted = { ...file, kv: [...(file.kv || []),
    { key: `rem:${createHash("sha256").update(TOK).digest("hex")}`, value: { u: USER, exp: Date.now() + 864e5 } },
    { key: "rate:m:2099-01-01T00:00", value: { anon: 999999 } }] };
  const up = await upload(crafted);
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  check("SWP-2: a backup with a remember-me row and a request-meter row added by hand still restores", r.done === true, JSON.stringify(r).slice(0, 200));
  const got = await call("crafted", "resume", { remember: TOK });
  check("  THE CRAFTED TOKEN SIGNS NOBODY IN — the row was never written", got.ok === false, JSON.stringify(got).slice(0, 200));
}

/* ====== FINDING 14 · A DEMOTION A RESTORE APPLIES HAS TO ACTUALLY TAKE EFFECT ======
 *
 * The router authorises from the SESSION row, not from `people` — api.mjs reads `session.t` and
 * `session.a`. writeBackup upserted `people` with `tier`, `active` and `must_change` and wrote
 * nothing else, so a restore that put somebody back to member left their open session saying
 * super for up to twelve hours. The two actions that change those columns by hand both fix it:
 * adminSetTier updates the session row and adminSetActive deletes it, with the comment "a
 * permission change that waits six hours is a permission change somebody has to remember".
 *
 * The scenario the review names: somebody is promoted to super in September, it is a mistake,
 * and a director restores the August backup to undo it. */
console.log("\n  finding 14 · a restore that changes somebody's permission");
{
  const who = DEMOTED.username;
  const up1 = await api("adminSetTier", { username: who, tier: "super" });
  check("somebody is promoted after the copy was taken", up1.ok === true,
        JSON.stringify(up1).slice(0, 160));
  const inn = await call("demoted", "login", { username: who, password: DEMOTED.password });
  check("  and they are signed in on it", inn.ok === true && (inn.user || {}).tier === "super",
        JSON.stringify((inn || {}).user || {}).slice(0, 160));
  const theirs = await call("demoted", "adminRoster", {});
  check("  their session opens a director's screen", theirs.ok === true,
        JSON.stringify(theirs).slice(0, 160));

  /* AND ONE PERSON IS PAUSED BY THE FILE TOO, because active is the other column the router
     reads and a fix for one that missed the other would pass a test written about tier alone. */
  const paused = PEOPLE[33].username;
  const inn2 = await call("paused", "login", { username: paused, password: PEOPLE[33].password });
  check("  another member is signed in, and the file has them active", inn2.ok === true,
        JSON.stringify(inn2).slice(0, 120));
  await api("adminSetActive", { username: paused, active: false });
  await api("adminSetActive", { username: paused, active: true });
  const inn3 = await call("paused", "login", { username: paused, password: PEOPLE[33].password });
  check("  they sign in again", inn3.ok === true, JSON.stringify(inn3).slice(0, 120));

  const up = await upload(Object.assign({}, file, {
    people: (file.people || []).map((r) => (String(r.username) === paused ? Object.assign({}, r, { active: false }) : r)) }));
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  check("  the restore runs", r.done === true, JSON.stringify(r).slice(0, 200));

  const now = await call("demoted", "adminRoster", {});
  check("  THE SESSION THE DEMOTION APPLIES TO IS GONE",
        now.ok === false && now.auth === true, JSON.stringify(now).slice(0, 200));
  const pausedNow = await call("paused", "me", {});
  check("  and so is the session of the person the file has paused",
        pausedNow.ok === false && pausedNow.auth === true, JSON.stringify(pausedNow).slice(0, 200));
  const untouched = await call("kept", "me", {});
  check("  a person the file does not change is left signed in", untouched.ok === true,
        JSON.stringify(untouched).slice(0, 160));
  const mine = await api("adminRoster", {});
  check("  and the super admin running it is still signed in — the loop cannot sign out the actor",
        mine.ok === true, JSON.stringify(mine).slice(0, 160));
}

/* ---- what it refuses, and it refuses before it writes ---- */
console.log("\n  what it refuses");
{
  const junk = await upload({ format: 99, kv: [] });
  const r1 = await api("adminRestoreBackup", { upload: junk.id, apply: true });
  check("a file from another version is refused, and nothing is written", r1.ok === false,
        JSON.stringify(r1).slice(0, 160));
  const empty = await upload(Object.assign({}, file, { people: [] }));
  const r2 = await api("adminRestoreBackup", { upload: empty.id, apply: true });
  check("a file with nobody in it is refused", r2.ok === false, JSON.stringify(r2).slice(0, 160));
  const partial = await upload(Object.assign({}, file, { events: undefined }));
  const r3 = await api("adminRestoreBackup", { upload: partial.id, apply: true });
  check("a file with a part missing is refused rather than half-applied", r3.ok === false,
        JSON.stringify(r3).slice(0, 160));
  const orphan = await upload(Object.assign({}, file, {
    prefs: (file.prefs || []).concat([{ username: "nobody@wisc.edu", value: {} }]) }));
  const r4 = await api("adminRestoreBackup", { upload: orphan.id, apply: true });
  check("a file naming somebody it does not carry is refused BEFORE the first write, by name",
        r4.ok === false && /nobody@wisc\.edu/.test(String(r4.error || "")),
        JSON.stringify(r4).slice(0, 200));

  /* ---- EDIT-3 · A PART THAT ARRIVED SHORT ----
     Observation 313's honest residue. `adminRestoreBegin` has always recorded how long the file
     would be and nothing ever read it: the only test was a COUNT of parts, which a truncated
     part passes. The reader then failed at JSON.parse and the director read "That file could not
     be read as a backup" — a sentence about their file, when the fault was the transfer.
     Driven by re-uploading part one at its own seq with one character in it, which is also what
     a part re-sent at the wrong index looks like from here. */
  const whole = await upload(file);
  const short = await api("adminRestorePart",
    { id: whole.id, seq: 0, of: whole.parts, text: "{" });
  const r5 = await api("adminRestoreBackup", { upload: whole.id, apply: true });
  check("a part that arrived short is refused BY NAME, and the sentence is about the transfer rather than about the file",
        whole.parts > 1 && short.ok === true && r5.ok === false &&
        /part 1 of \d+ carries 1 characters where \d+ were sent/.test(String(r5.error || "")),
        `${whole.parts} part(s) · ${JSON.stringify(r5).slice(0, 240)}`);
}

/* ====== SCHEMA-4 / REQ-3 · A RESTORE PUTS A LOST CONSENT RECORD BACK, AND UNSAYS NOTHING ======
 *
 * The two append-only tables joined the file on 16 September 2026, and "it is in the file" is
 * only half of what the pane promises. `acceptances` and `notice_versions` are append-only by
 * DATABASE TRIGGER (migrations 008 and 009): UPDATE, DELETE and TRUNCATE all RAISE, so the
 * writers are INSERT … ON CONFLICT DO NOTHING and neither table is in RESTORE_SWEEPS. That
 * shape has to be proved three ways, because each failure looks like success from the others:
 *
 *   1. A ROW THE DATABASE HAS LOST IS PUT BACK. Driven by handing the restore a file carrying a
 *      row this database has never held — which is exactly the recovery case the whole store
 *      exists for, and the only way to reach it without a second database.
 *   2. A ROW THE DATABASE HAS AND THE FILE DOES NOT IS KEPT, not removed, and the DRY RUN says
 *      so. A preview telling a super admin that 58 consent records "would be removed" would be
 *      describing something no code here can do.
 *   3. THE NEXT PERSON TO AGREE STILL CAN. The restore writes explicit ids, so the sequence has
 *      to be moved past them or the next INSERT collides with the primary key — a restore that
 *      succeeds and then breaks the notice screen for everybody.
 */
console.log("\n  the consent record and the words behind it, put back");
{
  const mark = await download();
  const ACC_ID = 900001;
  const NV_SHA = "0".repeat(64);
  const lost = {
    id: ACC_ID, username: PEOPLE[9].username, doc_id: "legal", version: "0.9",
    text_sha256: NV_SHA, accepted_at: "2026-01-02T03:04:05.000Z",
    ip: "10.0.0.9", user_agent: "a browser that is no longer here",
    assent_method: "tickbox-and-button",
  };
  const lostWords = {
    doc_id: "legal", version: "0.9", text_sha256: NV_SHA,
    body: JSON.stringify({ version: "0.9", sections: [{ h: "An older notice", html: "<p>The exact words this account agreed to.</p>" }] }),
    material: true, note: "restored from a backup", minted_by: "", minted_at: "2026-01-01T00:00:00.000Z",
  };
  check("neither the consent record nor the words behind it is in the database",
        !!mark.file &&
        !(mark.file.acceptances || []).some((r) => Number(r.id) === ACC_ID) &&
        !(mark.file.notice_versions || []).some((r) => r.text_sha256 === NV_SHA),
        mark.error || "one of them is already here, so this proves nothing");

  /* AND SOMETHING THE FILE DOES NOT HAVE, so "kept, never removed" has something to be about:
     one more acceptance, written after the copy above was taken. */
  const extra = await api("acceptNotice", {});
  const mid = await download();
  const extraIds = (mid.file.acceptances || []).map((r) => Number(r.id))
    .filter((id) => !(mark.file.acceptances || []).some((r) => Number(r.id) === id));
  check("  somebody agrees again after the copy was taken, so the database now holds a row the file does not",
        extra.ok === true && extraIds.length === 1,
        `${extraIds.length} new row(s) · ${JSON.stringify(extra).slice(0, 160)}`);

  const carrying = Object.assign({}, mark.file, {
    acceptances: (mark.file.acceptances || []).concat([lost]),
    notice_versions: (mark.file.notice_versions || []).concat([lostWords]),
  });

  const dryUp = await upload(carrying);
  const dry = await api("adminRestoreBackup", { upload: dryUp.id, apply: false });
  const dryAcc = ((dry.preview || {}).stores || []).find((x) => x.store === "acceptances") || null;
  const dryNv = ((dry.preview || {}).stores || []).find((x) => x.store === "notice_versions") || null;
  check("  THE DRY RUN SAYS ONE WOULD BE ADDED AND NOTHING REMOVED — an append-only table cannot be rolled back and the preview must not say it can",
        !!dryAcc && !!dryNv && dryAcc.added === 1 && dryAcc.removed === 0 && dryAcc.kept === 1 &&
        dryNv.added === 1 && dryNv.removed === 0,
        `acceptances ${JSON.stringify(dryAcc)} · notice_versions ${JSON.stringify(dryNv)}`);

  const up = await upload(carrying);
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  check("  the restore finishes", r.ok === true && r.done === true, JSON.stringify(r).slice(0, 220));

  const back = await download();
  const got = (back.file.acceptances || []).find((x) => Number(x.id) === ACC_ID) || null;
  check("  THE CONSENT RECORD THE DATABASE HAD LOST IS BACK, every column of it",
        !!got && got.username === lost.username && got.doc_id === lost.doc_id &&
        got.version === lost.version && got.text_sha256 === lost.text_sha256 &&
        got.ip === lost.ip && got.user_agent === lost.user_agent &&
        got.assent_method === lost.assent_method &&
        String(got.accepted_at).slice(0, 19) === lost.accepted_at.slice(0, 19),
        JSON.stringify(got));
  const gotWords = (back.file.notice_versions || []).find((x) => x.text_sha256 === NV_SHA) || null;
  check("  AND THE EXACT WORDS IT NAMES, so 'what did this person agree to' is answerable again",
        !!gotWords && gotWords.body === lostWords.body && gotWords.doc_id === lostWords.doc_id &&
        gotWords.version === lostWords.version && gotWords.material === true,
        JSON.stringify(gotWords || null).slice(0, 220));
  check("  and the row the file did not carry is still here — a restore adds to these two and never takes away",
        extraIds.every((id) => (back.file.acceptances || []).some((x) => Number(x.id) === id)),
        `${extraIds.join(" ")} is gone, which the append-only trigger should have made impossible`);

  /* AND THE SEQUENCE. Restoring explicit ids leaves acceptances_id_seq where it was, so without
     the setval beside the INSERT the next person to tick the box is handed an id that already
     exists and refused by the primary key — a restore that succeeds and breaks the notice
     screen for everybody afterwards. */
  const next = await api("acceptNotice", {});
  const after = await download();
  const fresh = (after.file.acceptances || []).filter((x) =>
    !(back.file.acceptances || []).some((y) => Number(y.id) === Number(x.id)));
  /* MEASURED AS THE ID, NOT AS THE COUNT. A count only proves the INSERT did not throw, and on
     this rig it never would: the sequence is already past every id the seed created, so a
     restore that never moved it would still hand out a free number here and the check would be
     green while the defect it is about — a REBUILT database, whose sequence is at 1 — went
     unmeasured. The id the file wrote is far above anything the sequence has reached, so
     "the next id is past it" is the setval's effect and nothing else's. */
  check("  AND THE NEXT PERSON TO AGREE STILL CAN — the id sequence moved past what the file wrote",
        next.ok === true && fresh.length === 1 && Number(fresh[0].id) > ACC_ID,
        `${JSON.stringify(next).slice(0, 160)} · the new row is ` +
        `${JSON.stringify(fresh.map((x) => x.id))}, the file wrote id ${ACC_ID} — ` +
        `a restore that leaves the sequence behind hands the next person an id that already exists`);
  check("  and the file it wrote is still one this site would take back — no two rows share an id",
        !(await api("adminRestoreBackup", { upload: (await upload(after.file)).id, apply: false })).error,
        JSON.stringify(await api("adminRestoreBackup", { upload: (await upload(after.file)).id, apply: false })).slice(0, 220));
}

/* ============ THE COPY THE RESTORE ITSELF SAVED, AND WHETHER ANYBODY CAN READ IT ============
 *
 * `restoreStep`'s `point` phase writes a whole copy of the site under BACKUP_PREV_KEY before a
 * restore writes anything, and the last reply says the copy exists — a date, a name and two row
 * counts, counted inside Postgres so the row never crosses the wire. Nothing in this backend
 * could hand it back: the copy was written, kept out of ordinary backups, announced, and
 * unreachable. `adminPreviousBackup` is the way to it.
 *
 * WHAT THIS ASSERTS THAT THE CHECKS ABOVE CANNOT. The screen already downloads a copy to the
 * director's own machine before it presses Restore, so "there was a copy" is not the question.
 * The question is whether the copy the SITE kept — the one that is still there after a closed
 * browser, a download that failed, or a restore that stopped half way — comes back whole, comes
 * back in parts, and RESTORES. A read path that hands back something the restore then refuses is
 * a safety net with a hole in it, and every check that stopped at "it answered" would pass.
 *
 * So the last leg is the real one: the file that came out of this action is fed back in through
 * the ordinary restore, and the site is required to end byte-equal to where it stood before the
 * restore this is undoing. */
console.log("\n  the copy the restore saved, handed back");
{
  /* WHERE THE SITE STANDS NOW, as a file, because that is what the safety copy will have to
     equal row for row. */
  const mark = await download();
  check("a copy of the site as it stands is taken first, as the mark", !!mark.file, mark.error);

  /* THREE STORES MOVE, in three different tables, because a comparison that only ever moves one
     of them passes on a read path that hands back one store and forgets the rest. */
  await api("adminPostAnnouncement", { title: "Only in the state a restore overwrites",
    body: "<p>Posted after the mark and before the restore.</p>" });
  await api("adminSaveEvent", { event: { name: "Only Before The Restore", date: "2026-12-09",
    type: "Training", location: "Union South", whoFor: "Everyone" } });
  await api("savePref", { key: "tour", value: "seen-before-the-restore" });

  const moved = await download();
  const before = moved.file || {};
  check("  three parts of the site are now different from the mark",
        !!moved.file &&
        JSON.stringify(before.kv) !== JSON.stringify(mark.file.kv) &&
        JSON.stringify(before.events) !== JSON.stringify(mark.file.events) &&
        JSON.stringify(before.prefs) !== JSON.stringify(mark.file.prefs),
        moved.error || "kv, events and prefs did not all move");

  /* AND NOW THE RESTORE THIS COPY IS THE WAY BACK FROM. */
  const up = await upload(mark.file);
  check("  the mark goes back up in parts", !!up.id, up.error);
  let r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  const firstCall = r;
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: up.id, apply: true });
  check("  the restore finishes", r.ok === true && r.done === true,
        `${guard + 1} call(s) · ${JSON.stringify(r).slice(0, 200)}`);
  check("  IT WROTE A COPY OF THE SITE AS IT WAS BEFORE IT, and the counts are the site's",
        firstCall.restorePoint === true && !!r.restorePoint &&
        Number(r.restorePoint.people) === (before.people || []).length &&
        Number(r.restorePoint.kv) === (before.kv || []).length,
        `${JSON.stringify((r || {}).restorePoint || null).slice(0, 160)} against ` +
        `${(before.people || []).length} people, ${(before.kv || []).length} stored rows`);

  /* ---- THE READ PATH ---- */
  const prev = await download("adminPreviousBackup");
  const got = prev.file || {};
  check("  THE COPY COMES BACK, in parts, and the parts reassemble into one file",
        !!prev.file, prev.error);
  check("  it came back the way a copy of this site has to — in more than one part",
        Number((prev.meta || {}).parts) > 1,
        `${(prev.meta || {}).parts} part(s) for ${kb(Buffer.byteLength(prev.text || "", "utf8"))} — ` +
        "one body is the 1 MB request ceiling this whole lane exists to stay under");
  check("  and the reply says when it was taken and who was restoring",
        !!(prev.meta || {}).at && (prev.meta || {}).by === USER,
        JSON.stringify(prev.meta || {}).slice(0, 200));

  /* THE SAME FIVE THINGS backupRefusal() REFUSES A FILE FOR, asked of what came back. They are
     re-made here rather than imported because the point is to check the FILE, from outside, the
     way a director's own saved file is checked on the way in. */
  const STORES = ["kv", "people", "person_alias", "prefs", "progress", "events",
                  "acceptances", "notice_versions"];
  const KEY_OF = {
    kv: (x) => String(x.key), people: (x) => String(x.username), person_alias: (x) => String(x.alias),
    prefs: (x) => String(x.username),
    progress: (x) => [x.year, x.username, x.module_id, x.item_id].join("|"),
    events: (x) => String(x.id),
    /* Keyed as netlify/actions/content.mjs's BACKUP_KEYED keys them — an acceptance by the one
       thing its table made unique, a notice revision by the pair migration 009's unique index
       names. Re-made here rather than imported, for the reason the block above gives. */
    acceptances: (x) => String(x.id),
    notice_versions: (x) => [x.doc_id, x.text_sha256].join("|"),
  };
  check("  what came back is a file this site would accept back: right format, all eight stores",
        Number(got.format) === 1 && STORES.every((s) => Array.isArray(got[s])),
        `format ${JSON.stringify(got.format)} · missing: ` +
        (STORES.filter((s) => !Array.isArray(got[s])).join(" ") || "none"));
  check("  it has people in it — a file with nobody in it is refused on the way in",
        (got.people || []).length > 0, `${(got.people || []).length} people`);
  {
    const twice = STORES.filter((s) => {
      const seen = new Set();
      return (got[s] || []).some((x) => {
        const k = KEY_OF[s](x);
        if (seen.has(k)) return true;
        seen.add(k);
        return false;
      });
    });
    check("  and no store in it carries the same row twice", twice.length === 0, twice.join(" "));
  }
  check("  no password reached it, in any form",
        !/"(password|pass|hash|salt|reset)"\s*:/.test(JSON.stringify(got.people || [])),
        JSON.stringify((got.people || [])[0] || {}).slice(0, 200));

  /* ROW FOR ROW AGAINST THE SITE AS IT STOOD. Not "about the same size" and not a count: the
     whole value of this copy is that it IS the state, and a read path that dropped one store or
     one row would still answer with something that parses. */
  for (const store of STORES) {
    check(`  "${store}" is the site as it stood before the restore, row for row`,
          sameRows(got[store], before[store]),
          `${(got[store] || []).length} row(s) / ${JSON.stringify(got[store] || null).length} B against ` +
          `${(before[store] || []).length} row(s) / ${JSON.stringify(before[store] || null).length} B`);
  }
  check("  and the counts on the reply are the counts in the file it handed over",
        STORES.every((s) => Number((prev.meta.counts || {})[s]) === (got[s] || []).length),
        JSON.stringify(prev.meta.counts || {}));

  /* ---- AND THE ONLY QUESTION THAT MATTERS: DOES IT PUT THE SITE BACK? ---- */
  const back = await upload(got);
  check("  the copy can be sent back up as an ordinary restore file", !!back.id, back.error);
  let r2 = await api("adminRestoreBackup", { upload: back.id, apply: true });
  let g2 = 0;
  while (r2.ok && !r2.done && g2++ < 400) r2 = await api("adminRestoreBackup", { upload: back.id, apply: true });
  check("  RESTORING FROM IT RUNS TO THE END", r2.ok === true && r2.done === true,
        JSON.stringify(r2).slice(0, 240));
  check("  and it reads the site back and reports nothing left to change",
        Array.isArray(r2.left) && r2.left.length === 0, JSON.stringify(r2.left || null).slice(0, 240));
  const now = await download();
  check("  the site came back", !!now.file, now.error);
  for (const store of STORES) {
    check(`  "${store}" is byte-equal to where the site stood before the restore`,
          JSON.stringify((now.file || {})[store]) === JSON.stringify(before[store]),
          `${JSON.stringify(((now.file || {})[store]) || null).length} B against ` +
          `${JSON.stringify(before[store] || null).length} B`);
  }
  check("  THE SAFETY COPY UNDID THE RESTORE — the site is no longer the mark the restore put it at",
        !!now.file &&
        JSON.stringify(now.file.kv) !== JSON.stringify(mark.file.kv) &&
        JSON.stringify(now.file.events) !== JSON.stringify(mark.file.events) &&
        JSON.stringify(now.file.prefs) !== JSON.stringify(mark.file.prefs),
        "the site still matches the mark, so nothing was undone");

  /* AND WHAT THE SCREEN WOULD SAY ABOUT IT BEFORE ANYBODY PRESSED ANYTHING. The dry run is the
     list a director reads and acts on, and this file is now the site exactly — so every line of
     it has to be zero. It was not: the copy comes out of `jsonb` with its keys in Postgres's
     order, and a diff that compared the bytes announced 41 people and 2,000 training records
     would move. Asserted here rather than left to the eye, because "0 added, 41 changed, 0
     removed" is a sentence somebody believes. */
  const again = await upload(got);
  const dry = await api("adminRestoreBackup", { upload: again.id, apply: false });
  const dryRows = (dry.preview || {}).stores || [];
  check("  a dry run of the copy against the site it was taken from says NOTHING would change",
        dry.ok === true && dry.applied === false && dryRows.length === STORES.length &&
        dryRows.every((x) => x.added === 0 && x.changed === 0 && x.removed === 0),
        dryRows.map((x) => `${x.store} +${x.added}/~${x.changed}/-${x.removed}`).join(" · ").slice(0, 300));

  /* ---- WHO MAY READ IT ---- */
  const MEMBER = PEOPLE[3], DIRECTOR = PEOPLE[1];
  const inMem = await call("prevmember", "login", { username: MEMBER.username, password: MEMBER.password });
  const inDir = await call("prevadmin", "login", { username: DIRECTOR.username, password: DIRECTOR.password });
  check("  a member and an ordinary director are signed in",
        inMem.ok === true && inDir.ok === true && (inDir.user || {}).tier === "director",
        JSON.stringify((inDir || {}).user || {}).slice(0, 160));
  const noMem = await call("prevmember", "adminPreviousBackup", {});
  check("  A MEMBER IS REFUSED", noMem.ok === false, JSON.stringify(noMem).slice(0, 200));
  const noDir = await call("prevadmin", "adminPreviousBackup", {});
  check("  AND SO IS AN ORDINARY DIRECTOR — it is every person's roster row in one file",
        noDir.ok === false, JSON.stringify(noDir).slice(0, 200));

  /* ---- AUD-001 · AN EXPORT IS AN ACT, NOT A LOOK ---- */
  const log = await api("adminEdits", { what: "adminPreviousBackup", limit: 50 });
  const row = (log.edits || [])[0];
  check("  taking the copy left EXACTLY ONE row in the change log",
        log.ok === true && (log.edits || []).length === 1 && Number(log.total) === 1,
        `${(log.edits || []).length} row(s), total ${log.total}`);
  check("  the row reads as a copy leaving the building, not as a pane somebody opened",
        !!row && PREV_LABEL !== "" && row.label === PREV_LABEL,
        PREV_LABEL === ""
          ? "adminPreviousBackup has no entry in editlog.mjs's LABEL, so the log names it by derivation"
          : (row ? `${row.label} · LABEL says ${JSON.stringify(PREV_LABEL)}` : "no row"));
  check("  and it says how much of the site went with it",
        !!row && typeof ((row.next || {}).people) === "number" && typeof ((row.next || {}).kv) === "number",
        JSON.stringify((row || {}).next || {}).slice(0, 200));
  /* NEVER THE PAYLOAD. The file is every person's roster row; the row is a few short fields. So
     the whole row's JSON is searched for an address BELONGING TO THE ROSTER IT HANDED OVER — the
     actor's own address is in it by design and says who took the copy, which is the point. */
  {
    const json = JSON.stringify(row || {});
    const leaked = PEOPLE.filter((p) => json.indexOf(p.username) !== -1).map((p) => p.username);
    check("  AND NOT ONE LINE OF WHAT IT HANDED OVER — no address from the roster is in the row",
          !!row && leaked.length === 0 && json.length < 600,
          `${json.length} characters` + (leaked.length ? ` · ${leaked.slice(0, 3).join(" ")}` : ""));
  }

  /* ---- SEPT-3 · HIS RULING OF 16 OCTOBER 2026: A RESTORE FROM THE SAFETY COPY NEVER OVERWRITES IT ----
     The restore above WAS a restore from the copy. Until this ruling its first phase replaced the copy with the site
     as it stood at that moment — the state it was undoing — so had it stopped, the way back was gone. Now the copy is
     kept when the file is the copy, and while the restore it was taken before has not finished; the dry run says
     which, so the confirm panel can. Placed after the change-log count above, which counts one download of the copy. */
  check("  SEPT-3: the dry run of the copy says the copy on the site is kept, because this file IS it",
        !!dry.point && dry.point.keep === true && dry.point.why === "same", JSON.stringify(dry.point || null));
  const kept = await download("adminPreviousBackup");
  check("  SEPT-3: restoring from the copy left the copy as it was — taken at the same moment, the same rows",
        !!kept.file && (kept.meta || {}).at === (prev.meta || {}).at &&
        STORES.every((s) => sameRows((kept.file || {})[s], before[s])),
        `${(kept.meta || {}).at} against ${(prev.meta || {}).at}` + (kept.error ? ` · ${kept.error}` : ""));

  /* A RESTORE THAT STOPS PART WAY. It replaces the copy as it begins — the site was whole then — and the copy then
     stays that state through the next restore, which starts on a site holding part of a file. */
  const whole = await download();
  const half = await upload(mark.file);
  const h1 = await api("adminRestoreBackup", { upload: half.id, apply: true });
  const h2 = await api("adminRestoreBackup", { upload: half.id, apply: true });
  check("  SEPT-3: a restore is begun, writes part of its file, and is left there",
        !!half.id && h1.ok === true && h1.done === false && h2.ok === true && h2.done === false && Number(h2.wrote) > 0,
        JSON.stringify({ h1: { ok: h1.ok, done: h1.done }, h2: { ok: h2.ok, done: h2.done, wrote: h2.wrote } }));
  const atHalf = await download("adminPreviousBackup");
  check("  SEPT-3: …and as it began it replaced the copy with the whole site it started from",
        !!atHalf.file && (atHalf.meta || {}).at !== (kept.meta || {}).at &&
        STORES.every((s) => sameRows((atHalf.file || {})[s], (whole.file || {})[s])),
        `${(atHalf.meta || {}).at} · differs: ` +
        STORES.filter((s) => !sameRows((atHalf.file || {})[s], (whole.file || {})[s])).join(" "));
  const nextUp = await upload(whole.file);
  const nd = await api("adminRestoreBackup", { upload: nextUp.id, apply: false });
  check("  SEPT-3: the next restore's dry run says the copy is kept, because the last restore did not finish",
        !!nd.point && nd.point.keep === true && nd.point.why === "unfinished" && nd.point.at === (atHalf.meta || {}).at,
        JSON.stringify(nd.point || null));
  let n1 = await api("adminRestoreBackup", { upload: nextUp.id, apply: true });
  let gn = 0;
  while (n1.ok && !n1.done && gn++ < 400) n1 = await api("adminRestoreBackup", { upload: nextUp.id, apply: true });
  const afterNext = await download("adminPreviousBackup");
  check("  SEPT-3: that restore runs to the end, and the copy is still the whole site from before the stopped one",
        n1.ok === true && n1.done === true && (afterNext.meta || {}).at === (atHalf.meta || {}).at &&
        STORES.every((s) => sameRows((afterNext.file || {})[s], (whole.file || {})[s])),
        `${JSON.stringify({ ok: n1.ok, done: n1.done })} · ${(afterNext.meta || {}).at} against ${(atHalf.meta || {}).at}`);
  const thirdUp = await upload(whole.file);
  const td = await api("adminRestoreBackup", { upload: thirdUp.id, apply: false });
  check("  SEPT-3: once a restore has finished, the next one replaces the copy again, and its dry run says so",
        !!td.point && td.point.keep === false, JSON.stringify(td.point || null));
  let t1 = await api("adminRestoreBackup", { upload: thirdUp.id, apply: true });
  let gt = 0;
  while (t1.ok && !t1.done && gt++ < 400) t1 = await api("adminRestoreBackup", { upload: thirdUp.id, apply: true });
  const afterThird = await download("adminPreviousBackup");
  check("  SEPT-3: …and it did",
        t1.ok === true && t1.done === true && !!(afterThird.meta || {}).at && (afterThird.meta || {}).at !== (atHalf.meta || {}).at,
        `${(afterThird.meta || {}).at} against ${(atHalf.meta || {}).at}`);
}

/* ====== AUDIT-4 · AN UNCHANGED BACKUP RESTORES TO THE SAME ACCOUNTS, AND THE PREVIEW SEES EVERY DIFFERENCE ======
 *
 * The flags a feature keeps on a person's profile — a test account, SPILL Admin, not on People yet, the SPILL status
 * and a SPILL suspension, the time a member set their own links — have to come back from a restore exactly as they
 * went, and a file that changes one has to say so in the preview. Each case below starts from every flag set
 * (seedFlags), so a case that loses them does not hide the next case's own result. Accounts are fictional, at
 * example.org. Not on People yet, the SPILL status and the suspension are written only by Badger SPILL's signed calls,
 * so they are placed here by a restore of a file carrying them; the test mark, SPILL Admin and the member's links go
 * through their own actions. "Stored row" is adminPerson's `person`, read fresh for every account on the roster. */
console.log("\n  AUDIT-4 · every account flag survives a restore, and the preview sees one taken off");
{
  const A4 = Object.fromEntries(["alpha", "bravo", "charlie", "delta", "echo"].map((n) => [n, `audit4.${n}@example.org`]));
  const A4_PW = "audit4-start-Aa1";
  {
    const head = ["Email", "Name", "Permission", "Active", "Starting password", "Pronouns"];
    const rows = Object.entries(A4).map(([n, u]) => [u, `${n[0].toUpperCase()}${n.slice(1)} Fictional`, "member", "yes", A4_PW, "they/them"]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    await api("adminImportPeople", { csv });
    const imp = await api("adminImportPeople", { csv, apply: true });
    check("AUDIT-4: five fictional accounts at example.org are on the roster", imp.ok === true, JSON.stringify(imp).slice(0, 200));
  }
  const STATUS = { status: "trainee", label: "Trainee", programYear: "2026-27", ssid: null, updatedAt: "2026-10-01T00:00:00.000Z" };
  const SUSPENSION = { suspended: true, at: "2026-10-02T00:00:00.000Z", held: true };
  const stored = async (u) => ((await api("adminPerson", { username: u })) || {}).person || null;
  const profileOf = (row) => (row && row.profile) || {};
  const flagsHeld = async () => {
    const a = await stored(A4.alpha), b = await stored(A4.bravo), c = await stored(A4.charlie);
    const d = await stored(A4.delta), e = await stored(A4.echo), g = await api("adminPerson", { username: GRANTED.username });
    return { test: profileOf(a).test === true, spillAdmin: profileOf(b).spillAdmin === true,
             spillUnlisted: profileOf(c).spillUnlisted === true, spillStatus: sameRows(profileOf(c).spillStatus, STATUS),
             spillSuspension: sameRows(profileOf(d).spillSuspension, SUSPENSION) && !!d && d.active === false,
             links: !!profileOf(e).linksSelfAt && !!profileOf(e).instagram,
             areaAndGrants: String(g.area || "") === GRANTED_AREA && JSON.stringify(g.grants || []) === JSON.stringify(GRANTED_GRANTS) };
  };
  const allHeld = (f) => Object.values(f).every(Boolean);
  const runRestore = async (id) => {
    let r = await api("adminRestoreBackup", { upload: id, apply: true });
    let guard = 0;
    while (r.ok && !r.done && guard++ < 400) r = await api("adminRestoreBackup", { upload: id, apply: true });
    return r;
  };
  const restoreAll = async (obj) => {
    const up = await upload(obj);
    return up.id ? runRestore(up.id) : { ok: false, error: up.error };
  };
  const seedFlags = async () => {
    if (allHeld(await flagsHeld())) return true;
    const base = await download();
    if (!base.file) return false;
    for (const row of base.file.people) {
      if (row.username === A4.charlie) row.profile = { ...row.profile, spillUnlisted: true, spillStatus: STATUS };
      if (row.username === A4.delta) { row.active = false; row.profile = { ...row.profile, spillSuspension: SUSPENSION }; }
    }
    const r = await restoreAll(base.file);
    await api("adminSetTest", { username: A4.alpha, test: true });
    await api("adminSetSpillAdmin", { username: A4.bravo, spillAdmin: true });
    await call("a4echo", "login", { username: A4.echo, password: A4_PW });
    await call("a4echo", "saveMyLinks", { instagram: "echo.fictional" });
    return r.ok === true && r.done === true && allHeld(await flagsHeld());
  };
  /* every account's stored row, by address */
  const rowsNow = async () => {
    const out = {};
    for (const p of ((await api("adminRoster")) || {}).roster || []) out[p.username] = await stored(p.username);
    return out;
  };
  const differ = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((u) => !sameRows(x[u], y[u]));
  /* People as an ordinary member reads it */
  const peopleSeen = async () => {
    const d = await call("a4echo", "directory", {});
    return d.ok === true && Array.isArray(d.people) ? d.people : null;
  };
  const emails = (list) => (list || []).map((p) => p.email).sort();
  /* Two readings of People are the same when they hold the same addresses and every card shows the same fields. Matched
     by address, not by position: People sorts by name, and names that tie have no defined order before or after a
     restore. `cardsDiffer` names the addresses whose card changed, for the detail line. */
  const byAddress = (list) => Object.fromEntries((list || []).map((p) => [p.email, p]));
  const samePeople = (x, y) => !!x && !!y && x.length === y.length && sameRows(byAddress(x), byAddress(y));
  const cardsDiffer = (x, y) => { const a = byAddress(x), b = byAddress(y);
    return Object.keys(a).filter((u) => u in b && !sameRows(a[u], b[u])); };
  const storeRow = (dry, name) => (((dry || {}).preview || {}).stores || []).find((s) => s.store === name) || {};
  const otherChanges = (dry, name) => (((dry || {}).preview || {}).changed || []).filter((s) => s.store !== name).map((s) => s.store);
  /* A file in the shape the backup had before it carried whole profiles: the stores it had, and each person's
     profile cut to the registry's fields plus `area` and `grants`. */
  const OLD_STORES = ["format", "takenAt", "site", "kv", "people", "person_alias", "prefs", "progress", "events",
                      "acceptances", "notice_versions"];
  const OLD_KEYS = [...FIELDS.filter((f) => !f.core).map((f) => f.key), "area", "grants"];
  const oldFormat = (f) => {
    const out = Object.fromEntries(OLD_STORES.filter((k) => k in f).map((k) => [k, f[k]]));
    out.people = (f.people || []).map((p) => ({ ...p, profile: Object.fromEntries(OLD_KEYS
      .filter((k) => (p.profile || {})[k] != null).map((k) => [k, p.profile[k]])) }));
    return out;
  };

  /* ---- A fresh backup, restored unchanged ---- */
  check("AUDIT-4: the fictional accounts hold every flag before the copy is taken", await seedFlags(),
        JSON.stringify(await flagsHeld()));
  const goalDue = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
  const goalSet = await api("adminAddGoals", { rows: [{ username: A4.echo, title: "Echo's fictional goal", due: goalDue }] });
  const adj = await api("adminRewardAdjust", { username: A4.echo, points: 25, coins: 100, reason: "Echo's fictional points" });
  const records = async () => ({ goals: ((await api("adminGoalsFor", { username: A4.echo })) || {}).goals || null,
                                 history: ((await api("adminRewardsFor", { username: A4.echo })) || {}).history || null });
  const rec1 = await records();
  const before1 = await rowsNow(), seen1 = await peopleSeen();
  check("AUDIT-4: an ordinary member's People leaves out the test account and the one not on People yet",
        !!seen1 && !emails(seen1).includes(A4.alpha) && !emails(seen1).includes(A4.charlie) && emails(seen1).includes(A4.bravo),
        JSON.stringify(emails(seen1).filter((u) => u.endsWith("@example.org"))));
  const fresh = await download();
  const upFresh = await upload(fresh.file);
  const dry1 = upFresh.id ? await api("adminRestoreBackup", { upload: upFresh.id, apply: false }) : { ok: false, error: upFresh.error };
  check("AUDIT-4: the preview of a fresh backup says nothing would change",
        dry1.ok === true && Array.isArray((dry1.preview || {}).changed) && dry1.preview.changed.length === 0,
        JSON.stringify((dry1.preview || {}).changed || dry1.error || null).slice(0, 240));
  const r1 = upFresh.id ? await runRestore(upFresh.id) : { ok: false };
  const after1 = await rowsNow(), seen2 = await peopleSeen();
  check("AUDIT-4: a fresh backup restored unchanged leaves every account flag as it was",
        r1.ok === true && r1.done === true && differ(before1, after1).length === 0 && allHeld(await flagsHeld()),
        `changed: ${differ(before1, after1).slice(0, 6).join(" ")} · ${JSON.stringify(await flagsHeld())}`);
  check("AUDIT-4: …and an ordinary fictional member sees the same People before and after",
        samePeople(seen1, seen2),
        `before ${emails(seen1).length}, after ${emails(seen2).length} · now listed: ` +
        emails(seen2).filter((u) => !emails(seen1).includes(u)).join(" ") + ` · card changed: ${cardsDiffer(seen1, seen2).join(" ")}`);
  check("AUDIT-4: …and the check after the restore reports nothing left over",
        Array.isArray(r1.left) && r1.left.length === 0, JSON.stringify(r1.left || r1.error || null).slice(0, 200));
  const rec2 = await records();
  check("AUDIT-4: …and the records the file does not carry are left as they were: a goal and a points history",
        goalSet.ok === true && adj.ok === true && Array.isArray(rec1.history) && rec1.history.length > 0 &&
          sameRows(rec1, rec2),
        JSON.stringify({ goalSet: goalSet.ok || goalSet.error, adj: adj.ok || adj.error, same: sameRows(rec1, rec2) }));

  /* ---- A backup edited to clear one flag, previewed, then applied; then the safety copy put back ---- */
  await seedFlags();
  const before2 = await rowsNow(), seen3 = await peopleSeen();
  const edited = await download();
  const alphaRow = ((edited.file || {}).people || []).find((p) => p.username === A4.alpha);
  const carried = !!alphaRow && profileOf(alphaRow).test === true;
  if (alphaRow && alphaRow.profile) delete alphaRow.profile.test;
  const up2 = await upload(edited.file);
  const dry2 = up2.id ? await api("adminRestoreBackup", { upload: up2.id, apply: false }) : { ok: false, error: up2.error };
  const ppl2 = storeRow(dry2, "people");
  const mid2 = await rowsNow();
  check("AUDIT-4: a backup edited to clear one flag shows that difference in the preview — People, one changed",
        dry2.ok === true && carried && ppl2.changed === 1 && ppl2.added === 0 && otherChanges(dry2, "people").length === 0,
        `the file carried the flag: ${carried} · ${JSON.stringify(ppl2)} · others: ${otherChanges(dry2, "people").join(" ")}`);
  check("AUDIT-4: …and nothing was written by the preview: every account as it was, the flag still set",
        differ(before2, mid2).length === 0 && profileOf(mid2[A4.alpha]).test === true,
        `changed: ${differ(before2, mid2).join(" ")}`);
  const r2 = up2.id ? await runRestore(up2.id) : { ok: false };
  const after2 = await rowsNow(), seen4 = await peopleSeen();
  check("AUDIT-4: applied, that file takes that one flag off and changes no other account",
        r2.ok === true && r2.done === true && JSON.stringify(differ(before2, after2)) === JSON.stringify([A4.alpha]) &&
          profileOf(after2[A4.alpha]).test !== true && Array.isArray(r2.left) && r2.left.length === 0 &&
          emails(seen4).includes(A4.alpha),
        `changed: ${differ(before2, after2).slice(0, 6).join(" ")} · left ${JSON.stringify(r2.left || null).slice(0, 120)}`);
  const safety = await download("adminPreviousBackup");
  const r3 = safety.file ? await restoreAll(safety.file) : { ok: false, error: safety.error };
  const after3 = await rowsNow(), seen5 = await peopleSeen();
  check("AUDIT-4: the safety copy restores the state from before the restore, including those flags",
        r3.ok === true && r3.done === true && differ(before2, after3).length === 0 && allHeld(await flagsHeld()),
        `changed: ${differ(before2, after3).slice(0, 6).join(" ")} · ${JSON.stringify(await flagsHeld())}`);
  check("AUDIT-4: …and the member's People is what it was before that restore",
        samePeople(seen3, seen5), `listed now and not before: ${emails(seen5).filter((u) => !emails(seen3).includes(u)).join(" ")}` +
        ` · listed before and not now: ${emails(seen3).filter((u) => !emails(seen5).includes(u)).join(" ")} · card changed: ${cardsDiffer(seen3, seen5).join(" ")}`);

  /* ---- A backup made before this change ---- */
  await seedFlags();
  const before4 = await rowsNow(), seen6 = await peopleSeen();
  const cur = await download();
  const old = cur.file ? oldFormat(cur.file) : null;
  const echoOld = old && old.people.find((p) => p.username === A4.echo);
  if (echoOld) echoOld.profile.pronouns = "she/her";
  const up4 = old ? await upload(old) : { id: "", error: cur.error };
  const dry4 = up4.id ? await api("adminRestoreBackup", { upload: up4.id, apply: false }) : { ok: false, error: up4.error };
  const ppl4 = storeRow(dry4, "people");
  check("AUDIT-4: the preview of a backup made before this change names only what it changes — People, one changed",
        dry4.ok === true && ppl4.changed === 1 && ppl4.added === 0 && otherChanges(dry4, "people").length === 0,
        `${JSON.stringify(ppl4)} · others: ${otherChanges(dry4, "people").join(" ")} · ${dry4.error || ""}`);
  const r4 = up4.id ? await runRestore(up4.id) : { ok: false };
  const after4 = await rowsNow(), seen7 = await peopleSeen();
  const { pronouns: p4a, ...echoRest4 } = profileOf(after4[A4.echo]);
  const { pronouns: p4b, ...echoRestB } = profileOf(before4[A4.echo]);
  check("AUDIT-4: a backup made before this change restores without clearing any flag it does not mention",
        r4.ok === true && r4.done === true && allHeld(await flagsHeld()) &&
          JSON.stringify(differ(before4, after4)) === JSON.stringify([A4.echo]) && sameRows(echoRest4, echoRestB) &&
          emails(seen6).join(" ") === emails(seen7).join(" "),
        `changed: ${differ(before4, after4).slice(0, 6).join(" ")} · ${JSON.stringify(await flagsHeld())}`);
  check("AUDIT-4: …and it still restores the fields it carries: the member's pronouns are the file's",
        p4a === "she/her" && p4b === "they/them", `${JSON.stringify(p4b)} -> ${JSON.stringify(p4a)}`);
  check("AUDIT-4: …and the check after it reports nothing left over",
        Array.isArray(r4.left) && r4.left.length === 0, JSON.stringify(r4.left || r4.error || null).slice(0, 200));
}

/* ====== AND THE ONE PERSON THE LOOP MAY NOT SIGN OUT WHILE IT IS RUNNING ======
 *
 * CONTRACT.md rule 6: a destructive bulk action excludes the actor, and stops rather than
 * continuing past a step that changes who is acting. A restore now runs over several calls, so
 * ending the acting super admin's session in the middle of one abandons the restore half way —
 * the exact failure this lane exists to remove. They are excluded from every page, and their
 * own account is done LAST, once there is nothing left to abandon.
 *
 * Driven by a second super admin whom the FILE puts back to director, so the row that changes
 * is the row of the person pressing the button. It is last in this file because it ends that
 * person's session, which is the point. */
console.log("\n  the restore cannot sign out the person running it, until it has finished");
{
  const two = PEOPLE[0].username;
  await api("adminSetTier", { username: two, tier: "super" });
  const inn = await call("second", "login", { username: two, password: PEOPLE[0].password });
  check("a second super admin is signed in, and the file has them as a director",
        inn.ok === true && (inn.user || {}).tier === "super" &&
        (file.people || []).some((r) => r.username === two && r.tier === "director"),
        JSON.stringify((inn || {}).user || {}).slice(0, 160));

  const text = JSON.stringify(file);
  const begin = await call("second", "adminRestoreBegin", { bytes: text.length });
  const size = Number(begin.partChars || 0);
  let sent = begin.ok && size > 0;
  for (let i = 0; sent && i * size < text.length; i++) {
    const r = await call("second", "adminRestorePart",
      { id: begin.id, seq: i, of: Math.ceil(text.length / size), text: text.slice(i * size, (i + 1) * size) });
    if (!r.ok) sent = false;
  }
  check("  they upload the file", sent === true, JSON.stringify(begin).slice(0, 160));

  /* After every call, the phase the restore stands at and the runner's tier in their stored row, read by the other
     super admin's session so the reading never depends on the runner's own. */
  const storedTier = async () => ((await api("adminPerson", { username: two })).person || {}).tier || "";
  const seen = [];
  let r = await call("second", "adminRestoreBackup", { upload: begin.id, apply: true });
  seen.push([r.done ? "done" : r.phase, await storedTier()]);
  let guard = 0;
  while (r.ok && !r.done && guard++ < 400) {
    r = await call("second", "adminRestoreBackup", { upload: begin.id, apply: true });
    seen.push([r.done ? "done" : r.phase, await storedTier()]);
  }
  check("  THE RESTORE FINISHES, even though the file demotes the person running it",
        r.ok === true && r.done === true, `${guard} more call(s) · ${JSON.stringify(r).slice(0, 200)}`);
  const beforeLast = seen.slice(0, -1);
  check("AUDIT-5: …and the runner's own row is demoted only in the final phase: a super admin after every call until the actor phase, the file's director after it",
        r.done === true && seen.length > 2 && JSON.stringify(seen[seen.length - 1]) === '["done","director"]' &&
          beforeLast[beforeLast.length - 1][0] === "actor" && beforeLast.every(([, t]) => t === "super"),
        JSON.stringify(seen).slice(0, 400));
  check("AUDIT-5: …and the check after it reports nothing left over",
        Array.isArray(r.left) && r.left.length === 0, JSON.stringify(r.left || r.error || null).slice(0, 200));
  check("  and only then does it end their session, and say so",
        r.signedOutYou === true, JSON.stringify(r).slice(0, 200));
  const after = await call("second", "me", {});
  check("  they are signed out", after.ok === false && after.auth === true,
        JSON.stringify(after).slice(0, 160));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
