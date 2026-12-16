/* Site-wide contrast sweep. Every visible text element on every route, measured against the
 * colour actually painted behind it.
 *
 *   node scripts/contrast.mjs                 # every route in gates/routes.json
 *   node scripts/contrast.mjs --self-test     # prove the maths before trusting a finding
 *   node scripts/contrast.mjs '#/home' --edit # also open edit mode and sweep its chrome
 *
 * Why this exists: gates/render.mjs R3 measures contrast on `.btn-primary` and nothing else.
 * A control that is not a primary button — the "Save for everyone" text in the edit bar, a
 * muted caption, a chip, a link on a tinted card — has never been measured on this site.
 *
 * The hard part is not the ratio, it is finding the real background. An element with a
 * transparent background sits on whatever its ancestors paint, and a half-transparent layer
 * composites. Walking up and compositing is the only way to get the colour a person sees.
 */
import fs from "node:fs";
import path from "node:path";

/* ---- colour maths, pure, self-tested ------------------------------------------------------ */
export function parseColor(s) {
  if (!s) return null;
  const m = String(s).match(/rgba?\(([^)]+)\)/i);
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  if (p.length < 3 || p.slice(0, 3).some(Number.isNaN)) return null;
  return { r: p[0], g: p[1], b: p[2], a: p.length > 3 && !Number.isNaN(p[3]) ? p[3] : 1 };
}
/* src over dst — the standard alpha composite. Getting this wrong is how a light grey on a
   half-transparent white overlay reads as failing when it passes, and vice versa. */
