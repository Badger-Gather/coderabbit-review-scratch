# Pattern `policy.update` — Policy update

- **Purpose:** a policy or legal document has a new version. Affected people are told which document changed, what changed in plain words, when it takes effect, and what acceptance (if any) is required.
- **Used in:** policy-change email and in-product notice; the legal centre listing.
- **Structure:** (1) the document and the fact of change, first line; (2) a plain-language summary of what changed; (3) the effective date; (4) the acceptance fact — what the reader must do, or that nothing is required.
- **Default wording:**
  - Subject: `{{document_name}} changes on {{effective_date}}`
  - Body opening: `The {{document_name}} has a new version, effective {{effective_date}}. What changed: {{change_summary}}. {{acceptance_line}}`
  - `acceptance_line` (acceptance required): `You will be asked to agree to the new version the next time you sign in.`
  - `acceptance_line` (no acceptance): `No action is required from you.`
- **Variables:** `document_name` (the document's own title), `effective_date` (written out), `change_summary` (plain-language, Class O approved — a summary never replaces or contradicts the document, STYLE-GUIDE §3 rule 8), `acceptance_line` (composed line, not a raw value — the variant under Structure selected by whether the document requires acceptance is what renders).
- **Tone:** corporate for Badger Gather documents; the owning product's tone for product documents. Legal register is preserved in the document itself; this pattern governs only the notice about it.
- **Product examples:** Connect's legal-notice model is the governing behaviour: members are asked to accept a new version only when Nicholas explicitly says so; an ordinary save edits the current version in place (decision R-19). The notice exists only for a real new version.
- **Alternatives:** none for the acceptance line — the two variants are selected by the version's actual acceptance requirement, recorded with the version.
- **Accessibility:** email follows `../EMAIL.md`; the summary is text, the document is linked by its exact title (V6), and the effective date is never only in an attachment.
- **Common mistakes:** issuing a "new version" for an ordinary edit (R-19 — version language is a user-facing act); a summary that softens or extends the document's actual terms (a Class L incident, not a style slip — `../SENSITIVE.md` H5); "We have updated our policies" with no document named; burying an acceptance requirement after the summary.
- **Do not use when:** the document changed without a version decision (fix the versioning first — the notice follows the version, never the other way round); the change is to crisis or referral language (that follows SPILL's own approval route, H1 — this pattern may carry the notice only after that route has approved the text itself).
- **Review class:** O for the notice; the document it announces is Class L.
- **Editable layer:** layer 1 structure; layer 5 owns the document. The notice is generated from the version record, not hand-written per change.
- **Approval:** approved with the language system, 3 December 2026.
