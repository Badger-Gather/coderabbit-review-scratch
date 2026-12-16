/* Editability pass — walks every route in the RUNNING app and reports every visible string a
 * director cannot click and change, with the reason it is unreachable.
 *
 *   node scripts/editability.mjs                 # every route in gates/routes.json
 *   node scripts/editability.mjs '#/home,#/admin'
 *   OUT=out/EDITABILITY.md node scripts/editability.mjs
 *
 * Run from the package root, with the local rig already up:  npm run dev
 *
 * Why it does not read gates/editable.mjs's answer: that gate contains
 *     if (!ns) { rows.editable++; return; }    // "no nostamp, so the observer stamps it"
 * which books an element as editable because it lacks a nostamp, without checking a key exists.
 * For span, a, td, strong and friends the observer never stamps. That branch is why "0 UNOWNED"
 * has coexisted with hundreds of unreachable member-facing strings. This script asks the only
 * question that decides it: does the element carry data-edit or data-cms in the rendered DOM.
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT || process.cwd();
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8787";
const OUT = process.env.OUT || path.join(ROOT, "out", "EDITABILITY.md");
const CLASSIFIER = fs.readFileSync(path.join(HERE, "classify.js"), "utf8");

const die = (m) => { console.log(`editability: ${m}`); console.log("0 routes walked, 0 strings scanned — DID NOT RUN"); process.exit(1); };

/* --- Guard 1: the classifier's AUTO_SEL must match the app's, or every count is fiction ----- */
const appPath = path.join(ROOT, "repo/assets/js/app.js");
if (!fs.existsSync(appPath)) die(`repo/assets/js/app.js not found under ${ROOT}. Run from the package root or set BSI_ROOT.`);
const appSrc = fs.readFileSync(appPath, "utf8");
const appSel = (appSrc.match(/var AUTO_SEL\s*=\s*([\s\S]*?);/) || [])[1];
const mineSel = (CLASSIFIER.match(/var AUTO_SEL\s*=\s*([\s\S]*?);/) || [])[1];
const norm = (s) => (s || "").replace(/["'+\s]/g, "");
if (!appSel) die("could not find AUTO_SEL in app.js — the selector list moved. Fix the guard before trusting any finding.");
if (norm(appSel) !== norm(mineSel)) {
  console.log("editability: AUTO_SEL in app.js and in scripts/classify.js DISAGREE.");
  console.log("  app.js    :", norm(appSel).slice(0, 200));
  console.log("  classify  :", norm(mineSel).slice(0, 200));
  die("update classify.js to match, re-run scripts/calibrate.mjs, then run this again");
}

/* --- The exportable copy sheet ------------------------------------------------------------
   RULED 28 August 2026: "nothing should be locked, either editable on the page or as an
   exportable spreadsheet", and the sheet counts as a route. So the headline number is no longer
   "carries no key" — it is REACHABLE BY NEITHER, and answering that needs the sheet's contents.

   Taken from export_copy.collect(), the same function that builds the sheet, never from a second
   list. NOT from repo/assets/js/copy-index.js: that is fold_preview.py's in-page finder index, a
   different artefact holding 1,444 strings where the sheet holds 5,984, and using it under-reports
   what a director can already reword by a factor of four. */
let EXPORT = new Set();
/* Sheet texts that exist ONLY as a literal in app.js or index.html — see the note in the try
   block below for why they are a weaker credit than a text a content file backs. */
const CODE_ONLY = new Set();
try {
  const out = execFileSync("python3", [path.join(HERE, "_export_texts.py"), "--stems"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const withStems = JSON.parse(out);
  EXPORT = new Set(Object.keys(withStems));
  /* A ROW IS APPLIED BY KEY, NEVER BY TEXT, and that makes two kinds of sheet credit rather than
     one. tools/import_copy_review.py patches an app.js row at the scanner's byte offsets for
     that ONE literal, and a module JSON row at that row's path. So:
       · a text backed by a CONTENT file is data the render pulls in — change the row and every
         element drawing that field changes with it. The credit is exact.
       · a text that exists ONLY as a code literal changes exactly one literal. If the element
         that rendered this finding is a DIFFERENT, unkeyed literal with the same words, the
         sheet cannot reach it and the credit is wrong.
     Found by reading the import side rather than assuming it: the design system's specimen
     button says "Cancel" as a bare literal, "Cancel" is in the sheet under another key, and this
     pass has been calling that reachable. Counted separately from here on so the weaker half is
     visible instead of averaged into the strong one. */
  for (const [t, stems] of Object.entries(withStems)) {
    if (stems.every((x) => x === "app" || x === "index")) CODE_ONLY.add(t);
  }
  console.log(`the copy sheet carries ${EXPORT.size} strings — a finding present there is reachable, not a defect`);
  console.log(`${CODE_ONLY.size} of them exist only as a code literal, which the sheet patches by offset and not by words`);
} catch (e) {
  console.log(`editability: could not read the copy sheet (${String(e.message).slice(0, 90)}) — every finding will count as unreachable, which OVERSTATES the problem`);
}
/* A SENTENCE ASSEMBLED FROM A TEMPLATE IS STILL THE TEMPLATE. 28 August 2026.
   `edf("app:nav:duecount", "training {w} still to do", …)` is keyed and IS in the sheet, but the
   page renders "2 training requirements still to do" — the placeholder filled and a count put in
   front of it by countBadge. Comparing rendered text to sheet text can never match those, so the
   pass called the single most-repeated string on the site unreachable 71 times, on all 71 routes,
   when a director could already reword it.

   195 export rows carry a {placeholder}. Each becomes a pattern; the LITERAL parts must total 12
   characters or more before it is allowed to match anything, because "{a} {b}" would otherwise
   match the whole site. Matched as CONTAINED rather than whole, since the number countBadge puts
   in front is not part of the template — and that is the one place a contained match is right,
   because the template is a fragment of the rendered string by construction. */
const TEMPLATES = [];
for (const c of EXPORT) {
  if (!c.includes("{")) continue;
  const literal = c.replace(/\{\w+\}/g, "").replace(/\s+/g, " ").trim();
  const rx = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{\w+\\\}/g, "(.+?)");
  try {
    /* A SHORT TEMPLATE IS NOT AN UNUSABLE ONE, IT JUST NEEDS A STRICTER TEST. 29 August 2026.
       The literal-length floor was set at 12 characters so that "{a} {b}" could not match the
       whole site. It also threw away "In {area}" — three literal characters — which is the
       sub-nav's own label, keyed as app:subnav:lab-in-area, with the area title keyed beside it.
       17 findings sat in the unreachable pool because the instrument would not look at them.

       Loosening the floor is not the answer: matched as CONTAINED, `In (.+?)` hits any sentence
       with "In " anywhere in it. The answer is to check what the placeholder CAUGHT. A rendered
       string belongs to a template only if the template's literal parts line up AND the value in
       the gap is itself a string the sheet or the roster carries — "In Executive" is
       "In {area}" filled with "Executive", and "Executive" is area:executive:title.

       Long templates keep the loose test: their literal half is evidence enough, and the value in
       the gap is often a number or a date that is nobody's copy. */
    TEMPLATES.push({ rx: new RegExp(literal.length >= 12 ? rx : "^" + rx + "$"), strict: literal.length < 12 });
  } catch (e) { /* a template that will not compile is skipped */ }
}
console.log(`${TEMPLATES.length} of the sheet's rows are templates with placeholders — a rendered sentence that matches one is reachable through it`);

/* The report truncates at 90 characters, so a long finding is matched by its head. */
const inSheet = (t) => {
  const x = String(t || "").trim();
  if (!x) return false;
  if (EXPORT.has(x)) return true;
  if (x.length >= 88) { for (const c of EXPORT) if (c.startsWith(x.slice(0, 88))) return true; }
  return false;
};
/* A DISPLAY SPLIT IS NOT A DIFFERENT STRING. 29 August 2026.
   Two render sites cut a sheet-carried string up for layout, and the pass saw the pieces:

     app.js:23229  a resource's name is split on its LAST SPACE so the external-link icon cannot
                   orphan — `head` + `<span class="res-tail">` + tail. "Mental Health Services"
                   renders as "Mental Health " and "Services", and the WHOLE NAME is in the sheet
                   as resources:items=*:name. Reword the name and the tail changes with it.
     the import table  a column's accepted headings render as aliases.join(", "). Every alias is
                   its own row in the sheet since the roster-columns commit.

   Both are reachable: a director changes the sheet row and the rendered fragment follows. Modelled
   EXACTLY as the render does it — last-space head/tail, and a comma join whose every part is a
   sheet row — rather than "is this a substring of anything", which would call half the site
   reachable. */
/* Declared here and FILLED from the running site further down — the roster through
   adminRoster, the records through the events action. Only the declaration is hoisted, so
   that --self-test can exercise the tests that read them without starting a browser. */
let ROSTER = new Set();
let RECORDS = new Set();

const SPLIT_PARTS = new Set();
for (const c of EXPORT) {
  const cut = c.lastIndexOf(" ");
  if (cut > 0) { SPLIT_PARTS.add(c.slice(0, cut + 1).trim()); SPLIT_PARTS.add(c.slice(cut + 1).trim()); }
}
const isDisplaySplit = (t) => {
  const x = String(t || "").trim();
  if (x.length < 2) return false;
  if (SPLIT_PARTS.has(x)) return true;
  /* A LEADING DIVIDER IS NOT PART OF THE STRING. The links admin draws each record as
     `<span class="muted"> · ` + short + `</span>`, so the DOM reads "· win.badgersupports.org"
     while the sheet holds "win.badgersupports.org". The bullet is layout — it separates the name
     from what follows and nobody would reword it — so strip a leading or trailing divider and ask
     again. Only these characters, and only at the ends: a divider INSIDE a sentence is part of the
     sentence and must not be touched. */
  /* A COLON JOINS TWO KEYED STRINGS EXACTLY AS THE BULLET DOES. app.js:24649 draws the module
     footer as `edb("app:paintStep:previous-module", "Previous Module")` followed by
     `<span class="sn-t">: ` + the module's own title, so the DOM reads ": Programming" while
     the sheet holds "Programming". Same shape, same reason, one more character in the class. */
  const bare = x.replace(/^[·•|:—–-]\s*/, "").replace(/\s*[·•|:—–-]$/, "").trim();
  if (bare !== x && bare.length >= 2 && (EXPORT.has(bare) || SPLIT_PARTS.has(bare) || ROSTER.has(bare) || RECORDS.has(bare))) return true;
  /* TWO EDITABLE STRINGS PUT IN ONE ELEMENT BY A SEPARATOR. The ", " case has been here since
     the roster-columns commit — the import table joins a column's accepted headings with it.
     The same render happens with " · " and with ": ":
       app.js:15136  a resource's address and its hours, `[r.where, r.hours].join(" · ")`
       app.js:23373  an advisor's label and their address, `esc(x.label) + ": " + esc(x.value)`
     EVERY part must be a WHOLE string one of the routes already carries — never a prefix, which
     is the trap that produced three wrong headline numbers in two days. Two parts minimum, and
     a part under two characters disqualifies the whole match. */
  for (const sep of [", ", " · ", ": "]) {
    if (!x.includes(sep)) continue;
    const parts = x.split(sep).map((v) => v.trim()).filter(Boolean);
    if (parts.length > 1 && parts.every((v) => v.length >= 2 &&
        (EXPORT.has(v) || ROSTER.has(v) || RECORDS.has(v)))) return true;
  }
  return false;
};

/* WHAT COUNTS AS A NUMBER. 27 August 2026.
   The 28 August ruling is that "the template around them is copy and belongs in the sheet; only
   the number is data" — so a template's gap is allowed to hold a number and still be credited.
   The test for "a number" was two regexes, and between them they let through "8/27/2026" and
   rejected these, every one of which is a value no person would ever reword:

     "2026-27"     the academic year, whose dash is an EN dash and not the ASCII one in the class,
                   so `{who} · Year {y}` was rejected on the account page
     "10:30 AM"    a clock time. Thirteen weekly meetings on #/admin/eventweekly matched
                   `{day}s, {from} to {to}` and were thrown out on the meridiem
     "September 30"  a date toLocaleDateString wrote in words, which is what `Due {date}` is
                   handed on every training requirement
     "94f4f2f4…"   a sha256. `Fingerprint {h}` is keyed, in the sheet, and was rejected because
                   its gap holds a digest

   Each clause below names one of those and matches nothing else. This is deliberately NOT a
   loosening of the literal-length floor, which is the thing the 29 August note warned against:
   the floor still decides which templates get the strict test, and the strict test still demands
   that every gap be a sheet row, a roster value, a record value, or one of these. */
const isDataValue = (v) => {
  const x = String(v || "").trim();
  if (!x) return false;
  /* AT LEAST ONE DIGIT, in every clause. Without it the first line below calls a bare "\u2014" or
     "()" a number, and a rule that credits punctuation on its own credits anything. */
  if (!/\d/.test(x)) return false;
  return /^[\d.,:/%()~\s\u00b7\u2022\u2013\u2014-]+$/.test(x)  /* a run of digits and the marks that separate, wrap or qualify them; the tilde is notation for "about" */
    || /^\d{1,2}\/\d{1,2}\/\d{2,4}/.test(x)              /* a slashed date, with or without a time behind it */
    || /^\d{1,2}(:\d{2})?\s?[AP]\.?M\.?$/i.test(x)        /* a clock time */
    || /^[0-9a-f]{16,}$/i.test(x)                          /* a digest */
    || (/^(?:\d{1,2}\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{1,2})?,?(?:\s+\d{4})?$/i.test(x));
};

const inTemplate = (t) => {
  const x = String(t || "").trim();
  if (x.length < 4) return false;
  for (const tpl of TEMPLATES) {
    const m = tpl.rx.exec(x);
    if (!m) continue;
    if (!tpl.strict) return true;
    /* Every gap the template left must be filled by something the sheet or the roster already
       carries. That is what separates "In Executive" from "In the meantime, ask a director". */
    /* A gap may be filled by a string the sheet or the roster carries — or by a NUMBER or a DATE,
       which is the one thing the 28 August ruling says is genuinely not copy: "the template around
       them is copy and belongs in the sheet; only the number is data". Without this, a keyed
       template like "· {n} pages" can never be credited, because "3" will never be a sheet row. */
    const isData = isDataValue;
    const caught = m.slice(1).map((v) => String(v || "").trim()).filter(Boolean);
    if (caught.length && caught.every((v) => EXPORT.has(v) || ROSTER.has(v) || RECORDS.has(v) || isData(v))) return true;
  }
  return false;
};

/* --- The maths, against cases chosen to fail it -------------------------------------------
   `node scripts/editability.mjs --self-test`, and ops/check.mjs is welcome to it.

   Every rule below decides whether a string is REACHABLE, so a rule that is too generous does
   not report a smaller problem — it reports a solved one. Both directions are asserted, and the
   negatives are the half that matters: "Monday" is a word, "min" is a word, and a rule that
   calls either of them a number has stopped measuring anything. */
if (process.argv.includes("--self-test")) {
  let bad = 0;
  const t = (name, got, want) => { if (got !== want) { bad++; console.log(`  FAIL ${name}: got ${got}, want ${want}`); } };

  /* Data — the one survivor the 28 August ruling names. */
  for (const v of ["2026\u201327", "10:30 AM", "4 PM", "9:30 AM", "September 30", "27 February 2026",
                   "94f4f2f4cd95d59755783a4de53b4cefece33262dcd135bf97eae92dbee47a62",
                   "0 / 6", "8/27/2026 12:19 AM", "112", "1 \u00b7 2", "\u2014 17",
                   /* the Skills Guide's meta line, once "min" was given a key of its own */
                   "6  \u00b7 ~19  \u00b7", "5  \u00b7 ~14  \u00b7"])
    t(`isDataValue(${JSON.stringify(v)})`, isDataValue(v), true);

  /* NOT data. Each of these is a word somebody could reword, and every one of them would be
     silently credited by a rule one character looser than the ones above. */
  for (const v of ["Monday", "Peer Support Group", "min", "Due", "Version", "September", "AM",
                   "6  \u00b7 ~19 min \u00b7",   /* the SAME line BEFORE "min" was keyed — still a defect */
                   "112px", "Fingerprint", "Exec Worktime", "no grad term on file", ""])
    t(`isDataValue(${JSON.stringify(v)})`, isDataValue(v), false);

  /* A join is credited only when EVERY part is a whole string a route already carries. The
     negatives here are the prefix trap and the half-known join: one part in the sheet and one
     part in nothing must NOT pass, or the rule reports the site as solved. */
  EXPORT.add("Mental Health Services"); EXPORT.add("24/7"); EXPORT.add("Programming");
  EXPORT.add("333 East Campus Mall, Madison, WI 53715");
  t('join "address \u00b7 hours"', isDisplaySplit("333 East Campus Mall, Madison, WI 53715 \u00b7 24/7"), true);
  t('divider ": Programming"', isDisplaySplit(": Programming"), true);
  t('join with an unknown half', isDisplaySplit("333 East Campus Mall, Madison, WI 53715 \u00b7 Tuesdays only"), false);
  t('a prefix is not a part', isDisplaySplit("Mental Health \u00b7 24/7"), false);
  t('one part only', isDisplaySplit("Programming"), false);
  t('a divider inside a sentence', isDisplaySplit("Report a Concern \u00b7 Something Nobody Keyed"), false);

  console.log(bad ? `\nself-test: ${bad} FAILED` : "self-test: every case passed");
  process.exit(bad ? 1 : 0);
}

/* --- Guard 2: the calibration must have passed. A check never seen to fail proves nothing. -- */
if (!process.env.SKIP_CALIBRATION) {
  const { execFileSync } = await import("node:child_process");
  try {
    execFileSync(process.execPath, [path.join(HERE, "calibrate.mjs")], { stdio: "pipe" });
  } catch {
    die("scripts/calibrate.mjs FAILED — the classifier cannot see one of its own cases. Fix that first.");
  }
}

/* --- routes ------------------------------------------------------------------------------- */
const manifest = path.join(ROOT, "gates/routes.json");
let routes = process.argv[2] ? process.argv[2].split(",").map((s) => s.trim()).filter(Boolean) : null;
if (!routes) {
  if (!fs.existsSync(manifest)) die("gates/routes.json not found and no route list given");
  routes = JSON.parse(fs.readFileSync(manifest, "utf8")).routes;
}
if (!routes.length) die("no routes to walk");

/* --- browser ------------------------------------------------------------------------------ */
const EXE = process.env.BSI_CHROMIUM
  || ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"]
       .find((p) => fs.existsSync(p));
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

try {
  await page.goto(SITE, { waitUntil: "networkidle", timeout: 30000 });
} catch {
  await browser.close();
  die(`could not reach ${SITE}. Start the rig first:  npm run dev`);
}

/* The sign-in sequence, copied from ops/browser_check.mjs rather than rewritten. Each of these
   three steps was a separate day's debugging; a fresh probe that reinvents them reinvents the
   bugs too. "Sign In" has a capital I and the locator must be case-insensitive. */
const pw = process.env.BSI_DEMO_PASSWORD || "";
await page.getByPlaceholder("you@wisc.edu").fill(process.env.BSI_DEMO_USER || "director@wisc.edu");
await page.locator('input[type="password"]').first().fill(pw);
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
await page.waitForTimeout(600);

/* --- Guard 3: prove we are signed in. A sign-in that silently failed measures the sign-in
       screen and reports it as a site with almost nothing editable. ------------------------- */
const signedIn = await page.evaluate(() => !!document.getElementById("view") && !document.querySelector("#in-pass"));
if (!signedIn) { await browser.close(); die("sign-in did not complete — every count below would have been the sign-in screen"); }

/* --- The roster, which is the THIRD route ---------------------------------------------------
   RULED 28 August: reachable means clickable on the page OR present in an exportable spreadsheet.
   #/admin/import carries "Download the current roster" beside the template and the upload, and
   netlify/lib/fields.mjs gives that sheet a column per field — Email, Name, Permission,
   Directorate, Internal title, Pronouns, Phone and the rest.

   So a person's own details are reachable, and the pass was calling them unreachable 144 times:
   `DD` on 71 routes (the initials in the header chip), `Demo` on 71 (their first name),
   `Demo Director`, `director@wisc.edu`, `In Executive`. None of those is copy — none of them is
   a string anybody edits centrally — and every one of them changes by editing the roster.

   Fetched from the running site through the signed-in session, not enumerated by class name:
   asking the site what the roster holds is a measurement; listing `.you-ini` and `.you-name` in
   this file would be a guess that goes stale the next time the chip is rebuilt. */
ROSTER = new Set();
try {
  const people = await page.evaluate(async () => {
    const r = await fetch("/api", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "adminRoster" }),
    });
    return await r.json();
  });
  const eat = (n) => {
    if (n == null) return;
    if (Array.isArray(n)) return n.forEach(eat);
    if (typeof n === "object") return Object.values(n).forEach(eat);
    const v = String(n).trim();
    if (v.length >= 2 && v.length < 120) ROSTER.add(v);
  };
  eat(people);
  /* The header chip shows INITIALS and a FIRST name, neither of which is stored as such — both
     are derived from the Name column, so derive them the same way to match. */
  for (const v of [...ROSTER]) {
    const parts = v.split(/\s+/).filter(Boolean);
    if (parts.length >= 2 && /^[A-Za-z]/.test(v)) {
      ROSTER.add(parts[0]);
      ROSTER.add(parts.map((w) => w[0]).join("").toUpperCase().slice(0, 3));
    }
  }
  console.log(`the roster sheet carries ${ROSTER.size} values — a finding matching one is reachable through it`);
} catch (e) {
  console.log(`editability: could not read the roster (${String(e.message).slice(0, 80)}) — roster-derived strings will count as unreachable, which OVERSTATES the problem`);
}
const inRoster = (t) => ROSTER.has(String(t || "").trim());

