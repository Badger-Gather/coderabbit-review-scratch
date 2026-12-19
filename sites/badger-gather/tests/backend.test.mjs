// Backend tests — run with: node --test tests/backend.test.mjs
// Exercises the Netlify function handlers directly against the MOCK
// adapter (no Stripe account exists; that is the point of the mock).
// Order matters in this file: the mock payment store is one in-process
// singleton, and the simulate-payment test changes BG-2027-0001's state.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bg-backend-"));
process.env.REGISTRATION_OUTBOX = path.join(tmp, "register.jsonl");
process.env.EMAIL_OUTBOX = path.join(tmp, "email.jsonl");
delete process.env.STRIPE_SECRET_KEY;

const { handler: lookup } = await import("../netlify/functions/invoice-lookup.mjs");
const { handler: docsAccess } = await import("../netlify/functions/documents-access.mjs");
const { handler: docsDownload } = await import("../netlify/functions/documents-download.mjs");
const { handler: webhook } = await import("../netlify/functions/stripe-webhook.mjs");
const { handler: registerInterest } = await import("../netlify/functions/register-interest.mjs");
const { handler: mockPay } = await import("../netlify/functions/mock-pay.mjs");
const { signPayload, MOCK_SIGNING_SECRET } = await import("../netlify/functions/_lib/sign.mjs");
const { createStore } = await import("../netlify/functions/_lib/store.mjs");

const post = (body, headers = {}) => ({
  httpMethod: "POST",
  headers,
  body: typeof body === "string" ? body : JSON.stringify(body),
});

