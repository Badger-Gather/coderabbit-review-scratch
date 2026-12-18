/* Connect profile photos (contract §14, lib/domain/photos.mjs; the owner, 16 October 2026: "sync Badger Connect profile
 * photos to Badger SPILL"). The feed carries each photo's version; the sync fetches a picture once per change from the
 * fake Connect, over real HTTP, and keeps only a real JPEG, PNG or WebP. A photo Connect holds as a link is kept as the
 * link and shown from it, never fetched. Signed-in staff see their own and the directory's; a photo goes when Connect
 * removes it or the person loses SPILL access. Fictional people, drawn silhouettes and example.org links only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet, fictionalPhoto } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

const KEY_ID = "photo-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const SUPPORTER = "alex.moreno@example.org";
const KIT = { sub: "sub_fx_kit_photo", email: "fictional.kit.photo@wisc.edu", name: "Kit Fictional", preferredName: "Kit", spillRoles: ["SPILL Student Supporter"], photo: fictionalPhoto(1) };
const ROBIN = { sub: "sub_fx_robin_photo", email: "fictional.robin.photo@wisc.edu", name: "Robin Fictional", spillRoles: ["SPILL Student Supporter"] };
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET"];

let db, fake, tx, TASKS, resetConfig, decodePhoto, kit, robin;

before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } } });
  fake.state.addPerson({ ...KIT });
  fake.state.addPerson({ ...ROBIN });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ TASKS } = await import("../netlify/lib/domain/worker.mjs"));
  ({ resetConfig } = await import("../netlify/lib/config.mjs"));
  ({ decodePhoto } = await import("../netlify/lib/domain/photos.mjs"));
  resetConfig();
  await run("accounts");
  kit = await personId(KIT.email);
  robin = await personId(ROBIN.email);
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  resetConfig();
});

/* The accounts task skips a feed it pulled within the hour (the NC-3 freshness gate, a24fef39, 3 December 2026),
 * so a plain run here would pull nothing after the first: accounts runs manual, as a Sync Now press does. */
const run = (name) => tx((t) => (name === "accounts" ? TASKS[name](t, { manual: true }) : TASKS[name](t)));
const person = async (id) => (await sql(`SELECT photo_version, photo_fetched FROM people WHERE id = $1`, [id]))[0];
const stored = async (id) => (await sql(`SELECT version, content_type, bytes FROM person_photos WHERE person_id = $1`, [id]))[0] || null;
const asked = () => fake.state.calls.filter((c) => c === "spillProfilePhoto").length;
const sync = async () => { await run("accounts"); return run("photos"); };
// A whole migration file, as db.mjs › migrate runs it (a DO block can't be split at its semicolons).
const runMigration = async (name) => {
  const { readFileSync } = await import("node:fs");
  const { MIGRATIONS_DIR, getAdapter } = await import("../netlify/lib/db.mjs");
  const a = await getAdapter();
  const text = readFileSync(`${MIGRATIONS_DIR}/${name}/migration.sql`, "utf8");
  return a.exec ? a.exec(text) : a.query(text);
};

test("the feed carries the photo's version, and the sync fetches the picture once", async () => {
  const want = fake.state.person(KIT.sub).photo.version;
  assert.equal((await person(kit)).photo_version, want, "the version came with the feed");
  assert.equal(await stored(kit), null, "the picture itself waits for the photo sync");
  assert.equal((await person(robin)).photo_version, null, "no photo on Connect, none on SPILL");

  const before = asked();
  const r = await run("photos");
  assert.equal(r.stored, 1, JSON.stringify(r));
  assert.equal(asked(), before + 1, "one call for everyone whose photo moved");
  const pic = await stored(kit);
  assert.equal(pic.version, want);
  assert.equal(pic.content_type, "image/png");
  assert.equal(Buffer.from(pic.bytes).toString("base64"), KIT.photo.split(",")[1], "the same picture, byte for byte");
  assert.equal((await person(kit)).photo_fetched, want);

  await sync();
  assert.equal(asked(), before + 1, "nothing moved, so Connect isn't asked again");
});

