/* Reader text: pieces a row sets apart with CSS alone must carry their own space.
   The portal builds rows with h() — a name beside a test pill, a status beside a time,
   the task card's meta line — and the rows are flex, so the gap between the pieces is
   the layout's, not the text's: read linearly (a screen reader, a text view) the words
   join into one ("SPILL-0123Test", "Version 2PortalNov 28"). The codebase's own pattern
   is a " " child between the pieces (the identity line in coordinator.js, the mail
   queue's status cell in ops.js); this test holds every such row to it. It walks the
   parsed source of the portal's scripts: in any h() call whose class names a row of
   pieces (cluster, task-meta, person-card), two piece arguments may not sit side by
   side with no spaced text between them. Fictional content only — it reads no data. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parse } from "acorn";

import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ROW_CLASS = /(^|\s)(cluster|task-meta|person-card)(\s|$)/;

const classText = (node) => {
  if (!node || node.type !== "ObjectExpression") return "";
  const prop = node.properties.find((p) => p.key && (p.key.name || p.key.value) === "class");
  if (!prop) return "";
  const v = prop.value;
  if (v.type === "Literal") return String(v.value);
  if (v.type === "TemplateLiteral") return v.quasis.map((q) => q.value.cooked).join(" ");
  return "";
};

/* A child argument is either literal text (a string written in the call) or a piece
   (an element, a call that returns text or an element, a conditional, a name). Two
   pieces side by side join; a literal between them separates only if it carries a
   space of its own. */
const kindOf = (node) => {
  if (node.type === "Literal" && typeof node.value === "string") return / /.test(node.value) ? "space" : "text";
  if (node.type === "TemplateLiteral") return "piece";
  return "piece";
};

function* walk(node) {
  if (!node || typeof node.type !== "string") return;
  yield node;
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) for (const c of v) yield* walk(c);
    else if (v && typeof v.type === "string") yield* walk(v);
  }
}

const jsFiles = [];
const collect = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) collect(path.join(dir, e.name));
    else if (e.name.endsWith(".js")) jsFiles.push(path.join(dir, e.name));
  }
};
collect(path.join(ROOT, "site/assets/js"));

test("no row of pieces joins its words: every cluster, task meta line and person card separates its pieces with a space", () => {
  const joins = [];
  let rows = 0;
  for (const file of jsFiles) {
    const src = fs.readFileSync(file, "utf8");
    const ast = parse(src, { ecmaVersion: "latest", sourceType: "module", locations: true });
    for (const node of walk(ast)) {
      if (node.type !== "CallExpression" || node.callee.type !== "Identifier" || node.callee.name !== "h") continue;
      if (!ROW_CLASS.test(classText(node.arguments[1]))) continue;
      rows++;
      const kids = node.arguments.slice(2).map(kindOf);
      let separated = true;
      kids.forEach((k, i) => {
        if (k === "space") separated = true;
        else if (k === "piece") {
          if (!separated) joins.push(`${path.relative(ROOT, file)}:${node.loc.start.line} — piece ${i + 1} of a "${classText(node.arguments[1])}" row follows another piece with no space between them`);
          separated = false;
        }
      });
    }
  }
  assert.ok(rows > 20, `the walk found the portal's rows (found ${rows})`);
  assert.deepEqual(joins, [], `rows whose words join when read linearly:\n${joins.join("\n")}`);
});

test("the task card's meta line builds its pieces with a space between each pair", () => {
  const src = fs.readFileSync(path.join(ROOT, "site/assets/js/portal/work-ui.js"), "utf8");
  assert.match(src, /metaKids\.flatMap\(\(el, i\) => \(i \? \[" ", el\] : \[el\]\)\)/, "the meta pieces are joined with \" \" text between them, so the reference, the owner and the due time read as separate words");
});
