# Pattern `dialog.confirmation` — Confirmation dialog

- **Purpose:** a consequential but reversible (or routine) action needs one deliberate confirmation. The dialog states the action and its effect; the controls repeat the action's own words.
- **Used in:** dialog component, before actions whose effect is not obvious from the control that started them.
- **Structure:** (1) heading — the action as a question or statement naming its object; (2) one line — the effect, including anything that will change for other people; (3) controls: the action verb + object, and Cancel.
- **Default wording:**
  - Heading: `{{verb}} {{object}}?`
  - Body: `{{effect_line}}`
  - Controls: `{{verb}} {{object}}` / `Cancel`
- **Variables:** `verb` (registry cluster 2), `object` (the thing's own name or label), `effect_line` (one sentence, supplied per action — a fact, written where the action is defined, not in the dialog).
- **Tone:** per product; flat.
- **Product examples:** SPILL's case wizard gates a consequential advance on an attestation checkbox — "I reviewed this version for identifying details" — before **Clear for Student Supporters** (audit §1.2): where an action needs the person to attest, not just to confirm, the attestation is the control and this pattern's heading carries it.
- **Alternatives:** where the effect is fully obvious from the initiating control and the action is trivially reversible (undo exists), no dialog is used at all — confirmation is rationed so it keeps meaning (see Common mistakes).
- **Accessibility:** a real dialog: focus lands on Cancel (the safe control) for anything with a destructive edge, on the action control only for routine confirmations; Escape is Cancel; the dialog's accessible name is its heading.
- **Common mistakes:** "Are you sure?" (sure of what — the effect line is the dialog); a confirm control labelled "Yes" or "OK" (V6); confirming routine actions so often that readers confirm consequential ones by reflex; an effect line that describes the interface ("This will open…") instead of the consequence.
- **Do not use when:** the action is permanent (use `dialog.deletion-warning` — stronger pattern, stronger wording); the action archives (use `dialog.archive-confirmation`, which must say the thing is kept); nothing is actually decided by the confirmation (remove the dialog).
- **Review class:** F.
- **Editable layer:** layer 1 structure; the action's definition supplies `effect_line`.
- **Approval:** approved with the language system, 3 December 2026.