test("lookup: open invoice returns summary and a mock hosted pay URL", async () => {
  const res = await lookup(post({ invoice: "BG-2027-0001", email: "billing@badgersupports.example" }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.status, "open");
  assert.equal(body.invoice.total, 375);
  assert.equal(body.invoice.lines.length, 6);
  assert.match(body.payUrl, /^\/mock-pay\.html\?invoice=BG-2027-0001&token=/);
});

test("lookup: paid invoice stops with the already-paid state", async () => {
  const res = await lookup(post({ invoice: "BG-2026-0007", email: "billing@lakeshorechoir.example" }));
  const body = JSON.parse(res.body);
  assert.equal(res.statusCode, 200);
  assert.equal(body.status, "paid");
  assert.equal(body.payUrl, undefined);
});

test("lookup: unknown number and wrong email are indistinguishable", async () => {
  const a = await lookup(post({ invoice: "BG-2027-9999", email: "billing@badgersupports.example" }));
  const b = await lookup(post({ invoice: "BG-2027-0001", email: "wrong@example.com" }));
  assert.equal(a.statusCode, 404);
  assert.equal(b.statusCode, 404);
  assert.equal(a.body, b.body);
});

test("lookup: rate limit trips on repeated guessing", async () => {
  process.env.LOOKUP_RATE_LIMIT = "2";
  try {
    await lookup(post({ invoice: "BG-2026-0011", email: "x@example.com" }));
    await lookup(post({ invoice: "BG-2026-0011", email: "x@example.com" }));
    const third = await lookup(post({ invoice: "BG-2026-0011", email: "x@example.com" }));
    assert.equal(third.statusCode, 429);
  } finally {
    delete process.env.LOOKUP_RATE_LIMIT;
  }
});

async function docsSignin() {
  const res = await docsAccess(post({ action: "signin", customer: "badger-supports", email: "billing@badgersupports.example" }));
  assert.equal(res.statusCode, 200);
  return JSON.parse(res.body).token;
}

test("documents: sign-in issues a token and the list is that customer's own", async () => {
  const token = await docsSignin();
  const res = await docsAccess(post({ action: "list", token }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.customer.name, "Badger Supports");
  assert.deepEqual(body.documents.map((d) => d.id), ["mou", "subscription-confirmation", "quote"]);
  assert.deepEqual(body.policies.map((p) => p.id), ["policy-public-website", "policy-connect", "policy-spill"]);
  const byNumber = Object.fromEntries(body.invoices.map((inv) => [inv.number, inv]));
  assert.equal(byNumber["BG-2027-0001"].status, "open");
  assert.equal(byNumber["BG-2027-0001"].total, 375);
  assert.equal(byNumber["BG-2027-0001"].period, "1–31 January 2027");
  assert.equal(byNumber["BG-2026-0012"].status, "paid");
  assert.equal(byNumber["BG-2026-0012"].period, "1–31 December 2026");
});

test("documents: wrong email and unknown customer are indistinguishable", async () => {
  const a = await docsAccess(post({ action: "signin", customer: "badger-supports", email: "wrong@example.com" }));
  const b = await docsAccess(post({ action: "signin", customer: "no-such-customer", email: "billing@badgersupports.example" }));
  assert.equal(a.statusCode, 404);
  assert.equal(b.statusCode, 404);
  assert.equal(a.body, b.body);
});

test("documents: a bad token gets nothing", async () => {
  const list = await docsAccess(post({ action: "list", token: "forged.token" }));
  assert.equal(list.statusCode, 401);
  const dl = await docsDownload({ httpMethod: "GET", headers: {}, queryStringParameters: { token: "forged.token", doc: "mou" } });
  assert.equal(dl.statusCode, 401);
});

test("documents: the customer can download their own documents", async () => {
  const token = await docsSignin();
  for (const doc of ["mou", "subscription-confirmation", "quote", "policy-spill", "invoice:BG-2027-0001", "invoice:BG-2026-0012"]) {
    const res = await docsDownload({ httpMethod: "GET", headers: {}, queryStringParameters: { token, doc } });
    assert.equal(res.statusCode, 200, doc);
    assert.equal(res.isBase64Encoded, true);
    assert.equal(Buffer.from(res.body, "base64").subarray(0, 4).toString("utf8"), "%PDF");
    assert.match(res.headers["Content-Disposition"], /attachment; filename=".+\.pdf"/);
  }
});

test("documents: another customer's document cannot be reached or enumerated", async () => {
  const token = await docsSignin();
  const get = (doc) => docsDownload({ httpMethod: "GET", headers: {}, queryStringParameters: { token, doc } });
  const other = await get("invoice:BG-2026-0007"); // the choir's invoice — not Badger Supports'
  const missing = await get("no-such-document");
  assert.equal(other.statusCode, 404);
  assert.equal(missing.statusCode, 404);
  assert.equal(other.body, missing.body);
});

test("webhook: a signed invoice.paid is applied exactly once", async () => {
  const evt = { id: "evt_test_1", type: "invoice.paid", data: { object: { number: "BG-2026-0011" } } };
  const raw = JSON.stringify(evt);
  const { header } = signPayload(MOCK_SIGNING_SECRET, raw);
  const first = await webhook(post(raw, { "stripe-signature": header }));
  assert.equal(first.statusCode, 200);
  assert.equal(JSON.parse(first.body).duplicate, false);
  const second = await webhook(post(raw, { "stripe-signature": header }));
  assert.equal(JSON.parse(second.body).duplicate, true);
  assert.equal(createStore().applications, 1);
  assert.equal(createStore().getState("BG-2026-0011").status, "paid");
});

test("webhook: a bad signature is refused", async () => {
  const raw = JSON.stringify({ id: "evt_test_bad", type: "invoice.paid", data: { object: { number: "BG-2026-0011" } } });
  const res = await webhook(post(raw, { "stripe-signature": "t=1,v1=deadbeef" }));
  assert.equal(res.statusCode, 400);
});

test("mock pay: simulate payment flows through the webhook pipeline", async () => {
  const look = await lookup(post({ invoice: "BG-2027-0001", email: "billing@badgersupports.example" }));
  const token = new URLSearchParams(JSON.parse(look.body).payUrl.split("?")[1]).get("token");
  const paid = await mockPay(post({ invoice: "BG-2027-0001", token }));
  assert.equal(paid.statusCode, 200);
  const after = await lookup(post({ invoice: "BG-2027-0001", email: "billing@badgersupports.example" }));
  assert.equal(JSON.parse(after.body).status, "paid");
});

test("mock pay: a wrong token is refused", async () => {
  const res = await mockPay(post({ invoice: "BG-2026-0007", token: "nope" }));
  assert.equal(res.statusCode, 404);
});

test("register interest: submission recorded and both templated emails rendered", async () => {
  const res = await registerInterest(post({
    organization: "Lakeshore Community Choir",
    name: "Priya Nair",
    email: "priya@lakeshorechoir.example",
    product: "A public website",
    message: "We need a new site before spring.",
  }));
  assert.equal(res.statusCode, 200);
  const subs = fs.readFileSync(process.env.REGISTRATION_OUTBOX, "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(subs.at(-1).organization, "Lakeshore Community Choir");
  const emails = fs.readFileSync(process.env.EMAIL_OUTBOX, "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(emails.length, 2);
  const [notice, confirm] = emails;
  assert.equal(notice.to, "hello@badgergather.example");
  assert.equal(notice.replyTo, "priya@lakeshorechoir.example");
  assert.match(notice.subject, /New register interest — Lakeshore Community Choir/);
  assert.match(notice.body, /We need a new site before spring\./);
  assert.equal(confirm.to, "priya@lakeshorechoir.example");
  assert.match(confirm.subject, /We received your register interest/);
  assert.match(confirm.body, /No action is required from you\./);
  assert.ok(notice.version && confirm.version);
});

test("register interest: a malformed submission is refused", async () => {
  const res = await registerInterest(post({ organization: "", name: "", email: "not-an-email" }));
  assert.equal(res.statusCode, 400);
});
