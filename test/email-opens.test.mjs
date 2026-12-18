/* How often each kind of email is opened, never by whom (netlify/lib/mail/opens.mjs): a signed picture added when an
 * email is handed to the sender and nowhere else, a row per opened email holding only its code, template, day and a
 * capped count, figures withheld under the floor, and a dashboard the Technical Coordinator and admins can open. Fictional accounts only. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, seedMasterAccount, api, get, sessionFor, sql, service, SERVICE, setSettingRaw, cookieValue } from "./helpers.mjs";

let db;
const ACCOUNT = "fictional.opens.master@example.org";
const START = "fictional-start-opens";

before(async () => {
  process.env.SPILL_MASTER_ADMINS = ACCOUNT;
  process.env.SPILL_TESTING_ALLOWED = "1";
  db = await freshDatabase();
  await loadApp();
  await seed();
  await seedMasterAccount(ACCOUNT, START);
});
after(async () => { await db.close(); await closeAdmin(); });

async function master() {
  await sql(`DELETE FROM rate_buckets WHERE bucket LIKE 'auth.master%'`);
  const r = await api("auth.master", { user: ACCOUNT, password: START });
  assert.equal(r.ok, true, JSON.stringify(r));
  return cookieValue(r.setCookies, "__Host-spill_staff");
}

const PICTURE = /<img src="(http:\/\/localhost:8888\/api\/public\/open\/([a-z_]+)\/([A-Za-z0-9_-]{32})\.gif)" width="1" height="1" alt=""/;
const pathOf = (url) => new URL(url).pathname;

test("a picture's address is signed for its template and kind of mail; a made-up or altered one counts nothing", async () => {
  const { openPicture, readAddress } = await import("../netlify/lib/mail/opens.mjs");
  const m = PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: "final_response", isTest: false }));
  assert.ok(m, "a 1 × 1 picture at the site's address");
  const path = pathOf(m[1]);
  assert.deepEqual(readAddress(path), { templateKey: "final_response", code: m[3], isTest: false });
  const t = PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: "final_response", isTest: true }));
  assert.equal(readAddress(pathOf(t[1])).isTest, true, "test mail is told apart by the signature, not by anything a reader could change");
  const flip = (s, i) => s.slice(0, i) + (s[i] === "A" ? "B" : "A") + s.slice(i + 1);
  for (const bad of [
    path.replace("/final_response/", "/intake_confirmation/"),   // the same code under another template
    path.replace(m[3], flip(m[3], 3)),                            // another nonce
    path.replace(m[3], flip(m[3], 30)),                           // another signature
    path.replace(".gif", ".png"),
    `/api/public/open/final_response/${"A".repeat(32)}.gif`,
    "/api/public/open/../bundle",
  ]) assert.equal(readAddress(bad), null, bad);
  assert.notEqual(PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: "final_response" }))[3], m[3], "every email its own code");
});

test("without the signing key no email carries a picture (fail closed)", async () => {
  const { openPicture, readAddress } = await import("../netlify/lib/mail/opens.mjs");
  const { resetConfig } = await import("../netlify/lib/config.mjs");
  const path = pathOf(PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: "final_response" }))[1]);
  const key = process.env.SPILL_RATE_KEY;
  delete process.env.SPILL_RATE_KEY;
  resetConfig();
  try {
    assert.equal(openPicture({ origin: "http://localhost:8888", templateKey: "final_response" }), "");
    assert.equal(readAddress(path), null);
  } finally { process.env.SPILL_RATE_KEY = key; resetConfig(); }
});

test("the sender is handed the picture; the queue, the audit log and the test mailbox never hold a code", async () => {
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
  await setSettingRaw("mail.mode", "test");
  const casey = await sessionFor("casey.kim@example.org");
  const r = await api("editor.testSend", { templateKey: "final_response", recipientKey: "t1" }, { cookie: casey });
  assert.equal(r.ok, true, JSON.stringify(r));
  const claimed = await service("mail.claim", { worker: "mail-transport", max: 1, leaseSeconds: 60, inline: true }, SERVICE.mail);
  assert.equal(claimed.messages.length, 1);
  const html = claimed.messages[0].html;
  const m = PICTURE.exec(html);
  assert.ok(m, "the picture is in what the sender is given");
  assert.equal(m[2], "final_response");
  assert.ok(html.indexOf(m[0]) > html.indexOf("Email ID:"), "after everything a reader sees");
  assert.ok(!/api\/public\/open/.test(claimed.messages[0].text), "never in the plain text");
  assert.equal((await service("mail.result", { id: claimed.messages[0].id, attempt: claimed.messages[0].attempt, outcome: "sent" }, SERVICE.mail)).ok, true);

  const row = (await sql(`SELECT * FROM outbound_messages WHERE id = $1`, [claimed.messages[0].id]))[0];
  assert.equal(row.has_picture, true);
  assert.equal(row.is_test, true);
  const everywhere = JSON.stringify([
    await sql(`SELECT * FROM outbound_messages`), await sql(`SELECT * FROM audit_log`), await sql(`SELECT * FROM settings`)]);
  assert.ok(!everywhere.includes(m[3]), "the code is written nowhere beside its recipient");
  assert.ok(!everywhere.includes("/api/public/open/"));
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM email_opens`))[0].n, 0, "nothing is counted until it is opened");

  // Testing mode: the test mailbox, which the portal shows, gets the email as it was written, without a picture, and
  // such mail is not counted as carrying one.
  await setSettingRaw("testing.enabled", true);
  try {
    const again = await api("editor.testSend", { templateKey: "intake_confirmation", recipientKey: "t1" }, { cookie: casey });
    assert.equal(again.ok, true, JSON.stringify(again));
    const { captureMail } = await import("../netlify/lib/testing.mjs");
    await captureMail();   // a test send in testing mode is caught at once; this catches anything left
    const box = await sql(`SELECT b.html, o.has_picture FROM test_mailbox b JOIN outbound_messages o ON o.id = b.message_id
      WHERE o.template_key = 'intake_confirmation'`);
    assert.equal(box.length, 1);
    for (const b of box) { assert.ok(!/api\/public\/open/.test(b.html), "no picture in the test mailbox"); assert.equal(b.has_picture, false); }
  } finally { await setSettingRaw("testing.enabled", false); }
});

test("an open is counted once per email, its repeats up to twenty, and the picture always answers", async () => {
  const { openPicture, PIXEL } = await import("../netlify/lib/mail/opens.mjs");
  const path = pathOf(PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: "response_reminder", isTest: false }))[1]);
  for (let i = 0; i < 25; i++) {
    const res = await get(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/gif");
    assert.match(res.headers.get("cache-control"), /no-store/);
    const body = Buffer.from(await res.arrayBuffer());
    assert.ok(body.equals(PIXEL) && body.subarray(0, 6).toString() === "GIF89a", "the transparent 1 × 1 GIF");
  }
  const rows = await sql(`SELECT * FROM email_opens WHERE template_key = 'response_reminder'`);
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["code", "day", "fetches", "is_test", "template_key"], "nothing else about an open is kept");
  assert.equal(rows[0].fetches, 20);
  assert.equal(rows[0].is_test, false);
  for (const bad of [path.replace(/[A-Za-z0-9_-]{32}/, "A".repeat(32)), "/api/public/open/nothing.gif", "/api/public/open/x/y.gif"]) {
    const res = await get(bad);
    assert.equal(res.status, 200, bad);
    assert.equal(res.headers.get("content-type"), "image/gif", "a made-up address gets the same picture and counts nothing");
  }
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM email_opens`))[0].n, 1);
});

test("the figures: only emails that carried the picture, never a template's under five, test mail apart", async () => {
  const { openFigures, openPicture, recordOpen, OPEN_FLOOR } = await import("../netlify/lib/mail/opens.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  await sql(`DELETE FROM email_opens`);
  // Fictional sent mail, straight into the queue's table: four final responses and six intake confirmations with the
  // picture, and two older intake confirmations without it (sent before counting began).
  const add = async (key, n, picture) => {
    for (let i = 0; i < n; i++) await sql(
      `INSERT INTO outbound_messages (id, dedupe_key, kind, template_key, recipient_kind, recipient_ref, render_spec, reply_token, status, sent_at, is_test, has_picture)
       VALUES ($2, $2, $1, $1, 'test', 'fictional', '{}', $2, 'sent', NOW(), FALSE, $3)`, [key, `OM-OPENS-${key.slice(0, 6)}-${picture ? 1 : 0}-${i}`, picture]);
  };
  await add("final_response", 4, true);
  await add("intake_confirmation", 6, true);
  await add("intake_confirmation", 2, false);
  const open = async (key, times = 1, isTest = false) => {
    const path = pathOf(PICTURE.exec(openPicture({ origin: "http://localhost:8888", templateKey: key, isTest }))[1]);
    for (let i = 0; i < times; i++) assert.equal(await tx((d) => recordOpen(d, path)), true);
  };
  await open("final_response", 2);
  await open("final_response");
  await open("intake_confirmation", 3);
  await open("intake_confirmation");
  await open("intake_confirmation");
  await open("intake_confirmation", 1, true);

  const f = await tx((d) => openFigures(d, { days: 30 }));
  assert.equal(f.floor, OPEN_FLOOR);
  const by = Object.fromEntries(f.rows.map((r) => [r.template, r]));
  assert.deepEqual(by.final_response, { template: "final_response", sent: 4, shown: false }, "four emails: who opened one would be guessable");
  assert.deepEqual(by.intake_confirmation, { template: "intake_confirmation", sent: 6, shown: true, opened: 3, opens: 5, rate: 0.5 },
    "six with the picture (the two without are not counted); three opened, five fetches; test mail apart");
  assert.equal(f.testOpened, 1);
  assert.equal(f.signing, true);
  assert.equal(f.weeks.length, 12);
  assert.deepEqual(f.total, { sent: 10, shown: true, opened: 5, opens: 8, rate: 0.5 });
  const one = await tx((d) => openFigures(d, { days: 90, template: "final_response" }));
  assert.equal(one.days, 90);
  assert.equal(one.template, "final_response");
  assert.equal(one.weeks.at(-1).shown, false, "a week under five is withheld as well");
  assert.equal((await tx((d) => openFigures(d, { days: 7, template: "nonsense" }))).days, 30, "only the offered periods");
  // More opened than sent (Apple Mail, forwards) never reads above 100%.
  for (let i = 0; i < 4; i++) await open("intake_confirmation");
  assert.equal((await tx((d) => openFigures(d, { days: 30 }))).rows.find((r) => r.template === "intake_confirmation").rate, 1);
});

test("the Technical Coordinator and an admin open the dashboard; it is an ordinary grantable permission now", async () => {
  const { MASTER_ONLY_CAPS, ADMIN_LABEL_CAPS, CAPABILITIES } = await import("../netlify/lib/roles.mjs");
  const { addRefusal } = await import("../netlify/lib/permissions.mjs");
  // The owner's ruling, 7 December 2026 (permissions review recommendation 7), superseding his
  // ruling of 16 October 2026: mail.opens is no longer master-only. The Technical Coordinator
  // holds it in the standard set; the master account keeps it through that set.
  assert.equal(MASTER_ONLY_CAPS.includes("mail.opens"), false);
  assert.equal(ADMIN_LABEL_CAPS.includes("mail.opens"), false);
  assert.ok(CAPABILITIES.technical_coordinator.includes("mail.opens"));
  assert.equal(addRefusal("technical_coordinator", "mail.opens"), "already");
  assert.equal(addRefusal("supporter", "mail.opens"), "own_work");
  const morgan = await sessionFor("morgan.lee@example.org");
  const refused = await api("ops.opens", { days: 30 }, { cookie: morgan });
  assert.equal(refused.ok, false);
  assert.equal(refused.status, 403, JSON.stringify(refused));
  const casey = await sessionFor("casey.kim@example.org");
  const tc = await api("ops.opens", { days: 30 }, { cookie: casey });
  assert.equal(tc.ok, true, JSON.stringify(tc).slice(0, 300));
  const m = await master();
  assert.ok((await api("me", {}, { cookie: m })).caps.includes("mail.opens"));
  const r = await api("ops.opens", { days: 30 }, { cookie: m });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.equal(r.floor, 5);
  assert.ok(Array.isArray(r.rows) && r.weeks.length === 12);
});

test("housekeeping keeps two years", async () => {
  const { sweepOpens } = await import("../netlify/lib/mail/opens.mjs");
  const { tx } = await import("../netlify/lib/db.mjs");
  await sql(`INSERT INTO email_opens (code, template_key, day) VALUES ('old-one', 'final_response', CURRENT_DATE - 800), ('new-one', 'final_response', CURRENT_DATE - 700)`);
  await tx((d) => sweepOpens(d));
  assert.deepEqual((await sql(`SELECT code FROM email_opens WHERE code IN ('old-one', 'new-one')`)).map((r) => r.code), ["new-one"]);
});

