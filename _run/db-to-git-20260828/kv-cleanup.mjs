#!/usr/bin/env node
/* _run/db-to-git-20260828/kv-cleanup.mjs — take the moved and dead edits OUT of the live
 * database, AFTER the files carrying them are deployed.
 *
 *   node _run/db-to-git-20260828/kv-cleanup.mjs            # plan only
 *   node _run/db-to-git-20260828/kv-cleanup.mjs --apply    # does it
 *
 * The connection string comes from `.db.env` at the package root (already on his machine,
 * git-ignored) or from a PGURL environment variable; it is never written anywhere by this
 * script. It talks to the database over its HTTPS SQL endpoint (the same protocol the site's
 * own function uses), so nothing has to be installed.
 *
 * THREE GUARDS, none of which --apply skips:
 *   1. THE DEPLOY GUARD. The live site's public help page must already say "Open Payroll".
 *      That sentence is in this batch, so if the live site still has the old one the files
 *      have not been published yet, and deleting the database copies now would put the OLD
 *      wording back on the site until they are. --no-guard exists for a rehearsal against a
 *      local database only.
 *   2. THE STALENESS GUARD. Every key is deleted only if its live value still matches the
 *      28 August snapshot (snapshot-20260828.json, digests). A key a director has edited since
 *      is left alone and reported.
 *   3. THE BACKUP. Before the first write, every row this script will touch is written whole to
 *      a file in your home folder (never inside the repo, because the plan row names people).
 *
 * WHAT IT CHANGES:
 *   · kv.overrides — 90 of the 91 text keys, both link keys and the three broken style rows
 *     are removed (moved into the files, equal to the files, orphaned by a rebuild, or ruled
 *     out on 28 Aug). `area:wellness:ownTitle` stays — the section it belongs to is hidden by
 *     his 17 Aug ruling and the edit is dormant, not dead. `blocks` is untouched.
 *   · kv.contacts_list, kv.quizov, kv.linkRegistry — deleted; the shipped files now carry the
 *     live edits (his rulings 2 and 3 of 28 Aug), and the five SPILL link entries and the three
 *     SPILL contact rows become visible on the live site for the first time.
 *   · kv.training_plan — the three notes are set to the words the page has been showing through
 *     in-page edits, so the Training pane and the page agree.
 *   · edits — one row per change, action "maintenance:db-to-git-20260828", so the site's own
 *     change history shows what happened and holds the old values.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPLY = process.argv.includes("--apply");
const NO_GUARD = process.argv.includes("--no-guard");
/* The connection string: PGURL if set, else NETLIFY_DATABASE_URL from `.db.env` at the package
   root (git-ignored, already on his machine). Read, never printed, never written anywhere. */
const PGURL = process.env.PGURL || (() => {
  try {
    const env = fs.readFileSync(path.resolve(HERE, "..", "..", ".db.env"), "utf8");
    const m = env.match(/^\s*(?:export\s+)?(?:NETLIFY_DATABASE_URL|PGURL)\s*=\s*"?([^"\n]+)"?\s*$/m);
    return m ? m[1].trim() : "";
  } catch { return ""; }
})();
if (!PGURL) { console.error("No connection string: set PGURL, or put NETLIFY_DATABASE_URL=... in .db.env at the package root."); process.exit(2); }
const SNAP = JSON.parse(fs.readFileSync(path.join(HERE, "snapshot-20260828.json"), "utf8"));
const ACTOR = process.env.ACTOR || "sinn@badgersupports.org";
const dig = (v) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);

/* ---------- the database, over HTTPS ---------- */
const endpoint = "https://" + new URL(PGURL).hostname + "/sql";
async function sql(query, params = []) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Neon-Connection-String": PGURL, "Neon-Raw-Text-Output": "true", "Neon-Array-Mode": "false", "Content-Type": "application/json" },
    body: JSON.stringify({ query, params }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error("database refused: " + text.slice(0, 300));
  return JSON.parse(text).rows || [];
}
const kvGet = async (key) => { const r = await sql("select value from kv where key = $1", [key]); return r.length ? JSON.parse(r[0].value) : undefined; };
const kvSet = (key, value) => sql("update kv set value = $2::jsonb, updated_at = now() where key = $1", [key, JSON.stringify(value)]);
const kvDel = (key) => sql("delete from kv where key = $1", [key]);
const logEdit = (label, target, summary, prev, next) =>
  sql("insert into edits (ts, actor, actor_name, tier, action, label, target, summary, prev, next, ip) values (now(), $1, $2, 'super', 'maintenance:db-to-git-20260828', $3, $4, $5, $6::jsonb, $7::jsonb, '')",
    [ACTOR, "Nicholas Sinn", label, target, summary, JSON.stringify(prev ?? null), JSON.stringify(next ?? null)]);

