/* Standalone photos (multi-campus Phase 2, W6): a member's photo is kept in this
 * instance's own store, under the same discipline as Connect's (64 KiB, a picture whose
 * first bytes match its label). Uploading works for a local person — it refused with
 * photo.no_connect while uploads only had somewhere else to go — the push that follows
 * is the instance saving to itself, and the portal's avatars read the picture back. */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, sql } from "./helpers.mjs";
import { setProviderSelectionForTest } from "../netlify/lib/providers/index.mjs";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const picture = (fill = 64) => `data:image/png;base64,${Buffer.concat([PNG, Buffer.alloc(fill, 7)]).toString("base64")}`;

let db1, tx, photos, provider;

before(async () => {
  setProviderSelectionForTest({ identity: "standalone", roster: "standalone", resources: "standalone", training: "standalone", photos: "standalone" });
  db1 = await freshDatabase();
  const standalone = await import("../netlify/lib/providers/standalone-identity.mjs");
  standalone.setIdentityConfigForTest({ localAccounts: true, domains: ["example.edu"] });
  ({ tx } = await import("../netlify/lib/db.mjs"));
  photos = await import("../netlify/lib/domain/photos.mjs");
  provider = await import("../netlify/lib/providers/standalone-photos.mjs");
  await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:ada@example.edu', 'ada@example.edu', '{}', 'Ada', 'Ada', '', TRUE,
                     ARRAY['SPILL Student Supporter'], FALSE, '', TRUE, 'local')`);
});
after(async () => { await db1.close(); await closeAdmin(); });

const adaId = async () => (await sql(`SELECT id FROM people WHERE email = 'ada@example.edu'`))[0].id;

test("a local person's upload is kept here, and the push saves it to the same store", async () => {
  const id = await adaId();
  const up = await tx((db) => photos.uploadOwnPhoto(db, id, picture()));
  assert.ok(up.photo.startsWith("spill-"));
  const waiting = await tx((db) => photos.uploadStatus(db, id));
  assert.equal(waiting.waiting, true);
  const pushed = await tx((db) => photos.pushUploads(db));
  assert.equal(pushed.sent, 1, JSON.stringify(pushed));
  const afterStatus = await tx((db) => photos.uploadStatus(db, id));
  assert.equal(afterStatus, null);
  const version = await tx((db) => photos.photoVersionOf(db, id));
  assert.equal(version, up.photo);
});

test("the provider answers from the store, and the portal reads the avatar back", async () => {
  const answers = await tx((db) => provider.profilePhotos(db, ["local:ada@example.edu", "local:ghost@example.edu"]));
  assert.equal(answers.length, 1);
  assert.equal(answers[0].sub, "local:ada@example.edu");
  assert.ok(answers[0].dataUrl.startsWith("data:image/png;base64,"));
  const id = await adaId();
  const { loadPrincipal } = await import("../netlify/lib/people.mjs");
  const principal = await tx((db) => loadPrincipal(db, id));
  const held = await tx((db) => photos.photosFor(db, principal, [id]));
  assert.equal(held.length, 1);
  assert.ok(held[0].src.startsWith("data:image/png;base64,"));
  // A second person, no photo: version null.
  await sql(`INSERT INTO people (intranet_subject, email, aliases, name, preferred_name, pronouns, intranet_active, intranet_roles,
                                 removed_from_spill, profile_version, connect_active, account_kind)
             VALUES ('local:bob@example.edu', 'bob@example.edu', '{}', 'Bob', 'Bob', '', TRUE,
                     ARRAY['SPILL Student Supporter'], FALSE, '', TRUE, 'local')`);
  const none = await tx((db) => provider.profilePhotos(db, ["local:bob@example.edu"]));
  assert.deepEqual(none, [{ sub: "local:bob@example.edu", version: null }]);
});

test("the discipline holds: a mislabelled or oversize picture is refused at upload", async () => {
  const id = await adaId();
  const jpegLabelled = `data:image/jpeg;base64,${Buffer.concat([PNG, Buffer.alloc(32, 7)]).toString("base64")}`;
  await assert.rejects(() => tx((db) => photos.uploadOwnPhoto(db, id, jpegLabelled)), (e) => e.code === "photo.not_picture");
  const big = `data:image/png;base64,${Buffer.concat([PNG, Buffer.alloc(photos.PHOTO_MAX_BYTES + 1 - PNG.length, 7)]).toString("base64")}`;
  await assert.rejects(() => tx((db) => photos.uploadOwnPhoto(db, id, big)), (e) => ["photo.too_big", "photo.not_picture"].includes(e.code));
  // And an offer the provider won't keep is refused, an unknown subject notOurs.
  const out = await tx((db) => provider.setProfilePhotos(db, [
    { ref: "x", sub: "local:ada@example.edu", dataUrl: "data:image/png;base64,AAAA" },
    { ref: "y", sub: "local:ghost@example.edu", dataUrl: picture() },
  ]));
  assert.deepEqual(out.results.map((r) => r.outcome), ["refused", "notOurs"]);
});
