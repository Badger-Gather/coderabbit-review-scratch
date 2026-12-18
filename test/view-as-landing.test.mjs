/* View-as landings, read from the portal's sources (the owner, 12 November 2026): starting a
 * view opens on Today and Back to My Admin Account returns to the Directory. The first build
 * sent both switches to "/dashboard", a page this portal has never had, so each opened on the
 * not-found page. These checks follow portal-areas.test.mjs: the two landings are named once
 * (ui.js), each is a page the router really has, both switches take the named landings, and no
 * written-out page address in the portal is the dashboard that does not exist. The flows
 * themselves are driven in a real browser in view-as-landing-browser.test.mjs. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";

const PORTAL = path.resolve(import.meta.dirname, "../site/assets/js/portal");
const FILES = fs.readdirSync(PORTAL).filter((f) => f.endsWith(".js")).sort();
const parse = (file) => acorn.parse(fs.readFileSync(path.join(PORTAL, file), "utf8"), { ecmaVersion: "latest", sourceType: "module" });
const walk = (n, fn) => { if (!n || typeof n.type !== "string") return; fn(n); for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => walk(x, fn)); else if (v && typeof v.type === "string") walk(v, fn); } };

/* Every route pattern the portal answers, with the file that declares it. */
function routePatterns() {
  const out = [];
  for (const file of FILES) {
    walk(parse(file), (n) => {
      if (n.type === "Property" && (n.key.name === "pattern" || n.key.value === "pattern") && n.value.regex) {
        out.push({ file, re: new RegExp(n.value.regex.pattern, n.value.regex.flags || "") });
      }
    });
  }
  return out;
}

/* The two landings, read from where they are named (ui.js). */
function landings() {
  const found = {};
  walk(parse("ui.js"), (n) => {
    if (n.type === "VariableDeclarator" && (n.id.name === "VIEW_AS_LANDING" || n.id.name === "VIEW_AS_RETURN") && n.init && n.init.type === "Literal") {
      found[n.id.name] = n.init.value;
    }
  });
  return found;
}

test("view-as landings: named once, and the pages the owner named", () => {
  const { VIEW_AS_LANDING, VIEW_AS_RETURN } = landings();
  assert.equal(VIEW_AS_LANDING, "/", "starting a view lands on Today");
  assert.equal(VIEW_AS_RETURN, "/directory", "Back to My Admin Account lands on the Directory");
});

test("view-as landings: each is a page the router really has, and the dashboard is not", () => {
  const patterns = routePatterns();
  assert.ok(patterns.length > 20, "the portal's routes were read");
  const answers = (p) => patterns.filter((x) => x.re.test(p));
  assert.ok(answers("/").some((x) => x.file === "today.js"), "Today (today.js) answers the start landing");
  assert.ok(answers("/directory").some((x) => x.file === "people.js"), "the Directory (people.js) answers the return landing");
  assert.deepEqual(answers("/dashboard"), [], "no route answers /dashboard: it is not a page");
});

test("view-as landings: both switches take the named landings", () => {
  // ui.js: inside viewAsButton, the navigation goes by the named landing.
  let navArg = null;
  walk(parse("ui.js"), (n) => {
    if (n.type !== "FunctionDeclaration" || n.id.name !== "viewAsButton") return;
    walk(n, (m) => {
      if (m.type === "CallExpression" && m.callee.type === "MemberExpression" && m.callee.property.name === "navigate") {
        const a = m.arguments[0];
        navArg = a.type === "Identifier" ? a.name : a.value;
      }
    });
  });
  assert.equal(navArg, "VIEW_AS_LANDING", "the View as button navigates by the named landing");
  // app.js: exitViewAs's address is built from the return landing it imports from ui.js.
  const appSrc = fs.readFileSync(path.join(PORTAL, "app.js"), "utf8");
  assert.ok(/import \{[^}]*\bVIEW_AS_RETURN\b[^}]*\} from "\.\/ui\.js"/.test(appSrc), "app.js takes the return landing from ui.js");
  let exitBuiltFrom = [];
  walk(parse("app.js"), (n) => {
    if (n.type !== "FunctionDeclaration" || n.id.name !== "exitViewAs") return;
    walk(n, (m) => {
      if (m.type === "AssignmentExpression" && m.left.type === "MemberExpression" && m.left.object.name === "location" && m.left.property.name === "hash") {
        assert.equal(m.right.type, "TemplateLiteral", "the exit address is built, not written out");
        exitBuiltFrom = m.right.expressions.map((e) => e.name || e.type);
      }
    });
  });
  assert.deepEqual(exitBuiltFrom, ["VIEW_AS_RETURN"], "exitViewAs lands by the named return");
});

test("view-as landings: no written-out page address in the portal is the dashboard", () => {
  for (const file of FILES) {
    walk(parse(file), (n) => {
      if (n.type === "Literal" && typeof n.value === "string") {
        assert.ok(n.value !== "/dashboard" && n.value !== "#/dashboard", `${file} aims at /dashboard`);
      }
      if (n.type === "TemplateLiteral") {
        for (const q of n.quasis) assert.ok(!q.value.cooked.includes("/dashboard"), `${file} aims at a dashboard address`);
      }
    });
  }
});
