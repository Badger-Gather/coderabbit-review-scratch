# Pattern `pay.lookup-failure` — Invoice lookup failure

- **Purpose:** the payer entered an invoice number and billing email and no payable invoice matched. The wording must never reveal which half of the key failed — the pair is the credential, and confirming one half halves an attacker's work.
- **Used in:** billing flow step 1 (invoice lookup), all failure causes: unknown number, wrong email, malformed number.
- **Structure:** (1) one failure line covering both fields; (2) the format reminder; (3) the route to help.
- **Default wording:**
  - Error: `We could not find an invoice with that number and email address. Check both and try again.`
  - Format line: `Invoice number (format: BG-YYYY-NNNN, for example BG-2026-0001)`
- **Variables:** none in the error itself — deliberately. The format line's example number is a fixed demonstration value, not the payer's entry.
- **Tone:** corporate; no blame, no hint about which field is wrong.
- **Product examples:** the format line is the corporate starter draft's own label, kept as the model in STYLE-GUIDE §4. The single-message-for-all-causes shape follows the products' field-error discipline (audit §2.2).
- **Alternatives:** none. A "number not recognised" variant is a security defect, not an alternative.
- **Accessibility:** the error is tied to the form, announced, and repeated in the form-level summary in the same words (STYLE-GUIDE §4); both fields are marked, because the message covers both — marking only one would disclose the other.
- **Common mistakes:** separate messages for unknown number vs wrong email (disclosure); echoing the entered email back as "not found" (disclosure plus a privacy leak); suggesting the payer ask the client to reissue (an internal process, not the payer's next step).
- **Do not use when:** the invoice was found but is already paid (use `pay.already-paid`); the invoice was found and is payable (the flow continues — no pattern).
- **Review class:** O (it is a security-relevant message).
- **Editable layer:** layer 1 only. Not overridable at layers 2–3.
- **Approval:** approved with the language system, 3 December 2026.
