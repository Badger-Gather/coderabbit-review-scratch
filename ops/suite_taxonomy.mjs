/* The taxonomy production actually holds, and the SPILL training path driven through it.
 *
 * ARCH-L31. Every check in this package runs against the taxonomy the CODE ships as a default —
 * `craft · workshop · peergroup · tabling · hub · meeting · social · training · outreach ·
 * sstraining` (netlify/actions/events.mjs, DEFAULT_TYPES) — and the live site holds a different
 * one. Its categories were made in the browser and took their ids from their labels:
 * `craftnight`, `dogsoncall`, `navigatinghousing`, `spill`, beside Workshop, Tabling, Social,
 * Training, Meeting and Outreach.
 *
 * THAT IS NOT A COSMETIC DIFFERENCE, and 25 August 2026 is the day it stopped being one. The
 * SPILL page's training list read `e.type === "sstraining"` and showed "No training is booked
 * yet" on a site with five sessions in the diary — because `sstraining` is a DEFAULT, a default
 * only ever answers a store that has never been written to, and the live category is `spill`.
 * The screen was repaired by keying on the TEAM instead of the id. Nothing has ever driven that
 * repair against a taxonomy shaped like the live one, which is what this file is for.
 *
 * WHAT IT ASSERTS, and why each one cannot be satisfied by the wrong thing:
 *
 *   1. The live-shaped taxonomy is accepted by the real action and reads back through the real
 *      action. `adminSaveEventTaxonomies` is a super-admin write and `events` is what the page
 *      calls; neither is stood in for.
 *   2. THE INVARIANT: an event's stored `spill` flag and its stored `team` agree. netlify/lib/
 *      evmark.mjs decides both at save, from the same answer, and the failure this file exists
 *      for is precisely the two disagreeing — a card painted in the training colour that the
 *      training list cannot see, or the reverse. Asserted under BOTH shapes of the taxonomy, so
 *      it holds whether or not the category declares its team.
 *   3. THE PATH ITSELF: with the category declaring its team, a session put in the diary comes
 *      back through `events` and is found by the page's own three ways in — the event's stored
 *      team, the category's declared team, or the shipped default's id. Those three are written
 *      out BY HAND here from the rule app.js states above paintDpSpillTraining(), never imported
 *      from the code under test: an expectation computed by the thing being tested passes
 *      whatever that thing does.
 *
 * WHAT IT DELIBERATELY DOES NOT DO. It does not change DEFAULT_TYPES or EVENT_TYPES_DEFAULT.
 * Which words a director sees in a picker is Nicholas's decision and the file that holds the
 * defaults says so in those words. What this suite can do is REPORT, on every run, what a
 * live-shaped category with no declared team does to the SPILL page — which is the sentence he
 * needs in order to decide.
 *
 * Run:  SITE=http://127.0.0.1:8888 node ops/suite_taxonomy.mjs
 * Through ops/check.mjs it is pointed at a throwaway database of its own.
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
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true` and save events and their taxonomies over the ones that are there");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};
const note = (text) => console.log(`  ..   ${text}`);

let COOKIE = "";
async function api(action, body = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(COOKIE ? { cookie: COOKIE } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const set = res.headers.get("set-cookie");
  if (set) COOKIE = set.split(";")[0];
  return res.json();
}
async function signIn(username, password) {
  COOKIE = "";
  const out = await api("login", { username, password });
  if (out && out.ok && (await api("noticeState")).outstanding) await api("acceptNotice");
  return out;
}

console.log(`\nThe taxonomy production holds, and the SPILL training path — ${SITE}\n${"=".repeat(70)}`);

/* THE RIG'S OWN SUPER ADMIN FIRST, AND `bootstrap` ONLY AS A FALLBACK. 3 September 2026, found
   by the first full ops/audit.mjs pass after this file was registered.
   ops/check.mjs gives every suite a database of its own; ops/audit.mjs starts ONE rig for the
   whole pass and shares it, and ops/p9_importtidy.mjs — the other `server: true` row — creates
   accounts on it. `bootstrap` refuses the moment the roster holds more than two people ("the
   second lock, and it is the one that still works after the key leaks"), so on a shared rig it
   answered "Unknown action.", nothing was created, and this suite reported "could not sign in as
   the seeded super admin" — a setup failure wearing the shape of a finding.
   ops/dev.mjs --seed creates director@wisc.edu at tier super with the rig's demo password, so
   that account is there under both runners. bootstrap stays as the fallback for a rig somebody
   started without --seed. */
const SEEDED = "director@wisc.edu";
const FALLBACK = "taxonomy-super@wisc.edu";
const SUPER_PW = fx.DEMO_PASSWORD;
let SUPER = SEEDED;
let rootIn = await signIn(SEEDED, SUPER_PW);
if (!rootIn || rootIn.ok !== true) {
  SUPER = FALLBACK;
  await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SUPER_PW,
                           name: "Taxonomy Super", tier: "super", replace: true });
  rootIn = await signIn(SUPER, SUPER_PW);
}
if (!rootIn || rootIn.ok !== true) {
  console.log(` FAIL  could not sign in as a super admin on this rig — ${JSON.stringify(rootIn).slice(0, 200)}`);
  console.log(`\n${pass} passed, ${fail + 1} failed\n`);
  process.exit(0);
}
note(`signed in as ${SUPER}`);