/* ---------- why each override key goes ---------- */
const KEEP = new Set(["area:wellness:ownTitle"]);
const REASON = {
  moved: ["ui.access", "find:review", "events:intro", "find:verified", "req:brand:note", "help:hours:body", "help:training:h",
    "find:lastChecked", "help:training:body", "req:compliance:note", "area:executive:blurb", "home:quicknav:report",
    "req:skills-guide:note", "auto:resources:div5>p3", "area:executive:teamTitle", "admin:pane:contacts:title",
    "area:business:peopleTitle", "area:programs:peopleTitle", "admin:pane:addperson:title", "track:sec:eligibility:s14:html",
    "track:sec:eligibility:s86:html", "auto:events:div>div>div3>button", "help:hours:go:module-compliance",
    "people:group:executive-leadership", "track:sec:programming:s82:fig:cap", "auto:resources/c/mentalemotionalhealth:div5>p3",
    "auto:module/jobaids/billable:p",
    "track:sec:documentation:quiz:q:where-do-the-materials-you-made-1oxg:option:canva-only-since-that-is-where-t-1wil"],
  same: ["home:heroText", "chrome:footer1", "home:heroTitle", "home:reportTitle", "module:links:note", "module:report:title",
    "account:signoutNote", "req:compliance:title", "events:empty:upcoming", "app:reqRow:this-one-is-self-reported",
    "people:group:advisors-and-campus-partners", "links:item:brand-style-guide:label", "admin:pane:person:note"],
  ruled: ["chrome:footerLegal", "track:sec:programming:s25:html"],
  dead: ["smoke.key", "admin:intro", "home:igTitle", "chrome:footer2", "chrome:footer3", "home:areasText", "home:shoutText",
    "events:admin:add", "chrome:footerFund", "chrome:footerHelp", "events:admin:panel", "module:report:note", "admin:eventtax:note",
    "admin:pane:add:note", "admin:pane:tidy:note", "module:training:foot", "admin:pane:links:note", "chrome:footerA11yMail",
    "events:admin:settings", "admin:pane:events:note", "admin:pane:import:note", "admin:pane:notice:note", "admin:pane:signin:note",
    "auto:resources:div4>p3", "admin:pane:person:title", "admin:pane:announce:note", "admin:pane:contacts:note",
    "admin:pane:training:note", "admin:pane:addperson:note", "admin:pane:resources:note", "admin:pane:permissions:note",
    "auto:module/training:div2>p", "auto:home:div4>section>div3>a", "auto:module/report:div>button", "auto:module/report:div4>div2>p",
    "auto:module/report:div>button2", "auto:module/report:div>button3", "links:item:this-intranet:label",
    "app:paintMyTraining:records-note", "auto:home:div4>div>section>div2>a", "links:item:accountability-tracker:label",
    "app:paintMyTraining:where-to-raise-something", "app:paintMyTraining:resources-for-when-someone-needs",
    "app:paintMyTraining:the-procedures-as-quick-reference", "auto:area/business:div2>div2>section>div2>div>div3>span4",
    "auto:area/business:div2>div2>section>div2>div>div3>span3>span2>span2",
    "auto:module/compliance/payroll:div>div2>section>div>div>div3>div>button"],
};
const WHY = {};
for (const [why, keys] of Object.entries(REASON)) for (const k of keys) WHY[k] = why;
{ /* the classification must cover the snapshot exactly — a key with no reason is a key nobody decided about */
  const snapKeys = Object.keys(SNAP.overrides_digest.text);
  const missing = snapKeys.filter((k) => !WHY[k] && !KEEP.has(k));
  const extra = Object.keys(WHY).filter((k) => !SNAP.overrides_digest.text[k]);
  if (missing.length || extra.length) { console.error("classification does not match the snapshot", { missing, extra }); process.exit(2); }
}
const NOTES = { brand: "Review Badger Supports Brand & Style Basics", compliance: "", "skills-guide": "Learn how to use Canva." };

const say = (s) => console.log(s);
let refused = 0;
say((APPLY ? "APPLYING" : "PLAN ONLY (add --apply)") + " against " + new URL(PGURL).hostname);

/* ---------- guard 1: the deploy ---------- */
if (!NO_GUARD) {
  const r = await fetch("https://home.badgersupports.org/modules/help.json", { cache: "no-store" });
  const txt = r.ok ? await r.text() : "";
  if (!txt.includes("Open Payroll")) { say("STOP: the live site's help page does not say \"Open Payroll\" yet — the files in this batch are not published. Push first, wait for the build, run again."); process.exit(1); }
  say("deploy guard: the live help page already carries this batch — go on");
}

