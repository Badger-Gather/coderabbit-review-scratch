// REAL Stripe adapter — THIN AND UNTESTED AGAINST LIVE. Written against
// Stripe's documented REST API (no SDK dependency) and selected only when
// STRIPE_SECRET_KEY is present in the environment. It has never been run
// against a Stripe account, because none exists yet; the go-live checklist
// in BACKEND.md exercises it in test mode before any live key is used.
// Keys are read from the environment at call time and never logged.
const API = "https://api.stripe.com/v1";

async function stripeGet(env, path) {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  if (!res.ok) throw new Error(`Stripe API ${res.status} on ${path.split("?")[0]}`);
  return res.json();
}

function mapInvoice(inv) {
  const lines = (inv.lines?.data || []).map((l) => ({
    description: l.description || "Subscription",
    detail: "",
    amount: (l.amount || 0) / 100,
  }));
  return {
    // The BG invoice number is the join key between the two records of
    // the billing decision (BACKEND.md §3): it is stored on the Stripe
    // invoice as metadata at creation time, and it — not Stripe's own
    // number — is what this site looks up, prints, and renders.
    number: inv.metadata?.bg_invoice_number || inv.number,
    customer: inv.customer_name || "",
    billingEmail: inv.customer_email || "",
    currency: (inv.currency || "usd").toUpperCase(),
    status: inv.status === "paid" ? "paid" : "open",
    due: inv.due_date
      ? new Date(inv.due_date * 1000).toLocaleDateString("en-US", {
          day: "numeric", month: "long", year: "numeric",
        })
      : "",
    lines,
    oneTime: [],
    total: (inv.total || 0) / 100,
    hostedInvoiceUrl: inv.hosted_invoice_url || null,
  };
}

export function createStripePayments(env = process.env) {
  return {
    mode: "stripe",
    async findInvoice(number) {
      // Primary key: the BG invoice number stored in the Stripe invoice's
      // metadata when the invoice is created. Fallback: Stripe's own
      // invoice number, for any invoice created before the convention.
      const byMetadata = encodeURIComponent(`metadata["bg_invoice_number"]:"${number}"`);
      let found = await stripeGet(env, `/invoices/search?query=${byMetadata}`);
      let inv = found.data?.[0];
      if (!inv) {
        const byNumber = encodeURIComponent(`number:"${number}"`);
        found = await stripeGet(env, `/invoices/search?query=${byNumber}`);
        inv = found.data?.[0];
      }
      return inv ? mapInvoice(inv) : null;
    },
    hostedPayUrl(invoice) {
      // Stripe hosts the payment page; the site only hands off to it.
      return invoice.hostedInvoiceUrl;
    },
  };
}
