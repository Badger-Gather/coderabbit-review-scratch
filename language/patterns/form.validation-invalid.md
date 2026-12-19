# Pattern `form.validation-invalid` — Invalid information

- **Purpose:** a field has content the system cannot accept. The message names the field, the expected form, and gives an example — the fix is inside the error.
- **Used in:** schema-form component; any validated field (dates, addresses, numbers, file types and sizes).
- **Structure:** (1) the field's label; (2) what is wrong, as the expected form; (3) an example of the expected form.
- **Default wording:** `{{field_label}} must be {{expected_form}}. Example: {{example}}.`
- **Variables:** `field_label` (from the form definition), `expected_form` (the rule in plain words: "a date", "an email address", "under 12 MB"), `example` (a valid value in the expected form — a demonstration value, never another person's data).
- **Tone:** per product; no blame at any tone ("you entered incorrectly" is banned).
- **Product examples:** SPILL — "That isn't a network address or range. Write one like 192.0.2.7 or 192.0.2.0/24." and "That photo is over the 12 MB limit. On a phone, share it at a smaller size, or screenshot it and use that." (audit §2.2 — the second adds the practical remedy for the common case).
- **Alternatives:** where the practical remedy differs by situation (the phone case above), the message may add one remedy sentence after the example. One remedy, the common one — not a list.
- **Accessibility:** tied to the field and announced, as `form.validation-required`; the user's entry is preserved exactly as typed so they can correct it, never cleared or silently reformatted.
- **Common mistakes:** "Invalid input" (names nothing); stating the rule in system terms ("must match regex"); an example that is itself invalid or that uses real data; validating on every keystroke before the user has finished.
- **Do not use when:** the field is empty (use `form.validation-required`); the value is well-formed but not permitted — a permission or eligibility fact, stated by its own message at the point of decision, not as a format error.
- **Review class:** F.
- **Editable layer:** layer 1 structure; the form definition supplies `expected_form` and `example` per field.
- **Approval:** approved with the language system, 3 December 2026.
