/* Announcements on the server (site/shared/announcements.mjs says what they are). The list is the `announcements`
 * setting, or the three defaults until someone saves it; each place is sent only what shows there now, and in the
 * portal only what is for the person signed in. */

import { getSetting } from "./settings.mjs";
import { sharedStateNow } from "./shared-state.mjs";
import { DEFAULT_ANNOUNCEMENTS, showing, forAudience } from "../../site/shared/announcements.mjs";

export async function announcementList(db) {
  const r = (await db.query(`SELECT value, version FROM settings WHERE key = 'announcements'`)).rows[0];
  return r ? { list: r.value, version: Number(r.version), saved: true } : { list: DEFAULT_ANNOUNCEMENTS.map((a) => ({ ...a, link: a.link && { ...a.link } })), version: 0, saved: false };
}

/* Who someone signed in is, for an announcement's `who`: a Student Supporter (trainees hold the role too), a
 * coordinator (any other SPILL role), or, as an Admin, both. */
export function audienceOf(principal) {
  if (!principal) return [];
  if (principal.master || principal.admin) return ["supporters", "staff"];
  const roles = principal.roles || [];
  return [roles.includes("supporter") ? "supporters" : null, roles.some((r) => r !== "supporter") ? "staff" : null].filter(Boolean);
}

/* "site" for the public pages, "portal" for signed-in staff, with `audience` (audienceOf) in the portal.
 * The rows come from the shared-state note while it stands (shared-state.mjs); `showing` still runs on
 * every call, so surface, audience and the break window are always judged now. */
export async function announcementsFor(db, surface, audience = null) {
  const held = await sharedStateNow(db);
  if (held) return showing(held.announcements.list, { surface, onBreak: held.onBreak === true, audience });
  const onBreak = (await getSetting(db, "intake.break", false)) === true;
  return showing((await announcementList(db)).list, { surface, onBreak, audience });
}

const inPortal = (a, audience) => a && a.on && (a.where === "portal" || a.where === "both") && forAudience(a, audience);
const words = ({ id, style, look, title, body, link }) => ({ id, style, look, title, body, link: link && link.href ? link : null });

/* The portal's announcements for this person, now and before: every one that was switched on in the portal for them
 * in some saved version of the list (settings_history), with the words it last had, when it was first switched on and,
 * once it is no longer showing, when it was switched off or taken out. Newest first. Nothing is kept about who read
 * what. */
export async function pastAnnouncements(db, audience) {
  const now = await announcementsFor(db, "portal", audience);
  const showingNow = new Set(now.map((a) => a.id));
  const rows = (await db.query(
    `SELECT value, version, updated_at FROM settings_history WHERE key = 'announcements' ORDER BY version DESC LIMIT 300`)).rows.reverse();
  const seen = new Map();
  for (const r of rows) {
    const on = new Set();
    for (const a of Array.isArray(r.value) ? r.value : []) {
      if (!inPortal(a, audience)) continue;
      on.add(a.id);
      // First switched on keeps its date; switched on again after a while off, it is showing again (no end yet).
      const was = seen.get(a.id);
      seen.set(a.id, { ...words(a), from: was ? was.from : r.updated_at, until: null, last: r.updated_at });
    }
    for (const [id, x] of seen) if (!x.until && !on.has(id)) x.until = r.updated_at;
  }
  const past = [...seen.values()].filter((x) => !showingNow.has(x.id))
    .sort((x, y) => new Date(y.until || y.last) - new Date(x.until || x.last))
    .map(({ last, ...x }) => x);
  return { now, past };
}
