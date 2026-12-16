/* Everything, locally, for nothing.
 *
 *   node ops/check.mjs            the source checks and every backend suite
 *   node ops/check.mjs --browser  …and drive the real pages in a real browser
 *   node ops/check.mjs --live     …against the deployed site named in SITE instead. It refuses
 *                                  to start without SITE. Read the next sentence before using
 *                                  it: the line here used to say "reading a deployed site is
 *                                  free", and these suites do not read. They bootstrap the
 *                                  director account with `replace: true`, import rosters, save
 *                                  and roll back resource versions, and restore whole backups.
 *                                  Three of them refuse again unless I_KNOW_THIS_IS_LIVE=1.
 *   node ops/check.mjs --only=volunteer,render --routes='#/events,#/admin/volmail'
 *                                 …only the steps whose label or file holds one of the words,
 *                                  and the render gate on only those addresses. For the loop
 *                                  WHILE FIXING; the publishing build always runs. A narrowed run
 *                                  never says "worth a deploy" — it says PARTIAL RUN, and the
 *                                  publish still waits for the full run on the assembled set
 *                                  (docs/BUILD-AND-DEPLOY.md, section 4).
 *   node ops/check.mjs --set-changes=<branch-or-card,...> | --set-size=<n>
 *                                 ...a publish/set run: print the set size and the 1-3 rule at the
 *                                  start (report only - it never changes a verdict or an exit
 *                                  code). SET_CHANGES / SET_SIZE in the environment do the same.
 *   node ops/check.mjs --set-report ...print that set-size line and nothing else, and exit 0.
 *   node ops/check.mjs --lanes=1  …the backend suites one at a time, the way they ran before
 *                                  20 October 2026. The default is four at once.
 *   node ops/check.mjs --part=static|suites-1|suites-2
 *                                 …one part of the full gate, the partition the Checks workflow
 *                                  runs in parallel (7 December 2026). A part is a partition,
 *                                  not a selection: the parts together are the whole gate, each
 *                                  step in exactly one part, proven by --parts below. A part
 *                                  run is a narrowed run and says PARTIAL RUN, like --only.
 *   node ops/check.mjs --parts    …print the partition and prove it exact, running nothing.
 *   node ops/check.mjs --write-timings
 *                                 …refresh ops/gate-timings.json (the partition's weights) from
 *                                  the last full run's recorded step durations, running nothing.
 *
 * Each backend suite gets a FRESH database. They deliberately mistype passwords to prove the
 * lockout works, so running them back to back against one database locks the build account
 * out — which is the lockout doing its job and the suites failing for the wrong reason. A
 * clean database per suite costs about a second and removes the whole class.
 *
 * This is what replaces "deploy and see". A production deploy is 15 credits out of 300 a
 * month on the free plan, and building this by deploying after every edit spent the month in
 * a day. Deploy previews are free; production deploys are for finished work.
 */

import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import net from "node:net";
import { previousFullRun, recordFullRun } from "./runlog.mjs";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
/* The root that actually holds gates/ — DERIVED, not assumed.
   This was `path.resolve(ROOT, "..")`, written when ops/ lived inside a `site/` directory. That
   directory was removed when the package flattened, so the path resolved one level ABOVE the
   package, every gate file was missing, and the catch below turned "file not found" into
   "clean". Five fast gates reported ok on a run that never started them — the same failure this
   project already had once, when `node a.mjs b.mjs c.mjs` ran only the first file. Found
   31 July 2026 by adding a sixth gate and watching it fail alone. */
const PKG = (() => {
  for (let d = ROOT; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, "gates"))) return d;
    if (path.dirname(d) === d) return ROOT;
  }
})();
const args = new Set(process.argv.slice(2));
/* --only= AND --routes=, 20 October 2026. A full run measured 815 seconds that day: the render
   gate's walk of 107 addresses at four widths was 419 of them, and 28 fresh rigs most of the
   rest. A fix to one screen re-ran all of it, several times a session. These two narrow the run
   for the fixing loop; they are argv flags, not ONLY=, because suite_search.mjs already reads
   ONLY from the environment and run() hands the whole environment to every child. */
