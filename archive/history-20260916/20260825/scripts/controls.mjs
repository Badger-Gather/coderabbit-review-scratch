/* Control sweep — every visible button, link and control on every route, and whether anything
 * is wired to it.
 *
 *   node scripts/controls.mjs            # every route in gates/routes.json
 *   node scripts/controls.mjs '#/admin/links'
 *
 * This answers "some Remove buttons don't work". It does NOT click anything — a sweep that
 * clicks Remove on a live rig deletes data. It reports controls that CANNOT work, which is a
 * strict subset of controls that DO not work, and it is the half that is safe to measure
 * unattended. Clicking is roundtrip.mjs's job, under its own fixtures.
 *
 * A control is reported when every one of these is true:
 *   - it is visible and not disabled
 *   - it has no href that goes anywhere (no href, or href="#", or href="")
 *   - it has no inline handler attribute
 *   - it carries no data-* attribute that any delegated listener could match on
 *   - it is not inside a <form> that submits
 * That last group matters: this app delegates from #view, so a control is usually wired by a
 * data attribute rather than by a listener on itself. A control with NO data attribute and no
 * href has nothing for a delegated listener to find.
 */
import fs from "node:fs";
import path from "node:path";
const { chromium } = await import("playwright");

const ROOT = process.env.BSI_ROOT || process.cwd();
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8787";
const OUT = process.env.OUT || path.join(ROOT, "out", "CONTROLS.md");
const die = (m) => { console.log(`controls: ${m}`); console.log("0 routes swept, 0 controls seen — DID NOT RUN"); process.exit(1); };

const manifest = path.join(ROOT, "gates/routes.json");
let routes = process.argv[2] ? process.argv[2].split(",").map((s) => s.trim()) : null;
if (!routes) { if (!fs.existsSync(manifest)) die("gates/routes.json not found"); routes = JSON.parse(fs.readFileSync(manifest, "utf8")).routes; }

const IN_PAGE = `(${function () {
  const SEL = 'button,a,[role="button"],input[type="submit"],input[type="button"],summary,[data-act],[data-action]';
  const out = [];
  for (const el of document.querySelectorAll(SEL)) {
    const r = el.getClientRects(); if (!r.length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || cs.pointerEvents === "none") continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;

    const label = (el.getAttribute("aria-label") || el.textContent || el.value || "").trim().slice(0, 60);
    if (!label) continue;

    const href = el.getAttribute("href");
    const hasHref = href !== null && href !== "" && href !== "#";
    const inline = [...el.attributes].some((a) => /^on[a-z]+$/i.test(a.name));
    const data = [...el.attributes].filter((a) => a.name.startsWith("data-")).map((a) => a.name);
    const inForm = !!el.closest("form") && (el.type === "submit" || el.tagName === "BUTTON");
    const isSummary = el.tagName === "DETAILS" || el.tagName === "SUMMARY";
    const wired = hasHref || inline || data.length > 0 || inForm || isSummary;

    if (!wired) {
      /* Marked, not judged. Whether a real click listener is attached is a question the DOM
         cannot answer from inside the page — addEventListener leaves no trace here. The driver
         asks Chrome itself, over CDP, and only what survives THAT is reported. */
      el.setAttribute("data-cs-probe", String(out.length));
      out.push({ label, tag: el.tagName.toLowerCase(),
        cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || "").slice(0, 50),
        id: el.id || "", why: "no href, no handler attribute, no data-* for a delegated listener to match" });
    }
  }
  return { total: document.querySelectorAll(SEL).length, dead: out };
}})()`;

/* THE FOURTH READING: AN ID THIS CODEBASE ACTUALLY USES. 26 August 2026.
   After element-level listeners were checked over CDP, six controls still looked dead — the two
   on Admin -> Training and the finder's Filter and Clear Search. Every one of them is wired, by a
   DELEGATED handler that matches on an ID SELECTOR rather than on a data attribute:
       if ((b = t.closest("#trn-add"))) { trnOpenSetup("", b); return; }
       if (b.id === "find-filterbtn") { findPanelSet(!FIND.panel); return; }
   Neither leaves a mark on the element and neither attaches a listener to it, so nothing read
   from the DOM can see them. The source can. An id that appears EXACTLY ONCE across the front
   end is an id nothing reads; one that appears again is referenced by something.
   This is a weaker signal than a listener and it is used only to withhold a finding, never to
   make one — the cost of a false "this button is dead" is somebody opening the file to check. */
const SOURCE_IDS = (() => {
  let text = "";
  for (const d of ["repo/assets/js", "repo/assets/js/ui", "repo/assets/js/pages"]) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.endsWith(".js")) text += fs.readFileSync(path.join(dir, f), "utf8");
    }
  }
  return text;
})();
function idReferencedElsewhere(id) {
  if (!id) return false;
  let n = 0, i = 0;
  while ((i = SOURCE_IDS.indexOf(id, i)) !== -1) { n++; i += id.length; if (n > 1) return true; }
  return false;
}

