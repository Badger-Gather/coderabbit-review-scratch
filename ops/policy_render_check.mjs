/* Render check for the Policy Index fifth pass (14 November 2026), against the
 * rig: the detail header carries no Next review and no "Ours", the governing
 * document opens from an icon-only link, the area tag is not a pill, and the
 * citations the corpus actually uses render as links that go where they say.
 *
 * Run against a seeded rig (ops/dev.mjs + ops/policy_seed.mjs):
 *   SITE=http://127.0.0.1:8888 node ops/policy_render_check.mjs
 */
import { chromium } from "playwright";

const SITE = (process.env.SITE || "http://127.0.0.1:8888").replace(/\/$/, "");
let cookie = "";
async function call(action, body = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const sc = res.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  return res.json();
}
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  ", name); }
  else { fail++; console.log("  FAIL", name, extra); }
}

await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
await call("acceptNotice", {});
const list = await call("policyList", {});
const byCitation = (c) => list.entries.find((e) => e.citation === c);
const byTitle = (t) => list.entries.find((e) => e.title.startsWith(t));
const polI = byCitation("Board Policy I"), polVI = byCitation("Board Policy VI");
const polXVI = byCitation("Board Policy XVI"), polXXIV = byCitation("Board Policy XXIV");
const polXXVII = byCitation("Board Policy XXVII"), bylaws = byTitle("Bylaws");
check("register readable (seed present)", !!(polI && polVI && polXVI && polXXIV && polXXVII && bylaws));
const got = await call("policyGet", { id: polI.id });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("bsi_tour_seen", "1"); } catch (e) {} });
const page = await ctx.newPage();
await page.goto(SITE + "/", { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.locator('input[type="email"], input[name="email"], input[autocomplete="username"]').first().fill("director@wisc.edu");
await page.getByRole("button", { name: /continue/i }).first().click();
await page.waitForTimeout(1200);
await page.locator('input[type="password"]').first().fill("local-demo-1");
await page.getByRole("button", { name: /sign in/i }).first().click();
await page.waitForTimeout(2000);
/* the demo account is first asked to replace its starting password; "Not
   Now" is the user's own way past it, and it releases the dialog's pin on
   the page so the page can scroll to the cited article */
const pwDlg = page.locator("#pw-dlg");
if (await pwDlg.evaluate((d) => d.open).catch(() => false)) {
  await pwDlg.getByRole("button", { name: /not now/i }).click();
  await page.waitForTimeout(600);
}

await page.goto(`${SITE}/#/module/policies/${polI.id}`, { waitUntil: "networkidle" });
await page.waitForSelector(".pol-read", { timeout: 20000 });
await page.waitForTimeout(600);

const head = await page.evaluate(() => {
  const bar = document.querySelector(".pol-bar");
  const chip = document.querySelector(".pol-cat-chip");
  const doc = document.querySelector(".pol-doc-link");
  const badge = document.querySelector(".pol-badge-own");
  const cs = chip ? getComputedStyle(chip) : null;
  return {
    barText: bar ? bar.innerText : "",
    chipText: chip ? chip.innerText.trim() : "",
    chipBg: cs ? cs.backgroundColor : "",
    chipMarginLeft: cs ? cs.marginLeft : "",
    docText: doc ? doc.innerText.trim() : "(missing)",
    docLabel: doc ? doc.getAttribute("aria-label") : "",
    docTitle: doc ? doc.getAttribute("title") : "",
    docHref: doc ? doc.getAttribute("href") : "",
    badgeText: badge ? badge.innerText.trim() : "(missing)",
  };
});
check("header shows no Next review", !/next review/i.test(head.barText));
check("header shows no \u201COurs\u201D", !/\bours\b/i.test(head.barText));
check("own badge reads Badger Supports", head.badgeText === "Badger Supports", head.badgeText);
check("document link is icon-only", head.docText === "", JSON.stringify(head.docText));
check("document link is named (aria-label)", head.docLabel === "Open the governing document", head.docLabel);
check("document link tooltip matches", head.docTitle === "Open the governing document", head.docTitle);
check("document link opens the governing document", head.docHref === got.entry.source_url, head.docHref);
check("area tag names the area", head.chipText === polI.category, head.chipText);
check("area tag is not a pill (no ground of its own)", head.chipBg === "rgba(0, 0, 0, 0)" || head.chipBg === "transparent", head.chipBg);

const cites = await page.evaluate(() =>
  [...document.querySelectorAll(".pol-body a.pol-cite-link")].map((a) => ({
    text: a.innerText, href: a.getAttribute("href"), anchor: a.getAttribute("data-pol-anchor"),
    deco: getComputedStyle(a).textDecorationLine,
  })));
const bylawCite = cites.find((c) => c.text === "Bylaws Article V.V");
check("Bylaws Article V.V renders as a link", !!bylawCite, JSON.stringify(cites));
check("it goes to the Bylaws entry", bylawCite && bylawCite.href === `#/module/policies/${bylaws.id}`, bylawCite && bylawCite.href);
check("it carries the article anchor", bylawCite && bylawCite.anchor === "article-v", bylawCite && bylawCite.anchor);
check("the citation link is underlined", bylawCite && bylawCite.deco.includes("underline"), bylawCite && bylawCite.deco);
const xxvii = cites.find((c) => c.text === "Policy XXVII");
check("Policy XXVII renders as a link to its entry", !!xxvii && xxvii.href === `#/module/policies/${polXXVII.id}`, JSON.stringify(xxvii));

/* follow the Bylaws citation: the cited page opens on the cited article */
/* a real click through the app's own event path (the citation sits deep in
   a long policy, inside the app's own scroll pane) */
await page.locator("#pol-detail .pol-body-card a.pol-cite-link", { hasText: "Bylaws Article V.V" }).first()
  .evaluate((el) => el.click());
await page.waitForFunction((id) => location.hash === `#/module/policies/${id}`, bylaws.id, { timeout: 15000 });
await page.waitForSelector(".pol-read", { timeout: 20000 });
await page.waitForTimeout(800);
const landed = await page.evaluate(() => {
  const h = document.querySelector('#pol-detail .pol-body [data-anchor="article-v"]');
  if (!h) return { found: false };
  const r = h.getBoundingClientRect();
  return { found: true, text: h.innerText.trim(), top: r.top, bottom: r.bottom };
});
check("the Bylaws page carries the Article V heading anchor", landed.found, JSON.stringify(landed));
check("the page opens on the cited article", landed.found && landed.top < 900 && landed.bottom > 0, JSON.stringify(landed));

/* the short-form citations on Board Policy VI */
await page.goto(`${SITE}/#/module/policies/${polVI.id}`, { waitUntil: "networkidle" });
await page.waitForSelector(".pol-read", { timeout: 20000 });
await page.waitForTimeout(600);
const citesVI = await page.evaluate(() =>
  [...document.querySelectorAll(".pol-body a.pol-cite-link")].map((a) => ({ text: a.innerText, href: a.getAttribute("href") })));
check("Policy XVI renders as a link to its entry",
  citesVI.some((c) => c.text === "Policy XVI" && c.href === `#/module/policies/${polXVI.id}`), JSON.stringify(citesVI));
check("Policy XXIV renders as a link to its entry",
  citesVI.some((c) => c.text === "Policy XXIV" && c.href === `#/module/policies/${polXXIV.id}`), JSON.stringify(citesVI));
check("Bylaws Article VII renders as a link to the Bylaws entry",
  citesVI.some((c) => c.text === "Bylaws Article VII" && c.href === `#/module/policies/${bylaws.id}`), JSON.stringify(citesVI));

await browser.close();
console.log(`\nRENDER CHECK: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
