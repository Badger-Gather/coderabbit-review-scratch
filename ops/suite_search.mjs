/* suite_search.mjs — the written judgment list, asserted automatically.
 *
 *   node ops/suite_search.mjs                 run every judgment, print a line each, summarise
 *   DUMP=1 Q="food pantry" node ops/…          print what the build returns, as JSON, for new rows
 *   ONLY=food node ops/suite_search.mjs       run the judgments whose query contains "food"
 *
 * WHY THIS EXISTS. `ops/_bench_search.mjs` printed the finder's answers to a fixed list of real
 * student questions and a person read them. That is how the "lonely" defect and the "free
 * tampons" defect were both found — by writing the query down and reading the answer — and it
 * only worked on the days somebody remembered to run it and had the patience to read thirty-two
 * lines. This file is the same list with the answers WRITTEN DOWN, so the reading happens once
 * and the machine does it every time afterwards.
 *
 * IT ABSORBS THE BENCH. `_bench_search.mjs` stays as a human-readable tool for looking at a new
 * query, but it is no longer a step anybody has to remember: every question it asked is in
 * `ops/fixtures/search-judgments.json` and asserted here, inside `node ops/check.mjs`.
 *
 * WHAT A JUDGMENT IS. A query, and the resource ids that should be in the top three. Nothing
 * about scores, nothing about ordering below three — those change whenever a weight changes and
 * an assertion that breaks on every tune is an assertion people delete. `source: "current"` marks
 * a row where the build's own answer was read and accepted; `source: "corrected"` marks one where
 * it was read and overruled. A list that only records today's output asserts nothing at all.
 *
 * `expected_fail` rows are the TARGET, not the baseline. They do not fail the run while they are
 * still wrong — and they DO fail it the moment they start being right, because a target that
 * silently becomes a baseline has stopped being either.
 */
import { chromium } from "playwright";
import { readFileSync, existsSync } from "fs";
import { join } from "path";

const ROOT = process.env.BSI_ROOT || process.cwd();
const FIX = join(ROOT, "ops/fixtures/search-judgments.json");
const PREVIEW = join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html");
const DUMP = !!process.env.DUMP;
const ONLY = process.env.ONLY || "";

/* THE TOP THREE IS THE TOP THREE A STUDENT READS, and that is the OPEN list — the direct
   children of #find-list. `data-res` carries the id on every card, so this reads the rendered
   ranking rather than a second copy of the ranking rule; that is the whole reason it is driven
   through the real page instead of by importing the scorer.

   WHY THE BADGER SUPPORTS GROUP IS NOT COUNTED, and it is a judgment worth stating: those seven
   resources are pinned above relevance by the owner's 1 August ruling and then drawn inside a
   CLOSED disclosure, so on screen they are one collapsed line, not three cards. Counting them
   as the top three would make this list an assertion about the pin — "help with my resume"
   would be expected to answer Badger Supports Wellness Workshops — instead of an assertion
   about the search. `_bench_search.mjs` reads them because it reads the DOM flat; that is the
   one place the two tools differ and it is why this one is the assertion. */
const READ = () => ({
  ids: [...document.querySelectorAll("#find-list > [data-res]")].map((e) => e.getAttribute("data-res")),
  names: [...document.querySelectorAll("#find-list > [data-res] .rs-name")].map((e) => e.textContent.trim()),
  ours: [...document.querySelectorAll("#find-list .rs-sublist [data-res]")].map((e) => e.getAttribute("data-res")),
  count: (document.getElementById("find-count") || {}).textContent || "",
  /* The one line that says a rung below the exact query answered. Absent when rung 1 answered. */
  relax: (document.querySelector("#find-relax") || {}).textContent || "",
  /* The last rung: the need categories, offered as a way onward rather than a blank page. */
  cats: document.querySelectorAll("#find-cats [data-need]").length,
  none: (document.getElementById("find-more") || {}).textContent || "",
});

let judgments = [];
if (!DUMP) {
  if (!existsSync(FIX)) { console.log("FAIL  the judgment list is missing: ops/fixtures/search-judgments.json"); process.exit(1); }
  judgments = JSON.parse(readFileSync(FIX, "utf8")).judgments;
  if (ONLY) judgments = judgments.filter((j) => j.q.includes(ONLY));
} else {
  judgments = (process.env.Q || "food pantry").split("\n").map((s) => s.trim()).filter(Boolean)
    .map((q) => ({ q, expect: [] }));
}

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it — same three lines every other browser gate carries.
   This file hardcoded a Linux path and read PW_CHROME, an env var nothing else here uses,
   so on a Mac it could never launch and `node ops/check.mjs` always ended "nothing should
   be deployed". Found 17 August 2026, fixed 20 August. */
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: CHROMIUM });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
await page.goto("file://" + PREVIEW, { waitUntil: "load", timeout: 90000 });
await page.waitForSelector("#in-user", { timeout: 30000 });
await page.fill("#in-user", "robinalva@wisc.edu");
/* The staged flow (the sign-in restyle, merged in pass 3): Continue advances the email
   stage on its own, and only then is the password field visible to fill. */
