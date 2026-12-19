# Pattern `pay.already-paid` — Already-paid notice

- **Purpose:** the lookup found the invoice and it is already paid. The payer is stopped before any payment control appears — an already-paid invoice never presents a Pay button.
- **Used in:** billing flow step 2 (verification), replacing the payment step.
- **Structure:** (1) the state; (2) the payment facts from the record; (3) what to do if the payer believes this is wrong — the named contact.
- **Default wording:**
  - Heading: `Invoice {{invoice_number}} is already paid`
  - Body: `{{amount_paid}} was paid on {{payment_date}}. No further payment is due. If you have a question about this invoice, contact {{billing_contact}}.`
- **Variables:** `invoice_number`, `amount_paid`, `payment_date` (all from the record), `billing_contact` (layer 3).
- **Tone:** corporate; a fact and a route, nothing else.
- **Product examples:** none yet — first consumer is the corporate site. The stop-before-payment behaviour is the Stage 1 architecture's improvement on the UW–Madison model (§1.3 of the proposal's local sources).
- **Alternatives:** none.
- **Accessibility:** static content; heading carries the state; no disabled payment control is shown (a disabled Pay button would imply payment is possible).
- **Common mistakes:** showing the payment form anyway "for reference"; omitting the paid date, which is the fact the payer most needs to reconcile their records; "You already paid this!" (blame-adjacent, V8 exclamation).
- **Do not use when:** the invoice is part-paid — that is `pay.confirmation`'s balance variant, and a balance remains payable.
- **Review class:** O.
- **Editable layer:** layer 1 default; layer 3 sets the billing contact only.
- **Approval:** approved with the language system, 3 December 2026.
