/* CONNECT PROFILE PHOTOS — the owner, 16 October 2026: "sync Badger Connect profile photos to Badger SPILL".
 *
 * Connect says which photo each person has as an opaque version (contract §14, `photoVersion` beside the rest of the
 * Person); lib/people.mjs records it. The Connect sync then asks Connect for the photos whose version moved,
 * fifty at a time (`spillProfilePhoto`), and keeps one row each in person_photos: an uploaded picture decoded and
 * checked to really be a JPEG, PNG or WebP (never SVG) of at most 64 KiB, or a photo Connect holds as a link, kept as
 * the link (from 17 October 2026: photoSync, below). Anything else is no photo, and the portal shows initials.
 *
 * Who sees them: signed-in staff in the portal only, their own and, with People › Directory, everyone it lists.
 * Never a public page, an email, a SPILLer's response page or an export: Student Supporters stay anonymous to
 * SPILLers. A photo goes when Connect removes it, or when the person's Connect account goes off or loses its SPILL role.
 *
 * The other way (from 17 October 2026): someone uploads their own photo in the portal (uploadOwnPhoto). SPILL shows it
 * at once and the Connect sync gives it to Connect (pushUploads, contract §14 spillSetProfilePhoto). Until Connect
 * has it, Connect's word on that person's photo is about the one before, and changes nothing (recordConnectPhoto). */

import net from "node:net";
import crypto from "node:crypto";
import { profilePhotos, setProfilePhotos } from "../providers/photos.mjs";
import { providerKind } from "../providers/index.mjs";
import { accountStatus } from "../providers/roster.mjs";
import { directoryIds } from "./directory.mjs";
import { unlessMissing } from "../db.mjs";
import { audit } from "../audit.mjs";
import { SpillError } from "../errors.mjs";
import { invalidateSharedState } from "../shared-state.mjs";
import { UPLOAD_MAX_CHARS } from "../../../site/shared/photos.mjs";