/* --- THE RECORD'S OWN EDITOR, WHICH IS THE FOURTH ROUTE -------------------------------------
   ROSTER is already here for exactly this reason: "a person's own details are reachable, and
   the pass was calling them unreachable 144 times... every one of them changes by editing the
   roster." A weekly meeting is the same shape and the pass was calling it unreachable 28 times
   on #/admin/eventweekly. The difference is only WHERE the record's editor lives — the roster's
   is a downloadable sheet, a meeting's is the Edit button on its own row.

   VERIFIED IN SOURCE BEFORE ANY OF IT WAS CREDITED, because "there is probably an editor" is
   how an instrument starts excusing things. repo/assets/js/pages/events.js `editWeekly()` binds
   an input or a select to every field this credits, and writes it back to the record:

     dir     frow("Team name", …)   text input      -> "Peer Support Group", "W&S Team"
     where   frow("Where", …)       text input
     day     frow("Day", …)         select of DOW_FULL
     start   frow("Starts", …)      time input      -> rendered through t12() as "10:30 AM"
     end     frow("Ends", …)        time input

   So these are clickable on the page, by a path that walks a dialog — and this pass walks
   routes, not dialogs. That is a hole in the instrument, not a lock on the site. A data-edit
   key here would be the WRONG fix and worth naming: it would lay a copy override on top of a
   stored record, so a director who changed the meeting in its own dialog would keep seeing the
   override instead, and the two would silently disagree.

   Fetched from the running site through the signed-in session, never enumerated from a fixture,
   for the same reason the roster is. */