const flagValue = (name) => {
  const a = process.argv.slice(2).find((s) => s.startsWith(`--${name}=`));
  return a == null ? null : a.slice(name.length + 3);
};
const ONLY_RAW = flagValue("only");
const ONLY = (ONLY_RAW || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
if (ONLY_RAW != null && !ONLY.length) {
  console.log("\n--only= needs at least one word, e.g. --only=volunteer,render. Nothing was run.\n");
  process.exit(1);
}
/* SET SIZE, REPORT ONLY (7 December 2026 - docs/BUILD-AND-DEPLOY.md, section 4). A set carries
   1-3 changes (one change = one board card / one branch); at 4 or more the set is split before
   it is assembled. When a run is given its set context it prints the count and the rule here,
   at the start. The count never changes a verdict or an exit code: the gates report, they
   never block (Nicholas, 28 November 2026). */
const SET_LIST = (flagValue("set-changes") || process.env.SET_CHANGES || "")
  .split(",").map((s) => s.trim()).filter(Boolean);
const SET_SIZE_RAW = flagValue("set-size") ?? process.env.SET_SIZE;
const SET_N = SET_LIST.length || (SET_SIZE_RAW != null && Number.isFinite(Number(SET_SIZE_RAW)) ? Number(SET_SIZE_RAW) : 0);
if (SET_N > 0) {
  console.log(`\nSET SIZE (report only): ${SET_N} change(s) in this set - ${SET_N <= 3 ? "within the 1-3 rule" : "OVER the 1-3 rule: split the set before publishing (report only; this run is not stopped)"}. A set carries 1-3 changes (one change = one board card / one branch); the full check set runs on the assembled result before any publish, and that combined run is the run that counts.`);
  if (SET_LIST.length) console.log(`  changes: ${SET_LIST.join(", ")}`);
}
if (args.has("--set-report")) {
  if (!SET_N) console.log("\nSET SIZE (report only): no set context given - pass --set-changes=<a,b,c> or --set-size=<n> (or set SET_CHANGES / SET_SIZE).");
  process.exit(0);
}
const ROUTES_ARG = flagValue("routes");
if (ROUTES_ARG != null) process.env.BSI_RENDER_ROUTES = ROUTES_ARG;
const picked = (...names) => !ONLY.length ||
  names.some((n) => ONLY.some((w) => String(n).toLowerCase().includes(w)));
let skipped = 0;
/* WHY A RUN IS PARTIAL, named in its closing line. An exported BSI_RENDER_* reaches the render
   gate through run()'s environment whether or not a flag set it, so it narrows the run too. */
const NARROWED = [
  ONLY.length && `--only=${ONLY.join(",")}`,
  process.env.BSI_RENDER_ROUTES && `render on ${process.env.BSI_RENDER_ROUTES.split(",").filter((s) => s.trim()).length} address(es) only`,
  process.env.BSI_RENDER_WIDTHS && `render at ${process.env.BSI_RENDER_WIDTHS} only`,
  process.env.BSI_RENDER_NO_FOLD && "render on an unfolded preview",
].filter(Boolean);
/* How narrow the PERSON running this asked for it to be, counted before --part adds its own
   marker below. The quarantine lane reads this, not NARROWED: a --part run is a partition of
   the full gate, not a person asking for one suite by name, so the lane still applies there
   (7 December 2026); an --only run asked for its steps by name and gets their verdicts. */
const NARROWED_BY_ASK = NARROWED.length;
/* --part=<name> AND --parts, 7 December 2026 (publish streamlining — SPILL's sharded CI gate,
   adapted to this runner's shape). The full gate is one serial job locally and in CI; the
   Checks workflow now runs it as three parts in parallel — `static` (the source checks, the
   search judgments, the documents, the gates, the editability report) and the backend suites
   split in two by measured duration — and joins the three logs for the one known-failures
   report. The partition is computed from this file's own step lists and ops/gate-timings.json
   by buildPlan() below, so a step added to a list joins a part on its own; --parts proves the
   partition exact. A part run is narrowed (it says PARTIAL RUN and writes no runlog), and the
   publishing build still runs the whole gate unparted. --part refuses --live (a part against
   a deployed site is not a partition of anything) and --browser (the browser steps are not
   part of the CI gate's shape; they stay a whole-run step). */
const PART_RAW = flagValue("part");
const PART = PART_RAW == null ? null : PART_RAW.trim().toLowerCase();
const PARTS_MODE = args.has("--parts");
const WRITE_TIMINGS_MODE = args.has("--write-timings");
if (PART != null && !PART) {
  console.log("\n--part= needs a part name: static, suites-1 or suites-2 (`node ops/check.mjs --parts` prints the partition). Nothing was run.\n");
  process.exit(1);
}
if (PART && !["static", "suites-1", "suites-2"].includes(PART)) {
  console.log(`\n--part=${PART} is not a part. The parts are static, suites-1 and suites-2 (\`node ops/check.mjs --parts\` prints the partition). Nothing was run.\n`);
  process.exit(1);
}
if (PARTS_MODE && PART) {
  console.log("\n--parts prints the partition and runs nothing; it does not take a --part with it. Nothing was run.\n");
  process.exit(1);
}
if (PART && args.has("--live")) {
  console.log("\n--part does not run against a deployed site: the parts are a partition of the local gate. Nothing was run.\n");
  process.exit(1);
}
if (PART && args.has("--browser")) {
  console.log("\n--part does not carry the browser steps: they are not in the partition. Run the whole gate with --browser and nothing else. Nothing was run.\n");
  process.exit(1);
}
if (PART) NARROWED.push(`--part=${PART}`);
const LIVE = args.has("--live");
/* When this run started, for the duration printed at the end (C6 — see ops/runlog.mjs). */
const RUN_T0 = Date.now();
/* --live MUST NAME ITS TARGET. This was `const env = LIVE ? {} : {…}`: an empty override, so
   every suite fell back to its own built-in address — which for seventeen of them was the
   members' site — and inherited whatever BOOTSTRAP_SECRET the shell already exported. The
   defaults are loopback now (16 September 2026), so the same flag would instead have pointed
   the whole run at nothing and reported nineteen connection failures. Neither is a result.
   A run against a deployed site is a decision, and a decision is typed out. */
const LIVE_SITE = String(process.env.SITE || "").trim();
if (LIVE && !LIVE_SITE) {
  console.log("\n--live runs every suite against a deployed site, and it will not guess which one: " +
    "set SITE to the address you mean and run it again.\n");
  console.log("    SITE=https://<the site> node ops/check.mjs --live\n");
  process.exit(1);
}
/* `let`, because the run moves up from a first port something else holds (see the lanes below). */
let PORT = Number(process.env.PORT || 8899);
const LOCAL_KEY = "local-build-key";
const LOCAL_PW = "local-demo-1";

const SOURCE_CHECKS = [
  ["the site's calls against what the backend answers", "coverage.mjs"],
  /* Added 3 December 2026 with the editability fix. A server sentence is editable only
     when its module's fmt reads the saved wording (netlify/lib/srvtext.mjs); the audit
     of that date found three modules whose fmt ignored its key — 38 sentences standing
     in the copy sheet with no editing path behind them. This reads the parse: any
     fmt("srv:…") call site in a module that does not import fmtSrv fails it. */
  ["every srv: key lives in a fmtSrv-wired module", "srv-wiring.mjs"],
  ["one field registry, four consumers", "p2_registry.mjs"],
  ["the password order, every combination", "p1_order.mjs"],
  ["the changelog against the code that renders it", "p6_changelog.mjs"],
  /* Added 31 July 2026, and it RETIRES two things rather than sitting on top of them:
     parity.mjs's untiered branch, which parity.mjs:98-102 admits can never fire, and
     ops/cal_parity_tiers.mjs, which accepted the wrong failure message and still said 4/4. */
  ["every action declares who may call it", "p7_tiers.mjs"],
  /* WHO IS A VOLUNTEER — 12 September 2026. Tier 1 because it is a PARITY check and the two
     levelOf() implementations decide who owes which training: a disagreement between them is
     the defect class this repo has paid for most often, and gates/parity.mjs reads shapes and
     cannot run a function. It also holds the member directory's own classifier, titleRank(),
     against the same table — that one was never known to be a classifier until the Volunteer
     SPILL Coordinator turned up under Staff. */
  ["who is a Volunteer — both halves and the directory", "p22_levelparity.mjs"],
  /* THE TEAM IS NAMED ONCE — 8 December 2026, his direction on the Directory cards:
     "Director of Advancement (Wellness & Support) · Wellness & Support" named the team
     twice in one line. It slices dirRoleText() out of app.js and runs it against the
     hand-written table, and holds the level badge's one-line rule in intranet.css —
     ASSOCIATE DIRECTOR wrapped inside its own one-em stripe. */
  ["the directory role line names the team once", "p31_dirrole.mjs"],
  /* SEC-007, 28 August 2026, in the SAME EDIT as the file. It lifts the card renderer out of
     app.js and RUNS it, because the browser gates cannot reach it: the card feature is hidden
     (AREA_OWN_CARDS = false) and hidden is not deleted — `adminSaveArea` still stores, and
     `areaContent` still hands every stored card to every member. */
  ["what a directorate card may put in a link", "p14_cardhref.mjs"],
  /* AUTH-001, 28 August 2026, in the SAME EDIT as the file. It needs a database but not a
     server: it makes a throwaway in-memory one, applies every migration the platform applies —
     so `012_reset_expiry` is under test rather than assumed — and asks the real verifyPassword
     whether a code either side of its expiry opens an account. The audit could only document
     this one ("expiry can only be documented, not reproduced without time travel"); it does not
     need time travel, it needs a row dated in the past. */
  ["a reset code stops working", "p15_resetexpiry.mjs"],
  /* DATA-005, 28 August 2026, in the SAME EDIT as the file. Three of this backend's four CSV
     quoters were byte-identical copies and the fourth had already drifted; two more live in the
     browser. This runs every one of them over one corpus and requires the same bytes out, and
     counts the exports that reach a shared writer — it found the Mock's events quoter, which a
     grep for the action names would not have. */
  ["no exported cell may start a spreadsheet formula", "p16_csvformula.mjs"],
  /* SEC1, 31 August 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.
     It is the other half of p14_cardhref's story: `edt()` cleaned a wording override and returned
     its DEFAULT untouched, and four renderers hand it a resource name or a link label out of a
     store any director can write. It lifts the helper AND the three renderers out of app.js and
     RUNS them, then lifts both halves of the save rule and runs those over one corpus — which is
     the part gates/parity.mjs cannot do, because a refusal on one side only is invisible to a
     comparison of names, shapes and tiers. */
  ["what a director's saved text may put on a member's page", "p17_storedtext.mjs"],
  /* CLEANUP, 31 August 2026, in the SAME EDIT as the file, and the runner was run before and
     after adding it — a check that exists and is not listed reads exactly like a check that
     found nothing.
     The rest of p17's family. `edf()` had edt()'s override gap AND a third of its own: the
     {name} values it injects were substituted after the strip and never cleaned, so its safety
     rested on all ~195 call sites escaping the answer — the assumption edt() was found
     violating. `renderNotFound()` paints the address out of the location bar through that same
     helper, and was inert only because a URL serializer encodes a bracket in a fragment and
     because parts[0] is the one route segment nobody decodes. Neither was a live hole; both
     were one plausible edit from being one. It lifts both out of app.js and RUNS them. */
  ["what a template and an address may put on a member's page", "p18_templatetext.mjs"],
  /* DATA-009b, 4 September 2026, in the SAME EDIT as the file, and the runner was run before and
     after adding it — a check that exists and is not listed reads exactly like a check that
     found nothing, and that has happened here before.
     The three editable lists are merged by two functions that must agree: netlify/lib/merge.mjs
     and the Mock's copy inside repo/assets/js/app.js. They did not. The server held its "already
     taken" sets in a Set and the browser held them in a plain `{}`, so a row whose id was
     `toString` was served by the server and silently dropped by the browser. gates/parity.mjs
     compares action names, shapes and tiers and cannot see a difference in what two
     identical-looking functions DO — the same blind spot p16 and p17 were written for. This
     lifts the browser's half out of the shipped source and runs it beside the server's over one
     built corpus. */
  ["the two halves of the editable-list merge, over one corpus", "p19_listparity.mjs"],
  /* 4 September 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.
     The demo seed declared robinalva@wisc.edu twice, so the Executive Director was replaced by
     the Alumni Advisor and #/person/robinalva@wisc.edu — an address gates/routes.json walks —
     painted the wrong person, for as long as anybody had been looking. Nothing could see it:
     the file parses, the object is valid, the page renders and the console is silent, so
     `node --check` passes and every browser gate reports a clean screen. It found eight more of
     the same class in the same file on its first run. */
  ["a key written twice in one object literal", "p20_seedkeys.mjs"],
  /* 14 September 2026, in the SAME EDIT as the file. THE RUNNER WAS RUN WITH IT LISTED and
     prints it green above. It was NOT run first without it, so this note does not claim the
     before-and-after the ones above it do - a comment that asserts what was done is a claim
     and rots like any other. What it WAS run against is the defect itself, reintroduced into
     app.js and restored: it named annHint and ANN_HINT at app.js:33297.
     A check that exists and is not listed reads exactly like a check that found nothing.
     The last line of the announcement form's submit handler read `annHint.className = "muted";
     annHint.textContent = ANN_HINT;` and NEITHER NAME HAD BEEN DECLARED SINCE 13 September,
     when that hint became the `#ann-img-err` slot wired as `annErr`. It threw ReferenceError
     inside the .then() of a SUCCESSFUL post, so no "Posted." toast, no repaint, no banner -
     and the announcement was stored, so gates/roundtrip.mjs, which reloads and reads storage,
     passed. p20's note applies word for word: the file parses, the page renders, the console
     is silent until somebody performs the one action that reaches the line. `node --check`
     parses and does not resolve names; this resolves every identifier against the scopes that
     really enclose it, across the fourteen scripts repo/index.html loads, and calibrates
     itself on every run by planting a name nobody declares in each file's deepest function. */
  ["every identifier the browser reads is declared", "p23_undeclared.mjs"],
  /* 16 September 2026, in the SAME EDIT as the file, and this one is listed because the
     invariant had been drifting for want of the check that was already named in the source.
     netlify/actions/content.mjs said, above SITE_STORES, "adding an admin action that writes a
     new key means adding it here in the same edit, and `ops/p11_siteroll.mjs` fails if a key an
     action writes is not covered" — and ops/p11_siteroll.mjs did not exist. Four keys an action
     writes were outside that list (SCHEMA-5), so Admin > Restore Points rolled fifteen parts of
     the site back and left four where they were while the preview said the site had gone back.
     A comment asserting a check that does not exist is worse than no comment: it reads as a
     guard. Written to the sentence that cited it, listed here in the same edit, and it
     calibrates itself with --calibrate by removing a key from the list in memory and requiring
     the run to name it. */
  ["every key an action writes is covered by SITE_STORES", "p11_siteroll.mjs"],
  /* EDIT-3, 16 September 2026, in the SAME EDIT as the file. THE RUNNER WAS RUN WITH IT LISTED
     and prints it green above. It was NOT run first without it, so this note does not claim the
     before-and-after the ones above it do — p23's rule, for its reason: a comment that asserts
     what was done is a claim and rots like any other. What it WAS run against is the defect
     itself, three ways, each in a temp copy and each restored; p24's own header records what all
     three printed. A check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.
     TWO DIRECTORS, ONE LIST. The C5 reverting-text defect had no gate: gates/norevert.mjs is a
     git stale-copy detector that cannot run in this container at all, and the probe six files
     cited as C5's proof — ops/_probe_termsrevert.mjs — does not exist in this tree. So the
     three editable lists kept the defect the override buckets were fixed for in August: a
     second director's save silently reverted the first's edit to a DIFFERENT row. This runs the
     two-editor sequence over each list and each override bucket, on BOTH halves, and requires
     the first editor's row to survive and a real clash to be reported by name — plus that the
     merge is actually wired into the two save paths, which is the other way this comes back.
     Its own header records what all three of its calibrations printed. */
  ["two directors saving one list, and one override bucket", "p24_listrevert.mjs"],
  /* 12 November 2026, in the SAME EDIT as the feature, and the runner was run before and
     after adding it. His ruling from the three-site preview approved that day: a press on an
     email address copies it and opens a card — Copy again, or Open in mail app — instead of
     opening a mail program uninvited. The failure modes are quiet ones and none of them can
     be seen by looking at the page: a handler that rewrites the href breaks the no-script
     link underneath it, a note that says "copied" on a refused clipboard teaches a member
     to trust a copy that never happened, and a delegation that misses the two framed email
     previews leaves the one address a member actually presses — the one in the email —
     doing the old thing. This lifts the whole EMAILCOPY section out of app.js and runs it
     against a fake DOM, both clipboard outcomes included. A check that exists and is not
     listed reads exactly like a check that found nothing. */
  ["email links copy first, and the note never claims a copy that failed", "p25_emailcopy.mjs"],
  /* CONNECT-SAFETY-EXIT, 12 November 2026, in the same edit as the file. The section between
     SAFETYEXIT-START and SAFETYEXIT-END in app.js is lifted and RUN against a fake DOM — a
     plain press opens the address in force in a new tab and replaces its own tab with it,
     a modified press is left alone, three Escapes inside a second leave and two do not,
     and the window's fetch and beacon
     spies must stay at zero, because the privacy notice promises the exit is not recorded.
     The same table of addresses is put to the server's seValidDestination and the client's
     seValidUrl, and the two must answer alike: one validation, two halves, or the fallback
     to Google is a coin toss about which half a bad value reaches first. The router's
     half — tiers, the version-checked save, boot carrying the address — is
     suite_safetyexit.mjs below. */
  ["the Safety Exit: one press leaves, three Escapes leave, and nothing is recorded", "p26_safetyexit.mjs"],
  /* A11Y-PANEL, 30 November 2026, in the SAME EDIT as the files. It lifts the panel's core
     logic out of a11y.js and RUNS it — validation, precedence, the one focus field — and
     reads the wiring (index.html, the build, the fold, the footer) plus the Accessibility
     Statement's supplied text, because every one of those fails silently: a value trusted
     out of storage restyles every page before first paint, and a sheet the fold skips does
     not 404, it vanishes. */
  ["the accessibility panel: validated values, system before choice, one focus field", "p27_a11ypanel.mjs"],
  ["the door: the sign-in shell, word for word, and the application behind it", "p27_door.mjs"],
  /* 16 September 2026, and the file is NOT new — this is the listing it never got. Its last
     case walks every browser file repo/scripts/fold_preview.py inlines and fails on a CLOSING
     SCRIPT TAG anywhere in one, comment included, because the HTML parser ends the inlined
     block at the first such tag and the rest of the file stops being code.
     IT WOULD HAVE CAUGHT THE ONE THAT SHIPPED. Two comments in app.js quoted the tag on
     16 September 2026; 2.2 MB of app.js stopped being code, the page had no sign-in box, and
     it surfaced only because gates/quiz.mjs happened to drive the folded page in a browser.
     The commit that fixed it recorded "nothing static catches this" — the assertion existed
     and was not listed here, which reads exactly the same as a check that found nothing, and
     is the fifth time that sentence has been written in this file. Measured on the broken
     tree: `FAIL no shipped browser file carries a closing script tag … app.js carries 2 of
     them`. It reads source only, needs no rig and no browser. */
  ["the motion arithmetic, and no closing script tag in a shipped file", "p21_motion.mjs"],
  /* Native, in-process Hiring safeguards: fresh local database, no network or server. */
  ["native hiring receipts, private access and training", "hiring-lifecycle.test.mjs"],
  /* Stage 1 of the SPILL-to-Connect hiring plan, 23 November 2026, in the same style: the
     stage rule over its evidence, and the pipeline read against a fresh local database. */
  ["the hiring pipeline: stages from evidence, and a read that writes nothing", "hiring-pipeline.test.mjs"],
  /* Onboarding (3 December 2026), in the same style: the joining stage rule over its
     evidence, and the read against a fresh local database — every stage from its rows,
     the next steps naming existing actions, invitation scoping, and no writes. */
  ["onboarding: stages from evidence, next steps, and a read that writes nothing", "joining.test.mjs"],
  /* 23 November 2026, in the SAME BUILD as the screen it guards (Stage 2 of the
     SPILL-to-Connect hiring plan). The read-and-decide review card, the settings
     screen's three marked conditions and the pane's refusal to draw the cycle default
     as an assignment are client behaviours no server suite can see; this pins the
     server contract they stand on (each condition independently met or unmet, the
     lifecycle's assigned flag, the decision refusals split by cause through the exact
     calls the card makes) and the wiring in the shipped source, so a later tidy-up
     cannot quietly return the decision to a dialog or the default to an assignment. */
  ["the hiring review step: marked conditions, own assignments, split refusals", "hiring-review.test.mjs"],
  /* Stage 3 of the SPILL-to-Connect hiring plan (23 November 2026), in the same edit as the
     applicant's page: the stage twin reads the evidence as Stage 1 settled it, the progress
     payload's stage follows the evidence and reading writes nothing, the payload offers the
     applicant no session choice (Nicholas's one-session ruling, later the same day), and the
     missed-session reminders queue once per day mark only while the step is unfinished. */
  ["the applicant's page: stage and missed-session reminders", "hiring-applicant.test.mjs"],
  /* Stage 5 of the SPILL-to-Connect hiring plan (23 November 2026), in the same edit as the
     build: a cycle's published versions settle by the settings' hash and never move, a
     receipt pins the version in force and the pinned words render the application's later
     emails, review mode is a closed pick, and auto-invite assigns the cycle's one session
     and sends its invitation to a complete pending application while the decision stays
     manual — a rejection pulls the queued invitation unsent. */
  ["cycle versions, the pin, and review mode's automatic invitation", "hiring-stages5.test.mjs"],
  /* The Leadership Onboarding form port (23 November 2026): the form as data, the
     checklist gate on `onboarded`, skip-and-keep, the food split, the acceptance
     records, the onb_missing email, and Badger SPILL's profile re-send and
     Volunteer Agreement doors. */
  ["the onboarding form: filing, the gate, and SPILL's re-sends", "onboarding-port.test.mjs"],
  ["hiring notes, spreadsheet import, volunteer award, compare and roster table", "hiring-import-set.test.mjs"],
  /* 28 November 2026, in the SAME EDIT as the line it guards (fallback rehearsal F3).
     The deployed branch of netlify/lib/db.mjs now hands NETLIFY_DATABASE_URL to
     getDatabase() explicitly, because the no-argument call finds its configuration only
     inside Netlify's runtime and throws anywhere else -- as shipped, Connect could not
     run against a fallback database at all. This runs the real pg driver against a
     wire-protocol stub that exists only at the address the string names, and pins the
     other side too: with no string configured, the module still defers to Netlify
     exactly as before. */
  ["the fallback database door: an explicit connection string, and the no-string parity", "db-fallback.test.mjs"],
  /* 12 December 2026, in the SAME EDIT as the call it guards (the mail sender
     on demand). The sender holds no schedule; netlify/lib/mailwake.mjs POSTs
     { key } to its web-app address when mail becomes ready. This pins the
     call's shape and its manners — nothing fetched while unconfigured, the
     key alone in the body, and every failure swallowed, so a queue point's
     action and its outbox row stand whatever the sender is doing. */
  ["the mail wake: the on-demand call to the sender, and its manners", "mail-wake.test.mjs"],
  /* 13 December 2026, in the SAME EDIT as the sweep it guards (Nicholas: "Allow one
     timed sweep for stranded mail only"). The wake checks its batch's age only when a
     later queue event arrives; the sweep (netlify/lib/mailsweep.mjs, fired every thirty
     minutes) fires the normal wake when the oldest due message has waited past thirty
     minutes. This pins the sweep's manners: a quiet sweep fires nothing and its source
     carries no database import or SQL, a stranded batch fires exactly its drain, an
     unconfigured address is beaten rather than silent, and the guard budget can refuse. */
  ["the stranded-mail sweep: the one timed exception, and its manners", "mail-stranded-sweep.test.mjs"],
  /* 13 November 2026, in the SAME FIX as the renumber it guards. Merge pass 3's deploy
     failed at Netlify's migration stage: 051_mail_hold and 051_passkeys shared number 51,
     the platform validates numbers as unique before applying any, and the local applier
     (netlify/lib/db.mjs) remembers migrations by full directory name, so it applied both
     and nothing local ever compared the numbers. This reads the directory listing only --
     no database, no rig -- and fails on a shared number, naming both directories. Measured
     before it was listed: a throwaway 052_fake beside 052_passkeys failed it by name. */
  ["no two migrations share a number", "p27_migrationnumbers.mjs"],
  /* 28 November 2026, the owner's ruling on item 5 of the GitHub practices review:
     a publish may only add database structure, and a dangerous operation ships only
     with its waiver written in the migration itself. It scans the migrations added
     since the ruling; the ones standing at adoption are its baseline, because they
     are applied and applied migrations are never edited. Measured before it was
     listed: a throwaway 074_planted carrying a DROP COLUMN was reported by name,
     and the same file with the waiver line reported nothing. Report-only under the
     owner's 23:50 ruling the same day: it names its findings and exits 0. */
  ["migrations add only: no dangerous operation without a waiver", "p28_migrationsafety.mjs"],
  /* 28 November 2026, item 7 of the same review: every switch is registered with an
     owner, and none is past its removal or review date. Measured before it was
     listed: a throwaway release row dated 2026-01-01 was reported, naming the
     switch. Report-only under the same ruling: it exits 0 whatever it finds. */
  ["every switch is registered, owned and in date", "p29_switchregister.mjs"],
  /* 29 November 2026, in the SAME EDIT as the files it guards (multi-organisation
     Phase 1). The frozen instance facts — the Google sign-in domains, the sign-in
     countries, the operator account, the year boundary, the time zone, the taxonomy,
     the programme name — moved out of code constants into org/badger-supports.json,
     generated into netlify/lib/instance.generated.mjs. The failure this exists for is
     quiet: a config edited without regenerating, or a constant changed without the
     config, and the two drifting apart — which changes who can sign in, or who holds
     the top tier, on exactly one instance and no other. It validates both shipped
     configs, proves the committed generated module is the config byte for byte, and
     proves the values the code reads are the config's values. A check that exists and
     is not listed reads exactly like a check that found nothing. */
  ["the organisation config: valid, generated, and the source the code reads", "org-config.test.mjs"],
  /* 3 December 2026, in the SAME EDIT as the piece it guards (the shared read-state piece,
     approved by Nicholas the same day; the same contract is built in Badger SPILL). It lifts
     the READSTATE section out of app.js and RUNS it, simulates a failed read for each adopted
     surface (People directory, Announcements, Events) and fails if the failed state renders
     as that surface's empty state, or if the line "This could not be loaded." or its
     "Try again" button is missing. This is the gate a new list surface must pass when it
     adopts the piece. A check that exists and is not listed reads exactly like a check that
     found nothing. */
  ["the read-state gate: a failed read never renders as empty", "p30_readstate.mjs"],
  /* 30 November 2026, in the SAME EDIT as the files it guards (multi-organisation
     Phase 2). The suite above proves the config is valid and that the code reads it;
     this one BOOTS the second organisation. It generates the instance module from the
     fictional example config, and from a paired variant of it, starts
     ops/standalone-probes.mjs against each in a child process whose environment is
     built from nothing, and requires the instance to run whole doorless — its own
     operator account, password / invitation / reset-code / passkey sign-in with no
     Google client configured, its own settings, and every server door shut — five
     answering as an action that does not exist, the form-sync door refusing in its
     own handler's words — and then to open its SPILL door to a correctly
     signed call, and to nothing else, when config and keyring pair it. It restores
     instance #1's generated module byte-identically in an after() hook, and it is
     listed HERE, among the sequential source checks, for exactly that reason: among
     the parallel suites it would race every rig that imports the module. */
  ["a second organisation, running standalone on its own config", "standalone.test.mjs"],
  /* 30 November 2026, in the SAME EDIT as the script it guards (multi-organisation
     Phase 3). Provisioning is the act that creates an instance, so its proof stands
     beside the standalone suite: it stands the fictional example organisation up in
     a temporary folder -- its own generated module, its content modules emptied, its
     secrets in a 0600 file outside the copy, its boot check answering with its own
     domains -- proves a re-run changes nothing, and proves the home instance is
     refused as a target. Sequential for the standalone suite's reason: it boots a
     full copy of this tree, and a check that exists and is not listed reads exactly
     like a check that found nothing. */
  ["provisioning: a new instance, stood up from its config alone", "provision.test.mjs"],
  /* 1 December 2026, in the SAME EDIT as the files it guards (multi-organisation
     Phase 4, the testing piece Nicholas authorised in place of a real pilot). The
     suites above prove provisioning and the wizard against the fictional example
     organisation; this one runs the whole pilot path against a FRESH fictional
     organisation, org/lakeshore.json: provisioned by the script itself, walked
     through its setup wizard on its own evidence to go-live, then exercised as a
     member and as an admin — and it proves the home instance's generated module
     byte-identical afterwards. Sequential for the standalone suite's reason. */
  ["a fresh second organisation, provisioned and walked to open (Phase 4 testing piece)", "phase4.test.mjs"],  /* 22 November 2026, on Nicholas's ruling of the same day, after Badger SPILL's lost
     day: three unquoted header values made SPILL's netlify.toml invalid TOML, Netlify
     refused every deploy at the configuration stage, and the previous deploy kept
     answering the health checks the publishers trusted, so three publishes were
     recorded as live that never served. This suite parses this site's netlify.toml
     whole, with smol-toml, the way Netlify parses it — a refusal here costs nothing,
     where the same refusal after his push costs the publish. It reads one file: no
     database, no rig, no network. */
  ["netlify.toml parses, the way Netlify parses it", "p32_netlifytoml.mjs"],
  /* 2 December 2026, in the SAME EDIT as the files it guards (multi-organisation
     Phase 5, the centre console Nicholas authorised by tap the day Phase 4
     landed). The console is exercised end to end: a temporary centre home and
     PGlite console database, a centre keypair from the centre key tool's own
     code, UW registered closed and its door proved at unknown-action parity,
     and a pinned temporary Lakeshore variant provisioned fresh, walked to
     open, then read, disabled and reinstated over the signed channel — with
     the home instance's generated module and UW live both byte-identical
     afterwards. Sequential for the standalone suite's reason. */
  ["the centre console, exercised end to end (Phase 5)", "phase5.test.mjs"],
];
const SUITES = [
  ["sign-in, sessions and passwords", "p1_functional.mjs"],
  ["the roster upload, and what it does to real-world values", "p2_accept.mjs"],
  ["the start-of-year checklist", "p3_yearsetup.mjs"],
  ["the edit log — and that reads leave no trace", "p5_editlog.mjs"],
  /* A607, added 31 July 2026. The only suite that proves what a MEMBER sees in the training
     tile, and the only one that posts a completion the server is supposed to refuse. Added to
     this runner in the same edit as the file — a check that exists and is not listed reads
     exactly like a check that found nothing. */
  ["the training tile a member sees", "p8_traintile.mjs"],
  /* Q24, 31 July 2026. The narrow unlock needs the suite that keeps it narrow — its assertions
     are refusals, not features: nothing reaches super, a grant buys only what it names, and
     taking one away takes the access with it. */
  ["named grants, and what they do not reach", "p9_grants.mjs"],
  /* Added 1 August 2026 with the resource file round trip. It is here in the SAME EDIT as the
     file, because a check that exists and is not listed reads exactly like a check that found
     nothing — and the runner was run before and after adding it, which is the cheapest audit
     of the other eight there is. */
  ["the resource file round trip and its history", "p10_resver.mjs"],
  /* Added 1 August 2026 with the six features, in the same edit as the file. */
  ["the events file, the training file, and rolling the site back", "p11_sixfeatures.mjs"],
  /* Q21, 1 August 2026, in the same edit as the file, and the runner was run before and after
     adding it. This one guards a DELAY: training progress is now held on the device and sent
     when somebody leaves the module, and a delay you cannot prove always ends is
     indistinguishable from losing a compliance record. It also carries the regression guard
     for the defect this session actually caused — a `req:` filter that also refused
     `compliance:<module>`, which would have stopped every training section saving while every
     gate stayed green. */
  ["progress held on the device, and one boot request", "p12_localfirst.mjs"],
  /* 12 August 2026, with Nicholas's ruling that the roster upload assigns a directorate on an
     exact match. Listed here in the SAME EDIT as the file, and the runner was run before and
     after adding it — a check that exists and is not listed reads exactly like a check that
     found nothing, and that has happened here before. It is the only suite that proves a
     DIRECTOR's upload cannot hand out a directorate, which is S2 with the substring swapped
     for a spelling. */
  ["the roster upload and the directorate assignment", "suite_areaimport.mjs"],
  /* A1, 20 August 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before. It is listed HERE rather than in
     gates/registry.mjs: this suite drives the real router, and the registry's own header says
     why the two server-driven suites are deliberately kept out of it — ops/audit.mjs starts no
     database, so a row there would report "did not run" for ever.
     It is the only check on the site's one signed-out page: what may be stored on the privacy
     notice, what a stranger is served, and what a version number is allowed to do afterwards.
     Its own calibration lives inside it — `node ops/suite_notice.mjs --calibrate` breaks each
     guard and requires the named assertion to fail. */
  ["the privacy notice: what may be stored, what is served", "suite_notice.mjs"],
  /* 25 August 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.

     WHY IT IS HERE AND NOT IN gates/. adminRosterExport is the newest action and it never
     touches a browser: every gate that covered it drove the Mock, where `profile` is a plain
     object, `active` is whatever the seed put there, and nothing is jsonb. This suite drives
     the deployed function against a real database, which is the half that ships.

     CALIBRATED BY BREAKING IT, three ways, before it was listed: dropping one field from the
     export, sending shownName() instead of the stored name, and putting a hand-typed header
     back into app.js. Each was caught by the assertion that names it. The first is the one
     worth knowing — a DROPPED field is invisible to a round trip, because a missing column is
     a blank cell and a blank cell never replaces what is stored, so the upload reports no
     change and the loss reads as success. That is why the suite checks what is IN the file as
     well as what the file can be fed back into. */
  ["the roster export, and uploading it again", "p13_rosterexport.mjs"],
  /* 28 August 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.

     WHY IT IS HERE AND NOT IN gates/. Every finding it guards was reproduced against the real
     function by the 28 August audit and was invisible to every gate for one reason: the gates
     drive the Mock. `spillDesk` had been throwing a ReferenceError on the live server for every
     caller it exists for while the folded preview painted the desk opening. These assertions
     call the SERVER as a real principal, on a database of their own. */
  ["the safety refusals — who may do what, and what may be stored", "suite_safety.mjs"],
  /* 14 November 2026, in the SAME EDIT as the tier, and the runner was run before and after
     adding it. WHY IT IS HERE AND NOT IN gates/: it drives the real router against a database
     of its own, like suite_safety.mjs beside it. WHAT IT GUARDS: the Web Administrator tier's
     rules are refusals at the server — a super admin moving another super admin, a web
     administrator who is not the pinned account granting the tier, the pinned account's own
     row moving — and every one of them is invisible to the gates, which drive the Mock. */
  ["the Web Administrator tier — who may move whom, and who may not", "suite_webadmin.mjs"],
  /* TEST-001, 3 September 2026, in the SAME EDIT as the file, and the runner was run before and
     after adding it — a check that exists and is not listed reads exactly like a check that
     found nothing, and that has happened here before.

     WHY IT IS HERE AND NOT IN gates/registry.mjs. It drives the real router against a database
     of its own, which is what `ops/audit.mjs` cannot give it — that runner starts one rig for
     the whole pass and the registry's own header says why the server-driven suites are kept out
     of it. Same reason `suite_notice.mjs` and `suite_safety.mjs` are here.

     WHAT IT ADDS THAT THE TWO CHECKS EITHER SIDE OF IT CANNOT. `gates/parity.mjs` compares the
     client's actions against the server's — names, shapes and declared tiers, read from source.
     It cannot run a handler, so `spillDesk`'s ReferenceError shipped green past it on 28 August.
     `ops/p2_smoke.mjs`, retired 20 October 2026, ran every handler, but as two callers: signed
     out, and one super admin. So nothing had asked what a MEMBER, a DIRECTOR or a director who
     owns a directorate gets from any action. This is that grid — five principals by every route
     in the table, two assertions per cell, and a third for a signed-out caller below the tier:
     the refusal carries the sign-out flag. p2_smoke's fourteen round trips moved here with it.
     Measured while it was written: a throw reachable only by a member (`workshops` for
     `session.t === "member"`) left p2_smoke reporting "none threw" and this suite naming the
     action and the caller; switching the router's super gate off leaves parity clean, p7_tiers
     13/13 and this suite reporting 42 cells that were not refused. */
  ["every action, every tier of caller", "suite_matrix.mjs"],
  /* DATA-002, 3 September 2026, in the SAME EDIT as the file, and the runner was run before
     and after adding it — a check that exists and is not listed reads exactly like a check
     that found nothing, and that has happened here before.

     WHY IT IS HERE AND NOT IN gates/. Half of it drives the real function over HTTP, which no
     gate does; the other half seeds a WHOLESALE COPY of a list straight into a database of its
     own, because no action on this site can write one any more and the migration that converts
     it needs one to exist. Neither is a source read.

     What it guards is the ruling that the FILE wins: a save stores only the differences, a
     shipped row can be hidden and never deleted, and a row a commit adds to a module JSON
     reaches the live site with no database change. The last of those is the one that had been
     silently false since the first time any director pressed Save. */
  ["the file against the database, for the three editable lists", "suite_lists.mjs"],
  /* FILES REGISTRY, 24 November 2026 — added in the same edit as the file, by the rule the
     entries around it state: the class rule, the derivation's freshness and the named
     exclusion are exactly the claims that read as covered when a suite exists and is not
     listed here. */
  ["the files registry: classes on the server, and the exclusion refused", "suite_files.mjs"],
  /* 4 September 2026, in the SAME EDIT as the file, and the runner was run before and after
     adding it — a check that exists and is not listed reads exactly like a check that found
     nothing, and that has happened here before.

     WHY IT IS HERE AND NOT IN gates/. Its middle leg drives the real function over HTTP against
     a database of its own, which is what ops/audit.mjs cannot give it; the same reason
     suite_notice.mjs, suite_safety.mjs and suite_lists.mjs are here.

     WHAT IT GUARDS. He reported the Wednesday 5:00 group with no lead and no Wellness & Support
     contact, and a name he set by hand that did not survive a reload. Two defects: a tie that
     returned nothing, and the only read of the stored override sitting behind a feature flag
     that went false in August. The suite runs the derivation OUT OF repo/assets/js/app.js
     rather than restating it — so a second copy of the rule cannot make it pass — and carries
     its own mutation: the old `tied.length === 1 ? tied[0] : null` is put back into the
     extracted text on every run and the Wednesday case is required to fail. */
  ["the peer support group's lead and Wellness & Support contact", "suite_psg.mjs"],
  /* F1-1, 4 September 2026, in the SAME EDIT as the file, and the runner was run before and
     after adding it — a check that exists and is not listed reads exactly like a check that
     found nothing, and that has happened here before.

     WHY IT IS ITS OWN SUITE AND NOT A SECTION OF THE ONE ABOVE IT, which is where the backup
     used to be proved. Every suite in this list runs against a FRESH database, and a fresh
     database is exactly the condition under which this feature cannot be tested: the file it
     produces was about 30 KB, so a round trip over it proved that an empty file restores to an
     empty site. The two defects that shipped are both about size — the router refuses any
     request body over 1 MB and the platform refuses any reply over 6 MB, and a real copy of
     this site is bigger than both — and neither is reachable without a database with something
     in it. So this suite spends its first half FILLING one, and fails under its own name if the
     copy it then takes comes out under a megabyte rather than passing on a run that tested
     nothing. That is also why it is slower than its neighbours: the seeding is the test. */
  ["a copy of the whole intranet, taken and put back", "suite_backup.mjs"],
  ["the whole-intranet copy as a workbook, and back", "suite_sheetbackup.mjs"],
  /* ANNOUNCEMENTS & NEWSLETTERS, 3 October 2026, in the SAME EDIT as netlify/actions/newsletters.mjs,
     and the runner was run before and after adding it. The only suite that drives the mail
     feeder's door, and the only one that proves a stored email can neither run anything nor load
     a picture from outside Google Drive. */
  ["the leaders and staff mailing lists, imported and read", "suite_newsletters.mjs"],
  /* THE PEOPLE QUIZ, 3 October 2026, in the SAME EDIT as netlify/actions/peoplequiz.mjs, and the
     runner was run before and after adding it. The only check that holds the browser's copy of the
     scoring rule equal to the server's, and the only one that posts a forged answer. */
  ["the People quiz, scored, marked and added up", "suite_peoplequiz.mjs"],
  /* BADGER COMPASS, 4 October 2026, in the SAME EDIT that integrated netlify/actions/compass.mjs
     (BC-10), and the runner was run before and after adding it. The only check that holds the
     Mock's graders equal to the server's over the whole bank, posts racing answers at the daily
     allowance, and proves familiarity answers never reach another member, an admin view or the
     change history. */
  ["Badger Compass: the bank, the marking, the awards and the privacy line", "suite_compass.mjs"],
  /* READER TEXT, 28 November 2026, in the SAME EDIT as the fix. Pieces a row set apart with
     CSS alone (a flex gap) read as one joined word to a screen reader; the markup now carries
     the spaces. The only check that holds those constructions spaced — it reads the shipped
     sources and needs no server. It does not claim a screen-reader pass, which has not been run. */
  ["Reader text: a row's words carry their own spaces, not just a gap", "suite_reader_text.mjs"],
  ["The Org Chart: his reporting rules, vacancies, overrides and validation, server and Mock", "suite_org.mjs"],
  ["Test accounts: left out of everything members see, kept and labelled in Admin", "suite_testaccounts.mjs"],
  ["Training exemptions: exempt for the year reads exempt everywhere — never done, never missing", "suite_trainingexempt.mjs"],
  /* PROF DEV INTERESTS, 14 November 2026, in the SAME EDIT as the field. The only check that
     holds the permission line on the newsletter's tags: an admin sets them, a member cannot —
     by the editor or by the import — and an unknown code is refused rather than stored. */
  ["Prof Dev Interests: an admin sets the newsletter's tags, a member cannot, an unknown code is refused", "suite_profdev.mjs"],
  /* AM7-16, 5 October 2026: a member's own Instagram and LinkedIn, the roster's, and the rule that keeps them apart */
  ["Profile links: checked in both halves, saved by the member, never overwritten by an upload", "suite_social.mjs"],
  /* WELCOME-EMAIL, 9 October 2026, in the SAME EDIT as netlify/actions/mail.mjs, and the runner was run before and
     after adding it. The only check that holds the email the review pop-up draws equal to the one the server sends,
     runs the Mock's six email handlers against the real function, drives the sender's door, and reads every default
     and every drawn email for a game word or a per-person link. */
  ["The intranet's email: one copy, no games, nothing names its reader, nothing sent without the press", "suite_mail.mjs"],
  /* MAIL-CENTER (12 November 2026), in the same edit as the Mail section in Admin. Server text's
     placeholder rule in both halves, both reminders drawn through the standard frame byte for byte
     across the halves, the report alert, review-queue alert and six hiring drawings agreed, an Email
     ID on every kind through the sender's real claim with the off gates holding, the whole-outbox
     activity view against its Mock, a preview of every kind, and a saved wording reflected. */
  ["The Mail Center: every email carries its ID, one activity view, one settings screen, one template editor", "suite_mailcenter.mjs"],
  ["The burst hold: more than 10 emails in 5 minutes wait whole for approval", "suite_mailburst.mjs"],
  /* MAIL-KIND-REGISTRY (13 November 2026), in the same edit as netlify/lib/mailkinds.mjs. The one registry
     of the 26 mail kinds and their rules: block parity across the halves, the registry held equal to the
     outbox constraint and to each family's own kind list, no hand-kept kind list left in the sender or the
     review surfaces, and the pane, the log, Activity, the previews and Email Opens answering from it. */
  ["The mail-kind registry: one list of kinds and rules, read by the sender and every review surface", "suite_mailregistry.mjs"],
  /* EMAIL-OPENS, addendum 14 (16 October 2026), in the same edit as netlify/actions/opens.mjs. The picture's
     always-200 answer, the newsletter's key door, the Email Senders list in both halves, the figures, the Mock against
     the server, and the proof that no table holds a recipient beside a code — its PROOF lines are what a run's ledger
     carries. */
  ["Email open counts: the picture, its door, who may, the figures, and no recipient beside a code", "suite_opens.mjs"],
  /* VOLUNTEER SIGN-UPS, his request of 19 October 2026, in the same edit as netlify/actions/volunteer.mjs. The only
     check that runs the place-holding SQL against its JS twin, presses eight people at two places, runs one script
     through the server and the Mock's twins cut from app.js, and drives the volunteer sender and the backup feed. It
     needs no site: it runs in its own process on its own in-memory database. */
  ["Volunteer sign-ups: places held by the server, the Mock its twin, the emails, the backup feed and who may", "suite_volunteer.mjs"],
  /* EVENT MOVES CARRY SIGN-UPS (C-6, 13 November 2026), in the same edit as volReconcileAfterReplace in
     netlify/actions/volunteer.mjs. The only check that drives a whole-list replace — an events rollback, a
     file import, a whole-site rollback — against live sign-ups: the sign-up follows the event's new times,
     the member sees them, an event the file leaves out has its setup retired, and the one setup whose
     shifts cannot follow stays Moving with the pause named in the preview. In-process, no site. */
  ["Event moves carry sign-ups: the rollback, the import, the retirement, the one freeze that stays", "suite_volfollow.mjs"],
  /* AN EVENT SERIES, audit proposal C-5 (approved 13 November 2026), in the same edit as the series pair in
     netlify/lib/evvalid.mjs, netlify/actions/events.mjs and the events page. The only check that proves a repeat
     run's events carry one identity at the store, that no edit can move an event into or out of a series, that a
     duplicate and a spreadsheet import treat membership as designed, and that the page's own scope pieces - cut
     from events.js and run here - reach exactly the members a scope names and can never carry a date. It runs in
     its own process on its own in-memory database. */
  ["An event series: one identity for a run, membership that cannot move, and scopes that reach the right events", "suite_series.mjs"],
  /* END / CANCEL AN EVENT (13 November 2026; his ruling of the same day on the email), in the same edit as
     adminEndCancelEvent in netlify/actions/events.mjs, the ev_cancel kind in netlify/lib/mailkinds.mjs and
     migration 055, and the End / Cancel item on the events page. The only check that proves the timing rule
     (not yet started is cancelled and emails everyone signed up, once each, through the registry kind and
     under the bulk Sending Hold; under way or over is ended and never emails), that no sign-up, attendance
     or points record moves, that a closed event refuses a second close and a Hide, and that the people who
     may use it are exactly the people who can hide an event. It runs in its own process on its own
     in-memory database. */
  ["End / Cancel an event: a cancel emails everyone signed up, an end never does, and no record moves", "suite_endcancel.mjs"],
  ["Records requests: a member files for a copy, a correction or a deletion and the site carries it out", "suite_records.mjs"],
  /* THE PUBLIC WEBSITE, PUBLIC-EVENTS-EXPORT and PUBLIC-RESOURCES-AND-WALL (20 October 2026), in the same edit as
     netlify/actions/public.mjs. The only check that drives the public site's signed door through the function's
     entry point (every refusal answering like an unknown action), proves what never crosses for an event, a weekly
     group and a resource, and runs the director's two actions through the server and the Mock's twin cut from
     app.js. Calibrated against seventeen deliberate breaks, one at a time; it caught each. In-process, no site. */
  ["The public website's door: the lock, nothing until a director ticks, what never crosses, the Mock its twin", "suite_public.mjs"],
  /* THE TEAM EXPORT CONTRACT (28 November 2026, testing strategy, round-2 proposal 7), in the same edit as
     ops/suite_contract_team.mjs and ops/fixtures/team-export.contract.json. The only check that proves the
     publicTeam reply against the CONSUMER's shape — the contract file that lives byte-identical in the public
     website's repo, whose half (test/contract-team.test.mjs) feeds the fixture's recorded reply through the
     public website's real reader and asserts nothing is dropped. In-process, no site. */
  ["The team export contract: the reply in the shape the public website reads, the photo door at its address", "suite_contract_team.mjs"],
  /* The only check that drives each editor behind a website record — team words, team presentation, portraits,
     events, resources, Wall moderation, alumni, form wording, legal documents — as a signed-in caller and then reads the
     signed export, each path's routes listed exactly against the route table. In-process, no site, no network. */
  ["Where the website's words are edited: each path, its refusals, stale saves, ids and the next read", "suite_public_editpaths.mjs"],
  /* The only check that each application receipt names the version of the receipt words it was rendered from: the
     versions kept append-only under `ver:`, the save's tiers and stale refusal, receipts before and after a change,
     the website's template name, the unsigned call, and the Mock's twin cut from app.js. In-process, no site. */
  ["Application receipt words: versions kept, each receipt names its own, the Mock its twin", "suite_receipt_versions.mjs"],
  /* The only check of the alumni history the website shows: super admins only, the website's own rules on save, the
     stale-save refusal, every version kept under `ver:`, the signed read and its unsigned answer, and the Mock's twin
     cut from app.js. In-process, no site, no network. */
  ["Alumni history: super admins only, the website's rules, versions kept, the signed read, the Mock", "suite_alumni.mjs"],
  ["the Email List Check: the Engagement, director and coordinator gate, the fourteen populations, the reader, the missing-only difference, the Mock", "suite_emailcheck.mjs"],
  /* EXEC-FOOD-ORDERS, 14 November 2026 — the Executive pizza and cookie tool: the management gate, the round
     flow, the hand-computed tally, and the Mock cut from app.js. In-process, no site, no network. */
  ["Pizza & Cookie Orders: the Executive gate, the round flow, the hand-computed tally, the Mock", "suite_foodorders.mjs"],
  /* C-9, 13 November 2026 — the Start of Year pass's access review and undo record, listed here in the SAME EDIT
     as the suite: the two new actions are super-only, the five items read live in the decision's order with their
     evidence sourced in the reply, the sign-off refuses until every item is ticked and snapshots what it signed,
     and the apply record the screen's undo offers is stored, read back and cleared. In-process, no site. */
  ["Start of Year: the guided pass's access review, its sign-off, and the apply record", "suite_yearreview.mjs"],
  /* The only check of the words on the website's forms: ticked per form, only the slots the website sent, the stale-save
     refusal against version and base, every version kept under `ver:`, the signed read and its unsigned answer, and the
     Mock's twin cut from app.js. In-process, no site, no network. */
  ["Form wording: ticked per form, the website's slots only, versions kept, the signed read, the Mock", "suite_form_wording.mjs"],
  /* The only check of the website's legal documents: super admins only, a reason on every publish, the stale-publish
     refusal, every version kept under `ver:`, the signed read and its unsigned answer, agreements on a form delivery
     kept only for the current version and fingerprint, and the Mock's twin cut from app.js. In-process, no network. */
  ["Website legal documents: super admins only, a reason, versions kept, the signed read, agreements, the Mock", "suite_legal_documents.mjs"],
  /* The only check of the Badger SPILL AI Policy's revision feed: the signed document read, its exact bytes and hash,
     the order across corrections, new versions and restores, Connect's own stale-page refusal, late delivery of an
     agreement with its original facts, and the Mock's twin of the button. In-process, no site, no network. */
  ["The SPILL AI Policy's revisions: exact words, the order, stale pages, late agreements, the Mock", "suite_spill_policy_revisions.mjs"],
  /* The only check of the title that crosses to Badger SPILL (contract §4, 21 November 2026, the
     owner's ruling that a Managing Director holds SPILL Admin): a Managing Director with no SPILL
     label enters the account feed by title alone and is not reported removed, a labelled person
     with no title is unchanged and carries no title key, the status answer and the signed SSO
     assertion carry the field the same way, and a changed title is reported. In-process, no network. */
  ["The SPILL title: a Managing Director in the feed, the status answer and the assertion", "suite_spill_title.mjs"],
  /* The only check of the exit mark that crosses to Badger SPILL (contract §4; the SPILL half is
     spill-account-emails-2026-12-02, the owner's approval of 3 December 2026): a labelled person
     carries exitKind "" before any mark, "graduated" and "fired" cross in the feed when an admin
     sets them through adminSetExitStatus and the empty string crosses when the mark is lifted,
     the status answer carries a held mark and omits an unheld one, a signed assertion carries no
     exitKind key, and the token exchange refuses an account ended since its code was minted.
     In-process, no network. */
  ["The SPILL exit mark: graduated and fired in the feed, the status answer and the assertion", "suite_spill_exitkind.mjs"],
  /* The only check of the appointment Badger SPILL records here (SPILL-LEADERSHIP-APPOINTMENTS,
     21 November 2026): a signed update lands whole — title, directorate and its derived label, an
     additive role delta, the appointment as one key — the same update again is `existing`, an older
     one is `stale`, an unknown subject, an unnamed role, a foreign area and an out-of-remit account
     are refused or unknown without a write, tier never moves, and the feed and the status answer
     carry the appointment back so SPILL verifies the sync from the echo. In-process, no network. */
  ["The SPILL appointment update: whole, additive, verified from the feed's echo", "suite_spill_appointment.mjs"],
  /* GOOGLE-SIGNIN, his request of 30 October 2026, in the same edit as netlify/lib/google-auth.mjs and
     netlify/actions/signin.mjs. The only check that drives a Google sign-in end to end — start, the callback, every
     refusal, two addresses of one person, the switch going off mid-flight, both SSO doors and the shared quotes —
     against a stand-in Google with its own keys, and the Mock's twins cut from app.js. Its mutation section removes
     each guard in turn and expects a failure. In-process, no site, no network: it is not evidence of a real Google. */
  ["Google sign-in: start, callback, refusals, the switch, both doors, the quotes, the Mock its twin", "suite_google_signin.mjs"],
  /* NOTES MODE, 15 November 2026, in the same edit as the notes actions in
     netlify/actions/content.mjs, their Mock twins in repo/assets/js/app.js and Notes mode
     itself in repo/assets/js/editor.js. The only check on the four actions: the super-only
     declaration, the record shape, the version discipline, an update that cannot move a
     note's fingerprint or author, the clearing stamp, and the Mock's replies held against
     the server's over one sequence. In-process, no site, no network. */
  ["Notes mode: the four actions, the version discipline, the clearing stamp, the Mock its twin", "suite_notes.mjs"],
  /* NATIVE PASSKEYS, 13 November 2026, in the same change as netlify/lib/webauthn.mjs and
     netlify/actions/passkeys.mjs. The only check that drives the native WebAuthn ceremonies end to
     end — registration and authentication against a software authenticator with its own keys, the
     hostile battery (a replayed challenge, a stale counter, an unknown credential, a deactivated
     account, enrolment signed out), refusals that never move the lockout, the note on add and
     remove, the admin clear, and the Mock's twins cut from app.js. In-process, no site, no
     network: it is not evidence of a real authenticator. */
  ["Native passkeys: ceremonies, hostile cases, refusals that never count, the note, the admin clear, the Mock its twin", "suite_passkeys.mjs"],
  ["View as: the passkey-proof start, the target refusals, the read-only guard (quiet writes too), the two-hour cap, both Change History rows", "suite_viewas.mjs"],
  /* OPEN-REDIRECT-CHECK, Nicholas's direction of 13 November 2026 — the Public website's P-3 fix (a staff
     sign-in `return` settled to a same-site path before use), checked across Connect at his word. The only
     check that aims the hostile battery — outside addresses, protocol-relative and backslash forms, script
     schemes, header injection, padding, encoded forms — at every address a browser can be sent to here: the
     two SSO bridges' authorize and exchange steps, Google's start and callback, and the Safety Exit's one
     stored destination, with the doors' client guards read as text. In-process, no site, no network. */
  ["Open redirects: every address a browser can be sent to, settled before it is used", "suite_openredirect.mjs"],
  /* CAPTCHA-GATE, 13 November 2026, in the same edit as netlify/lib/captcha.mjs. The only check that drives the
     Turnstile gate on password sign-in through the function's entry point: the threshold boundary (attempt 2
     flagged, attempt 3 refused tokenless), the refusal leaving the failure count and the sign-in log untouched,
     a valid token counting a wrong password exactly once, spent/foreign/misaddressed tokens refused, Siteverify
     down and no secret both failing closed on challenged attempts only, the reset code riding the same gate,
     an unknown address answered exactly as a known one, and the Google door's refusal unchanged — against a
     stand-in Cloudflare behind the verifier's own test seam. In-process, no site, no network: it is not
     evidence of a real Cloudflare; the published test keys against the real service are the handoff's rig run. */
  ["the CAPTCHA gate: the threshold, the unmoved counter, spent tokens, fail-closed, the reset code", "suite_captcha.mjs"],
  /* CONNECT-DB-WAKEUPS, his request of 20 October 2026, in the same edit as netlify/lib/quiet.mjs. The only check that
     counts the SQL statements a timer's call runs: the mail sender's, the newsletter feeder's, the volunteer
     backup's and the governing Doc poller's calls that find nothing are answered from a note with none, and every way a note is spoiled is driven
     through the function's entry point. Calibrated against thirteen deliberate breaks, one at a time; it caught each.
     In-process, no site. */
  ["The timers' calls that let the database sleep: answered from a note, and every way a note is spoiled", "suite_quiet.mjs"],
  /* CALLER IDENTIFICATION, his direction of 11 December 2026, in the same edit as
     netlify/lib/callerlog.mjs: which script called, by stated ID, fingerprint and
     cadence, unknown flagged, recorded in Blobs at no statement. In-process, no site. */
  ["Which script called, by ID: the registry, the unknown flag, the owner gate, the bounds", "suite_callerlog.mjs"],
  /* THE DATABASE-AWAKE GUARD, his direction of 13 December 2026 ("can we build a hard guard
     that prevents excessive calls?"), in the same edit as netlify/lib/awakeguard.mjs: a guarded
     timer/service caller gets six database episodes a rolling hour, counted in Blobs before any
     statement; a five-minute cadence is cut to the door's no-work answer inside the first hour,
     a burst drain counts as one episode, and a signed-in member is never guarded. In-process, no site. */
  ["The database-awake guard: six episodes an hour, cadence cut to quiet, bursts count once", "suite_awakeguard.mjs"],
  /* THE WARM HOLD FOR SHARED READS, 8 December 2026, in the same edit as netlify/lib/warmhold.mjs. The only check that
     drives boot and the shared read routes with the note standing and without it: the same answers both ways, the shared
     reads' statements gone while the note holds, a save through either write path visible on the very next read, a
     behind-the-back change invisible inside the hour and read after it, the stale note served when a refresh fails, and
     the quick checks' answers still stripped for a member. In-process, no site. */
  ["The warm hold for shared reads: answered from a note inside the hour, emptied by every save", "suite_warmhold.mjs"],
  /* THE CREDIT LOG, his request of 8 December 2026, in the same edit as netlify/lib/creditlog.mjs. The only check that
     drives the log end to end through the function's entry point: an ordinary request writes and rolls up its row, a
     timer's quiet firing is marked a timer and recorded in the note store with the call still running no statement at
     all, a signed service call is marked a service, the owner's page refuses every other account (another super admin
     included), and no schedule or wake-up path exists. In-process, no site. */
  ["The credit log: every firing written down, the quiet ones without waking the database, the page kept for one account", "suite_creditlog.mjs"],
  /* ACCOUNT INVITATIONS, his request of 21 October 2026 (INVITE-21OCT), in the same edit as netlify/actions/invites.mjs.
     The only check that drives an invitation from the director's press to the person's own password through the
     function's entry point: no account, credential or session before the end, who may invite whom (a demotion in
     between included), every dead link refused, the two emails and the welcome with no password, and the Mock's twin
     cut from app.js. In-process, no site. */
  ["Account invitations: nothing made until the person finishes, who may invite whom, dead links, the emails, the Mock", "suite_invite.mjs"],
  /* THE EXIT SURVEY, his direction of 29 November 2026, in the same edit as netlify/actions/exitsurvey.mjs.
     The only check that drives the graduated / fired marks and the survey from the admin's press to the
     person's answer: access ends and returns, the guards came with the door, no send without its
     confirmation, the email and the sender's rule, no address on file said plainly, one answer per link,
     the graduating sections gated, and the EXITCORE twin. In-process, no site. */
  ["The exit survey: the marks end access, no send without its confirmation, the email, one answer per link, the graduating sections", "suite_exitsurvey.mjs"],
  /* WEBSITE FORMS AND APPLICATIONS, his answers of 24 October 2026 (APPLICATION-FORMS-24OCT), in the same edit as
     netlify/actions/publicsite.mjs. The only check that drives the public site's four forms and their PDF pieces
     through the signed door, holds a hiring form away from a plain director, approves an application into an
     invitation, and runs one script through the server and the Mock's twin cut from app.js. Calibrated against
     twenty-three deliberate breaks, one at a time; it caught each. In-process, no site. */
  ["Website forms and applications: the lock, the file pieces, who reads, Approve, letters, statuses, permissions, the Mock", "suite_forms.mjs"],
  /* REPORT ALERTS (CONNECT-NOTIFICATION-SETTINGS parts 1 and 2), with netlify/actions/reportalerts.mjs. Off and unticked
     queue nothing, once per report and once a day, only directors@ at version 2 takes them, a failure shown and tried
     again, no sender's name or words in an alert, the Email pane unchanged, and the Mock against the server. In-process. */
  ["Report alerts: off queues nothing, once each, directors@ only, failures shown, nothing about the sender, the Mock", "suite_reportalerts.mjs"],
  /* PROBLEM REPORTS, 14 November 2026, with netlify/actions/problems.mjs. An induced error through the real
     router recorded exactly once under its reference, the crash screen's own report, the Admin view and its
     refusals, a burst sending one email per address and no second inside the window, the directors@ claim and
     the Sending Hold, and the Mock against the server. In-process. */
  ["Problem reports: recorded automatically, one burst email, the hold respected, the Mock", "suite_problemreports.mjs"],
  /* MEMBER EMAIL REMINDERS (CONNECT-NOTIFICATION-SETTINGS parts 3 to 5), with netlify/actions/reminders.mjs. Off
     queues nothing, one prompt per configured interval, only directors@ at version 2 takes them, an opt-out or a
     finished condition stops a waiting prompt, a failure shown and tried again, the Email pane unchanged, the
     member's event sign-up choice honoured, and the Mock against the server. In-process. */
  ["Email reminders: off queues nothing, once per interval, opt-outs honoured, failures shown, the Mock", "suite_reminders.mjs"],
  /* PROJECT-DASHBOARD, 12 November 2026, in the SAME EDIT as the file, and the runner was run
     before and after adding it — a check that exists and is not listed reads exactly like a check
     that found nothing. It is the only suite that proves the Project Dashboard's two off states,
     the claim-time mail recheck, the requester review and its override guards, and the import's
     acceptance counts (header at logical row 8, 126 named records, statuses preserved exactly)
     against the real routes on an in-memory database. */
  ["the Project Dashboard: two off states, the workflow, the requester review, the import's exact counts, the Mock", "suite_projects.mjs"],
  /* Q-1336 (14 December 2026), in the SAME EDIT as the file: the LIMIT windows on the
     whole-table reads the deep credit audit's C-F6 named — the member events window, the
     member challenges window, the admin challenge read's ceiling with entries fetched per
     challenge, the project board's and the roster's ceilings, and the reads that keep
     their shape (the training ceilings in source; adminSigninsIps whole-log by decision). */
  ["Limit windows: the member windows, the ceilings, and the sign-ins read kept whole", "suite_limitwindows.mjs"],
  /* CONNECT-SAFETY-EXIT, 12 November 2026, in the same edit as the file: the destination
     reads signed-out at the default, the admin actions refuse a member, the save refuses
     an http address and a stale version, boot carries the saved address to a member, and
     a blank save puts the default back. */
  ["the Safety Exit destination: signed-out read, super-only save, boot carries it", "suite_safetyexit.mjs"],
  /* THE FOCUS OUTLINE CHOICE (30 November 2026, migration 078), in the same edit as the
     file: off by default in me, boot and the sign-in answer; the write is refused signed
     out and cannot be aimed at another person; set on it sticks across me, boot and a new
     sign-in; and one member's choice never moves another's. */
  ["the focus outline choice: off by default, the person's own write, per person", "suite_focusoutline.mjs"],
  /* GOAL-GRACE (his rulings of 11 November 2026), with netlify/actions/goals.mjs. The setting is a super
     admin setting, whole days, default 3; inside the grace a late update or completion is accepted, after
     it the deadline counts as missed, and past both a super admin — and only a super admin — may still
     mark the goal complete, recorded in Change History. In-process. */
  ["Goals: a grace period after the deadline, and a super admin completion after it", "suite_goals.mjs"],
  /* C-12 (13 November 2026), in the SAME EDIT as the file: one population per name. It proves
     the reporting fixes of the audit's REPORTING-ACCURACY R-1/R-2/R-3/R-5/R-6 against the real
     routes on an in-memory database — a Goals Progress read that stores nothing and still
     reports the deadline rule's state, the screen and the export on one roster with one
     reported state per goal, "Due in 7 days" without the overdue in it, and a flagged test
     account in no denominator across goals and training — plus the items contract the
     Training Records "Furthest behind" tile's optional filter reads (C31). */
  ["Reporting: one population per name — a read that stores nothing, and test accounts in no denominator", "suite_reporting.mjs"],
  ["KnowledgeBase freshness: the daily check, the review queue, its decisions and its alerts", "suite_kbfresh.mjs"],
  ["Policy freshness: the monthly source check, its flags and its owner emails", "suite_polfresh.mjs"],
];
/* `inplace` added 31 July 2026 with Q23. It is the edit-in-place parity gate owed since
   Phase 5 — the only check that can see a SECOND, WEAKER editor, which is what putting one
   form on two surfaces fails as. Structural and instant, so it belongs in the fast set.
   The runner was run before and after adding it: five gates before, six after, and the five
   printed the same verdicts both times. */
/* `vocab` was added 1 August 2026 with the language pass and REMOVED FROM TIER 1 on
   14 August 2026. It is not gone — it is registered in gates/registry.mjs at tier 2 and runs
   in `node ops/audit.mjs`. The reason it moved: a retired word is not user-visible breakage.
   Tier 1 answers one question, "would a member notice something broken?", and a page that
   still says "Meeting People" is a page that works.
   `render` added 14 August 2026 in the same edit, and it is the addition that earns the
   consolidation: it walks every address in gates/routes.json in a real browser and asserts
   the page painted, said nothing to the console, and drew its primary control where you can
   see it. A transparent primary button has shipped to production behind a clean report.

   THE GROUPING BELOW IS THE REPORT, not decoration. FOUR headings, and they are the same four
   docs/CHECKS.md names, so a person reading the report and a person reading the document are
   looking at the same thing. Each heading lists the files that ran under it — a heading with
   nothing beneath it is a dimension nothing covers, which is worth seeing.
   CORRECTED 16 September 2026 with GATES-7: this said "Five headings" while the array below
   held four, and the fifth was never identified because it never existed here. The count is now
   the array's. ops/audit.mjs's tier-2 report prints an empty dimension as `— no checks —` in
   the same edit, rather than deleting the heading. */
const GATE_GROUPS = [
  /* `route_manifest` joined tier 1 on 16 September 2026 with GATES-5B. It is a source check —
     no browser, no database, no network, about a second — and it answers the one question
     that decides whether every OTHER manifest-walking gate is looking at the whole site:
     does every admin pane that renders have an address in gates/routes.json? Two did not, one
     of them super-only, and nothing had ever opened either screen. Its RM1 is a P0 in the same
     edit, so tier 1 refuses over a screen no gate walks instead of printing `ok` beside it. */
  ["contract", "the client and the server agreeing about an action, its shape and its tier", ["parity", "drift", "route_manifest"]],
  ["content", "a string with no copy key, a placeholder in one half only, a second weaker editor, a duplicate key", ["coverage", "placeholders", "inplace"]],
  ["safety", "a real address or credential reaching repo/, and the ten sign-in, session, password, deletion and log-integrity invariants", ["portready", "security"]],
  ["render", "every address in the manifest paints, stays quiet, and shows its primary control", ["render"]],
];
const GATES = GATE_GROUPS.flatMap(([, , files]) => files);
/* The three document checks, hoisted here from their loop on 20 October 2026 so --only can
   count every step before the first one runs. */
const DOCS = [
  ["the session-start reading budget", "docs_budget.py", "--strict"],
  ["every acceptance criterion still present", "queue_integrity.py", "--strict"],
  /* Added 18 August 2026, and it RETIRES the brief check that stood here: sdd_brief.py verified
     that an implementer brief still quoted QUEUE.md word for word, and the orchestrated-build loop
     that produced briefs is gone. What replaced it protects the same thing one layer down — that
     the document describing the tree still describes THIS tree. MAP.md is generated, so unlike
     every hand-written inventory this package has had, it cannot carry a figure nobody re-measured.
     Stale map = FAIL, and the finding prints the one command that fixes it.
     It passes where there is no git — a copy made without history legitimately sees a different
     file set, and a gate that is wrong in the container people work in is a gate they turn off. */
  ["the code map still matches the tree", "make_map.py", "--check", "--strict"],
];

/* THE PARTITION, 7 December 2026. Built from this file's own step lists — never a second
   list kept beside them, which is the shape that drifts — and weighted by
   ops/gate-timings.json, the recorded durations of a full run (refreshed from a run's own
   recording by --write-timings, in its own commit). `static` takes everything that is not a
   backend suite; the suites split in two, heaviest first, each to the lighter part (the
   longest-processing-time rule), so the two parts carry near-equal recorded time. A suite
   with no recorded duration weighs the median of the recorded ones: a wrong weight makes
   one part slower, never makes a step run twice or not at all. The build step is not in the
   partition — it runs in every part, as setup, the way the folded preview does; a build
   failure is the same fact in every part and the joined report dedupes it. */
const PART_NAMES = ["static", "suites-1", "suites-2"];
const stepKeys = () => [
  ...SOURCE_CHECKS.map(([, f]) => f),
  "suite_search.mjs",
  ...DOCS.map(([, sc]) => sc),
  ...GATE_GROUPS.flatMap(([, , files]) => files.map((g) => `gates/${g}.mjs`)),
  "gates/editable.mjs",
  ...SUITES.map(([, f]) => f),
];
let _plan = null;
const buildPlan = () => {
  if (_plan) return _plan;
  let timings = {};
  try { timings = JSON.parse(fs.readFileSync(path.join(HERE, "gate-timings.json"), "utf8")).durations || {}; }
  catch { /* no timings file yet: every suite weighs the fallback below */ }
  const recorded = (k) => (typeof timings[k] === "number" && timings[k] > 0 ? timings[k] : null);
  const suiteFiles = SUITES.map(([, f]) => f);
  const known = suiteFiles.map(recorded).filter((d) => d != null).sort((a, b) => a - b);
  const median = known.length ? known[Math.floor(known.length / 2)] : 30;
  const weight = (f) => recorded(f) ?? median;
  const loads = { "suites-1": 0, "suites-2": 0 };
  const plan = new Map();
  for (const k of stepKeys()) if (!suiteFiles.includes(k)) plan.set(k, "static");
  for (const f of suiteFiles.slice().sort((a, b) => weight(b) - weight(a))) {
    const p = loads["suites-1"] <= loads["suites-2"] ? "suites-1" : "suites-2";
    plan.set(f, p);
    loads[p] += weight(f);
  }
  _plan = { plan, timings, weight, loads };
  return _plan;
};
const partOf = (key) => buildPlan().plan.get(key) ?? "static";
/* picked(), and — in a --part run — the step's part. Every call site names its step's key
   (its file), so the partition and the --only narrowing compose: a part run with --only runs
   the asked-for steps of that part. */
const sel = (key, ...names) => picked(...names) && (!PART || partOf(key) === PART);

if (WRITE_TIMINGS_MODE) {
  const lastPath = path.join(HERE, "_step-timings-last.json");
  let last = null;
  try { last = JSON.parse(fs.readFileSync(lastPath, "utf8")); } catch { /* handled below */ }
  if (!last || !last.durations || !Object.keys(last.durations).length) {
    console.log("\n--write-timings: no recorded step durations to read — ops/_step-timings-last.json is written by a full run of this gate (not narrowed, not --live). Nothing was written.\n");
    process.exit(1);
  }
  const file = path.join(HERE, "gate-timings.json");
  let reg = null;
  try { reg = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* created below */ }
  if (!reg) {
    reg = {
      about: "The recorded durations, in seconds, of the full gate's steps (ops/check.mjs), weighed by the --part partition and cited by ops/step-budgets.json. Seeded and refreshed from a full run's own recording (ops/_step-timings-last.json) by `node ops/check.mjs --write-timings`, in its own commit — never as a side effect of a run.",
      rules: "A step with no recorded duration weighs the median of the recorded suites in the partition and rides the default in the budget register. A wrong duration makes one part slower or one bound looser; it never makes a step run twice or not at all.",
      version: 1,
    };
  }
  const before = Object.keys(reg.durations || {}).length;
  reg.durations = { ...(reg.durations || {}), ...last.durations };
  reg.recorded = new Date().toISOString().slice(0, 10);
  reg.sourceRun = `full run recorded ${last.recorded || "unknown date"}${last.mode ? ` (${last.mode})` : ""} on this machine`;
  fs.writeFileSync(file, JSON.stringify(reg, null, 2) + "\n");
  console.log(`\ngate-timings.json: ${before} durations before, ${Object.keys(reg.durations).length} after, from the full run recorded ${last.recorded || "unknown date"}.\n`);
  process.exit(0);
}

if (PARTS_MODE) {
  const { plan, timings, weight, loads } = buildPlan();
  const keys = stepKeys();
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  const missing = keys.filter((k) => !plan.has(k));
  const byPart = Object.fromEntries(PART_NAMES.map((p) => [p, []]));
  for (const k of keys) if (plan.has(k)) byPart[plan.get(k)].push(k);
  console.log("\nThe partition of the full gate (ops/gate-timings.json weights; the build step runs in every part as setup):");
  for (const p of PART_NAMES) {
    const total = byPart[p].reduce((s, k) => s + (typeof timings[k] === "number" ? timings[k] : 0), 0);
    console.log(`\n${p} — ${byPart[p].length} steps, ${total}s of recorded step time${p !== "static" ? ` (split load ${loads[p]}s at the median-weighted balance)` : ""}`);
    for (const k of byPart[p]) console.log(`    ${k}${typeof timings[k] === "number" ? ` — ${timings[k]}s` : " — no recorded duration"}`);
  }
  const exact = !dupes.length && !missing.length && PART_NAMES.every((p) => byPart[p].length);
  if (dupes.length) console.log(`\nNOT EXACT: duplicate step keys in the runner's own lists: ${[...new Set(dupes)].join(", ")}`);
  if (missing.length) console.log(`\nNOT EXACT: steps with no part: ${missing.join(", ")}`);
  if (PART_NAMES.some((p) => !byPart[p].length)) console.log("\nNOT EXACT: a part is empty.");
  console.log(exact
    ? `\nPARTITION EXACT: ${keys.length} steps, each in exactly one part.\n`
    : "\nThe partition is not exact; a sharded run on it would not be the full gate.\n");
  process.exit(exact ? 0 : 1);
}

/* EVERY CHILD THIS RUNNER STARTS IS KILLED AT TEN MINUTES, 28 November 2026 (testing
   strategy, round-2 proposal 7). run() and runAsync() carried no timeout at all — the same
   unbounded shape that let a SPILL test child sit at 0% CPU for ~51 minutes on 24 November
   2026 — so one hung suite hung the whole gate until somebody gave up on it, and a gate
   whose result depends on patience is a gate whose red stops being believed. The bound is
   sized from this gate's own measurements: a full run of everything here took ~300 seconds
   on 25 August 2026 (recorded in gates/checks.json), so a single child still running at ten
   minutes is hung, not slow. ops/audit.mjs has enforced the same idea since 3 September
   2026, with its own per-check ceilings; this is the publish gate catching up. A kill reads
   as a failure under the child's own label, with the words TIMED OUT in its output — never
   as a pass, and never as silence.
   PER-STEP BOUNDS, 7 December 2026 (publish streamlining — SPILL's time-budget register,
   adapted). The flat ten minutes became a register, ops/step-budgets.json: the default is
   still ten minutes, and a step named there carries its own bound, sized from its recorded
   durations in ops/gate-timings.json — the editability crawl's own twenty minutes (below)
   was the first of these and now lives in the register with the rest. Two holes the flat
   bound never covered are closed in the same edit: the build, the documents and the gates
   start their children directly rather than through run(), and carried no timeout at all —
   a hung render gate, the slowest child this runner starts, hung the run past any bound.
   They take the same bound through runSync() below, so every step child of this runner
   is bounded — the one exception is the folded preview's fold, a seconds-long
   prerequisite with its own failure path, left as it is. An unreadable register budgets
   nothing beyond the default and says so — the flat bound is the fallback, never
   silence. */
const BUDGETS = (() => {
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(HERE, "step-budgets.json"), "utf8"));
    const def = Number(reg.defaultSeconds) > 0 ? Number(reg.defaultSeconds) : 600;
    const map = new Map((reg.entries || []).filter((e) => e && e.file && Number(e.seconds) > 0)
      .map((e) => [e.file, Number(e.seconds)]));
    return { def, map };
  } catch (e) {
    console.log(`step-budget register unreadable (${e.message}) — the flat ten-minute bound applies to every child this run`);
    return { def: 600, map: new Map() };
  }
})();
const budgetMs = (file) => (BUDGETS.map.get(file) ?? BUDGETS.def) * 1000;
const timedOutNote = (file) => `\nTIMED OUT — ${file} was killed at ${budgetMs(file) / 1000} seconds (ops/step-budgets.json: a child still running at its bound is hung, not slow)\n`;
/* How long each step took, recorded by a full run into ops/_step-timings-last.json (the C6
   runlog's per-step sibling) and read back by --write-timings into ops/gate-timings.json. */
