# Pattern `form.submit-success` — Successful form submission

- **Purpose:** a form was submitted and the system has recorded it. The wording confirms the specific thing received and states what happens next and who acts — the two facts a submitter actually needs.
- **Used in:** form flows (schema-form component), onboarding, interest registration.
- **Structure:** (1) what was received, named; (2) what happens next and who acts; (3) the route for questions or changes.
- **Default wording:**
  - Heading: `Your {{form_name}} is in`
  - Body: `{{next_step}} Questions: {{contact}}.`
- **Variables:** `form_name` (the form's registry name), `next_step` (one sentence, supplied per form: who acts next and by when, if a time is a fact), `contact` (the route the form's owner publishes).
- **Tone:** per product. SPILL's intake confirmation is the model: subject "We received your SPILL", body states what happens next and when, and "If you didn't send a SPILL, reply to this email and a coordinator will look into it." (audit §5.4).
- **Product examples:** Connect's onboarding success line is "Your form is in." (audit §3.4 — kept; the audit's criticism was the three verbs across one flow, not this line).
- **Alternatives:** the email variant carries the same three slots; the "if you didn't send this" line is mandatory in the email variant wherever the form is public.
- **Accessibility:** the confirmation is the page's heading (or the email's subject); focus moves to it on an in-page submission; it is never only a toast that can be missed.
- **Common mistakes:** "Submitted successfully!" (V3 + V4 — names nothing); promising a response time that is not a decided fact; ending at the confirmation with no next step, leaving the submitter to guess whether anyone will act.
- **Do not use when:** the submission is recorded but a later step can still fail visibly to the submitter (state the true intermediate state instead — V4); the form only saved settings (use `form.save-confirmation`).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layer 3 supplies `form_name`, `next_step`, `contact` per form.
- **Approval:** approved with the language system, 3 December 2026.