/* ---------------------------------------------------------------- the live shape
   The ten categories the live site holds, with the ids it made for them. `spill` is the one
   that matters and the one whose id nothing in the code expects. Tones are the shipped
   vocabulary; the LABELS and the IDS are what this file is about. */
const LIVE_TYPES = [
  { id: "craftnight",         label: "Craft Night",        tone: "mulberry" },
  { id: "dogsoncall",         label: "Dogs On Call",       tone: "bronze" },
  { id: "navigatinghousing",  label: "Navigating Housing", tone: "teal" },
  { id: "spill",              label: "SPILL",              tone: "teal" },
  { id: "workshop",           label: "Workshop",           tone: "teal" },
  { id: "tabling",            label: "Tabling",            tone: "bronze" },
  { id: "social",             label: "Social",             tone: "mulberry" },
  { id: "training",           label: "Training",           tone: "aubergine" },
  { id: "meeting",            label: "Meeting",            tone: "ink" },
  { id: "outreach",           label: "Outreach",           tone: "brick" },
];

/* A category an event already uses cannot be dropped — the action refuses by name, and it is
   right to. Whatever the seeded diary is using is carried through HIDDEN, which is what
   retiring a category looks like, so the visible list is the live one. Derived from the store
   rather than listed, so a change to the seed data cannot make this file refuse to start. */
const before = await api("events", {});
const usedTypes = [...new Set((before.events || []).map((e) => String(e.type || "")).filter(Boolean))];
const usedTags = [...new Set((before.events || []).flatMap((e) => e.tags || []).map(String))];
const keep = usedTypes
  .filter((id) => !LIVE_TYPES.some((t) => t.id === id))
  .map((id) => ({ id, label: id, tone: "ink", hidden: true }));
note(`the seeded diary uses ${usedTypes.length} categor${usedTypes.length === 1 ? "y" : "ies"}` +
     `${keep.length ? ` — ${keep.map((k) => k.id).join(" ")} carried through hidden, which is what retiring one looks like` : ""}`);
const TAGS = usedTags.map((id) => ({ id, label: id, hidden: false }));

/* The page's own three ways in, written out by hand from the rule app.js states above
   paintDpSpillTraining(). Not imported: an expectation the code under test computes passes
   whatever that code does. */
const SPILL_TEAM = "training";
const SHIPPED_SPILL_TYPE = "sstraining";
function trainingSessions(payload) {
  const trainType = new Set((payload.types || [])
    .filter((t) => t && (String(t.team || "") === SPILL_TEAM || String(t.id) === SHIPPED_SPILL_TYPE))
    .map((t) => String(t.id)));
  return (payload.events || []).filter((e) =>
    String(e.team || "") === SPILL_TEAM ||
    trainType.has(String(e.type || "")) ||
    String(e.type || "") === SHIPPED_SPILL_TYPE);
}

const soon = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

async function seed(spillTeam) {
  const types = LIVE_TYPES.map((t) => (t.id === "spill" && spillTeam ? { ...t, team: spillTeam } : t)).concat(keep);
  return api("adminSaveEventTaxonomies", { types, tags: TAGS });
}
async function putSessionInTheDiary(name, days) {
  return api("adminSaveEvent", {
    event: { name, date: soon(days), type: "spill", start: "17:00", end: "18:30",
             location: "Student Activity Center" },
  });
}

/* ================================================ 1 · the live shape, with no team declared
   THE BLANK CASE RUNS FIRST, AND IT HAS TO. `adminSaveEventTaxonomies` stores
   `team: teamId(t.team) || priorTeam(t.id)` — a save that names no team keeps whatever the
   category already had, which is the merge rule netlify/lib/evmark.mjs states in full and is
   correct. It also means a blank case run SECOND measures the first case's answer: the first
   version of this file did exactly that and reported a category whose team it had just cleared
   as still carrying "training". Cold store first. */
const savedBlank = await seed("");
check("the live-shaped taxonomy is accepted by adminSaveEventTaxonomies, with no team declared",
  !!savedBlank && savedBlank.ok === true, JSON.stringify(savedBlank).slice(0, 240));

const blankSave = await putSessionInTheDiary("Blank team training", 8);
const blankEv = (blankSave.events || []).find((e) => e.name === "Blank team training");
check("a session of the live SPILL category saves against a category with no declared team",
  !!blankEv, JSON.stringify(blankSave).slice(0, 240));

let blankSeen = null;
if (blankEv) {
  /* THE INVARIANT, AND IT IS THE ONLY THING ASSERTED ABOUT THIS CASE. Whether a category with
     no declared team SHOULD reach the SPILL page is a data decision — see the report at the
     bottom — and asserting either answer would forbid the other. What must never happen is the
     two halves disagreeing: a card painted in the training colour that the training list cannot
     see, or a session on the list wearing another team's colour. */
  check("with no team declared, the stored team and the stored SPILL flag agree",
    (String(blankEv.team || "") === SPILL_TEAM) === (blankEv.spill === true),
    `team ${JSON.stringify(blankEv.team || "")}, spill ${JSON.stringify(!!blankEv.spill)}`);
  blankSeen = trainingSessions(await api("events", {})).some((e) => e.name === "Blank team training");
}

