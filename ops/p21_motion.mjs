/* p21_motion.mjs — the spring, the projection, the rubber-band and the tracker, as arithmetic.
   ============================================================================
   Stage 2 of the apple-design port, 12 September 2026 (AD-2). Written in the SAME EDIT as
   repo/assets/js/motion.js, and the runner was run before and after adding it — a check that
   exists and is not listed reads exactly like a check that found nothing, and that has happened
   in this package before.

   IT NEEDS NO BROWSER AND NO DOM. motion.js closes over
   `typeof window !== "undefined" ? window : globalThis` for exactly this reason, so the file can
   be run here as the browser runs it and its four functions asked ordinary questions.

   THE SIXTH CASE IS THE ONE THAT MAKES THE SECOND MEAN ANYTHING. "A spring at damping 1.0 never
   overshoots" is satisfied by a function that returns the target immediately, by one that never
   moves, and by one that is broken in any number of ways. So an underdamped spring is required to
   overshoot in the same run. Without it the no-overshoot assertion is a check that cannot fail,
   which is docs/CHECKS.md's second rule: name the change that would make a check fail before you
   write the check.

   FLOATING POINT IS NAMED, NOT ROUNDED AWAY. `0.998 / (1 - 0.998)` is 498.99999999999955 in IEEE
   754, not 499, because 1 - 0.998 is not exactly 0.002. The projection is asserted to within
   1e-6 and the measured value is printed, rather than the function rounding its own answer —
   rounding a projection would throw away the sub-pixel precision the resting point is chosen
   with.
*/
import { readFileSync, readdirSync } from "fs";
import { dirname, resolve, join } from "path";
import { fileURLToPath } from "url";

const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "repo", "assets", "js", "motion.js");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

/* Run the shipped file the way a browser runs it: a classic script, evaluated for its effect on
   the global namespace. No import, no transform, no copy of the maths in this file. */
let M = null;
try {
  new Function(readFileSync(SRC, "utf8"))();
  M = globalThis.BSI && globalThis.BSI.motion;
} catch (e) {
  check("repo/assets/js/motion.js loads as a classic script", false, String(e && e.message).slice(0, 200));
}

if (!M) {
  check("window.BSI.motion is published", false, "the file ran but published nothing at BSI.motion");
  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(0);
}

check("window.BSI.motion is published with its four functions and the deceleration constant",
  ["spring", "project", "rubberBand", "tracker", "ms"].every(k => typeof M[k] === "function") && M.DECELERATION === 0.998,
  "got: " + Object.keys(M).join(" "));

/* ------------------------------------------------------------------- the momentum projection */
{
  const p = M.project(1000);
  check("projecting 1000 px/s returns 499 px", Math.abs(p - 499) < 1e-6 && Math.round(p) === 499,
    `got ${p}`);
  check("projecting 0 px/s returns 0 px", M.project(0) === 0, `got ${M.project(0)}`);
  check("the projection is linear in velocity and signed",
    Math.abs(M.project(2000) - 2 * 499) < 1e-6 && Math.abs(M.project(-1000) + 499) < 1e-6,
    `2000 -> ${M.project(2000)}, -1000 -> ${M.project(-1000)}`);
  check("a deceleration outside (0,1) projects nothing rather than infinity",
    M.project(1000, 1) === 0 && M.project(1000, 0) === 0,
    `d=1 -> ${M.project(1000, 1)}, d=0 -> ${M.project(1000, 0)}`);
}

/* --------------------------------------------------------- the spring, released from rest */
{
  const bad = [];
  for (const from of [-400, -37, -1, 1, 37, 400]) {
    for (const to of [-120, 0, 250]) {
      for (const response of [0.15, 0.3, 0.4, 0.9]) {
        const s = M.spring({ from, to, velocity: 0, damping: 1, response });
        const d0 = from - to;
        if (d0 === 0) continue;
        for (let t = 0; t <= 4; t += 1 / 240) {
          const d = s.at(t) - to;
          /* Overshoot is the displacement CHANGING SIGN. A tolerance of a thousandth of a pixel
             keeps IEEE 754 noise at the asymptote from reading as a pass through the target. */
          if (Math.sign(d) !== Math.sign(d0) && Math.abs(d) > 1e-3) {
            bad.push(`from ${from} to ${to} response ${response}: at t=${t.toFixed(3)} it was ${s.at(t).toFixed(4)}`);
            break;
          }
        }
      }
    }
  }
  check("a spring at damping 1.0 released from rest never passes its target — 72 combinations",
    bad.length === 0, bad.slice(0, 4).join("\n         "));
}