RECORDS = new Set();
try {
  const rec = await page.evaluate(async () => {
    const r = await fetch("/api", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "events" }),
    });
    return await r.json();
  });
  const t12 = (t) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
    if (!m) return null;
    const hh = +m[1], ap = hh >= 12 ? "PM" : "AM";
    let h12 = hh % 12; if (!h12) h12 = 12;
    return h12 + (m[2] === "00" ? "" : ":" + m[2]) + " " + ap;
  };
  for (const w of (rec && rec.weekly) || []) {
    for (const f of ["dir", "where", "day"]) {
      const v = String((w && w[f]) || "").trim();
      if (v.length >= 2) RECORDS.add(v);
    }
    /* The clock face the row actually paints, derived the same way the page derives it —
       t12() in events.js. Storing "10:30" and testing against "10:30 AM" would credit nothing. */
    for (const f of ["start", "end"]) { const v = t12(w && w[f]); if (v) RECORDS.add(v); }
  }
  console.log(`the weekly-meeting records carry ${RECORDS.size} values a director edits on the row itself`);
} catch (e) {
  console.log(`editability: could not read the weekly records (${String(e.message).slice(0, 80)}) — record values will count as unreachable, which OVERSTATES the problem`);
}
const inRecord = (t) => RECORDS.has(String(t || "").trim());

