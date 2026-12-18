/* Link treatment (check step 14): the owner's ruling of 3 December 2026 — a link on a site
 * carries the portal's link treatment; a plain unstyled link is a fault, and the check suite
 * should catch one before it ships.
 *
 * What a source scan can decide: the class .btn-link strips an element back to plain
 * underlined text (base.css) — it is the text treatment, right for a minor action sitting
 * beside a real button. Given to an anchor as its treatment by default, it ships a link that
 * reads as plain text: the practice scenario card's "Edit Scenarios in Practices" did exactly
 * that (combine candidate 11's review, 3 December 2026). So an anchor carrying btn-link is a
 * recorded exception below, with its reason, or a finding. The recorded ones are each a
 * secondary action in a row that already carries a real button.
 *
 * Buttons are scanned the same way (added 3 December 2026, the similar-improvements batch):
 * a button carrying btn-link renders as the same plain underlined text, and the anchor-only
 * scan could not see it — two show/hide toggles shipped that way (the public response page's
 * current-resources toggle and Recommend Resources' Preview toggle) because they are buttons,
 * not anchors. The scan is the same walk with the tag widened, so the blind spot is closed by
 * the same mechanism, not a second one. A recorded button below is a minor action beside a
 * real button, or a row that is itself the pick (a name in a finder list, an email's ID in
 * its table), with its reason.
 *
 * What it cannot decide: whether a properly treated link is the right treatment for its
 * place, and links whose treatment comes from the CSS around them (the nav, table cells,
 * prose) carry no class to read. Those are carried by the screenshot review step — every
 * change's before/after pair is read before it is delivered. */

import fs from "node:fs";
import path from "node:path";
import { parse } from "acorn";

const TEXT_LINK_ANCHORS = [
  { file: "site/assets/js/portal/editor/feedback.js", allowed: 1, why: "the approved-list link sits in the Add form's button row, beside the Add button" },
  { file: "site/assets/js/portal/editor/find.js", allowed: 3, why: "the Open links sit in each find hit's action row, beside its Edit button" },
  { file: "site/assets/js/portal/applicants.js", allowed: 3, why: "the Drive links sit beside each uploaded file's Open button; the third is in the Form Answers unchecked-files table, beside that file's Open button (Q-1117)" },
];

const TEXT_LINK_BUTTONS = [
  { file: "site/assets/js/portal/permission-find.js", allowed: 2, why: "the finder's rows are the pick itself — a person's name in the results, a capability's name in the not list; the row is a list item, not an action beside one" },
  { file: "site/assets/js/portal/reminders.js", allowed: 1, why: "the mail ID in the queue table is itself the control that opens the email; its treatment comes from the table around it" },
  { file: "site/assets/js/portal/ops.js", allowed: 1, why: "the mail ID in the queue table is itself the control that opens the email; its treatment comes from the table around it" },
  { file: "site/assets/js/portal/held-view.js", allowed: 1, why: "the mail ID in the held-mail table is itself the control that opens the email; its treatment comes from the table around it (assembly 2026-12-04: the same control the queue tables in reminders.js and ops.js already record; the held-mail table reached main after the similar-fixes branch point, so its exception was never recorded)" },
  { file: "site/assets/js/portal/people.js", allowed: 1, why: "the Record fraction in the person tables is itself the control that opens the member's record breakdown; its treatment comes from the table around it — the fraction stood as the cell's link until the owner ruled it opens a pop-up instead (5 December 2026), and it keeps the link's face" },
  { file: "site/assets/js/portal/applicants.js", allowed: 3, why: "Reset in the attendance tables and Link in the history table are minor row actions, beside each row's real buttons" },
  { file: "site/assets/js/portal/supporter.js", allowed: 1, why: "Remove sits in each chosen resource's row beside its note field; the section's real action is its Save button" },
  { file: "site/assets/js/portal/editor/theme.js", allowed: 1, why: "the reset-to-inherited action is a minor text action inside the theme card, beside the card's real controls" },
  { file: "site/assets/js/portal/editor/common.js", allowed: 1, why: "Locate is a minor text action in the field editor, beside the field's real controls" },
  { file: "site/assets/js/portal/editor/site.js", allowed: 1, why: "Reset is a minor text action inside the screen editor card, beside the card's real buttons" },
  { file: "site/assets/js/portal/editor/email.js", allowed: 2, why: "the two Reset actions are minor text actions inside the email editor's cards, beside the cards' real buttons" },
  { file: "site/assets/js/lib/edit-layer.js", allowed: 4, why: "Remove, Clear all, Reset and Locate are minor text actions inside the on-page editor's dialogs, beside each dialog's real buttons" },
  { file: "site/assets/js/lib/autofill-editor.js", allowed: 1, why: "the value's own label is the cycle control in the autofill editor; the label is the control, not an action beside one" },
];

