/* safetyexit.mjs — THE SAFETY EXIT (CONNECT-SAFETY-EXIT, 12 November 2026).
 *
 * WHAT THIS IS. Every page of Connect carries a Safety Exit: one press, no confirmation, and
 * the browser leaves for a neutral page — Google — instead of whatever was on screen.
 * His ruling of 12 November 2026 set the same behaviour on all three sites (the public site,
 * Badger SPILL and here), each in its own skin; the three codebases share no code, so this
 * module is Connect's half, written to Connect's own patterns (the settings shape and the
 * version-checked save are adminReminders', netlify/actions/reminders.mjs).
 *
 * WHAT LIVES HERE, AND WHAT DOES NOT. This module holds exactly two things: the destination
 * (one kv row, `safety_exit_settings`) and the Admin pane's read and save. The exit itself is
 * a plain link in repo/index.html whose target the client points here, plus a scripted press
 * (repo/assets/js/app.js, the SAFETYEXIT section) that opens the destination in a new tab and
 * replaces the current tab with it too, so Back does not return. PRESSING THE EXIT CALLS NOTHING. No action in this module — and no action
 * anywhere — is invoked when it fires: it writes no analytics event, no beacon and no log
 * row, and that is deliberate, not an omission. The privacy notice's list of what Connect
 * records (repo/modules/legal.json, section F) does not name the Safety Exit because there
 * is nothing to name. The two reads below are settings reads of the ordinary kind: `boot`
 * carries the destination to a signed-in page beside `goals_settings`, for the reason that
 * file gives (the page being painted must not be corrected a round trip later), and
 * `safetyExitConfig` answers the signed-out sign-in page, as signinConfig does.
 *
 * THE DESTINATION. A super admin sets it under Admin › Safety Exit. It must be a full https
 * address; anything else — blank, an http address, words that are not an address — and the
 * destination is the default, https://www.google.com/ (neutral, fast, and it opens no app
 * on a phone). The fallback is applied on EVERY read (seView), not only at save time, so a
 * stored value that stops being an address can never reach a page. A save refuses a
 * non-blank value that is not an https address, with the sentence below, rather than storing
 * something the reads would then quietly ignore; a blank save clears the row back to the
 * default. The save is version-checked like the reminder settings' save: two super admins
 * editing at once get the stale sentence, not a silent overwrite.
 *
 * THE HONEST LIMIT, STATED WHERE MEMBERS READ. The Help page (repo/modules/help.json,
 * "Leaving This Site Quickly") says what the button cannot do: it replaces the page a member
 * is on, but it cannot remove every trace of Connect from the browser's history, and a
 * private window leaves less trace on a device. The button's
 * label promises an exit, nothing more.
 *
 * Twin: the Mock's safetyExitConfig, adminSafetyExit and adminSaveSafetyExit in
 * repo/assets/js/app.js. ops/suite_safetyexit.mjs compares the two; ops/p26_safetyexit.mjs
 * runs the client section.
 */

import { sql } from "../lib/db.mjs";
import { kvGet } from "../lib/store.mjs";
import { cleanMark, markClean } from "../lib/quiet.mjs";
import { spoilShared } from "../lib/warmhold.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });
/* This module's sentences are server text (netlify/lib/srvtext.mjs): a wording saved in the overrides
   document wins over the built-in as written, placeholders or not. Wired by the editability fix of
   3 December 2026 — until then this module's fmt substituted placeholders but ignored the saved
   wording, so its two sentences stood in the copy sheet with no editing path behind them. Unprimed,
   fmtSrv answers with the built-in, substituted the same way the local fmt here always did. */
const fmt = fmtSrv;

export const SE_KEY = "safety_exit_settings";
export const SE_DEFAULT = "https://www.google.com/";
const SE_MAX_LEN = 2048;

const MSG = {
  stale: () => fmt("srv:se:stale", "Unable to Save. Somebody changed the Safety Exit destination since you opened it. Reload and make your change again."),
  invalid: () => fmt("srv:se:invalid", "Unable to Save. Enter a full web address beginning with https://, or leave it blank to use the default."),
};

/* The one validation, shared by the save, every read and the client's own mirror: a full
   https address, with a host and no credentials in it. Returns the address as the URL
   parser writes it (so "https://www.google.com" and the default are the same string),
   or null for anything else. */
export function seValidDestination(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (!s || s.length > SE_MAX_LEN) return null;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  if (u.protocol !== "https:") return null;
  if (!u.hostname) return null;
  if (u.username || u.password) return null;
  return u.href;
}

