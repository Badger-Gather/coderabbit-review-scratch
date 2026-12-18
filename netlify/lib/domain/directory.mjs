/* THE DIRECTORY — the owner, 11 October 2026: "There also should be a profile directory so student supporters can
 * see who else is a student supporter, build that into the "People" tab", with their email too.
 *
 * Everyone with SPILL access as the intranet sends it: an active Connect account holding a SPILL role. Their name,
 * pronouns, SPILL roles, Connect address and the version of their Connect photo (domain/photos.mjs); nothing about
 * their readiness, SPILLs or application. Admin and test accounts are never listed, and fictional people only while
 * testing mode is on. */

import { rolesFromLabels, holdsAnyRoleSql } from "../roles.mjs";
import { testingOn } from "../testing-flag.mjs";
import { unlessMissing } from "../db.mjs";
import { sharedStateNow } from "../shared-state.mjs";

/* Who the directory lists, as a WHERE over people p ($1 is testing mode): directory() reads
 * the list and directoryIds() only the ids, off the one rule, so the two cannot drift. */
const LISTED_WHERE = `p.intranet_active AND NOT p.removed_from_spill AND ${holdsAnyRoleSql("p.intranet_roles")}
        AND (p.account_kind = 'intranet' OR ($1 AND p.account_kind = 'fixture'))`;

/* The Directory as readers get it: the shared-state note's copy while it stands (shared-state.mjs),
 * refreshed from the database at most once an hour; with no note, the live read below. */
export async function directory(db) {
  const held = await sharedStateNow(db);
  if (held) return held.directory;
  return directoryLive(db);
}

export async function directoryLive(db) {
  const testing = await testingOn(db);
  const rows = (await db.query(
    `SELECT p.id, p.name, p.preferred_name, p.pronouns, p.email, p.intranet_roles, p.account_kind
       FROM people p
      WHERE ${LISTED_WHERE}
      ORDER BY lower(COALESCE(NULLIF(p.preferred_name, ''), NULLIF(p.name, ''), p.email)), p.email`, [testing])).rows;
  // The photos by themselves: the directory still lists everyone without them (a migration that didn't run).
  const photos = new Map(rows.length ? (await unlessMissing(db, async () => (await db.query(
    `SELECT person_id, version FROM person_photos WHERE person_id = ANY($1::uuid[])`, [rows.map((r) => r.id)])).rows, [], "person_photos"))
    .map((r) => [r.person_id, r.version]) : []);
  return rows.map((r) => ({ id: r.id, name: r.preferred_name || r.name || r.email, pronouns: r.pronouns || "", email: r.email,
    roles: rolesFromLabels(r.intranet_roles), isTest: r.account_kind === "fixture", photo: photos.get(r.id) || null }));
}

/* The ids the directory lists, without the list: photosFor (domain/photos.mjs) authorises a
 * photo by directory membership, and reading every listed person's name, roles and photo
 * version to check a handful of ids was the whole directory query per photo batch (second
 * speed audit, 2 December 2026, finding 8). */
export async function directoryIds(db) {
  const held = await sharedStateNow(db);
  if (held) return new Set(held.directory.map((p) => p.id));
  return directoryIdsLive(db);
}

export async function directoryIdsLive(db) {
  const testing = await testingOn(db);
  const rows = (await db.query(`SELECT p.id FROM people p WHERE ${LISTED_WHERE}`, [testing])).rows;
  return new Set(rows.map((r) => r.id));
}
