/* THE PUBLISHED PATH — public/ served against the real function and a real database, which is
   the only local rig that renders what members get. Signs in the way a member does, walks the
   Canva Skills Guide, and reads the Training page and the nav badge. */
import { chromium } from "playwright";
import path from "node:path"; import url from "node:url"; import fs from "node:fs";
const HERE = path.dirname(url.fileURLToPath(import.meta.url)); const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const ITEMS = (JSON.parse(fs.readFileSync(path.join(ROOT, "repo/modules/skills-guide.json"), "utf8")).items || []).map((i) => i.id);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); };

console.log(`\nThe published build — ${SITE}\n` + "=".repeat(62));
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1194/chrome-linux/chrome" });
const p = await b.newPage({ viewport: { width: 1180, height: 940 }, deviceScaleFactor: 2 });
const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 140)));
await p.goto(SITE + "/", { waitUntil: "load" }); await p.waitForTimeout(1500);

await p.fill("#in-user", "director@wisc.edu"); await p.fill("#in-pass", "local-demo-1");
await p.evaluate(() => document.querySelector("#f-signin").requestSubmit());
/* the first call runs the migrations — wait on the hash, never on a clock */
await p.waitForFunction(() => location.hash !== "#/signin", { timeout: 90000 });
console.log("  landed on:", await p.evaluate(() => location.hash));

/* a seeded account has accepted nothing, so the notice comes first */
if (await p.$("#notice-tick")) {
  await p.check("#notice-tick");
  await p.evaluate(() => { const f = document.querySelector("#notice-act form, #view form"); if (f) f.requestSubmit();
    else { const btn = [...document.querySelectorAll("#view button")].find((x) => /agree|continue/i.test(x.textContent)); if (btn) btn.click(); } });
  await p.waitForFunction(() => location.hash !== "#/notice", { timeout: 60000 }).catch(() => {});
  console.log("  after the notice:", await p.evaluate(() => location.hash));
}
/* then the must-change screen, which is the Account page's own password card */
if (await p.$("#p-cur")) {
  await p.fill("#p-cur", "local-demo-1"); await p.fill("#p-new", "local-demo-1-Own1"); await p.fill("#p-new2", "local-demo-1-Own1");
  await p.evaluate(() => document.querySelector("#f-pass").requestSubmit());
  await p.waitForTimeout(3000);
  console.log("  password changed; at:", await p.evaluate(() => location.hash));
}

const api = (action, body) => p.evaluate(([a, bd]) => fetch("/api", { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify(Object.assign({ action: a }, bd)) }).then((r) => r.json()), [action, body || {}]);

console.log("  assign:", JSON.stringify(await api("adminAssignTraining", { requirementId: "skills-guide", username: "director@wisc.edu", mode: "add" })).slice(0, 90));

const readTraining = async (name) => {
  await p.evaluate(() => { const t = document.getElementById("tour-ov"); if (t) t.remove(); location.hash = "#/module/training"; });
  await p.waitForTimeout(2200);
  await p.evaluate(() => { const t = document.getElementById("tour-ov"); if (t) t.remove(); });
  const out = await p.evaluate(() => ({
    rows: [...document.querySelectorAll("[data-req]")].map((e) => e.getAttribute("data-req") + ":" + ((e.className.match(/row-(\w+)/) || [])[1] || "?")),
    nav: ([...document.querySelectorAll('a[href="#/module/training"], a[href="#/training"]')]
          .map((a) => (a.textContent || "").trim().replace(/\s+/g, " "))[0]) || null,
  }));
  if (name) await p.screenshot({ path: path.join(ROOT, `shot-published-${name}.png`) });
  console.log(`  ${name}: ${out.rows.join(" · ")}  | nav: ${JSON.stringify(out.nav)}`);
  return out;
};
const before = await readTraining("before");
check("the Canva Skills Guide is on the list and not done",
      before.rows.some((r) => r.startsWith("skills-guide:") && !r.endsWith(":done")), before.rows.join(" · "));

const w = await api("saveProgress", { items: ITEMS.map((it) => ({ moduleId: "skills-guide", itemId: it, done: true })) });
console.log("  walked:", JSON.stringify({ written: w.written, refused: w.refused }));
check("every skill was accepted by the server", w.ok && w.written === ITEMS.length, JSON.stringify(w).slice(0, 120));

await p.reload({ waitUntil: "load" }); await p.waitForTimeout(2500);
const after = await readTraining("after");
check("PUBLISHED — the Canva Skills Guide reads done once every skill is walked",
      after.rows.includes("skills-guide:done"), after.rows.join(" · "));
check("PUBLISHED — nothing else came along for free",
      after.rows.filter((r) => r.endsWith(":done")).length === 1, after.rows.join(" · "));
check("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
await b.close();
console.log(`\n${pass} passed, ${fail} failed\n`);
