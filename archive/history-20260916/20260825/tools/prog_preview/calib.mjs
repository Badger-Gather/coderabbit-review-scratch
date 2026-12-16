/* CALIBRATION. Break each new guard on purpose, one at a time, and confirm it fails under its
   OWN name. A check nobody has broken is a check nobody has tested.
   This script reports on ITSELF separately from its subject: a mutation that changes no bytes
   is a calibration failure, not a passing check. */
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const SRC = readFileSync("PROG-AREA-PREVIEW.html", "utf8");
const M = [
  ["two hues",        'resolve DIFFERENT accents',
   [['hue: "own-craft",', 'hue: "own-workshops",']]],
  ["dialog accent",   '--acc inside the pop-up',
   [['var lastOpener = null;', 'var lastOpener = (dlg.className = "dp-area-dlg", null);']]],
  ["empty diary",     'the section stays and says what is happening',
   [['return head + \'<div class="pg-empty"\'', 'return head + \'<div hidden class="x"\'']]],
  ["no helper text",  'every workshop card carries the name',
   [['\'<span class="pg-wk-t" data-edit="wk:\' + esc(w.id) + \':title">\'',
     '\'<span>x</span><span class="pg-wk-t" data-edit="wk:\' + esc(w.id) + \':title">\'']]],
  ["no counts row",   'the header carries no counts row',
   [['ed("area:programs:intro", a.intro, "p") +',
     'ed("area:programs:intro", a.intro, "p") + \'<p class="dp-head-meta"><span>x</span></p>\' +']]],
  ["pop-up is the site's words", 'one heading, Takeaways, and no assembled prose',
   [['\'<div class="pg-dlg-s"><h3>\' + ed("area:programs:wk:dlg:out", "Takeaways")',
     '\'<div class="pg-dlg-s"><h3>Extra</h3><blockquote>q</blockquote></div><div class="pg-dlg-s"><h3>\' + ed("area:programs:wk:dlg:out", "Takeaways")']]],
  ["pencil overlap",  'the pencil overlaps nothing',
   [['.dp-area .pg-sec-edit > .dp-sech{padding-right:56px;min-height:44px;align-items:center}', '']]],
  ["pencil is director-only", 'a member sees NO pencil',
   [["(opts.pencil && canTouch()\n        ? '<button type=", "(opts.pencil\n        ? '<button type="]]],
  ["Hide, never delete", 'the word is Hide',
   [["(hid ? \"Show\" : \"Hide\")", "(hid ? \"Show\" : \"Delete\")"]]],
  ["who-to-ask cap",  'two rows, not padded',
   [['D.contacts.slice(0, 3)', 'D.contacts.concat(D.contacts).slice(0, 3)']]],
  ["one key one string", 'no edit key carries two different',
   [['ed("area:programs:sec:" + id, title, "h2")', 'ed("area:programs:sec:x", title, "h2")']]],
  ["overflow",        'nothing escapes the page column at 1280px',
   [['<div class="pg-cat" data-block-list', '<div style="width:3000px" class="pg-cat" data-block-list']]],
  ["column length",   'at 1280px neither column runs more than 600px',
   [["who() + own() +", '"" +']]],
];
let good = 0, bad = [];
for (const [name, expect, subs] of M) {
  let out = SRC, changed = 0;
  for (const [a, b] of subs) { if (out.includes(a)) { out = out.replace(a, b); changed++; } }
  if (!changed) { bad.push(name + " — MUTATION MATCHED NOTHING"); console.log("  BROKEN CALIBRATION  " + name); continue; }
  writeFileSync("_calib.html", out);
  let log = "";
  try { log = execSync("node tools/prog_preview/probe.mjs _calib.html", { encoding: "utf8" }); }
  catch (e) { log = String(e.stdout || "") + String(e.stderr || ""); }
  const hit = log.split("\n").some((l) => l.startsWith("  FAIL") && l.includes(expect));
  if (hit) { good++; console.log("  ok    breaking \"" + name + "\" fails: " + expect); }
  else { bad.push(name); console.log("  MISS  breaking \"" + name + "\" did NOT fail its own check"); }
}
console.log("\nCALIBRATED " + good + " of " + M.length);
if (bad.length) console.log("NOT CALIBRATED: " + bad.join(" · "));
