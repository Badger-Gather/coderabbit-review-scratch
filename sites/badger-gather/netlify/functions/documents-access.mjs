// POST /.netlify/functions/documents-access
// The document center's sign-in and listing, in one function with an
// `action` field:
//   { action: "signin", customer: "<customer id>", email: "<billing email>" }
//       -> 200 { status: "ok", token, customer: { id, name } }
//       A wrong ID and a wrong email get the same not-found answer —
//       the response never reveals which field failed (the invoice
//       lookup's rule, applied to customers).
//   { action: "list", token: "<access token>" }
//       -> 200 { status: "ok", customer, documents, policies, invoices }
//       Everything listed is resolved against the token's customer
//       only. Invoice period, amount, and status come from the payment
//       adapter, with the webhook mirror applied exactly as the
//       invoice lookup applies it.
// Sign-ins are rate-limited per IP + customer and logged (customer id
// and outcome only). Mock authentication: BACKEND.md records the
// production sign-in as a later wiring step.
import { createPayments } from "./_lib/payments.mjs";
import { createStore } from "./_lib/store.mjs";
import { allowLookup } from "./_lib/rate-limit.mjs";
import { findCustomer } from "./_lib/customers.mjs";
import { issueToken, verifyToken } from "./_lib/docs-access.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function clientIp(event) {
  return (
    event.headers?.["x-nf-client-connection-ip"] ||
    (event.headers?.["x-forwarded-for"] || "").split(",")[0].trim() ||
    "unknown"
  );
}

function publicEntry(entry) {
  return {
    id: entry.id,
    kind: entry.kind,
    title: entry.title,
    detail: entry.detail,
    date: entry.date,
    version: entry.version,
  };
}

async function buildList(customer) {
  const payments = createPayments();
  const store = createStore();
  const invoices = [];
  for (const number of customer.invoiceNumbers || []) {
    let invoice = null;
    try {
      invoice = await payments.findInvoice(number);
    } catch {
      invoice = null;
    }
    if (!invoice) continue;
    const recorded = store.getState(number);
    const status = recorded?.status === "paid" ? "paid" : invoice.status;
    invoices.push({
      id: `invoice:${number}`,
      number,
      period: invoice.period || null,
      due: invoice.due || null,
      currency: invoice.currency,
      total: invoice.total,
      status,
    });
  }
  return {
    status: "ok",
    customer: { id: customer.id, name: customer.name },
    documents: (customer.documents || []).map(publicEntry),
    policies: (customer.policies || []).map(publicEntry),
    invoices,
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

  if (body.action === "signin") {
    const id = String(body.customer || "").trim().toLowerCase();
    const email = String(body.email || "").trim().toLowerCase();
    if (!id || !email) return json(400, { status: "bad_request" });
    if (!allowLookup(`docs-signin|${clientIp(event)}|${id}`)) {
      console.log(JSON.stringify({ event: "documents_signin", result: "rate_limited", customer: id }));
      return json(429, { status: "rate_limited" });
    }
    const customer = findCustomer(id);
    if (!customer || String(customer.billingEmail || "").toLowerCase() !== email) {
      console.log(JSON.stringify({ event: "documents_signin", result: "not_found", customer: id }));
      return json(404, { status: "not_found" });
    }
    console.log(JSON.stringify({ event: "documents_signin", result: "ok", customer: id }));
    return json(200, {
      status: "ok",
      token: issueToken(process.env, customer.id),
      customer: { id: customer.id, name: customer.name },
    });
  }

  if (body.action === "list") {
    const customerId = verifyToken(process.env, body.token);
    const customer = customerId ? findCustomer(customerId) : null;
    if (!customer) return json(401, { status: "unauthorized" });
    return json(200, await buildList(customer));
  }

  return json(400, { status: "bad_request" });
}
