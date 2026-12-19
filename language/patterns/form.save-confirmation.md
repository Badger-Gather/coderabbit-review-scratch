# Pattern `form.save-confirmation` — Save confirmation

- **Purpose:** settings or editor changes took effect. The confirmation names what changed and, where save and publish differ, which of the two happened — the distinction the audit found loose across all three products (§3.4).
- **Used in:** settings screens, editors, Tier 2 edit layer.
- **Structure:** (1) the thing saved, named; (2) its effect — in effect now, or saved to a named state that is not yet live.
- **Default wording:**
  - In effect now: `{{thing}} saved.`
  - Autosave state line: `Saved {{time}}.` (the time is the fact; no sentence is needed)
  - Saved but not live: `Saved to the draft. Publish it from {{publish_place}} when you're ready.`
- **Variables:** `thing` (the setting's or section's own label, rendered), `time` (system-supplied), `publish_place` (the exact screen name where publishing happens).
- **Tone:** per product. The not-live variant is SPILL's own line, kept verbatim as the model: "Saved to the draft. Publish it from Website & Email when you're ready." (audit §1.2 — it names the state instead of blurring it into "saved").
- **Product examples:** SPILL's match step draws the line this pattern exists to hold: "Offers saved but not sent. Nothing goes out until you press…" (audit §3.4).
- **Alternatives:** the three variants above are selected by the system's real behaviour — never by which sounds better.
- **Accessibility:** a polite live region is correct here (this is an event, unlike an empty state); the confirmation must not be the only record — the changed state is visible in the interface itself.
- **Common mistakes:** "Saved successfully" (V3); "Your changes have been saved and are now live" on a system where saving is not publishing; confirming before the save is verified (V4); soft narration ("your okay is saved" — decision R-14).
- **Do not use when:** a form was submitted to a workflow (use `form.submit-success` — a different act with a next step owned by someone else); the save failed (use `form.submit-failed`'s preservation shape).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layers 2–3 supply `thing` and `publish_place`.
- **Approval:** approved with the language system, 3 December 2026.
