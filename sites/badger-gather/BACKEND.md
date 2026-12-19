# Backend — Badger Gather corporate site

The site is a static site plus a small backend of Netlify Functions
(`netlify/functions/`, configured by `netlify.toml` in this folder).
The backend is **rigged mock-first**: everything runs today against a
mock payment adapter with fixture data. No Stripe account exists yet,
no money moves, and the live site is untouched — this backend has not
been deployed.

## 1. Decisions this backend is built to (Nicholas, 5 December 2026)

1. **Backend = Netlify Functions** on the existing site. No separate
   server, no database of our own for payments.
2. **Mock-first.** The payment adapter has two implementations behind
   one interface (`netlify/functions/_lib/payments.mjs`); the mock is
   the default and the real one is selected by the presence of an
   environment variable, never by a code change.
3. **Billing record = both, with one join key.** Stripe is
   authoritative for amounts and payment status. The kit's invoice PDF
   generator (`documents/invoice/` in the kit repo) is authoritative
   for presentation and renders from Stripe's data through its existing
   Stripe field mapping (`documents/invoice/INVOICE-PDF.md`). The BG
   invoice number (`BG-YYYY-NNNN`) is stored on the Stripe invoice at
   creation time as metadata `bg_invoice_number`, and the adapter
   returns it as the invoice's number — website, Stripe record, and
   printed PDF therefore describe the same bill and cannot drift.
4. **Register Interest sends designed email, not a form dump.** Each
   enquiry produces two templated messages built to the kit language
   system's email standards (`language/EMAIL.md`): a notification to
   the Badger Gather mailbox (who, which product, their message;
   reply-to set to the enquirer) and a confirmation to the enquirer
   (received; what happens next — a conversation, then a written quote
   if there is a fit). Templates: `netlify/functions/_lib/emails.mjs`,
   each carrying a version number.

## 2. What is built

