# Pattern `form.unsaved-changes` — Unsaved changes

- **Purpose:** the user is about to leave a place where their changes are not yet in effect. The wording names what will be lost and offers the two true choices — nothing vaguer.
- **Used in:** editors and settings screens at Tier 2; any form with a separate save/publish action.
- **Structure:** (1) the fact — changes exist and are not in effect; (2) the consequence of leaving; (3) the controls: stay (the default focus), leave and discard.
- **Default wording:**
  - Heading: `You have unsaved changes`
  - Body: `If you leave now, the changes on this page will be lost.`
  - Controls: `Keep editing` / `Leave and discard changes`
- **Variables:** `section_name` (optional — where the editor can name the section, `{{section_name}}` replaces "this page"; from the section's own label, rendered, not typed. Where it cannot be named, the pattern runs with no variables).
- **Tone:** per product; factual, no urgency decoration.
- **Product examples:** Connect's collection editor guidance draws the distinction this pattern protects: "Close this pop-up to keep editing the list. Use Save to update the site." (audit §2.3 — the two things a press could mean, stated apart).
- **Alternatives:** where changes autosave, this pattern is not used at all — the interface states the saved state instead (`form.save-confirmation`). Where leaving *publishes* nothing but keeps a draft (SPILL's editor model), slot 2 names the draft state truthfully: "Your changes are saved to the draft. They are not published."
- **Accessibility:** a real dialog (dialog component): focus lands on Keep editing, Escape means Keep editing, and the discard control's label carries its consequence (V6).
- **Common mistakes:** "Are you sure?" (sure of what?); a discard button labelled "OK" or "Yes"; warning when nothing has changed (the dialog appears only when the state is real — V4); losing the changes anyway after the user chose to stay.
- **Do not use when:** the action is destructive rather than a departure (use `dialog.deletion-warning`); nothing is unsaved.
- **Review class:** F.
- **Editable layer:** layer 1 only.
- **Approval:** approved with the language system, 3 December 2026.