/* THE CONTROL. Without this the assertion above is a check that cannot fail. */
{
  const s = M.spring({ from: 0, to: 100, velocity: 0, damping: 0.4, response: 0.4 });
  let over = false;
  for (let t = 0; t <= 2; t += 1 / 240) if (s.at(t) > 100.5) { over = true; break; }
  check("THE CONTROL — a spring at damping 0.4 DOES pass its target, so the case above is real",
    over, "an underdamped spring never overshot, so the no-overshoot assertion proves nothing");
}

{
  const s = M.spring({ from: 10, to: 90, velocity: 0, damping: 1, response: 0.3 });
  check("a spring starts where it was released and settles on its target",
    Math.abs(s.at(0) - 10) < 1e-9 && Math.abs(s.at(6) - 90) < 0.01 && !s.settled(0) && s.settled(6),
    `at(0)=${s.at(0)}, at(6)=${s.at(6)}, settled(0)=${s.settled(0)}, settled(6)=${s.settled(6)}`);

  const v = M.spring({ from: 0, to: 0, velocity: 600, damping: 1, response: 0.4 });
  check("a spring carries its release velocity rather than discarding it",
    v.at(1 / 120) > 2, `after one 120Hz frame it had moved ${v.at(1 / 120).toFixed(3)}px`);
}

/* ----------------------------------------------------------------------- the rubber-band */
{
  const D = 400;
  check("rubber-banding returns 0 at the edge", M.rubberBand(0, D) === 0, `got ${M.rubberBand(0, D)}`);
  let mono = true, capped = true, prev = -1;
  for (let x = 0; x <= 4000; x += 5) {
    const y = M.rubberBand(x, D);
    if (y < prev) mono = false;
    if (y >= D) capped = false;
    prev = y;
  }
  check("rubber-banding is monotonic and never reaches the dimension it is given", mono && capped,
    `monotonic ${mono}, capped ${capped}, at 4000px it gave ${M.rubberBand(4000, D).toFixed(3)} of ${D}`);
  check("rubber-banding is symmetrical about the edge",
    Math.abs(M.rubberBand(-250, D) + M.rubberBand(250, D)) < 1e-9,
    `+250 -> ${M.rubberBand(250, D)}, -250 -> ${M.rubberBand(-250, D)}`);
  check("the first pixel past the edge still tracks the finger closely",
    M.rubberBand(1, D) > 0.5, `one pixel of pull moved it ${M.rubberBand(1, D).toFixed(4)}px`);
  check("a dimension of zero rubber-bands nothing rather than dividing by it",
    M.rubberBand(100, 0) === 0, `got ${M.rubberBand(100, 0)}`);
}

/* -------------------------------------------------------------------- the velocity tracker */
{
  const t = M.tracker();
  check("a tracker with no samples reports no velocity", t.velocity() === 0, `got ${t.velocity()}`);
  t.add(0, 0);
  check("a tracker with one sample reports no velocity", t.velocity() === 0, `got ${t.velocity()}`);
  t.add(60, 100);
  check("a tracker reports pixels per second, not pixels per sample",
    Math.abs(t.velocity() - 600) < 1e-9, `60px over 100ms gave ${t.velocity()}`);

  const still = M.tracker();
  still.add(40, 0); still.add(40, 16); still.add(40, 32);
  check("a finger held still reports 0 rather than dividing by zero", still.velocity() === 0,
    `got ${still.velocity()}`);

  const same = M.tracker();
  same.add(0, 5); same.add(9, 5);
  check("two samples at the same instant report 0 rather than Infinity",
    same.velocity() === 0, `got ${same.velocity()}`);

  /* The window is the point: a long slow drag ending in a flick hands off the FLICK. */
  const flick = M.tracker(100);
  for (let i = 0; i <= 20; i++) flick.add(i * 1, i * 50);      /* 1px per 50ms = 20px/s, for a second */
  flick.add(1020, 1050);                                       /* then 1000px in 50ms */
  check("the tracker measures the release, not the whole gesture", flick.velocity() > 5000,
    `a slow drag ending in a flick reported ${Math.round(flick.velocity())}px/s`);
}

