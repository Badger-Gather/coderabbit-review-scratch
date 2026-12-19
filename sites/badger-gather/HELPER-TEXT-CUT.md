# Helper-text cut — 4 December 2026

Nicholas's direction: "Way too much helper text." Rule applied (his standing
rule, and the kit language system): text only where a person cannot act
correctly without it. Every paragraph-level text on the site's 14 pages was
audited. Removals delete the element from the page, from the editor's
embedded section copies (`editor.html`), and the key from
`content/content.json`. Decided wording and business facts are unchanged.

## Removed (9 keys, 16 page instances)

| Key | Page(s) | Text removed | Why |
|---|---|---|---|
| `gather-board-note` | Home | "three products, each running today ↓" | Pointer note duplicating the "The three products" heading directly below it. |
| `gather-how-lede` | Home | "Five steps. One of them is your decision." | Flourish under the "How it works" heading; the numbered list itself shows five steps. |
| `gather-how-1-body` | Home | "Tell us about your organization — a conversation, not a contract." | Reassurance; the third repetition of "a conversation, not a contract" (register page and CTA carried it too). The step title stands alone, as the other steps' facts carry theirs. |
| `gather-cta-body` | Home, Products, Connect, Public websites, SPILL, Plans, About | "Registering interest starts a conversation, not a contract. We reply with questions, then a written quote if there is a fit." | Reassurance paragraph repeated on seven pages; the same facts live on the register page, where the person acts on them. Title + button remain. |
| `gather-plans-lead-lede` | Plans | "Two packages, two ways to commit. Every figure is set in your written quote." | Summary line under the "Plans" heading; the panels and comparison table below state both facts, and the no-figures point is the pricing line's job. |
| `gather-faq-intro` | Plans | "Anything else, write to us from the contact page — a person replies." | Direction plus reassurance ("a person replies"); the Contact link is in the navigation on the same page. |
| `gather-contact-body` | Contact | "One mailbox answers everything; the role addresses below route to the same place." | Explains the address list; each address's own label ("— general", "— invoices and payment", …) already says what it is for. |
| `gather-legal-index-body` | Legal centre | "The documents that govern the service. Each states its version and whether it is in force." | Explains what each entry's meta line directly underneath already states. |
| `gather-products-intro-body` | Products | "Each product is set up for your organization — your structure, your wording, your branding — and maintained under the monthly fee. Officers run the content; we run the system." | Intro paragraph restating the homepage lede and the Plans facts; the heading and the three product entries carry the page. |

## Trimmed (2 keys)

| Key | Page | Change |
|---|---|---|
| `gather-register-intro` | Register interest | "Three short steps." removed — the wizard shows its own steps. The rest stands: the conversation-not-a-contract fact and the demonstration disclosure are both load-bearing on the page where the person acts. |
| `gather-register-review` | Register interest | Now only "On this demonstration site, finishing sends nothing." Removed "Check the two steps" (instruction the review screen itself performs) and the narration of what a live site would do. |

## Kept on purpose (load-bearing — do not cut in a later pass without a ruling)

- **Pay, amount from the invoice** — `gather-pay-body` (Home pay strip) and
  `gather-pay-page-lede` (Pay page): "the amount comes from the invoice
  itself" prevents a real error (typing an amount). Kept per the brief.
- **`gather-pay-page-invoice-hint`** — gives the invoice-number format
  (BG-2026-0001) the field requires; without it the person cannot know the
  expected form.
- **`gather-pay-page-demo`** — states the demonstration page performs no
  lookup and takes no payment; prevents a false expectation of a real charge.
- **`gather-pay-page-trust`** — card numbers never pass through this website
  (security fact), and an already-paid invoice stops the page (behaviour the
  person needs before they try to pay twice).
- **Demonstration-data captions** — every exhibit caption (product + what the
  screen shows + "Demonstration data.") names its screen; the disclosure
  keeps demo imagery from reading as a real client's data.
- **`gather-hero-note`** — "real screens — demonstration data": the same
  disclosure at the hero.
- **`gather-plans-pricing`** — the approved public pricing sentence
  (quote-first, no published figures); decided wording, kept exact.
- **`gather-plans-terms`** — the Flexible/Annual fact under the plans; a
  term of the offer, not an explanation.
- **Legal status lines** — every "Version 0.1 — placeholder text, not in
  force" meta line: the person must know these documents are not in force.
- **`gather-contact-doors`** — the contact page's only route to its two
  actions (register interest, pay an invoice); wayfinding, not narration.
- **`gather-terms-caption`** — the comparison table's caption; names what
  the table compares (accessibility).
- **404 lede** — states what happened and the way out; error copy, kept.

## Reviewed and left as content (not helper text)

Product descriptions and feature bodies (product pages, Products page),
the How-it-works step bodies 2–5 (each states a process fact its title does
not: quote contents and no charge before acceptance, setup scope,
maintenance scope), the FAQ answers, the About paragraphs and handover
timeline, the legal documents' bodies, the footer tagline, and the hero
lede (the site's one description of what the company does).

## Out of scope, recorded

`editor.html`'s own panel labels are kit tool chrome, not site copy —
covered by the standing language-check exception `bg-editor-chrome` in
`language-exceptions.json`. The editor's embedded *section* copies were
updated with every removal and trim above, so sections re-added through the
editor match the cleaned pages.