test("staff see their own photo and the directory's, and nobody else's", async () => {
  const me = await api("me", {}, { cookie: await sessionFor(KIT.email) });
  assert.equal(me.person.photo, fake.state.person(KIT.sub).photo.version);

  const alex = await sessionFor(SUPPORTER);
  const dir = await api("people.directory", {}, { cookie: alex });
  const listed = Object.fromEntries(dir.people.map((p) => [p.id, p]));
  assert.equal(listed[kit].photo, me.person.photo);
  assert.equal(listed[robin].photo, null);

  const kai = await personId("kai.outsider@example.org");   // on Connect, with no SPILL role: not in the directory
  await sql(`INSERT INTO person_photos (person_id, version, content_type, bytes) VALUES ($1, 'unlisted', 'image/png', $2)`,
    [kai, Buffer.from(KIT.photo.split(",")[1], "base64")]);
  const out = await api("people.photos", { ids: [kit, robin, kai, "not-an-id"] }, { cookie: alex });
  assert.equal(out.ok, true, JSON.stringify(out));
  assert.deepEqual(out.photos.map((p) => p.id), [kit], "only someone the directory lists, who has a photo");
  assert.equal(out.photos[0].src, KIT.photo);
  await sql(`DELETE FROM person_photos WHERE person_id = $1`, [kai]);
  const own = await api("people.photos", { ids: [kit] }, { cookie: await sessionFor(KIT.email) });
  assert.deepEqual(own.photos.map((p) => p.id), [kit], "your own");

  const anon = await api("people.photos", { ids: [kit] });
  assert.equal(anon.ok, false, "signed out: refused");
});

test("a new photo replaces the old one; a removed photo goes", async () => {
  fake.state.setPhoto(KIT.sub, fictionalPhoto(4));
  const next = fake.state.person(KIT.sub).photo.version;
  await sync();
  assert.equal((await stored(kit)).version, next);
  assert.equal(Buffer.from((await stored(kit)).bytes).toString("base64"), fictionalPhoto(4).split(",")[1]);

  fake.state.setPhoto(KIT.sub, null);
  await run("accounts");
  assert.equal(await stored(kit), null, "gone as soon as the feed says so");
  assert.equal((await person(kit)).photo_version, null);
});