const DURATIONS = new Map();
const stamp = (key, t0) => DURATIONS.set(key, Math.max(0, Math.round((Date.now() - t0) / 1000)));

const run = (file, env = {}) => {
  const t0 = Date.now();
  const ms = budgetMs(file);
  try {
    const out = execFileSync("node", [path.join(HERE, file)], {
      encoding: "utf8", env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"],
      timeout: ms, killSignal: "SIGTERM" });
    stamp(file, t0);
    return { ok: true, out };
  } catch (e) {
    stamp(file, t0);
    const out = String((e.stdout || "") + (e.stderr || ""));
    return { ok: false, out: Date.now() - t0 >= ms - 1000 ? out + timedOutNote(file) : out };
  }
};

/* run() without the wait is runAsync() below; the build, the documents and the gates start
   their children directly, and take the same bound here — same answer, same shape: on
   success the child's stdout alone, on failure its stdout and then its stderr, and a kill
   at the bound named in the output. */
const runSync = (cmd, argv, opts, file) => {
  const t0 = Date.now();
  const ms = budgetMs(file);
  try {
    const out = execFileSync(cmd, argv, { encoding: "utf8", timeout: ms, killSignal: "SIGTERM", ...opts });
    stamp(file, t0);
    return { ok: true, code: 0, out };
  } catch (e) {
    stamp(file, t0);
    const out = String((e.stdout || "") + (e.stderr || ""));
    return { ok: false, code: e.status == null ? 1 : e.status,
             out: (e.code === "ETIMEDOUT" || Date.now() - t0 >= ms - 1000) ? out + timedOutNote(file) : out };
  }
};

