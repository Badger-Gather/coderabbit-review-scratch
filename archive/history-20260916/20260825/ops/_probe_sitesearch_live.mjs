/* _probe_sitesearch_live.mjs — the SAME search question asked of the PUBLISHED build.
 *
 * The folded preview inlines every module file, so an index built from what is in memory looks
 * complete there whatever the code does. The published site fetches per page (routeNeeds), and
 * the gated modules are not on the CDN at all — they come back through api("moduleContent").
 * This drives ops/dev.mjs, which is public/ against the real function and a real database, so
 * what it measures is what a member gets.
 *
 *   node ops/dev.mjs --seed        (in another shell)
 *   SITE=http://127.0.0.1:8888 node ops/_probe_sitesearch_live.mjs
 */
import { chromium } from "playwright";
import { existsSync } from "fs";
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const CHROMIUM = existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined;
const out = [];
const say = (ok, n, d) => { out.push(ok); console.log(`${ok ? "pass" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

const browser = await chromium.launch({ executablePath: CHROMIUM });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const netGET = [], apiPosts = [], errs = [];
page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
page.on("request", (r) => {
  const u = r.url();
  if (r.method() === "GET" && /\/modules\/[^/]+\.json/.test(u)) netGET.push(u.split("/modules/")[1]);
  if (r.method() === "POST" && /\/api$/.test(u)) { try { apiPosts.push(JSON.parse(r.postData() || "{}")); } catch (e) {} }
});

async function search(q) {
  return page.evaluate(async (query) => {
    const btn = document.getElementById("btn-search"); if (btn) btn.click();
    const inp = document.getElementById("search-in"); if (!inp) return { hits: [], err: "no box" };
    inp.value = query; inp.dispatchEvent(new Event("input", { bubbles: true }));
    return null;
  }, q);
}
async function read() {
  return page.evaluate(() => [...document.querySelectorAll("#search-results .search-hit")].map((a) => ({
    kind: (a.querySelector(".search-kind") || {}).textContent || "",
    title: (a.querySelector("strong") || {}).textContent || "",
    href: a.getAttribute("href") || "",
  })));
}

try {
  /* THE GATE, ASKED FIRST AND WITH NO COOKIE: the CDN must not be serving the training file. */
  const anon = await ctx.request.get(SITE + "/modules/compliance.json");
  say(anon.status() >= 400, "L0  compliance.json is not on the CDN for anyone", "HTTP " + anon.status());

  await page.goto(SITE);
  await page.waitForSelector("#in-user", { timeout: 20000 });
  await page.fill("#in-user", "director@wisc.edu");
  await page.fill("#in-pass", "local-demo-1");
  await page.click("#btn-signin");
  /* The first call into pglite migrates the database, so the login round trip runs to about
     ten seconds on a cold server. Waiting on the address rather than on a clock. */
  await page.waitForFunction(() => location.hash !== "#/signin", { timeout: 90000 });
  await page.waitForTimeout(1500);
  /* A seeded account has accepted nothing, so it lands on the notice gate before the app. */
  if (await page.evaluate(() => !!document.getElementById("notice-tick"))) {
    await page.check("#notice-tick");
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      var b = [...document.querySelectorAll("button")].filter((x) => /agree|accept|continue/i.test(x.textContent || ""))[0];
      if (b) b.click();
    });
    await page.waitForTimeout(3000);
  }
  /* The seeded director is must-change, so signing in through the form lands on the account
     page with the password form and never reaches the app. Finish it here. */
  const mustChange = await page.evaluate(() => !!document.getElementById("p-cur"));
  if (mustChange) {
    await page.fill("#p-cur", "local-demo-1");
    await page.fill("#p-new", "local-demo-22a");
    await page.fill("#p-new2", "local-demo-22a");
    await page.evaluate(() => { var f = document.getElementById("f-pass"); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { location.hash = "#/home"; });
    await page.waitForTimeout(1500);
  }
  const signedIn = await page.evaluate(() => !!document.getElementById("btn-search"));
  say(signedIn, "L1  signed in on the published build", mustChange ? "after the required password change" : "directly");
  if (!signedIn) throw new Error("not signed in: " + (await page.evaluate(() => document.body.innerText.slice(0, 200))));

  netGET.length = 0; apiPosts.length = 0;
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.waitForTimeout(1200);
  const beforeGET = netGET.slice();

  await search("name tags");
  await page.waitForTimeout(3000);
  const hits = await read();
  const nt = hits.find((h) => h.title.replace(/\s+/g, " ").trim() === "Name Tags");
  say(!!nt, "L2  'name tags' finds the training section on the PUBLISHED build", nt ? nt.href : `${hits.length} hits: ` + hits.map((h) => h.title).join(" | ").slice(0, 120));
  say(!!nt && nt.href === "#/module/compliance/programming", "L3  …and it links to the chapter", nt ? nt.href : "no hit");

  const fetched = netGET.filter((f) => !beforeGET.includes(f));
  say(fetched.length >= 5, "L4  opening search fetched the page files it did not have", fetched.sort().join(", ").slice(0, 160));
  const gatedCalls = apiPosts.filter((p) => p && p.action === "moduleContent").map((p) => (p.payload || p).id || "?");
  say(gatedCalls.includes("compliance"), "L5  the gated training came through moduleContent, not the CDN", gatedCalls.join(", ") || "none");
  say(!netGET.some((f) => /^(compliance|skills-guide|ai-policy)\.json/.test(f)), "L6  no gated file was requested from the CDN", netGET.filter((f) => /compliance|skills-guide|ai-policy/.test(f)).join(",") || "clean");

  await search("food pantry");
  await page.waitForTimeout(600);
  const fp = await read();
  say(fp.length > 0, "L7  a phrase from the resource library answers too", fp.slice(0, 2).map((h) => h.kind + " / " + h.title).join(" | ").slice(0, 120));

  say(errs.length === 0, "Z   no page errors", errs.slice(0, 2).join(" / ") || "clean");
} catch (e) { say(false, "RUN", String(e).slice(0, 220)); }
await browser.close();
const bad = out.filter((o) => !o).length;
console.log(`\n_probe_sitesearch_live: ${out.length - bad} pass, ${bad} fail  (site ${SITE})`);
