#!/usr/bin/env node
/* _run/db-to-git-20260828/apply.mjs — move the live database's word edits into the files.
 *
 * Built 28 August 2026 from a dump of the live `kv.overrides` row (updated 27 Aug 13:02),
 * `contacts_list`, `linkRegistry`, `quizov` and the 24 `ovimg:*` rows, joined against this
 * repo at 653d2d7. Every edit below is ANCHORED: it names the exact text it replaces, asserts
 * it is found exactly once (or exactly N times where N is stated), and skips itself when the
 * new text is already in place — so running it twice changes nothing the second time.
 *
 *   node _run/db-to-git-20260828/apply.mjs            # plan only, touches nothing
 *   node _run/db-to-git-20260828/apply.mjs --apply    # writes the files
 *
 * THE RESULT IS ITS STDOUT. Every edit prints one line: APPLY / ALREADY / REFUSED. A REFUSED
 * line means the file moved since 28 Aug; nothing is written for that edit and the run ends
 * with a non-zero exit so a half-applied batch cannot be mistaken for a whole one.
 *
 * His four rulings of 28 Aug 2026 are built in:
 *   1. the footer legal link keeps "Privacy, Terms & Accessibility" (nothing here touches it;
 *      the 3 Aug override is deleted by kv-cleanup.mjs instead);
 *   2. only the reworded quiz question moves; answer order stays as shipped;
 *   3. contacts.json takes the live edits and removals AND keeps the SPILL rows and c12;
 *   4. "Director Team" replaces "Who to ask" on every directorate page.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const APPLY = process.argv.includes("--apply");
let refused = 0, applied = 0, already = 0;
const say = (s) => console.log(s);
const rel = (p) => path.relative(ROOT, p);
const read = (p) => fs.readFileSync(p, "utf8");
const writes = new Map(); /* path -> text; written at the end, only if nothing refused */

function refuse(what, why) { refused++; say(`  REFUSED  ${what} — ${why}`); }
function countOf(hay, needle) { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; }

/* ---------- text files: replace `from` with `to`, exactly `times` occurrences ---------- */
function textEdit(file, label, from, to, times = 1) {
  const p = path.join(ROOT, file);
  const cur = writes.get(p) ?? read(p);
  const nFrom = countOf(cur, from), nTo = countOf(cur, to);
  if (nFrom === 0 && nTo >= times) { already++; say(`  ALREADY  ${rel(p)} · ${label}`); return; }
  if (nFrom !== times) { refuse(`${rel(p)} · ${label}`, `expected ${times} match(es) of the old text, found ${nFrom}`); return; }
  writes.set(p, cur.split(from).join(to));
  applied++; say(`  APPLY    ${rel(p)} · ${label}`);
}