/* --------------------------------------------------------------------------- the token read */
{
  check("ms() returns its fallback with no document, rather than 0",
    M.ms("--dur-2", 160) === 160 && M.ms("--nope", 42) === 42,
    `--dur-2 -> ${M.ms("--dur-2", 160)}, --nope -> ${M.ms("--nope", 42)}`);
  check("ms() with no fallback returns 0 rather than NaN", M.ms("--dur-2") === 0, `got ${M.ms("--dur-2")}`);
}

/* -------------------------------------- the one adoption site the ruling names, and only it
   RE-ANCHORED 16 September 2026, GATES-6B. This assertion read "Stage 2 changes no behaviour —
   nothing calls BSI.motion yet" and had been FAILING on every audit pass since Stage 3 shipped
   the call on purpose. Observation 325: a check that demands a removed state is arguing with a
   ruling. It is also the hundred-red-lines problem — twenty-three genuine assertions riding
   behind a red a reader has learned to expect.

   THE RULING IT NOW MEASURES, docs/DECISIONS.md, 12 September 2026: "the quick-slider half of
   Stage 3 is STRUCK; the edit pop-up half is built ... §2, §3, §5, §6 and §9 keep the edit
   pop-up as their only adoption site, and it now carries all of them ... all in
   `components.dialog()`". docs/APPLE-DESIGN-PORT-PLAN-20260908.md's Stage 2 says "Nothing
   depends on it until Stage 3"; Stage 3 arrived, and this is what it arrived as.

   A BICONDITIONAL, because either direction is a real regression and only one of them was ever
   watched. `ui/components.js` MUST call it — if that call goes, the drag, the velocity handoff
   and the momentum projection are gone from the pop-up and every other assertion in this file
   still passes, because they test the module rather than its use. And NOTHING ELSE may call it
   — a second adoption site is either the struck quick-slider half coming back or an adoption
   nobody ruled on, and the strike was recorded precisely "so nobody proposes it again". */
{
  const ADOPTER = "ui/components.js";
  /* THE FILES ARE READ OFF THE DISK, NOT LISTED HERE. Corrected by review 16 September 2026.
     "and nowhere else" was measured over eight hand-written names, and repo/assets/js holds
     fourteen files, so an adoption in config.js, icons.js or key-aliases.js — or in any file
     added after the list was written — was invisible while the line still read `ok Stage 3
     adopted the spring in ui/components.js and nowhere else`. Measured:

       BSI.motion.spring() appended to repo/assets/js/icons.js     ok, 24 passed, 0 failed
       the same in a new repo/assets/js/pages/zprobe.js            ok, 24 passed, 0 failed
       the same in repo/assets/js/editor.js (on the old list)    FAIL, 23 passed, 1 failed

     This is the correction gates/honest.mjs took in the same batch for the same reason — five
     hardcoded action paths against a directory that held six. A directory read cannot forget
     the next file. motion.js is the one exclusion and it is not a judgement: that file is where
     `BSI.motion = {…}` is published, so it names the thing rather than adopting it. */
  const jsRoot = join(ROOT, "repo", "assets", "js");
  const walkJs = (dir, prefix = "") => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walkJs(join(dir, e.name), prefix + e.name + "/")
      : (e.name.endsWith(".js") ? [prefix + e.name] : []));
  const consumers = walkJs(jsRoot).filter((rel) => rel !== "motion.js").sort();
  /* COMMENTS ARE NOT CALLS, and the calibration is what proved it matters. components.js:1048
     carries the sentence "Motion comes from BSI.motion, which Stage 2 wrote and nothing has
     called until now" directly above the call, so a raw text match is satisfied by the PROSE
     ABOUT the call: deleting the call and leaving the comment kept this case green. A check a
     comment can satisfy is a check that cannot see the code.

     THE TEST IS LOCAL, DELIBERATELY. The first version stripped comments with a scanner that
     also tracked quotes, and editor.js's regex literals — `/[^/gi` and its siblings — opened a
     "string" that swallowed 77 KB of the file, so a real call after one of them became
     invisible. A scanner that has to tell a regex literal from a division is a JavaScript
     parser, and this file has no business carrying one. So each MATCH is asked two ordinary
     questions instead: is there an unclosed `/*` before it, and is there a `//` earlier on its
     own line. Both fail toward reporting a call as commented-out, which makes this assertion
     RED rather than quiet. */
  const inComment = (src, at) => {
    const lastOpen = src.lastIndexOf("/*", at), lastClose = src.lastIndexOf("*/", at);
    if (lastOpen > lastClose) return true;
    const lineStart = src.lastIndexOf("\n", at) + 1;
    const slashes = src.slice(lineStart, at).indexOf("//");
    return slashes !== -1;
  };
  const calls = [];
  for (const rel of consumers) {
    let src = "";
    try { src = readFileSync(join(ROOT, "repo", "assets", "js", rel), "utf8"); } catch (e) { continue; }
    for (const m of src.matchAll(/BSI\s*\.\s*motion\b/g)) {
      if (inComment(src, m.index)) continue;
      calls.push(rel); break;
    }
  }
  const adopted = calls.includes(ADOPTER);
  const strays = calls.filter(r => r !== ADOPTER);
  check("Stage 3 adopted the spring in " + ADOPTER + " and nowhere else",
    adopted && strays.length === 0,
    !adopted
      ? ADOPTER + " does not call BSI.motion. Stage 3's edit pop-up is the ONLY adoption site the "
        + "12 September ruling names, and it carries §2, §3, §5, §6 and §9 — the drag, the "
        + "rubber-band, the velocity handoff, the momentum projection and interruptibility. "
        + "Every other case in this file tests the module, not its use, so they all still pass "
        + "with the gesture gone. Called from: " + (calls.join(", ") || "nothing at all")
      : "also called from: " + strays.join(", ") + " — the ruling names one adoption site. A "
        + "second one is either the STRUCK quick-slider half of Stage 3 coming back, or an "
        + "adoption nobody ruled on. Read docs/DECISIONS.md, 12 September 2026, before adding it.");
}