export const PHOTO_MAX_BYTES = 65536;
const MAX_CHARS = Math.ceil(PHOTO_MAX_BYTES / 3) * 4;
const BATCH = 50;          // the most Connect answers in one call (contract §14)
const PER_RUN = 200;
const STATUS_BATCH = 200;  // the most spillAccountStatus answers in one call (contract §3)
const MAX_ASKED = 100;     // avatars one page asks for at once
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// What the first bytes of each kind of picture must be, so a picture is what its label says.
const LOOKS = {
  "image/jpeg": (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.length > 8 && b.subarray(0, 8).equals(PNG),
  "image/webp": (b) => b.length > 12 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
};

/* What a picture is by its first bytes, whatever it is labelled: one of LOOKS's types, or null. */
export function sniffPhoto(bytes) {
  for (const [type, looks] of Object.entries(LOOKS)) if (looks(bytes)) return type;
  return null;
}

/* ---- a photo Connect holds as a link (§14, from 2026-10-17) ----
 * The owner, 17 October 2026: "I need Badger SPILL to be able to read links from Connect for photos". Connect answers
 * such a photo with its `url` instead of a `dataUrl`. At first SPILL fetched the picture and kept a copy of at most
 * 64 KiB, so a bigger picture was no photo; then the owner, the same day: "There has to be some way to have connect
 * display the photo as a link, that SPILL can just display, and not need to transfer over large files". So SPILL keeps
 * the link (migration 030), never fetches it, and the portal's avatars load the picture from it, any size, with no
 * page address sent (portal/photos.js; netlify.toml lets portal pages show https pictures). A link that gives no
 * picture leaves the initials in the browser.
 *
 * What may be kept, since staff browsers load it: https on port 443, a host name (never an address written as
 * numbers, never localhost or a .local name), no user or password, at most 2,048 characters. Kept as the URL reads it. */
export function linkAllowed(link) {
  let u;
  try { u = new URL(String(link || "")); } catch { return false; }
  const host = u.hostname.replace(/^\[|\]$/g, "");
  return u.protocol === "https:" && (u.port === "" || u.port === "443") && !u.username && !u.password && String(link).length <= 2048 &&
    u.href.length <= 2048 && net.isIP(host) === 0 && host.includes(".") && !/\.(localhost|local|internal|invalid)$/i.test(host) &&
    host.toLowerCase() !== "localhost";
}

/* The photo rows themselves. A database without 030 has no `link` column: a picture is kept the old way, and a link
 * isn't kept at all (keepLink → false), so photoSync asks again once the migration has run. */
async function keepPicture(db, personId, version, contentType, bytes) {
  const sql = (link) => `INSERT INTO person_photos (person_id, version, content_type, bytes) VALUES ($1, $2, $3, $4)
     ON CONFLICT (person_id) DO UPDATE SET version = EXCLUDED.version, content_type = EXCLUDED.content_type,
       bytes = EXCLUDED.bytes,${link ? " link = NULL," : ""} fetched_at = NOW()
     RETURNING (xmax = 0) AS added`;
  const args = [personId, version, contentType, bytes];
  const r = await unlessMissing(db, () => db.query(sql(true), args), () => db.query(sql(false), args), "person_photos.link");
  // The Directory carries each person's photo version (shared-state.mjs): a kept photo empties the note.
  await invalidateSharedState();
  return !!(r.rows[0] && r.rows[0].added);
}
async function keepLink(db, personId, version, link) {
  const r = await unlessMissing(db, () => db.query(
    `INSERT INTO person_photos (person_id, version, content_type, bytes, link) VALUES ($1, $2, NULL, NULL, $3)
     ON CONFLICT (person_id) DO UPDATE SET version = EXCLUDED.version, content_type = NULL, bytes = NULL,
       link = EXCLUDED.link, fetched_at = NOW()
     RETURNING (xmax = 0) AS added`, [personId, version, link]), null, "person_photos.link");
  if (r) await invalidateSharedState();
  return r ? { added: !!(r.rows[0] && r.rows[0].added) } : null;
}

/* A data URL from Connect → { contentType, bytes }, or null for anything SPILL won't show. */
export function decodePhoto(dataUrl) {
  const s = typeof dataUrl === "string" ? dataUrl : "";
  if (s.length > MAX_CHARS + 30) return null;
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(s);
  if (!m) return null;
  const bytes = Buffer.from(m[2], "base64");
  if (!bytes.length || bytes.length > PHOTO_MAX_BYTES || !LOOKS[m[1]](bytes)) return null;
  return { contentType: m[1], bytes };
}

const cleanVersion = (v) => (v ? String(v).slice(0, 100) : null);

/* The sync's part (worker.mjs › TASKS.photos): ask Connect for each photo whose version moved, once per change. An
 * uploaded picture is kept as the picture; a photo Connect holds as a link is kept as the link, never fetched
 * (`linked` counts them), so a link photo of any size shows. Anything else is no photo: `refused`, and `tooBig` as
 * well for a picture over what person_photos holds. Of those `stored`, `added` were new to SPILL; the rest replaced
 * what it had. */
export async function photoSync(db, { fetchPhotos = (subjects) => profilePhotos(db, subjects) } = {}) {
  // A photo uploaded on SPILL that Connect hasn't taken yet stands: Connect would answer with the one before it.
  const uploading = await uploadsWaiting(db);
  // An Admin account linked to Connect asks by its Connect account (people.mjs › applyConnectProfileToAdmins).
  const want = (await db.query(
    `SELECT p.id, COALESCE(p.intranet_subject, a.connect_subject) AS intranet_subject, p.photo_version
       FROM people p LEFT JOIN master_accounts a ON p.account_kind = 'master' AND a.account = p.master_user
      WHERE p.photo_version IS NOT NULL AND p.photo_version IS DISTINCT FROM p.photo_fetched
        AND COALESCE(p.intranet_subject, a.connect_subject) IS NOT NULL
      ORDER BY p.updated_at LIMIT ${PER_RUN}`)).rows.filter((p) => !uploading.has(p.id));
  let stored = 0, added = 0, refused = 0, removed = 0, linked = 0, tooBig = 0;
  for (let i = 0; i < want.length; i += BATCH) {
    const part = want.slice(i, i + BATCH);
    const answers = new Map();
    for (const a of await fetchPhotos(part.map((p) => p.intranet_subject))) if (a && a.sub) answers.set(String(a.sub), a);
    for (const p of part) {
      const a = answers.get(p.intranet_subject);
      // Connect's answer is the newest word on the photo: its version replaces the feed's. Not answered: kept as it is.
      const version = a ? cleanVersion(a.version) : p.photo_version;
      const link = a && version && !a.dataUrl && linkAllowed(a.url) ? new URL(a.url).href : null;
      // Nothing person_photos would refuse (decodePhoto): one such row rolled back the whole run, everyone's photos with it.
      const pic = a && version && !link ? decodePhoto(a.dataUrl) : null;
      if (!pic && a && version && !link && typeof a.dataUrl === "string" && a.dataUrl.length > MAX_CHARS) tooBig++;
      if (link) {
        const kept = await keepLink(db, p.id, version, link);
        if (!kept) continue;   // a database without 030: asked again once it has run
        stored++; linked++;
        if (kept.added) added++;
      } else if (pic) {
        stored++;
        if (await keepPicture(db, p.id, version, pic.contentType, pic.bytes)) added++;
      } else if (a) {
        const gone = await db.query(`DELETE FROM person_photos WHERE person_id = $1`, [p.id]);
        if (gone.rowCount) { removed++; await invalidateSharedState(); }
        if (version) refused++;
      }
      await db.query(`UPDATE people SET photo_version = $2, photo_fetched = $2 WHERE id = $1`, [p.id, version]);
    }
  }
  return { stored, added, refused, removed, linked, tooBig, more: want.length === PER_RUN };
}

/* Copy All Photos (Operations › Health › Sync One Part; worker.mjs › TASKS.photos with `recopy`). The owner, 17 October
 * 2026: "I want to do a manual append/edit copying over all of the matching photos from connect to those with student
 * supporters accounts". Sync Now fetches only the photos whose version moved, and never again one that gave no picture
 * (a link that timed out, say); this marks every photo Connect has for someone with SPILL access as not yet fetched, so
 * photoSync copies each of them again, adding it or replacing SPILL's copy. Run after photoCatchUp, which has just
 * recorded everyone's version. Returns how many wait to be copied. */
export async function photoRecopy(db) {
  await db.query(`UPDATE people SET photo_fetched = NULL WHERE photo_version IS NOT NULL AND photo_fetched IS NOT NULL`);
  return Number((await db.query(
    `SELECT count(*)::int AS n FROM people p LEFT JOIN master_accounts a ON p.account_kind = 'master' AND a.account = p.master_user
      WHERE p.photo_version IS NOT NULL AND p.photo_fetched IS NULL
        AND COALESCE(p.intranet_subject, a.connect_subject) IS NOT NULL`)).rows[0].n);
}

/* The catch-up (worker.mjs › TASKS.photos, once a day). Connect puts a member back in the feed only when their record
 * changes, and an upload is such a change (§14); a photo uploaded before Connect began sending versions never was, so
 * the feed alone left those members on initials (the owner, 16 October 2026: "the iamges are not populating as they
 * should, investigate why"). This asks Connect for the version of everyone with SPILL access, through the status
 * action sign-ins already use (≤ 200 a call), and records the ones that moved; photoSync then fetches those pictures.
 * Only the version is taken from the answer. A Connect that doesn't send versions changes nothing.
 *
 * What Connect said is counted, so Sync Now can say it in words (portal/run-summary.js; the owner, 16 October 2026,
 * after a catch-up that asked about 32 people and changed nothing: "the profile photos still isn't coming in"):
 * `withPhoto` people Connect has a photo for (uploaded, or a link since 17 October 2026: §14), `noPhoto` people it has none for, `silent` people it said nothing about photos for (a Connect that doesn't send them, or no answer). */
export async function photoCatchUp(db, { status = accountStatus } = {}) {
  const people = (await db.query(
    `SELECT id, intranet_subject, photo_version FROM people
      WHERE intranet_subject IS NOT NULL AND intranet_active AND NOT removed_from_spill ORDER BY id`)).rows;
  let moved = 0, withPhoto = 0, noPhoto = 0, silent = 0;
  for (let i = 0; i < people.length; i += STATUS_BATCH) {
    const part = people.slice(i, i + STATUS_BATCH);
    const answers = new Map();
    for (const a of (await status(db, part.map((p) => p.intranet_subject))) || []) if (a && a.sub) answers.set(String(a.sub), a);
    for (const p of part) {
      const a = answers.get(p.intranet_subject);
      if (!a || a.photoVersion === undefined) { silent++; continue; }
      const hasAccess = a.active === true && !a.gone && !a.removedFromSpill;
      const version = photoVersionFrom(a, p, { hasAccess });
      if (version) withPhoto++; else noPhoto++;
      if (version === (p.photo_version || null)) continue;
      if (await recordConnectPhoto(db, p.id, version, { hasAccess })) moved++;
    }
  }
  return { asked: people.length, moved, withPhoto, noPhoto, silent };
}

/* How many people SPILL shows a Connect photo for now. */
export async function photosHeld(db) {
  return unlessMissing(db, async () => Number((await db.query(`SELECT count(*)::int AS n FROM person_photos`)).rows[0].n), 0, "person_photos");
}

/* What lib/people.mjs does with a record's photoVersion: the version to keep (null drops the picture). */
export function photoVersionFrom(rec, person, { hasAccess }) {
  if (!hasAccess) return null;
  if (rec.photoVersion === undefined) return person ? person.photo_version : null;   // a Connect that doesn't send photos yet
  return cleanVersion(rec.photoVersion);
}

/* The portal's avatars (actions/staff.mjs › people.photos): [{ id, version, src }] for the ids asked about that this
 * person may see, their own and, with the directory, anyone it lists. Others are left out without saying why. */
export async function photosFor(db, principal, ids) {
  const asked = [...new Set((Array.isArray(ids) ? ids : []).map(String))].slice(0, MAX_ASKED)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!asked.length) return [];
  const listed = principal.has("directory.read") ? await directoryIds(db) : new Set();
  const may = asked.filter((id) => id === principal.personId || listed.has(id));
  if (!may.length) return [];
  // A photo is never worth a failed page: no person_photos table (a migration that didn't run) is no photos, and
  // no `link` column (030) is the pictures alone.
  const read = (cols) => async () => (await db.query(
    `SELECT person_id, version, content_type, bytes${cols} FROM person_photos WHERE person_id = ANY($1::uuid[])`, [may])).rows;
  const rows = await unlessMissing(db, read(", link"), () => unlessMissing(db, read(""), [], "person_photos"), "person_photos.link");
  // A link is the browser's to load (portal/photos.js); a picture comes in the answer itself.
  return rows.map((r) => ({ id: r.person_id, version: r.version,
    src: r.link || `data:${r.content_type};base64,${Buffer.from(r.bytes).toString("base64")}` }));
}