/* run() without the wait, for the backend suites' lanes below. It gives the same answer in the
   same shape: on success the child's stdout alone, on failure its stdout and then its stderr,
   which is what execFileSync gives run(), so a suite reads identically whichever ran it. */
const runAsync = (file, env = {}) => new Promise((resolve) => {
  const t0 = Date.now();
  const ms = budgetMs(file);
  const child = spawn("node", [path.join(HERE, file)], {
    env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "", timedOut = false, settled = false;
  const settle = (r) => { if (!settled) { settled = true; stamp(file, t0); clearTimeout(timer); clearTimeout(hardTimer); resolve(r); } };
  const timer = setTimeout(() => { timedOut = true; try { child.kill("SIGTERM"); } catch { /* already gone */ } }, ms);
  const hardTimer = setTimeout(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } }, ms + 10000);
  child.stdout.setEncoding("utf8").on("data", (d) => { out += d; });
  child.stderr.setEncoding("utf8").on("data", (d) => { err += d; });
  child.on("error", (e) => settle({ ok: false, out: out + err + String(e) }));
  child.on("close", (code, signal) => settle(timedOut
    ? { ok: false, out: out + err + timedOutNote(file) }
    : code === 0 && !signal ? { ok: true, out } : { ok: false, out: out + err }));
});

