# Pattern `pay.confirmation` — Payment confirmation

- **Purpose:** the payer has returned from Stripe's hosted page and the system of record (Stripe Invoicing) shows the invoice paid. The wording confirms one verified fact and closes the loop.
- **Used in:** billing flow step 3 return state; the confirmation email (alternative variant).
- **Structure:** (1) status line — the invoice, paid; (2) facts line — amount and date; (3) next-step line — where the receipt is; (4) route back (return link). No other content.
- **Default wording:**
  - Heading: `Invoice {{invoice_number}} is paid`
  - Body: `{{amount_paid}} was paid on {{payment_date}}. A receipt has been emailed to {{billing_email}}.`
- **Variables:** `invoice_number` (Stripe invoice record; example `BG-2026-0001`), `amount_paid` (system-supplied, never payer-typed — the flow's core design rule), `payment_date` (written out: `3 December 2026`), `billing_email` (the invoice's billing address), `amount_outstanding` (balance variant only — the amount still due after a part payment).
- **Tone:** corporate (STYLE-GUIDE §2.1). No thanks-with-exclamation, no cross-sell, no "successfully".
- **Product examples:** none yet — the corporate site is the first consumer. The truthfulness rule it implements is the ecosystem's: "State actual outcomes: queued is not sent; opening setup is not completing it; unknown is not failed." (WORDING-RULES.md, quoted in the language audit §1.2.)
- **Alternatives:** ACH variant and part-paid variant under "Do not use when" — they are separate states of this pattern family, selected by the invoice's verified state, never by the writer.
- **Accessibility:** static confirmation content, not a live-region alert (the user navigated here); the heading is the status line so a screen-reader user landing on the page hears the outcome first; the amount and date are text, never colour or icon alone.
- **Common mistakes:** "Payment successful!" with no invoice reference (V4 failure — confirms nothing identifiable); promising the receipt before the email is sent (the wording above is used only when the receipt email has been dispatched; otherwise slot 3 reads `Your receipt will be emailed to {{billing_email}}.`); thanking the payer for a payment their institution required.
- **Do not use when:** payment status is unverified or still settling — ACH payments clear over days and can fail after the return; until the record shows paid, the wording is the ACH variant (`Payment for invoice {{invoice_number}} is being processed` / `{{amount_paid}} is being collected from your bank account. The invoice is paid when the payment clears. A receipt is emailed when it clears.`). Part-paid returns use the balance variant: heading `Part payment received for invoice {{invoice_number}}`, facts line stating amount paid and `{{amount_outstanding}}` still due. Any uncertainty uses `pay.status-unknown`, never this pattern.
- **Review class:** O — it states a money fact about the company.
- **Editable layer:** layer 1 default; layer 3 may override the route-back line only. The status and facts lines are structural.
- **Approval:** approved as a pattern default, 3 December 2026 (DEC-L12).
