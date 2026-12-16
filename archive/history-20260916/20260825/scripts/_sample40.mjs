/* SECTION 1b — how often is the pass WRONG?
 *
 * A backlog with an unmeasured error rate is a guess. This draws a random sample of open P1
 * findings and asks the question the pass cannot ask: can a director change this word TODAY, by
 * ANY route? The pass knows exactly one route — an element carrying data-edit. There are others:
 *
 *   A  stamped            data-edit / data-cms on the element itself        (excluded by construction:
 *                                                                           a P1 finding has none)
 *   B  armed in edit mode the element becomes contenteditable, or gains a key, or sits inside a
 *                         region that does, once #btn-edit is pressed
 *   C  an admin form      the same string is the value of an input/textarea/select on an admin
 *                         screen, so it is edited as DATA rather than as copy
 *   D  the copy index     the string is in copy-index.js, so the copy-review CSV reaches it
 *
 * Anything reachable by B, C or D is a MISSING BRANCH IN THE INSTRUMENT, not a defect on the page.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const HERE_DIR = path.dirname(fileURLToPath(import.meta.url));

const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const N = Number(process.env.SAMPLE_N || 40);
const SEED = Number(process.env.SAMPLE_SEED || 20260827);

/* A seeded shuffle, so the sample is random but the run is repeatable and arguable. */
let s = SEED >>> 0;
const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;

/* THE POOL COMES FROM THE DRIVER, NOT FROM A SECOND READING OF THE REPORT.
   This used to parse out/EDITABILITY.md and sample from every finding in it — including the ones
   the driver had already counted as reachable through the copy sheet, the roster or a keyed
   template. It then reported those as "the pass is wrong", which is how a 10% error rate appeared
   out of four strings that were all in the sheet. The driver writes what it classified; this reads
   exactly that. */
const all = JSON.parse(fs.readFileSync("out/NEITHER.json", "utf8"));
if (!all.length) { console.log("out/NEITHER.json is empty — run scripts/editability.mjs first"); process.exit(1); }

/* Sample at random across the WHOLE pool, never the top — the top is the clusters already
   understood — and cap each route so the sample is not one busy page wearing forty hats. */
const idx = all.map((_, i) => i);
for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
const sample = [];
const perRoute = new Map();
for (const i of idx) {
  const f = all[i];
  const n = perRoute.get(f.route) || 0;
  if (n >= 6) continue;
  perRoute.set(f.route, n + 1);
  sample.push(f);
  if (sample.length >= N) break;
}
console.log(`${all.length} findings reachable by NEITHER route · sampling ${sample.length} across ${perRoute.size} routes (seed ${SEED})\n`);

/* THE COPY INDEX, MATCHED EXACTLY. A substring test said 9 of 40 were reachable and it was
   nonsense: "DD" (a user's initials) and "Email" match inside dozens of longer entries, and
   "Badger Supports" matches almost everything. The index is a blob of `<prefix><key>|<text>`
   lines, so take the text after the first pipe and compare whole strings. */
const SHEET = new Set(JSON.parse(execFileSync("python3", [path.join(HERE_DIR, "_export_texts.py")], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })));
const COPY = new Set();
{
  const src = fs.existsSync("public/assets/js/copy-index.js") ? fs.readFileSync("public/assets/js/copy-index.js", "utf8") : "";
  try {
    const win = {}; new Function("window", src)(win);
    const blob = (win.__COPY_INDEX__ && win.__COPY_INDEX__.blob) || "";
    for (const line of blob.split("\n")) {
      const i = line.indexOf("|");
      if (i > 0) COPY.add(line.slice(i + 1).trim());
    }
  } catch (e) { console.log("  (could not parse the copy index: " + e.message + ")"); }
}
console.log(`copy index: ${COPY.size} distinct strings, matched whole not partial\n`);

const browser = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await browser.newPage();
await page.goto(SITE, { waitUntil: "domcontentloaded" });
await page.getByPlaceholder("you@wisc.edu").fill(process.env.BSI_DEMO_USER || "director@wisc.edu");
await page.locator('input[type="password"]').first().fill(process.env.BSI_DEMO_PASSWORD || "");
await page.getByRole("button", { name: /^Sign ?In$/i }).click();
await page.waitForTimeout(6000);
if (await page.getByRole("button", { name: /^I agree$/i }).count()) {
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^I agree$/i }).click();
  await page.waitForTimeout(3000);
}
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
if (!(await page.evaluate(() => !!document.getElementById("view") && !document.querySelector("#in-pass")))) {
  console.log("sample: sign-in did not complete — DID NOT RUN"); await browser.close(); process.exit(1);
}

const probe = async (f, edit) => page.evaluate(({ text, tag, cls }) => {
  const want = text.trim();
  const els = [...document.querySelectorAll(tag)].filter((e) => {
    let own = ""; for (const n of e.childNodes) if (n.nodeType === 3) own += n.nodeValue;
    return own.trim().slice(0, 90) === want;
  });
  const el = els.find((e) => !cls || String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || "") === cls) || els[0];
  if (!el) return { found: false };
  const ce = el.closest('[contenteditable="true"],[contenteditable=""]');
  const key = el.closest("[data-edit],[data-cms]");
  return {
    found: true,
    contenteditable: !!ce || el.isContentEditable === true,
    keyed: !!key,
    keyName: key ? (key.getAttribute("data-edit") || key.getAttribute("data-cms")) : "",
  };
}, f);

