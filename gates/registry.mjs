/* gates/registry.mjs — every check this package owns, in one list.
   =============================================================================
   TO ADD A CHECK: write the file and add one row here. Nothing else. No second runner, no
   new command, no new document. That is the whole mechanism, and it is the mechanism because
   the alternative has already cost this build twice — `node a.mjs b.mjs c.mjs` runs only the
   first file, and ops/check.mjs once resolved its gate directory one level too high. Both
   times a check that never executed read exactly like a check that found nothing.

   WHO READS THIS
     ops/check.mjs   runs tier 1 — the seven that run on every change
     ops/audit.mjs   runs tier 2 — everything else, in one pass, grouped by dimension

   THE FIELDS
     id           what the runner calls it, and what a finding is reported under
     file         relative to the package root
     dir          "gates" or "ops"
     dimension    contract · content · safety · layout · a11y · behaviour · honesty
     browser      true if a Playwright run happens under this check — whether it imports
                  playwright itself or SPAWNS a gate that does. Browser checks run serially;
                  two Playwright runs against one mutable root tear each other's preview down.
                  CORRECTED 3 September 2026 (TEST-003). It had been read as "imports
                  playwright", so six calibrations that spawn a browser gate several times over
                  were filed as source checks: they ran six at a time in the parallel lane, on
                  one mutable tree, each patching a source file and refolding the preview under
                  the others. Measured on the batch-3 tip — repo/assets/js/app.js came back
                  carrying breaks from TWO calibrations at once, so one of them had captured the
                  other's break as its "pristine" copy. The same misfiling gave them the source
                  timeout of six minutes, and cal_editable, cal_integrity, cal_roundtrip and
                  cal_rules were all SIGKILLed at it, on every pass, having proved nothing.
                  The field's meaning has not changed; what it is for is serialising Playwright
                  against one tree, and that is as true through a child process as in-process.
     calibration  the file that breaks this check on purpose and confirms it notices, or null.
                  A check nobody has broken on purpose is a check nobody has tested.
     tier         1 = every change · 2 = the audit pass
     broken       false, or the reason it cannot run.
     timeoutMs    optional. What ops/audit.mjs kills this check at, when neither the source
                  ceiling (six minutes) nor the browser one (twenty) fits. Added 3 September
                  2026 with TEST-003; a row that sets it says why, with the measurement.
     writes       optional. The TRACKED FILES this check rewrites while it runs, package-root
                  relative. ops/audit.mjs never runs two checks at the same time whose `writes`
                  sets overlap, and it snapshots every named file before the pass and puts back
                  anything left changed at the end.
                  ADDED 16 September 2026 (GATES-0). `browser: true` was doing this job for the
                  calibrations that spawn a browser gate — serialising them against one mutable
                  tree — and six genuine SOURCE calibrations, correctly filed, collided with each
                  other in the parallel lane the 3 September fix did not touch. All six rewrite
                  repo/assets/js/app.js. Two faces, both reproduced: `cal_levelparity` gave
                  OPPOSITE VERDICTS from the same tree depending on whether it ran alone or
                  beside the other five; and a complete, un-killed pass left app.js and the
                  folded preview permanently broken with no `.calbak` marker, because each
                  calibration takes `const original = readFileSync(...)` at module load and a
                  calibration started while the file is broken captures the break as its
                  "pristine" copy and writes it back as the restore.
                  A row that touches a tracked file and does not declare it here is a row that
                  can lose that race. Declare conservatively: over-declaring costs a little
                  parallelism, under-declaring costs a verdict.

   THE `probe` DIMENSION WAS RETIRED ON 18 AUGUST 2026, AND WITH IT 101 ROWS.
   Not on taste — on measurement. Twenty-four rows were sampled by running them through
   ops/audit.mjs one at a time. SIXTEEN reported DID NOT RUN and the other eight produced no
   report line at all. NONE came back clean. The control run in the same container in the same
   hour: six of the seven tier-1 gates clean, including the browser gate `render`, so the
   environment was not the cause. Opening one of them — `_probe_wave1` — showed why: it asserts
   a string at `repo/modules/registry.json:15` that now reads `undefined`, because the round it
   was written for shipped and the data moved on.
   That is what a one-off probe becomes. It is written to prove one change landed, it proves it
   once, and from then on it either fails against a screen that has legitimately changed or
   stops reporting at all. A hundred and one rows of that is not coverage; it is a report nobody
   can read, in which a real failure is one line among a hundred that were already red.
   Every one of them is in git history at 38ee886 if a specific mechanism ever needs re-probing.

   TWO OF THEM WERE LOAD-BEARING and are still here under names that say so:
   `ops/suite_areaimport.mjs` and `ops/suite_search.mjs` are run by ops/check.mjs. They were
   called `_probe_*` and were nearly swept up with the rest — the rename is the fix, so the next
   sweep cannot make the same mistake.

   ALSO RETIRED, each for a stated reason:
     verify_v8   164 KB, the largest check file, dies on an uncaught exception before its first
                 assertion and prints nothing. Registered, never run by any runner.
     states      every finding it can produce, integrity.mjs already produces.
     spacing     spacing rhythm is a design detail, not user-visible breakage.
     titlecase   label casing is style. A retired word is not a broken site.
     vocab       same, and it was already demoted out of tier 1 for the same reason.
     routelist   a lister, not a check.
   Their calibrations went with them, because a calibration for a check that no longer exists is
   the purest form of the thing this file is against.

   TIER 1 WAS EXACTLY SEVEN, set 2026-08-14 on Nicholas's ruling that they be "the minimum
   necessary to get the site working as it is expected for the user experience": parity,
   portready, coverage, placeholders, drift, inplace, render.

   IT IS EIGHT FROM 2026-08-22, and only because he moved it himself. Asked whether the security
   issues were all fixed, the honest answer was that nothing here looks for them: `safety` held
   one check, portready, whose scope is a real address or a credential reaching repo/. He chose
   "real security checks that run with everything else, every time, so a new hole gets caught the
   day it appears rather than the day someone looks" — which is tier 1 by definition, and the
   same instruction he gave on 14 August when ops/audit.mjs was written ("I will also be adding
   to that shortly through some security analysis and other fail-safe measures"). `security` is
   a source check with no database, no browser and no network, so the tier-1 run does not get
   slower in any way a person notices. It retires nothing, and that is stated rather than
   dressed up: the seven-check ceiling was the thing it cost.
*/

