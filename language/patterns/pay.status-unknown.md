# Pattern `pay.status-unknown` — Payment status unknown

- **Purpose:** a payment may or may not have completed and the system of record cannot yet say. The payer must never be left unsure, and never told to guess — above all, never told to pay again on a guess.
- **Used in:** billing flow return state when Stripe's record is not yet conclusive; the invoice page state.
- **Structure:** (1) the honest state; (2) the instruction not to pay again yet; (3) how the payer will know — the receipt route and the named contact.
- **Default wording:**
  - Heading: `We cannot confirm whether your payment completed`
  - Body: `Do not pay again yet. Check {{billing_email}} for a receipt, or contact {{billing_contact}}.`
- **Variables:** `billing_email` (the invoice's billing address), `billing_contact` (the billing alias or address, layer 3 configuration).
- **Tone:** corporate; plain statement of fact, no reassurance, no blame.
- **Product examples:** the pattern implements the ecosystem's truthfulness rule — "unknown is not failed" (WORDING-RULES.md, audit §1.2).
- **Alternatives:** none approved. A variant that names a checking interval may be added only when the interval is a system fact, not a hope.
- **Accessibility:** static content reached by navigation; the heading is the state; the do-not-pay instruction is text, never colour or icon alone.
- **Common mistakes:** defaulting to the confirmation or failure pattern because the page needs *some* state (both are V4 falsehoods here); "Something went wrong" (nothing is known to have gone wrong); a time promise ("check back in an hour") the system does not keep.
- **Do not use when:** the record is conclusive in either direction — use `pay.confirmation` or `pay.failed`.
- **Review class:** O.
- **Editable layer:** layer 1 default; layer 3 sets the billing contact only.
- **Approval:** approved with the language system, 3 December 2026.
