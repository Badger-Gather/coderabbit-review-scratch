# Pattern `pay.failed` — Failed payment

- **Purpose:** a payment attempt did not complete — the payer's card or bank payment was declined on Stripe's hosted page, or a subscription's automatic charge failed and the client is being told. The wording states what happened, what did **not** happen, and the next action, in that order.
- **Used in:** billing flow return state (declined attempt); failed-charge email and the invoice's page state (automatic charging, decision register R1-08).
- **Structure:** (1) what happened, in plain words, with no processor codes; (2) what has not happened — no money taken, the invoice unchanged; (3) the next action, as a button or a named contact; (4) the billing contact.
- **Default wording (declined attempt):**
  - Heading: `Your payment did not go through`
  - Body: `No payment was taken. Invoice {{invoice_number}} for {{amount_due}} is still unpaid. You can try again, or pay with a different card or bank account on the secure payment page.`
  - Contact line: `Questions about this invoice: {{billing_email}}` (the billing alias, R1-11; the exact address is set at site configuration, layer 3).
- **Variables:** `invoice_number`, `amount_due`, `billing_email` — all from the invoice record.
- **Tone:** corporate; the error discipline in STYLE-GUIDE §4 — no blame ("you entered" is banned), no downplaying, no apology inflation. One plain statement of fact.
- **Product examples:** the shape follows SPILL's error registry (audit §2.2): what happened → whether anything was done → what to do. `errors.mail.preview_changed` — "These emails changed after you looked at them, so nothing was sent. Look at them again, then send."
- **Alternatives:** the automatic-charge variant (email) keeps the same structure; slot 3 names the action the client takes in their billing contact route, and slot 2 states that the subscription's state is unchanged. No variant may add a retry, grace-period, or service-consequence claim — see Common mistakes.
- **Accessibility:** this state is reached by navigation, so it is static content headed by the outcome; where a failed attempt is reported inline (a future in-flow variant), it is announced assertively and the retry control is labelled with the invoice number (V6).
- **Common mistakes:** showing Stripe's decline code or reason string (technical detail the payer cannot act on, and a disclosure risk — SENSITIVE.md); "Don't worry, we'll try again" — a promise about retry behaviour that **has not been decided** (the failed-payment and pause sequence is decision register R2-04, still open; until it is decided, this pattern makes no retry, grace-period, or service-consequence claim of any kind, and any variant that needs one cannot ship); implying service stops today; charging language ("your card was rejected") that assigns fault.
- **Do not use when:** the failure is ours or Stripe's availability (use `service.interruption` — the payer must not be told their payment failed when no payment was attempted); the payment may in fact have completed (use `pay.status-unknown`).
- **Review class:** O.
- **Editable layer:** layer 1 default; layer 3 sets the billing contact only.
- **Approval:** approved as a pattern default, 3 December 2026 (DEC-L12 — approving this pattern approves its silence on retries until R2-04 is decided).
