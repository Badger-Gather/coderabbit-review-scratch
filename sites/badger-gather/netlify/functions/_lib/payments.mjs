// Payment adapter selection — the one seam between this site and the
// payment provider. Interface (both implementations):
//   findInvoice(number)   -> invoice | null
//        invoice: { number, customer, billingEmail, currency,
//                   status: "open" | "paid", period, due,
//                   lines: [{ description, detail, amount }],
//                   oneTime: [{ description, detail, amount }], total }
//        `number` is always the BG invoice number (BG-YYYY-NNNN): with
//        the real adapter it is read from the Stripe invoice's
//        bg_invoice_number metadata, so the website, the Stripe record,
//        and the printed PDF (rendered from this same data by the kit's
//        invoice generator) can never drift apart — BACKEND.md §3.
//   hostedPayUrl(invoice) -> URL of the provider's hosted payment page
// The real adapter is used only when STRIPE_SECRET_KEY is set; otherwise
// the mock serves fixture data. Nothing else in the backend knows which
// implementation is running.
import { createMockPayments } from "./payments-mock.mjs";
import { createStripePayments } from "./payments-stripe.mjs";

export function createPayments(env = process.env) {
  return env.STRIPE_SECRET_KEY ? createStripePayments(env) : createMockPayments(env);
}
