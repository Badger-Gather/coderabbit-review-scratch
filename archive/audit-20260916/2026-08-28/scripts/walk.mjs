/* walk.mjs — drive every address in the folded preview and measure it (audit P2 + P6 + P7).
 * =============================================================================
 * Signs in as the demo director (Mock), walks gates/routes.json PLUS the addresses the
 * reconnaissance found that no gate walks, at the widths given, and records per address:
 *   - does #view hold own visible text (paints)         [P2 · R1]
 *   - console errors while it painted                    [P2 · R2]
 *   - a SITE-WIDE CONTRAST SWEEP: every text node under #view vs its own composited
 *     background; < 4.5:1 (normal) / < 3:1 (>=24px or >=18.66px bold) is a fail; text over a
 *     background-image is reported SEPARATELY as unmeasurable                 [P6 a11y]
 *   - one <h1> per route; count of h1                     [P6 a11y]
 *   - focusable-stop count and how many have a zero-size box   [P6 a11y, coarse]
 *   - route-change time via performance.now() around the hashchange   [P7 perf]
 *   - #view DOM node count                                [P7 perf]
 * Determinism: clock pinned, Math.random pinned, animations off — same as _run/shots.mjs.
 * Reads the folded preview only; does not refold (so it is safe to run after ops/audit.mjs).
 *
 * Run:  node docs/audit/2026-08-28/scripts/walk.mjs --widths 1280,390 > docs/audit/2026-08-28/logs/walk-<hhmm>.txt
 *       node docs/audit/2026-08-28/scripts/walk.mjs --widths 320 --routes '#/module/legal,#/resources'
 */
import { chromium } from "playwright";
import { readFileSync, existsSync, writeFileSync } from "fs";
import { dirname, resolve, join } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = resolve(HERE, "..", "..", "..", "..");
const PREVIEW = join(PKG, "preview", "Badger_Supports_Intranet_PREVIEW.html");
const CHROMIUM = process.env.BSI_CHROMIUM || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const OUTDIR = join(PKG, "docs/audit/2026-08-28");
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 && args[i + 1] ? args[i + 1] : d; };
const WIDTHS = arg("--widths", "1280,390").split(",").map(Number);
const SHOT = args.includes("--shots");

/* the manifest, plus the unwalked addresses the recon found */
const manifest = JSON.parse(readFileSync(join(PKG, "gates/routes.json"), "utf8")).routes;
const EXTRA = ["#/signin", "#/module/help", "#/module/jobaids", "#/module/ai-policy", "#/module/spill-ai-policy",
  "#/module/initiatives", "#/module/workshop-request", "#/module/compliance/eligibility",
  "#/module/jobaids/billable", "#/events/weekly", "#/resources/f/cost~free"];
let ROUTES = [...new Set([...manifest, ...EXTRA])];
if (arg("--routes", "")) ROUTES = arg("--routes", "").split(",").map((s) => s.trim()).filter(Boolean);

const ADMIN = "director@wisc.edu", ADMIN_PW = "654321";
const FILE = "file://" + PREVIEW;
if (!existsSync(PREVIEW)) { console.log("walk: no preview on disk — fold it first"); process.exit(1); }

const NOISE = [/Failed to load resource[\s\S]*(fonts\.|https?:\/\/)/i, /net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|BLOCKED_BY_CLIENT)/i];
const isNoise = (t) => NOISE.some((re) => re.test(t));

const browser = await chromium.launch({ executablePath: CHROMIUM }).catch(() => chromium.launch());

