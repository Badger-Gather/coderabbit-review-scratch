/* The email logo shows wherever SPILL is opened and whatever its domain serves (netlify/lib/mail/logo.mjs):
 * a preview in the portal carries it inside the page; a transport that attaches inline images gets
 * cid:spill-logo and the image once per claim; an older transport still gets the site address. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { freshDatabase, closeAdmin, loadApp, seed, api, sessionFor, service, SERVICE, setSettingRaw, sql } from "./helpers.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); });
after(async () => { await db.close(); await closeAdmin(); });

const PNG = fs.readFileSync(new URL("../site/assets/img/logo-email-320.png", import.meta.url));
const logoOf = (html) => (String(html).match(/<img src="([^"]+)"/) || [])[1] || "";   // the first picture is the logo, on the band
const DATA = "data:image/png;base64,";

test("a template preview carries the logo inside the page, byte for byte the image on the site", async () => {
  const r = await api("editor.previewEmail", { templateKey: "final_response" }, { cookie: await sessionFor("casey.kim@example.org") });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  const src = logoOf(r.email.html);
  assert.ok(src.startsWith(DATA), src.slice(0, 80));
  assert.ok(Buffer.from(src.slice(DATA.length), "base64").equals(PNG));
});

test("a transport that attaches inline images gets cid:spill-logo and the image once; an older one gets the site address", async () => {
  await setSettingRaw("mail.test_recipients", [{ key: "t1", email: "fictional.tester@badgersupports.org", label: "Fictional tester" }]);
  await setSettingRaw("mail.mode", "test");
  const casey = await sessionFor("casey.kim@example.org");
  for (const key of ["final_response", "practice_assignment"]) {
    const r = await api("editor.testSend", { templateKey: key, recipientKey: "t1" }, { cookie: casey });
    assert.equal(r.ok, true, JSON.stringify(r));
  }

  const now = await service("mail.claim", { worker: "mail-transport", max: 1, leaseSeconds: 60, inline: true }, SERVICE.mail);
  assert.equal(now.ok, true, JSON.stringify(now).slice(0, 300));
  assert.equal(now.messages.length, 1);
  assert.equal(logoOf(now.messages[0].html), "cid:spill-logo");
  // The final response is drawn with the waves (site/shared/email-waves.mjs), which travel the same way.
  const waves = [...new Set([...now.messages[0].html.matchAll(/cid:(spill-wave-[a-z0-9-]+)/g)].map((m) => m[1]))];
  assert.equal(waves.length, 2);
  assert.deepEqual(Object.keys(now.inline), ["spill-logo", ...waves]);
  assert.equal(now.inline["spill-logo"].contentType, "image/png");
  assert.ok(Buffer.from(now.inline["spill-logo"].base64, "base64").equals(PNG), "the image travels once, with the claim");
  assert.equal((await service("mail.result", { id: now.messages[0].id, attempt: now.messages[0].attempt, outcome: "sent" }, SERVICE.mail)).ok, true);

  // The send pace (lib/mail/cadence.mjs) batches claims: the first claim started it, so the
  // stamp is cleared where the next batch's window would have opened.
  await sql(`DELETE FROM integration_status WHERE component = 'mail.release'`);
  const old = await service("mail.claim", { worker: "mail-transport", max: 1, leaseSeconds: 60 }, SERVICE.mail);
  assert.equal(old.messages.length, 1);
  assert.equal(logoOf(old.messages[0].html), "http://localhost:8888/assets/img/logo-email-320.png", "as before, for a transport not yet updated");
  assert.equal(old.inline, undefined);
  assert.equal((await service("mail.result", { id: old.messages[0].id, attempt: old.messages[0].attempt, outcome: "sent" }, SERVICE.mail)).ok, true);

  const none = await service("mail.claim", { worker: "mail-transport", max: 1, leaseSeconds: 60, inline: true }, SERVICE.mail);
  assert.deepEqual([none.messages.length, none.inline], [0, undefined], "no messages, no image");
});

test("the renderer takes only a site path, cid: or a PNG data URI as the logo", async () => {
  const { renderEmail } = await import("../site/shared/render-email.mjs");
  const at = (logoSrc) => logoOf(renderEmail({ templateKey: "final_response", origin: "https://badgerspill.org", logoSrc }).html);
  assert.equal(at(undefined), "https://badgerspill.org/assets/img/logo-email-320.png");
  assert.equal(at("cid:spill-logo"), "cid:spill-logo");
  assert.equal(at(`${DATA}iVBORw0KGgo=`), `${DATA}iVBORw0KGgo=`);
  assert.equal(at("javascript:alert(1)"), "https://badgerspill.orgjavascript:alert(1)", "anything else is a path on the site, never a scheme of its own");
});