/* --- walk ---------------------------------------------------------------------------------- */
const byRoute = [], byCause = new Map();
let scanned = 0, unreachable = 0, crashed = 0;

for (const r of routes) {
  try {
    await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
    await page.evaluate(CLASSIFIER);
    const res = await page.evaluate(() => window.EDITABILITY.scan(document, window, {}));
    scanned += res.scanned;
    unreachable += res.unreachable.length;
    for (const u of res.unreachable) {
      const k = u.why;
      if (!byCause.has(k)) byCause.set(k, { n: 0, fix: u.fix, sample: [] });
      const c = byCause.get(k);
      c.n++;
      if (c.sample.length < 6) c.sample.push({ route: r, tag: u.tag, cls: u.cls, text: u.text });
    }
    /* Every test below is asked about the WHOLE string, never the 90-character display cut —
       see the note in classify.js. `full` is absent only if an older classifier is in use, and
       falling back to `text` then keeps the pass working rather than throwing. */
    for (const u of res.unreachable) { const t = u.full || u.text; u.inSheet = inSheet(t); u.inRoster = inRoster(t); u.inRecord = !u.inSheet && !u.inRoster && inRecord(t); u.inTemplate = !u.inSheet && !u.inRoster && !u.inRecord && (inTemplate(t) || isDisplaySplit(t)); u.isRun = !u.inSheet && !u.inRoster && !u.inRecord && !u.inTemplate && isDataValue(t); }
    byRoute.push({ route: r, scanned: res.scanned, unreachable: res.unreachable.length, rows: res.unreachable });
    process.stdout.write(`  ${String(res.unreachable.length).padStart(4)} / ${String(res.scanned).padStart(4)}  ${r}\n`);
  } catch (e) {
    crashed++;
    byRoute.push({ route: r, scanned: 0, unreachable: 0, rows: [], error: String(e.message).slice(0, 120) });
    process.stdout.write(`  CRASH        ${r} — ${String(e.message).slice(0, 80)}\n`);
  }
}
await browser.close();

