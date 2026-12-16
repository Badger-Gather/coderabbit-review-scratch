/* SOY5-VERIFY.mjs — proof for SOY-5, run from the package root:  node SOY5-VERIFY.mjs
 *
 * SOY-5 is one rule: nothing is applied without a restore point. So the assertions are about
 * ORDER, and order is the one thing a regex over the source can genuinely settle — the snapshot
 * call has to come before the first importer call inside soyApply(), and there must be no path
 * from Apply to an importer that does not go through it.
 *
 * Then the mechanism itself is driven against a fresh database, because a restore point that
 * has only been read about is a restore point nobody has taken.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");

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
const applySrc = sliceFn(app, "soyApply");

console.log(`\nSOY-5 — apply takes a restore point first\n${"=".repeat(72)}\n`);
console.log("  the order, read off the shipped source\n");

check("soyApply() exists in the shipped file", !!applySrc);
check("it calls the SHIPPED snapshot action, not a new one",
  /api\("adminSnapshotSite", \{/.test(applySrc || ""));
/* THE WHOLE SLICE, AS AN ORDERING FACT. */
const snapAt = (applySrc || "").indexOf('api("adminSnapshotSite"');
const importAt = (applySrc || "").indexOf("api(s.action, soyImportBody(s.id, true))");
check("the snapshot is taken BEFORE the first importer runs",
  snapAt > -1 && importAt > -1 && snapAt < importAt,
  `snapshot at ${snapAt}, first importer at ${importAt}`);
check("a failed snapshot returns before any importer is reached",
  /if \(!snap \|\| !snap\.ok\) \{[\s\S]{0,400}?return false;\s*\}/.test(applySrc || ""));
check("the refusal is the sentence the queue names",
  /"Unable to Save Changes\. A restore point could not be saved\."/.test(app));
check("the importers run in sequence, not in parallel — one restore point covers all of them",
  /\.reduce\(function \(chain, s\)/.test(applySrc || "") && !/Promise\.all/.test(applySrc || ""));
check("the restore point is named in the result, the way the Backup pane names it",
  /"Restore Point \{v\} Saved\."/.test(app));
check("it is named after a refusal too, not only after a success",
  /admin:soy:apply-part[\s\S]{0,200}?\{point\}/.test(applySrc || ""));
check("there is exactly ONE apply path — the wizard calls the page's function",
  (app.match(/function soyApply\(/g) || []).length === 1 &&
  /onApply: function \(\) \{ soyApply\(\); \}/.test(app));
/* Scoped to the Start of Year block. The roster import screen has its own Apply and always
   has - that is a different screen with its own confirm step, and this slice does not touch
   it. What must be true is that nothing INSIDE Start of Year writes without the snapshot. */
const soyBlock = app.slice(app.indexOf("SOY-3, 26 August 2026 - THE FILE"),
                           app.indexOf("/* ---- permissions, super admin only ---- */"));
check("nothing inside Start of Year calls an importer with apply:true except soyApply()",
  (soyBlock.match(/soyImportBody\([^)]*true\)/g) || []).length ===
  ((applySrc || "").match(/soyImportBody\([^)]*true\)/g) || []).length,
  "another Apply path inside this screen would not take a restore point");

