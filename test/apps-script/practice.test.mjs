/* (d) The practice dialog's server functions carry the dialog's one command id through every send
 * and every retry, and attach the identity token of the person running the dialog. */

import test from "node:test";
import assert from "node:assert/strict";
import { loadProject, CREDS } from "./harness.mjs";

const selection = { commandId: "6f1d2c3b-4a59-4e7d-9c11-2b3a4c5d6e7f", personRefs: ["p-harper", "p-indigo"], scenarioVersionId: "sv-1", reviewerRef: "p-jordan", policyVersionId: "pol-1" };

test("practiceSend reuses the dialog's command id on a resend and on network retries", () => {
  let calls = 0;
  const handler = (call) => {
    if (call.op !== "practice.command") return { body: { ok: true } };
    calls += 1;
    if (calls === 1) return { throw: "Address unavailable: https://badgerspill.org/api/service" };   // network failure → retried
    if (calls === 2) return { body: { ok: true, status: "executed", attempts: [{ personRef: "p-harper", practiceId: "PRAC-0001" }, { personRef: "p-indigo", practiceId: "PRAC-0002" }] } };
    return { body: { ok: true, status: "duplicate", attempts: [{ personRef: "p-harper", practiceId: "PRAC-0001" }, { personRef: "p-indigo", practiceId: "PRAC-0002" }] } };
  };
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, fetchHandler: handler, identityToken: "header.payload.sig", activeUser: "jordan.rivera@example.org" });
  const first = ctx.practiceSend(selection);
  assert.equal(first.status, "executed");
  const again = ctx.practiceSend(selection);      // the coordinator presses Send again in the same dialog
  assert.equal(again.status, "duplicate");
  const sends = state.fetches.filter((f) => f.op === "practice.command");
  assert.equal(sends.length, 3);
  assert.deepEqual([...new Set(sends.map((s) => s.payload.commandId))], [selection.commandId]);
  assert.equal(sends[0].body, sends[1].body, "the network retry resent the identical body");
  for (const s of sends) {
    assert.equal(s.payload.actor.idToken, "header.payload.sig");
    assert.equal(s.payload.actor.claimedEmail, "jordan.rivera@example.org");
    assert.deepEqual([...s.payload.personRefs], ["p-harper", "p-indigo"]);
  }
});

test("practiceSend refuses to mint its own command id", () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS });
  assert.throws(() => ctx.practiceSend({ ...selection, commandId: "" }), /no request id/);
  assert.throws(() => ctx.practiceSend({ ...selection, personRefs: [] }), /at least one trainee/);
  assert.equal(state.fetches.length, 0);
});

test("needs_portal_confirmation and refusals come back to the dialog intact", () => {
  const { ctx } = loadProject("workbook-sync", {
    props: CREDS, identityToken: "",
    fetchHandler: (call) => (call.op === "practice.command"
      ? { body: { ok: true, status: "needs_portal_confirmation", confirmUrl: "https://badgerspill.org/portal/#/practice-send/confirm/x" } }
      : { body: { ok: false, code: "practice.not_ready", message: "not ready" } }),
  });
  const r = ctx.practiceSend(selection);
  assert.equal(r.status, "needs_portal_confirmation");
  assert.match(r.confirmUrl, /practice-send\/confirm/);
  const p = ctx.practicePreview(selection);
  assert.equal(p.ok, false);
  assert.equal(p.code, "practice.not_ready");
});

test("an identity token that cannot be minted is simply omitted (the backend then asks for portal confirmation)", () => {
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, identityToken: "", fetchHandler: () => ({ body: { ok: true, status: "needs_portal_confirmation", confirmUrl: "u" } }) });
  ctx.practiceSend(selection);
  const sent = state.fetches[0].payload.actor;
  assert.equal(sent.idToken, undefined);
  assert.equal(sent.claimedEmail, "coordinator@example.org");
});

test("showIdentityTokenAudience prints the audience and email, never the token", () => {
  const payload = Buffer.from(JSON.stringify({ aud: "1234567890-abc.apps.googleusercontent.com", email: "jordan.rivera@example.org", iss: "https://accounts.google.com" })).toString("base64url");
  const token = `eyJhbGciOiJSUzI1NiJ9.${payload}.c2lnbmF0dXJl`;
  const { ctx, state } = loadProject("workbook-sync", { props: CREDS, identityToken: token });
  const out = ctx.showIdentityTokenAudience();
  assert.equal(out.aud, "1234567890-abc.apps.googleusercontent.com");
  assert.equal(out.email, "jordan.rivera@example.org");
  assert.doesNotMatch(state.logs.join("\n"), /c2lnbmF0dXJl/);
});
