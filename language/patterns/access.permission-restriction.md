# Pattern `access.permission-restriction` — Permission restriction

- **Purpose:** a signed-in user reaches a place their role does not open. The wording says the place is restricted and who can change that — and confirms nothing about what is behind the restriction.
- **Used in:** admin sections, role-gated pages, records a role cannot see.
- **Structure:** (1) the restriction, stated as a fact about the place; (2) who holds the permission, as a named role; (3) nothing else.
- **Default wording:**
  - Heading: `You do not have access to {{place}}`
  - Body: `Access is held by {{role}}. Contact {{role}} if you need it.`
- **Variables:** `place` (the section's own name), `role` (the registry role name that holds the permission).
- **Tone:** per product; flat. A restriction is a fact, not an apology and not a tease.
- **Product examples:** the shape follows SPILL's limit error, which names the remedy and where it happens: "Two people are already SPILL Admins. One has to lose the SPILL Admin label on Connect before anyone else can be confirmed." (audit §2.2).
- **Alternatives:** for a record that may not exist (an ID in a URL), the heading is the not-found wording, identical whether the record exists or not — the restriction pattern is not used, because using it would confirm existence.
- **Accessibility:** static content; the heading carries the outcome; the sign-in route is not offered to a user who is already signed in.
- **Common mistakes:** listing what the restricted area contains; "Ask your administrator" with no named role (V2); offering a "Request access" control that sends nothing (V4); different wording for exists-but-restricted vs does-not-exist where the difference leaks information.
- **Do not use when:** the user is signed out (that is an authentication state — `account.authentication`); the area is empty for this user because nothing exists yet (use `state.empty-dashboard`'s read-only variant only where confirming emptiness is safe).
- **Review class:** F.
- **Editable layer:** layer 1 structure; layer 2–3 supply `place` and `role`.
- **Approval:** approved with the language system, 3 December 2026.