export const DIMENSIONS = {
  contract:  "the client and the server agreeing about an action, its shape, its tier, its address",
  content:   "a rendered string with no copy key, a placeholder in one half only, a second weaker editor, a duplicate key",
  safety:    "a real address or credential reaching repo/, and the ten sign-in, session, password, deletion and log-integrity invariants",
  layout:    "what is actually drawn — does it paint, is it the right size, is it on the screen",
  a11y:      "WCAG and the judgement checks no automated tool covers",
  behaviour: "drive it the way a person drives it, reload, and assert the result survived",
  honesty:   "the checks that audit the checks — calibrations, and honest.mjs itself",
};

export const CHECKS = [
  { id: "parity",            file: "gates/parity.mjs",             dir: "gates",   dimension: "contract",    browser: false,   calibration: "cal_parity.mjs",    tier: 1, broken: false },
  { id: "drift",             file: "gates/drift.mjs",              dir: "gates",   dimension: "contract",    browser: false,   calibration: "cal_drift.mjs",     tier: 1, broken: false },
  { id: "coverage",          file: "gates/coverage.mjs",           dir: "gates",   dimension: "content",     browser: false,   calibration: "cal_coverage.mjs",  tier: 1, broken: false },
  { id: "placeholders",      file: "gates/placeholders.mjs",       dir: "gates",   dimension: "content",     browser: false,   calibration: "cal_placeholders.mjs", tier: 1, broken: false },
  { id: "inplace",           file: "gates/inplace.mjs",            dir: "gates",   dimension: "content",     browser: false,   calibration: "cal_inplace.mjs",   tier: 1, broken: false },
  { id: "portready",         file: "gates/portready.mjs",          dir: "gates",   dimension: "safety",      browser: false,   calibration: "cal_portready.mjs", tier: 1, broken: false },
  { id: "security",          file: "gates/security.mjs",           dir: "gates",   dimension: "safety",      browser: false,   calibration: "cal_security.mjs",  tier: 1, broken: false },
  { id: "render",            file: "gates/render.mjs",             dir: "gates",   dimension: "layout",      browser: true,    calibration: "cal_render.mjs",    tier: 1, broken: false },
  { id: "route_manifest",    file: "gates/route_manifest.mjs",     dir: "gates",   dimension: "contract",    browser: false,   calibration: "cal_route_manifest.mjs", tier: 1, broken: false },
  /* 30 November 2026, and the correction turned into a check, in the project's own rule.
     Thirty-eight shipped pictures pointed at Google Drive URLs that had stopped answering
     as images — the home hero, five directorate photos, the whole gallery, the compliance
     track's hero and module photos, seventeen pictures in the style guide — and the
     photo() fallback could not save any of them because the shipped value is the floor
     it falls back to. shipped-images walks every shipped module and fails on a Drive
     picture URL. Tier 2 rather than tier 1: tier 1 is a closed set on Nicholas's ruling,
     and this is a source check with no browser, so it costs the run nothing it notices. */
  { id: "shipped-images",    file: "gates/shipped-images.mjs",     dir: "gates",   dimension: "content",     browser: false,   calibration: "cal_shipped-images.mjs", tier: 2, broken: false },
  /* 1 December 2026, the other half of the same correction. shipped-images asks whether a
     shipped picture is a Drive URL; it cannot ask whether a bundled file is the RIGHT
     picture, and on 30 November 2026 that is the question that mattered: the broken-images
     fix repointed 38 dead Drive URLs at bundled files whose names matched the slots and
     whose photographs did not, every check passed, and the wrong photographs published.
     image-provenance keeps the record that makes the question checkable —
     gates/image-provenance.json names every bundled image with its hash and its source —
     and fails when a picture's bytes change without its entry changing in the same commit,
     or when a shipped default points at an image with no entry. Tier 2, with
     shipped-images: a source check with no browser. */
  { id: "image-provenance",  file: "gates/image-provenance.mjs",   dir: "gates",   dimension: "content",     browser: false,   calibration: "cal_image-provenance.mjs", tier: 2, broken: false },
  /* THE OTHER HALF OF CON-01, AND CON-02 — 30 November 2026. photo-fallback runs the real
     photo() three ways and fails if a remote picture's fallback is the picture itself;
     link-names runs the real dpPhotoStrip() against the real registry and fails if a
     strip link's name is missing or is not the registry's own caption. Tier 2, with
     shipped-images: tier 1 is a closed set on Nicholas's ruling. */
  { id: "photo-fallback",    file: "gates/photo-fallback.mjs",     dir: "gates",   dimension: "a11y",        browser: false,   calibration: "cal_photo-fallback.mjs", tier: 2, broken: false },
  { id: "link-names",        file: "gates/link-names.mjs",         dir: "gates",   dimension: "a11y",        browser: false,   calibration: "cal_link-names.mjs", tier: 2, broken: false },
  { id: "motion_tokens",     file: "gates/motion_tokens.mjs",      dir: "gates",   dimension: "layout",      browser: false,   calibration: "cal_motion_tokens.mjs", tier: 2, broken: false },
  { id: "ctl_border",        file: "gates/ctl-border.mjs",         dir: "gates",   dimension: "a11y",        browser: false,   calibration: null,                tier: 2, broken: false },
  /* TIER 2, AND FOR motion_tokens's REASON RATHER THAN AN EASIER ONE. A press that stopped
     responding is a regression a member would feel, but nothing is BROKEN — no screen fails to
     paint and no control stops working — which is docs/CHECKS.md's line between the two tiers.
     It is also a browser pass of about seventy seconds against a tier 1 that already runs for
     fourteen minutes, and tier 1 is not one row: ops/check.mjs:277-283 holds a hardcoded
     GATE_GROUPS array and never reads this file for that list, so a tier-1 row here would be
     listed by `node ops/audit.mjs --list` and executed by nothing. */
  { id: "press",             file: "gates/press.mjs",              dir: "gates",   dimension: "layout",      browser: true,    calibration: "cal_press.mjs",     tier: 2, broken: false },
  /* Stage 4's check (AD-4). A RATCHET rather than a pass/fail, and the number is why: on the
     day it was written it found 1,144 elements under the floor their role is entitled to, every
     one pre-existing and most of them the two tokens tokens.css itself marks LEGACY. Eleven
     hundred P0 on a first run is the hundred-red-lines problem this package has already paid
     for once, so the debt is recorded by band and an INCREASE is the P0.
     timeoutMs: the full walk is 66 routes at four widths. Measured at about twelve minutes on
     this machine, inside the twenty-minute browser ceiling but not by much. */
  { id: "type_floor",        file: "gates/type_floor.mjs",         dir: "gates",   dimension: "layout",      browser: true,    calibration: "cal_type_floor.mjs", tier: 2, broken: false, timeoutMs: 1200000 },
  /* Stage 5's check (AD-5). a11y rather than layout: it is the only thing in the package that
     renders a page with an accessibility preference forced on, and prefers-reduced-transparency
     cannot be emulated by Playwright at all — it goes through a raw CDP call, which is exactly
     the kind of single point of failure that needs a calibration behind it. */
  { id: "prefs",             file: "gates/prefs.mjs",              dir: "gates",   dimension: "a11y",        browser: true,    calibration: "cal_prefs.mjs",     tier: 2, broken: false },
  /* Stage 6's check (AD-6), and the only gate here that measures RENDERED PIXELS. The stage's
     claim — "content scrolls visibly under them" — cannot be made by a computed style: an opaque
     bar and a translucent one both report a background-color, and only one lets the page through.
     It screenshots the band, hands the PNG back to the page as a data: URL for the browser to
     decode into a canvas, and compares. No PNG library is added to do it. */
  /* Stage 3's check (AD-3), and the only gate here that drives a GESTURE. It builds a dialog
     with the real BSI.components.dialog() on the running page, opens it from a real element and
     drags it with page.mouse — a synthesised PointerEvent produces no pointer capture and none
     of the coalesced moves a velocity tracker reads, so it would pass against handlers that
     never ran. The quick-slider half of Stage 3 was struck on 12 September 2026, so this is
     where §2, §3, §5, §6 and §9 are proved. */
  { id: "popup",             file: "gates/popup.mjs",              dir: "gates",   dimension: "behaviour",   browser: true,    calibration: "cal_popup.mjs",     tier: 2, broken: false },
  { id: "integrity",         file: "gates/integrity.mjs",          dir: "gates",   dimension: "contract",    browser: true,    calibration: "cal_integrity.mjs", tier: 2, broken: false },
  { id: "editable",          file: "gates/editable.mjs",           dir: "gates",   dimension: "content",     browser: true,    calibration: "cal_editable.mjs",  tier: 2, broken: false },
  { id: "rules",             file: "gates/rules.mjs",              dir: "gates",   dimension: "content",     browser: true,    calibration: "cal_rules.mjs",     tier: 2, broken: false },
  { id: "quiz",              file: "gates/quiz.mjs",               dir: "gates",   dimension: "content",     browser: true,    calibration: "cal_quiz.mjs",      tier: 2, broken: false },
  { id: "roundtrip",         file: "gates/roundtrip.mjs",          dir: "gates",   dimension: "behaviour",   browser: true,    calibration: "cal_roundtrip.mjs", tier: 2, broken: false },
  { id: "editing",           file: "gates/editing.mjs",            dir: "gates",   dimension: "behaviour",   browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "p9_importtidy",     file: "ops/p9_importtidy.mjs",        dir: "ops",     dimension: "behaviour",   browser: false,   calibration: null,                tier: 2, broken: false, server: true },
  /* Stage 2's check (AD-2), 12 September 2026. Registered rather than added to ops/check.mjs's
     SOURCE_CHECKS: tier 1 is Nicholas's ceiling and a spring that drifted is not a member-visible
     break, and a file in SOURCE_CHECKS is absent from this list, which gates/honest.mjs H1a
     reports — thirty such findings stand today and this does not add a thirty-first. */
  { id: "p21_motion",        file: "ops/p21_motion.mjs",           dir: "ops",     dimension: "layout",      browser: false,   calibration: "gates/cal_p21_motion.mjs", tier: 2, broken: false },
  /* GATES-6B, 16 September 2026. p21_motion demanded a state Stage 3 deliberately left behind
     and had been a permanent red on every audit pass since 12 September; the assertion is now a
     biconditional about the one adoption site docs/DECISIONS.md names, and this proves it in
     three directions. It rewrites two tracked files, so it declares them. */
  { id: "cal_p21_motion",    file: "gates/cal_p21_motion.mjs",    dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/ui/components.js", "repo/assets/js/editor.js", "repo/assets/js/icons.js"] },
  /* Who is a Volunteer, asked of both halves AND of the member directory's own classifier,
     which nobody knew was one until 12 September 2026. `contract` because it is a parity check
     first: the two levelOf() implementations are a declared mirror that nothing ran. */
  { id: "p22_levelparity",   file: "ops/p22_levelparity.mjs",     dir: "ops",     dimension: "contract",    browser: false,   calibration: "gates/cal_levelparity.mjs", tier: 1, broken: false },
  { id: "cal_levelparity",   file: "gates/cal_levelparity.mjs",   dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js", "netlify/actions/training.mjs"] },
  /* ARCH-L31, 3 September 2026, in the SAME EDIT as the file. Every other check in this
     package runs against the taxonomy the CODE ships as a default; the live site holds a
     different one, and on 25 August 2026 that difference emptied the SPILL page's training
     list on a site with five sessions in the diary. This seeds a live-shaped taxonomy
     through the real super-admin action and drives that path.
     TIER 2, AND SAID PLAINLY: it currently reports one failure, which is a defect in
     netlify/actions/events.mjs that this lane is not allowed to touch (the SPILL mark is
     computed one line before the team it reads is assigned). A suite whose finding belongs
     to somebody else belongs where a red is a report rather than a deploy block. It needs a
     server, so it declares `server: true` and ops/audit.mjs starts the local rig for it. */
  { id: "suite_taxonomy",    file: "ops/suite_taxonomy.mjs",       dir: "ops",     dimension: "contract",    browser: false,   calibration: null,                tier: 2, broken: false, server: true },
  { id: "ux3",               file: "gates/ux3.mjs",                dir: "gates",   dimension: "a11y",        browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "skeleton",          file: "gates/skeleton.mjs",           dir: "gates",   dimension: "layout",      browser: true,    calibration: "cal_skeleton.mjs",  tier: 2, broken: false },
  { id: "norevert",          file: "gates/norevert.mjs",           dir: "gates",   dimension: "honesty",     browser: false,   calibration: "cal_norevert.mjs",  tier: 2, broken: false },
  { id: "honest",            file: "gates/honest.mjs",             dir: "gates",   dimension: "honesty",     browser: false,   calibration: "cal_honest.mjs",    tier: 2, broken: false },
  { id: "cal_coverage",      file: "gates/cal_coverage.mjs",       dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js"] },
  /* THE ONE CALIBRATION THAT IS ABOUT EVERY OTHER ROW. 4 September 2026, contract rule 9 and the
     preflight review's finding 4: a check that threw was classified `ok`, so a gate reported
     green having walked nothing. That was never a defect in the gate it was found on — it was
     ops/audit.mjs's classify(), which every row here is reported through, so one bug covered all
     of them. This puts a stand-in in the place of EVERY registered file in turn, in a temporary
     package root, and requires the real runner to report the right verdict under that row's own
     name: green when the stand-in is healthy, red when it crashes. Source, not browser — it
     spawns no Playwright and touches no tracked file, so it leaves nothing behind if it is
     killed. */
  { id: "cal_crash",         file: "gates/cal_crash.mjs",          dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false },
  { id: "cal_drift",         file: "gates/cal_drift.mjs",          dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/modules/link-registry.json", "repo/modules/jobaids.json", "repo/modules/compliance.json", "repo/modules/contacts.json", "repo/modules/registry.json", "ops/commit_scope.mjs"] },
  { id: "cal_editable",      file: "gates/cal_editable.mjs",       dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_honest",        file: "gates/cal_honest.mjs",         dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_inplace",       file: "gates/cal_inplace.mjs",        dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js", "repo/assets/js/pages/events.js"] },
  { id: "cal_integrity",     file: "gates/cal_integrity.mjs",      dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_motion_tokens", file: "gates/cal_motion_tokens.mjs",  dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/css/components.css"] },
  { id: "cal_norevert",      file: "gates/cal_norevert.mjs",       dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false },
  { id: "cal_parity",        file: "gates/cal_parity.mjs",         dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js", "netlify/actions/content.mjs"] },
  { id: "cal_placeholders",  file: "gates/cal_placeholders.mjs",   dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js"] },
  { id: "cal_portready",     file: "gates/cal_portready.mjs",      dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/README.md", "repo/assets/js/config.js", "netlify/actions/content.mjs"] },
  /* browser: true because it SPAWNS one, five times over — the field's meaning corrected on
     3 September 2026 (TEST-003). Filed as a source check it would take the six-minute ceiling,
     be SIGKILLed on every pass, and read as DID NOT RUN having proved nothing. */
  { id: "cal_press",         file: "gates/cal_press.mjs",          dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  /* Both spawn a browser gate several times over, so browser: true — the field's meaning as
     corrected on 3 September 2026 (TEST-003). cal_type_floor runs its gate over three routes at
     one width in rebaseline mode; the full walk four times would be most of an hour. */
  { id: "cal_type_floor",    file: "gates/cal_type_floor.mjs",     dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_prefs",         file: "gates/cal_prefs.mjs",          dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_popup",         file: "gates/cal_popup.mjs",          dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_security",      file: "gates/cal_security.mjs",       dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false },
  { id: "cal_shipped-images", file: "gates/cal_shipped-images.mjs", dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/modules/registry.json", "repo/modules/style-guide.json"] },
  { id: "cal_image-provenance", file: "gates/cal_image-provenance.mjs", dir: "gates", dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["gates/image-provenance.json"] },
  { id: "cal_photo-fallback", file: "gates/cal_photo-fallback.mjs", dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js"] },
  { id: "cal_link-names",    file: "gates/cal_link-names.mjs",     dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["repo/assets/js/app.js"] },
  { id: "cal_quiz",          file: "gates/cal_quiz.mjs",           dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  { id: "cal_render",        file: "gates/cal_render.mjs",         dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
  /* MEASURED, NOT PICKED. This calibration runs gates/roundtrip.mjs once per case, refolding the
     10 MB preview either side of each break. Measured 14 September 2026: fourteen running cases took
     23 minutes and seventeen took 29, about 100 s a running case with both folds, and twenty-six took 44 once
     continuity-label-edit was added, about 102 s. Thirty-four cases, three of which SKIP at once, is about
     53 minutes, which the twenty-minute browser ceiling would kill part-way; seventy leaves about
     seventeen. It was seven cases and a quarter of an hour until that date.
     `timeoutMs` says so here rather than in the runner, because it is a fact about this check. */
  { id: "cal_roundtrip",     file: "gates/cal_roundtrip.mjs",      dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false, timeoutMs: 70 * 60 * 1000 },
  { id: "cal_route_manifest", file: "gates/cal_route_manifest.mjs", dir: "gates",   dimension: "honesty",     browser: false,   calibration: null,                tier: 2, broken: false, writes: ["gates/routes.json", "repo/assets/js/app.js"] },
  /* MEASURED, NOT PICKED, 10 October 2026 (Batch 40). This calibration runs gates/rules.mjs
     sixteen times: a baseline, once for each of fourteen cases, and once more on the restored
     tree, and rules.mjs refolds the preview each time. On the laptop the sixteen took 32
     minutes, about 118 s a run, so the twenty-minute browser ceiling would kill it part-way
     and the pass would report DID NOT RUN where there is a result to read. Sixty minutes
     leaves room for about 14 more cases. */
  { id: "cal_rules",         file: "gates/cal_rules.mjs",          dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false, timeoutMs: 60 * 60 * 1000 },
  { id: "cal_skeleton",      file: "gates/cal_skeleton.mjs",       dir: "gates",   dimension: "honesty",     browser: true,    calibration: null,                tier: 2, broken: false },
];

export default CHECKS;