/* ---- a photo uploaded on SPILL (from 2026-10-17) ---- */

const UPLOADS_PER_RUN = 10;                 // the most Connect is offered in one call (contract §14)
const RETRY_MIN_MS = 5 * 60 * 1000;         // a photo Connect couldn't take is offered again after 5 minutes,
const RETRY_MAX_MS = 6 * 60 * 60 * 1000;    // then 10, 20, … and never more often than every 6 hours after that

/* The people whose uploaded photo hasn't reached Connect yet: a Set of person ids (empty before migration 029). */
export async function uploadsWaiting(db) {
  return new Set(await unlessMissing(db, async () => (await db.query(`SELECT person_id FROM photo_uploads`)).rows.map((r) => r.person_id), [], "photo_uploads"));
}

/* Connect's word on one person's photo (the feed, a sign-in, the daily catch-up): the version recorded, the picture
 * dropped when there's none. Except while their own upload waits to reach Connect: then Connect is describing the photo
 * before it, and nothing changes. Losing SPILL access drops both the photo and the upload. Returns whether it changed. */
export async function recordConnectPhoto(db, personId, version, { hasAccess = true } = {}) {
  if (hasAccess && (await uploadsWaiting(db)).has(personId)) return false;
  if (!hasAccess) await unlessMissing(db, () => db.query(`DELETE FROM photo_uploads WHERE person_id = $1`, [personId]), null, "photo_uploads");
  const before = (await db.query(`SELECT photo_version FROM people WHERE id = $1`, [personId])).rows[0];
  await db.query(`UPDATE people SET photo_version = $2 WHERE id = $1`, [personId, version]);
  let dropped = 0;
  if (!version) dropped = (await db.query(`DELETE FROM person_photos WHERE person_id = $1`, [personId])).rowCount;
  // The Directory carries each person's photo version (shared-state.mjs): a photo that arrived or
  // went away empties the note; the same version recorded again changes nothing it lists.
  if (dropped || !before || before.photo_version !== version) await invalidateSharedState();
  return true;
}

