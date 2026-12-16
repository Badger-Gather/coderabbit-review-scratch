/* FIX1-VERIFY.mjs — proof that the Start of Year side card is gone, and gone whole.
 *
 * A removal is easy to do partially: the renderer goes and the host div stays, or the markup goes
 * and two CSS rules linger, or the string is orphaned with no record of why. So this checks each
 * piece separately rather than checking that the screen looks right, and it checks the two things
 * the brief did not name — a stale comment describing the card as current, and key-aliases.js's
 * own note pointing at the string as "the number that survives".
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(ROOT, "repo/assets/js/app.js"), "utf8");
const css = readFileSync(join(ROOT, "repo/assets/css/intranet.css"), "utf8");
const aliases = readFileSync(join(ROOT, "repo/assets/js/key-aliases.js"), "utf8");
const admintext = readFileSync(join(ROOT, "netlify/lib/builtin-admintext.mjs"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const cal = (name, ok) => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name} — ${ok ? "correctly caught" : "NOT CAUGHT"}`);
};

/* CODE, not prose. Every assertion below reads the file with comments stripped, because this
   commit deliberately LEAVES tombstone comments naming what it removed — and a check that
   counted those would report the card as still present. */
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const appCode = code(app);

console.log(`\nFix 1 — the Start of Year side card is gone\n${"=".repeat(66)}\n`);
console.log("  every piece of it, separately\n");

check("the renderer is deleted", !/function admYearCard\b/.test(appCode));
check("its call site is deleted", !/admYearCard\(\);/.test(appCode));
check("the host element is deleted", !/adm-yearcard/.test(appCode));
check("both CSS rules are deleted", !/\.adm-yearcard/.test(code(css)),
  (code(css).match(/[^\n]*\.adm-yearcard[^\n]*/g) || []).join(" | "));
check("the only string it drew is no longer emitted", !/app:admin:ysNudge/.test(appCode));
/* THE CHECK THIS FILE DID NOT HAVE, and the one that found the leftover. `adm-sidecard-muted`
   was worn by exactly one element — the anchor admYearCard() wrote — so removing the renderer
   orphaned four rules and a comment describing a collapse whose rules had already gone. A
   removal is only whole when no CSS survives for a class nothing emits. */
check("no CSS survives for a class nothing emits any more",
  !/\.adm-sidecard-muted/.test(code(css)) && !/adm-sidecard-muted/.test(appCode),
  (code(css).match(/[^\n]*adm-sidecard-muted[^\n]*/g) || []).slice(0, 2).join(" | "));
check("but .adm-sidecard itself survives — the five section cards still wear it",
  /\.adm-sidecard\b/.test(code(css)) && /adm-sidecard/.test(appCode));
check("and nothing else in the tree still draws it — in CODE, not in a comment about it", (() => {
  let files = [];
  try {
    files = execFileSync("grep", ["-rl", "app:admin:ysNudge", "repo/assets", "netlify", "ops", "gates"],
      { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  } catch { return true; }   /* grep exits 1 on no match, which is the pass */
  /* key-aliases.js is the RECORD of the retirement and must name it; copy-index.js is generated
     by the fold. Every other file is read with its comments stripped, because this commit
     deliberately leaves tombstones naming what it removed and those are prose. */
  const live = files.filter((f) => !/key-aliases\.js|copy-index\.js/.test(f))
    .filter((f) => code(readFileSync(join(ROOT, f), "utf8")).includes("app:admin:ysNudge"));
  return live.length === 0;
})(), "a file still EMITS it, not merely mentions it");
check("and the served copy dropped it — it is no longer handed to a browser",
  !admintext.includes('"app:admin:ysNudge"'));

console.log("\n  the two the brief did not name\n");
check("the comment in adminPeople() no longer describes the card as current",
  !/It is a muted side card under the five sections now/.test(app));
check("and it no longer names admYearCardHtml() as if it existed",
  !/admYearCardHtml\(\) and admYearCard\(\)/.test(app));
check("key-aliases.js no longer says the count survives on the Admin side card",
  !/the number\n *that survives is on the Admin side card/.test(aliases));

console.log("\n  the key is recorded rather than stranded\n");
check("app:admin:ysNudge is recorded by name in the header, with its reason",
  aliases.includes("app:admin:ysNudge") &&
  aliases.indexOf("app:admin:ysNudge") < aliases.indexOf("window.KEY_ALIASES"));
check("it is NOT given an alias row — nothing replaces the card, so there is no successor",
  !/"app:admin:ysNudge":/.test(aliases));
check("the record says RETIRED and says why", /RETIRED, not\s*\n?\s*renamed/.test(aliases));
check("the six existing alias rows are untouched — rule 1 is append-only",
  (aliases.match(/"[^"]+":\s+"[^"]+"/g) || []).length === 6,
  String((aliases.match(/"[^"]+":\s+"[^"]+"/g) || []).length));

console.log("\n  what it must NOT have changed\n");
check("Start of Year's own card in Maintenance is untouched",
  /\{ id: "yearsetup", group: "system", title: edt\("admin:soy:title", "Start of Year"\)/.test(app) &&
  /superOnly: true, wizard: true,/.test(app));
check("the five section cards and the side-card renderer they use are untouched",
  /function admSideCardsHtml\(activeGroup\)/.test(appCode) && /adm-sidecard/.test(appCode));
check("the screen itself is untouched", /function adminYearSheets\(p\) \{/.test(appCode));
check("no other admin string was retired by accident",
  admintext.includes('"app:admSearch:label"') && admintext.includes('"app:admRail:aria"'));

/* ---- CALIBRATIONS ---- */
console.log("\n  calibrations — each must be caught, or the checks above mean nothing\n");
cal("a renderer left behind is caught",
  /function admYearCard\b/.test(code(app + "\n  function admYearCard() {}\n")));
cal("a host div left behind is caught",
  /adm-yearcard/.test(code(app + "\n  var x = '<div id=\"adm-yearcard\"></div>';\n")));
cal("a CSS rule left behind is caught",
  /\.adm-yearcard/.test(code(css + "\n.adm-cards .adm-yearcard{margin-top:4px}\n")));
cal("dead CSS for a class nothing emits is caught",
  /\.adm-sidecard-muted/.test(code(css + "\n.adm-cards .adm-sidecard-muted{color:red}\n")));
cal("the string left emitted anywhere is caught",
  /app:admin:ysNudge/.test(code(app + '\n  var y = edt("app:admin:ysNudge", "x");\n')));
cal("a retired key given an alias row instead of a record is caught",
  /"app:admin:ysNudge":/.test(aliases.replace("window.KEY_ALIASES = {",
    'window.KEY_ALIASES = {\n  "app:admin:ysNudge": "nothing",')));
cal("the comment-stripping does not hide a real occurrence in code",
  /adm-yearcard/.test(code('var a = "adm-yearcard";')) &&
  !/adm-yearcard/.test(code("/* adm-yearcard */")));

console.log(`\n${"=".repeat(66)}\n  ${pass} passed, ${fail} failed\n`);
console.log("  The card is gone in five places — renderer, call, host, CSS and string — and the\n" +
            "  string is recorded as retired rather than left orphaned. The tombstone comments\n" +
            "  that name it are prose and are stripped before every assertion above.\n");
process.exit(fail ? 1 : 0);
