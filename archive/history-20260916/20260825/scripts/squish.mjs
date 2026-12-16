/* The squish sweep. Every form control on every route, measured against the room it has.
 *
 *   node scripts/squish.mjs                  # every route in gates/routes.json
 *   node scripts/squish.mjs '#/admin/resources'
 *
 * Nicholas, 26 August 2026: "if you go to edit a resource the text fields don't stretch all the
 * way across the page, look at other places where things are squished."
 *
 * What it measures: a control's painted width against the CONTENT width of the block it sits
 * in — its <label> when that label is a block, otherwise the nearest block ancestor. A control
 * that fills a third of its row when nothing is beside it is squished; a control sharing a row
 * with something else is not, so anything with a visible sibling on the same line is excluded.
 *
 * It reports the computed max-width beside every finding, because on this site the cause is
 * almost always a cap rather than a width: components.css's `input[type=text]` is (0,1,1) and
 * loads after intranet.css, so a single-class rule there sets width:100% and loses on max-width
 * without saying so. intranet.css:2616 already records that tie in a comment.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.env.BSI_ROOT || process.cwd();
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8888";
const OUT = process.env.OUT || path.join(ROOT, "out", "SQUISH.md");
const die = (m) => { console.log(`squish: ${m}`); console.log("0 routes walked — DID NOT RUN"); process.exit(1); };

const manifest = path.join(ROOT, "gates/routes.json");
let routes = process.argv[2] ? process.argv[2].split(",").map((s) => s.trim()).filter(Boolean) : null;
if (!routes) {
  if (!fs.existsSync(manifest)) die("gates/routes.json not found and no route list given");
  routes = JSON.parse(fs.readFileSync(manifest, "utf8")).routes;
}

/* The measurement, as a string so it runs in the page. Kept in one place so the numbers in the
   report and the numbers in a spot check are produced by the same code. */
const PROBE = `(() => {
  const CTL = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea,select";
  const out = [];
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  document.querySelectorAll(CTL).forEach((el) => {
    if (!seen(el)) return;
    if (el.closest(".el-ui")) return;                 // the editor's own chrome, not the site's
    /* A CONTROL HIDDEN FROM SIGHT IS NOT A SQUEEZED ONE. Start of Year's file input is
       \`class="sr-only"\` behind a styled label — the standard pattern for a native file picker —
       and it painted 1px of 737px, which this read as the worst squeeze on the site. Reporting a
       correct thing as a defect is the exact fault this run was opened to repair in the
       editability pass; it must not be shipped in a new script on the same night. */
    if (el.closest(".sr-only") || parseFloat(getComputedStyle(el).width) < 8) return;
    const r = el.getBoundingClientRect();
    /* The room it has: the nearest ancestor that lays out as a block, minus its padding. */
    let host = el.parentElement, guard = 0;
    while (host && guard++ < 6) {
      const hs = getComputedStyle(host);
      if (/block|flow-root|list-item/.test(hs.display)) break;
      host = host.parentElement;
    }
    if (!host) return;
    const hs = getComputedStyle(host);
    const hr = host.getBoundingClientRect();
    const avail = hr.width - parseFloat(hs.paddingLeft || 0) - parseFloat(hs.paddingRight || 0);
    if (!(avail > 0)) return;
    /* SHARING A ROW IS NOT SQUISHED. If any other painted element overlaps this control's
       vertical band and sits beside it, the row is deliberately two-up and the gap is design. */
    const band = (n) => { const b = n.getBoundingClientRect();
      return b.width > 8 && b.height > 4 && b.top < r.bottom - 4 && b.bottom > r.top + 4
             && (b.left >= r.right - 2 || b.right <= r.left + 2); };
    let shares = false;
    (host.children ? Array.from(host.querySelectorAll("*")) : []).forEach((n) => {
      if (shares || n === el || n.contains(el) || el.contains(n)) return;
      if (n.closest("label") === el.closest("label") && n.tagName === "SPAN") return;
      if (band(n)) shares = true;
    });
    if (shares) return;
    const cs = getComputedStyle(el);
    const gap = avail - r.width;
    if (r.width >= avail * 0.75 || gap < 80) return;   // fills its row, or the gap is trivial
    const lab = el.closest("label");
    out.push({
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute("type") || "",
      field: el.getAttribute("data-f") || el.getAttribute("name") || el.id || "",
      label: (lab ? (lab.textContent || "").trim().slice(0, 40) : ""),
      cls: String(el.className || "").slice(0, 40),
      host: host.tagName.toLowerCase() + (host.className ? "." + String(host.className).split(/\\s+/).filter(Boolean)[0] : ""),
      w: Math.round(r.width), avail: Math.round(avail), maxW: cs.maxWidth, cssW: cs.width,
      pct: Math.round((r.width / avail) * 100)
    });
  });
  return out;
})()`;