export function composite(src, dst) {
  const a = src.a + dst.a * (1 - src.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const f = (s, d) => (s * src.a + d * dst.a * (1 - src.a)) / a;
  return { r: f(src.r, dst.r), g: f(src.g, dst.g), b: f(src.b, dst.b), a };
}
export function luminance({ r, g, b }) {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/* ---- self-test: known pairs from the WCAG spec, plus the composite --------------------- */
if (process.argv.includes("--self-test")) {
  const W = { r: 255, g: 255, b: 255, a: 1 }, K = { r: 0, g: 0, b: 0, a: 1 };
  const cases = [
    ["black on white", ratio(K, W), 21],
    ["white on white", ratio(W, W), 1],
    ["#767676 on white (the AA boundary for body text)", ratio({ r: 118, g: 118, b: 118 }, W), 4.54],
    ["#949494 on white (fails AA body, passes AA large)", ratio({ r: 148, g: 148, b: 148 }, W), 3.03],
    ["50% black over white composites to mid grey", Math.round(composite({ r: 0, g: 0, b: 0, a: 0.5 }, W).r), 128],
    ["a transparent layer changes nothing", Math.round(composite({ r: 255, g: 0, b: 0, a: 0 }, W).r), 255],
  ];
  let bad = 0;
  console.log("\nCONTRAST SELF-TEST\n");
  for (const [name, got, want] of cases) {
    const ok = Math.abs(got - want) <= 0.02 || Math.abs(got - want) < 1;
    if (!ok) bad++;
    console.log(`  ${ok ? "ok  " : "FAIL"}  ${String(got).padStart(6)}  want ${String(want).padStart(6)}   ${name}`);
  }
  console.log(`\n${bad === 0 ? "PASS — the maths is right; a finding from it is worth reading." : `FAIL — ${bad} case(s). Do not trust any ratio this prints.`}\n`);
  process.exit(bad ? 1 : 0);
}

/* ---- the sweep ---------------------------------------------------------------------------- */
const { chromium } = await import("playwright");
const ROOT = process.env.BSI_ROOT || process.cwd();
const SITE = process.env.EDIT_SITE || "http://127.0.0.1:8787";
const OUT = process.env.OUT || path.join(ROOT, "out", "CONTRAST.md");
const EDIT = process.argv.includes("--edit");
const die = (m) => { console.log(`contrast: ${m}`); console.log("0 routes swept, 0 elements measured — DID NOT RUN"); process.exit(1); };

const manifest = path.join(ROOT, "gates/routes.json");
const arg = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : null;
let routes = arg ? arg.split(",").map((s) => s.trim()) : null;
if (!routes) { if (!fs.existsSync(manifest)) die("gates/routes.json not found"); routes = JSON.parse(fs.readFileSync(manifest, "utf8")).routes; }

const IN_PAGE = `(${function () {
  function parse(s) { const m = String(s || "").match(/rgba?\(([^)]+)\)/i); if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return p.length < 3 ? null : { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function comp(s, d) { const a = s.a + d.a * (1 - s.a); if (!a) return { r: 0, g: 0, b: 0, a: 0 };
    const f = (x, y) => (x * s.a + y * d.a * (1 - s.a)) / a;
    return { r: f(s.r, d.r), g: f(s.g, d.g), b: f(s.b, d.b), a }; }
  function lum(c) { const v = [c.r, c.g, c.b].map((x) => { const s = x / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function rat(f, b) { const A = lum(f), B = lum(b), hi = Math.max(A, B), lo = Math.min(A, B);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; }

  /* The real background: walk up compositing every painted layer until one is opaque. An
     element with no background of its own is NOT white — it is whatever is behind it.

     AND AN ANCESTOR IS NOT THE WHOLE STACK. 26 August 2026, and this pass got it wrong first
     time out: it reported the six directorate headings as white on cream at 1.18:1, which would
     be invisible text on every area page. It is not. `.dp-head` seats a hero PHOTOGRAPH and a
     `.dp-scrim` gradient over it, both `position:absolute;inset:0`, and both are SIBLINGS of the
     text's container rather than ancestors of the text — so walking up could never see either.
     A screenshot settled it in one look; the numbers never would have.

     Two things follow, and the second matters more than the first. Covering overlays are now
     composited in. And where any layer in the effective stack paints a background-IMAGE — a
     photo, a gradient — the colour actually behind the text is not computable from CSS at all,
     so this refuses to quote a ratio for it and lists it separately. A pass that invents a
     number for a photograph is worse than one that says it cannot tell. */
  function coveringOverlays(el, box) {
    /* Absolutely positioned boxes that cover this text and are painted under it: a sibling of
       one of its ancestors, never an ancestor (those are walked already) and never a descendant. */
    const found = [];
    let n = el.parentElement, guard = 0;
    while (n && guard++ < 8) {
      for (const k of n.children) {
        if (k === el || k.contains(el) || el.contains(k)) continue;
        /* THE EDITOR'S OWN CHROME IS NOT THE SITE'S PAINT. `.el-overlay` is a modal backdrop
           appended to document.body while a dialog is open; text behind it is dimmed on purpose,
           and compositing it turned every ordinary charcoal string into charcoal-on-near-black,
           1.39:1, on the --edit run. Same ruling as the editability classifier made tonight:
           chrome is decided by WHAT IT IS, not by where it sits. */
        if (k.closest(".el-ui")) continue;
        const ks = getComputedStyle(k);
        if (ks.position !== "absolute" && ks.position !== "fixed") continue;
        if (ks.visibility === "hidden" || ks.display === "none" || ks.opacity === "0") continue;
        const kb = k.getBoundingClientRect();
        if (kb.left > box.left + 1 || kb.right < box.right - 1 ||
            kb.top > box.top + 1 || kb.bottom < box.bottom - 1) continue;   /* must cover it */
        found.push(k);
      }
      n = n.parentElement;
    }
    return found;
  }
  function realBg(el) {
    const box = el.getBoundingClientRect();
    let acc = { r: 0, g: 0, b: 0, a: 0 }, n = el, painted = false;
    /* Overlays first: they sit ABOVE the ancestors' own backgrounds and below the text. */
    for (const k of coveringOverlays(el, box)) {
      const ks = getComputedStyle(k);
      if (ks.backgroundImage && ks.backgroundImage !== "none") return { image: true };
      const c = parse(ks.backgroundColor);
      if (c && c.a > 0) { acc = comp(acc, c); painted = true; if (acc.a >= 0.999) return acc; }
    }
    while (n && n !== document.documentElement.parentNode) {
      const ns = getComputedStyle(n);
      /* body's dotted radial is a texture at 4% over its own solid colour, not a picture; a
         layer that also carries an opaque background-color is still measurable. */
      const c = parse(ns.backgroundColor);
      if (ns.backgroundImage && ns.backgroundImage !== "none" && !(c && c.a >= 0.999)) {
        return { image: true };
      }
      if (c && c.a > 0) { acc = comp(acc, c); if (acc.a >= 0.999) return acc; }
      n = n.parentElement;
    }
    return comp(acc, { r: 255, g: 255, b: 255, a: 1 });
  }
  function own(el) { let s = ""; for (const k of el.childNodes) if (k.nodeType === 3) s += k.nodeValue; return s.trim(); }

  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    const t = own(el);
    if (t.replace(/\s/g, "").length < 2) continue;
    if (el.closest("script,style,noscript,template")) continue;
    const r = el.getClientRects();
    if (!r.length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0") continue;
    const fgRaw = parse(cs.color); if (!fgRaw) continue;
    const bg = realBg(el);
    if (bg && bg.image) {
      /* Not a failure and not a pass — a thing this method cannot answer. Counted separately. */
      out.push({ text: t.slice(0, 70), tag: el.tagName.toLowerCase(),
        cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || "").slice(0, 50),
        overImage: true, fg: `rgb(${Math.round(fgRaw.r)},${Math.round(fgRaw.g)},${Math.round(fgRaw.b)})` });
      continue;
    }
    const fg = fgRaw.a < 1 ? comp(fgRaw, bg) : fgRaw;
    const px = parseFloat(cs.fontSize) || 16;
    const wt = parseInt(cs.fontWeight, 10) || 400;
    /* WCAG "large" = 18.66px bold, or 24px. Everything else needs 4.5:1. */
    const large = px >= 24 || (px >= 18.66 && wt >= 700);
    const need = large ? 3 : 4.5;
    const got = rat(fg, bg);
    if (got >= need) continue;
    out.push({ text: t.slice(0, 70), tag: el.tagName.toLowerCase(),
      cls: String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || "").slice(0, 50),
      ratio: got, need, px: Math.round(px), weight: wt,
      fg: `rgb(${Math.round(fg.r)},${Math.round(fg.g)},${Math.round(fg.b)})`,
      bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
  }
  return out;
}})()`;

const EXE = process.env.BSI_CHROMIUM
  || ["/opt/pw-browsers/chromium-1194/chrome-linux/chrome", "/opt/pw-browsers/chromium/chrome-linux/chrome"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ ...(EXE ? { executablePath: EXE } : {}), args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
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
  await browser.close(); die("sign-in did not complete — every ratio below would be the sign-in screen");
}

const all = new Map();
/* Text painted over a photograph or a gradient. Not a failure and not a pass — a thing this
   method cannot answer, kept apart so the failing count means what it says. */
const overImage = new Map(); let measured = 0, crashed = 0;
const notArmed = [];   /* --edit routes where the editor never actually opened */
for (const r of routes) {
  try {
    await page.goto(`${SITE}/${r}`, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForTimeout(2200);
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} }));
    /* ARMING EDIT MODE, AND KNOWING WHETHER IT ARMED. 27 August 2026.
       This was `await page.click("#btn-edit").catch(() => {})`, and it was wrong twice over.
       #btn-edit ships with class `hide` and is revealed only where mayEditPage() allows it, so on
       every other route Playwright WAITED THIRTY SECONDS for a hidden element to appear and the
       .catch() threw the timeout away without a word. That is 30 silent seconds per route — a
       71-route --edit run spends 35 minutes looking hung, and arms edit mode on none of the routes
       that do not offer the button. The editor's own chrome was then reported "clean" on routes
       where the editor had never opened, which is not a pass, it is an absence of measurement.
       Press it inside the page, then ask the EDITOR whether it is editing, and count the routes
       where it never armed so the report says so instead of implying coverage it does not have. */
    let armed = false;
    if (EDIT) {
      const pressed = await page.evaluate(() => {
        const b = document.getElementById("btn-edit");
        /* NOT `offsetParent === null`. The edit button is `.edit-fab { position: fixed }`, and a
           fixed-position element has NO offsetParent by specification even when it is plainly on
           screen — so that test called it hidden on all 71 routes and reported "armed on 0". Ask
           for a painted box and a computed style instead. `body.notice-view` and
           `body.public-view` really do hide it, and those are the cases this must still catch. */
        const cs = b ? getComputedStyle(b) : null;
        const box = b ? b.getBoundingClientRect() : null;
        if (!b || !cs || cs.display === "none" || cs.visibility === "hidden" || !box.width || !box.height) return false;
        b.click(); return true;
      });
      if (pressed) {
        await page.waitForTimeout(1600);
        armed = await page.evaluate(() => {
          try { return !!(window.EDIT_LAYER && EDIT_LAYER.editing && EDIT_LAYER.editing()); } catch (e) { return false; }
        });
      }
      if (!armed) notArmed.push(r);
    }
    const rows = await page.evaluate(IN_PAGE);
    measured++;
    let fails = 0;
    for (const x of rows) {
      const bucket = x.overImage ? overImage : all;
      const k = x.overImage ? `${x.fg}|${x.cls}|${x.tag}` : `${x.fg}|${x.bg}|${x.cls}|${x.tag}`;
      if (!bucket.has(k)) bucket.set(k, { ...x, routes: new Set(), n: 0 });
      const e = bucket.get(k); e.routes.add(r); e.n++;
      if (!x.overImage) { if (x.ratio < e.ratio) e.ratio = x.ratio; fails++; }
    }
    process.stdout.write(`  ${String(fails).padStart(4)} below AA  ${r}\n`);
  } catch (e) { crashed++; process.stdout.write(`  CRASH        ${r} — ${String(e.message).slice(0, 70)}\n`); }
}
await browser.close();

