#!/usr/bin/env node
/* do-it.mjs — the data half, in one run, with nothing left for you to click.
 *
 * WHAT IT DOES, in order, stopping at the first thing that looks wrong:
 *   1  signs in and holds a token, the same one the browser holds
 *   2  says what Lucy's "Make a Bracelet" record actually stores
 *   3  adds the 19 events, by APPENDING to the site's own current file
 *   4  adds the 14 standing weekly meetings
 *
 * WHY IT IS SAFE TO RUN UNATTENDED, given step 3 is a whole-list replace:
 *   - the file it uploads is the site's own adminEventsCsv output with rows
 *     appended. Nothing is retyped, so nothing can be lost by retyping it.
 *   - it runs the import with apply:false first and REFUSES TO APPLY if the
 *     server reports a single removal. A run that would delete something stops
 *     and names what it would have deleted.
 *   - it is idempotent: a row whose name and date already exist is skipped, so
 *     a second run adds nothing.
 *   - the import is versioned server-side either way, so Bulk Add > Earlier
 *     versions rolls it back.
 *
 * CREDENTIALS: BSI_USER and BSI_PASS from the environment, or it asks once.
 * Nothing is written to disk and nothing is logged.
 */
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const API = process.env.BSI_API || "https://home.badgersupports.org/api";
let TOKEN = "";

const say = (s = "") => console.log(s);
const die = (s) => {
  console.log("\n  STOPPED. " + s + "\n  Nothing further was changed.\n");
  process.exit(1);
};

async function api(action, payload = {}) {
  const body = JSON.stringify(Object.assign({ action, token: TOKEN }, payload));
  let r;
  try {
    r = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body,
    });
  } catch (e) {
    die("could not reach " + API + " (" + String(e.message || e) + ").");
  }
  if (!r.ok) die("the server answered " + r.status + " to " + action + ".");
  try { return await r.json(); } catch (e) { die(action + " did not answer JSON."); }
}

function ask(q, hidden) {
  return new Promise((res) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      /* echo off, so a password is not left on screen or in a scrollback */
      rl._writeToOutput = function (s) {
        if (s.indexOf("\n") >= 0) rl.output.write("\n");
        else if (s.indexOf(q) === 0) rl.output.write(q);
      };
    }
    rl.question(q, (a) => { rl.close(); if (hidden) say(""); res(String(a).trim()); });
  });
}

/* ------------------------------------------------------------- CSV, both ways */
function parseCsv(text) {
  const rows = [];
  let row = [], f = "", q = false;
  const t = String(text || "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') { f += '"'; i++; }
      else if (ch === '"') q = false;
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(f); f = ""; }
    else if (ch === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else f += ch;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.length > 1 || String(r[0] || "").trim());
}
const cell = (v) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const toCsv = (rows) => rows.map((r) => r.map(cell).join(",")).join("\n");

/* --------------------------------------------------------------------- go */
say("");
say("  Badger Supports - the events data, in one run.");
say("");

const user = process.env.BSI_USER || await ask("  Sign-in address: ");
const pass = process.env.BSI_PASS || await ask("  Password: ", true);

const login = await api("login", { username: user, password: pass, remember: false });
if (!login || !login.ok || !login.token) die((login && login.error) || "sign-in was refused.");
TOKEN = login.token;
const me = (login.user && (login.user.name || login.user.username)) || user;
say("  signed in as " + me);
say("");

/* ---- 1 - what Lucy's event actually stores ------------------------------ */
const ev = await api("events", {});
if (!ev || !ev.ok) die((ev && ev.error) || "unable to read the events list.");
const today = String(ev.now || "").slice(0, 10);
const bracelet = (ev.events || []).filter((e) => /bracelet/i.test(e.name || ""));
say("  1 - Make a Bracelet");
if (!bracelet.length) {
  say("      NOT ON THE SITE AT ALL. The save never landed, so it is not a display");
  say("      problem. It is in the 19 rows below, so step 2 puts it there.");
} else {
  for (const b of bracelet) {
    const past = String(b.endDate || b.date) < today;
    say("      " + b.name + " - date " + (b.date || "(none)") + " - status " + b.status + " - id " + b.id);
    if (past) {
      say("      THAT DATE IS IN THE PAST (today is " + today + "), so the list hides it.");
      say("      That is why there is no August section: sections are made from the");
      say("      events that survive the filter, not from a list of months.");
    } else {
      say("      That date is in the future, so the list should be showing it.");
    }
  }
}
say("");

/* ---- 2 - the 19 events, appended to the site's own file ----------------- */
say("  2 - adding the events");
const cur = await api("adminEventsCsv", {});
if (!cur || !cur.ok) die((cur && cur.error) || "unable to download the current events file.");
const curRows = parseCsv(cur.csv);
const head = curRows[0];
const iName = head.indexOf("name"), iDate = head.indexOf("date");
if (iName < 0 || iDate < 0) die("the events file has no name or date column.");
const have = new Set(curRows.slice(1).map(
  (r) => String(r[iName] || "").trim().toLowerCase() + "|" + (r[iDate] || "")));