const EXE = process.env.BSI_CHROMIUM
  || ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
/* THE THIRD READING, AND THE ONLY ONE THAT KNOWS. 26 August 2026. The first version of this
   sweep reported 144 controls as unwired, and among them were "Sign out", "Save the list" and
   "Edit this page" — every one of which plainly works. They are wired with
   `document.getElementById("x").addEventListener(...)`, which leaves NOTHING in the markup: no
   href, no on* attribute, no data-*. A sweep that reads only attributes cannot tell that apart
   from a dead button, and a report that says the sign-out button does not work is worse than no
   report at all.
   DOMDebugger.getEventListeners is Chrome's own answer to the question. It is what DevTools'
   Event Listeners pane shows, and it sees listeners attached any way at all. */
const cdp = await page.context().newCDPSession(page);
await cdp.send("DOM.enable").catch(() => {});
await cdp.send("Runtime.enable").catch(() => {});
async function listenerCount(index) {
  try {
    const { result } = await cdp.send("Runtime.evaluate", {
      expression: `document.querySelector('[data-cs-probe="${index}"]')`,
    });
    if (!result || !result.objectId) return -1;
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId, depth: 0 });
    await cdp.send("Runtime.releaseObject", { objectId: result.objectId }).catch(() => {});
    return (listeners || []).filter((l) => /^(click|pointerdown|mousedown|mouseup|keydown|change|submit|toggle)$/.test(l.type)).length;
  } catch { return -1; }
}
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(String(e.message).slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 160)); });

try { await page.goto(SITE, { waitUntil: "networkidle", timeout: 30000 }); }
catch { await browser.close(); die(`could not reach ${SITE}. Start the rig first: npm run dev`); }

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
  await browser.close(); die("sign-in did not complete — every count below would be the sign-in screen");
}

let seen = 0, crashed = 0; const rows = [];
for (const r of routes) {
  const before = consoleErrors.length;
  try {
    await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(2200);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
    const res = await page.evaluate(IN_PAGE);
    seen += res.total;
    const errs = consoleErrors.slice(before);
    let dead = 0, listened = 0;
    for (let i = 0; i < res.dead.length; i++) {
      const n = await listenerCount(i);
      if (n > 0) { listened++; continue; }          /* Chrome says something is attached */
      if (idReferencedElsewhere(res.dead[i].id)) { listened++; continue; }  /* delegated by id */
      dead++;
      rows.push({ route: r, ...res.dead[i], probed: n === 0 ? "no listener of any kind" : "could not be probed" });
    }
    await page.evaluate(() => document.querySelectorAll("[data-cs-probe]").forEach((n) => n.removeAttribute("data-cs-probe")));
    process.stdout.write(`  ${String(dead).padStart(3)} unwired / ${String(res.total).padStart(4)} controls${listened ? `  (${listened} wired by listener)` : ""}${errs.length ? `  ${errs.length} console error(s)` : ""}  ${r}\n`);
  } catch (e) { crashed++; process.stdout.write(`  CRASH  ${r} — ${String(e.message).slice(0, 70)}\n`); }
}
await browser.close();

fs.mkdirSync(path.dirname(OUT), { recursive: true });
const L = [`# Control sweep\n`,
  `Swept ${routes.length - crashed} of ${routes.length} routes. ${seen} visible controls; **${rows.length} have nothing wired to them**.\n`,
  `Nothing was clicked. A control is listed only when it has no working \`href\`, no inline handler, no \`data-*\` a delegated listener could match, and is not a form submit — so it *cannot* do anything, which is a strict subset of "does not work". Clicking and asserting the effect is \`gates/roundtrip.mjs\`'s job.\n`,
  `\n| Route | Control | Element |\n|---|---|---|`];
for (const r of rows) L.push(`| \`${r.route}\` | "${r.label}" | \`<${r.tag}${r.id ? ` id="${r.id}"` : ""}${r.cls ? ` class="${r.cls}"` : ""}>\` |`);
if (consoleErrors.length) {
  L.push(`\n## Console errors seen while sweeping — ${consoleErrors.length}\n`);
  for (const e of [...new Set(consoleErrors)].slice(0, 40)) L.push(`- \`${e}\``);
}
fs.writeFileSync(OUT, L.join("\n") + "\n");
console.log(`\n${routes.length - crashed} routes swept, ${seen} controls seen, ${rows.length} unwired, ${new Set(consoleErrors).size} distinct console error(s)`);
console.log(`report: ${path.relative(ROOT, OUT)}`);
process.exit(crashed ? 1 : 0);