const rows = [...all.values()].sort((a, b) => a.ratio - b.ratio);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const L = [`# Contrast sweep\n`,
  `Swept ${measured} of ${routes.length} routes${EDIT ? ` with edit mode on — and it ARMED on ${measured - notArmed.length} of them` : ""}. **${rows.length} distinct colour pairs fall below WCAG AA**, across ${rows.reduce((a, r) => a + r.n, 0)} places.\n`,
  EDIT && notArmed.length ? `\n**Edit mode never opened on ${notArmed.length} route(s)**, so the editor's own chrome was NOT measured there — #btn-edit is hidden wherever \`mayEditPage()\` says the page is not editable. Those routes: ${notArmed.slice(0, 12).map((x) => `\`${x}\``).join(", ")}${notArmed.length > 12 ? ", …" : ""}.\n` : "",
  `The background is the colour actually painted behind the text — every ancestor layer AND every covering overlay composited, not the element's own \`background-color\`. \`gates/render.mjs\` R3 measures \`.btn-primary\` only; everything here is outside it.\n`,
  `\n| Ratio | Needs | Text | Where | Colours |\n|---:|---:|---|---|---|`];
for (const r of rows) L.push(`| **${r.ratio}:1** | ${r.need}:1 | "${r.text}" | \`<${r.tag}${r.cls ? ` class="${r.cls}"` : ""}>\` · ${r.n} places on ${r.routes.size} route(s) | ${r.fg} on ${r.bg} |`);
const oi = [...overImage.values()].sort((a, b) => b.n - a.n);
L.push(`\n## Over a photograph or a gradient — ${oi.reduce((a, r) => a + r.n, 0)} places, NOT counted above\n`);
L.push(`CSS cannot say what colour is behind these, so no ratio is quoted for them. The six directorate headings are here: \`.dp-head\` seats a hero photo and a \`.dp-scrim\` gradient, both \`position:absolute\`, and an earlier version of this sweep called them white-on-cream at 1.18:1 — invisible text on every area page, which a single screenshot disproved. **Judge these by eye or by sampling pixels.**\n`);
L.push(`| Text | Where | Text colour |\n|---|---|---|`);
for (const r of oi) L.push(`| "${r.text}" | \`<${r.tag}${r.cls ? ` class="${r.cls}"` : ""}>\` · ${r.n} places on ${r.routes.size} route(s) | ${r.fg} |`);
fs.writeFileSync(OUT, L.join("\n") + "\n");
console.log(`\n${measured} routes swept, ${rows.length} failing pairs, ${rows.reduce((a, r) => a + r.n, 0)} places below AA; ${oi.reduce((a, r) => a + r.n, 0)} places over an image, not measurable from CSS`);
console.log(`report: ${path.relative(ROOT, OUT)}`);
if (crashed) console.log(`${crashed} route(s) crashed — those prove nothing`);
process.exit(crashed ? 1 : 0);
