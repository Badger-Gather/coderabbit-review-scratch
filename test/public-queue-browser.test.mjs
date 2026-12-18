import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, setSettingRaw } from "./helpers.mjs";
import { playwright, skipUnless, serveSite, signedInPage, rewritten } from "./browser-site.mjs";

let db, site;
before(async () => {
  db = await freshDatabase(); const { handle } = await loadApp(); await seed();
  await setSettingRaw("mail.mode", "paused"); site = await serveSite(handle);
});
after(async () => { await site?.close(); await db?.close(); await closeAdmin(); });

for (const engine of ["chromium", "webkit"]) {
  const opts = { skip: skipUnless(engine) };
  const run = async (fn) => {
    const browser = await playwright[engine].launch();
    try { const s = await signedInPage(browser, "");
      s.hooks["/api/public/bundle"] = ({fetch})=>rewritten(fetch,j=>{j.announcements=[];});
      await fn(s); await s.context.unrouteAll({ behavior: "ignoreErrors" }); }
    finally { await browser.close(); }
  };
  test(`resources append on request, search beyond the first batch and retain focus (${engine})`, opts, () => run(async ({ page, hooks }) => {
    hooks["/api/public/resources"] = () => ({ json: { ok: true, pageSize: 50, total: 31, resources: Array.from({ length: 31 }, (_, i) => ({ id: `r${i}`, name: `Resource ${i}`, summary: i === 30 ? "Needle beyond the first batch" : "Campus resource", categories: [] })), facets: {} } });
    await page.goto(`${site.origin}/resources/`);
    await page.waitForFunction(() => document.querySelectorAll(".resource-card").length === 12);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    assert.equal(await page.locator(".resource-card").count(), 12);
    await page.locator(".res-more").focus();
    await page.locator(".res-more").press("Enter");
    assert.equal(await page.locator(".resource-card").count(), 24);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains("res-more")), true);
    await page.locator(".res-more").click();
    assert.equal(await page.locator(".resource-card").count(), 31);
    assert.equal(await page.locator(".res-more").getAttribute("aria-disabled"), "true");
    await page.locator(".res-filter summary").click();
    await page.locator("#res-search").fill("Needle");
    assert.equal(await page.locator(".resource-card").count(), 1);
    await page.locator(".res-show").click(); await page.locator(".res-clear").click();
    assert.equal(await page.locator(".resource-card").count(), 12);
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains("res-count")), true);
  }));

  test(`Alumni pop-up opens once and preserves answers across close and redraw (${engine})`, opts, () => run(async ({ page, log }) => {
    await page.goto(`${site.origin}/alumni/`);
    await page.locator(".alumni-dialog[open]").waitFor();
    assert.match(await page.locator("#alumni-popup-intro").textContent(), /^Are you a Badger SPILL Alumni\?/);
    await page.locator("#alumni-name").fill("Fictional Alum");
    await page.keyboard.press("Escape");
    await page.locator("#info-body button[aria-haspopup=dialog]").click();
    assert.equal(await page.locator("#alumni-name").inputValue(), "Fictional Alum");
    await page.evaluate(async () => { const m = await import("/assets/js/lib/info-pages.js"); m.renderPageBody("alumni", document.querySelector("#info-body")); });
    await page.waitForFunction(() => document.querySelectorAll(".alumni-dialog").length === 1);
    assert.equal(await page.locator("#alumni-name").inputValue(), "Fictional Alum");
    assert.equal(log.filter((x) => x.action === "alumni.signup").length, 0);
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.activeElement.getAttribute("aria-haspopup")==="dialog");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-haspopup")), "dialog");
  }));

  test(`resource search reaches the end of a catalog larger than 2000 entries (${engine})`, opts, () => run(async ({page,hooks})=>{
    hooks["/api/public/resources"]=({route})=>{
      const n=Number(new URL(route.request().url()).searchParams.get("page"));
      return {json:{ok:true,total:2051,pageSize:50,facets:{},resources:Array.from({length:Math.min(50,2051-(n-1)*50)},(_,i)=>{
        const k=(n-1)*50+i;return {id:`large-${k}`,name:`Catalog Resource ${k}`,summary:k===2050?"Last catalog match":"Campus resource",categories:[]};
      })}};
    };
    await page.goto(`${site.origin}/resources/`);
    await page.waitForFunction(()=>document.querySelectorAll(".resource-card").length===12);
    await page.locator(".res-filter summary").click();await page.locator("#res-search").fill("Last catalog match");
    assert.equal(await page.locator(".resource-card").count(),1);
    assert.match(await page.locator(".resource-card").textContent(),/Catalog Resource 2050/);
  }));

  test(`About links to the editable approved history and back (${engine})`, opts, () => run(async ({ page }) => {
    await page.goto(`${site.origin}/about/`);
    await page.locator('#info-body a[href="/history/"]').click();
    await page.locator(".history-timeline").waitFor();
    assert.match(await page.locator("#info-title").textContent(), /History of Badger SPILL/);
    assert.match(await page.locator(".history-timeline li").first().textContent(), /2009/);
    assert.match(await page.locator(".history-timeline").textContent(), /SPILL volunteers gained more ways to learn, connect/);
    assert.equal(await page.locator('[data-edit-list="panel.history.timeline"]').count(), 1);
    await page.locator('#info-body a[href="/about/"]').click();
    await page.waitForURL("**/about/");
  }));
}