await page.click("#btn-signin");
await page.waitForSelector("#in-pass", { state: "visible", timeout: 20000 });
await page.fill("#in-pass", "654321");
await page.click("#btn-signin");
await page.waitForTimeout(2200);
if (await page.$("#spot-ov:not(.hide)")) { await page.click("#spot-skip"); await page.waitForTimeout(500); }

const rows = [];
for (const j of judgments) {
  await page.evaluate((s) => { location.hash = "#/resources/s/" + encodeURIComponent(s); }, j.q);
  await page.waitForTimeout(300);
  const r = await page.evaluate(READ);
  rows.push({ j, r });
}
await browser.close();

if (DUMP) {
  console.log(JSON.stringify(rows.map(({ j, r }) => ({
    q: j.q, top: r.ids.slice(0, 6), names: r.names.slice(0, 6), count: r.count.trim(), relax: r.relax.trim(),
  })), null, 1));
  process.exit(0);
}

/* precision@3 is normalised by how many ids the row actually names, capped at three: a row that
   names one right answer cannot score above 0.33 on the textbook definition, which would make
   the aggregate a measure of how long the expectation lists are rather than of the search. */
let sumP = 0, sumRR = 0, failed = [], regressed = [], caught = [];
for (const { j, r } of rows) {
  const top3 = r.ids.slice(0, 3);
  const want = j.expect || [];
  const hits = want.filter((id) => top3.includes(id));
  /* A row that asserts NOTHING should match scores 1 when the page is honestly empty AND has
     offered a way onward, and 0 otherwise — a blank page and a wrong answer are both misses. */
  const none = !!j.expect_none;
  const nonePass = none && r.ids.length === 0 && r.cats > 0;
  const denom = Math.min(3, want.length) || 1;
  const p3 = none ? (nonePass ? 1 : 0) : hits.length / denom;
  const firstRank = (() => {
    if (none) return nonePass ? 1 : 0;
    for (let i = 0; i < Math.min(r.ids.length, 20); i++) if (want.includes(r.ids[i])) return i + 1;
    return 0;
  })();
  const rr = firstRank ? 1 / firstRank : 0;
  sumP += p3; sumRR += rr;
  const pass = none ? nonePass : (want.length > 0 && hits.length === Math.min(3, want.length));
  const tgt = !!j.expected_fail;
  let mark;
  if (pass && !tgt) mark = " ok  ";
  else if (!pass && tgt) { mark = " tgt "; caught.push(j.q); }
  else if (!pass && !tgt) { mark = " FAIL"; failed.push({ q: j.q, want, got: top3 }); }
  else { mark = " NEW "; regressed.push({ q: j.q, want, got: top3 }); }
  const shown = none ? (r.ids.length ? "(wanted none) " + top3.join(" · ") : (r.cats ? "none, categories offered" : "none, and no way onward")) : top3.join(" · ");
  console.log(`${mark} ${(j.q + " ".repeat(34)).slice(0, 34)}p@3 ${p3.toFixed(2)}  rr ${rr.toFixed(2)}  ${shown}${r.relax.trim() ? "   [" + r.relax.trim() + "]" : ""}`);
}

const n = rows.length;
console.log("");
console.log(`${n} judgments · precision@3 ${(sumP / n).toFixed(3)} · MRR ${(sumRR / n).toFixed(3)}`);
console.log(`${n - failed.length - regressed.length - caught.length} passed, ${failed.length} failed, ${caught.length} still-failing targets, ${regressed.length} targets now passing`);
for (const f of failed) console.log(` FAIL ${f.q} — wanted ${f.want.join(", ")}, got ${f.got.join(", ")}`);
/* A TARGET THAT STARTS PASSING FAILS THE RUN. That is not pedantry: `expected_fail` is a
   promise that somebody is going to fix this, and the day it is fixed the row has to stop
   being an exemption or the next regression in it is invisible. Remove the flag and the note. */
for (const g of regressed) console.log(` FAIL ${g.q} — marked expected_fail and now PASSES; drop expected_fail from the judgment file`);
process.exitCode = (failed.length || regressed.length) ? 1 : 0;
