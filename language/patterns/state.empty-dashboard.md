# Pattern `state.empty-dashboard` — Empty dashboard

- **Purpose:** a signed-in user reaches a dashboard or section that legitimately contains nothing yet. The wording distinguishes *nothing yet* from *something is wrong* and gives the one first action.
- **Used in:** dashboard shell and section components, at any tier.
- **Structure:** (1) the section's name (the heading is the name, not a message); (2) one line: what is empty and why, in the registry's noun for the thing; (3) the first action, as a button, where the user has permission to take it. Nothing else — no product tour, no feature list.
- **Default wording:**
  - Body: `No {{items}} yet.`
  - Action: `{{first_action}}` (a registry verb + object: `Add your first event`, `Create the first announcement`)
  - Where the emptiness is expected and temporary (an approvals queue at zero): `No {{items}} waiting. New {{items}} appear here when they are submitted.` — the second sentence is a fact about the workflow, not reassurance.
- **Variables:** `items` (registry plural for the section's noun), `first_action` (the section's configured primary action).
- **Tone:** written per product tone; the structure does not change. SPILL variant note: an empty case queue is a workload fact and follows S1/S3 — no warmth, no celebration ("All caught up!" is a named mistake).
- **Product examples:** Connect Events — "No Events Here Yet — Events show here as soon as a director publishes one." (names the cause and the next actor). SPILL Today — "Completed team activity appears here for seven days." Public schedule — "Peer support groups and craft nights show up here as soon as they are scheduled." (All quoted in the audit §1.2.)
- **Alternatives:** the approvals-queue variant above; a read-only variant for viewers without the action permission, which keeps slots 1–2 and drops the button (it must not promise an action the reader cannot take).
- **Accessibility:** static content; never a live region (an empty dashboard is not an event); the action button's accessible name is its visible label (V6).
- **Common mistakes:** narration ("Welcome to your dashboard! This is where you'll manage…") — a V3 failure and the exact helper-text creep removed across all three sites (decision R-01); "Oops, nothing here"; apologising for an empty state that is the correct state; showing this pattern while data is loading (loading is its own state in the component contract) or after a load failure (use `service.interruption` / the load-error wording, which must say the data could not be loaded — an empty state shown over a failure is a V4 falsehood).
- **Do not use when:** the user lacks permission to see the section's contents (use `access.permission-restriction`, which does not confirm what exists behind it); a search or filter produced the emptiness (use `search.no-results`, whose wording names the search and offers to clear it — a different cause and a different next action).
- **Review class:** F.
- **Editable layer:** layer 1 default; layers 2–3 supply `items` and `first_action` per section.
- **Approval:** approved as a pattern default, 3 December 2026 (DEC-L12).
