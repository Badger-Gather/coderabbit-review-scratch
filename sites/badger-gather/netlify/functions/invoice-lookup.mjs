// POST /.netlify/functions/invoice-lookup
// Body: { "invoice": "BG-2027-0001", "email": "billing@…" }
// Verifies the pair against the payment adapter and answers with the
// invoice summary and, for an unpaid invoice, the hosted payment page
// URL. A wrong number and a wrong email get the same not-found answer —
// the response never reveals which field failed. Lookups are logged
// (invoice number and outcome only; there is no card data to log).
import { createPayments } from "./_lib/payments.mjs";
import { createStore } from "./_lib/store.mjs";
import { allowLookup } from "./_lib/rate-limit.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function summary(invoice) {
  return {
    number: invoice.number,
    customer: invoice.customer,
    currency: invoice.currency,
    due: invoice.due,
    lines: invoice.lines,
    oneTime: invoice.oneTime,
    total: invoice.total,
  };
}

export async function handler(event) {
  if (event.httpMethod !== "POST") return json(405, { status: "method_not_allowed" });
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { status: "bad_request" });
  }
  const number = String(body.invoice || "").trim().toUpperCase();
  const email = String(body.email || "").trim().toLowerCase();
  if (!number || !email) return json(400, { status: "bad_request" });

  const ip =
    event.headers?.["x-nf-client-connection-ip"] ||
    (event.headers?.["x-forwarded-for"] || "").split(",")[0].trim() ||
    "unknown";
  if (!allowLookup(`${ip}|${number}`)) {
    console.log(JSON.stringify({ event: "invoice_lookup", result: "rate_limited", invoice: number }));
    return json(429, { status: "rate_limited" });
  }

  const payments = createPayments();
  let invoice = null;
  try {
    invoice = await payments.findInvoice(number);
  } catch (err) {
    console.error(JSON.stringify({ event: "invoice_lookup", result: "provider_error", invoice: number, error: String(err?.message || err) }));
    return json(502, { status: "provider_error" });
  }

  if (!invoice || String(invoice.billingEmail || "").toLowerCase() !== email) {
    console.log(JSON.stringify({ event: "invoice_lookup", result: "not_found", invoice: number, mode: payments.mode }));
    return json(404, { status: "not_found" });
  }

  // A webhook may already have recorded payment for this invoice.
  const recorded = createStore().getState(number);
  const status = recorded?.status === "paid" ? "paid" : invoice.status;
  console.log(JSON.stringify({ event: "invoice_lookup", result: status, invoice: number, mode: payments.mode }));
  if (status === "paid") return json(200, { status: "paid", invoice: summary(invoice) });
  return json(200, { status: "open", invoice: summary(invoice), payUrl: payments.hostedPayUrl(invoice) });
}
