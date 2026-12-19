# Pattern `service.interruption` — Service interruption

- **Purpose:** something the reader is trying to use is not working, and the fault is on our side or a provider's. The wording states what is affected, what the reader's work state is, and what to do — and claims nothing about causes or restoration times that are not known.
- **Used in:** error pages, in-flow failure states, load failures, provider outages (including a Stripe-side failure in the billing flow).
- **Structure:** (1) what is not working, named; (2) the reader's work fact — saved, not saved, or not yet attempted; (3) the next step: retry, wait, or the named alternative route.
- **Default wording:**
  - Heading: `{{thing}} could not be loaded` / `{{thing}} is not available`
  - Body: `Your work on this page is saved. Try again. If it still does not load, {{fallback}}.`
- **Variables:** `thing` (the screen's or feature's own name), `fallback` (the named alternative route or contact).
- **Tone:** per product; SPILL system text follows S1 — a fact, not a tone.
- **Product examples:** SPILL's catch-all error is the honest floor: "Something went wrong on our side. Please try again." (audit §3.5) — this pattern exists so that a specific state gets a specific message instead of the catch-all.
- **Alternatives:** a provider variant names the provider only where naming it gives the reader a real action ("Payments are handled by Stripe, which is not responding. No payment was taken. Try again later.") — in the billing flow this pattern, not `pay.failed`, is correct when no payment was attempted.
- **Accessibility:** announced assertively in-flow; on a full page, the heading is the state; the retry control is labelled with the thing it retries.
- **Common mistakes:** an empty state shown over a load failure (a V4 falsehood — see `state.empty-dashboard`); "We are experiencing technical difficulties" (names nothing, promises nothing, helps no one); a restoration time that is a guess; blaming the reader's connection.
- **Do not use when:** the reader's own action failed validation (the form patterns); the interruption was announced in advance (use `service.maintenance`); the reader lacks permission (use `access.permission-restriction` — an interruption message on a restricted page leaks that the page exists and works for others).
- **Review class:** O (it states a fact about the service).
- **Editable layer:** layer 1 structure; layers 2–3 supply `thing` and `fallback`.
- **Approval:** approved with the language system, 3 December 2026.
