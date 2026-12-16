/* SEC1 scratch — run ops/p17_storedtext.mjs against trees this script builds.
 *
 *   node docs/audit/2026-08-28/sec1/mutate.mjs before   the two sources as HEAD has them
 *   node docs/audit/2026-08-28/sec1/mutate.mjs mutate   the fix, broken one way at a time
 *
 * Each run copies ops/where.mjs and ops/p17_storedtext.mjs into a throwaway tree beside a copy of
 * repo/assets/js/app.js and netlify/actions/content.mjs, so the check under test is the one that
 * ships and only the sources move. Nothing in the worktree is touched.
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const APP = "repo/assets/js/app.js";
const CONTENT = "netlify/actions/content.mjs";
const MODE = process.argv[2] || "before";

const head = (p) => execFileSync("git", ["show", `HEAD:${p}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const now = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

function tree(app, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sec1-"));
  for (const rel of [APP, CONTENT, "ops/where.mjs", "ops/p17_storedtext.mjs"]) {
    fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
  }
  fs.writeFileSync(path.join(dir, APP), app);
  fs.writeFileSync(path.join(dir, CONTENT), content);
  for (const rel of ["ops/where.mjs", "ops/p17_storedtext.mjs"]) {
    fs.writeFileSync(path.join(dir, rel), now(rel));
  }
  return dir;
}

function runCheck(dir) {
  try {
    return execFileSync("node", [path.join(dir, "ops", "p17_storedtext.mjs")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) { return String((e.stdout || "") + (e.stderr || "")); }
}

const fails = (out) => out.split("\n").filter((l) => /^ FAIL /.test(l)).map((l) => l.replace(/^ FAIL\s+/, ""));

/* THE REPRODUCTION. The two sources exactly as HEAD has them, plus one thing and nothing else:
   the definitions of plainOnly/hasMarkup, so the check can load at all. Nothing calls them —
   `edt()` is the shipped one, `checkResources` is the shipped one, both halves of the link save
   are the shipped ones — so what this measures is the tree as it was published on 30 August,
   with the scaffolding the check needs and none of the fix. */
const SCAFFOLD = `
  function plainOnly(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
  }
  function hasMarkup(v) {
    var s = String(v == null ? "" : v);
    return plainOnly(s) !== s;
  }
`;
const ESC_ANCHOR = `  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
`;
const FMT_ANCHOR = `function fmt(key, tpl, vars) {
  return String(tpl).replace(/\\{(\\w+)\\}/g, (m, n) => (vars && vars[n] != null ? String(vars[n]) : m));
}
`;

if (MODE === "before") {
  const a = head(APP), c = head(CONTENT);
  if (!a.includes(ESC_ANCHOR) || !c.includes(FMT_ANCHOR)) {
    console.log("the scaffolding anchors are not in HEAD — this script needs updating");
    process.exit(0);
  }
  console.log("THE TREE AS PUBLISHED (HEAD), with only plainOnly/hasMarkup added so the check loads.");
  console.log("Nothing calls them: edt(), checkResources and both link saves are the shipped ones.\n");
  console.log(runCheck(tree(a.replace(ESC_ANCHOR, ESC_ANCHOR + SCAFFOLD),
                            c.replace(FMT_ANCHOR, FMT_ANCHOR + SCAFFOLD))));
  process.exit(0);
}

/* ---- the mutations ----
   Each is a single edit to the SHIPPED fix, and each names the assertions that must go red. A
   check nobody has broken on purpose is a check nobody has tested. */
const app = now(APP), content = now(CONTENT);
const swap = (src, from, to, where) => {
  if (!src.includes(from)) throw new Error(`mutation anchor not found in ${where}: ${from.slice(0, 60)}`);
  return src.replace(from, to);
};

const MUTATIONS = [
  ["the helper stops cleaning its default, exactly as it shipped before today",
   () => [swap(app, 'return (markup || typeof text !== "string") ? text : plainOnly(text);',
                     "return text;", "app.js"), content]],
  ["the helper removes whole tags but leaves a stray bracket, the half that was always missing",
   () => [swap(app, 'return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");',
                    'return String(s == null ? "" : s).replace(/<[^>]*>/g, "");', "app.js"), content]],
  ["the helper deletes everything it is given",
   () => [swap(app, 'return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");',
                    'return "";', "app.js"), content]],
  ["a call site that needs markup stops asking for it",
   () => [swap(app, `edt("app:area:div-id-area-own-div", '<div id="area-own"></div>', true)`,
                    `edt("app:area:div-id-area-own-div", '<div id="area-own"></div>')`, "app.js"), content]],
  ["the server stops checking a resource name",
   () => [app, swap(content, "if (hasMarkup(it.name)) return `${where} ` + fmt(\"srv:resources:no-markup-in-the-name\", \"cannot have < or > in its name.\");",
                    "", "content.mjs")]],
  ["the demo half stops checking a resource name — the two halves disagree",
   () => [swap(app, 'if (hasMarkup(it.name)) return wh + " " + fmt("srv:resources:no-markup-in-the-name", "cannot have < or > in its name.");',
                    "", "app.js"), content]],
  ["the server stops checking a link label",
   () => [app, swap(content, "if (!badLabel && hasMarkup(e.label)) badLabel = i + 1;", "", "content.mjs")]],
  ["the two copies of the rule drift apart",
   () => [app, swap(content, 'return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");',
                    'return String(s == null ? "" : s).replace(/<[^>]*>/g, "");', "content.mjs")]],
];

const baseline = fails(runCheck(tree(app, content)));
console.log(`the fix as it stands: ${baseline.length} failing assertions\n${"=".repeat(72)}`);
if (baseline.length) console.log(baseline.map((f) => "  " + f).join("\n"));

for (const [what, make] of MUTATIONS) {
  let list;
  try { list = fails(runCheck(tree(...make()))); }
  catch (e) { console.log(`\n${what}\n  COULD NOT APPLY — ${e.message}`); continue; }
  console.log(`\n${what}\n  ${list.length} assertions go red`);
  const show = list.slice(0, 6);
  console.log(show.map((f) => "    " + f).join("\n"));
  if (list.length > show.length) console.log(`    …and ${list.length - show.length} more`);
}
