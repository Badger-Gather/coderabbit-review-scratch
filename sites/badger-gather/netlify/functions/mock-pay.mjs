// Mock hosted-payment page support — serves ONLY while the mock adapter
// is active (no STRIPE_SECRET_KEY). GET returns the invoice summary for
// the stand-in payment page; POST "pays" it by feeding a properly signed
// invoice.paid event through the same webhook pipeline the real provider
// will use, so the demonstration exercises the production code path.
// The per-invoice token comes from the lookup's redirect URL.
import { createPayments } from "./_lib/payments.mjs";
import { createStore } from "./_lib/store.mjs";
import { processEvent } from "./_lib/webhook-core.mjs";
import { mockSecret } from "./_lib/payments-mock.mjs";
import { signPayload, tokenMatches } from "./_lib/sign.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function handler(event) {
  if (process.env.STRIPE_SECRET_KEY) return json(404, { status: "not_found" });
  const payments = createPayments();
  const params = event.queryStringParameters || {};
  let number = String(params.invoice || "").trim().toUpperCase();
  let token = params.token || "";
  if (event.httpMethod === "POST") {
    try {
      const body = JSON.parse(event.body || "{}");
      number = String(body.invoice || "").trim().toUpperCase();
      token = body.token || "";
    } catch {
      return json(400, { status: "bad_request" });
    }
  }
  if (!number || !tokenMatches(mockSecret(), number, token)) {
    return json(404, { status: "not_found" });
  }
  const invoice = await payments.findInvoice(number);
  if (!invoice) return json(404, { status: "not_found" });

  if (event.httpMethod === "GET") {
    const recorded = createStore().getState(number);
    return json(200, {
      status: recorded?.status === "paid" ? "paid" : invoice.status,
      invoice: {
        number: invoice.number,
        customer: invoice.customer,
        currency: invoice.currency,
        total: invoice.total,
      },
    });
  }
  if (event.httpMethod === "POST") {
    // Build the event exactly as the provider would deliver it, sign it,
    // and run it through the webhook handler — one pipeline, two callers.
    const evt = {
      id: `evt_mock_${number}_${Date.now()}`,
      type: "invoice.paid",
      data: { object: { number } },
    };
    const raw = JSON.stringify(evt);
    const { header } = signPayload(mockSecret(), raw);
    const { handler: webhook } = await import("./stripe-webhook.mjs");
    const res = await webhook({
      httpMethod: "POST",
      headers: { "stripe-signature": header },
      body: raw,
      isBase64Encoded: false,
    });
    return json(200, { status: "paid", webhook: JSON.parse(res.body) });
  }
  return json(405, { status: "method_not_allowed" });
}
