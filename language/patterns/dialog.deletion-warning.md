# Pattern `dialog.deletion-warning` — Deletion warning

- **Purpose:** a permanent removal is about to happen. The wording states what will be deleted, that it cannot be undone, and what else is affected — before the control, in words, at full strength, because the risk justifies it.
- **Used in:** dialog component, before any action the registry defines as Delete (`verb.delete`).
- **Structure:** (1) heading — Delete + the object's name; (2) the permanence line; (3) the effects line — what else goes or changes; (4) controls: Delete + object, and Cancel.
- **Default wording:**
  - Heading: `Delete {{object}}?`
  - Body: `This cannot be undone. {{effects_line}}`
  - Controls: `Delete {{object}}` / `Cancel`
- **Variables:** `object` (the thing's own name), `effects_line` (the dependent effects as facts: what else is removed, who loses access, what records remain — supplied where the action is defined).
- **Tone:** per product; the strongest plain language in the system, used only here (severity is rationed — STYLE-GUIDE §4).
- **Product examples:** the consequence-first shape is a KEEP class in every wording audit: SPILL's withdraw line — "Your application and its answers stay on record, marked withdrawn, and the reviewers will see that you withdrew." (audit §1.2) states what survives as precisely as what changes; a deletion warning owes the same precision about what does not survive.
- **Alternatives:** none. Where Archive is the truth, this pattern is never softened into use — the archive pattern is used instead.
- **Accessibility:** a real dialog; focus lands on Cancel; the permanence line is text in the dialog body, never colour, icon, or the button's red alone; the delete control's accessible name includes the object.
- **Common mistakes:** "Are you sure you want to delete this item?" (no object, no effects, no permanence — three failures); typing-the-name rituals for routine deletions (friction rationed to genuinely catastrophic objects, and decided per action, not by this pattern); a Delete label on an action that archives.
- **Do not use when:** the action is reversible (use `dialog.archive-confirmation` or `dialog.confirmation`); the object is a draft or a copy whose loss is trivial (state the trivial fact plainly in `dialog.confirmation` instead).
- **Review class:** O (it guards permanent loss).
- **Editable layer:** layer 1 only. The permanence line is not overridable.
- **Approval:** approved with the language system, 3 December 2026.