/* --- report -------------------------------------------------------------------------------- */
const causes = [...byCause.entries()].sort((a, b) => b[1].n - a[1].n);
// Only these mean "a person can read it and cannot change it". The rest are correct behaviour.
/* `stamped-empty` joins these on 26 August 2026. It is the only one of them that is not about a
   MISSING key — it is about a key that is present and resolves to nothing, which paints a blank
   control and used to be counted as a success by this very script. See classify.js for the case
   that produced it. */
const REAL = new Set(["not-in-AUTO_SEL", "nostamp", "outside-view", "should-have-been-stamped", "stamped-descendant", "stamped-empty"]);
const real = causes.filter(([k]) => REAL.has(k)).reduce((a, [, v]) => a + v.n, 0);
/* NOT CLICKABLE IS NOT THE SAME AS NOT CHANGEABLE. 27 August 2026, from a 40-finding sample.
   A string that is an exact entry in the copy index can be reworded through the copy-review CSV
   even though nothing on the page can be clicked. Counting those as "text a person can read and
   cannot change" is false, so they come out of the headline and get their own line. */
const viaSheet = byRoute.reduce((a, r) => a + r.rows.filter((u) => u.inSheet && REAL.has(u.why)).length, 0);
/* The half of the sheet credit that rests on an assumption: that the literal the sheet would
   patch is the literal that drew this element. Reported, not subtracted — the assumption is
   right far more often than not, and quietly moving these into the headline would be as wrong
   as quietly leaving them out of it. */
