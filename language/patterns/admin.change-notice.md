# Pattern `admin.change-notice` — Administrative change

- **Purpose:** an administrator's change affects other people's view or work — a setting changed, a role granted or removed, a published update. The people affected are told what changed, when, and what (if anything) they must do.
- **Used in:** in-product notices and administrative emails; audit-adjacent announcements.
- **Structure:** (1) what changed, in the first line (V5); (2) when it takes effect; (3) the action required of the reader, or the explicit statement that none is; (4) who made the change, where the role requires it.
- **Default wording:**
  - Heading: `{{change_summary}}`
  - Body: `This takes effect {{effective_when}}. {{reader_action}}`
  - No action variant: `No action is required from you.` — the exact standing phrase, used verbatim wherever nothing is needed (standing rule, 13 Nov 2026).
- **Variables:** `change_summary` (one line, verb-first where the change is an action), `effective_when` (a date/time fact or "now"), `reader_action` (one sentence naming the action and where it is done — V2).
- **Tone:** per product; Connect follows N1 — the changed setting or screen is named by its exact on-screen name.
- **Product examples:** SPILL's settings descriptions are the model for the change's own wording: each setting's one-sentence description states its whole rule ("Paused sends nothing; Test sends only to designated test recipients; Live sends to everyone."), so a change notice can quote the setting's description instead of paraphrasing it (audit §2.5).
- **Alternatives:** the email variant adds the why-you-received-this line from `../EMAIL.md` §2. The in-product variant omits it (the reader's presence explains it).
- **Accessibility:** in-product notices are static content in the place the change affects, not only a dismissible banner; email follows `../EMAIL.md`.
- **Common mistakes:** announcing a change in the vocabulary of the person who made it (internal names, migration numbers); "We have made some updates" (names nothing); burying a required action after background; a change notice for a change that has not happened yet, worded as done (V4).
- **Do not use when:** the change is a policy or legal change (use `policy.update` — approval and versioning govern); the change is a wording-only edit at the same tier (no notice — notice is rationed to changes that alter what people see or must do).
- **Review class:** O (it states what the organisation did).
- **Editable layer:** layer 1 structure; the changing surface supplies the facts.
- **Approval:** approved with the language system, 3 December 2026.