/* the measurement, in the page */
const MEASURE = () => {
  const R = { ok: false, textNodes: 0, h1: 0, contrast: [], overImage: [], focusStops: 0, focusZero: 0, nodes: 0, primary: null };
  const view = document.getElementById("view");
  if (!view) return R;
  R.nodes = view.querySelectorAll("*").length;
  R.h1 = document.querySelectorAll("#view h1, h1").length;
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  R.textNodes = [...view.querySelectorAll("*")].filter((el) => { const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim(); return own && vis(el); }).length;
  R.ok = R.textNodes > 0;
  const parse = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
  /* composited background: walk up until a non-transparent background-color; note if any
     ancestor has a background-image (then the measurement is unreliable -> overImage). */
  const bgOf = (el) => {
    let overImg = false;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== "none") overImg = true;
      const bg = parse(cs.backgroundColor);
      if (bg && bg.a > 0.5) return { bg, overImg };
    }
    return { bg: { r: 242, g: 235, b: 225, a: 1 }, overImg }; // --cream page default
  };
  const seen = new Set();
  for (const el of view.querySelectorAll("*")) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
    if (!own || own.length < 2 || !vis(el)) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); if (!fg) continue;
    const px = parseFloat(cs.fontSize) || 16; const bold = (parseInt(cs.fontWeight) || 400) >= 700;
    const large = px >= 24 || (bold && px >= 18.66);
    const need = large ? 3 : 4.5;
    const { bg, overImg } = bgOf(el);
    const rr = Number(ratio(fg, bg).toFixed(2));
    const key = own.slice(0, 30) + "|" + Math.round(px);
    if (seen.has(key)) continue; seen.add(key);
    if (overImg) { if (R.overImage.length < 12) R.overImage.push({ t: own.slice(0, 40), px }); continue; }
    if (rr < need) R.contrast.push({ t: own.slice(0, 40), px: Math.round(px), bold, ratio: rr, need, fg: cs.color, bg: `rgb(${bg.r},${bg.g},${bg.b})` });
  }
  /* focus stops (coarse): count tabbable, and how many have a zero box */
  const foc = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((el) => { const cs = getComputedStyle(el); return cs.display !== "none" && cs.visibility !== "hidden"; });
  R.focusStops = foc.length;
  R.focusZero = foc.filter((el) => { const r = el.getBoundingClientRect(); return r.width === 0 || r.height === 0; }).length;
  const pb = [...document.querySelectorAll("#view .btn-primary")].find((b) => vis(b));
  if (pb) { const cs = getComputedStyle(pb); const bg = parse(cs.backgroundColor); R.primary = { label: (pb.innerText || "").slice(0, 30), alpha: bg ? bg.a : 1, hasImage: cs.backgroundImage !== "none" }; }
  return R;
};

