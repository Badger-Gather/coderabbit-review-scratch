// MOCK payment adapter — the default until a Stripe account exists.
// Serves the fixture invoices and points the payer at the site's own
// stand-in hosted-payment page (mock-pay.html), linked with an opaque
// per-invoice token. No money moves and no card data exists anywhere.
import { FIXTURE_INVOICES } from "./fixtures.mjs";
import { MOCK_SIGNING_SECRET, tokenFor } from "./sign.mjs";

export function mockSecret(env = process.env) {
  return env.MOCK_SIGNING_SECRET || MOCK_SIGNING_SECRET;
}

export function createMockPayments(env = process.env) {
  return {
    mode: "mock",
    async findInvoice(number) {
      const found = FIXTURE_INVOICES.find((inv) => inv.number === number);
      return found ? structuredClone(found) : null;
    },
    hostedPayUrl(invoice) {
      const token = tokenFor(mockSecret(env), invoice.number);
      return `/mock-pay.html?invoice=${encodeURIComponent(invoice.number)}&token=${token}`;
    },
  };
}
