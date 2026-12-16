/* ITEM 9, 14 August 2026 — THE ROSTER FORMAT CHECK RUNS ON EVERY IMPORT.
 *
 * The helper paragraph telling a director to standardise graduation terms, phone numbers and
 * payroll slots "before applying changes" came off the screen, because the import already does
 * that work and shows what it proposes. This file is the evidence, and it is honest about the
 * one branch it cannot drive.
 *
 * WHAT IT PROVES
 *   1 the three normalisations he named happen, with the year-only rule intact
 *   2 the import REVIEW carries them per row, so they are seen before anything is written
 *   3 the stored-value branch — the columns a file leaves out — is REACHABLE, which it was not
 *
 * WHAT IT CANNOT PROVE, AND WHY THAT MATTERS
 *   Branch 3 fires only on a value stored untidily by an earlier upload. Every write path in
 *   the product today runs the same reader, so a clean database cannot produce one — which is
 *   precisely why the broken version of that loop passed every suite for two weeks. Its
 *   reachability is therefore asserted STRUCTURALLY below, against the contract, not by a
 *   round trip. Do not delete that assertion for looking unlike the others.
 *
 * Run: SITE=http://127.0.0.1:PORT BOOTSTRAP_SECRET=... node ops/p9_importtidy.mjs
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true` and import a roster of fictional people over the one that is there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const { FIELDS, readCell, normaliseTerm } = await import("../netlify/lib/fields.mjs");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`); };

let COOKIE = "";
async function api(action, body = {}) {
  const r = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}) },
    body: JSON.stringify({ action, ...body }) });
  const set = r.headers.get("set-cookie");
  if (set) COOKIE = set.split(";")[0];
  return r.json();
}

console.log(`\nThe roster format check, on import — ${SITE}\n${"=".repeat(64)}`);

/* ---- 1 · the rule he named, built by hand from the contract ---- */
check('a graduation entered as a year only is spring of that year', normaliseTerm("2027") === "Spring 2027",
      `got ${JSON.stringify(normaliseTerm("2027"))}`);
check('...and a term with no year is never guessed at', normaliseTerm("Spring") === "Spring",
      `got ${JSON.stringify(normaliseTerm("Spring"))}`);

/* ---- 3 · REACHABILITY, by construction ----
   The broken loop skipped every key the file carried and then required the key to be present in
   an object that only ever held the keys the file carried. Both guards, one object: no field
   could satisfy them together. The fix reads the STORED profile, which is a different object,
   populated from the record rather than from the file. This asserts the contradiction is gone
   in the only terms available without a legacy row: for at least one real field, a value that
   the reader would change can exist on a record while the file omits its column. */
const tidyable = FIELDS.filter((f) => !f.core && ["term", "phone", "slot"].includes(f.type));
check(`there are tidyable fields to reach (${tidyable.length})`, tidyable.length >= 3,
      tidyable.map((f) => `${f.key}:${f.type}`).join(" "));
const legacy = tidyable.map((f) => {
  const probeValue = f.type === "term" ? "2027" : f.type === "phone" ? "6087515555" : "01 ed";
  const read = readCell(f, probeValue);
  return { key: f.key, from: probeValue, to: read.value, changes: read.value !== probeValue };
});
check("every tidyable field would report a legacy value as a change",
      legacy.every((l) => l.changes), JSON.stringify(legacy));

/* ---- 2 · the review carries them, per row, before anything is written ---- */
const USER = "build@wisc.edu", STARTER = fx.DEMO_PASSWORD;
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
                         name: "Demo Director", tier: "super", replace: true });
const inRes = await api("login", { username: USER, password: STARTER });
check("signed in as the seeded director", inRes && inRes.ok === true, JSON.stringify(inRes).slice(0, 200));
/* THE NOTICE GATE ANSWERS FIRST. Without this the four assertions below fail with
   "please read and agree to the privacy notice" and read exactly like the feature being
   broken — the same class that once produced five green refusal assertions that had never
   reached the action they named. Reach the action before asserting anything about it. */
if ((await api("noticeState")).outstanding) await api("acceptNotice");
check("the notice gate is behind us", (await api("noticeState")).outstanding !== true);

const TARGET = "tidytest@wisc.edu";
const csv = ["username,name,gradTerm,phone,payrollSlot", `${TARGET},Tidy Tester,2029,6087515555,01 ed`].join("\n");
const dry = await api("adminImportPeople", { csv, apply: false });
const row = ((dry && dry.rows) || []).find((r) => r.username === TARGET) || {};
check("the dry run reaches the row", !!row.username, JSON.stringify(dry).slice(0, 300));
const tidied = (row.tidied || []).join(" | ");
check("the review names the graduation it would rewrite", /2029/.test(tidied) && /Spring 2029/.test(tidied), tidied);
check("...the phone it would reformat", /\(608\)/.test(tidied), tidied);
check("...and the payroll slot it would correct", /01 ED/i.test(tidied), tidied);
check("the dry run says it is a dry run", dry.preview === true, JSON.stringify(dry).slice(0, 160));
const roster = await api("adminRoster");
check("nothing was written by the dry run",
      !((roster.people || roster.rows || []).some((p) => p.username === TARGET)),
      "a dry run must leave the roster alone");

/* ---- 4 · BOTH HALVES CARRY IT, AND NEITHER CARRIES THE DEAD GUARD ----
   LABELLED FOR WHAT IT IS: a source assertion, and a BACKSTOP, not evidence of behaviour. It
   is here because the branch above cannot be driven from a clean database and the failure it
   guards against is silent — a loop that reads the wrong object passes every green suite. It
   asserts a structural property, not the presence of a sentence: the loop must read the STORED
   profile, and must not re-test membership of the object holding the file's own columns, which
   is the contradiction that made the first version unreachable. */
const SRC = {
  server: fs.readFileSync(path.join(HERE, "..", "netlify", "actions", "people.mjs"), "utf8"),
  mock:   fs.readFileSync(path.join(HERE, "..", "repo", "assets", "js", "app.js"), "utf8"),
};
for (const [half, src] of Object.entries(SRC)) {
  check(`${half}: the import reads the STORED profile for the columns a file leaves out`,
        /storedProfile\[f\.key\]/.test(src));
  check(`${half}: ...and no longer gates that loop on the file's own column set`,
        !/\[\s*"term",\s*"phone",\s*"slot"\s*\][\s\S]{0,240}f\.key in profile/.test(src) &&
        !/\["term", "phone", "slot"\][\s\S]{0,240}f\.key in profile/.test(src));
}

console.log(`\n${pass} passed, ${fail} failed`);