/* ---------- JSON files: navigate a path, assert the old leaf, set the new one ---------- */
const jsonCache = new Map();
function jsonFile(file) {
  const p = path.join(ROOT, file);
  if (!jsonCache.has(p)) {
    const raw = read(p);
    const indent = (raw.match(/^\{\n([ \t]+)"/) || [null, " "])[1];
    jsonCache.set(p, { p, data: JSON.parse(raw), indent, trailingNewline: raw.endsWith("\n"), dirty: false });
  }
  return jsonCache.get(p);
}
function walk(obj, segs) {
  let cur = obj;
  for (const s of segs) {
    if (cur == null) return undefined;
    cur = Array.isArray(cur) && typeof s === "function" ? cur.find(s) : cur[s];
  }
  return cur;
}
function jsonEdit(file, label, segs, from, to) {
  const f = jsonFile(file);
  const parent = walk(f.data, segs.slice(0, -1));
  const leaf = segs[segs.length - 1];
  if (parent == null) { refuse(`${file} · ${label}`, "path not found"); return; }
  const cur = parent[leaf];
  if (JSON.stringify(cur) === JSON.stringify(to)) { already++; say(`  ALREADY  ${file} · ${label}`); return; }
  if (JSON.stringify(cur) !== JSON.stringify(from)) { refuse(`${file} · ${label}`, `current value is not the 28 Aug one: ${JSON.stringify(cur).slice(0, 90)}`); return; }
  parent[leaf] = to; f.dirty = true;
  applied++; say(`  APPLY    ${file} · ${label}`);
}
const byId = (id) => (x) => x && x.id === id;

say(APPLY ? "APPLYING to " + ROOT : "PLAN ONLY (add --apply to write) for " + ROOT);

/* ================================================================== 1. help.json */
say("\nHelp page (repo/modules/help.json)");
jsonEdit("repo/modules/help.json", "hours: the paragraph", ["sections", byId("hours"), "html"],
  "<p>Enter your hours in Workday and the Accountability Tracker after each work session. Review Compliance Training for instructions and corrections.</p>",
  "<p>All Badger Supports Staff must log their hours in two places, on Workday and on the Badger Supports Accountability Tracker. Additional information can be found in the compliance training.</p>");
jsonEdit("repo/modules/help.json", "hours: the button label", ["sections", byId("hours"), "go", 0, "label"],
  "View Compliance Training", "Open Payroll");
jsonEdit("repo/modules/help.json", "hours: the button address", ["sections", byId("hours"), "go", 0, "href"],
  "#/module/compliance", "https://payroll.badgersupports.org");
jsonEdit("repo/modules/help.json", "training: the heading", ["sections", byId("training"), "h"],
  "What Training Is Required?", "What Training Do I Need to Complete?");
jsonEdit("repo/modules/help.json", "training: the paragraph", ["sections", byId("training"), "html"],
  "<p>View required training, what is left, and due dates for the current academic year.</p>",
  "<p>The Training page lists what is required of you, what you have finished, and when each one is due. All training resets on July 1st.</p>");

/* ================================================================== 2. skills-guide.json */
say("\nCanva Skills Guide (repo/modules/skills-guide.json)");
jsonEdit("repo/modules/skills-guide.json", "the access note", ["ui", "access"],
  "You need an editor seat on the Badger Supports Canva team. If you cannot open it, contact a Communications director.",
  "Need Canva Access? Contact a member of the Business Development Team.");

/* ================================================================== 3. registry.json */
say("\nHome and directorate cards (repo/modules/registry.json)");
jsonEdit("repo/modules/registry.json", "Executive card blurb", ["areas", byId("executive"), "blurb"],
  "Governance, all-hands, media requests, and decisions of record.",
  "Governance, all-hands, media requests, and more.");
jsonEdit("repo/modules/registry.json", "Home quick link: Concerns", ["home", "quicknav", byId("report"), "label"],
  "Reporting Options", "Concerns");

/* ================================================================== 4. compliance.json */
say("\nCompliance training (repo/modules/compliance.json)");
const mod = (id) => byId(id);
jsonEdit("repo/modules/compliance.json", "Eligibility · Disability Accommodations: 'First:' on the first step",
  ["modules", mod("eligibility"), "sections", byId("s14"), "html"],
  "<p>If you have a disability or a pregnancy-related condition that makes it difficult to work, you can request support in the form of a Reasonable Accommodation.</p><p>Interested in an accommodation for a disability? You have options.</p><ul><li>Connect with the Executive or Managing Director of Badger Supports – we’ll help you explore options.</li><li>Employee Disability Resources (EDR) Office: 608-263-2407 or <a href=\"mailto:employee.access@wisc.edu\" target=\"_blank\" rel=\"noopener\">employee.access@wisc.edu</a></li><li>Campus-wide hub for information on the disability accommodation process</li><li>Divisional Disability Representative (DDR) for the Vice Chancellor of Student Affairs (VCSA). : <strong>Angel Luis Cartagena, </strong><a href=\"mailto:angel.cartagena@wisc.edu\" target=\"_blank\" rel=\"noopener\">angel.cartagena@wisc.edu</a></li><li>Trained staff member who helps to handle reasonable accommodation and leave requests in a way that follows the legal requirements.</li></ul><p>UW-Madison’s policies for Disability Accommodations (UW-144)  <a href=\"https://policy.wisc.edu/library/UW-144\" target=\"_blank\" rel=\"noopener\">https://policy.wisc.edu/library/UW-144</a></p>",
  "<p>If you have a disability or a pregnancy-related condition that makes it difficult to work, you can request support in the form of a Reasonable Accommodation.</p><p>Interested in an accommodation for a disability? You have options.</p><ul><li>First: Connect with the Executive or Managing Director of Badger Supports – we’ll help you explore options.</li><li>Employee Disability Resources (EDR) Office: 608-263-2407 or <a href=\"mailto:employee.access@wisc.edu\" target=\"_blank\" rel=\"noopener\">employee.access@wisc.edu</a></li><li>Campus-wide hub for information on the disability accommodation process</li><li>Divisional Disability Representative (DDR) for the Vice Chancellor of Student Affairs (VCSA). : <strong>Angel Luis Cartagena, </strong><a href=\"mailto:angel.cartagena@wisc.edu\" target=\"_blank\" rel=\"noopener\">angel.cartagena@wisc.edu</a></li><li>Trained staff member who helps to handle reasonable accommodation and leave requests in a way that follows the legal requirements.</li></ul><p>UW-Madison’s policies for Disability Accommodations (UW-144)  <a href=\"https://policy.wisc.edu/library/UW-144\" target=\"_blank\" rel=\"noopener\">https://policy.wisc.edu/library/UW-144</a></p>");
jsonEdit("repo/modules/compliance.json", "Eligibility · Work-Related Injuries: 'our professional staff supervisor' (the name still comes from the contact list)",
  ["modules", mod("eligibility"), "sections", byId("s86"), "html"],
  "<p>All work-related injuries and illnesses must be reported within 24 hours of the occurrence of injury or illness.</p><p>If you are injured while working:</p><p>Within 24 hours of the incident, submit the <a href=\"https://businessservices.wisc.edu/wp-content/uploads/sites/546/2019/04/Employee-Work-Injury-and-Ilness-Report.pdf\" target=\"_blank\" rel=\"noopener\">Employee’s Work Injury and Illness Report (PDF)</a> to {c12}, the listed supervisor for Badger Supports.</p><p>Learn more about Worker’s Compensation: <a href=\"https://businessservices.wisc.edu/managing-risk/workers-compensation/#:~:text=Worker%27s%20compensation%20topics\" target=\"_blank\" rel=\"noopener\">https://businessservices.wisc.edu/managing-risk/workers-compensation/#:~:text=Worker%27s%20compensation%20topics</a></p>",
  "<p>All work-related injuries and illnesses must be reported within 24 hours of the occurrence of injury or illness.</p><p>If you are injured while working:</p><p>Within 24 hours of the incident, submit the <a href=\"https://businessservices.wisc.edu/wp-content/uploads/sites/546/2019/04/Employee-Work-Injury-and-Ilness-Report.pdf\" target=\"_blank\" rel=\"noopener\">Employee’s Work Injury and Illness Report (PDF)</a> to {c12}, our professional staff supervisor for Badger Supports.</p><p>Learn more about Worker’s Compensation: <a href=\"https://businessservices.wisc.edu/managing-risk/workers-compensation/#:~:text=Worker%27s%20compensation%20topics\" target=\"_blank\" rel=\"noopener\">https://businessservices.wisc.edu/managing-risk/workers-compensation/#:~:text=Worker%27s%20compensation%20topics</a></p>");
jsonEdit("repo/modules/compliance.json", "Programming · Name Tags picture: caption removed",
  ["modules", mod("programming"), "sections", byId("s82"), "fig", "caption"],
  "A single-use sticker name tag, worn while facilitating a peer support space.", "");
jsonEdit("repo/modules/compliance.json", "Eligibility quiz, question 1 reworded",
  ["modules", mod("eligibility"), "quiz", byId("q1"), "q"],
  "You need a workplace accommodation for a disability. Which route does the training name first?",
  "You need a workplace accommodation for a disability. Who does the training recommend you contact first?");
jsonEdit("repo/modules/compliance.json", "Documentation quiz, question 3, fourth choice",
  ["modules", mod("documentation"), "quiz", byId("q3"), "options", 3],
  "Canva only, since that is where they were made", "Your personal Microsoft Office account");

/* ================================================================== 5. jobaids.json */
say("\nQuick Reference (repo/modules/jobaids.json)");
jsonEdit("repo/modules/jobaids.json", "Can I Bill This Time? — the line above the title", ["aids", byId("billable"), "for"],
  "Before Logging Time", "Information to know before you bill for time.");

/* ================================================================== 6. resources.json + its generator */
say("\nResource Finder notes (repo/modules/resources.json AND ops/build_resources.mjs — the file is generated from the script)");
jsonEdit("repo/modules/resources.json", "review note", ["reviewNote"],
  "Wellness & Support owns this list. Tell them about anything you add or correct here, or the site and their workbook drift apart.",
  "Contact admin@badgersupports.org for updates or changes.");
jsonEdit("repo/modules/resources.json", "verified note removed", ["verifiedNote"],
  "Checked 28 July 2026, with the additions checked 1 August 2026.", "");
jsonEdit("repo/modules/resources.json", "provenance sentence removed", ["provenance", "note"],
  "The spreadsheet supplied 192 resources. 112 more were researched and added on 1 August 2026, each checked against the organisation's own page that day.", "");
textEdit("ops/build_resources.mjs", "review note",
  `reviewNote: "Wellness & Support owns this list. Tell them about anything you add or correct here, or the site and their workbook drift apart.",`,
  `reviewNote: "Contact admin@badgersupports.org for updates or changes.",`);
textEdit("ops/build_resources.mjs", "verified note removed",
  `verifiedNote: "Checked 28 July 2026, with the additions checked 1 August 2026.",`,
  `verifiedNote: "",`);
textEdit("ops/build_resources.mjs", "provenance sentence removed",
  `    note: "The spreadsheet supplied " + visible.length + " resources. " + additions.length +
      " more were researched and added on 1 August 2026, each checked against the organisation's own page that day.",`,
  `    note: "",`);

/* ================================================================== 7. contacts.json (ruling 3) */
say("\nPeople / Need Finder list (repo/modules/contacts.json)");
{
  const f = jsonFile("repo/modules/contacts.json");
  const list = f.data.contacts;
  const ids = list.map((c) => c.id).join(",");
  const want = "c1,c2,c3,c5,c6,c8,c9,c12,c13,c14,c15,c16";
  if (ids === want) { already++; say("  ALREADY  repo/modules/contacts.json · rows c4, c7, c10, c11 removed"); }
  else if (ids === "c1,c2,c3,c4,c5,c6,c7,c8,c9,c10,c11,c12,c13,c14,c15,c16") {
    f.data.contacts = list.filter((c) => !["c4", "c7", "c10", "c11"].includes(c.id)); f.dirty = true;
    applied++; say("  APPLY    repo/modules/contacts.json · rows c4 (Purchasing), c7 (Partnerships), c10 (Website and Technology), c11 (Other Questions) removed — as on the live site since 19 Aug");
  } else refuse("repo/modules/contacts.json · row set", "rows are " + ids);
}
jsonEdit("repo/modules/contacts.json", "c8 role: Director of Education", ["contacts", byId("c8"), "role"], "the Lead Peer Facilitator", "Director of Education");
jsonEdit("repo/modules/contacts.json", "c8 match words", ["contacts", byId("c8"), "match"], ["lead peer facilitator", "wellness", "w&s"], ["Education"]);
jsonEdit("repo/modules/contacts.json", "c13 need: Board Advisor", ["contacts", byId("c13"), "need"], "Alumni Advisor", "Board Advisor");
jsonEdit("repo/modules/contacts.json", "c13 role: the Board Advisor", ["contacts", byId("c13"), "role"], "the Alumni Advisor", "the Board Advisor");
jsonEdit("repo/modules/contacts.json", "c13 match words (Board first)", ["contacts", byId("c13"), "match"], ["alumni advisor"], ["board advisor", "alumni advisor"]);
jsonEdit("repo/modules/contacts.json", "c13 note", ["contacts", byId("c13"), "note"],
  "Resolved from the roster by title, like every other row here. If the post is vacant the row says so rather than naming somebody who no longer holds it.",
  "Resolved from the roster by title. Board Advisor and Alumni Advisor are the same post — both titles are matched, and the roster spelling stays as payroll has it. The UHS advisor is a different contact and belongs in its own row.");

/* ================================================================== 8. link-registry.json */
say("\nLink addresses (repo/modules/link-registry.json)");
jsonEdit("repo/modules/link-registry.json", "bss-request-workshop label", ["entries", byId("bss-request-workshop"), "label"], "View Workshops", "Request a Workshop");
jsonEdit("repo/modules/link-registry.json", "workshops label", ["entries", byId("workshops"), "label"], "Request a Workshop", "Workshops Request");
jsonEdit("repo/modules/link-registry.json", "Password / Access Sheet owner: Executive", ["entries", byId("pass"), "owner"], "everyone", "executive");

/* ================================================================== 9. training.json (demo defaults only — the live plan row is the fact) */
say("\nTraining defaults (repo/modules/training.json) — the live site reads its own plan; these match the demo to it");
jsonEdit("repo/modules/training.json", "Brand and Style Basics note", ["requirements", byId("brand"), "note"],
  "Review the style guide and locate the templates before creating public materials.", "Review Badger Supports Brand & Style Basics");
jsonEdit("repo/modules/training.json", "Compliance note removed", ["requirements", byId("compliance"), "note"],
  "Work through all eight required compliance modules.", "");
jsonEdit("repo/modules/training.json", "Canva Skills Guide note", ["requirements", byId("skills-guide"), "note"], "", "Learn how to use Canva.");

/* ================================================================== 10. app.js */
say("\nSite code (repo/assets/js/app.js)");
textEdit("repo/assets/js/app.js", "\"Who to ask\" → \"Director Team\" on every directorate page (ruling 4)",
  `edbh("area:" + id + ":peopleTitle", "Who to ask")`, `edbh("area:" + id + ":peopleTitle", "Director Team")`, 7);
textEdit("repo/assets/js/app.js", "Executive page: \"Your Executive Team\"",
  `edbh("area:" + id + ":teamTitle", "Who Leads Badger Supports")`, `edbh("area:" + id + ":teamTitle", "Your Executive Team")`);
textEdit("repo/assets/js/app.js", "Admin pane title: \"People Finder\"",
  `title: edt("app:top:who-to-reach-out-to", "Contact Directory")`, `title: edt("app:top:who-to-reach-out-to", "People Finder")`);
textEdit("repo/assets/js/app.js", "Admin pane title: \"Add an Account\"",
  `title: edt("app:top:add-a-person", "Add Person")`, `title: edt("app:top:add-a-person", "Add an Account")`);
textEdit("repo/assets/js/app.js", "People page group: \"Executive & Directors\"",
  `edt("app:directory:executive-leadership", "Executive Leadership")`, `edt("app:directory:executive-leadership", "Executive & Directors")`);
textEdit("repo/assets/js/app.js", "Resource Finder: \"Last Updated August 1st, 2026\" without the full stop",
  `"Last Updated August 1st, 2026.&nbsp;",`, `"Last Updated August 1st, 2026",`);

/* ================================================================== 11. events page */
say("\nEvents page (repo/assets/js/pages/events.js)");
textEdit("repo/assets/js/pages/events.js", "intro sentence",
  `text: "Upcoming events and the Badger Supports calendar. Central Time Zone.",`,
  `text: "Find upcoming events, how to help, and where to sign up!",`);
textEdit("repo/assets/js/pages/events.js", "past-events button keeps counting: \"Previous Events: N events\"",
  `text: past === 1 ? "1 event has already happened" : past + " events have already happened",`,
  `text: past === 1 ? "Previous Events: 1 event" : "Previous Events: " + past + " events",`);

/* ================================================================== 12. picture-overrides.json — the record of the 24 live picture links */
say("\nPicture links record (picture-overrides.json)");
{
  const p = path.join(ROOT, "picture-overrides.json");
  const rows = JSON.parse(fs.readFileSync(path.join(HERE, "ovimg-20260828.json"), "utf8"));
  const cur = JSON.parse(read(p));
  const next = { note: cur.note, exported: "2026-08-28", count: Object.keys(rows).length, rows };
  const same = JSON.stringify(cur.rows) === JSON.stringify(rows);
  if (same) { already++; say("  ALREADY  picture-overrides.json · 24 rows"); }
  else { writes.set(p, JSON.stringify(next, null, 1) + "\n"); applied++; say(`  APPLY    picture-overrides.json · ${cur.count || Object.keys(cur.rows || {}).length} rows → ${next.count} (as in the database on 28 Aug)`); }
}

/* ================================================================== write, or not */
for (const f of jsonCache.values()) {
  if (!f.dirty) continue;
  writes.set(f.p, JSON.stringify(f.data, null, f.indent) + (f.trailingNewline ? "\n" : ""));
}
say(`\n${applied} to apply · ${already} already in place · ${refused} refused`);
if (refused) { say("Nothing written: fix the refused lines first (the file moved since 28 Aug)."); process.exit(1); }
if (!APPLY) { say("Plan only. Run again with --apply to write " + writes.size + " file(s)."); process.exit(0); }
for (const [p, text] of writes) { fs.writeFileSync(p, text); say("  wrote " + rel(p)); }
say("Done. Now: npm run build · python3 tools/make_map.py --html · git add the files it lists · commit · push.");