/* The person's Connect account, when they have SPILL access through it: an intranet account's own, or the one an Admin
 * account is linked to. null otherwise (a fictional person, an Admin account with no link, someone switched off). */
async function connectSubjectOf(db, personId) {
  const r = (await db.query(
    `SELECT p.account_kind, p.intranet_subject, p.intranet_active, p.removed_from_spill, a.connect_subject
       FROM people p LEFT JOIN master_accounts a ON p.account_kind = 'master' AND a.account = p.master_user
      WHERE p.id = $1`, [personId])).rows[0];
  if (!r) return null;
  // A standalone instance's own people (Phase 2, W6): their photo is kept here, under their local subject.
  if (r.account_kind === "local") return providerKind("photos") === "standalone" && r.intranet_subject && r.intranet_active && !r.removed_from_spill ? r.intranet_subject : null;
  if (r.account_kind === "intranet") return r.intranet_subject && r.intranet_active && !r.removed_from_spill ? r.intranet_subject : null;
  if (r.account_kind === "master") return r.connect_subject || null;
  return null;
}

/* Someone's own photo, uploaded in the portal (actions/staff.mjs › me.photo.set): a JPEG, PNG or WebP data URL Connect
 * would take (site/shared/photos.mjs; the browser makes it one). Kept and shown at once, and queued for Connect. Only
 * for someone whose SPILL access comes from Connect, since that is where it goes. Returns { photo, waiting }. */