/* ============================================== 2 · the live shape, with the team declared */
const savedDeclared = await seed(SPILL_TEAM);
check("the same taxonomy saves with the SPILL category declaring Student Supporter Training",
  !!savedDeclared && savedDeclared.ok === true, JSON.stringify(savedDeclared).slice(0, 240));

const readBack = await api("events", {});
const ids = (readBack.types || []).map((t) => String(t.id));
const missing = LIVE_TYPES.map((t) => t.id).filter((id) => !ids.includes(id));
check("every live category reads back through the action the page calls",
  missing.length === 0, `absent from the events payload: ${missing.join(", ")}`);
check("the live SPILL category is `spill`, not the `sstraining` this build ships as a default",
  ids.includes("spill") && !ids.includes(SHIPPED_SPILL_TYPE),
  `the payload carries ${ids.join(" ")}`);

const declaredSave = await putSessionInTheDiary("Live taxonomy training", 7);
const declaredEv = (declaredSave.events || []).find((e) => e.name === "Live taxonomy training");
check("a session of the live SPILL category saves",
  !!declaredEv, JSON.stringify(declaredSave).slice(0, 240));

if (declaredEv) {
  check("its stored team and its stored SPILL flag agree — the invariant evmark.mjs decides both from",
    (String(declaredEv.team || "") === SPILL_TEAM) === (declaredEv.spill === true),
    `team ${JSON.stringify(declaredEv.team || "")}, spill ${JSON.stringify(!!declaredEv.spill)}`);
  check("with the category declaring its team, the session wears Badger SPILL's colour",
    String(declaredEv.team || "") === SPILL_TEAM,
    `team ${JSON.stringify(declaredEv.team || "")}`);
}

/* The member's own read, and the page's own filter over it. This is the assertion the
   25 August defect would have failed: five sessions in the diary and an empty list. */
const asMember = await api("events", {});
const found = trainingSessions(asMember).filter((e) => e.name === "Live taxonomy training");
check("the SPILL page's training list finds it — the screen that went empty on 25 August 2026",
  found.length === 1,
  `${trainingSessions(asMember).length} session(s) matched the page's three ways in, none of them this one`);

/* =================================================== 3 · what the same save does the SECOND time
   THE MECHANISM BEHIND THE INVARIANT, IF IT FAILED ABOVE, and it is worth measuring rather than
   reasoning about: netlify/actions/events.mjs computes `e.spill` from `e.team` on one line and
   ASSIGNS `e.team` on the next, so a new event's SPILL mark is decided from a team that has not
   been derived yet. An edit of the same event therefore sees the team the first save stored and
   answers differently. Saving the same session again is the shortest way to show that. */
if (declaredEv) {
  const again = await api("adminSaveEvent", {
    event: { id: declaredEv.id, name: "Live taxonomy training", date: soon(7), type: "spill",
             start: "17:00", end: "18:30", location: "Student Activity Center" },
  });
  const twice = (again.events || []).find((e) => e.id === declaredEv.id);
  check("saving the same session again does not change what it says about itself",
    !!twice && !!twice.spill === !!declaredEv.spill,
    `first save: spill ${JSON.stringify(!!declaredEv.spill)} · second save: spill ` +
    `${JSON.stringify(!!(twice && twice.spill))}  ` +
    `— netlify/actions/events.mjs:837 reads e.team, and e.team is assigned on line 844`);
}

/* ------------------------------------------------------ what a person has to decide, printed */
console.log("");
console.log("  A LIVE-SHAPED SPILL CATEGORY, AND WHAT REACHES THE SPILL PAGE");
console.log("  " + "-".repeat(68));
console.log(`  no team declared   team ${JSON.stringify((blankEv && blankEv.team) || "")}, ` +
  `spill ${JSON.stringify(!!(blankEv && blankEv.spill))} · the page ` +
  `${blankSeen ? "LISTS it" : "does NOT list it — the training panel is empty"}`);
console.log(`  team declared      team ${JSON.stringify((declaredEv && declaredEv.team) || "")}, ` +
  `spill ${JSON.stringify(!!(declaredEv && declaredEv.spill))} · the page ` +
  `${found.length ? "LISTS it" : "does NOT list it — the training panel is empty"}`);
console.log(blankSeen
  ? "  Nothing to decide about the category: the path works either way."
  : "  THE DATA DECISION named in ARCH-L31 and above DEFAULT_TYPES in netlify/actions/events.mjs:\n" +
    "  the live SPILL category has to declare Student Supporter Training as its team, or the\n" +
    "  shipped default's id has to be one the live taxonomy actually uses. Not fixed here —\n" +
    "  which words a director sees in a picker is Nicholas's call, not a backend file's.");
console.log("");

console.log(`${pass} passed, ${fail} failed\n`);