const viaSheetCodeOnly = byRoute.reduce((a, r) => a + r.rows.filter((u) => u.inSheet && REAL.has(u.why) && CODE_ONLY.has(String(u.full || u.text || "").trim())).length, 0);
const viaRoster = byRoute.reduce((a, r) => a + r.rows.filter((u) => !u.inSheet && u.inRoster && REAL.has(u.why)).length, 0);
const viaTemplate = byRoute.reduce((a, r) => a + r.rows.filter((u) => !u.inSheet && !u.inRoster && !u.inRecord && u.inTemplate && REAL.has(u.why)).length, 0);
const viaRecord = byRoute.reduce((a, r) => a + r.rows.filter((u) => !u.inSheet && !u.inRoster && u.inRecord && REAL.has(u.why)).length, 0);
/* THE ONE SURVIVOR, COUNTED WHERE IT CAN BE SEEN. 27 August 2026.
   "Genuinely not editable, and the only survivors: the digits inside a computed run — '3 of 8',
   a progress count, a live quiz verdict." That ruling had no line in this report, so every one of
   them sat in the headline as though it were a defect somebody should go and fix: "0 / 6" on the
   skills guide, "(40)" on its browse button, "10" through "14" numbering a compliance list,
   "8/27/2026 12:37 AM" beside a notice version, "— 18" on a restore point.

   THIS IS NOT AN EXEMPTION FOR ANYTHING WITH A NUMBER IN IT, and the distinction is the whole of
   it: the same ruling says "the template around them is copy and belongs in the sheet; only the
   number is data". A string with one word in it is NOT a run and is still counted in the
   headline — which is exactly why the Skills Guide's "6 · ~19 min ·" had to be fixed at source
   before it qualified, and it was, by giving "min" a key of its own. isDataValue() is the same
   test the template gap uses, and --self-test asserts in both directions that a word fails it. */