test("a picture SPILL won't show is refused once, and initials stay", async () => {
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString("base64")}`;
  fake.state.setPhoto(KIT.sub, svg);
  const before = asked();
  const r = await sync();
  assert.equal(r.refused, 1, JSON.stringify(r));
  assert.equal(await stored(kit), null);
  await sync();
  assert.equal(asked(), before + 1, "not asked again until Connect's version moves");

  assert.equal(decodePhoto(svg), null, "never SVG");
  const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]).toString("base64");
  assert.equal(decodePhoto(`data:image/png;base64,${jpegBytes}`), null, "a label that doesn't match the picture");
  assert.ok(decodePhoto(`data:image/jpeg;base64,${jpegBytes}`), "a JPEG labelled as one");
  const big = Buffer.alloc(70000); big[0] = 0xff; big[1] = 0xd8; big[2] = 0xff;
  assert.equal(decodePhoto(`data:image/jpeg;base64,${big.toString("base64")}`), null, "over 64 KiB");
  assert.equal(decodePhoto("https://lh3.googleusercontent.com/d/abc"), null, "a link is no data URL: a link photo comes as `url` (fetchLinkedPhoto), never here");
});

test("losing SPILL access drops the photo; a Connect that doesn't send photos changes nothing", async () => {
  fake.state.setPhoto(KIT.sub, fictionalPhoto(2));
  await sync();
  assert.ok(await stored(kit));

  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const rec = fake.state.person(KIT.sub);
  delete rec.photo;
  await tx((t) => applyIntranetPerson(t, { ...rec, active: true }, { source: "feed" }));   // no photoVersion at all
  assert.ok(await stored(kit), "kept: an older Connect says nothing about photos");
  assert.equal((await person(kit)).photo_version, fake.state.person(KIT.sub).photo.version);

  fake.state.setRoles(KIT.sub, []);
  await run("accounts");
  assert.equal(await stored(kit), null, "no SPILL role, no photo");
  assert.equal((await person(kit)).photo_version, null);
  fake.state.setRoles(KIT.sub, KIT.spillRoles);
  fake.state.deactivate(KIT.sub);
  await sync();
  assert.equal(await stored(kit), null, "an account switched off on Connect has none either");
});

test("a photo the feed never carried arrives with the daily catch-up, and only once a day", async () => {
  // Uploaded before Connect sent versions: Connect holds it, but Robin's record never moved, so the feed has nothing new.
  fake.state.people.get(ROBIN.sub).photo = { version: "fx-old-upload", dataUrl: fictionalPhoto(3) };
  await sync();
  assert.equal((await person(robin)).photo_version, null, "the feed alone never sees it");
  const dayAgo = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
  await sql(`UPDATE integration_status SET details = details || jsonb_build_object('caughtUpAt', $1::text) WHERE component = 'intranet.photos'`, [dayAgo]);
  const r = await sync();
  assert.equal(r.caughtUp && r.caughtUp.moved, 1, JSON.stringify(r));
  assert.equal(r.stored, 1, "and the same run fetches the picture");
  assert.equal((await stored(robin)).version, "fx-old-upload");
  const people = Number((await sql(`SELECT count(*)::int AS n FROM people WHERE intranet_subject IS NOT NULL AND intranet_active AND NOT removed_from_spill`))[0].n);
  assert.equal(r.caughtUp.withPhoto + r.caughtUp.noPhoto + r.caughtUp.silent, people, "everyone asked is counted once");
  assert.ok(r.caughtUp.withPhoto >= 1 && r.caughtUp.noPhoto >= 1 && r.caughtUp.silent === 0, JSON.stringify(r.caughtUp));
  assert.equal(r.held, Number((await sql(`SELECT count(*)::int AS n FROM person_photos`))[0].n), "and how many SPILL shows now");
  const next = await sync();
  assert.equal(next.caughtUp, undefined, "not again until a day has passed");
  // Sync Now asks every time, so what it reports is what Connect says now.
  const now = await tx((t) => TASKS.photos(t, { manual: true }));
  assert.equal(now.caughtUp && now.caughtUp.asked, people, JSON.stringify(now));
});

test("a photo added as a link on Connect shows from the link: SPILL keeps the link and never fetches it", async () => {
  // The owner, 17 October 2026: "a photo added as a link doesn't" come across; then, of one too big for SPILL's copy:
  // "There has to be some way to have connect display the photo as a link, that SPILL can just display".
  const link = "https://photos.example.org/fictional/robin-portrait-4000px.jpg";
  fake.state.setPhoto(ROBIN.sub, { url: link });
  await run("accounts");
  const version = fake.state.person(ROBIN.sub).photo.version;
  assert.equal((await person(robin)).photo_version, version, "the feed carries the link's version");

  const r = await run("photos");
  assert.deepEqual([r.linked, r.tooBig, r.refused], [1, 0, 0], JSON.stringify(r));
  const row = (await sql(`SELECT version, link, content_type, bytes FROM person_photos WHERE person_id = $1`, [robin]))[0];
  assert.deepEqual([row.version, row.link, row.content_type, row.bytes], [version, link, null, null], "the link, and no picture: nothing was fetched");
  const cookie = await sessionFor(ROBIN.email);
  assert.equal((await api("me", {}, { cookie })).person.photo, version);
  assert.deepEqual((await api("people.photos", { ids: [robin] }, { cookie })).photos, [{ id: robin, version, src: link }], "the browser is given the link to load");
  const n = asked();
  await run("photos");
  assert.equal(asked(), n, "not asked again until the link changes");

  // From a link to an upload and back: each replaces the other.
  fake.state.setPhoto(ROBIN.sub, fictionalPhoto(6));
  await sync();
  const up = (await sql(`SELECT link, content_type FROM person_photos WHERE person_id = $1`, [robin]))[0];
  assert.deepEqual([up.link, up.content_type], [null, "image/png"]);
  fake.state.setPhoto(ROBIN.sub, { url: link });
  await sync();
  assert.equal((await sql(`SELECT link FROM person_photos WHERE person_id = $1`, [robin]))[0].link, link);

  // A link SPILL won't hand a browser: initials, and not asked again until it changes.
  fake.state.setPhoto(ROBIN.sub, { url: "https://192.168.1.20/robin.jpg" });
  await run("accounts");
  const bad = await run("photos");
  assert.equal(bad.refused, 1, JSON.stringify(bad));
  assert.equal(await stored(robin), null);

  fake.state.setPhoto(ROBIN.sub, null);
  await sync();
});

test("a picture too big to keep is said as too big, and never stops everyone else's photos", async () => {
  // The owner, 17 October 2026, Health › intranet.photos: "23514: new row for relation "person_photos" violates check
  // constraint "person_photos_bytes_check"". A picture over 64 KiB failed the insert, and the run's transaction took
  // every other photo with it, every five minutes. A link is never fetched now, so only an uploaded picture can be.
  const { PHOTO_MAX_BYTES } = await import("../netlify/lib/domain/photos.mjs");
  const JUNO = { sub: "sub_fx_juno_photo", email: "fictional.juno.photo@wisc.edu", name: "Juno Fictional", spillRoles: ["SPILL Student Supporter"], photo: fictionalPhoto(5) };
  fake.state.addPerson({ ...JUNO });
  const png = Buffer.from(fictionalPhoto(5).split(",")[1], "base64");
  fake.state.setPhoto(ROBIN.sub, `data:image/png;base64,${Buffer.concat([png, Buffer.alloc(PHOTO_MAX_BYTES + 1 - png.length)]).toString("base64")}`);
  await run("accounts");
  const juno = await personId(JUNO.email);
  const r = await run("photos");
  assert.equal(r.tooBig, 1, JSON.stringify(r));
  assert.equal(r.refused, 1, "counted with the others SPILL can't show");
  assert.equal(await stored(robin), null, "initials, not a failed run");
  assert.equal((await stored(juno)).version, fake.state.person(JUNO.sub).photo.version, "the same run still keeps everyone else's");

  fake.state.setPhoto(ROBIN.sub, null);
  await sync();
});

test("Copy All Photos copies every photo Connect has again, adding new ones and replacing the rest", async () => {
  // The owner, 17 October 2026: "I want to do a manual append/edit copying over all of the matching photos from connect to
  // those with student supporters accounts". Sync Now copies only a photo whose version moved; this copies them all.
  const juno = await personId("fictional.juno.photo@wisc.edu");
  assert.ok(await stored(juno), "Juno's photo came across earlier");
  await sql(`DELETE FROM person_photos WHERE person_id = $1`, [juno]);
  await run("photos");
  assert.equal(await stored(juno), null, "Sync Now never fetches it again: Connect's version didn't move");
  const PIP = { sub: "sub_fx_pip_photo", email: "fictional.pip.photo@wisc.edu", name: "Pip Fictional", spillRoles: ["SPILL Student Supporter"], photo: fictionalPhoto(7) };
  fake.state.addPerson({ ...PIP });
  await run("accounts");
  const pip = await personId(PIP.email);
  assert.equal(await stored(pip), null, "new, not copied yet");

  // The refused caller is a Student Supporter: since the owner's grants ruling (6 December 2026) both coordinator
  // roles hold the technical area whole, so a Membership Coordinator may run the sync now.
  const refused = await api("ops.sync.run", { tasks: ["photos:all"] }, { cookie: await sessionFor(SUPPORTER) });
  assert.equal(refused.ok, false, "only someone who may run the sync");
  const held = Number((await sql(`SELECT count(*)::int AS n FROM person_photos`))[0].n);
  const before = asked();
  const r = await api("ops.sync.run", { tasks: ["photos:all"] }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r));
  const photos = r.results.photos;
  const withPhoto = Number((await sql(`SELECT count(*)::int AS n FROM people WHERE photo_version IS NOT NULL AND intranet_subject IS NOT NULL`))[0].n);
  assert.equal(photos.queued, withPhoto, JSON.stringify(photos));
  assert.equal(photos.stored + photos.refused, withPhoto, "every one of them copied, or said why not");
  assert.equal(photos.added, 2, "Juno's again and Pip's: the two SPILL didn't hold");
  assert.equal(photos.stored - photos.added, held, "every photo SPILL held, replaced");
  assert.equal(photos.held, held + 2);
  assert.equal(photos.more, false);
  assert.ok(asked() > before, "asked Connect for the pictures");
  assert.equal((await stored(juno)).version, fake.state.person("sub_fx_juno_photo").photo.version);
  assert.equal(Buffer.from((await stored(pip)).bytes).toString("base64"), fictionalPhoto(7).split(",")[1]);
  const logged = await sql(`SELECT details FROM audit_log WHERE action = 'ops.sync_run' ORDER BY id DESC LIMIT 1`);
  assert.deepEqual([logged[0].details.tasks, logged[0].details.queued], [["photos:all"], withPhoto]);

  // The page carries on with `photos:more` while there's more; with nothing left it copies nothing.
  const more = await api("ops.sync.run", { tasks: ["photos:more"] }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.deepEqual([more.results.photos.stored, more.results.photos.more, more.results.photos.queued], [0, false, undefined]);
});

test("a photo link is kept only as https to a host name, and a picture must really be one", async () => {
  const { linkAllowed, sniffPhoto } = await import("../netlify/lib/domain/photos.mjs");
  for (const ok of ["https://photos.example.org/a.png", "https://cdn.example.com:443/me.jpg?size=200"]) assert.equal(linkAllowed(ok), true, ok);
  for (const no of ["http://photos.example.org/a.png", "https://127.0.0.1/a.png", "https://[::1]/a.png", "https://localhost/a.png",
    "https://user:pw@photos.example.org/a.png", "https://photos.example.org:8443/a.png", "ftp://photos.example.org/a.png", "javascript:alert(1)",
    "https://intranet.local/a.png", "https://192.168.1.20/a.png", "data:image/png;base64,AAAA", "", `https://photos.example.org/${"a".repeat(2048)}`,
    null]) assert.equal(linkAllowed(no), false, String(no).slice(0, 60));
  assert.equal(sniffPhoto(Buffer.from(fictionalPhoto(2).split(",")[1], "base64")), "image/png");
  assert.equal(sniffPhoto(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null, "an SVG is never a photo");
  assert.equal(sniffPhoto(Buffer.from("GIF89a....")), null);
});

