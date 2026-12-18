/* Email links copy in the portal (the owner, 12 November 2026): the handler and the pop-up's styles ship in the
 * portal's asset scope only. These are the still checks — that the module is the portal's, that it is wired,
 * that no public page carries any trace of it, and that the links stay real mailto: hrefs for no-JS. What a
 * press does is in mail-copy-browser.test.mjs. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { FIELDS } from "../site/shared/registry.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test("the handler lives in the portal's scope and the portal wires it", () => {
  const mod = read("site/assets/js/portal/mail-copy.js");
  assert.match(mod, /export function wireMailCopy/);
  const app = read("site/assets/js/portal/app.js");
  assert.match(app, /import \{ wireMailCopy \} from "\.\/mail-copy\.js";/);
  assert.match(app, /wireMailCopy\(\);/);
});

test("no public page carries a trace of it", () => {
  const allowed = new Set(["site/assets/js/portal/mail-copy.js", "site/assets/js/portal/app.js", "site/assets/css/portal.css", "site/assets/js/portal/coordinator.js"]);
  const hits = walk(path.join(ROOT, "site"))
    .map((p) => path.relative(ROOT, p))
    .filter((rel) => /\.(js|mjs|css|html)$/.test(rel) && read(rel).includes("mail-copy"));
  assert.deepEqual(hits.sort(), [...allowed].sort(), "only the portal's module, its wiring and its stylesheet may name it");
  // base.css is on every page, public ones included: the pop-up's styles must not ride along in it.
  assert.ok(!read("site/assets/css/base.css").includes("mail-copy"), "base.css carries none of it");
});

test("the words are the approved ones, held as editable portal text", () => {
  const def = (key) => { const f = FIELDS.find((x) => x.key === key); assert.ok(f, `${key} is registered`); return f.default; };
  assert.equal(def("portal.mailCopy.copied"), "Email address copied");
  assert.equal(def("portal.mailCopy.manual"), "Copy the address");
  assert.equal(def("portal.mailCopy.copy"), "Copy");
  assert.equal(def("portal.mailCopy.copyAgain"), "Copy again");
  assert.equal(def("portal.mailCopy.open"), "Open in mail app");
  const mod = read("site/assets/js/portal/mail-copy.js");
  for (const key of ["portal.mailCopy.copied", "portal.mailCopy.manual", "portal.mailCopy.copy", "portal.mailCopy.copyAgain", "portal.mailCopy.open", "portal.close"])
    assert.ok(mod.includes(`"${key}"`), `the pop-up reads ${key} from the text, never a hard-coded string`);
});

test("the links stay real mailto: hrefs, and only a plain press is intercepted", () => {
  // The Directory's addresses are drawn as mailto: links, so without script they open a mail program as before.
  assert.match(read("site/assets/js/portal/people.js"), /href: `mailto:\$\{p\.email\}`/);
  const mod = read("site/assets/js/portal/mail-copy.js");
  assert.match(mod, /e\.preventDefault\(\)/, "the press is stopped so no mail program opens uninvited");
  assert.match(mod, /e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey \|\| e\.altKey/, "a modified press is left to behave as a link");
  assert.match(mod, /pop\.contains\(e\.target\)/, "the pop-up's own Open in mail app link is never intercepted");
});
