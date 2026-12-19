# Pattern `pay.renewal` — Subscription renewal

- **Purpose:** a client's subscription period is ending and the next period's terms take effect. The wording states what renews, when, and what (if anything) the client must do.
- **Used in:** renewal notice email; the client's billing page state.
- **Structure:** (1) what renews and on what date; (2) the plan facts — package, commitment, billing frequency, kept as separate facts (registry `money.subscription`); (3) the action required, or the explicit statement that none is; (4) how to change or cancel, with the decided cancellation effect stated (R1-04).
- **Default wording:**
  - Subject: `Your {{package_name}} subscription renews on {{renewal_date}}`
  - Body opening: `Your {{package_name}} subscription for {{product_name}} renews on {{renewal_date}}. {{billing_line}} To change or cancel before the renewal date, contact {{billing_contact}}. Cancellation takes effect at the end of the paid period.`
  - `billing_line` (automatic charging): `The amount in your renewal invoice will be charged automatically.`
  - `billing_line` (invoiced): `Your renewal invoice will be sent to {{billing_email}}.`
- **Variables:** `package_name` (Standard / Extended), `product_name` (registry cluster 5), `renewal_date` (written out), `billing_email`, `billing_contact` (layer 3), `billing_line` (composed line, not a raw value — the variant under Structure selected by the client's charging arrangement is what renders).
- **Tone:** corporate; renewal is a fact to state early (V5), not a sales event.
- **Product examples:** none yet — first consumer is the corporate billing system.
- **Alternatives:** the two `billing_line` variants above, selected by the client's charging arrangement (R1-08) — never by preference.
- **Accessibility:** email rules from `../EMAIL.md`: subject carries the date; the cancel route is a named contact with a stated effect, not a link farm.
- **Common mistakes:** merging commitment and billing frequency ("your annual payment renews") — they are separate axes (R1-01/R1-03); price-change language before any price-protection decision exists in the register; auto-renewal framed as a benefit ("Good news!"); omitting the cancel route.
- **Do not use when:** the client has already cancelled (no renewal will occur — sending this is a V4 falsehood); the renewal terms changed materially — that is a Class O communication written for the change, with this pattern supplying only its structure.
- **Review class:** O.
- **Editable layer:** layer 1 default; layer 3 sets the billing contact only.
- **Approval:** approved with the language system, 3 December 2026.