/* ------------------------------------- the defect this check did not have on its first day
   A CLOSING SCRIPT TAG ANYWHERE IN A SHIPPED FILE TRUNCATES IT, COMMENT INCLUDED.
   repo/scripts/fold_preview.py inlines every browser file into one file:// page as an opening
   script tag, the file, and a closing one. The HTML parser ends that block at the FIRST closing
   script tag it meets, so a file carrying one in a comment ships the bytes before it and
   silently discards everything after.

   MEASURED, NOT IMAGINED. motion.js did exactly this on 12 September 2026, the day it was
   written: its own header described the fold's exact-string mechanism and quoted the tag, and
   1,335 of its 10,774 bytes reached the preview. BSI.motion was undefined on the page while
   every sibling loaded, the browser threw "SyntaxError: Invalid or unexpected token", and the
   demo director could no longer sign in — which is how it was found, by a gate measuring
   something else entirely.

   NOTHING CAUGHT IT, AND THAT IS WHY THIS CASE EXISTS. `node --check` passes, because the file
   is valid JavaScript. The fold reports success, because swap() verifies only that the TAG was
   found, never that the result parses. This check passed 23 of 23, because it runs the file in
   node where there is no HTML parser. Three green reports over a file two-thirds missing in the
   browser.

   It walks every file the fold inlines, because the hazard belongs to the fold, not to motion.js. */
{
  const INLINED = ["app.js", "editor.js", "config.js", "icons.js", "key-aliases.js",
    "module-skills.js", "motion.js", "pages/events.js",
    "ui/components.js", "ui/dom.js", "ui/router.js", "ui/shell.js"];
  const CLOSE = "<" + "/script>";
  const broken = [];
  for (const rel of INLINED) {
    let src = "";
    try { src = readFileSync(join(ROOT, "repo", "assets", "js", rel), "utf8"); } catch (e) { continue; }
    const n = src.split(CLOSE).length - 1;
    if (n) broken.push(rel + " carries " + n + " of them");
  }
  check("no shipped browser file carries a closing script tag, which would truncate it in the fold",
    broken.length === 0, broken.join("\n         "));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
