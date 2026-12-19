# Editorial style guide — Badger Gather

The shared standard for every word a Badger Gather website shows: interface text, help, email, and longer pages. Approved with the Content Design and Language System, 3 December 2026 (DEC-L1…L13).

**How this system is organised.** The voice rules below are the shared standard. Terminology lives in `TERMINOLOGY.md` — one home per word. Reusable messages live in `patterns/` — one home per message. Sensitive text is governed by `SENSITIVE.md`. Email has its own standard in `EMAIL.md`. Nothing in this guide restates a registry record or a pattern; it points at them.

**Priority order.** Where sources disagree, the order is: a site's own approved wording decisions (layer 3) beat product language (layer 2), which beats these kit defaults (layer 1), which beat any external style guide. Class L text (`SENSITIVE.md`) sits outside this order and is beaten by nothing.

---

## 1. The shared voice — eight testable rules

Each rule states the test a reviewer applies. A sentence that fails a test is rewritten, whatever it "sounds like".

**V1 — One idea per sentence, and short.** *Test:* interface and help sentences average ≤ 20 words; no sentence over 40 outside legal text. A sentence containing "and" joining two instructions is two sentences.

**V2 — Name the actor and the place.** *Test:* every instruction or statement of fact identifies who acts and where ("Contact the Membership Coordinator", "Update them there"). A sentence whose actor cannot be identified fails. The agentless passive in instructions ("it is recommended that…") fails.

**V3 — State the action, the consequence, or the fact — nothing else.** *Test:* delete any sentence that narrates what the reader can already see, reassures without a fact, or explains the interface to itself. Text exists only where a person cannot act correctly without it. "Your changes have been saved successfully" fails V3 twice (narration + empty intensifier); "Saved." or the state itself shown in the interface passes. This is the helper-text rule: of 419 SPILL helper texts audited on 22 November 2026, 108 were removed and 80 shortened under it (decision R-01).

