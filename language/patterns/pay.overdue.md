# Pattern `pay.overdue` — Overdue invoice

- **Purpose:** an issued invoice is past its due date and unpaid. The client is told the fact, the amount, and how to pay — and nothing that has not been decided about consequences.
- **Used in:** overdue reminder email; the invoice's page state for a signed-in billing contact.
- **Structure:** (1) the fact and the due date, in the first line (V5); (2) amount and invoice number; (3) the payment route; (4) the billing contact for questions or disputes.
- **Default wording:**
  - Subject: `Invoice {{invoice_number}} for {{amount_due}} was due on {{due_date}}`
  - Body opening: `Invoice {{invoice_number}} for {{amount_due}} was due on {{due_date}} and is unpaid. Pay it on the secure payment page: {{payment_link}}. Questions about this invoice: {{billing_contact}}.`
- **Variables:** `invoice_number`, `amount_due`, `due_date` (written out), `payment_link` (the hosted payment page for this invoice), `billing_contact` (layer 3). Quoted-example variables: `assignment_id`, `response_due_local_short` appear only inside the SPILL product example under Product examples — they are SPILL's own template variables, recorded here so the quotation is complete, and are not variables of this pattern.
- **Tone:** corporate; a reminder is a statement of account, not a warning. No escalation language exists in this pattern.
- **Product examples:** the subject shape follows SPILL's functional, ID-bearing email subjects ("Reminder: response for {{assignment_id}} due {{response_due_local_short}}", audit §5.1) — the identifier and the date in the subject, nothing else.
- **Alternatives:** none approved. A second-reminder variant may differ only in the subject's factual prefix ("Second reminder: …") and only if the sending system tracks reminder count as a fact.
- **Accessibility:** email — the first line carries the whole message (V5); the payment link's text names the invoice (V6), never a bare URL or "click here".
- **Common mistakes:** late-fee or service-consequence claims (late fees and pause-for-nonpayment are undecided register items — R2 series; until decided, this pattern claims neither); "Final notice" on a first reminder (a V4 falsehood); guilt or urgency decoration ("Act now!").
- **Do not use when:** the invoice is in dispute or was issued in error — that is a human email from the billing contact, not a pattern; the invoice is paid (check the record first — an overdue notice for a paid invoice is the worst billing error this system can send).
- **Review class:** O.
- **Editable layer:** layer 1 default; layer 3 sets the billing contact only.
- **Approval:** approved with the language system, 3 December 2026.
