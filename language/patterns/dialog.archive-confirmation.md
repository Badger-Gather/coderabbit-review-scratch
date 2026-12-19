# Pattern `dialog.archive-confirmation` — Archive confirmation

- **Purpose:** a thing is about to leave active views while being retained. The wording's job is the distinction: gone from view, not gone — and where it can be found and restored.
- **Used in:** dialog component, before any Archive action (registry `verb.archive`).
- **Structure:** (1) heading — Archive + the object; (2) the retention line — where it goes and that it can be restored; (3) controls: Archive + object, and Cancel.
- **Default wording:**
  - Heading: `Archive {{object}}?`
  - Body: `It will no longer appear in {{active_place}}. It is kept in {{archive_place}} and can be restored.`
  - Controls: `Archive {{object}}` / `Cancel`
- **Variables:** `object`, `active_place` (the view it leaves, by its screen name), `archive_place` (where it is kept, by its screen name).
- **Tone:** per product; reassurance is not needed because the retention fact does the work (V3).
- **Product examples:** the house rule behind the pattern — archive, never delete — is the ecosystem's standing records rule; SPILL's withdraw wording is the model for stating the retained state: "Your application and its answers stay on record, marked withdrawn." (audit §1.2).
- **Alternatives:** where archiving also changes other people's access, one effects sentence is added after the retention line, as a fact ("Student Supporters will no longer see it in Today."). **[structure approved; the example sentence is invented]**
- **Accessibility:** a real dialog; focus lands on the Archive control (the action is reversible, so the safe-focus rule for destructive dialogs does not apply); Escape is Cancel.
- **Common mistakes:** wording an archive like a deletion ("This will remove…") — the reader over-estimates the loss and stops archiving, or under-estimates a real deletion elsewhere; omitting where the thing can be found; an Archive label on an action that deletes.
- **Do not use when:** the action deletes (use `dialog.deletion-warning`); archiving is instant and trivially reversible in place with a visible undo (no dialog — state the result with `form.save-confirmation`'s shape).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layers 2–3 supply the place names.
- **Approval:** approved with the language system, 3 December 2026.