/* The settings, as both halves answer them. `destination` is where the exit GOES — the
   stored address when it is one, the default otherwise. `stored` is what the row holds,
   word for word, so the pane shows a super admin the value that is being ignored when the
   fallback is doing the work, rather than hiding it behind the default. */
export function seView(v) {
  const s = v && typeof v === "object" ? v : {};
  const stored = typeof s.destination === "string" ? s.destination : "";
  return {
    destination: seValidDestination(stored) || SE_DEFAULT,
    stored,
    version: Number.isInteger(s.version) && s.version > 0 ? s.version : 0,
    updatedAt: s.updatedAt || null,
    updatedBy: typeof s.updatedBy === "string" ? s.updatedBy : "",
  };
}

/* A save checked the reminders' way: the body is either exactly one destination (blank
   clears back to the default) or a named problem the routes turn into a sentence. */
export function seCheck(body) {
  const b = body || {};
  if (typeof b.destination !== "string") return { problem: "invalid" };
  const s = b.destination.trim();
  if (!s) return { next: { destination: "" } };
  const d = seValidDestination(s);
  if (!d) return { problem: "invalid" };
  return { next: { destination: d } };
}

/* `held`, 8 December 2026 — the warm hold's copy of the row (netlify/lib/warmhold.mjs),
   handed in by boot. Undefined reads live, as every caller but boot still does; the
   fallback in seView applies to whichever copy arrived. */
async function readSettings(held) { return seView(held !== undefined ? held : await kvGet(SE_KEY, null)); }

/* Where the exit goes, for the two callers that only need the address: `boot` in
   netlify/functions/api.mjs and the public read below. */
export async function seDestination(held) { return (await readSettings(held)).destination; }

export const safetyExitRoutes = {
  /* ---------- safetyExitConfig · tier `public` ----------
     Where the exit goes, for a page nobody has signed in to yet — the sign-in page carries
     the button too. It names no person and reads one settings row: the destination is the
     address every visitor's browser would be sent to, which is not a secret this site keeps. */
  safetyExitConfig: {
    tier: "public",
    /* Answered quietly (burn hunt round 2, 11 December 2026), as signinConfig
       is: the signed-out page asks on every load, and the destination changes
       only by a save, which spoils the note. Public by design, so no key. */
    async quiet({ deploy, token }) {
      const mark = await cleanMark("safety-exit", "all", deploy, token);
      return mark && mark.reply ? mark.reply : null;
    },
    async run({ quiet }) {
      const reply = ok({ destination: await seDestination() });
      if (quiet && quiet.token !== undefined) {
        await markClean("safety-exit", "all", quiet.token, quiet.deploy, { reply });
      }
      return reply;
    },
  },

  /* ---------- adminSafetyExit · tier `super` ----------
     The pane's read: the stored value, the address in force, and who saved last. */
  adminSafetyExit: {
    tier: "super",
    async run() {
      const settings = await readSettings();
      const by = settings.updatedBy ? await sql`SELECT name FROM people WHERE username = ${settings.updatedBy}` : [];
      return ok({ settings, updatedByName: by.length ? String(by[0].name || "") : "" });
    },
  },

  /* ---------- adminSaveSafetyExit · tier `super` ----------
     Version-checked, like adminSaveReminders: the conditional upsert is the lock, and a
     save that lost the race answers with the stale sentence rather than overwriting. */
  adminSaveSafetyExit: {
    tier: "super",
    async run({ body, session }) {
      const was = await readSettings();
      if (Number(body.expectedVersion) !== was.version) return no(MSG.stale());
      const c = seCheck(body);
      if (c.problem) return no(MSG[c.problem]());
      const next = { ...c.next, version: was.version + 1, updatedAt: new Date().toISOString(), updatedBy: session.u };
      const saved = await sql`
        INSERT INTO kv (key, value, updated_at) VALUES (${SE_KEY}, ${JSON.stringify(next)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
         WHERE COALESCE((kv.value->>'version')::int, 0) = ${was.version}::int
        RETURNING key`;
      if (saved.length !== 1) return no(MSG.stale());
      /* This save writes the row with its own upsert rather than kvSet, so it empties the
         warm hold's note by name (8 December 2026): the next boot refreshes it, and no
         reader is sent to the old destination from a held copy. */
      await spoilShared(SE_KEY);
      const brief = (s) => ({ destination: s.destination, version: s.version });
      return ok({ settings: seView(next), _log: { target: SE_KEY, prev: brief(was), next: brief(seView(next)) } });
    },
  },
};
