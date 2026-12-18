/* A profile photo uploaded on SPILL (the owner, 17 October 2026: "I also want an option to upload a profile photo
 * yourself on the SPILL portal and have it sync with connect. Be sure not to disrupt Connect if the sync failed").
 * It shows at once, reaches the fake Connect with the next sync, and until then nothing Connect says about the old photo
 * replaces it. A Connect that can't take it leaves Connect as it was and the rest of the sync going. Fictional people and
 * drawn silhouettes only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { startFakeIntranet, fictionalPhoto } from "../ops/fake-intranet.mjs";
import { FIXTURE_PEOPLE, FIXTURE_RESOURCES } from "../ops/fixtures.mjs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, sessionFor, personId } from "./helpers.mjs";

const KEY_ID = "upload-test";
const SECRET = crypto.randomBytes(32).toString("hex");
const WREN = { sub: "sub_fx_wren_upload", email: "fictional.wren.upload@wisc.edu", name: "Wren Fictional", spillRoles: ["SPILL Student Supporter"], photo: fictionalPhoto(1) };
const ROWAN = { sub: "sub_fx_rowan_upload", email: "fictional.rowan.upload@wisc.edu", name: "Rowan Fictional", spillRoles: ["SPILL Student Supporter"] };
const ENV = ["INTRANET_ORIGIN", "INTRANET_SERVICE_KEY_ID", "INTRANET_SERVICE_SECRET"];

let db, fake, tx, TASKS, hourlySync, resetConfig, photos, wren, rowan;

before(async () => {
  fake = await startFakeIntranet({ people: FIXTURE_PEOPLE, resources: FIXTURE_RESOURCES, serviceKeys: { [KEY_ID]: { secret: SECRET } } });
  fake.state.addPerson({ ...WREN });
  fake.state.addPerson({ ...ROWAN });
  Object.assign(process.env, { INTRANET_ORIGIN: fake.url, INTRANET_SERVICE_KEY_ID: KEY_ID, INTRANET_SERVICE_SECRET: SECRET });
  db = await freshDatabase();
  await loadApp();
  await seed();
  ({ tx } = await import("../netlify/lib/db.mjs"));
  ({ TASKS, hourlySync } = await import("../netlify/lib/domain/worker.mjs"));
  ({ resetConfig } = await import("../netlify/lib/config.mjs"));
  photos = await import("../netlify/lib/domain/photos.mjs");
  resetConfig();
  await run("accounts");
  await run("photos");
  wren = await personId(WREN.email);
  rowan = await personId(ROWAN.email);
});
after(async () => {
  await db.close();
  await closeAdmin();
  if (fake) await fake.close();
  for (const k of ENV) delete process.env[k];
  resetConfig();
});

const run = (name, opts) => tx((t) => TASKS[name](t, opts));
const stored = async (id) => {
  const r = (await sql(`SELECT version, bytes FROM person_photos WHERE person_id = $1`, [id]))[0];
  return r ? { version: r.version, b64: Buffer.from(r.bytes).toString("base64") } : null;
};
const waiting = async (id) => (await sql(`SELECT * FROM photo_uploads WHERE person_id = $1`, [id]))[0] || null;
const offered = () => fake.state.calls.filter((c) => c === "spillSetProfilePhoto").length;
const b64 = (dataUrl) => dataUrl.split(",")[1];

test("your own photo shows at once, and the next sync makes it your Connect photo", async () => {
  const mine = fictionalPhoto(8);
  const cookie = await sessionFor(ROWAN.email);
  assert.equal((await api("me", {}, { cookie })).person.photoCanUpload, true);
  const r = await api("me.photo.set", { dataUrl: mine, personId: wren }, { cookie });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.match(r.photo, /^spill-[0-9a-f]{32}$/);
  assert.equal((await stored(rowan)).b64, b64(mine), "kept on SPILL straight away");
  assert.notEqual((await stored(wren)).b64, b64(mine), "only ever your own, whatever the request says");
  const me = await api("me", {}, { cookie });
  assert.deepEqual([me.person.photo, me.person.photoUpload.waiting], [r.photo, true]);
  const audited = await sql(`SELECT details FROM audit_log WHERE action = 'people.photo_uploaded' ORDER BY id DESC LIMIT 1`);
  assert.deepEqual(Object.keys(audited[0].details), ["bytes"], "the audit keeps its size, never the picture");

  // Connect still has no photo for Rowan: the feed and the catch-up say so, and change nothing while it waits.
  await run("accounts");
  await run("photos", { manual: true });
  assert.equal((await stored(rowan)).version, r.photo, "Connect's word on the old photo doesn't replace the new one");

  const out = await run("photoUploads");
  assert.deepEqual([out.sent, out.waiting], [1, 0], JSON.stringify(out));
  const onConnect = fake.state.person(ROWAN.sub).photo;
  assert.equal(onConnect.dataUrl, mine, "Connect has the same picture");
  assert.equal(await waiting(rowan), null);
  assert.equal((await stored(rowan)).version, onConnect.version, "SPILL takes Connect's version for it");
  const asked = fake.state.calls.filter((c) => c === "spillProfilePhoto").length;
  await run("accounts");
  await run("photos");
  assert.equal(fake.state.calls.filter((c) => c === "spillProfilePhoto").length, asked, "so the feed carrying it fetches nothing back");
  assert.equal((await stored(rowan)).b64, b64(mine));
  assert.equal((await api("me", {}, { cookie })).person.photoUpload, null);
});

test("a Connect that can't take it yet: Connect keeps its photo, SPILL shows the new one, and the sync goes on", async () => {
  const before = fake.state.person(WREN.sub).photo;
  assert.ok((await stored(wren)).b64, "Wren's Connect photo came across first");
  const mine = fictionalPhoto(9);
  fake.state.refuse.add("spillSetProfilePhoto");
  try {
    const r = await api("me.photo.set", { dataUrl: mine }, { cookie: await sessionFor(WREN.email) });
    assert.equal(r.ok, true, JSON.stringify(r));
    const out = await hourlySync();
    assert.deepEqual([out.photoUploads.sent, out.photoUploads.waiting], [0, 1], JSON.stringify(out.photoUploads));
    assert.equal(out.photoUploads.error, undefined, "waiting, not failed");
    for (const part of ["accounts", "photos", "readiness"]) assert.equal(out[part].error, undefined, `${part} still ran: ${JSON.stringify(out[part])}`);
    assert.deepEqual(fake.state.person(WREN.sub).photo, before, "Connect is exactly as it was");
    assert.equal((await stored(wren)).b64, b64(mine), "and SPILL shows the new photo meanwhile");
    const w = await waiting(wren);
    assert.equal(w.attempts, 1);
    assert.ok(w.last_error);
    assert.ok(new Date(w.next_try_at).getTime() > Date.now() + 4 * 60 * 1000, "offered again in five minutes, not every run");
    const health = (await sql(`SELECT last_error_at FROM integration_status WHERE component = 'worker.photoUploads'`))[0];
    assert.ok(!health || !health.last_error_at, "Health isn't red for a photo");
    const n = offered();
    await run("photoUploads");
    assert.equal(offered(), n, "not offered again before its time");
  } finally { fake.state.refuse.delete("spillSetProfilePhoto"); }

  await sql(`UPDATE photo_uploads SET next_try_at = NOW() WHERE person_id = $1`, [wren]);
  const later = await run("photoUploads");
  assert.equal(later.sent, 1, JSON.stringify(later));
  assert.equal(fake.state.person(WREN.sub).photo.dataUrl, mine, "Connect has it once it can take it");
});

test("a photo Connect won't keep stops waiting, and Connect's own comes back", async () => {
  const cookie = await sessionFor(WREN.email);
  const connects = fake.state.person(WREN.sub).photo;
  await api("me.photo.set", { dataUrl: fictionalPhoto(10) }, { cookie });
  const out = await tx((t) => photos.pushUploads(t, { send: async (list) => ({ results: list.map((x) => ({ ref: x.ref, outcome: "refused" })) }) }));
  assert.equal(out.refused, 1, JSON.stringify(out));
  assert.equal(await waiting(wren), null);
  await run("photos");
  assert.equal((await stored(wren)).b64, b64(connects.dataUrl), "the photo Connect has, again");
});

test("only a JPEG, PNG or WebP Connect would take, and only with a Connect account", async () => {
  const cookie = await sessionFor(WREN.email);
  const svg = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString("base64")}`;
  const png = Buffer.from(b64(fictionalPhoto(2)), "base64");
  const big = `data:image/png;base64,${Buffer.concat([png, Buffer.alloc(18000)]).toString("base64")}`;
  assert.ok(big.length > 24000);
  for (const [dataUrl, code] of [[svg, "photo.not_picture"], [big, "photo.too_big"], ["", "photo.not_picture"], [42, "photo.not_picture"]]) {
    const r = await api("me.photo.set", { dataUrl }, { cookie });
    assert.equal(r.ok, false, String(dataUrl).slice(0, 30));
    assert.equal(r.code, code);
  }
  await sql(`UPDATE people SET intranet_active = false WHERE id = $1`, [wren]);
  await assert.rejects(tx((t) => photos.uploadOwnPhoto(t, wren, fictionalPhoto(3))), (e) => e.code === "photo.no_connect");
  await sql(`UPDATE people SET intranet_active = true WHERE id = $1`, [wren]);
});

test("losing SPILL access drops the photo and the upload waiting for Connect", async () => {
  await api("me.photo.set", { dataUrl: fictionalPhoto(11) }, { cookie: await sessionFor(ROWAN.email) });
  assert.ok(await waiting(rowan));
  fake.state.setRoles(ROWAN.sub, []);
  await run("accounts", { manual: true });   // forced, as a Sync Now press: a feed pulled within the hour is otherwise skipped (NC-3 freshness gate, a24fef39, 3 December 2026)
  assert.equal(await waiting(rowan), null);
  assert.equal(await stored(rowan), null);
});
