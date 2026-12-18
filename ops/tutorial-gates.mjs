/* The gates that keep the tutorials in step with the site (portal/tutorials.js, the recording in
 * site/assets/tutorial/scenes.json made by ops/tutorial-scenes.mjs). npm run check and test/tutorials.test.mjs run
 * tutorialFindings(); ops/tutorial-scenes.mjs stores codeFingerprint() with each recording.
 *
 *   errors   a tutorial names a screen the recording doesn't have, or words the registry doesn't, or no page of its own
 *            for the floating ? (`pages`, matching one of its screens), or has no editable
 *            icon and listing (copy/portal-help.mjs, whose list of tutorials must be tutorials.js's); a screen is seen
 *            as someone the recording has no account for; the recording answers an action the server no longer has
 *            or one that now changes something (a recording may only ever answer reads); or it holds an address
 *            that isn't a fictional one, or a private-page token.
 *   warnings the portal's code has changed since the recording (the files are named): the screens a tutorial shows
 *            may now ask for something else, so record again — `npm run tutorial-scenes` re-records and walks every
 *            tutorial in a browser, and fails if any stop can't find what it points at. */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import crypto from "node:crypto";
import { register } from "node:module";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
export const SCENES = path.join(ROOT, "site", "assets", "tutorial", "scenes.json");
export const SPILLER = "fictional.tutorial@wisc.edu";
/* Addresses a recording may hold: the fictional staff (example.org), the one fictional SPILLer, the development test
 * inbox, and Badger Supports' own shared inboxes (in the site's text and its emails). Anyone else's is replaced. */
const SHARED = new Set(["spill@badgersupports.org", "hiring@badgersupports.org", "admin@badgersupports.org", "hello@badgersupports.org", "fictional.tester@badgersupports.org"]);
export const fictionalAddress = (a) => /@example\.(org|com)$/i.test(a) || a === SPILLER || SHARED.has(String(a).toLowerCase());

// The browser modules import "/shared/…" (the site's own address for site/shared); in Node that is this folder.
let hooked = false;
function shareHook() {
  if (hooked) return;
  hooked = true;
  const shared = url.pathToFileURL(path.join(ROOT, "site", "shared")).href;
  register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, next) { return next(s.startsWith("/shared/") ? ${JSON.stringify(shared)} + s.slice(7) : s, c); }`)}`);
}

/* The code that draws the screens a recording answers: every portal and library script, but not the tutorials' own. */
const OWN = new Set(["site/assets/js/portal/tutorials.js", "site/assets/js/portal/tutorial.js", "site/assets/js/portal/help.js", "site/assets/js/portal/help-fab.js"]);
export function codeFingerprint() {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".js")) {
        const rel = path.relative(ROOT, p).split(path.sep).join("/");
        if (!OWN.has(rel)) out[rel] = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex").slice(0, 16);
      }
    }
  };
  walk(path.join(ROOT, "site", "assets", "js", "portal"));
  walk(path.join(ROOT, "site", "assets", "js", "lib"));
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