const tally = (out) => {
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  return m ? { pass: Number(m[1]), fail: Number(m[2]) } : null;
};

/* Set by the build step below when the publishing build passed its leak audit. From then on each
   rig serves that public/ instead of rebuilding it (dev.mjs --no-build): one build a run, not 29. */
let BUILT = false;
async function withFreshServer(fn, port = PORT) {
  const child = spawn("node", [path.join(HERE, "dev.mjs"), "--seed", ...(BUILT ? ["--no-build"] : [])], {
    env: { ...process.env, PORT: String(port), BOOTSTRAP_SECRET: LOCAL_KEY },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => { log += d; });
  child.stderr.on("data", (d) => { log += d; });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 400));
    if (/the site is at/.test(log)) break;
    if (child.exitCode !== null) throw new Error(`the local rig stopped: ${log.slice(-400)}`);
  }
  if (!/the site is at/.test(log)) { child.kill(); throw new Error(`the local rig did not start: ${log.slice(-400)}`); }
  try { return await fn(); } finally { child.kill(); await new Promise((r) => setTimeout(r, 200)); }
}

let failed = 0;
const line = (ok, label, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${label}${detail ? `  — ${detail}` : ""}`);
};
/* GATES-2, 16 September 2026. THE THIRD WORD THIS RUNNER NEEDED AND DID NOT HAVE.
   There were two: `ok` and `FAIL`. gates/coverage.mjs has been printing "THIS PHASE ADDED
   UNCOVERED COPY" against a baseline whose own note reads "IT MUST NEVER GO UP" since 31 July,
   and this runner printed `ok  coverage — 309 P1 (not blocking)` beside it every single time,
   for forty-seven days. "Not blocking" was true and `ok` was not, and the two were on the same
   line with the reassuring word at the front.
   A WARN does not block and is not counted in `failed` — whether tier 1 should refuse to build
   over a breached ratchet is Nicholas's call, and keying 309 strings is what makes it a large
   job. What it does is refuse to read as clean. Counted separately and named again at the end,
   because a warning that appears once in eighty lines is a warning nobody sees.

   THE CALL WAS MADE, 13 November 2026 (proposal C-40, absorbing C-19). For the coverage
   ratchet the answer is now yes: a breach FAILS, in the gate loop below, and the baseline was
   re-cut by dated ruling to the 638 Nicholas published merge pass 2 at (the ruling is recorded
   in gates/coverage-baseline.json). WARN survives for anything else that ever declares a
   ratchet; the coverage gate is no longer one of the things it describes. */
let warned = 0;
const warnLine = (label, detail) => { warned++; console.log(` WARN  ${label}  — ${detail}`); };

/* TEST-003 · IT REFUSES TO START WHILE A CALIBRATION MARKER IS ON DISK. 3 September 2026.
   A `.calbak` beside a source file means that file is a deliberate break right now — a
   calibration is running, or one was killed and left one behind. ops/audit.mjs did the second
   thing to itself on the batch-3 tip and left four tracked files broken, including a
   member-facing section of repo/modules/compliance.json. This run builds the published output
   from those files, so a run started over a marker would audit and publish a break. The same
   refusal, from the same sentence, in both runners. */
/* CONTRACT RULE 9 · A CRASH IS A FAILURE, and the same predicate decides it here as in
   ops/audit.mjs. 4 September 2026, the preflight review's finding 4: gates/rules.mjs catches its
   own throw, files it as one P1 and prints its tally anyway, and every runner that reads the
   tally for a P0 count then says `ok` for a gate that walked nothing. The gate loop below did
   exactly that — `p0 === 0` is true of a crash — so the rule is enforced here from the same
   file rather than restated in a second regex that can drift out of step with the first. */
const { crashOf } = await import("file://" + path.join(PKG, "gates", "_crash.mjs"));

{
  const { markers, refusal } = await import("file://" + path.join(PKG, "gates", "_calbak.mjs"));
  const found = markers(PKG);
  if (found.length) { console.error(refusal(found)); process.exit(2); }
}

const SEARCH_STEP = ["every written judgment, top three by id", "suite_search.mjs", "search"];
/* THE QUARANTINE LANE (28 November 2026, testing strategy, round-2 proposal 7). The register is
   ops/quarantine.json. A suite enters it the day its nondeterminism is evidenced — the same code
   passing and failing across runs — with the failure record it rests on named in its entry; a
   suite that fails every time never enters, because a standing failure stays red in this gate.
   In a full run a quarantined suite runs under its own QUARANTINE line, and its result never
   reaches the verdict. It leaves after ten consecutive clean full-gate passes recorded in its
   entry, or by a fix to the flake's mechanism citing the failure record — leaving is an edit
   to the register in its own commit, never a side effect of a run and never during a publish.
   A narrowed run (--only, --routes) runs what it was asked for, quarantine or not: asking for
   a suite by name is asking for its verdict.
   THE LANE REACHES THE SOURCE LOOP TOO, 7 December 2026 (publish streamlining). The register's
   one entry names hiring-import-set.test.mjs, which this runner carries in SOURCE_CHECKS, not
   in SUITES — so the lane as first built, which only ever split the SUITES list, could never
   reach it, and its entry's file name also carried an ops/ prefix no list in this file uses
   (corrected in the register the same day). The set is therefore loaded here, before every
   loop, and the source loop gives a registered file the lane's treatment where it runs: the
   same QUARANTINE line, never through line(), never reaching the verdict. Below, the suites
   are split by it exactly as before. */
const QUARANTINED = (() => {
  /* NARROWED_BY_ASK, not NARROWED (7 December 2026): a --part run is narrowed by the
     partition, not by a person asking for a suite by name, so the lane still applies
     there — a sharded CI run must report the lane exactly as the whole run does. */
  if (NARROWED_BY_ASK) return new Set();
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(HERE, "quarantine.json"), "utf8"));
    return new Set((reg.entries || []).filter((e) => e && e.status === "quarantined").map((e) => e.file));
  } catch (e) { console.log(`quarantine register unreadable (${e.message}) — no suites quarantined this run`); return new Set(); }
})();

const PLAN = [
  ...SOURCE_CHECKS.map(([l, f]) => sel(f, l, f)),
  sel("gates/editable.mjs", "editability", "editable"),
  sel("suite_search.mjs", ...SEARCH_STEP),
  ...DOCS.map(([l, sc]) => sel(sc, l, sc)),
  ...GATE_GROUPS.flatMap(([h, , files]) => files.map((g) => sel(`gates/${g}.mjs`, g, h))),
  ...SUITES.map(([l, f]) => sel(f, l, f)),
];
if (ONLY.length && !PLAN.some(Boolean)) {
  console.log(`\n--only=${ONLY.join(",")} matched no step's label or file, so nothing was run. ` +
    "The words are matched against the names this runner prints, e.g. volunteer, render, matrix, email.\n");
  process.exit(1);
}