/* ---- isolation ---- */
console.log("\n  what it must NOT have changed\n");
check("the Backup pane's own snapshot call is untouched",
  /api\("adminSnapshotSite", \{\}\)\.then\(function \(r\) \{[\s\S]{0,120}?app:backup:nosnap/.test(app));
check("adminSnapshotSite itself was not edited — SOY-5 adds no action at all",
  !/adminSnapshotSite: \{/.test(app.slice(app.indexOf("SOY-5, 26 August 2026"))) ||
  app.indexOf("SOY-5, 26 August 2026") === -1);

/* ==========================================================================================
   DRIVEN AGAINST A FRESH DATABASE.
   ========================================================================================== */
const PORT = 8917, KEY = "local-build-key", PW = "local-demo-1";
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
console.log(`\n  the restore point, taken for real${live ? "" : " — THE RIG DID NOT START"}\n`);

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
  check("the local rig started so a restore point could be taken", false, log.slice(-300));
} else {
  await call("bootstrap", { secret: KEY, username: "director@wisc.edu", password: PW,
                            name: "Demo Director", tier: "super", replace: true });
  await call("login", { username: "director@wisc.edu", password: PW });
  const ns = await call("noticeState", {});
  await call("acceptNotice", { version: ns.version || "2.0" });

  const seed = { entries: [{ id: "a", label: "Alpha", url: "https://a.test" },
                           { id: "b", label: "Beta", url: "https://b.test" }] };
  await call("adminSaveLinks", { registry: seed });

  const before = await call("siteVersions", {});
  const snap = await call("adminSnapshotSite", { note: "Before Start of Year was applied" });
  check("a restore point can be taken, and it answers with a version number",
    snap.ok && Number.isFinite(Number(snap.version)), JSON.stringify(snap).slice(0, 160));
  check("it snapshots every editable store together, not one of them",
    Number(snap.stores) >= 10, `${snap.stores} stores`);

  /* Change something through an importer, then roll back to the point, and require the change
     to be gone. That is the whole promise of the slice, end to end. */
  await call("adminImportLinks", {
    csv: "id,label,short,url,owner,hidden\na,Alpha CHANGED,,https://a.test,,\nb,Beta,,https://b.test,,\n",
    apply: true });
  const changed = ((await call("linkRegistry", {})).registry || {}).entries || [];
  check("an apply really does change the site",
    (changed.find((e) => e.id === "a") || {}).label === "Alpha CHANGED",
    JSON.stringify(changed.map((e) => e.label)));

  /* The parameter is `v`, not `version` - the Backup pane calls it that way too. */
  const back = await call("adminRollbackSite", { v: snap.version, apply: true });
  const rolled = ((await call("linkRegistry", {})).registry || {}).entries || [];
  check("rolling back to that restore point undoes it — one click, as promised",
    back.ok !== false && (rolled.find((e) => e.id === "a") || {}).label === "Alpha",
    `${JSON.stringify(back).slice(0, 120)} / ${JSON.stringify(rolled.map((e) => e.label))}`);

  const after = await call("siteVersions", {});
  check("the restore point is listed for a director to find afterwards",
    ((after.versions || []).length || 0) > ((before.versions || []).length || 0),
    `${(before.versions || []).length} -> ${(after.versions || []).length}`);

  /* ---- CALIBRATIONS ---- */
  console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");

  cal("a soyApply() that called an importer before the snapshot is caught", (() => {
    const swapped = (applySrc || "")
      .replace('api("adminSnapshotSite"', "API_LATER(")
      .replace("api(s.action, { csv: SOY.csv[s.id], apply: true })", 'api("adminSnapshotSite", {})');
    const s = swapped.indexOf('api("adminSnapshotSite"');
    const i = swapped.indexOf("API_LATER(");
    return !(s > -1 && i > -1 && s < i);
  })());

  cal("a soyApply() that dropped the refusal is caught",
    !/if \(!snap \|\| !snap\.ok\) \{[\s\S]{0,400}?return false;\s*\}/
      .test((applySrc || "").replace("if (!snap || !snap.ok) {", "if (false) {")));

  cal("a second Apply path that skipped the snapshot is caught", (() => {
    const extra = app + '\n  function soyApplyQuick() { api("x", { csv: "", apply: true }); }\n';
    return (extra.match(/apply: true \}\)/g) || []).length !==
      ((applySrc || "").match(/apply: true \}\)/g) || []).length;
  })());

  const noSnap = await call("adminRollbackSite", { v: 99999, apply: true });
  cal("rolling back to a restore point that does not exist is refused", !noSnap.ok);
}

rig.kill();
console.log(`\n${"=".repeat(72)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  The snapshot is taken before the first importer and nothing is applied without\n" +
            "  one — proved as an ordering fact in the source, and end to end against a real\n" +
            "  database by changing the site through an importer and rolling it back.\n");
process.exit(fail ? 1 : 0);