| Piece | Where | Notes |
|---|---|---|
| Invoice lookup | `netlify/functions/invoice-lookup.mjs` | POST `{invoice, email}` → summary + hosted pay URL. Paid stops as already-paid. Unknown number and wrong email return the identical not-found answer. Per-IP+invoice rate limit (`LOOKUP_RATE_LIMIT`, default 10 per 10 min). Lookups logged (number + outcome; no card data exists to log). |
| Webhook | `netlify/functions/stripe-webhook.mjs` | Verifies the `stripe-signature` header (HMAC-SHA256 over `timestamp.body`, the provider's scheme) whenever a secret is configured. Handles `invoice.paid` / `invoice.payment_failed` idempotently — event ids are applied at most once (`_lib/store.mjs`, `_lib/webhook-core.mjs`). |
| Mock hosted page | `mock-pay.html` + `netlify/functions/mock-pay.mjs` | Stands in for Stripe's hosted payment page in mock mode only. Its Simulate Payment button feeds a properly signed `invoice.paid` event through the real webhook handler, so the demonstration runs the production code path. The page carries no card fields — on the real hosted page, Stripe collects the card; card numbers never pass through this website. |
| Register Interest | `netlify/functions/register-interest.mjs` | Validates and records the submission, renders both templated emails. Route and transport are config switches (§4). |
| Payment store | `netlify/functions/_lib/store.mjs` | Interface + in-memory implementation (optional JSON file via `PAYMENT_STORE_FILE`). **Production payment state lives in Stripe itself**; this store is a local mirror that makes the mock loop demonstrable. Netlify function processes are not shared, so mock state is demonstration-grade. |
| Real Stripe adapter | `netlify/functions/_lib/payments-stripe.mjs` | Thin, fetch-based, no SDK. **Untested against live** — never run against a Stripe account, because none exists. Marked as such in its header. |
| Mock adapter | `netlify/functions/_lib/payments-mock.mjs` + `_lib/fixtures.mjs` | Fixture invoices: BG-2027-0001 (Badger Supports, $375, open — mirrors the kit's sample invoice), BG-2026-0007 (paid), BG-2026-0011 (open). `.example` addresses throughout; no real client data. |
| Page wiring | `billing.html` + `billing.js`; `form.html` + `form-submit.js` | The pay page renders the designed states (found / already paid / not found / try again). The wizard's finish button posts to the function and shows the recorded confirmation. |
| Document center | `documents.html` + `documents.js`; `netlify/functions/documents-access.mjs`; `netlify/functions/documents-download.mjs` | Per-customer "Your documents" area (§2.1): sign in, list, and download the customer's agreement, confirmation, quote, invoices, and policies. Mock authentication, same pattern as the rest of the rig. |

### 2.1 The document center (Nicholas, 9 December 2026)

Each customer gets a document center: one page (`documents.html`)
where the signed-in customer sees and downloads everything that
belongs to them — their agreement, subscription confirmation, quote,
every invoice, and the policies that apply to them. Built for the one
real customer, Badger Supports; structured per-customer from the
start.

- **Customer registry** — `netlify/functions/_lib/customers.mjs`. One
  entry per customer: id, name, the billing email their access is
  verified against, their invoice numbers, and document/policy
  entries that are **metadata only** (title, kind, date, version,
  store path). No document content lives in the registry, so the
  center cannot drift from the documents it serves. **Adding a
  customer** = adding a registry entry, placing their files in the
  store under `docstore/<customer-id>/` (invoice files named
  `invoice-<number, lowercased>.pdf`), and listing their invoice
  numbers once the payment adapter knows them.
- **Document store** — `netlify/functions/_lib/docstore.mjs`, files
  under `netlify/functions/_lib/docstore/badger-supports/`. The files
  sit inside the functions tree on purpose: that tree is never
  published as static content, so no stored file has a public URL —
  the only way in is the download function. `backend/build-docstore.mjs`
  populates the store from the real documents (the package's
  sign-ready PDFs copied; invoice PDFs from the kit invoice
  generator — BG-2027-0001 is its sample output, BG-2026-0012 is
  rendered from `backend/docstore-sources/`; the quote PDF is rendered
  from `backend/docstore-sources/quote-badger-supports.md`, the
  printable quote the kit's QUOTE.md proposed). Re-run it whenever a
  source document changes; never hand-copy a file into the store.
  Files served for Badger Supports today: the sign-ready MOU and
  subscription confirmation, the three policy documents (Public
  Website, Connect, SPILL), the quote, and invoices BG-2027-0001 and
  BG-2026-0012.
- **Access (mock)** — sign-in verifies customer ID + billing email
  against the registry, the invoice lookup's pattern: a wrong ID and
  a wrong email return the identical not-found answer, attempts are
  rate-limited, and success issues a short-lived signed token
  (`_lib/docs-access.mjs`) naming that one customer. The list and
  every download resolve against that customer's registry entry only;
  another customer's document and a nonexistent one return the
  identical 404, and without a valid token the answer is 401 before
  any file is read. Invoice period, amount, and status in the list
  come from the payment adapter (with the webhook mirror applied as
  the lookup applies it), and an open invoice's Pay action is the
  existing pay page — payments are not wired through the center.
  The page's honesty line is governed by the `DOCS_LIVE` flag
  (`forms.documents.live` in `site.config.json`, currently `false`).
- **Production wiring (later, beside payments)** — replace the mock
  sign-in with a real customer account (the token check is the seam
  it plugs into; set `DOCS_SIGNING_SECRET` to a real secret then),
  and the registry's invoice list with the Stripe-side record once
  the account exists. The deploy must carry the store files into the
  function package — `netlify.toml` already declares them under
  `included_files`; that path is first exercised by the deploy-method
  change in §7 step 5.

### One deliberate vendored-schema extension

The site's vendored kit is 1.0.1, whose config schema predates the
`forms` property; the kit repo's current schema defines `forms` as a
free object. The vendored schema in this site
(`kit/builder/site-config.schema.json`) has been extended with exactly
that property so the flags below validate — a deliberate local
modification of a vendored file, which the builder's sync reports
rather than overwrites.

### Honesty flags on the pages (not secrets)

`site.config.json` → `forms` carries the public flags the pages read at
runtime: `payments.live` (PAYMENTS_LIVE, currently `false`) governs the
pay page's "Payments are not live yet" line, and
`registerInterest.live` (currently `false`) governs the register page's
equivalent. The flags govern wording only; the adapter is selected
server-side by environment, so the pages cannot claim live payments
while the backend is on the mock.

## 3. Billing data flow (decision 3)

```
Stripe invoice created (dashboard or API)
  └─ metadata: bg_invoice_number = "BG-2027-0001"
Website lookup ──► adapter ──► Stripe (search by bg_invoice_number)
  └─ returns amounts/status from Stripe — Stripe is authoritative
Printed invoice ──► kit generator renders the PDF from the same
  Stripe data via its field mapping — presentation is authoritative
Webhook ──► invoice.paid / invoice.payment_failed ──► local mirror
```

## 4. Environment contract

All variables live in the Netlify site's environment settings at
go-live (set by Nicholas, or via the Netlify connector). **No secret is
ever committed to this repo or placed in `site.config.json`.**

| Variable | Required | Purpose |
|---|---|---|
| `STRIPE_SECRET_KEY` | At go-live | Restricted Stripe key (Invoices read). Its **presence selects the real adapter**; absent = mock. |
| `STRIPE_WEBHOOK_SECRET` | At go-live | Verifies webhook signatures from Stripe. |
| `STRIPE_MODE` | Optional | `test` / `live` bookkeeping label for logs; the key itself decides the mode. |
| `MOCK_SIGNING_SECRET` | Optional | Overrides the published mock signing value locally. Mock only; not a credential. |
| `MOCK_WEBHOOK_SECRET` | Optional | Webhook secret while running the mock pipeline outside the defaults. |
| `LOOKUP_RATE_LIMIT` | Optional | Lookup attempts per IP+invoice per 10 minutes (default 10). |
| `PAYMENT_STORE_FILE` | Optional, local | JSON file backing the payment store in local runs. |
| `REGISTRATION_MODE` | Optional | `outbox` (default) or `netlify-forms` (production route A — §5). |
| `REGISTRATION_OUTBOX` | Optional, local | JSONL file for recorded submissions (default `/tmp/…`). |
| `EMAIL_TRANSPORT` | Optional | `outbox` (default, mock: full rendered messages are appended to the email outbox fixture) or `provider` (go-live transport; until one is configured, messages are recorded marked `awaiting-transport`, never dropped). |
| `EMAIL_OUTBOX` | Optional, local | JSONL file for rendered emails (default `/tmp/badger-gather-email-outbox.jsonl`). |
| `NOTIFY_EMAIL` | At go-live | The Badger Gather mailbox that receives enquiry notifications (default until then: the site's published contact address). |
| `DOCS_SIGNING_SECRET` | At document-center wiring | Signs document-center access tokens. Absent = the mock pipeline's published demonstration value; the center is mock until production sign-in replaces it (§2.1). |

## 5. Register Interest production routes (pick at go-live)

- **Route A — Netlify Forms.** Set `REGISTRATION_MODE=netlify-forms`,
  add `data-netlify="true"` and `name="register-interest"` to the
  wizard's forms in `form.html`, and remove `form-submit.js`. Netlify
  sends its own notification email. Note the trade-off Nicholas ruled
  against settling for: Netlify's notification is a form dump, and the
  enquirer confirmation would need a separate mechanism.
- **Route B — function-sent mail (keeps the designed emails).** Keep
  the function, set `EMAIL_TRANSPORT=provider`, and configure a mail
  transport behind it. This is the route that preserves decision 4 in
  full; it is the recommended one, and the only work left in it is the
  transport credential at go-live.

## 6. Local development

```sh
cd sites/badger-gather
node backend/harness.mjs          # http://127.0.0.1:8940 — static site + functions
# or, with a Netlify login: netlify dev
node --test tests/backend.test.mjs   # handler tests (mock adapter)
```

The kit Playwright suite (`tests/` in the kit repo, `npx playwright
test`) includes `badger-gather-backend.spec.mjs`, which boots the
harness itself and covers: lookup found / already-paid / not-found,
the mock hosted page round trip (simulate → lookup says paid), the
register wizard's recorded confirmation, and the document center
(sign in → the customer's list → download the agreement; a wrong pair
gets the not-found state; a stored file is not reachable by a direct
URL). Webhook idempotency and signature refusal are covered by the
node tests, as are the document center's cross-customer refusals.
Rebuild the document store after any source document changes:
`node backend/build-docstore.mjs`.

## 7. Go-live checklist (when the Stripe account exists)

1. Create the Stripe account (Nicholas, on Stripe's pages — EIN,
   company bank account, his ID; nothing of this goes in the repo).
2. In Stripe: statement descriptor `BADGERGATHER`; card + ACH on (ACH
   first); no checks; automatic charging on; Net 30 terms available
   for institutional clients; automatic tax collection **off** pending
   the CPA's written confirmation.
3. Create a **restricted** API key (Invoices: read; nothing broader
   than the backend uses) and the webhook endpoint
   `/.netlify/functions/stripe-webhook` subscribed to `invoice.paid`
   and `invoice.payment_failed`.
4. Set the env vars (§4) on the Netlify site: `STRIPE_SECRET_KEY`
   (test key first), `STRIPE_WEBHOOK_SECRET`, `NOTIFY_EMAIL`.
5. **Deploy-method change (required):** the site currently deploys as
   an API zip of the static folder, which does not carry functions.
   Switch the deploy to `netlify deploy` (CLI) or a git-connected
   build so `netlify.toml` and `netlify/functions/` deploy with the
   site. Until that deploy happens, the functions do not exist live.
6. Test-mode pass: create a test invoice **with
   `metadata.bg_invoice_number` set**, look it up on the pay page, pay
   it on Stripe's hosted page with a Stripe test card, confirm the
   webhook marks it paid and a second lookup stops as already-paid;
   send a test Register Interest and read both emails.
7. Set `forms.payments.live` and `forms.registerInterest.live` to
   `true` in `site.config.json` (this retires the "not live yet"
   lines), swap in the live keys, redeploy, and issue the first real
   invoice (BG-2027-0001 for Badger Supports, per the settled lines).
8. Document center (wired beside payments, not before): replace the
   mock sign-in with the real customer account, set
   `DOCS_SIGNING_SECRET`, confirm the deployed download function
   serves a stored PDF (the `included_files` path in `netlify.toml`
   is exercised for the first time here), point the registry's
   invoice list at the Stripe-side record, then set
   `forms.documents.live` to `true` and redeploy.

## 8. What cannot be rigged before the account exists

- The real adapter's behaviour against Stripe's API (search syntax,
  invoice shape) — written to the documented API, exercised first in
  test mode at step 6 above.
- Real webhook deliveries and Stripe's retry behaviour.
- Payouts, reconciliation, and receipts — all Stripe-side.
- A production mail transport credential (Route B) — the messages,
  templates, and outbox exist; only the sending account waits.
- A real customer sign-in for the document center — the mock
  verification, the token check, and the per-customer refusals exist
  and are tested; the account system itself is a wiring step (§2.1).
