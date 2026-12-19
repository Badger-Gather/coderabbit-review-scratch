// Customer registry for the document center — one entry per customer,
// holding the facts the center needs: who they are, the billing email
// their documents are verified against, which invoices are theirs, and
// the documents and policies held for them in the document store
// (_lib/docstore.mjs). Document entries are METADATA ONLY: title, kind,
// date, version, and the store path of the real file. The files
// themselves are the issued documents (the sign-ready agreement PDFs,
// the generated invoice PDFs) — nothing here restates their content, so
// the center cannot drift from the documents it serves.
//
// Adding a customer = adding an entry here, placing their files in the
// store under docstore/<customer-id>/, and (for invoices) adding their
// invoice numbers once the payment adapter knows them. See BACKEND.md.
//
// Demonstration data: .example billing addresses throughout, matching
// the payment fixtures. The one real customer is Badger Supports.
export const CUSTOMERS = [
  {
    id: "badger-supports",
    name: "Badger Supports",
    billingEmail: "billing@badgersupports.example",
    invoiceNumbers: ["BG-2027-0001", "BG-2026-0012"],
    documents: [
      {
        id: "mou",
        kind: "agreement",
        title: "Memorandum of Understanding",
        detail: "The agreement between Badger Gather LLC and Badger Supports",
        date: "4 December 2026",
        version: "Sign-ready draft",
        file: "badger-supports/mou.pdf",
        filename: "badger-supports-mou.pdf",
      },
      {
        id: "subscription-confirmation",
        kind: "confirmation",
        title: "Subscription Confirmation",
        detail: "Badger Gather subscription — Extended plan",
        date: "4 December 2026",
        version: "Sign-ready draft",
        file: "badger-supports/subscription-confirmation.pdf",
        filename: "badger-supports-subscription-confirmation.pdf",
      },
      {
        id: "quote",
        kind: "quote",
        title: "Quote",
        detail: "The rate for Badger Supports and the wording agreed for it",
        date: "4 December 2026",
        version: "Approved wording",
        file: "badger-supports/quote.pdf",
        filename: "badger-supports-quote.pdf",
      },
    ],
    policies: [
      {
        id: "policy-public-website",
        title: "Public Website — Privacy, Terms, and Accessibility",
        file: "badger-supports/policy-public-website.pdf",
        filename: "policy-public-website.pdf",
      },
      {
        id: "policy-connect",
        title: "Connect — Privacy, Terms, and Accessibility",
        file: "badger-supports/policy-connect.pdf",
        filename: "policy-connect.pdf",
      },
      {
        id: "policy-spill",
        title: "SPILL — Privacy, Terms, Accessibility, and Participant Acknowledgment",
        file: "badger-supports/policy-spill.pdf",
        filename: "policy-spill.pdf",
      },
    ],
  },
];

export function findCustomer(id) {
  const wanted = String(id || "").trim().toLowerCase();
  return CUSTOMERS.find((c) => c.id === wanted) || null;
}