export async function uploadOwnPhoto(db, personId, dataUrl) {
  const sub = await connectSubjectOf(db, personId);
  if (!sub) throw new SpillError("photo.no_connect", "no Connect account to keep the photo on", { status: 409 });
  const s = typeof dataUrl === "string" ? dataUrl : "";
  if (s.length > UPLOAD_MAX_CHARS) throw new SpillError("photo.too_big", "photo over Connect's limit", { status: 413 });
  const pic = decodePhoto(s);
  if (!pic) throw new SpillError("photo.not_picture", "not a JPEG, PNG or WebP", { status: 400 });
  const version = `spill-${crypto.createHash("sha256").update(s).digest("hex").slice(0, 32)}`;
  await keepPicture(db, personId, version, pic.contentType, pic.bytes);
  await db.query(`UPDATE people SET photo_version = $2, photo_fetched = $2 WHERE id = $1`, [personId, version]);
  await db.query(
    `INSERT INTO photo_uploads (person_id, version) VALUES ($1, $2)
     ON CONFLICT (person_id) DO UPDATE SET version = EXCLUDED.version, queued_at = NOW(), attempts = 0, next_try_at = NOW(),
       last_try_at = NULL, last_error = NULL`, [personId, version]);
  await audit(db, { actorId: personId, action: "people.photo_uploaded", targetType: "person", targetId: personId, details: { bytes: pic.bytes.length } });
  return { photo: version, waiting: true };
}

/* Whether this person's uploaded photo still waits to reach Connect, for the Account page: null when nothing waits. */
export async function uploadStatus(db, personId) {
  const r = await unlessMissing(db, async () => (await db.query(
    `SELECT queued_at, attempts, last_try_at, last_error FROM photo_uploads WHERE person_id = $1`, [personId])).rows[0], null, "photo_uploads");
  return r ? { waiting: true, since: r.queued_at, tried: r.attempts, lastTry: r.last_try_at, error: r.last_error || null } : null;
}

/* The sync's part (worker.mjs › TASKS.photoUploads): uploaded photos offered to Connect, at most UPLOADS_PER_RUN a run.
 * Connect answers each: `saved` (it is now the member's Connect photo; SPILL takes Connect's version for it, so the
 * feed carrying it fetches nothing), or `refused` / `notOurs` (Connect won't keep it: the upload stops waiting, and
 * Connect's own photo comes back with the next catch-up). A Connect that can't be reached, or doesn't have the action
 * yet, changes nothing on Connect: each photo waits and is offered again later (RETRY_MIN_MS, doubling to RETRY_MAX_MS),
 * and the run itself succeeds, so nothing else in the sync waits on photos. Never throws for Connect's sake. */