**V3 qualifier — the helper test (SPILL's correction, carried verbatim in substance).** V3 is not a blanket licence to delete helper text. SPILL's later, site-specific `WORDING-RULES.md` (at `main`) corrects the reading of the same 22 November audit, and its test governs how V3 is applied on every site: **keep helpers that explain a useful task, state, condition, or consequence. Remove generic introductions, repeated context, reassurance, and explanations of obvious controls. Do not choose the shortest version automatically** — useful syntax examples and compact accepted-value/default references can stay. A helper that passes that test stays even though it describes something on the screen, and shortening a helper is a judgment made sentence by sentence, never the automatic outcome of this rule. A pass that deletes helpers by category, or picks the shortest version by default, fails V3 as qualified.

**V4 — Confirm only what happened.** *Test:* a confirmation may be shown only for an action the system has verified succeeded, and it names the thing acted on. "Done!" with no object fails. A status names the system's real state: queued is not sent; opening setup is not completing it; unknown is not failed.

**V5 — The first line carries the point.** *Test:* status messages, emails, and page sections state their outcome or purpose in the first sentence; detail follows. A reader who reads only first lines must still know everything they must do.

**V6 — Buttons and links say what they do.** *Test:* a button's label is the verb of the system action it performs, from the registry's verb table (`TERMINOLOGY.md`, cluster 2), plus the object where the verb alone is ambiguous ("Pay invoice BG-2026-0001", not "Continue"). Link text describes its destination out of context. "Submit" as a generic button, "OK", and "Click here" fail by definition. A wizard's entry button reads "Start Wizard: ‹name›" (decision R-05).

**V7 — Plain words, spelled-out limits.** *Test:* the everyday word where one exists (the registry's `avoid` field is the enforceable form); every limit, format, deadline, and amount is stated in words or figures, never implied ("Maximum 2,000 characters.", "Format: YYYY-MM-DD."). Dates are written out ("due 14 February 2027"); times name the timezone label the product uses ("Central time", decision R-04).

**V8 — No decoration.** *Test:* no exclamation marks in interface text; no marketing intensifiers (seamless, powerful, effortless, world-class); no filler phrases ("please note", "in order to", "at this time"); sentence case for headings, labels, and buttons (DEC-L2). Enthusiasm, where a product's tone allows it, is carried by word choice, never by punctuation.

**Spelling.** en-US throughout (DEC-L6): organization, not organisation. The Vale house style (`checks/vale/`) carries the variant pairs.

**Contractions (DEC-L7).** Permitted in Public and SPILL reader-facing warmth. Avoided in corporate billing and legal text. Negative contractions are spelled out ("do not") in warnings, payment, and safety text at any tone, because a misread negative reverses the instruction.

**Modal verbs.** "Must" states a legal or system requirement. "Need" states a process requirement. "Can" states an ability or an option. "May" states a permission. Do not use "may" for ability or "can" for a requirement.

---

## 2. Tone — four deltas on the shared voice

The eight rules do not change. What changes is the relationship with the reader. A sentence can pass all eight rules and still be wrong for a product; the deltas below are the difference, each with its test.

### 2.1 Corporate — Badger Gather website and billing surfaces

*Relationship:* a vendor an institution is deciding whether to trust with money and infrastructure.

- **C1 — The company is the actor, named.** Billing, policy, and legal-adjacent text says "Badger Gather" or "Badger Gather LLC" (footer, contracts, invoices), not "we". "We" is permitted in About-page narrative only.
- **C2 — No claim without its boundary in the same sentence.** Capability and scope statements carry their limit with them. **Do:** "Badger Gather LLC develops and provides software and technical infrastructure. It does not provide therapy, diagnosis, treatment or emergency services." **Don't:** "Badger Gather provides a complete, secure platform for all your organization's needs." (Unbounded claim, security overclaim — see `SENSITIVE.md` H2.)
- **C3 — Money text states facts only from decided terms.** Prices, fees, and refund behaviour appear only as decided. Today no figures are published anywhere; the single approved public pricing sentence is "Pricing is confirmed in a written quote and invoice" (DEC-L13). **Do:** "If the organisation name, product or period do not match your invoice, do not pay. Email us first." *(Draft wording; "organisation" is corrected to "organization" wherever this line is used — DEC-L6.)* **Don't:** "Don't worry — paying is quick and easy!" (Reassurance, contraction in a warning, two V8 failures.)

### 2.2 Connect — member intranet and administration

*Relationship:* a colleague's office system; the reader is doing organisational work and wants the state of things.

- **N1 — Labels are the system's names, exactly.** Help text, emails, and confirmations refer to screens and controls by their exact on-screen names; a renamed control is a documentation defect (the `doc-references` check hunts it). Statuses use the system's own status words, never synonyms. Two controls on one screen must not carry near-identical names for different jobs (decision R-06: "Saved template" vs "Save as a Template").
- **N2 — State where a thing lives and where it is changed.** Connect is the roster authority for the ecosystem, and its wording says so at the point of use. **Do:** "Name, pronouns, and addresses sync from Badger Supports Connect. Update them there." **Don't:** "Your information is kept up to date automatically." (Agentless, placeless, and promises an automation the reader cannot verify — V2 and V4 failures.)

### 2.3 Public — public-facing organisation websites

*Relationship:* a visitor — often a student in a difficult week — who owes the site nothing and may leave at any line.

- **P1 — The reader's words, not the organisation's.** Headings and calls to action use the vocabulary visitors arrive with; programme names are written as students say them. **Do:** "Write Your SPILL" — verb-first, the programme's own name, no explanation needed. **Don't:** "Submit a Written Peer-Support Request" — accurate, and unusable as a front door.
- **P2 — Warmth is allowed; length is not.** Public may be welcoming in word choice (contractions permitted, direct address encouraged), but V1 and V3 apply at full strength: the rejected failure mode for public pages is the warm wall of text. Every section must still earn its place under §3.

### 2.4 SPILL — peer-support platform

*Relationship:* a student seeking support, and the trained students and coordinators who answer. The most sensitive surface we operate.

- **S1 — The owner's rewrite standard applies verbatim.** Short, direct, factual sentences; the action, consequence, or fact; actor and place named; limits and formats plain. **Do:** "Maximum 2,000 characters." / "Format: YYYY-MM-DD." **Don't:** "Feel free to share as much as you'd like — there's plenty of room for your story!" (Reassurance, no limit stated, warmth doing the work a fact should do.)
- **S2 — Non-clinical, always.** SPILL provides non-clinical written peer support; supporters are Student Supporters, never therapists, counselors, or clinicians; the service is never described as therapy, treatment, monitoring, or an emergency service. This delta outranks every style rule: no editor, agent, or style pass may soften, vary, or "improve" the approved safety, crisis, and referral wording (`SENSITIVE.md`, Class L, rule H1).
- **S3 — Warmth lives in the programme's own voice, not in system messages.** SPILL's student-facing programme pages may be warm (P2 applies); its system text — statuses, limits, confirmations, errors — follows S1 without exception, because a person reading a status about their own submission needs a fact, not a tone.

---

## 3. Longer-content standards

These rules exist because of a specific failure: a corporate homepage that read as a document — long uninterrupted text, a large comparison table doing the homepage's work, contractual explanation on a marketing page. Each rule names the failure it prevents.

1. **One job per page, one job per section.** Every section must answer: what does the reader understand or do after this section that they could not before? A section without an answer is deleted, not shortened. *(Prevents: sections repeated down the page to fill a layout.)*
2. **Length budgets.** Homepage section body copy: ≤ 40 words before a visual, a component, or a link carries the rest. Product page introduction: ≤ 2 short paragraphs. Any explanation longer than ~150 words gets its own page, with the summary and link where the reader was. These are review numbers, not gates — a budget enforced by a linter produces chopped prose; the visual self-review checks budgets by eye.
3. **Answer first, detail elsewhere (progressive disclosure).** Page order is: the answer or offer, then how it works, then detail. Contractual, procedural, and pricing detail lives on its dedicated page (legal centre, plans page, the invoice itself), linked, never reproduced. *(Prevents: the comparison table and terms explanation dominating the homepage; also keeps one home per fact, so the website, the contract, and Stripe cannot silently diverge in three copies of the same paragraph.)*
4. **Show before telling.** Where a screenshot, the product itself, or a component can carry the information, prose shrinks to a caption and a link. A paragraph describing an interface the visitor could be shown is a defect. *(Prevents: text-heavy pages with no product presence.)*
5. **The document test.** If a page reads correctly when printed as a document — continuous prose, sections that follow each other like chapters — it is a document, not a webpage, and it goes back. Webpages are assembled from headed, self-contained sections a scanning reader can enter at any point.
6. **Headings are the outline.** A page's headings, read alone, must tell the page's whole story in order. If they cannot, the structure is wrong before any sentence is.
7. **No repetition across a page or a site.** A fact stated once, in its home (the layering in `SENSITIVE.md` §3 gives it a literal home); other pages link. Repeated copy is how sites contradict themselves after one copy is edited.
8. **Reading level is a review item, not a score.** The plain-language rules apply; readability formulas are never a gate. Legal text is exempt from length budgets and keeps its own register — plain-language summaries may accompany it but never replace or contradict it.

---

## 4. Interface writing standards (summary)

The full standards live where the work happens: each component's README carries a Content section naming the labels and messages it owns and the pattern each message comes from; `patterns/` holds the reusable messages; `TERMINOLOGY.md` holds the words.

- **Navigation:** labels are the destination's name in the reader's vocabulary, from the registry; no creative synonyms for conventional destinations (Home, Settings, Help); the same destination has the same label everywhere (WCAG 3.2.4).
- **Headings:** state the page's or section's content or the reader's task; sentence case; no decorative headings; no heading that repeats the navigation label and adds nothing.
- **Forms:** every field has a visible label — placeholder text is never the label. Format and limits sit in the label or directly under it, in V7 form ("Invoice number (format: BG-YYYY-NNNN, for example BG-2026-0001)"). Why a field is asked is stated only where the reason is not apparent. Placeholders (`{{variables}}`) in templates are information for the editor, never a save gate: removing one must never block a save (decision R-08).
- **Validation:** the message names the field, the expected form, and preserves the user's entry; it appears at the field, is tied to it (`aria-invalid`, `aria-describedby`), and is announced. A form-level summary repeats the same words and links to each field ("There is 1 problem." / "There are {n} problems." — decision R-16).
- **Errors:** what happened, what the user can do, whether their work is preserved — and the remedy is offered in the message where one exists. No internal identifiers, no stack language, no blame. One error register across the kit: sentence-case outcome statements (the SPILL register), chosen deliberately over Connect's headline-case labels — see `TERMINOLOGY.md` note E-1. Every error also carries the two-part reference (pattern `error.reference`): an E-number naming the type from the append-only registry (`error-reference-registry.json`) plus, for an error that reached the server, an incident code that finds that one occurrence in the logs. **Carve-out (Nicholas, 4 December 2026):** the reference is the one identifier an error carries — it is an opaque support ID, generated data joined to the message by code at render time; it is not an internal identifier, encodes nothing about the person or the system, and is never editable text. The "Reference:" label is an editable key; the ID itself is not. Client-only errors show the E-number alone — there is no log entry for an incident code to find.
- **Warnings and destructive actions:** the consequence is stated before the control; reversible and permanent are distinguished in words (Archive vs Delete, registry cluster 2); stronger language is rationed to actual risk.
- **Status words:** a status names the system's real state from a fixed per-workflow list in the registry; a status may never be chosen for how it sounds, and a label must cover everything it holds (decision R-12).
- **Empty states:** name the cause and the next actor; an empty state is not a load failure is not a permission restriction — three different patterns (`patterns/`).
- **Help documentation:** names controls by their exact on-screen names; a help article that names a removed control is a defect, not a style issue.
- **Testing notices:** name the environment from the registry's environment vocabulary, state whether records are real, whether actions affect production, and how to leave (`patterns/notice.testing-environment.md`).

---

## 5. Content accessibility guidance

Writing is part of accessibility; two items below are WCAG conformance criteria, not preferences.

- **Plain language.** Short clear sentences (§1, V1/V7); acronyms expanded on first use on a page; abbreviations avoided where a plain word exists.
- **Descriptive link text.** Link text describes its target and makes sense out of context (WCAG 2.4.4). "Click here", "Read more" with no object, and a bare URL as link text all fail.
- **Accessible form labels.** Every field has a visible, programmatic label; instructions never live only in placeholder text.
- **Meaningful heading structure.** Headings convey the page's structure in order (§3 rule 6); a screen-reader user navigates by them.
- **Accessible names for controls.** A control's accessible name is its visible label (V6). Icon-only controls carry a text label that names the same action.
- **Instructions that do not depend on one sense.** Never refer to colour, position, or shape alone ("use the red button", "in the box on the right"). Name the control.
- **Alternative text.** Images that carry information get a text alternative that carries the same information; decorative images get an empty alternative. A screenshot's alternative names what the screenshot proves, not "screenshot".
- **Accessible error descriptions.** Errors are text, tied to their field, and announced; never conveyed by colour alone (§4, Validation).
- **Consistent identification.** The same thing has the same name everywhere (WCAG 3.2.4) — this is what the terminology registry enforces, and why terminology consistency is an accessibility requirement, not tidiness.
- **Reading scores are not the measure.** Legal documents, administrative documentation, and student-facing instructions legitimately require different complexity. No readability formula is a gate in this system.

---

## 6. Sources

The research behind this guide, with verdicts, is in the approved proposal (`~/workspace/badger-gather/kit-discovery/LANGUAGE-SYSTEM-PROPOSAL.md` §1): Microsoft Writing Style Guide (adapt), Google developer documentation style guide (adapt), GOV.UK content design (adopt the core), USWDS (adapt), IBM Carbon content guidelines (adapt), Shopify Polaris content guidelines (adopt the pattern), W3C WAI writing for web accessibility (adopt), Federal Plain Language Guidelines (adopt). The voice rules are Nicholas's recorded rulings first — the 22 November 2026 SPILL rewrite standard above all — with those sources as convergent support.