const results = [];
let lastRoute = null;
for (const f of sample) {
  if (f.route !== lastRoute) {
    await page.goto(`${SITE}/${f.route}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(2200);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
    lastRoute = f.route;
  }
  const normal = await probe(f, false);

  /* B — arm edit mode, and KNOW whether it armed.
     `page.click("#btn-edit")` is the wrong instrument: the button ships with class `hide` and is
     revealed only when mayEditPage() says so, and Playwright's click WAITS 30s for a hidden
     element before rejecting. With .catch() swallowing it that is 30 silent seconds per route and
     no edit mode — which is what made the --edit contrast sweep look hung. Press it in the page,
     and then ask the editor itself whether it is editing. */
  const armed = await page.evaluate(() => {
    const b = document.getElementById("btn-edit");
    /* NOT `offsetParent === null` — `.edit-fab` is position:fixed and never has one, so that
       test called the button hidden on every route. Ask for a painted box instead. */
    const cs = b ? getComputedStyle(b) : null;
    const box = b ? b.getBoundingClientRect() : null;
    if (!b || !cs || cs.display === "none" || cs.visibility === "hidden" || !box.width || !box.height) return "not-offered";
    b.click(); return "pressed";
  });
  if (armed === "pressed") await page.waitForTimeout(1600);
  const reallyEditing = armed === "pressed" && await page.evaluate(() => {
    try { return !!(window.EDIT_LAYER && EDIT_LAYER.editing && EDIT_LAYER.editing()); } catch (e) { return false; }
  });
  const edited = reallyEditing ? await probe(f, true) : { found: false };
  lastRoute = null;   // reload cold for the next one, which also drops edit mode

  /* The report truncates text at 90 chars and the index stores a truncated form too, so accept an
     exact hit either way round — but never a bare substring. */
  const t = f.text.trim();
  /* Against the EXPORT SHEET, which is the route the standard names — not copy-index.js, which is
     fold_preview.py's in-page finder at ~1,444 strings against the sheet's 6,251. The driver has
     already excluded everything the sheet carries, so a hit here means the two disagree, which is
     a defect in one of them and worth seeing. */
  const D = SHEET.has(t);
  const B = !!(edited.found && (edited.contenteditable || (edited.keyed && !normal.keyed)));
  results.push({ ...f, foundNormal: normal.found, B, D, armed, reallyEditing, keyName: edited.keyName || normal.keyName || "" });
  process.stdout.write(`  ${B ? "B" : "-"}${D ? "D" : "-"} ${reallyEditing ? "e" : armed === "not-offered" ? "." : "x"} ${normal.found ? " " : "?"} ${f.route.padEnd(30)} ${f.why.padEnd(19)} "${f.text.slice(0, 40)}"\n`);
}
await browser.close();

const notFound = results.filter((r) => !r.foundNormal).length;
const reach = results.filter((r) => r.B || r.D);
const rate = (reach.length / results.length) * 100;
console.log(`\n${results.length} sampled · ${notFound} could not be located again`);
console.log(`  edit mode actually armed on: ${results.filter((r) => r.reallyEditing).length} of ${results.length}   (not offered on ${results.filter((r) => r.armed === "not-offered").length})`);
console.log(`  B  armed in edit mode : ${results.filter((r) => r.B).length}`);
console.log(`  D  in the copy index  : ${results.filter((r) => r.D).length}`);
console.log(`  reachable by SOME route the pass does not know: ${reach.length}  =  ${rate.toFixed(1)}%`);
console.log(rate < 10 ? "\n  UNDER 10% — the backlog is real. Carry on stamping."
  : rate > 25 ? "\n  OVER 25% — STOP. Widen what the pass counts as reachable before stamping anything else."
  : "\n  BETWEEN 10% AND 25% — carry on, but widen the instrument in the same run.");
fs.writeFileSync("out/SAMPLE40.md", "# Instrument error rate — a random sample of open P1 findings\n\n" +
  `${results.length} sampled from ${all.length} open findings across ${perRoute.size} routes, seed ${SEED}.\n\n` +
  `| Route | Cause | Text | Edit mode | Copy index | Verdict |\n|---|---|---|---|---|---|\n` +
  results.map((r) => `| \`${r.route}\` | \`${r.why}\` | ${JSON.stringify(r.text.slice(0, 46))} | ${r.B ? "reachable" : "no"} | ${r.D ? "yes" : "no"} | ${r.B || r.D ? "**pass is wrong**" : "genuine"} |`).join("\n") +
  `\n\n**${reach.length} of ${results.length} = ${rate.toFixed(1)}%** reachable by a route the pass does not model.\n`);
console.log("\nreport: out/SAMPLE40.md");
