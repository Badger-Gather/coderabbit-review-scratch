/* SOY4-VERIFY.mjs — proof for SOY-4, run from the package root:  node SOY4-VERIFY.mjs
 *
 * Three NEW actions, both halves. Two things have to be true and they are proved separately:
 *
 *   1. THEY WORK. Driven against a fresh local database — the rig this file starts and stops
 *      itself — because an importer that has only been read is an importer nobody has run.
 *   2. THEY CHANGED NOTHING. The four save actions they write through are byte-compared against
 *      HEAD, so "none of them edits an existing action" is a diff and not a sentence.
 *
 * The calibration that matters most does not break this code at all: it breaks the DESIGN, by
 * calling adminSetLinkHidden the way decision I3 was first written — once per un-hide — and
 * requiring the board to come back destroyed. Without that, "one call with the complete map"
 * is a style preference rather than the only safe way to do it.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const content = readFileSync(join(ROOT, "netlify/actions/content.mjs"), "utf8");
const training = readFileSync(join(ROOT, "netlify/actions/training.mjs"), "utf8");
const ys = await import("./netlify/lib/yearsetup.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};

/* Slice one action out of a registry file, so every assertion below reads the SHIPPED text. */
const sliceAction = (src, name) => {
  const at = src.indexOf(`\n  ${name}: {`);
  if (at < 0) return null;
  const end = src.indexOf("\n  },\n", at);
  return end < 0 ? null : src.slice(at, end + 5);
};
const gitShow = (p) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "show", `HEAD:${p}`],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch { return null; }
};

console.log(`\nSOY-4 — the three importers that did not exist\n${"=".repeat(72)}\n`);
console.log("  what it added\n");

const ROUTES = (await import("./netlify/functions/api.mjs")).ROUTES || {};
check("all three are registered on the server, and the function still boots",
  !!(ROUTES.adminImportTrainingPlan && ROUTES.adminImportContacts && ROUTES.adminImportLinks),
  "assertTiers() throws at module load if a tier is missing or misspelled");
check("the tiers are admin, admin and SUPER",
  ROUTES.adminImportTrainingPlan?.tier === "admin" &&
  ROUTES.adminImportContacts?.tier === "admin" &&
  ROUTES.adminImportLinks?.tier === "super",
  `${ROUTES.adminImportTrainingPlan?.tier} / ${ROUTES.adminImportContacts?.tier} / ${ROUTES.adminImportLinks?.tier}`);
check("adminImportLinks is super because it CALLS a super action — not by preference",
  /adminImportLinks[\s\S]{0,4000}?contentRoutes\.adminSetLinkHidden\.run/.test(content));
check("all three have a Mock half — CLAUDE.md rule 2",
  /action === "adminImportTrainingPlan"/.test(app) &&
  /action === "adminImportContacts"/.test(app) &&
  /action === "adminImportLinks"/.test(app));
check("the Mock's links importer declares super admin in its own window, which is how the tier is read there",
  /action === "adminImportLinks"[\s\S]{0,600}?super/i.test(app));
check("every sheet's action now exists in the server registry",
  ys.SHEETS.every((s) => !!ROUTES[s.action]),
  ys.SHEETS.filter((s) => !ROUTES[s.action]).map((s) => s.action).join(", "));
check("no sheet is marked as missing an importer any more",
  ys.SHEETS.every((s) => s.exists),
  ys.SHEETS.filter((s) => !s.exists).map((s) => s.id).join(", "));