const rows = [];
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => {
    const D = new Date("2026-08-27T14:00:00-05:00").getTime();
    const _now = Date.now; Date.now = () => D; // eslint-disable-line
    let s = 1; Math.random = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  let CUR = "(boot)"; const conByRoute = new Map();
  page.on("console", (m) => { if (m.type() === "error" && !isNoise(m.text())) (conByRoute.get(CUR) || conByRoute.set(CUR, []).get(CUR)).push(m.text()); });
  page.on("pageerror", (e) => { const b = conByRoute.get(CUR) || (conByRoute.set(CUR, []), conByRoute.get(CUR)); b.push("pageerror: " + String(e).split("\n")[0]); });

  // sign in (only at the first width's first load; the context is fresh per width so redo)
  await page.goto(FILE, { timeout: 60000 });
  await page.waitForSelector("#in-user, #view .hero", { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { location.hash = "#/signin"; });
  await page.waitForSelector("#in-user", { timeout: 15000 }).catch(() => {});
  await page.fill("#in-user", ADMIN).catch(() => {});
  await page.fill("#in-pass", ADMIN_PW).catch(() => {});
  await page.click("#btn-signin").catch(() => {});
  await page.waitForFunction(() => !location.hash.includes("signin"), { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  if (await page.$("#spot-ov:not(.hide)")) { await page.click("#spot-skip").catch(() => {}); await page.waitForFunction(() => !document.body.hasAttribute("data-tour"), { timeout: 8000 }).catch(() => {}); }

  for (const r of ROUTES) {
    CUR = r + "@" + width; conByRoute.set(CUR, conByRoute.get(CUR) || []);
    const t0 = Date.now();
    const timing = await page.evaluate(async (h) => { const a = performance.now(); location.hash = "about:blank-x"; location.hash = h; await new Promise((res) => setTimeout(res, r_delay(h))); return Math.round(performance.now() - a); function r_delay(x) { return x.indexOf("skills") > -1 ? 1200 : 650; } }, r).catch(() => -1);
    await page.waitForTimeout(50);
    const m = await page.evaluate(MEASURE).catch(() => null);
    const errs = conByRoute.get(CUR) || [];
    rows.push({ r, width, ...(m || { ok: false }), timing, errs: errs.slice(0, 3) });
    if (SHOT && width === 1280 && ["#/", "#/module/legal", "#/resources", "#/admin/people", "#/events", "#/module/training"].includes(r)) {
      const slug = r.replace(/^#\//, "").replace(/[^a-z0-9]+/gi, "_") || "root";
      await page.screenshot({ path: join(OUTDIR, "shots", `${slug}-${width}-in.png`), fullPage: true }).catch(() => {});
    }
  }
  await ctx.close();
}
await browser.close();

/* ---- report ---- */
console.log(`# walk — ${ROUTES.length} addresses × ${WIDTHS.join(",")} — folded preview, signed in as the demo director`);
const blank = rows.filter((x) => !x.ok);
console.log(`\n## paint: ${rows.filter((x) => x.ok).length}/${rows.length} painted own text; blank: ${blank.map((x) => x.r + "@" + x.width).join(", ") || "none"}`);
const conErr = rows.filter((x) => x.errs.length);
console.log(`## console errors: ${conErr.length} route/width pairs`);
for (const x of conErr) console.log(`   ${x.r}@${x.width}: ${x.errs.join(" | ").slice(0, 160)}`);
const badH1 = rows.filter((x) => x.width === WIDTHS[0] && x.ok && x.h1 !== 1);
console.log(`## h1: ${badH1.length} addresses with != 1 <h1> (at ${WIDTHS[0]}): ${badH1.map((x) => x.r + "=" + x.h1).join(", ") || "all exactly 1"}`);
/* contrast: aggregate distinct failing (text,px) tuples */
const cfail = new Map();
let overImgTotal = 0;
for (const x of rows) { overImgTotal += (x.overImage || []).length; for (const c of (x.contrast || [])) { const k = c.t + "|" + c.px + "|" + c.ratio; if (!cfail.has(k)) cfail.set(k, { ...c, where: `${x.r}@${x.width}` }); } }
console.log(`\n## contrast sweep — ${cfail.size} distinct failing text tuples; ${overImgTotal} text-over-image samples reported UNMEASURABLE (over a photo/gradient)`);
const cs = [...cfail.values()].sort((a, b) => a.ratio - b.ratio);
for (const c of cs.slice(0, 40)) console.log(`   ${c.ratio}:1 (need ${c.need}) ${c.px}px${c.bold ? " bold" : ""}  "${c.t}"  fg ${c.fg} on ${c.bg}  [${c.where}]`);
if (cs.length > 40) console.log(`   …and ${cs.length - 40} more`);
/* focus / perf */
console.log(`\n## focus stops (coarse) & DOM & timing — ${WIDTHS[0]} width`);
for (const x of rows.filter((x) => x.width === WIDTHS[0])) console.log(`   ${x.r.padEnd(34)} stops ${String(x.focusStops).padStart(3)} (zero-box ${x.focusZero})  nodes ${String(x.nodes).padStart(4)}  ~${x.timing}ms  primary ${x.primary ? (x.primary.alpha > 0 || x.primary.hasImage ? "ok" : "TRANSPARENT") : "none"}`);
/* machine-readable */
writeFileSync(join(OUTDIR, "logs", `walk-data-${WIDTHS.join("_")}.json`), JSON.stringify(rows, null, 0));
console.log("\n# done. per-address data in logs/walk-data-*.json");