const viaRun = byRoute.reduce((a, r) => a + r.rows.filter((u) => u.isRun && REAL.has(u.why)).length, 0);
const stuck = real - viaSheet - viaRoster - viaTemplate - viaRecord - viaRun;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const L = [];
L.push(`# Editability pass\n`);
L.push(`Walked ${routes.length - crashed} of ${routes.length} routes against ${SITE}. `);
L.push(`Scanned ${scanned} visible strings; ${unreachable} carry no key.\n`);
L.push(`\n> **${stuck} are reachable by neither route.** That is the number that matters.\n`);
L.push(`\nOf the ${viaSheet} credited to the copy sheet, **${viaSheetCodeOnly}** rest on an assumption worth naming: their words exist in the sheet only as a code literal, and the round trip patches a literal by byte offset rather than by its words — so the credit holds only if the literal the sheet would patch is the one that drew this element. ${viaSheet - viaSheetCodeOnly} are backed by a content file, where changing the row changes every element that draws the field.\n`);
L.push(`\nBeneath it, the routes that DO reach: **${viaSheet}** are in the exportable copy sheet, **${viaTemplate}** are a sentence assembled from a keyed template that is in the sheet, and **${viaRoster}** are a person's own roster record, changed by editing the roster and downloading it again, and **${viaRecord}** are a stored record's own field, changed on the row that draws it. All four are done rather than deferred.\n\nA further **${viaRun}** are a computed run standing alone — a progress count, a clock, a restore-point number — which the 28 August ruling names as the one thing that is data rather than copy. A run with a WORD in it is not one of these and is still counted in the headline above. And ${unreachable - real} carry no key for a reason the classifier recognises as correct.\n`);
L.push(`Editability is one thing: does the element carry \`data-edit\` or \`data-cms\` in the rendered DOM. \`repo/assets/js/editor.js\` reads nothing else, and \`data-nostamp\` is not a runtime lock.\n`);
L.push(`\n## By cause\n\n| Cause | Count | Is it a defect |\n|---|---:|---|`);
for (const [k, v] of causes) L.push(`| \`${k}\` | ${v.n} | ${REAL.has(k) ? "**yes**" : "no — correct behaviour"} |`);
for (const [k, v] of causes) {
  L.push(`\n### ${k} — ${v.n}\n\n${v.fix}\n`);
  for (const s of v.sample) L.push(`- \`${s.route}\` \`<${s.tag}${s.cls ? ` class="${String(s.cls).slice(0, 40)}"` : ""}>\` — "${s.text}"`);
}
L.push(`\n## By route\n\n| Route | Scanned | No key |\n|---|---:|---:|`);
for (const r of byRoute.sort((a, b) => b.unreachable - a.unreachable)) {
  L.push(`| \`${r.route}\` | ${r.scanned} | ${r.error ? "CRASH — " + r.error : r.unreachable} |`);
}
L.push(`\n## Every finding\n`);
for (const r of byRoute) {
  if (!r.rows.length) continue;
  L.push(`\n### ${r.route}\n`);
  for (const u of r.rows) L.push(`- \`${u.why}\` \`<${u.tag}${u.cls ? ` class="${String(u.cls).slice(0, 40)}"` : ""}>\` — "${u.text}"`);
}
fs.writeFileSync(OUT, L.join("\n") + "\n");

