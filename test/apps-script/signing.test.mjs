/* (a) A request signed by Api.gs verifies with the backend's own verifier, and the signer is the
 * same file in all three projects. Retries re-sign but resend the same body. */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { loadProject, CREDS, APPS_SCRIPT_DIR } from "./harness.mjs";
import { verifyServiceRequest } from "../../netlify/lib/service-auth.mjs";

const fakeDb = { query: async () => ({ rows: [{ nonce: "x" }] }) };
const keys = { [CREDS.SPILL_KEY_ID]: { secret: CREDS.SPILL_KEY_SECRET, scopes: ["ops:sync"] } };

test("Api.gs signature verifies with netlify/lib/service-auth.mjs", async () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: () => ({ body: { ok: true, serverTime: new Date().toISOString() } }) });
  const out = ctx.spillCall_("ping", { note: "héllo — unicode survives" });
  assert.equal(out.ok, true);
  const call = state.fetches[0];
  assert.equal(call.url, "https://badgerspill.org/api/service");
  assert.equal(call.method, "post");
  const who = await verifyServiceRequest(fakeDb, { headers: call.headers, method: "POST", path: "/api/service", body: call.body, keys });
  assert.deepEqual(who, { keyId: CREDS.SPILL_KEY_ID, scopes: ["ops:sync"] });
  assert.match(call.headers["x-spill-nonce"], /^[A-Za-z0-9_-]{16,64}$/);
  assert.doesNotMatch(call.headers["x-spill-signature"], /=/);
});

test("a tampered body or a wrong secret does not verify", async () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  ctx.spillCall_("ping", {});
  const call = state.fetches[0];
  assert.equal(await verifyServiceRequest(fakeDb, { headers: call.headers, method: "POST", path: "/api/service", body: call.body.replace("ping", "pong"), keys }), null);
  const wrong = { [CREDS.SPILL_KEY_ID]: { secret: "y".repeat(40), scopes: [] } };
  assert.equal(await verifyServiceRequest(fakeDb, { headers: call.headers, method: "POST", path: "/api/service", body: call.body, keys: wrong }), null);
});

test("retries on 5xx re-sign with a fresh nonce but send the identical body", async () => {
  let n = 0;
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: () => (++n < 3 ? { code: 503, body: "busy" } : { body: { ok: true } }) });
  ctx.spillCall_("sync.pull", { cursor: "7" });
  assert.equal(state.fetches.length, 3);
  assert.equal(new Set(state.fetches.map((f) => f.body)).size, 1);
  assert.equal(new Set(state.fetches.map((f) => f.headers["x-spill-nonce"])).size, 3);
  for (const call of state.fetches) {
    assert.ok(await verifyServiceRequest(fakeDb, { headers: call.headers, method: "POST", path: "/api/service", body: call.body, keys }));
  }
});

test("a refusal is returned, a 401 throws, and missing properties are named", () => {
  const refused = loadProject("workbook-sync", { props: CREDS, fetchHandler: () => ({ body: { ok: false, code: "practice.not_ready" } }) });
  assert.equal(refused.ctx.spillCall_("practice.command", {}).code, "practice.not_ready");
  assert.equal(refused.state.fetches.length, 1, "a business refusal is not retried");
  const denied = loadProject("workbook-sync", { props: CREDS, fetchHandler: () => ({ code: 401, body: { ok: false, code: "service.unauthorized" } }) });
  assert.throws(() => denied.ctx.spillCall_("ping", {}), /refused this project's credential/);
  // A site behind a sign-in answers 401 with a page, not the backend's JSON: the key is not to blame.
  const walled = loadProject("workbook-sync", { props: CREDS, fetchHandler: () => ({ code: 401, body: "<!doctype html><title>Log in to Netlify</title>" }) });
  assert.throws(() => walled.ctx.spillCall_("ping", {}), (err) => /answered "ping" with a sign-in page/.test(err.message) && !/credential/.test(err.message));
  const bare = loadProject("workbook-sync", { props: {} });
  assert.throws(() => bare.ctx.spillCall_("ping", {}), /SPILL_API_BASE, SPILL_KEY_ID, SPILL_KEY_SECRET/);
  assert.equal(bare.state.fetches.length, 0);
});

test("the signer is byte-identical in all three projects", () => {
  const read = (p) => readFileSync(path.join(APPS_SCRIPT_DIR, p, "Api.gs"), "utf8");
  assert.equal(read("mail-transport"), read("workbook-sync"));
  assert.equal(read("identity-sync"), read("workbook-sync"));
});

test("manifests are V8, Chicago time, explicit scopes, no web app or API executable", () => {
  for (const p of ["workbook-sync", "mail-transport", "identity-sync"]) {
    const m = JSON.parse(readFileSync(path.join(APPS_SCRIPT_DIR, p, "appsscript.json"), "utf8"));
    assert.equal(m.runtimeVersion, "V8");
    assert.equal(m.timeZone, "America/Chicago");
    assert.ok(Array.isArray(m.oauthScopes) && m.oauthScopes.length);
    assert.equal(m.webapp, undefined);
    assert.equal(m.executionApi, undefined);
  }
  const ws = JSON.parse(readFileSync(path.join(APPS_SCRIPT_DIR, "workbook-sync", "appsscript.json"), "utf8"));
  assert.ok(ws.oauthScopes.includes("openid") && ws.oauthScopes.includes("https://www.googleapis.com/auth/userinfo.email"), "getIdentityToken needs openid + email");
  const id = JSON.parse(readFileSync(path.join(APPS_SCRIPT_DIR, "identity-sync", "appsscript.json"), "utf8"));
  assert.ok(!id.oauthScopes.some((s) => s.includes("mail")), "identity sync must not hold mail scopes");
});