/* ---------- read everything, back it up ---------- */
const live = {};
for (const k of ["overrides", "contacts_list", "quizov", "linkRegistry", "training_plan"]) live[k] = await kvGet(k);
const backupPath = path.join(os.homedir(), "bss-db-backup-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
if (APPLY) { fs.writeFileSync(backupPath, JSON.stringify(live, null, 1)); say("backup written: " + backupPath); }
else say("backup would be written to your home folder as bss-db-backup-<time>.json");

/* ---------- overrides ---------- */
const ov = live.overrides || { text: {}, links: {}, styles: {} };
const next = JSON.parse(JSON.stringify(ov));
const counts = { moved: 0, same: 0, ruled: 0, dead: 0 };
say("\nkv.overrides");
for (const [k, why] of Object.entries(WHY)) {
  if (!(k in (ov.text || {}))) { say(`  gone     text ${k} (already absent)`); continue; }
  if (dig(ov.text[k]) !== SNAP.overrides_digest.text[k]) { refused++; say(`  REFUSED  text ${k} — edited since 28 Aug, left alone`); continue; }
  delete next.text[k]; counts[why]++;
}
for (const k of Object.keys(SNAP.overrides_digest.links)) {
  if (!(k in (ov.links || {}))) continue;
  if (dig(ov.links[k]) !== SNAP.overrides_digest.links[k]) { refused++; say(`  REFUSED  link ${k} — edited since 28 Aug, left alone`); continue; }
  delete next.links[k];
}
for (const k of Object.keys(SNAP.overrides_digest.styles)) {
  if (!(k in (ov.styles || {}))) continue;
  if (ov.styles[k] !== "[object Object]") { refused++; say(`  REFUSED  style ${k} — no longer the broken value, left alone`); continue; }
  delete next.styles[k];
}
say(`  remove ${counts.moved} moved into the files · ${counts.same} already equal to the files · ${counts.ruled} ruled out 28 Aug · ${counts.dead} orphaned by rebuilds · ${Object.keys(ov.links || {}).length - Object.keys(next.links).length} links · ${Object.keys(ov.styles || {}).length - Object.keys(next.styles).length} broken styles`);
say(`  keep   ${Object.keys(next.text).length} text key(s): ${Object.keys(next.text).join(", ") || "none"} · blocks untouched (${(ov.blocks && ov.blocks.hidden || []).length} hidden)`);

/* ---------- the three whole-list rows ---------- */
const drops = [];
for (const [key, label] of [["contacts_list", "the People / Need Finder list"], ["quizov", "the two saved quizzes"], ["linkRegistry", "the links list"]]) {
  say("\nkv." + key + " — " + label);
  if (live[key] === undefined) { say("  gone     (already absent)"); continue; }
  const empty = (Array.isArray(live[key]) && live[key].length === 0) || (live[key] && typeof live[key] === "object" && Object.keys(live[key]).length === 0);
  if (empty) { say("  empty    (already cleared on the site — the quizzes were reset from the admin pane on 27 Aug at 22:11 — nothing to delete)"); continue; }
  if (dig(live[key]) !== dig(SNAP[key])) { refused++; say("  REFUSED  edited since 28 Aug, left alone"); continue; }
  say("  delete   (the shipped file carries it now)"); drops.push(key);
}

/* ---------- the plan notes ---------- */
say("\nkv.training_plan — the three notes");
const plan = live.training_plan || {};
const planNext = JSON.parse(JSON.stringify(plan));
let planChanges = 0;
for (const [id, note] of Object.entries(NOTES)) {
  const cur = plan[id] && plan[id].note;
  if (cur === note) { say(`  same     ${id}`); continue; }
  if (cur !== SNAP.training_plan_notes[id]) { refused++; say(`  REFUSED  ${id} — note edited since 28 Aug (${JSON.stringify(cur)}), left alone`); continue; }
  planNext[id].note = note; planChanges++;
  say(`  set      ${id}: ${JSON.stringify(cur)} → ${JSON.stringify(note)}`);
}

/* ---------- write, or not ---------- */
say("");
if (refused) say(`${refused} item(s) refused and left alone — everything else still proceeds.`);
if (!APPLY) { say("Plan only. Nothing changed. Run again with --apply."); process.exit(0); }

await kvSet("overrides", next);
await logEdit("Page wording", "overrides", "Moved into the files, equal to the files, orphaned, or ruled out on 28 Aug 2026 — see _run/db-to-git-20260828/", ov, next);
say("wrote kv.overrides");
for (const key of drops) {
  await kvDel(key);
  await logEdit(key, key, "Deleted: the shipped file carries the live edits now (28 Aug 2026 rulings)", live[key], null);
  say("deleted kv." + key);
}
if (planChanges) {
  await kvSet("training_plan", planNext);
  await logEdit("Training plan", "training_plan", "Notes set to the words the page was showing through in-page edits", plan, planNext);
  say("wrote kv.training_plan");
}
say("Done. Open the live site and look: Help, the Executive page, People, Resources, Events, Admin › Contact Directory (now People Finder).");
