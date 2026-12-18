/* Intake: exact domains, lookalikes refused, CAPTCHA on the server, closed intake, limits,
 * attachments refused, retries and concurrent duplicates collapse to one SPILL. */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, closeAdmin, loadApp, seed, api, sql, setSettingRaw } from "./helpers.mjs";
import { normalizeAddress } from "../site/shared/address.mjs";

let db;
before(async () => { db = await freshDatabase(); await loadApp(); await seed(); await setSettingRaw("intake.enabled", true); });
after(async () => { await db.close(); await closeAdmin(); });

const MSG = "A fictional message long enough to pass the minimum length check for intake tests.";

test("address rule: both permitted domains, nothing else", () => {
  for (const ok of ["bucky@wisc.edu", "B.Badger+spill@WISC.EDU", "  someone@badgersupports.org ", "a@wisc.edu"]) assert.equal(normalizeAddress(ok).ok, true, ok);
  for (const bad of ["x@cs.wisc.edu", "x@wisc.edu.evil.com", "x@evilwisc.edu", "x@wisc-edu.com", "x@wisc.ed", "x@badgersupports.org.uk", "x@mail.badgersupports.org",
    "x@wіsc.edu", "\"x\"@wisc.edu", "x@@wisc.edu", "x..y@wisc.edu", ".x@wisc.edu", "x@", "@wisc.edu", "x wisc.edu", ""]) {
    assert.equal(normalizeAddress(bad).ok, false, bad);
  }
  assert.equal(normalizeAddress("x@wisc.edu.evil.com").reason, "email.domain");
});

test("server refuses lookalikes, bad CAPTCHA, attachments, too-short and too-long messages", async () => {
  assert.equal((await api("intake.submit", { email: "x@wisc.edu.evil.com", message: MSG, captchaToken: "ok" })).code, "email.domain");
  assert.equal((await api("intake.submit", { email: "x@cs.wisc.edu", message: MSG, captchaToken: "ok" })).code, "email.domain");
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: MSG, captchaToken: "fail" })).code, "captcha.failed");
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: MSG })).code, "captcha.required");
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: "too short", captchaToken: "ok" })).code, "message.too_short");
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: "x".repeat(5001), captchaToken: "ok" })).code, "message.too_long");
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: MSG, captchaToken: "ok", attachments: [{ name: "a.png" }] })).code, "request.invalid");
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases`))[0].n, 0, "nothing recorded for refused submissions");
});

test("a request without the same-site header is refused before anything runs", async () => {
  const { handle } = await import("../netlify/lib/router.mjs");
  const res = await handle(new Request("http://localhost:8888/api", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" },
    body: JSON.stringify({ action: "intake.submit", email: "x@wisc.edu", message: MSG, captchaToken: "ok" }) }));
  assert.equal((await res.json()).code, "request.cross_site");
});

test("closed intake refuses and records nothing", async () => {
  await setSettingRaw("intake.enabled", false);
  assert.equal((await api("intake.submit", { email: "x@wisc.edu", message: MSG, captchaToken: "ok" })).code, "intake.closed");
  await setSettingRaw("intake.enabled", true);
});

test("concurrent duplicate submissions (same nonce, and identical content) become one SPILL", async () => {
  const body = { email: "fictional.dupe@wisc.edu", message: `${MSG} concurrent`, captchaToken: "ok", nonce: "concurrent-nonce-000001" };
  const results = await Promise.all(Array.from({ length: 6 }, () => api("intake.submit", body)));
  assert.ok(results.every((r) => r.ok), JSON.stringify(results.filter((r) => !r.ok)));
  assert.equal(new Set(results.map((r) => r.receipt.reference)).size, 1);
  // Same address + message from a second tab (different nonce) inside a day: still one.
  const other = await Promise.all(Array.from({ length: 4 }, (_, i) => api("intake.submit", { ...body, nonce: `second-tab-nonce-00000${i}` })));
  assert.equal(new Set([...other, ...results].map((r) => r.receipt.reference)).size, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM cases WHERE status = 'awaiting_screening'`))[0].n, 1);
  assert.equal((await sql(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'intake_confirmation'`))[0].n, 1, "one confirmation");
});

test("both permitted domains produce cases; the same writer twice gets unlinkable references", async () => {
  const a = await api("intake.submit", { email: "fictional.twice@wisc.edu", message: `${MSG} first`, captchaToken: "ok" });
  const b = await api("intake.submit", { email: "fictional.twice@wisc.edu", message: `${MSG} second`, captchaToken: "ok" });
  const c = await api("intake.submit", { email: "fictional.org@badgersupports.org", message: `${MSG} third`, captchaToken: "ok" });
  assert.ok(a.ok && b.ok && c.ok);
  const refs = await sql(`SELECT submitter_ref FROM cases WHERE spill_id = ANY($1)`, [[a.receipt.reference, b.receipt.reference]]);
  assert.notEqual(refs[0].submitter_ref, refs[1].submitter_ref, "per-case salt: no reusable fingerprint");
});