export async function tutorialFindings() {
  const out = [];
  const err = (msg) => out.push({ level: "error", msg });
  const warn = (msg) => out.push({ level: "warn", msg });
  let data;
  try { data = JSON.parse(fs.readFileSync(SCENES, "utf8")); } catch (e) { err(`no recording (${e.code || e.message}): run npm run tutorial-scenes`); return out; }
  shareHook();
  const { TUTORIALS, titleKey, summaryKey, wordsKey } = await import("../site/assets/js/portal/tutorials.js");
  const { FIELD_BY_KEY } = await import("../site/shared/registry.mjs");
  const { TUTORIAL_IDS, tutorialTitleKey } = await import("../site/shared/copy/portal-help.mjs");
  process.env.SPILL_ENV = process.env.SPILL_ENV || "test";
  const { ACTIONS } = await import("../netlify/lib/router.mjs");

  // Every part an editor can change: the registry lists the same tutorials, each with its icon and whether it is listed.
  const ids = TUTORIALS.map((x) => x.id);
  for (const id of ids) if (!TUTORIAL_IDS.includes(id)) err(`${id}: not in copy/portal-help.mjs › TUTORIAL_IDS, so its place in help.order can't be edited`);
  for (const id of TUTORIAL_IDS) if (!ids.includes(id)) err(`copy/portal-help.mjs lists ${id}, which tutorials.js doesn't have`);
  for (const id of ids) for (const k of [`help.tut.${id}.icon`, `help.tut.${id}.visible`, tutorialTitleKey(id)]) if (!FIELD_BY_KEY[k]) err(`${id}: no editable ${k}`);
  for (const x of TUTORIALS) {
    if (x.live) continue;
    if (tutorialTitleKey(x.id) !== titleKey(x)) err(`${x.id}: named by ${titleKey(x)} here but ${tutorialTitleKey(x.id)} in help.order`);
    for (const k of [titleKey(x), summaryKey(x)]) if (!FIELD_BY_KEY[k]) err(`${x.id}: no words for ${k}`);
    if (!x.stops.length || !x.stops[0].scene) err(`${x.id}: its first stop names no screen`);
    // The floating ? offers a tutorial on its `pages`: one of them must be a screen the tutorial itself shows.
    const at = x.stops.filter((s) => s.scene && data.scenes[s.scene]).map((s) => data.scenes[s.scene].hash.replace(/^#/, ""));
    if (!(x.pages || []).length) err(`${x.id}: no pages, so the floating ? never offers it`);
    else if (!at.some((p) => x.pages.some((re) => re.test(p)))) err(`${x.id}: none of its pages is a screen it shows (${at.join(", ")})`);
    for (const s of x.stops) {
      if (s.scene && !data.scenes[s.scene]) err(`${x.id} › ${s.key}: the recording has no screen ${s.scene}`);
      for (const part of ["heading", "body"]) if (!FIELD_BY_KEY[`${wordsKey(x, s)}.${part}`]) err(`${x.id} › ${s.key}: no words for ${wordsKey(x, s)}.${part}`);
    }
  }
  for (const [id, sc] of Object.entries(data.scenes)) {
    if (!data.roles[sc.role]) err(`screen ${id}: nobody recorded to see it as (${sc.role})`);
    for (const [action] of sc.answers) {
      if (!ACTIONS[action]) err(`screen ${id}: answers ${action}, which the server no longer has`);
      else if (ACTIONS[action].write !== false) err(`screen ${id}: answers ${action}, which changes something; a recording may only answer reads`);
    }
  }
  for (const [action] of data.shared || []) {
    if (!ACTIONS[action]) err(`shared answers: ${action}, which the server no longer has`);
    else if (ACTIONS[action].write !== false) err(`shared answers: ${action}, which changes something; a recording may only answer reads`);
  }
  // Nothing real: staff are example.org, the one SPILLer is fictional, and no private-page token is kept.
  const text = JSON.stringify(data);
  const odd = [...new Set(text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])].filter((a) => !fictionalAddress(a));
  if (odd.length) err(`the recording holds addresses that aren't fictional: ${odd.slice(0, 5).join(", ")}`);
  if (/#t=(?!tutorial\b)[A-Za-z0-9_-]+/.test(text)) err("the recording holds a private-page token");

  const now = codeFingerprint();
  const was = data.code || {};
  const changed = Object.keys({ ...now, ...was }).filter((f) => now[f] !== was[f]);
  if (changed.length) warn(`the portal's code changed since the tutorials were recorded (${changed.slice(0, 6).join(", ")}${changed.length > 6 ? `, and ${changed.length - 6} more` : ""}): `
    + "start SPILL_TESTING_ALLOWED=1 npm run dev -- --memory, then npm run tutorial-scenes to record again and walk every tutorial");
  return out;
}