test("a database without 030 keeps its pictures, and keeps a link once 030 has run", async () => {
  // Code published before its migration has run (contract: Netlify applies them on a laptop deploy, not a Git build).
  const link = "https://photos.example.org/fictional/robin-before-030.jpg";
  await sql(`DELETE FROM person_photos WHERE link IS NOT NULL`);
  await sql(`ALTER TABLE person_photos DROP CONSTRAINT person_photos_picture_or_link, DROP COLUMN link`);
  try {
    const cookie = await sessionFor(ROBIN.email);
    fake.state.setPhoto(ROBIN.sub, fictionalPhoto(4));
    await sync();
    assert.equal((await stored(robin)).content_type, "image/png", "a picture is kept the old way");
    assert.equal((await api("people.photos", { ids: [robin] }, { cookie })).photos.length, 1, "and shown");
    fake.state.setPhoto(ROBIN.sub, { url: link });
    const r = await sync();
    assert.equal(r.linked, 0, JSON.stringify(r));
    assert.notEqual((await person(robin)).photo_fetched, fake.state.person(ROBIN.sub).photo.version, "not marked fetched: asked again after 030");
    assert.equal((await api("people.photos", { ids: [robin] }, { cookie })).photos.length, 1, "the picture before it still shows");
  } finally {
    for (const pass of [1, 2]) await runMigration("030_photo_links");   // safe to run again
  }
  const after = await run("photos");
  assert.equal(after.linked, 1, JSON.stringify(after));
  assert.equal((await sql(`SELECT link FROM person_photos WHERE person_id = $1`, [robin]))[0].link, link);
  fake.state.setPhoto(ROBIN.sub, null);
  await sync();
});