/* THE NEITHER-POOL, WRITTEN DOWN, BECAUSE TWO TOOLS DISAGREEING ABOUT IT IS WORSE THAN EITHER
   BEING WRONG. 28 August 2026. scripts/_sample40.mjs measures how often this pass is mistaken —
   and it was sampling from EVERY finding in the report while this file counted only the ones no
   route reaches. So it kept drawing strings that ARE in the copy sheet, calling the pass wrong
   about them, and reporting an error rate of 10% that meant nothing. The rate governs whether the
   run works in batches, so a meaningless one is worse than none.
   One file, written by whichever tool did the classifying. */
fs.writeFileSync(path.join(path.dirname(OUT), "NEITHER.json"), JSON.stringify(
  byRoute.flatMap((r) => r.rows
    .filter((u) => REAL.has(u.why) && !u.inSheet && !u.inRoster && !u.inRecord && !u.inTemplate && !u.isRun)
    .map((u) => ({ route: r.route, why: u.why, tag: u.tag, cls: u.cls, text: u.text }))), null, 0));

/* A tally line, in the dialect ops/check.mjs reads. Its absence is what a crash looks like. */
console.log(`\n${routes.length - crashed} routes walked, ${scanned} strings scanned, ${unreachable} findings (${stuck} reachable by NEITHER route, ${viaSheet} in the copy sheet, ${viaTemplate} via a keyed template, ${viaRoster} in the roster sheet, ${viaRecord} in a record's own editor, ${viaRun} a computed run, ${unreachable - real} expected)`);
console.log(`of the ${viaSheet} in the copy sheet, ${viaSheetCodeOnly} are backed only by a code literal — a weaker credit, see the report`);
console.log(`report: ${path.relative(ROOT, OUT)}`);
if (crashed) console.log(`${crashed} route(s) crashed — those prove nothing, they are not clean`);
process.exit(crashed ? 1 : 0);