console.log(`\nChecking ${ONLY.length || PART ? `${PLAN.filter(Boolean).length} of ${PLAN.length} steps, and the build` : "everything"} — ${LIVE ? "against the deployed site" : "on this machine, no deploy"}`);
console.log("=".repeat(66));

/* ---- the folded preview, folded here (S4-BUNDLE / R16, 13 November 2026) ----
   Three steps render preview/Badger_Supports_Intranet_PREVIEW.html — the search
   judgments, the render gates and the PSG suite's panel check — and the file is not in
   git: it is folded from repo/ by repo/scripts/fold_preview.py. Until now the fold was
   a manual prerequisite (CLAUDE.md, Commands), so a fresh worktree failed those three
   steps for an artifact reason unrelated to the code under test — verification pass 2
   of the overnight audit (R16) measured it: search "did not report a tally", the PSG
   suite 42 passed / 1 failed, one render P0, all three green the moment the file
   existed. Now the check folds it itself when it is missing or older than anything
   under repo/ (the fold's whole input), and if the fold itself fails, the run stops
   here with the command rather than reporting three failures that are not about the
   code. The file stays gitignored (preview/*.html); opening it by hand still wants
   the manual fold in CLAUDE.md. */
const PREVIEW_FILE = path.join(ROOT, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const previewWanted = !ONLY.length || PLAN.some(Boolean) || picked(...SEARCH_STEP) ||
                      picked("render") || args.has("--browser");
if (previewWanted) {
  let why = "";
  if (!fs.existsSync(PREVIEW_FILE)) why = "missing";
  else {
    const foldedAt = fs.statSync(PREVIEW_FILE).mtimeMs;
    const stack = [path.join(ROOT, "repo")];
    while (!why && stack.length) {
      const dir = stack.pop();
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (fs.statSync(p).mtimeMs > foldedAt) { why = "older than the source it folds"; break; }
      }
    }
  }
  if (why) {
    fs.mkdirSync(path.dirname(PREVIEW_FILE), { recursive: true });
    try {
      execFileSync("python3", [path.join(ROOT, "repo", "scripts", "fold_preview.py"),
                               path.join(ROOT, "repo"), PREVIEW_FILE],
                   { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
      console.log(`\nthe folded preview — folded here, because it was ${why}`);
    } catch (e) {
      console.log("\nThe folded preview could not be folded, and steps in this run render it.");
      console.log("Fold it by hand and run this again:\n");
      console.log("    python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html\n");
      const tail = String((e.stdout || "") + (e.stderr || "")).split("\n").filter(Boolean).slice(-5);
      if (tail.length) console.log(tail.map((l) => "        " + l).join("\n") + "\n");
      process.exit(1);
    }
  }
}

/* ---- source checks: no server needed at all ---- */
if (SOURCE_CHECKS.some(([l, f]) => sel(f, l, f))) console.log("\nReading the source");
for (const [label, file] of SOURCE_CHECKS) {
  if (!sel(file, label, file)) { skipped++; continue; }
  const r = run(file);
  const t = tally(r.out);
  /* RIG-DEAD-2, 29 August 2026 — A CHECK THAT CRASHED IS A CHECK THAT FAILED, NOT A CLEAN ONE.
     `r.ok` was computed by run() above and never read. A check that died — a bad import, a
     thrown lift, a syntax error — printed no `FAIL` line and no tally, so `!/FAIL/.test(out)`
     was true and the runner said `ok`. `ops/p2_registry.mjs` had been dead this way for some
     time (it copies netlify/lib/fields.mjs alone into a temp directory, and that file imports
     ./store.mjs), and the 28 August baseline — the audit's and Wave 0's — reported it green.
     Wave 0 then added `p14_cardhref.mjs`, which had the same shape.
     This is the whole class, closed once: a non-zero exit is never clean, whatever was printed.
     Safe for every check in the list — the ones that can fail set their exit code only when
     their own tally is non-zero, which this already reads. */
  /* AND THE OTHER HALF OF THAT CLASS, 4 September 2026. A non-zero exit is one way a check
     dies; the other is that it CATCHES its own throw, files it as a finding and exits 0 with a
     tally, which is what gates/rules.mjs does and what read as `ok` in the audit pass. Both are
     the same fact — the check did not finish — so both come from gates/_crash.mjs. */
  const threw = crashOf(r.out, r.ok ? 0 : 1);
  const crashed = !!threw || (!r.ok && !t);
  /* AND THE THIRD WAY A CHECK DOES NOT RUN, 16 September 2026: it exits 0 and prints NOTHING.
     `threw` is null, `r.ok` is true, `t` is null, and an empty string contains no FAIL — so the
     line below reported it CLEAN with a blank detail. This is the largest group in tier 1 and it
     was the only loop without the test: the gates have it at the `did not run` branch, the suites
     and suite_search demand a tally, and the document checks demand their own line. CLAUDE.md
     states the rule in one sentence — empty stdout means DID NOT RUN, never FOUND NOTHING. */
  const silent = !threw && !t && !r.out.trim();
  const clean = !silent && !threw && r.ok && (t ? t.fail === 0 : !/FAIL/.test(r.out));
  /* A file named in ops/quarantine.json gets the lane's treatment here, where it runs (see
     the register's loading note above): the same QUARANTINE line the suites lane prints,
     never through line(), so its result cannot reach the verdict either way. */
  if (QUARANTINED.has(file)) {
    console.log(`QUARANTINE  ${label}  — ${threw ? `CRASHED — ${threw.why}`
                   : t ? `${t.pass} passed, ${t.fail} failed`
                       : silent ? "did not run — it printed nothing at all"
                       : (clean ? "no failures in its output" : "see output")}${clean ? " (a pass counts toward the register's exit rule)" : " (quarantined — not gating)"}`);
  } else {
  line(clean, label, threw ? `CRASHED — ${threw.why}`
                   : t ? `${t.pass} passed, ${t.fail} failed`
                       : silent ? "it did not run — it printed nothing at all"
                       : (crashed ? "it did not run — see below" : (clean ? "" : "see output")));
  }
  if (crashed) {
    /* The last lines, because a stack trace's cause is at the top and its location at the
       bottom, and the bottom is the part that says which file to open. */
    const tail = r.out.split("\n").filter((l) => l.trim()).slice(-8);
    console.log(tail.map((l) => "        " + l).join("\n"));
  } else if (!clean) {
    console.log(r.out.split("\n").filter((l) => /FAIL/.test(l)).slice(0, 6).map((l) => "        " + l).join("\n"));
  }
}

/* ---- what actually gets published ----
   Q20, 1 August 2026. Every browser gate in this suite renders the folded preview, which is
   the Mock; nothing rendered the published output at all, so a change to the publishing filter
   could ship behind a green verdict line. This runs the real publishing pipeline — the same one
   Netlify runs — and that pipeline carries its own leak audit and refuses to write an output it
   would not want on the CDN. About a second, and it is not a new gate: it is the build, run
   before the verdict rather than after the decision. */
console.log("\nbuild — what the browser would be sent");
console.log("         (ops/build_public.mjs)");
{
  const rBuild = runSync("node", [path.join(HERE, "build_public.mjs")], { stdio: ["ignore", "pipe", "pipe"] }, "build_public.mjs");
  let out = rBuild.out;
  let ok = rBuild.ok;
  if (!/leak audit clean/.test(out)) ok = false;
  BUILT = ok;
  const trimmed = (out.match(/text trimmed ([^\n]+)/) || [, ""])[1];
  line(ok, "the published output, built and audited", ok ? trimmed : "see below");
  if (!ok) console.log(out.split("\n").filter(Boolean).slice(-8).map((l) => "        " + l).join("\n"));
}

/* ---- the private maps still read a stack trace ----
   XSEC-2, 25 Oct 2026. The build no longer publishes a map beside each script; it writes them to release-maps/<version>/,
   outside public/. This proves that folder still does what the published maps did: a position in the minified app.js,
   written the way a browser writes one in a stack trace, resolves through it to the readable line holding the same
   words. Part of the build step above, not a new gate; it runs only when the build did. */
if (BUILT) {
  let ok = false, detail = "";
  try {
    const { resolveTrace } = await import("./publish.mjs");
    /* EXPOSURE FIX 1, 30 November 2026 — index.html names the door now, not the app: the
       published page carries no app.js address at all, because the app is not a published
       file any more. The door loads it at its plain address once a session exists, so the
       plain address is the one a stack trace carries; the release is pinned to the one
       version folder the build just wrote, and the minified bytes are read from the derived
       module the function serves them from. The proof itself is unchanged: a position in
       those bytes must resolve through the private maps to the readable line holding the
       same words. */
    const vDirs = fs.readdirSync(path.join(ROOT, "public", "assets", "v"));
    const at = vDirs.length === 1 ? "assets/js/app.js" : "";
    const { APP_SCRIPTS } = await import("../netlify/lib/builtin-appscripts.mjs");
    const min = at ? String(APP_SCRIPTS["assets/js/app.js"] || "") : "";
    /* "More About Signing In" left the sign-in page with GOOGLE-SIGNIN (30 Oct 2026); the logo's name took its place. */
    const anchor = ["Use password sign-in", "Badger Supports Password"].find((k) => min.split(k).length === 2);
    if (!at) detail = "the build wrote no single version folder to pin the release from";
    else if (!min) detail = "the derived script module carries no app.js entry";
    else if (!anchor) detail = "neither anchor appears once in the minified app.js; name another in ops/check.mjs";
    else {
      const i = min.indexOf(anchor), before = min.slice(0, i);
      const ln = before.split("\n").length, col = i - before.lastIndexOf("\n");
      const r = resolveTrace(path.join(ROOT, "release-maps"), `at x (https://home.badgersupports.org/${at}:${ln}:${col})`, { release: vDirs[0] });
      ok = r.resolved === 1 && r.lines[0].includes(anchor);
      detail = ok ? `app.js ${ln}:${col} -> ${(r.lines[0].match(/->\s+(\S+)/) || [])[1]}` : (r.lines[0] || "nothing resolved");
    }
  } catch (e) { detail = String(e.message || e); }
  line(ok, "a stack trace resolves through the private maps", detail);
}

/* ---- the finder's answers to real student questions ----
   Added 11 August 2026, and it RETIRES the manual bench step rather than sitting on top of it.
   `ops/_bench_search.mjs` printed the finder's answers to thirty-two real student questions and
   a PERSON read them; that is how the "lonely" defect (an overdose-prevention line returned to
   somebody feeling isolated) and the "free tampons" defect were both caught. It only worked on
   the days somebody remembered to run it and had the patience to read thirty-two lines, and it
   asserted nothing — every run printed the same thing whether the search was right or ruined.

   `ops/fixtures/search-judgments.json` is that list with the ANSWERS WRITTEN DOWN: 57 questions,
   the ids that belong in the top three, and which of them were read and overruled. `_bench_search`
   stays as a human-readable tool for looking at a new query — it is no longer a step anybody has
   to remember, because every question it asked is asserted here.

   It drives the folded preview in a real browser and needs no server, so it runs in the default
   set rather than behind --browser. About fifty seconds. */
if (!sel("suite_search.mjs", ...SEARCH_STEP)) skipped++;
else {
  console.log("\nThe finder's answers to real student questions");
  const r = run("suite_search.mjs", { BSI_ROOT: PKG });
  const t = tally(r.out);
  const m = /precision@3 ([\d.]+) · MRR ([\d.]+)/.exec(r.out);
  line(t ? t.fail === 0 : false, SEARCH_STEP[0],
    t ? `${t.pass} passed, ${t.fail} failed${m ? ` — precision@3 ${m[1]}, MRR ${m[2]}` : ""}` : "did not report a tally");
  if (!t || t.fail) console.log(r.out.split("\n").filter((l) => /^ FAIL/.test(l)).slice(0, 10).map((l) => "      " + l).join("\n"));
}

/* ---- the documents ----
   Added 2 August 2026, and it RETIRES nothing because there was nothing to retire: tools/
   docs_budget.py had existed for days, set a 60 KB budget over the files a session reads before
   it writes code, and was invoked from NOWHERE — no hook, no runner, no package script. The
   bootstrap had reached 212 % of its own budget unnoticed. A mechanism is the wiring, not the
   script. THIS is the wiring. */
if (DOCS.some(([l, sc]) => sel(sc, l, sc))) console.log("\nThe documents");
for (const [label, script, ...extra] of DOCS) {
  if (!sel(script, label, script)) { skipped++; continue; }
  const rDoc = runSync("python3", [path.join(PKG, "tools", script), ...extra],
    { cwd: PKG, stdio: ["ignore", "pipe", "pipe"] }, script);
  let out = rDoc.out, ok = rDoc.ok;
  /* stdout is the result. An empty one means the script did not run, never that it found
     nothing — the exact failure that let five gates print "ok — clean" without executing. */
  if (!out.trim()) ok = false;
  /* `|| [, ""]` is the idiom used above for a CAPTURE GROUP at [1]; at [0] that array is a hole,
     so a script whose output matches nothing crashed the whole runner instead of reporting — which
     is exactly the failure mode this block exists to prevent. Found 2 Aug 2026 by running it. */
  /* GATES-22B, fixed 12 November 2026: this took the FIRST line containing any of
     OK/FAIL/P1/budget, which for every one of the three document scripts is a status line,
     not the result — a failing budget run printed `FAIL  the session-start reading budget
     — session-start cost: 9.9 KB of 16 KB budget  OK`, the word OK riding on a failure.
     All three scripts print their verdict last (a tally line, or a closing OK), so the
     verdict is the LAST matching line. */
  const verdictLines = out.match(/^.*(OK|FAIL|P1|budget|nothing to check).*$/gm) || [""];
  const verdict = (verdictLines[verdictLines.length - 1] || "").trim();
  line(ok, label, verdict || (ok ? "" : "did not run"));
  if (!ok) console.log(out.split("\n").filter(Boolean).slice(-8).map((l) => "        " + l).join("\n"));
}

/* ---- the gates, from the package root, under the five headings CHECKS.md names ---- */
for (const [heading, what, all] of GATE_GROUPS) {
  const files = all.filter((g) => sel(`gates/${g}.mjs`, g, heading));
  skipped += all.length - files.length;
  if (!files.length) continue;
  console.log(`\n${heading} — ${what}`);
  console.log(`         (${files.map((f) => `gates/${f}.mjs`).join("  ")})`);
  for (const g of files) {
    const rGate = runSync("node", [path.join(PKG, "gates", `${g}.mjs`)],
      { env: { ...process.env, BSI_ROOT: PKG }, stdio: ["ignore", "pipe", "pipe"] }, `gates/${g}.mjs`);
    let out = rGate.out;
    let code = rGate.code;
    /* A GATE THAT THREW IS NOT A GATE THAT PASSED, and it is not a gate that did not run either.
       4 September 2026, contract rule 9, and this branch is above the two below it because it is
       the one they were both wrong about. A gate that catches its own throw prints a findings
       line — so the did-not-run test below is satisfied — and files the throw at P1, so `p0 ===
       0` is true and `line(true, …)` printed `ok` for a gate that had asserted nothing. That is
       the preflight review's finding 4, in the runner that runs on every change. Three states,
       three sentences: it crashed, it did not run, it ran. */
    const threw = crashOf(out, code);
    if (threw) {
      line(false, g, `CRASHED — ${threw.why}`);
      const filed = out.split("\n").filter((l) => /^[ \t]{0,2}P\d+ \[(?:crashed|crash|threw)\]/.test(l)).slice(0, 2);
      /* A caught throw names itself; an escaped one puts the file to open at the BOTTOM of the
         stack, so the last lines are the half worth printing. */
      const tail = filed.length ? filed : out.split("\n").filter(Boolean).slice(-6);
      console.log(tail.map((l) => "        " + l).join("\n"));
      continue;
    }
    /* A gate that did not run is not a gate that found nothing. Anything without a findings
       tally is reported as a failure under its own name. */
    if (!/\d+ findings|\d+ P1|no findings|uncovered/.test(out)) {
      line(false, g, "the gate did not run — it printed no findings line at all");
      console.log(out.split("\n").filter(Boolean).slice(0, 4).map((l) => "        " + l).join("\n"));
      continue;
    }
    const p0 = (out.match(/^P0 /gm) || []).length;
    /* `coverage.mjs` reports "50 P1 — …" on one summary line rather than one line per finding,
       so the old pattern counted none of them and the gate read "clean" while sitting fifty over
       its baseline. Both shapes now count. */
    const p1 = (out.match(/^P1 |^ *P1 /gm) || []).length
      || Number((out.match(/^(\d+) P1\b/m) || [])[1] || 0);
    /* A DECLARED RATCHET THAT HAS BEEN BREACHED IS NOT A CLEAN GATE. GATES-2. The gate prints
       its own current figure and its own baseline; this reads both and does the subtraction,
       rather than trusting a sentence. Nothing here re-baselines anything — the baseline file
       is not written, and a ratchet may only ever be re-cut deliberately, by a person, with a
       reason (gates/coverage-baseline.json's own note). */
    const now = Number((out.match(/^(\d+) uncovered\b/m) || [])[1] || NaN);
    const base = Number((out.match(/^baseline (\d+)\b/m) || [])[1] || NaN);
    const breached = Number.isFinite(now) && Number.isFinite(base) && now > base;
    /* THE BREACH IS NAMED WHETHER OR NOT THE GATE ALSO FAILED. Found by review, 16 September
       2026: this was `if (p0 === 0 && breached)`, so a gate that was BOTH over its ratchet and
       carrying a P0 printed FAIL and nothing anywhere said the ratchet had moved — `warned`
       stayed 0, so the closing line could not name it either, which is GATES-2 one layer in
       again. The two facts are independent and each gets its own line. The clean-and-breached
       case is unchanged: one WARN and no second line, because `ok` over a breached ratchet is
       the sentence GATES-2 is about. */
    /* THE COVERAGE RATCHET FAILS NOW, 13 November 2026 (proposal C-40, absorbing C-19 — the
       ruling the GATES-2 note at `warnLine` had been waiting on since 16 September 2026). For
       the coverage gate, a breach is a FAIL counted in `failed` like any other failure, and so
       is any P1 beneath the baseline: from the same date the baseline records the strings
       themselves, so a P1 from this gate means copy was ADDED — named by the gate above its
       tally — even where the count stands level (a swap). No other gate prints a baseline, so
       the WARN path below is unchanged for anything that ever declares a ratchet of its own. */
    if (g === "coverage") {
      if (breached) {
        line(false, g, `${now} uncovered, baseline ${base} — RATCHET BREACHED by ${now - base}. ` +
          `Failing since the C-40 ruling of 13 November 2026; before it, this warned and did not block. ` +
          `The baseline may only ever be re-cut deliberately, by a dated ruling — see gates/coverage-baseline.json` +
          (p0 ? `; and ${p0} P0` : ""));
      } else if (p0) {
        line(false, g, `${p0} P0`);
      } else if (p1) {
        line(false, g, `${p1} P1 — uncovered copy added since the baseline was recorded ` +
          `(the gate names each one above its tally; COVERAGE_LIST=1 prints every uncovered string)`);
      } else {
        line(true, g, "clean");
      }
    } else {
      if (breached) {
        warnLine(g, `${now} uncovered, baseline ${base}, RATCHET BREACHED by ${now - base}` +
          ` (not blocking; the baseline may only ever come down — see gates/coverage-baseline.json)`);
      }
      if (p0 || !breached) {
        line(p0 === 0, g, p0 ? `${p0} P0` : (p1 ? `${p1} P1 (not blocking)` : "clean"));
      }
    }
    if (p0) console.log(out.split("\n").filter((l) => l.startsWith("P0")).map((l) => "        " + l).join("\n"));
  }
}

/* ---- the editability report — REPORT ONLY (3 December 2026) ----
   Nicholas's ruling of 3 December 2026: the editability check reports and never
   blocks a publish or a landing; what it reports goes to the next builder with
   immediate effect. So gates/editable.mjs runs here, OUTSIDE the gate loop above —
   nothing in its output is counted in `failed` or `warned`, and this run's verdict
   and exit code are exactly what they would be without it. What it prints is the
   report itself: the findings tally, and every unowned finding named, because a
   report nobody reads is the failure the ruling exists to prevent. A crawl that
   did not run is reported as a crawl that did not run.
   ITS OWN BOUND, TWENTY MINUTES, and the reason is measured rather than guessed:
   the crawl is the slowest child this runner starts — 155 routes and pages at a
   second-plus each before contention — and its first run inside this check was
   killed at the general ten-minute bound (CHILD_TIMEOUT_MS) on a loaded machine
   with its last findings already printed. The bound still exists, and a crawl
   past it is reported as one that did not finish; it is simply sized to the
   child, the way the general bound was sized to its own day’s measurements.
   (7 December 2026: the bound itself moved into ops/step-budgets.json, at the same
   twenty minutes, with every other step's bound — one register, not a constant per
   call site.) */
if (sel("gates/editable.mjs", "editability", "editable")) {
  console.log("\neditability — the report (gates/editable.mjs; report only, never blocking)");
  const r = runSync("node", [path.join(PKG, "gates", "editable.mjs")],
    { env: { ...process.env, BSI_ROOT: PKG }, stdio: ["ignore", "pipe", "pipe"] }, "gates/editable.mjs");
  const m = /(\d+) findings \((\d+) P0, (\d+) P1, (\d+) P2\)/.exec(r.out);
  const named = r.out.split("\n").filter((l) => /^P[01] \[(unowned|harness)\]/.test(l));
  if (!m) {
    console.log("REPORT  editability — the crawl did not report; run `node gates/editable.mjs` by hand to see why. (Report only: not blocking.)");
    console.log(r.out.split("\n").filter(Boolean).slice(-6).map((l) => "        " + l).join("\n"));
  } else {
    console.log(`REPORT  editability — ${m[1]} findings (${m[2]} P0, ${m[3]} P1, ${m[4]} P2); ` +
      `${named.filter((l) => l.includes("[unowned]")).length} unowned finding(s). ` +
      "Report only: this never blocks a publish or a landing (Nicholas's ruling, 3 December 2026); " +
      "what it reports goes to the next builder with immediate effect.");
    named.forEach((l) => console.log("        " + l));
  }
} else skipped++;

/* ---- the backend suites, each on a clean database ---- */
/* FOUR AT ONCE, 20 October 2026 — Nicholas's test reduction Q10e. The suites ran one after
   another, a rig each, and none of them depends on the one before: every rig is a fresh
   in-memory database (netlify/lib/db.mjs), dev.mjs writes no file, and every suite talks only to
   the address in SITE. So up to four rigs run side by side, each on its own port — PORT, PORT+1,
   PORT+2, PORT+3 — and a port something else already holds is left out, and the run says so.
   What they DO share is the disk. A suite whose source writes a file runs on its own, before the
   others start, and that is decided by reading the source rather than by a list kept here, so a
   new suite that writes is held back without anybody remembering to. On the day it was written
   that was p1_functional.mjs, which writes the fixture the rig and most suites read, and
   suite_notice.mjs, whose --calibrate rewrites app.js; this runner never passes --calibrate, but
   reading the source cannot tell that, so it waits too.
   One lane and the old order wherever sharing is unsafe or unasked for: --live, where every suite
   writes to the same deployed site; a run whose publishing build failed, because each rig would
   then build public/ itself, into the same directory; and --lanes=1. The results print in the
   order of SUITES, whichever finished first, through the same report as before, so a run reads
   the same at one lane or four. */
const SUITE_WRITES = new RegExp(
  String.raw`\bfs\w*\.(?:writeFile|appendFile|rename|copyFile|cp|rm|rmdir|unlink|mkdir|mkdtemp|truncate)(?:Sync)?\s*\(` +
  String.raw`|import\s*\{[^}]*\b(?:writeFile|appendFile|rename|copyFile|cp|rm|rmdir|unlink|mkdir|mkdtemp|truncate)(?:Sync)?\b[^}]*\}\s*from\s*["'](?:node:)?fs`);
const writesFiles = (file) => {
  try { return SUITE_WRITES.test(fs.readFileSync(path.join(HERE, file), "utf8")); } catch { return true; }
};
const portFree = (port) => new Promise((resolve) => {
  const s = net.createServer();
  s.once("error", () => resolve(false));
  s.once("listening", () => s.close(() => resolve(true)));
  s.listen(port, "127.0.0.1");
});
const LANES_ARG = flagValue("lanes");
const LANES = Math.max(1, Math.min(8, Math.floor(Number(LANES_ARG == null ? 4 : LANES_ARG)) || 1));
const suiteEnv = (port) => LIVE ? { SITE: LIVE_SITE }
  : { SITE: `http://127.0.0.1:${port}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW };
const report = (label, r) => {
  const t = tally(r.out);
  /* Contract rule 9, 4 September 2026. `t.fail === 0` was the whole verdict, so a suite that
     printed "12 passed, 0 failed" and then died on the way out — a teardown that throws, an
     unhandled rejection after the last assertion — reported green over a run that did not
     finish. The tally is kept and printed; what changes is the word in front of it. */
  const threw = crashOf(r.out, r.ok ? 0 : 1);
  line(!threw && (t ? t.fail === 0 : false), label,
    threw ? `CRASHED — ${threw.why}${t ? ` (it had printed ${t.pass} passed, ${t.fail} failed)` : ""}`
          : t ? `${t.pass} passed, ${t.fail} failed` : "did not report a tally");
  if (threw) console.log(r.out.split("\n").filter(Boolean).slice(-8).map((l) => "      " + l).join("\n"));
  else if (t && t.fail) console.log(r.out.split("\n").filter((l) => /^ FAIL/.test(l)).slice(0, 8).map((l) => "      " + l).join("\n"));
  else if (!t) console.log(r.out.split("\n").slice(-8).map((l) => "      " + l).join("\n"));
};
const TODO_ALL = SUITES.filter(([label, file]) => sel(file, label, file) || (skipped++, false));
/* QUARANTINED itself is loaded much earlier in this file (before the plan), because the
   source loop needs it too — see the note there. Here it only splits the suites. */
const TODO = TODO_ALL.filter(([, f]) => !QUARANTINED.has(f));
const QTODO = TODO_ALL.filter(([, f]) => QUARANTINED.has(f));
/* THE FIRST PORT IS PROBED TOO, 24 October 2026. Only PORT+1 to PORT+3 were, so a dev server left running on 8899 (one
   from 16 October was) made every suite in the first lane die on EADDRINUSE — 21 of them that day, each reading as a
   failure of its own, and none of them a fact about the code. The run now starts its rigs at the first free port at or
   above PORT, and says which. */
if (!LIVE && TODO.length) {
  const asked = PORT;
  while (!(await portFree(PORT)) && PORT < asked + 40) PORT++;
  if (PORT !== asked) console.log(`\n  (port ${asked}${PORT - asked > 1 ? ` to ${PORT - 1}` : ""} is already in use on this machine, so the rigs start at ${PORT})`);
}
const lanePorts = [PORT];
const busyPorts = [];
if (!LIVE && BUILT && TODO.length > 1) {
  for (let i = 1; i < Math.min(LANES, TODO.length); i++) {
    if (await portFree(PORT + i)) lanePorts.push(PORT + i); else busyPorts.push(PORT + i);
  }
}
if (TODO.length) {
  console.log(LIVE ? `\nAgainst the deployed site at ${LIVE_SITE} — every suite below writes to it`
                   : "\nAgainst a fresh local database, one per suite" +
                     (lanePorts.length > 1 ? `, ${lanePorts.length} at once on ports ${lanePorts.join(", ")}` : ""));
  if (busyPorts.length) {
    console.log(`  (port ${busyPorts.join(", ")} is already in use on this machine, so ` +
      `${busyPorts.length === 1 ? "one lane" : `${busyPorts.length} lanes`} fewer)`);
  }
}
if (lanePorts.length === 1) {
  for (const [label, file] of TODO) {
    if (LIVE) report(label, run(file, suiteEnv(PORT)));
    else await withFreshServer(async () => report(label, run(file, suiteEnv(PORT))));
  }
} else {
  const done = new Map(TODO.map(([, file]) => {
    let settle;
    const p = new Promise((r) => { settle = r; });
    return [file, { p, settle }];
  }));
  /* A rig that will not start is that suite's failure, named under its own label, rather than
     an exception that would take three other lanes down with it. */
  const runOne = async (file, port) => {
    let r;
    try { r = await withFreshServer(() => runAsync(file, suiteEnv(port)), port); }
    catch (e) { r = { ok: false, out: String((e && e.message) || e) }; }
    done.get(file).settle(r);
  };
  const lanes = (async () => {
    for (const [, file] of TODO.filter(([, f]) => writesFiles(f))) await runOne(file, PORT);
    const queue = TODO.filter(([, f]) => !writesFiles(f)).map(([, f]) => f);
    await Promise.all(lanePorts.map(async (port) => { while (queue.length) await runOne(queue.shift(), port); }));
  })();
  for (const [label, file] of TODO) report(label, await done.get(file).p);
  await lanes;
}

/* The quarantine lane's own run: one fresh rig per suite, the same tally discipline as
   report() — a crash is a crash, a missing tally is a missing tally — but printed under
   QUARANTINE and never through line(), so it cannot reach the verdict. */
if (QTODO.length) {
  console.log("\nQuarantine lane — registered in ops/quarantine.json; reported here, never gating");
  for (const [label, file] of QTODO) {
    const r = LIVE ? run(file, suiteEnv(PORT)) : await withFreshServer(async () => run(file, suiteEnv(PORT)));
    const t = tally(r.out);
    const threw = crashOf(r.out, r.ok ? 0 : 1);
    console.log(`QUARANTINE  ${label}  — ${threw ? `CRASHED — ${threw.why}` : t ? `${t.pass} passed, ${t.fail} failed` : "did not report a tally"}${!threw && t && t.fail === 0 ? " (a pass counts toward the register's exit rule)" : " (quarantined — not gating)"}`);
    if (t && t.fail) console.log(r.out.split("\n").filter((l) => /^ FAIL/.test(l)).slice(0, 8).map((l) => "      " + l).join("\n"));
  }
}

/* ---- the browser, on request ---- */
if (args.has("--browser")) {
  console.log("\nIn a real browser");
  const doIt = () => {
    const env = LIVE ? { SITE: LIVE_SITE } : { SITE: `http://127.0.0.1:${PORT}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW };
    const r = run("browser_check.mjs", env);
    /* DEMAND EVIDENCE THAT IT RAN, exactly as the backend suites above do. This branch
       used to read `bad.length === 0` off the FAIL lines alone, so a crash — which emits
       none — reported as "clean". It had been doing that since the sign-in button was
       relabelled: the script died on its second instruction and every run since said the
       pages rendered. A check that did not run reads exactly like a check that found
       nothing, and that rule has to apply to the runner too. */
    const t = tally(r.out);
    const bad = r.out.split("\n").filter((l) => /^ FAIL/.test(l));
    /* "DID NOT RUN — it crashed" was two states in one sentence, and it could only be reached
       when there was no tally at all. Contract rule 9, 4 September 2026: a crash is its own
       answer whether or not a tally was printed first. */
    const threw = crashOf(r.out, r.ok ? 0 : 1);
    if (threw) {
      line(false, "the pages render, sign in, and say nothing about unknown actions",
        `CRASHED — ${threw.why}${t ? ` (it had printed ${t.pass} passed, ${t.fail} failed)` : ""}`);
      console.log(r.out.split("\n").filter(Boolean).slice(-6).map((l) => "      " + l).join("\n"));
    } else if (!t) {
      line(false, "the pages render, sign in, and say nothing about unknown actions",
        "DID NOT RUN — no tally in its output");
      console.log(r.out.split("\n").filter(Boolean).slice(-6).map((l) => "      " + l).join("\n"));
    } else {
      line(t.fail === 0, "the pages render, sign in, and say nothing about unknown actions",
        t.fail ? `${t.pass} passed, ${t.fail} failed` : `${t.pass} passed, 0 failed`);
      if (bad.length) console.log(bad.map((l) => "      " + l).join("\n"));
    }
  };
  if (LIVE) doIt(); else await withFreshServer(async () => doIt());

  /* The editing gate drives a real keyboard against a real caret, which is the only way this
     whole class of defect is visible at all. It runs against the FOLDED PREVIEW and its own
     Mock, so it needs no server — and it is deliberately slow (a 130 ms inter-key gap against
     a 60 ms debounce), about four minutes. */
  try {
    const rEdit = runSync("node", [path.join(PKG, "gates", "editing.mjs")],
      { env: { ...process.env, BSI_ROOT: PKG }, stdio: ["ignore", "pipe", "pipe"] }, "gates/editing.mjs");
    let out = rEdit.out, code = rEdit.code;
    const t = tally(out);
    const bad = out.split("\n").filter((l) => /^ FAIL/.test(l));
    /* Contract rule 9, 4 September 2026, and the second half of the same edit. The verdict was
       `bad.length === 0` — the absence of FAIL lines — which a gate that threw also has, and a
       gate with NO verdict line at all reported `ok  … — no verdict line`. Both are the class
       this file already closed for the source checks and had left open here: demand the tally,
       and name a throw as a throw. */
    const threw = crashOf(out, code);
    line(!threw && !!t && bad.length === 0, "typing, links and every way out of edit mode",
      threw ? `CRASHED — ${threw.why}`
            : t ? `${t.pass} passed, ${t.fail} failed` : "DID NOT RUN — no verdict line in its output");
    if (threw || !t) console.log(out.split("\n").filter(Boolean).slice(-6).map((l) => "      " + l).join("\n"));
    else if (bad.length) console.log(bad.map((l) => "      " + l).join("\n"));
  } catch (e) {
    line(false, "typing, links and every way out of edit mode", "the gate did not finish");
  }

  /* GOOGLE-SIGNIN, 30 October 2026. The main sign-in and both doors with Google switched on, at four widths and 200%
     zoom, the logo override by keyboard, every way back from Google and Google switched off ending a session — against
     a stand-in Google and its own rig on 8893 and 8971, so never against LIVE. Same evidence rule as above: a tally or
     it did not run. A pass here is not evidence that a real Google client works. */
  if (!LIVE) {
    const label = "Google sign-in on screen: widths, zoom, the logo, every way back, switched off (stand-in Google)";
    const r = run("browser_google_signin.mjs");
    const t = tally(r.out), threw = crashOf(r.out, r.ok ? 0 : 1);
    line(!threw && !!t && t.fail === 0, label,
      threw ? `CRASHED — ${threw.why}` : t ? `${t.pass} passed, ${t.fail} failed` : "DID NOT RUN — no tally in its output");
    if (threw || !t || t.fail) console.log(r.out.split("\n").filter((l) => /FAIL|stopped/.test(l)).slice(0, 8).map((l) => "      " + l).join("\n"));
  }

  /* BUNDLE-GATE, 13 November 2026. The suites cut the marker blocks (MAILKINDS, MAILTPL,
     VOLCORE, INVITECORE) out of SOURCE, so a fold that drops a block passes them all — which
     is how the published bundle shipped without the MAILKINDS registry and the Email
     Templates and Mail Activity panes threw before painting, live, on a green check. This
     step reads the BUILT output instead: every marker block's top-level names must be
     defined in the build's own pre-minify text, and the two panes must paint in a browser.
     It runs on this run's one build (BUNDLE_GATE_NO_BUILD), against its own rig on 8899. */
  if (!LIVE) {
    const label = "the built bundle carries every marker block, and the Mail Templates and Activity panes paint";
    const r = run("bundle_gate.mjs", { BUNDLE_GATE_NO_BUILD: "1" });
    const t = tally(r.out), threw = crashOf(r.out, r.ok ? 0 : 1);
    line(!threw && !!t && t.fail === 0, label,
      threw ? `CRASHED — ${threw.why}` : t ? `${t.pass} passed, ${t.fail} failed` : "DID NOT RUN — no tally in its output");
    if (threw || !t || t.fail) console.log(r.out.split("\n").filter((l) => /FAIL/.test(l)).slice(0, 8).map((l) => "      " + l).join("\n"));
  }

  /* WCAG 2.1 AA, 28 November 2026 (UW-519, strictest reading — the standard applied to Connect
     without exception). axe-core over the scoped member journeys — sign-in, home, events,
     resources, people, training, hiring — on a fresh rig of this run, at desktop and phone
     widths, plus the keyboard checks ops/a11y.mjs carries (first Tab targets, focus
     visibility, dialog focus) and, from 30 November 2026 (audit §11), its wcag22aa report
     and the error-state, CAPTCHA, game-dialog and exit-survey checks (CON-03…CON-06).
     A tally or it did not run, the same evidence rule as every step above; a serious or
     critical violation fails the run. Standalone as `npm run a11y`, which boots its own rig. */
  if (!LIVE) {
    const label = "accessibility: axe WCAG 2.1 AA over sign-in, home, events, resources, people, training and hiring, plus keyboard checks, the wcag22aa report, and the error-state, CAPTCHA, game and exit-survey checks (CON-03…CON-06)";
    let r = null;
    await withFreshServer(async () => {
      r = run("a11y.mjs", { SITE: `http://127.0.0.1:${PORT}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW });
    });
    const t = tally(r.out), threw = crashOf(r.out, r.ok ? 0 : 1);
    line(!threw && !!t && t.fail === 0, label,
      threw ? `CRASHED — ${threw.why}` : t ? `${t.pass} passed, ${t.fail} failed` : "DID NOT RUN — no tally in its output");
    if (threw || !t || t.fail) console.log(r.out.split("\n").filter((l) => /violations|keyboard|serious/.test(l)).slice(0, 10).map((l) => "      " + l).join("\n"));
  }

  /* THE TABLE GUARD, 6 December 2026. ops/table-guard.mjs walks every registered route on a
     fresh rig of this run at 1280px and again at 800px and measures every rendered data
     table — display: table, header visible at full height, rows table-row, cells
     table-cell — the rendered form, not the source form, because SPILL's Membership lists
     were still <table> in the source on the day they rendered as stacked cards with a
     1px header. Connect's one restack (.opa-sum) lives inside its media query today; this
     is the check that notices if it ever leaves it. REPORT ONLY, under the same ruling as
     the editability report above: a violation is a WARN here, never a FAIL — it is not
     counted in `failed` and cannot change this run's exit code; what it reports goes to
     the next builder. A guard that did not run is reported as one that did not run. */
  if (!LIVE) {
    const label = "table guard: every rendered data table computes to a table, header up, at 1280px and 800px";
    let r = null;
    await withFreshServer(async () => {
      r = run("table-guard.mjs", { SITE: `http://127.0.0.1:${PORT}`, BOOTSTRAP_SECRET: LOCAL_KEY, DEMO_PASSWORD: LOCAL_PW });
    });
    const t = tally(r.out), threw = crashOf(r.out, r.ok ? 0 : 1);
    if (threw || !t) warnLine(label, threw ? `CRASHED — ${threw.why}` : "DID NOT RUN — no tally in its output");
    else if (t.fail) {
      const names = r.out.split("\n").filter((l) => /^TABLE /.test(l)).slice(0, 6).map((l) => l.replace(/^TABLE /, "")).join(" · ");
      warnLine(label, `${t.fail} table problem(s) — ${names}`);
    } else line(true, label, `${t.pass} checks passed over the tables it measured`);
  }
} else {
  /* GATES-13, 16 September 2026. `if (args.has("--browser"))` had NO else branch and printed
     nothing, so the default run of the command CLAUDE.md calls "the only pre-push proof there
     is" omitted two checks in silence. skill-observations/log.md:2414 records six green runs
     relayed as "everything passed" while these two never ran. The two specific defects that
     observation found have been fixed; the silence had not been.
     The lines are shaped like every other line in this report and say where each one DOES run,
     because "skipped" without "and here is where it happens" is half a sentence. */
  console.log("\nIn a real browser — NOT RUN by the default command");
  console.log("  ..   the pages render, sign in, and say nothing about unknown actions" +
    "  — ops/browser_check.mjs, only with --browser. It needs a running rig, so it is not in " +
    "any registered tier; nothing else in this package drives a real signed-in browser session.");
  console.log("  ..   typing, links and every way out of edit mode" +
    "  — gates/editing.mjs, with --browser here and in `node ops/audit.mjs` at tier 2. It is " +
    "the only check that drives a real keyboard against a real caret, and it takes about four " +
    "minutes on purpose (a 130 ms inter-key gap against a 60 ms debounce).");
  console.log("  ..   Google sign-in on screen: widths, zoom, the logo, every way back, switched off" +
    "  — ops/browser_google_signin.mjs, with --browser here, against a stand-in Google on this machine.");
  console.log("  ..   the built bundle carries every marker block, and the Mail Templates and Activity panes paint" +
    "  — ops/bundle_gate.mjs, with --browser here; standalone as `node ops/bundle_gate.mjs`, and its" +
    "    definitions half (`--definitions`) is a required step in the publish runner's preflight.");
  console.log("  ..   accessibility: axe WCAG 2.1 AA over sign-in, home, events, resources, people, training and hiring, plus keyboard checks, the wcag22aa report, and the error-state, CAPTCHA, game and exit-survey checks (CON-03…CON-06)" +
    "  — ops/a11y.mjs, with --browser here; standalone as `npm run a11y`, which boots its own rig.");
  console.log("  ..   every rendered data table computes to a table, header up, at 1280px and 800px" +
    "  — ops/table-guard.mjs, with --browser here (report only: a WARN, never a failure); standalone as `npm run table-guard`, which boots its own rig.");
  console.log("       Re-run as `node ops/check.mjs --browser` before believing anything about " +
    "keyboard input or a real signed-in session.");
}

/* GATES-2. "everything passed" printed over a breached ratchet is the exact sentence this
   finding is about, so the headline itself changes — a WARN eighty lines up is a WARN nobody
   reads. It still does not block: whether tier 1 should refuse to build over a breached
   ratchet is Nicholas's call.
   (13 November 2026: the call was made for the coverage ratchet — it blocks now; see the gate
   loop. This headline still covers any other ratchet that warns.) */
/* AND A NARROWED RUN NEVER SAYS "worth a deploy", 20 October 2026. --only and --routes exist for
   the loop while fixing; the sentence below is what a save and a publish are decided on, and it may
   only be printed over a run that left nothing out. */
const PARTIAL = NARROWED.length
  ? `PARTIAL RUN — ${NARROWED.join("; ")}${skipped ? `; ${skipped} of ${PLAN.length} steps skipped` : ""}. ` +
    "This is the loop while fixing, not evidence for a save or a publish: run `npm run check` with nothing after it before either."
  : "";
console.log("\n" + (failed ? `${failed} check(s) failed — nothing should be deployed`
  : warned ? `nothing failed, but ${warned} check(s) WARNED — a declared ratchet has been breached and is not blocking. Read the WARN line(s) above; re-cutting a baseline is a decision, not a fix.`
           : PARTIAL ? `nothing failed in what ran. ${PARTIAL}`
           : "everything passed — this is worth a deploy"));
if (PARTIAL && (failed || warned)) console.log(PARTIAL);
/* AND A WARNING IS NOT SWALLOWED BY A FAILURE. Found by running this file end to end on
   16 September 2026: the branch above is a chain, so with two failures AND a breached ratchet
   the closing line named only the failures and the WARN was left eighty lines up, which is the
   thing GATES-2 is about, one layer further in. */
if (failed && warned) console.log(`and ${warned} check(s) WARNED — a declared ratchet has been breached and is not blocking. Fixing the ${failed} failure(s) will not clear it.`);
/* C6, 13 November 2026 (proposal C-40). HOW LONG THIS RUN TOOK, BESIDE HOW LONG THE LAST ONE
   TOOK. The gate grew from 27 to 44 suites with no re-baselined expectation of its duration,
   so a slow gate and a normal one looked the same and "the check takes a while" carried no
   number. A full run on this machine records its duration (ops/runlog.mjs) and prints the
   previous full run's beside its own, per shape of run — a --browser run is not compared
   against a plain one. A narrowed run is not a full run and neither reads nor writes; a
   --live run measures a deployed site, not this gate. */
if (!LIVE && !NARROWED.length) {
  const mode = args.has("--browser") ? "browser" : "plain";
  const seconds = Math.round((Date.now() - RUN_T0) / 1000);
  const prev = previousFullRun(mode);
  console.log(prev
    ? `this full run took ${seconds} seconds; the previous full run took ${prev.seconds} seconds (recorded ${prev.recorded}).`
    : `this full run took ${seconds} seconds; no earlier full run is recorded on this machine.`);
  recordFullRun(mode, seconds);
  /* The same run's per-step durations, for the partition's weights and the budget
     register's sizing (7 December 2026). Machine-local scratch like the runlog beside
     it (ops/_step-timings-last.json, gitignored); --write-timings carries them into
     ops/gate-timings.json deliberately, in its own commit. */
  try {
    fs.writeFileSync(path.join(HERE, "_step-timings-last.json"), JSON.stringify({
      recorded: new Date().toISOString().slice(0, 10), mode,
      durations: Object.fromEntries(DURATIONS),
    }, null, 2) + "\n");
  } catch { /* a run that cannot record still reports */ }
}
console.log("");
process.exitCode = failed ? 1 : 0;
