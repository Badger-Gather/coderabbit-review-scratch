// POST /.netlify/functions/stripe-webhook
// The payment provider's delivery endpoint. The signature is verified
// whenever a webhook secret is configured (STRIPE_WEBHOOK_SECRET for the
// real provider; MOCK_WEBHOOK_SECRET, falling back to the published mock
// value, in mock mode). Handling is idempotent: a repeat delivery is
// acknowledged and applied zero additional times. Payment state is
// recorded in the store — with the real provider, Stripe's own record
// remains authoritative and this is a local mirror (see BACKEND.md).
import { createStore } from "./_lib/store.mjs";
import { processEvent } from "./_lib/webhook-core.mjs";
import { MOCK_SIGNING_SECRET, verifySignature } from "./_lib/sign.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function handler(event, _context, env = process.env) {
  if (event.httpMethod !== "POST") return json(405, { received: false });
  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || "", "base64").toString("utf8")
    : event.body || "";

  const secret =
    env.STRIPE_WEBHOOK_SECRET ||
    env.MOCK_WEBHOOK_SECRET ||
    (env.STRIPE_SECRET_KEY ? null : MOCK_SIGNING_SECRET);
  if (!secret) return json(500, { received: false, error: "webhook_secret_not_configured" });
  const signature = event.headers?.["stripe-signature"] || event.headers?.["Stripe-Signature"];
  if (!verifySignature(secret, rawBody, signature)) {
    return json(400, { received: false, error: "signature_verification_failed" });
  }

  let evt;
  try {
    evt = JSON.parse(rawBody);
  } catch {
    return json(400, { received: false, error: "invalid_payload" });
  }
  if (evt.type === "invoice.paid" || evt.type === "invoice.payment_failed") {
    const result = processEvent(createStore(env), evt);
    console.log(JSON.stringify({ event: "webhook", type: evt.type, id: evt.id, duplicate: result.duplicate }));
    return json(200, { received: true, duplicate: result.duplicate });
  }
  return json(200, { received: true, ignored: true });
}
