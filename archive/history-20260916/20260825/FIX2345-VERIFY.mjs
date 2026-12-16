/* FIX2345-VERIFY.mjs — proof for the four data-source fixes, run from the package root.
 *
 * Fixes 2, 3, 4 and 5 are one defect class arriving in four places, which is the fix document's
 * own closing thesis: a store with TWO possible sources — a kv override and a published module
 * file — and code that reads whichever one it happened to be written next to.
 *
 *   2  the Start of Year prefetch tested an address SOY-6 renamed away, so nothing was fetched
 *   3  the resources download read the kv store while the site displays the module file
 *   4  the SPILL card was removed when the registry could not be READ, not when it was empty
 *   5  the contacts store is a bare array and the importer read it as an object
 *
 * Fixes 3 and 5 are driven against a fresh database, because both are about numbers a director
 * reads off a screen and both were wrong in ways only running them showed.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const content = readFileSync(join(ROOT, "netlify/actions/content.mjs"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};
const sliceFn = (src, name) => {
  const at = src.indexOf(`  function ${name}(`);
  if (at < 0) return null;
  let depth = 0, end = -1;
  for (let k = src.indexOf("{", at); k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}") { depth--; if (depth === 0) { end = k + 1; break; } }
  }
  return end < 0 ? null : src.slice(at, end);
};

console.log(`\nFixes 2–5 — one defect class in four places\n${"=".repeat(70)}\n`);

/* ---------------------------------------------------------------- FIX 2 */
console.log("  2 · the prefetch names the address the screen actually has\n");
check("routeNeeds tests `yearsetup`, the id SOY-6 gave the pane",
  /if \(page === "admin" && parts\[1\] === "yearsetup"\) \{/.test(app));
check("and no longer tests the address that is now only a redirect",
  !/parts\[1\] === "yearsetup-new"/.test(app));
check("the branch still names all three files the screen counts from",
  /parts\[1\] === "yearsetup"\) \{[\s\S]{0,300}?want\("link-registry"\)[\s\S]{0,120}?want\("contacts"\)[\s\S]{0,120}?want\("resources"\)/.test(app));
check("the contacts sheet makes sure of its source before reading it",
  /if \(id === "contacts"\) \{[\s\S]{0,900}?return ensureData\("contacts"\)\.then/.test(app));
check("it falls back to SRV_CONTACTS, which is where the boot payload puts the server's copy",
  /SRV_CONTACTS && SRV_CONTACTS\.length \? SRV_CONTACTS : null/.test(app));
check("an unreadable source returns null, which is what makes the download refuse by name",
  /if \(!list\) return null;/.test(app) && /if \(!reg \|\| !reg\.entries\) return null;/.test(app));
check("the links sheet got the same audit",
  /if \(id === "links"\) \{[\s\S]{0,900}?return ensureData\("link-registry"\)\.then/.test(app));

/* ---------------------------------------------------------------- FIX 3 */
console.log("\n  3 · the resources sheet reads what the screen displays\n");
check("the download sends `current` — the module file the site is showing",
  /api\("adminResourcesCsv", cur \? \{ current: cur \} : \{\}\)/.test(app));
check("there is ONE place that decides what an importer is sent",
  (app.match(/function soyImportBody\(/g) || []).length === 1);
check("the preview and the apply both go through it, so the diff cannot use a different baseline",
  /api\(meta\.action, soyImportBody\(id, false\)\)/.test(app) &&
  /api\(s\.action, soyImportBody\(s\.id, true\)\)/.test(app));
check("and only resources carries `current` — every other area's importer reads its own store",
  /if \(id === "resources"\) \{[\s\S]{0,200}?body\.current = cur;/.test(sliceFn(app, "soyImportBody") || ""));

/* ---------------------------------------------------------------- FIX 4 */
console.log("\n  4 · a card is never removed because a fetch failed\n");
const slot = sliceFn(app, "dpLinkSlot") || "";
const paint = sliceFn(app, "dpLinkPaint") || "";
check("dpLinkSlot reads the resolved value instead of assuming success",
  /\.then\(function \(ok\) \{/.test(slot) && /if \(ok\) \{ dpLinkPaint\(id, opts, true\); return; \}/.test(slot));
check("the dead rejection handler is gone — ensureData never rejects",
  !/, function \(\) \{\}\)/.test(slot));
check("it retries once, which works because ensureData clears its pending entry on settle",
  (slot.match(/ensureData\("link-registry"\)/g) || []).length === 2);
check("dpLinkPaint takes `readable` and returns early when the registry could not be read",
  /function dpLinkPaint\(id, opts, readable\)/.test(paint) && /if \(readable === false\) return;/.test(paint));
check("the card is still removed when the registry WAS read and holds nothing — the rule survives",
  /if \(card && card\.id === "home-spill"\) card\.remove\(\); else box\.remove\(\);/.test(paint));
check("no console.* was left in shipped JS — build_public refuses to publish over one",
  !/console\.(warn|log|error)/.test(slot + paint));
check("the directorate-card twin got the same treatment",
  /ensureData\("link-registry"\)\.then\(function \(ok\) \{ if \(ok\) paintDirCardLinks\(\); \}\);/.test(app));

/* ---------------------------------------------------------------- FIX 5, source */
console.log("\n  5 · the contacts store is a bare array, in both halves\n");
check("the server reads it as an array, and accepts the object shape too",
  /const curList = Array\.isArray\(stored\) \? stored/.test(content));
check("and `removed` is counted off that same list",
  /const removed = curList\s*\n?\s*\.filter/.test(content));
check("the Mock has the same shape guard", /Array\.isArray\(s\.contacts\) \? s\.contacts/.test(app));
check("`kind` is normalised before comparing, mirroring the save's own rule, on both halves",
  /const asStored = \(k\) => \(String\(k \|\| ""\) === "external" \? "external" : ""\);/.test(content) &&
  /var asStored = function \(k\) \{ return String\(k \|\| ""\) === "external" \? "external" : ""; \};/.test(app));
check("the client is unchanged — DATA.contacts genuinely IS the module-file shape",
  /\(\(DATA\.contacts \|\| \{\}\)\.contacts\)/.test(app));

/* ================================================================ driven ==== */
const PORT = 8921, KEY = "local-build-key", PW = "local-demo-1";
const rig = spawn("node", [join(ROOT, "ops", "dev.mjs"), "--seed"],
  { env: { ...process.env, PORT: String(PORT), BOOTSTRAP_SECRET: KEY }, stdio: ["ignore", "pipe", "pipe"] });
let log = "";
rig.stdout.on("data", (d) => { log += d; });
rig.stderr.on("data", (d) => { log += d; });
const until = Date.now() + 60000;
while (Date.now() < until && !/the site is at/.test(log)) {
  await new Promise((r) => setTimeout(r, 400));
  if (rig.exitCode !== null) break;
}
const live = /the site is at/.test(log);
console.log(`\n  driven against a fresh database${live ? "" : " — THE RIG DID NOT START"}\n`);

let jar = "";
const call = async (action, body) => {
  const r = await fetch(`http://127.0.0.1:${PORT}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...body }) });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) jar = sc.map((c) => c.split(";")[0]).join("; ");
  return r.json();
};

if (!live) {
  check("the local rig started", false, log.slice(-300));
} else {
  await call("bootstrap", { secret: KEY, username: "director@wisc.edu", password: PW,
                            name: "Demo Director", tier: "super", replace: true });
  await call("login", { username: "director@wisc.edu", password: PW });
  const ns = await call("noticeState", {});
  await call("acceptNotice", { version: ns.version || "2.0" });

  /* ---- FIX 5: the count that should have warned ---- */
  const CSV = "id,need,area,match,url,urlLabel,tone,role,kind\n" +
    "c1,Report a Concern,executive,md,https://x.test,Open,urgent,the MD,person\n" +
    "c2,Ask about training,training,lead,,,calm,the Lead,person\n";
  await call("adminImportContacts", { csv: CSV, apply: true });
  const seeded = ((await call("contacts", {})).contacts || []).length;
  check("two contacts are in the store to diff against", seeded === 2, String(seeded));

  const oneRow = "id,need,area,match,url,urlLabel,tone,role,kind\n" +
    "c1,Report a Concern,executive,md,https://x.test,Open,urgent,the MD,person\n";
  const pv = await call("adminImportContacts", { csv: oneRow, apply: false });
  check("dropping a row from the sheet is reported as ONE REMOVED — the count that warns",
    pv.ok && (pv.preview || {}).removed?.length === 1,
    `created ${pv.created} updated ${pv.updated} unchanged ${pv.unchanged} removed ${(pv.preview || {}).removed?.length}`);
  check("and the row that stayed is reported unchanged, not created",
    pv.unchanged === 1 && pv.created === 0,
    `created ${pv.created} unchanged ${pv.unchanged}`);

  /* ---- FIX 3: the resources diff, with and without a baseline ---- */
  const cur = { items: [{ id: "r1", name: "Alpha" }, { id: "r2", name: "Beta" }] };
  const csvR = await call("adminResourcesCsv", { current: cur });
  check("adminResourcesCsv builds the file from `current` when it is given one",
    csvR.ok && String(csvR.csv || "").split("\n").filter(Boolean).length === 3,
    `${String(csvR.csv || "").split("\n").filter(Boolean).length - 1} rows`);
  const noBase = await call("adminResourcesCsv", {});
  check("and reads the empty kv store when it is not — the defect, still there to see",
    noBase.ok === false || String(noBase.csv || "").split("\n").filter(Boolean).length <= 1,
    JSON.stringify(noBase).slice(0, 100));
  const diffWith = await call("adminImportResources", { csv: csvR.csv, current: cur, apply: false });
  check("sending the same baseline to the importer makes the diff honest — nothing created",
    diffWith.ok && (diffWith.preview || {}).added?.length === 0,
    JSON.stringify(diffWith.preview || diffWith.error).slice(0, 140));
  const diffWithout = await call("adminImportResources", { csv: csvR.csv, apply: false });
  check("sending it WITHOUT the baseline would have reported every record as created",
    !diffWithout.ok || (diffWithout.preview || {}).added?.length === 2,
    JSON.stringify(diffWithout.preview || diffWithout.error).slice(0, 140));

  /* ---- CALIBRATIONS ---- */
  console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");
  cal("a contacts importer reading the store as an object is caught", (() => {
    const stored = [{ id: "c1" }, { id: "c2" }];
    const wrong = (stored.contacts || []).length;         /* the old code */
    const right = (Array.isArray(stored) ? stored : []).length;
    return wrong === 0 && right === 2;
  })());
  cal("a routeNeeds predicate naming a dead address is caught",
    !/parts\[1\] === "yearsetup"\)/.test('if (page === "admin" && parts[1] === "yearsetup-new") {'));
  cal("a dpLinkPaint that ignores `readable` is caught",
    !/if \(readable === false\) return;/.test(paint.replace("if (readable === false) return;", "")));
  cal("a console.* put back into the links code is caught",
    /console\.(warn|log|error)/.test(slot + "\nconsole.warn('x');"));
  cal("an importer sent no baseline when it needs one is caught",
    !/body\.current = cur;/.test((sliceFn(app, "soyImportBody") || "").replace("body.current = cur;", "")));
}

rig.kill();
console.log(`\n${"=".repeat(70)}\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
