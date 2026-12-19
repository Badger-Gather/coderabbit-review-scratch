# Pattern `form.submit-failed` — Failed form submission

- **Purpose:** a submission attempt failed at the system level (not a validation problem). The wording states what happened, that the entry is preserved or exactly how it is not, and the next action.
- **Used in:** form flows, file uploads, any submit action with a server round-trip.
- **Structure:** (1) what happened, in plain words; (2) the preservation fact; (3) the next action — retry in place, or the named alternative route.
- **Default wording:**
  - Heading: `Your {{form_name}} was not sent`
  - Body: `Your answers are still on this page. Try again. If it fails again, {{fallback}}.`
- **Variables:** `form_name`, `fallback` (the alternative route as a fact: a named email address or a named person — never "contact support").
- **Tone:** per product; SPILL's error register is the model register (sentence case, outcome first — TERMINOLOGY note E-1).
- **Product examples:** SPILL — "These emails changed after you looked at them, so nothing was sent. Look at them again, then send." Connect — "Unable to Confirm the Saved Contacts. Your answers remain in this tab until you reload." (Both audit §2.2; the kit register is SPILL's sentence case, the facts are the same shape.)
- **Alternatives:** where the entry is *not* preserved (a session expired mid-form), slot 2 must say so plainly and slot 3 becomes the restart route — see `access.session-expired`. A variant that hides the loss is not an alternative; it is a defect.
- **Accessibility:** announced assertively; focus moves to the heading; the retry control keeps the form's name ("Send {{form_name}} again" is wrong — the label is the registry verb + object, e.g. "Submit application").
- **Common mistakes:** "Something went wrong" with no preservation fact; blaming the connection ("check your internet"); silently clearing the form; a retry that duplicates the submission without saying so.
- **Do not use when:** the failure is a field problem (use the validation patterns — the fix is at the field, not the form); the service is down for everyone (use `service.interruption`).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layer 3 supplies `form_name` and `fallback`.
- **Approval:** approved with the language system, 3 December 2026.
