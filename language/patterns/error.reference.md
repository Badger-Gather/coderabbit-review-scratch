# Pattern `error.reference` — The two-part error reference

- **Purpose:** every error message carries a reference a person can quote and a maintainer can act on. The E-number names the *type* of error; the incident code finds *that one occurrence* in the logs. Adopted by Nicholas, 4 December 2026, for all sites including future ones. Full scheme and research: `~/workspace/ERROR-REFERENCE-ID-RESEARCH-2026-12-04.md`.
- **Used in:** every error surface — portal and page error boxes, sign-in errors, form-level failures, state pages. Appended by code as the last line of the error, after the message and its remedy action; never instead of them.
- **Structure:** (1) the label (an editable key, default "Reference:"); (2) the E-number; (3) a middle dot; (4) the incident code — present only when the error reached the server.
- **Default wording:**
  - Full form: `Reference: {{e_number}} · {{incident_code}}`
  - Client-only form: `Reference: {{e_number}}`
  - Worked examples: an unhandled server error → `Reference: E900 · K7Q2-9DX4`; a sign-in rate limit → `Reference: E501 · M3T8-2QZK`; a can't-be-done-as-asked refusal → `Reference: E410 · B6RD-4W8P`.
- **Variables:** `e_number` (from `../error-reference-registry.json` — the registry entry mapped to the error's machine code), `incident_code` (generated per occurrence: 8 Crockford Base32 characters, grouped 4–4, no I/L/O/U; characters 1–7 cryptographically random, character 8 a mod-37 check character; if the check value would need a special symbol the random part is redrawn, so every printed character is in the clean alphabet). Both variables are **data, substituted by code at render time** — never typed into copy, never translated, never part of the editable message string.
- **Tone:** none — the reference is furniture, not prose. It takes no adjectives and no apology.
- **Product examples:** SPILL's portal error box already renders the label from its editable key `portal.reference`, whose default wording carries the reference in its single id slot; the server sends the whole composite as that slot's value. The E-number layer and the check character are what this pattern adds.
- **Alternatives:** none for the shape. A site may localise the label through its own key; the two-part form itself does not vary.
- **Accessibility:** the reference is plain text in reading order at the end of the error, never conveyed by colour or position alone; it is part of the announced error text, not a separate live region.
- **Common mistakes:** printing an incident code for a client-only error (there is no log line — the reference would find nothing, and references that find nothing teach people they are decorative); encoding anything in the incident code (no date, no sequence, no person, no case — opaque by construction); letting an editor type or translate the ID; renumbering or reusing an E-number (the registry is append-only — a retired number is never recycled); giving an internal-only failure its own number (it folds into E900 — a number exists only where a person can see the error and act on it or quote it).
- **Do not use when:** the message is not an error — warnings, confirmations, and status text carry no reference. Scheduled-worker failures with no user present carry the same ID format in their logs but show no reference to anyone.
- **Review class:** F.
- **Editable layer:** layer 1 structure; the label is an editable key per surface; the ID itself is generated data at every layer.
- **Approval:** adopted by Nicholas, 4 December 2026 ("Apply this to all sites, including future ones").