function walkFiles(dir, exts, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", ".local", "brand-source"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

function eachNode(node, fn) {
  if (!node || typeof node.type !== "string") return;
  fn(node);
  for (const v of Object.values(node)) {
    if (Array.isArray(v)) {
      for (const c of v) if (c && typeof c.type === "string") eachNode(c, fn);
    } else if (v && typeof v.type === "string") {
      eachNode(v, fn);
    }
  }
}

function classText(prop) {
  if (!prop) return null;
  if (prop.type === "Literal") return String(prop.value);
  if (prop.type === "TemplateLiteral") return prop.quasis.map((q) => q.value.cooked || "").join(" ");
  return null;
}

/* Every anchor or button built with h("a"|"button", …) whose class carries btn-link:
 * { file, tag, detail }. */
function textLinkElements(root) {
  const found = [];
  for (const file of walkFiles(path.join(root, "site", "assets", "js"), [".js"])) {
    const rel = path.relative(root, file);
    let ast;
    try { ast = parse(fs.readFileSync(file, "utf8"), { ecmaVersion: "latest", sourceType: "module" }); }
    catch { continue; }   // a file that does not parse fails the build's own checks first
    eachNode(ast, (node) => {
      if (node.type !== "CallExpression" || node.callee.type !== "Identifier" || node.callee.name !== "h") return;
      const [tag, props] = node.arguments;
      if (!tag || tag.type !== "Literal" || !["a", "button"].includes(tag.value) || !props || props.type !== "ObjectExpression") return;
      const prop = (name) => { const p = props.properties.find((x) => x.type === "Property" && (x.key.name === name || x.key.value === name)); return p ? p.value : null; };
      const cls = classText(prop("class"));
      if (!cls || !cls.split(/\s+/).includes("btn-link")) return;
      const href = prop("href");
      const where = href && href.type === "Literal" ? ` (href ${href.value})` : "";
      found.push({ file: rel, tag: tag.value, detail: `class "${cls}"${where}` });
    });
  }
  // Anchors and buttons written as markup in the site's pages: none carries the text
  // treatment today.
  for (const file of walkFiles(path.join(root, "site"), [".html"])) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/<(a|button)\b[^>]*\bclass="([^"]*)"/g))
      if (m[2].split(/\s+/).includes("btn-link")) found.push({ file: path.relative(root, file), tag: m[1], detail: `class "${m[2]}" in markup` });
  }
  return found;
}

export function linkStyleFindings(root) {
  const findings = [];
  const found = textLinkElements(root);
  for (const [tag, records, kind] of [["a", TEXT_LINK_ANCHORS, "anchor"], ["button", TEXT_LINK_BUTTONS, "button"]]) {
    const byFile = new Map();
    for (const f of found.filter((x) => x.tag === tag)) byFile.set(f.file, [...(byFile.get(f.file) || []), f]);
    for (const [file, list] of byFile) {
      const rec = records.find((x) => x.file === file);
      const allowed = rec ? rec.allowed : 0;
      for (const extra of list.slice(allowed))
        findings.push(`${file}: a ${kind} with ${extra.detail} carries the text-link treatment (btn-link renders as plain underlined text) — give the ${kind} the portal's button treatment (btn …), or record it in ops/check-link-style.mjs with the reason it is a minor action beside a real button`);
    }
  }
  return findings;
}