export async function pushUploads(db, { send = (offers) => setProfilePhotos(db, offers), limit = UPLOADS_PER_RUN } = {}) {
  const rows = await unlessMissing(db, async () => (await db.query(
    `SELECT u.person_id, u.version, u.attempts, f.version AS held, f.content_type, f.bytes
       FROM photo_uploads u LEFT JOIN person_photos f ON f.person_id = u.person_id
      WHERE u.next_try_at <= NOW() ORDER BY u.next_try_at LIMIT $1 FOR UPDATE OF u SKIP LOCKED`, [limit])).rows, [], "photo_uploads");
  const total = await unlessMissing(db, async () => Number((await db.query(`SELECT count(*)::int AS n FROM photo_uploads`)).rows[0].n), 0, "photo_uploads");
  if (!rows.length) return total ? { sent: 0, waiting: total } : { unchanged: true };
  const offer = [];
  let dropped = 0;
  for (const r of rows) {
    const sub = await connectSubjectOf(db, r.person_id);
    // No Connect to give it to any more, or the picture isn't the one uploaded: nothing to send.
    if (!sub || r.held !== r.version || !r.bytes) { await db.query(`DELETE FROM photo_uploads WHERE person_id = $1`, [r.person_id]); dropped++; continue; }
    offer.push({ ref: r.person_id, sub, dataUrl: `data:${r.content_type};base64,${Buffer.from(r.bytes).toString("base64")}`, attempts: r.attempts });
  }
  if (!offer.length) return { sent: 0, dropped, waiting: total - dropped };
  const later = async (ids, why) => db.query(
    `UPDATE photo_uploads SET attempts = attempts + 1, last_try_at = NOW(), last_error = $2,
            next_try_at = NOW() + LEAST($3::bigint * power(2, attempts)::bigint, $4::bigint) * interval '1 millisecond'
      WHERE person_id = ANY($1::uuid[])`, [ids, String(why).slice(0, 200), RETRY_MIN_MS, RETRY_MAX_MS]);
  let out;
  try { out = await send(offer.map(({ ref, sub, dataUrl }) => ({ ref, sub, dataUrl }))); }
  catch (e) {
    await later(offer.map((o) => o.ref), e.code || e.message || "unavailable");
    // `lastError`, not `error`: the run went fine; the photos just wait (Sync Now says so, not "failed").
    return { sent: 0, dropped, waiting: total - dropped, lastError: e.code || "unavailable" };
  }
  const answers = new Map((out && Array.isArray(out.results) ? out.results : []).map((x) => [String(x && x.ref), x]));
  let sent = 0, refused = 0;
  const unanswered = [];
  for (const o of offer) {
    const a = answers.get(o.ref);
    if (a && a.outcome === "saved") {
      await db.query(`DELETE FROM photo_uploads WHERE person_id = $1`, [o.ref]);
      const v = cleanVersion(a.photoVersion);
      if (v) {
        await db.query(`UPDATE person_photos SET version = $2 WHERE person_id = $1`, [o.ref, v]);
        await db.query(`UPDATE people SET photo_version = $2, photo_fetched = $2 WHERE id = $1`, [o.ref, v]);
        // Connect's version for the photo is now the one the Directory carries (shared-state.mjs).
        await invalidateSharedState();
      }
      sent++;
    } else if (a && (a.outcome === "refused" || a.outcome === "notOurs")) {
      await db.query(`DELETE FROM photo_uploads WHERE person_id = $1`, [o.ref]);
      // Connect keeps the photo it had: SPILL fetches that one again at the next catch-up.
      await db.query(`UPDATE people SET photo_fetched = NULL WHERE id = $1`, [o.ref]);
      refused++;
    } else unanswered.push(o.ref);
  }
  if (unanswered.length) await later(unanswered, "no answer");
  return { sent, refused, dropped, waiting: total - dropped - sent - refused };
}

/* The version of one person's photo, for `me` and the directory: null when SPILL holds none. */
export async function photoVersionOf(db, personId) {
  const r = await unlessMissing(db, async () => (await db.query(`SELECT version FROM person_photos WHERE person_id = $1`, [personId])).rows[0], null, "person_photos");
  return r ? r.version : null;
}