const browser = await chromium.launch({ executablePath: process.env.BSI_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
try { await page.goto(`${SITE}/#/`, { waitUntil: "domcontentloaded", timeout: 20000 }); }
catch { die(`could not reach ${SITE}. Start the rig first:  npm run dev`); }
await page.waitForTimeout(1500);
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
const signedIn = await page.evaluate(() => !!document.getElementById("view") && !document.querySelector("#in-pass"));
if (!signedIn) { await browser.close(); die("sign-in did not complete — every measurement would have been the sign-in screen"); }

const byRoute = [], byCause = new Map();
let total = 0, crashed = 0;
for (const r of routes) {
  try {
    await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(2200);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
    /* OPEN EVERY FOLD. The resource editor builds its fields only when a row is opened, which
       is the whole reason the defect Nicholas named was never measured: a closed <details> has
       no controls in it at all. */
    await page.evaluate(() => {
      document.querySelectorAll("#view details:not([open])").forEach((d, i) => {
        if (i < 3) { d.open = true; d.dispatchEvent(new Event("toggle")); }
      });
    });
    await page.waitForTimeout(900);
    const rows = await page.evaluate(PROBE);
    total += rows.length;
    for (const u of rows) {
      const k = `${u.maxW} on <${u.tag}${u.type ? ` type=${u.type}` : ""}>`;
      if (!byCause.has(k)) byCause.set(k, { n: 0, sample: [] });
      const c = byCause.get(k); c.n++;
      if (c.sample.length < 6) c.sample.push({ route: r, ...u });
    }
    byRoute.push({ route: r, n: rows.length, rows });
    process.stdout.write(`  ${String(rows.length).padStart(4)}  ${r}\n`);
  } catch (e) {
    crashed++;
    byRoute.push({ route: r, n: 0, rows: [], error: String(e.message).slice(0, 110) });
    process.stdout.write(`  CRASH  ${r} — ${String(e.message).slice(0, 70)}\n`);
  }
}
await browser.close();

const L = [];
L.push(`# Squish sweep\n`);
L.push(`Walked ${routes.length - crashed} of ${routes.length} routes against ${SITE} at 1280px, with up to three folds opened per route.\n`);
L.push(`**${total} form controls are painted narrower than three quarters of the row they sit alone in.**\n`);
L.push(`A control sharing its line with something else is excluded — that is a two-up row, not a squeeze.\n`);
L.push(`\n## By cap\n\n| Computed max-width | Count |\n|---|---:|`);
for (const [k, v] of [...byCause.entries()].sort((a, b) => b[1].n - a[1].n)) L.push(`| \`${k}\` | ${v.n} |`);
for (const [k, v] of [...byCause.entries()].sort((a, b) => b[1].n - a[1].n)) {
  L.push(`\n### ${k} — ${v.n}\n`);
  for (const s of v.sample) L.push(`- \`${s.route}\` ${s.field ? `\`${s.field}\`` : `"${s.label}"`} — ${s.w}px of ${s.avail}px (${s.pct}%) in \`${s.host}\``);
}
L.push(`\n## By route\n\n| Route | Squished |\n|---|---:|`);
for (const r of [...byRoute].sort((a, b) => b.n - a.n)) if (r.n || r.error) L.push(`| \`${r.route}\` | ${r.error ? "CRASH — " + r.error : r.n} |`);
L.push(`\n## Every finding\n`);
for (const r of byRoute) {
  if (!r.rows.length) continue;
  L.push(`\n### ${r.route}\n`);
  for (const u of r.rows) L.push(`- \`<${u.tag}${u.type ? ` type=${u.type}` : ""}>\` ${u.field ? `\`${u.field}\`` : `"${u.label}"`} — ${u.w}px of ${u.avail}px (${u.pct}%), max-width \`${u.maxW}\`, in \`${u.host}\``);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, L.join("\n") + "\n");
console.log(`\n${routes.length - crashed} routes walked, ${total} squished control(s)`);
console.log(`report: ${path.relative(ROOT, OUT)}`);
if (crashed) console.log(`${crashed} route(s) crashed — those prove nothing, they are not clean`);