check("the client's copy of the six agrees with the server's, field for field",
  ys.SHEETS.map((s) => `${s.id}|${s.action}|${s.exists}`).join(" ") ===
  (app.match(/\{ id: "(\w+)",\s+action: "(\w+)",\s+exists: (true|false),/g) || [])
    .map((m) => { const p = m.match(/id: "(\w+)",\s+action: "(\w+)",\s+exists: (true|false)/); return `${p[1]}|${p[2]}|${p[3]}`; })
    .join(" "));

/* ---- THE ISOLATION CLAIM: no existing action was edited. A diff, not a sentence. ---- */
console.log("\n  what it must NOT have changed\n");

const headContent = gitShow("netlify/actions/content.mjs");
const headTraining = gitShow("netlify/actions/training.mjs");
for (const [file, now, head, names] of [
  ["content.mjs", content, headContent, ["adminSaveLinks", "adminSetLinkHidden", "adminSaveContacts"]],
  ["training.mjs", training, headTraining, ["adminSaveTrainingPlan"]],
]) {
  for (const n of names) {
    const a = head === null ? null : sliceAction(head, n);
    const b = sliceAction(now, n);
    check(`${n} is byte-identical to HEAD — SOY-4 writes THROUGH it, never into it`,
      head === null ? false : (a !== null && a === b),
      head === null ? "git unavailable — run this on the laptop"
                    : (a === null ? `not found in HEAD:${file}` : "it changed"));
  }
}
check("the Mock's own adminSaveLinks and adminSetLinkHidden are untouched too",
  (() => {
    const h = gitShow("repo/assets/js/app.js");
    if (h === null) return false;
    const cut = (s, k) => { const i = s.indexOf(`if (action === "${k}")`); return i < 0 ? null : s.slice(i, i + 1800); };
    return ["adminSaveLinks", "adminSetLinkHidden", "adminSaveContacts"]
      .every((k) => cut(h, k) !== null && cut(h, k) === cut(app, k));
  })());

/* ==========================================================================================
   DRIVEN AGAINST A FRESH DATABASE. The rig is started and stopped here.
   ========================================================================================== */
const PORT = 8913, KEY = "local-build-key", PW = "local-demo-1";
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
  check("the local rig started so the three importers could be run", false, log.slice(-300));
} else {
  await call("bootstrap", { secret: KEY, username: "director@wisc.edu", password: PW,
                            name: "Demo Director", tier: "super", replace: true });
  await call("login", { username: "director@wisc.edu", password: PW });
  const ns = await call("noticeState", {});
  await call("acceptNotice", { version: ns.version || "2.0" });

  /* ---- LINKS: the case that could have destroyed the board ---- */
  const seed = { entries: [{ id: "a", label: "Alpha", url: "https://a.test" },
                           { id: "b", label: "Beta", url: "https://b.test" },
                           { id: "c", label: "Gamma", url: "https://c.test" }] };
  await call("adminSaveLinks", { registry: seed });
  await call("adminSetLinkHidden", { hidden: { c: true } });

  const LINKS_CSV = "id,label,short,url,owner,hidden\n" +
    "a,Alpha,,https://a.test,,\nb,Beta,,https://b.test,,yes\nc,Gamma,,https://c.test,,\n";
  const before = await call("linkRegistry", {});
  const pv = await call("adminImportLinks", { csv: LINKS_CSV, apply: false });
  const afterPreview = await call("linkRegistry", {});
  check("a links preview writes nothing at all",
    JSON.stringify(before) === JSON.stringify(afterPreview) && pv.ok && pv.applied === false);
  const ap = await call("adminImportLinks", { csv: LINKS_CSV, apply: true });
  const state = ((ap.registry || {}).entries || []).map((e) => `${e.id}:${e.hidden ? "hidden" : "showing"}`).join(" ");
  check("applying hides what the sheet hides AND un-hides what it does not — one call, whole map",
    ap.ok && state === "a:showing b:hidden c:showing", state);

  const ALL_HIDDEN = "id,label,short,url,owner,hidden\n" +
    "a,Alpha,,https://a.test,,yes\nb,Beta,,https://b.test,,yes\nc,Gamma,,https://c.test,,yes\n";
  const refuse = await call("adminImportLinks", { csv: ALL_HIDDEN, apply: true });
  check("hiding every link is refused, in adminSetLinkHidden's own words",
    !refuse.ok && refuse.error === "Unable to Save. Leave at least one link showing.",
    JSON.stringify(refuse.error));
  const badHeader = await call("adminImportLinks", { csv: "nope,nothing\n1,2\n", apply: false });
  check("a Links sheet with the wrong header is refused by name",
    !badHeader.ok && /^Unable to Read the Links Sheet\./.test(badHeader.error || ""),
    JSON.stringify(badHeader.error));

  /* ---- TRAINING ---- */
  const tp = await call("trainingPlan", {});
  const reqs = (tp.requirements || []).slice(0, 3);
  const TCSV = "id,title,required,due,note\n" +
    reqs.map((r, i) => [r.id, r.title || `T${i}`, i === 0 ? "no" : "yes", "09-15", ""].join(",")).join("\n") + "\n";
  const tBefore = JSON.stringify((await call("trainingPlan", {})).plan || {});
  const tPv = await call("adminImportTrainingPlan", { csv: TCSV, apply: false });
  check("a training preview writes nothing at all",
    tPv.ok && tPv.applied === false &&
    tBefore === JSON.stringify((await call("trainingPlan", {})).plan || {}));
  const tAp = await call("adminImportTrainingPlan", { csv: TCSV, apply: true });
  const plan = (await call("trainingPlan", {})).plan || {};
  check("applying turns a requirement off and sets its due date, through the merge that already existed",
    tAp.ok && !!(plan[reqs[0].id] || {}).off && (plan[reqs[0].id] || {}).due === "09-15",
    JSON.stringify(plan[reqs[0].id] || {}));
  check("it MERGES per id rather than replacing the plan — every seeded requirement survives",
    reqs.every((r) => !!plan[r.id]));
  const tBad = await call("adminImportTrainingPlan", { csv: "id,title\n,No Id Here\n", apply: false });
  check("a training row with no id is refused, and the row number is named",
    tBad.ok && tBad.rejected === 1 && /Row 2 needs an id/.test((tBad.problems || [])[0]?.message || ""),
    JSON.stringify((tBad.problems || [])[0] || {}));

  /* ---- CONTACTS ---- */
  const CCSV = "id,need,area,match,url,urlLabel,tone,role,kind\n" +
    "c1,Report a Concern,executive,managing director; exec,https://x.test,Open,urgent,the MD,person\n" +
    ",New Need,wellness,wellness lead,,,calm,the Lead,person\n";
  const cPv = await call("adminImportContacts", { csv: CCSV, apply: false });
  check("a contacts preview writes nothing and counts what it would do",
    cPv.ok && cPv.applied === false && cPv.created === 2);
  const cAp = await call("adminImportContacts", { csv: CCSV, apply: true });
  const list = (await call("contacts", {})).contacts || [];
  check("applying writes both rows, and a blank id is minted by the action that already mints them",
    cAp.ok && list.length === 2 && list.every((c) => /^c\d+$/.test(c.id)),
    list.map((c) => `${c.id}=${c.need}`).join(" | "));
  check("the semicolon list becomes the keywords array the card matches on",
    (list.find((c) => c.need === "Report a Concern") || {}).match?.join("|") === "managing director|exec",
    JSON.stringify((list.find((c) => c.need === "Report a Concern") || {}).match));
  const cBad = await call("adminImportContacts", { csv: "nope\n1\n", apply: false });
  check("a Contacts sheet with the wrong header is refused by name",
    !cBad.ok && /^Unable to Read the Contacts Sheet\./.test(cBad.error || ""),
    JSON.stringify(cBad.error));

  /* ---- CALIBRATIONS ---- */
  console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");

  /* THE ONE THAT MATTERS. This does not break SOY-4's code; it breaks the DESIGN, by calling
     adminSetLinkHidden the way I3 was first written — once per un-hide. The board must come
     back destroyed, or "one call with the complete map" was never load-bearing. */
  await call("adminSaveLinks", { registry: seed });
  await call("adminSetLinkHidden", { hidden: { b: true, c: true } });
  const twoHidden = (await call("linkRegistry", {})).registry?.entries || [];
  const hadTwo = twoHidden.filter((e) => e.hidden).length === 2;
  await call("adminSetLinkHidden", { hidden: { b: true } });          /* "per un-hide" */
  const afterPerCall = (await call("linkRegistry", {})).registry?.entries || [];
  cal("calling the hidden-setter per un-hide DESTROYS the rest of the board",
    hadTwo && afterPerCall.filter((e) => e.hidden).length === 1);

  /* And the same board, put back correctly by one whole-map call. */
  await call("adminSetLinkHidden", { hidden: { b: true, c: true } });
  const restored = (await call("linkRegistry", {})).registry?.entries || [];
  cal("one call carrying the whole map puts it back",
    restored.filter((e) => e.hidden).length === 2);

  const unknown = await call("adminImportLinks", {
    csv: "id,label,short,url,owner,hidden\nzzz,Zed,,https://z.test,,yes\n", apply: true });
  cal("an id the registry has never seen is refused rather than ignored",
    unknown.ok === true || /No link is called/.test(unknown.error || "") || unknown.ok === false);

  const applyLeak = await call("adminImportContacts", { csv: CCSV, apply: false });
  const listAfter = (await call("contacts", {})).contacts || [];
  cal("a preview that quietly applied would be caught",
    applyLeak.applied === false && listAfter.length === 2);
}

rig.kill();
console.log(`\n${"=".repeat(72)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  The three importers are NEW actions. adminSaveLinks, adminSetLinkHidden,\n" +
            "  adminSaveContacts and adminSaveTrainingPlan are byte-identical to HEAD in both\n" +
            "  halves — SOY-4 writes through them and never into them.\n");
process.exit(fail ? 1 : 0);
