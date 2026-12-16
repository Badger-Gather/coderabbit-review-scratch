#!/usr/bin/env node
/* check_config.mjs — read org.config.json and say what is missing or wrong.
 *
 * House convention, from CLAUDE.md: a check's result is its stdout, never its exit code.
 * This one prints findings and exits 0 so it can be read in a pipeline. fork.mjs runs it
 * first and REFUSES on any P0, which is where the stopping happens.
 *
 * Usage:  node starter-kit/scripts/check_config.mjs [path/to/org.config.json]
 */
import { readFileSync } from "fs";
import { resolve } from "path";

const path = resolve(process.argv[2] || "starter-kit/org.config.json");
const out = [];
const P0 = (m) => out.push(["P0", m]);
const P1 = (m) => out.push(["P1", m]);
const NOTE = (m) => out.push(["note", m]);

let cfg;
try {
  cfg = JSON.parse(readFileSync(path, "utf8"));
} catch (e) {
  console.log(`P0  ${path} could not be read as JSON: ${e.message}`);
  console.log("\n1 finding. Nothing else was checked.");
  process.exit(0);
}

const get = (dotted) => dotted.split(".").reduce((o, k) => (o == null ? o : o[k]), cfg);
const blank = (v) => v === undefined || v === null || v === "" ||
                     (Array.isArray(v) && v.length === 0);

/* ---- required, because the fork cannot name itself without them ---- */
for (const k of ["org.name", "org.slug", "web.memberDomain"]) {
  if (blank(get(k))) P0(`${k} is empty. The fork has no name for itself without it.`);
}

/* ---- the slug becomes a storage prefix, a CSS prefix and part of asset filenames ---- */
const slug = get("org.slug") || "";
if (slug && !/^[a-z][a-z0-9]{1,11}$/.test(slug)) {
  P0(`org.slug "${slug}" is not usable. Lowercase letters and digits, starting with a ` +
     `letter, 2-12 characters. It becomes a localStorage prefix, a CSS class prefix and ` +
     `part of asset filenames, so it cannot carry a hyphen, a space or a capital.`);
}
const prefix = get("identity.storagePrefix") || "";
if (slug && prefix && prefix !== slug + "_") {
  P1(`identity.storagePrefix is "${prefix}" but org.slug is "${slug}". They are allowed to ` +
     `differ, but nothing in the fork will remind you again. Badger's are "bsi_" and "bsi".`);
}
if (slug && blank(prefix)) {
  NOTE(`identity.storagePrefix is empty; the fork will use "${slug}_".`);
}

/* ---- the domain the member site answers on ---- */
const dom = get("web.memberDomain") || "";
if (dom && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) {
  P0(`web.memberDomain "${dom}" is not a hostname. It is the address members type, ` +
     `e.g. home.example.org — no scheme, no path.`);
}
const isReference = cfg._reference === true;
if (dom && dom.includes("badgersupports.org")) {
  if (isReference) {
    NOTE(`web.memberDomain is Badger's own. This file is marked "_reference": true, so that ` +
         `is expected — it is the worked example, and fork.mjs refuses to read it.`);
  } else {
    P0(`web.memberDomain still points at Badger Supports. A fork that answers on the ` +
       `original's domain is the original.`);
  }
}

/* ---- the unit taxonomy: the one thing three files must agree about ---- */
const units = get("taxonomy.units") || [];
if (units.length === 0) {
  P0(`taxonomy.units is empty. Every person, every event and every page belongs to one of ` +
     `these, and three files have to agree about the list (see docs/HARDCODED.md).`);
} else {
  const ids = units.map((u) => u && u.id);
  const seen = new Set();
  for (const u of units) {
    if (!u || blank(u.id) || blank(u.title)) {
      P0(`every taxonomy.units row needs both an id and a title; found ${JSON.stringify(u)}`);
      continue;
    }
    if (!/^[a-z][a-z0-9]*$/.test(u.id)) {
      P0(`unit id "${u.id}" must be lowercase letters and digits with no separator — it is ` +
         `used as a stored value, a CSS token name and a URL fragment.`);
    }
    if (seen.has(u.id)) P0(`unit id "${u.id}" appears twice. Ids are a closed set and a ` +
                            `membership test; a duplicate silently merges two units.`);
    seen.add(u.id);
  }
  const titles = units.map((u) => (u && u.title || "").trim().toLowerCase());
  if (new Set(titles).size !== titles.length) {
    P0(`two units share a title. The roster upload matches a unit cell against the title as ` +
       `well as the id, so a shared title makes one of them unreachable from a spreadsheet.`);
  }
  if (units.length < 2) {
    P1(`only one unit is declared. The system works, but every by-unit filter, colour and ` +
       `page becomes a single choice — consider whether the unit concept earns its place.`);
  }
  if (units.length > 9) {
    P1(`${units.length} units declared. The colour-by-ownership system carries seven hue ` +
       `families; past that, two units share a colour and stop being distinguishable.`);
  }
  if (!ids.includes("executive") && !units.some(u => /exec|board|lead/i.test(u.title || ""))) {
    NOTE(`no unit reads as the leadership one. Badger's "executive" is what the site falls ` +
         `back to for anything that belongs to the whole organisation.`);
  }
}

