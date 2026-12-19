# Pattern `account.invitation` — Account invitation

- **Purpose:** a person is invited to create or join an account. The invitation states who invited them, to what, what accepting does, and when the invitation stops working.
- **Used in:** invitation email; the accept-invitation page.
- **Structure:** (1) the inviter and the destination, in the first line (V5); (2) what the account is for, in one line; (3) the accept action; (4) the expiry fact and the ignore line.
- **Default wording:**
  - Subject: `{{inviter_name}} invited you to {{product_name}}`
  - Body opening: `{{inviter_name}} invited you to join {{organization_name}} on {{product_name}}. Accept the invitation to set up your account. This invitation expires on {{expiry_date}}. If you were not expecting it, you can ignore this email — no account is created until you accept.`
- **Variables:** `inviter_name` (the person's name, from the record), `product_name` (registry cluster 5), `organization_name` (layer 3 fact), `expiry_date` (written out, system-supplied).
- **Tone:** per product; Connect invitations follow N1/N2 — the destination is named exactly as the member will see it.
- **Product examples:** the ignore line follows SPILL's intake-confirmation model: "If you didn't send a SPILL, reply to this email and a coordinator will look into it." (audit §5.4) — every unsolicited account email states what happens if it was not meant for the reader.
- **Alternatives:** a reminder variant may be sent once, with the subject prefix "Reminder: " and the same body facts; a second reminder is a product decision, not a copy variant.
- **Accessibility:** email rules from `../EMAIL.md`; the accept control's text names the destination ("Accept the invitation to {{product_name}}"), never a bare link.
- **Common mistakes:** "You've been invited!" with the inviter buried or absent; no expiry stated (an invitation that silently dies produces a support contact); creating the account before acceptance and saying so nowhere; marketing copy in a security-relevant email.
- **Do not use when:** accounts are created by an administrator without an invitation step (the person gets `account.authentication` instructions instead); the invitation is for a role change on an existing account (state the role change — a different fact, Class O wording written for it).
- **Review class:** O (it describes an account relationship).
- **Editable layer:** layer 1 structure; layer 3 supplies the organisation and product facts.
- **Approval:** approved with the language system, 3 December 2026.
