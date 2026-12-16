/* _probe_sitesearch.mjs — evidence for the 21 August 2026 site-search change and the Name Tags
 * figure placement. Not a gate and not wired into ops/check.mjs: it is the reproduction and the
 * must-not-break set for one change, run against a PRISTINE tree and against the patched one so
 * the difference is the evidence rather than the assertion passing on its own.
 *
 *   BSI_ROOT=/path/to/tree node ops/_probe_sitesearch.mjs
 *
 * Prints a line per case and a tally. Its result is its stdout; it exits 0 either way.
 */
import { chromium } from "playwright";
import { existsSync } from "fs";
import { join } from "path";

const ROOT = process.env.BSI_ROOT || process.cwd();
const PREVIEW = join(ROOT, "preview/Badger_Supports_Intranet_PREVIEW.html");
const CHROMIUM = existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const out = [];
const say = (ok, name, detail) => { out.push({ ok, name, detail }); console.log(`${ok ? "pass" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

const browser = await chromium.launch({ executablePath: CHROMIUM });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));

async function search(q) {
  return page.evaluate(async (query) => {
    const btn = document.getElementById("btn-search");
    if (btn) btn.click();
    const inp = document.getElementById("search-in");
    if (!inp) return { err: "no search box" };
    inp.value = query;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 60));
    return {
      hits: [...document.querySelectorAll("#search-results .search-hit")].map((a) => ({
        kind: (a.querySelector(".search-kind") || {}).textContent || "",
        title: (a.querySelector("strong") || {}).textContent || "",
        sub: (a.querySelector(".muted") || {}).textContent || "",
        href: a.getAttribute("href") || "",
      })),
    };
  }, q);
}
async function closeSearch() {
  await page.evaluate(() => { const o = document.getElementById("search-ov"); if (o) o.classList.add("hide"); });
}

try {
  await page.goto("file://" + PREVIEW);
  await page.waitForSelector("#in-user", { timeout: 20000 });
  await page.fill("#in-user", "director@wisc.edu");
  await page.fill("#in-pass", "654321");
  await page.click("#btn-signin");
  await page.waitForSelector("#view", { timeout: 20000 });
  await page.waitForTimeout(1200);

  /* ---- what the change is FOR ---- */
  const a1 = await search("name tags");
  const nt = a1.hits.find((h) => h.title.replace(/\s+/g, " ").trim() === "Name Tags");
  say(!!nt, "A1  'name tags' finds the Name Tags section", nt ? nt.href : `${a1.hits.length} hits: ` + a1.hits.map(h => h.title).join(" | ").slice(0, 110));
  say(!!nt && nt.href === "#/module/compliance/programming", "A2  …and it links to the chapter it is in", nt ? nt.href : "no hit");

  const a3 = await search("tags name");
  say(a3.hits.some((h) => h.title.replace(/\s+/g, " ").trim() === "Name Tags"), "A3  the words in the other order find it too", `${a3.hits.length} hits`);

  const a4 = await search("sticker hierarchy");
  say(a4.hits.some((h) => /Name Tags/.test(h.title)), "A4  two words far apart in one section still match", `${a4.hits.length} hits`);

  const a5 = await search("Replace it only with his agreement");
  const leak = a5.hits.filter((h) => /Replace it only with his agreement/i.test(h.sub + h.title));
  say(leak.length === 0, "A5  a photo brief is NOT searchable", leak.length ? leak[0].title : "clean");

  const a6 = await search("facilitating a Peer Support Group which name tag");
  const quiz = a6.hits.filter((h) => /Which name tag\?/i.test(h.title));
  say(quiz.length === 0, "A6  a quiz question is NOT indexed", quiz.length ? quiz[0].title : "clean");

  /* ---- what must not break ---- */
  const b1 = await search("resources");
  say(b1.hits.length > 0 && b1.hits[0].href === "#/module/resources", "B1  a page still outranks a passage", b1.hits[0] ? b1.hits[0].kind + " / " + b1.hits[0].title + " " + b1.hits[0].href : "none");
  const b2 = await search("people");
  say(b2.hits.length > 0 && b2.hits[0].href === "#/module/people", "B2  'people' still opens with the People page", b2.hits[0] ? b2.hits[0].href : "none");
  const b3 = await search("announcements");
  say(b3.hits.some((h) => h.href === "#/announcements"), "B3  Announcements is still findable", `${b3.hits.length} hits`);
  const b4 = await search("zzzzqqq");
  say(b4.hits.length === 0, "B4  a word on no page still returns nothing", `${b4.hits.length} hits`);

  /* ---- the figure ---- */
  await closeSearch();
  await page.evaluate(() => { location.hash = "#/module/compliance/programming"; });
  await page.waitForTimeout(1400);
  for (let k = 0; k < 6; k++) {
    const moved = await page.evaluate((n) => {
      const b = document.querySelector('#step-slot [data-go="' + n + '"], .step-nav [data-go="' + n + '"]');
      if (!b) return false; b.click(); return true;
    }, k + 1);
    if (!moved) break;
    await page.waitForTimeout(320);
  }
  const head = await page.evaluate(() => (document.querySelector(".step h2") || {}).textContent || "");
  say(/Name Tags/.test(head), "C0  reached the Name Tags step", head.trim().slice(0, 40));

  const geo = await page.evaluate(() => {
    const fig = document.querySelector(".step .sec-fig");
    const body = document.querySelector(".step .step-body");
    const step = document.querySelector(".step");
    if (!fig || !body || !step) return null;
    const f = fig.getBoundingClientRect(), b = body.getBoundingClientRect(), s = step.getBoundingClientRect();
    const cs = getComputedStyle(step);
    const padR = parseFloat(cs.paddingRight), padL = parseFloat(cs.paddingLeft);
    const r = document.createRange();
    const p = body.querySelector("p") || body;
    r.selectNodeContents(p);
    const line = r.getClientRects()[0] || p.getBoundingClientRect();
    return { cls: fig.className, float: getComputedStyle(fig).float, stepDisplay: cs.display,
      f: { l: f.left, r: f.right, t: f.top, b: f.bottom, w: f.width },
      body: { l: b.left, r: b.right, t: b.top }, line: { l: line.left, r: line.right },
      inner: { l: s.left + padL, r: s.right - padR, w: s.width - padL - padR } };
  });
  if (!geo) { say(false, "C1  figure measured", "no figure on the step"); }
  else {
    say(/sec-fig-side/.test(geo.cls), "C1  the figure carries the side placement", geo.cls);
    say(geo.float === "right", "C2  it floats right", geo.float);
    say(Math.abs(geo.f.r - geo.inner.r) < 4, "C3  its right edge meets the step's right edge", `fig ${geo.f.r.toFixed(0)} vs inner ${geo.inner.r.toFixed(0)}`);
    say(geo.line.r <= geo.f.l + 1, "C4  the first line of text stops before the picture", `line right ${geo.line.r.toFixed(0)} vs fig left ${geo.f.l.toFixed(0)}`);
    say(geo.f.w < geo.inner.w * 0.5 + 2, "C5  the picture takes less than half the width", `${geo.f.w.toFixed(0)} of ${geo.inner.w.toFixed(0)}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const geoS = await page.evaluate(() => {
    const fig = document.querySelector(".step .sec-fig"); const body = document.querySelector(".step .step-body");
    const step = document.querySelector(".step");
    if (!fig || !body) return null;
    const f = fig.getBoundingClientRect(), b = body.getBoundingClientRect(), cs = getComputedStyle(step);
    const innerW = step.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    /* "Full width" is measured against the TEXT, not against the step minus its padding —
       the step's box includes a 1px border either side, so subtracting only the padding
       leaves a 2px phantom and the assertion fails on a layout that is exactly right. */
    return { float: getComputedStyle(fig).float, w: f.width, innerW, bodyW: b.width, figBottom: f.bottom, bodyTop: b.top };
  });
  if (geoS) {
    say(geoS.float === "none", "C6  at 390px it does not float", geoS.float);
    say(Math.abs(geoS.w - geoS.bodyW) < 1, "C7  at 390px it is as wide as the text", `${geoS.w.toFixed(1)} vs body ${geoS.bodyW.toFixed(1)}`);
    say(geoS.figBottom <= geoS.bodyTop + 1, "C8  at 390px it sits above the text", `${geoS.figBottom.toFixed(0)} vs ${geoS.bodyTop.toFixed(0)}`);
  } else say(false, "C6-C8  measured at 390px", "no figure");

  say(errs.length === 0, "Z   no page errors during the run", errs.slice(0, 2).join(" / ") || "clean");
} catch (e) {
  say(false, "RUN", String(e).slice(0, 200));
}
await browser.close();
const bad = out.filter((o) => !o.ok).length;
console.log(`\n_probe_sitesearch: ${out.length - bad} pass, ${bad} fail  (root ${ROOT})`);
