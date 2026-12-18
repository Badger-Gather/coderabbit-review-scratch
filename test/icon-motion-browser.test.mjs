/* Icon motion in a real browser: a marked icon never moves for appearing on screen, for hover or for
 * keyboard focus. A click plays the single marked icon closest to the click point — the icon clicked
 * on, or the nearest one when the click lands away from every icon — and no other. A re-rendered icon
 * stays still until it is clicked. Static icons never move. Fictional fixture only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { playwright, skipUnless, serveSite } from "./browser-site.mjs";

let site;

before(async () => {
  site = await serveSite(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
});
after(async () => { if (site) await site.close(); });

const FIXTURE = `<!doctype html>
<html><head><meta charset="utf-8"><title>Icon motion fixture</title>
<link rel="stylesheet" href="/assets/css/base.css">
<style>
  body { font-family: sans-serif; margin: 24px; }
  button { margin: 10px; padding: 14px; }
  [data-slot] { display: inline-block; }
</style>
<script>
  window.__starts = [];
  document.addEventListener("animationstart", (e) => {
    const svg = e.target.closest && e.target.closest("svg[data-i]");
    if (svg && String(e.animationName).startsWith("i-")) {
      const holder = svg.closest("[data-slot]");
      window.__starts.push({ slot: holder ? holder.dataset.slot : "", icon: svg.dataset.i, animation: e.animationName });
    }
  }, true);
  window.__resetStarts = () => { window.__starts = []; };
</script>
</head><body>
<main>
  <p id="plain">Plain area</p>
  <button id="multi" type="button">
    <span data-slot="check"></span><span data-slot="bell"></span><span data-slot="help"></span><span class="words">Multi action</span>
  </button>
  <div id="slot"></div>
  <button id="icon-only" type="button" aria-label="Refresh the fixture">
    <span data-slot="refreshOnly"></span>
  </button>
  <button id="text-control" type="button">
    <span data-slot="refreshText"></span><span class="words">Refresh with words</span>
  </button>
</main>
<script type="module">
  import { iconSvg } from "/shared/icons.mjs";
  import "/assets/js/lib/dom.js";
  const put = (slot, name) => { document.querySelector('[data-slot="' + slot + '"]').innerHTML = iconSvg(name, { size: 28 }); };
  put("check", "check"); put("bell", "bell"); put("help", "help");
  put("refreshOnly", "refresh"); put("refreshText", "refresh");
  window.__renderSlot = () => {
    document.querySelector("#slot").innerHTML = '<button id="rerendered" type="button"><span data-slot="send"></span><span class="words">Send the fixture</span></button>';
    document.querySelector('[data-slot="send"]').innerHTML = iconSvg("send", { size: 28 });
  };
  window.__renderSlot();
</script>
</body></html>`;

async function openFixture(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, ...options });
  await context.route("**/probe", (route) => route.fulfill({ status: 200, contentType: "text/html", body: FIXTURE }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${site.origin}/probe`);
  await page.waitForSelector("svg[data-i='send']");
  return { context, page, errors };
}

const starts = (page) => page.evaluate(() => window.__starts);
const reset = (page) => page.evaluate(() => window.__resetStarts());
const bySlot = (rows, slot) => rows.filter((r) => r.slot === slot);
const centre = async (page, selector) => {
  const box = await page.locator(selector).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

for (const name of ["chromium", "webkit"]) {
  test(`icon motion is click-only (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page, errors } = await openFixture(browser);
      await page.waitForTimeout(1100);
      assert.deepEqual(await starts(page), [], "no icon moves when it appears on screen");
      assert.equal(await page.locator("svg[data-i='help']").getAttribute("data-i-motion"), null, "a static icon is not marked for motion");

      const bellAt = await centre(page, "svg[data-i='bell']");
      await page.mouse.move(bellAt.x, bellAt.y);
      await page.waitForTimeout(250);
      assert.deepEqual(await starts(page), [], "hovering a marked icon moves nothing");

      const wordsAt = await centre(page, "#multi .words");
      await page.mouse.move(wordsAt.x, wordsAt.y);
      await page.waitForTimeout(250);
      assert.deepEqual(await starts(page), [], "hovering a control's words moves nothing");

      await page.focus("#icon-only");
      await page.waitForTimeout(250);
      assert.deepEqual(await starts(page), [], "keyboard focus on an icon-only control moves nothing");

      await page.focus("#text-control");
      await page.waitForTimeout(250);
      assert.deepEqual(await starts(page), [], "keyboard focus on a control with visible words moves nothing");

      await page.mouse.click(bellAt.x, bellAt.y);
      await page.waitForTimeout(250);
      const clicked = await starts(page);
      assert.ok(bySlot(clicked, "bell").length >= 1, "a click on the bell plays the bell");
      assert.equal(clicked.filter((r) => r.slot !== "bell").length, 0, "that click moves no other icon");

      await reset(page);
      const plainAt = await centre(page, "#plain");
      const closest = await page.evaluate(([x, y]) => {
        let best = null, bestD = Infinity;
        for (const svg of document.querySelectorAll("svg[data-i][data-i-motion='play']")) {
          const r = svg.getBoundingClientRect();
          const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
          const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
          const d = Math.hypot(dx, dy);
          if (d < bestD) { bestD = d; best = svg.closest("[data-slot]").dataset.slot; }
        }
        return best;
      }, [plainAt.x, plainAt.y]);
      await page.mouse.click(plainAt.x, plainAt.y);
      await page.waitForTimeout(250);
      const far = await starts(page);
      assert.ok(far.length >= 1, "a click away from every icon still plays one icon");
      assert.ok(far.every((r) => r.slot === closest), `that click plays only the closest icon (${closest}) and no other`);

      await reset(page);
      await page.evaluate(() => window.__renderSlot());
      await page.waitForTimeout(1100);
      assert.deepEqual(await starts(page), [], "a fresh render of the send icon does not move it");
      const sendAt = await centre(page, "svg[data-i='send']");
      await page.mouse.click(sendAt.x, sendAt.y);
      await page.waitForTimeout(250);
      const sent = await starts(page);
      assert.ok(bySlot(sent, "send").length >= 1, "a click on the re-rendered send icon plays it");
      assert.equal(sent.filter((r) => r.slot !== "send").length, 0, "that click moves no other icon");

      assert.deepEqual(errors, [], "no script errors");
      await context.close();
    } finally { await browser.close(); }
  });

  test(`icon motion is still for reduced motion (${name})`, { skip: skipUnless(name) }, async () => {
    const browser = await playwright[name].launch();
    try {
      const { context, page } = await openFixture(browser, { reducedMotion: "reduce" });
      await page.waitForTimeout(1100);
      assert.deepEqual(await starts(page), [], "no icon animation starts when reduced motion is requested");
      const bellAt = await centre(page, "svg[data-i='bell']");
      await page.mouse.click(bellAt.x, bellAt.y);
      await page.waitForTimeout(250);
      assert.deepEqual(await starts(page), [], "a click starts no icon animation when reduced motion is requested");
      await context.close();
    } finally { await browser.close(); }
  });
}
