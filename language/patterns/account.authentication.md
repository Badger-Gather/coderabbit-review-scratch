# Pattern `account.authentication` — Authentication instructions

- **Purpose:** a person needs to sign in, possibly for the first time. The instructions name the one route the product actually uses, in the order the person will do it.
- **Used in:** sign-in pages, invitation follow-ups, help articles about access.
- **Structure:** (1) the route, named (the identity provider and the email domain it must be); (2) the steps, one per line, verb-first; (3) the named route for a person who cannot sign in.
- **Default wording (Connect model):**
  - Heading: `Sign in with Google`
  - Body: `Use your {{email_domain}} email. Choose Continue, then choose your account. If you cannot sign in, contact {{support_contact}}.`
- **Variables:** `email_domain` (layer 3 fact, e.g. `@wisc.edu`), `support_contact` (the named support route, layer 3).
- **Tone:** per product. Password rules, where a product has them, are stated on the surface that uses them and nowhere else — the audit found Connect at 8 characters and SPILL Admin at 15 in one member's path with nothing saying they are different accounts (§3.5); kit wording must name the account a rule belongs to ("Your Connect password…", "Your SPILL Admin password…").
- **Product examples:** Connect's decided model — Google is the normal door; the Connect password is a quiet fallback for recovery only; new members sign in with Google from their first sign-in (standing record). SPILL's set-password line is the owner's: "Use at least 15 characters. A memorable phrase works well."
- **Alternatives:** a passkey variant where the product offers one: the route line names the passkey prompt as the step the person will see. Variants are selected by what the product actually does — never list routes the product does not have.
- **Accessibility:** steps are a real list; the sign-in control's label is the route ("Sign in with Google"), not "Continue" alone where more than one route exists; instructions never depend on the button's position or colour.
- **Common mistakes:** instructions for a route the product does not offer (a V4 falsehood and the most common help-desk generator in this category); "Enter your credentials" (jargon, and wrong for a Google route); recovery instructions that name no contact.
- **Do not use when:** the person is already signed in but lacks a role (use `access.permission-restriction`); the session expired mid-work (use `access.session-expired` — the work fact is the point there).
- **Review class:** O (it describes a security control; the kit's boundary applies — wording never changes how authentication works).
- **Editable layer:** layer 1 structure; layer 3 supplies domain and contact facts. The route itself is configuration, not copy.
- **Approval:** approved with the language system, 3 December 2026.