test("a database that missed 023 and 024 still signs people in, says so on Health, and 025 puts it right", async () => {
  // As on badgerspill.org after 1409342 was published (16 October 2026): the code, without the table, columns or setting.
  const { migrationsBehind, promised, resetSchemaCheck } = await import("../netlify/lib/schema-check.mjs");
  const { alertsNow } = await import("../netlify/lib/domain/alerts.mjs");
  const { get } = await import("./helpers.mjs");
  resetSchemaCheck();
  assert.deepEqual(await migrationsBehind({ query: (t, p) => sql(t, p).then((rows) => ({ rows })) }), [], "a database with every migration lacks nothing");
  assert.ok(promised().some((w) => w.table === "person_photos" && !w.column) && promised().some((w) => w.table === "people" && w.column === "photo_version"));

  const cookie = await sessionFor(SUPPORTER);
  await sql(`DROP TABLE person_photos`);
  await sql(`ALTER TABLE people DROP COLUMN photo_version, DROP COLUMN photo_fetched`);
  await sql(`DELETE FROM settings WHERE key = 'reminders.gap_hours'`);
  resetSchemaCheck();

  // Sign-in, the account menu and the directory carry on, without photos.
  const me = await api("me", {}, { cookie });
  assert.equal(me.ok, true, JSON.stringify(me));
  assert.equal(me.person.photo, null);
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  await tx((t) => applyIntranetPerson(t, { ...fake.state.person(ROBIN.sub), active: true }, { source: "signin" }));
  const dir = await api("people.directory", {}, { cookie });
  assert.equal(dir.ok, true, JSON.stringify(dir));
  assert.ok(dir.people.length && dir.people.every((x) => x.photo === null));
  assert.deepEqual((await api("people.photos", { ids: [me.person.id] }, { cookie })).photos, []);

  // Health and the uptime check name what is missing.
  const behind = await migrationsBehind({ query: (t, p) => sql(t, p).then((rows) => ({ rows })) });
  const names = ["023_profile_photos", "025_photos_reminders_again", "030_photo_links"];
  assert.deepEqual(behind.map((b) => b.migration), names);
  assert.deepEqual(behind[0].missing, ["person_photos", "people.photo_version", "people.photo_fetched"]);
  assert.deepEqual(behind[2].missing, ["person_photos.link"]);
  const alert = (await tx((t) => alertsNow(t))).find((a) => a.kind === "database.behind");
  assert.deepEqual(alert && alert.vars, { n: 3, names: names.join(", ") });
  assert.deepEqual((await (await get("/api/health")).json()).behind, names);

  // 025 carries 023 and 024 again, and is safe to run twice.
  const { readFileSync } = await import("node:fs");
  const { MIGRATIONS_DIR } = await import("../netlify/lib/db.mjs");
  const again = readFileSync(`${MIGRATIONS_DIR}/025_photos_reminders_again/migration.sql`, "utf8")
    .replace(/--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean);
  for (const pass of [1, 2]) for (const statement of again) await sql(statement);
  resetSchemaCheck();
  assert.deepEqual((await migrationsBehind({ query: (t, p) => sql(t, p).then((rows) => ({ rows })) })).map((b) => b.migration), ["030_photo_links"], "the table as 023 made it");
  for (const pass of [1, 2]) await runMigration("030_photo_links");
  resetSchemaCheck();
  assert.deepEqual(await migrationsBehind({ query: (t, p) => sql(t, p).then((rows) => ({ rows })) }), []);
  assert.equal((await sql(`SELECT value FROM settings WHERE key = 'reminders.gap_hours'`))[0].value, 12);
  await sync();
  assert.equal((await api("me", {}, { cookie })).ok, true);
});