/* ---- identity: the two rules that are code today, not config ---- */
const countries = get("identity.signinCountries");
if (Array.isArray(countries) && countries.length === 0) {
  NOTE(`identity.signinCountries is empty, meaning no country restriction. The shipped code ` +
       `hardcodes US (netlify/lib/auth.mjs SIGNIN_COUNTRY); fork.mjs rewrites it.`);
}
const mail = get("identity.emailDomains");
if (Array.isArray(mail) && mail.length === 0) {
  NOTE(`identity.emailDomains is empty, meaning any address may hold an account. Verified ` +
       `16 Sept 2026: the shipped code has no domain predicate, so this is a policy you are ` +
       `choosing to add, not one you are lifting.`);
}

/* ---- the year boundary ---- */
const m = get("year.boundaryMonth"), d = get("year.boundaryDay");
if (!Number.isInteger(m) || m < 1 || m > 12) P0(`year.boundaryMonth must be 1-12; got ${m}`);
if (!Number.isInteger(d) || d < 1 || d > 31) P0(`year.boundaryDay must be 1-31; got ${d}`);
if (blank(get("year.timezone"))) {
  P0(`year.timezone is empty. The year rolls over at midnight in a named zone; reading the ` +
     `host clock instead is the defect that turned Badger's year over at 19:00 on 30 June ` +
     `until 3 September 2026.`);
}

/* ---- legal ---- */
if (blank(get("legal.jurisdiction"))) {
  P1(`legal.jurisdiction is empty. The privacy notice and terms name a jurisdiction; a ` +
     `members' site that collects sign-in records without one is a gap, not a blank field.`);
}

/* ---- governance: a role, never a person ---- */
const approver = get("governance.approvesSpendAndDeploys") || "";
if (blank(approver)) {
  P1(`governance.approvesSpendAndDeploys is empty. Someone has to hold the deploy decision, ` +
     `and writing it down is what stops it defaulting to whoever set the site up.`);
} else if (!/\b(chair|director|advisor|adviser|board|committee|officer|lead|manager|president|treasurer|secretary|coordinator|executive|trustee|council|team|staff|steward)\b/i.test(approver)
           && /^[A-Z][a-z]+(\s+[A-Z]\.?)?\s+[A-Z][a-z]+$/.test(approver.trim())) {
  P1(`governance.approvesSpendAndDeploys reads as a person's name ("${approver}"). Name the ` +
     `ROLE instead. A named person in a config file is the dependency the handover is for.`);
}

/* ---- place ---- */
if (get("place.enabled") === true) {
  for (const k of ["place.cityName", "place.lat0", "place.lon0"]) {
    if (blank(get(k))) P0(`place.enabled is true but ${k} is empty. The map projection needs ` +
                          `an origin, and the landmark set needs a city to be of.`);
  }
  NOTE(`place.enabled is true. That turns on the campus-map and landmark-drawing system, ` +
       `which needs an OpenStreetMap extract and hand-drawn artwork. docs/HARDCODED.md ` +
       `section 5 says what it costs. Leaving it false is the smaller first release.`);
}

/* ---- report ---- */
const n0 = out.filter((r) => r[0] === "P0").length;
const n1 = out.filter((r) => r[0] === "P1").length;
for (const [sev, msg] of out) console.log(`${sev.padEnd(6)}${msg}`);
if (!out.length) console.log("No findings. The config is complete enough to fork from.");
console.log(`\n${out.length} finding(s): ${n0} P0, ${n1} P1, ${out.length - n0 - n1} note(s).`);
if (n0) console.log("fork.mjs refuses to run while a P0 stands.");
