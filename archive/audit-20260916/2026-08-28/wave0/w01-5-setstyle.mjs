/* W01-5, the browser half: does a super admin's next colour click on one of the three legacy
 * rows throw?
 *
 * `repo/assets/js/editor.js` is `"use strict"`, and setStyle() does
 *     var m = state.data.styles[key] || {}; m[prop] = v;
 * With the stored value the eight characters `[object Object]`, `m` is a STRING, and assigning a
 * property to a string primitive under strict mode throws a TypeError. Nothing catches it, so
 * markDirty() never runs: the inline style shows until the next render and then reverts, and the
 * super admin is never told anything.
 *
 * The function is lifted out of the file and run with the smallest stubs it needs — the method
 * the branch's reviewers used, and the only way to see this without a browser.
 *
 *   node docs/audit/2026-08-28/wave0/w01-5-setstyle.mjs [<git rev>]
 *
 * Scaffolding for the Wave-0.1 session; untracked.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { execFileSync } from "node:child_process";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..", "..");
const rev = process.argv[2];
const SRC = rev
  ? execFileSync("git", ["show", `${rev}:repo/assets/js/editor.js`],
      { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  : fs.readFileSync(path.join(ROOT, "repo", "assets", "js", "editor.js"), "utf8");

console.log(`editor.js as at: ${rev || "the working tree"}\n`);

/* The whole of a named function declaration, by brace balance. */
function bodyOf(name) {
  const at = SRC.indexOf(`function ${name}(`);
  if (at < 0) throw new Error(`function ${name}( is not in editor.js`);
  const open = SRC.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < SRC.length; i++) {
    if (SRC[i] === "{") depth++;
    else if (SRC[i] === "}" && --depth === 0) return SRC.slice(at, i + 1);
  }
  throw new Error(`function ${name}( never closes`);
}

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

/* THE FILE'S OWN "use strict" IS CARRIED IN DELIBERATELY. Without it the assignment to a string
   primitive fails silently instead of throwing, and this check would prove the opposite of what
   the file does. editor.js:48 is `"use strict"` for the whole IIFE. */
const build = (styles) => {
  const state = { data: { styles } };
  let dirty = 0;
  const fn = new Function("state", "markDirty", "keyOf", "imgKeyOf",
    `"use strict";\n${bodyOf("setStyle")}\nreturn setStyle;`)(
      state, () => { dirty++; }, () => "home:hero", () => "");
  const el = { style: { setProperty() {} }, getAttribute: () => null };
  return { fn, el, state, dirty: () => dirty };
};

/* 1 · the three legacy rows, as they are stored today */
{
  const t = build({ "home:hero": "[object Object]" });
  let threw = "";
  try { t.fn(t.el, "color", "#B60000"); } catch (e) { threw = String(e.message); }
  check("a colour click on a row stored as the eight characters does not throw",
        !threw, threw || "(no error)");
  check("…and the colour is recorded against that row",
        !threw && t.state.data.styles["home:hero"] &&
        t.state.data.styles["home:hero"].color === "#B60000",
        JSON.stringify(t.state.data.styles["home:hero"]));
  check("…and the editor is marked dirty, so the next save carries it",
        t.dirty() === 1, `markDirty ran ${t.dirty()} time(s)`);
}

/* 2 · every other shape that is not a plain object, because the fix must not be a special case
   for one string. An array is the one that would slip past a `typeof === "object"` test. */
for (const [what, bad] of [["a number", 1], ["null", null], ["an array", ["color"]],
                           ["true", true], ["an empty string", ""]]) {
  const t = build({ "home:hero": bad });
  let threw = "";
  try { t.fn(t.el, "color", "#B60000"); } catch (e) { threw = String(e.message); }
  check(`a row stored as ${what} does not throw either`, !threw, threw);
  check(`…and ${what} is replaced by a real style map`,
        !threw && t.state.data.styles["home:hero"] &&
        t.state.data.styles["home:hero"].color === "#B60000" &&
        !Array.isArray(t.state.data.styles["home:hero"]),
        JSON.stringify(t.state.data.styles["home:hero"]));
}

/* 3 · THE NEGATIVE CASE. A row that is already a proper map must be ADDED TO, not replaced — a
   fix that started from {} every time would pass everything above and throw away the colour a
   super admin set a moment earlier when they then set the size. */
{
  const t = build({ "home:hero": { color: "#B60000" } });
  t.fn(t.el, "font-size", "22px");
  const m = t.state.data.styles["home:hero"];
  check("a style already stored as a map keeps what was in it",
        m && m.color === "#B60000" && m["font-size"] === "22px", JSON.stringify(m));
}

/* 4 · and a row nobody has ever styled still works, which is the ordinary case */
{
  const t = build({});
  t.fn(t.el, "color", "#333333");
  check("a row with no stored style at all still takes one",
        (t.state.data.styles["home:hero"] || {}).color === "#333333",
        JSON.stringify(t.state.data.styles["home:hero"]));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