const mine = parseCsv(readFileSync(join(HERE, "badger-supports-new-events.csv"), "utf8"));
const myHead = mine[0];
/* COLUMN NAMES, NOT POSITIONS. The server owns the column order and it has moved
   before; matching by name means a reordered file still lands in the right cells. */
const add = [];
for (const r of mine.slice(1)) {
  const rec = {};
  myHead.forEach((h, i) => { rec[h] = r[i] == null ? "" : r[i]; });
  const key = String(rec.name || "").trim().toLowerCase() + "|" + (rec.date || "");
  if (have.has(key)) { say("      already there, skipped - " + rec.name + " (" + rec.date + ")"); continue; }
  add.push(head.map((h) => (rec[h] == null ? "" : rec[h])));
  have.add(key);
}

if (!add.length) {
  say("      nothing new to add.");
} else {
  const merged = toCsv([head].concat(curRows.slice(1)).concat(add));
  const check = await api("adminImportEvents", { csv: merged, apply: false });
  if (!check || !check.ok) die((check && check.error) || "the file was refused.");
  const pv = check.preview || {};
  const rm = (pv.removed || []).length;
  say("      " + (pv.added || []).length + " to add, " + (pv.changed || []).length +
      " to change, " + rm + " to remove");
  if (pv.newTypes && pv.newTypes.length) say("      creating event types: " + pv.newTypes.join(", "));
  /* THE GUARD. This file is the server's own list with rows on the end, so a
     removal means the merge is wrong, not that the data wants deleting. */
  if (rm) die("the import would DELETE " + rm + " event(s): " + (pv.removed || []).join(", ") + ". Refused.");
  const done = await api("adminImportEvents", { csv: merged, apply: true });
  if (!done || !done.ok) die((done && done.error) || "the import was refused.");
  say("      added " + add.length + ". Saved as version " + done.version + " - roll back from Bulk Add.");
}
say("");

/* ---- 3 - the 14 standing weekly meetings -------------------------------- */
say("  3 - adding the weekly meetings");
const WEEKLY = JSON.parse(readFileSync(join(HERE, "weekly-meetings.json"), "utf8"));
const already = new Set((ev.weekly || []).map((w) => w.dir + "|" + w.day + "|" + w.start));
const todo = WEEKLY.filter((m) => !already.has(m.dir + "|" + m.day + "|" + m.start));
const skipped = WEEKLY.length - todo.length;

/* IT WAITS FOR THE DEPLOY RATHER THAN GIVING UP ON IT.
   `adminSaveWeeklyMeeting` SHIPS WITH THIS PORT, so on a run started right after
   `git push` it does not exist yet - Netlify is still building. Telling you to
   come back and re-run is a second command, and one command is the whole point.
   So: probe, and if the build is not live yet, poll until it is.

   THE PROBE IS A READ, NOT A WRITE, AND THE FIRST VERSION OF IT WAS A WRITE.
   It sent an empty meeting and read a refusal as proof the action existed:

       const r = await api("adminSaveWeeklyMeeting", { meeting: {} });
       if (r && r.ok) return true;          // <- this branch WRITES

   That branch is only unreachable while the server happens to refuse a nameless
   meeting. Validation loosens; a probe whose safety depends on someone else's
   check staying strict is a probe that will write a blank record one day, on a
   loop, six minutes long. Caught in review before it ran anywhere.

   `events` answers the same question and cannot write. The port adds
   `weekly: await readWeekly()` to that payload and the build before it has no
   such key at all - so an array means the new server is live, and anything else
   means it is not there yet. If a future payload ever carries the key without
   the action, the writes below are simply refused and reported; the failure mode
   is a message, not a record. */
async function weeklyLive() {
  const r = await api("events", {});
  return !!(r && r.ok && Array.isArray(r.weekly));
}

let live = await weeklyLive();
if (!live) {
  const WAIT_MS = 6 * 60 * 1000, STEP = 15000;
  say("      the action is not on production yet - waiting for the deploy");
  say("      (this ships with the port; up to six minutes, Ctrl-C is safe)");
  const until = Date.now() + WAIT_MS;
  while (!live && Date.now() < until) {
    await new Promise((r) => setTimeout(r, STEP));
    process.stdout.write(".");
    live = await weeklyLive();
  }
  say("");
}

if (!live) {
  say("      still not there after six minutes. Check the Netlify deploy, then");
  say("      run this again - everything above it is already done and this step");
  say("      picks up where it left off.");
} else {
  let made = 0, blocked = "";
  for (const m of todo) {
    const r = await api("adminSaveWeeklyMeeting", { meeting: m });
    if (r && r.ok) { made++; continue; }
    blocked = (r && r.error) || "refused";
    break;
  }
  say("      added " + made + (skipped ? ", " + skipped + " already there" : "") +
      (blocked ? " - then stopped: " + blocked : "."));
}
say("");
say("  Done. Nothing was deployed.");
say("");
