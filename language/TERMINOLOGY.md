# Terminology registry — Badger Gather

The maintained record of what things are called, and why. Approved with the Content Design and Language System, 3 December 2026 (DEC-L3, L4, L5).

One record per **concept**, not per word — spelling variants of one concept are one record. A machine-readable companion, `terminology.json`, carries the fields the checks consume (id, approved term, scope, avoid list); this file is the human record and wins if the two disagree. Governance — how a record is proposed, approved, changed, or deprecated — is in `../docs/language/GOVERNANCE.md`.

## Record schema

| Field | Content |
|---|---|
| `id` | Stable slug (`person.connect-member`). Never reused, never renamed silently — renames are supersessions. |
| `approved_term` | The term as used. |
| `definition` | One sentence: what the thing is, in plain words. |
| `context` | Where the term applies (interface labels / emails / help / contracts / all). |
| `scope` | `shared`, a product (`connect`, `public`, `spill`, `corporate`), or `client-overridable`. |
| `capitalisation` | As-used casing, plus the rule when it differs mid-sentence vs heading. |
| `singular` / `plural` | Both forms, including irregulars. |
| `acceptable_variations` | Short forms or synonyms that may be used, and where. |
| `avoid` | Terms not to use for this concept, each with its replacement. This field is the direct source of the Vale substitution rules (`checks/vale/`). |
| `examples` | One correct usage, quoted from a product where one exists; invented examples are marked **[invented]**. |
| `history` | The decision behind the term: date, source, reason. The reasoning is preserved, not just the text. |
| `review_class` | The class (F/O/L, `SENSITIVE.md`) governing who may change this record. |
| `mechanical_check` | `vale: <rule>`, `gate: <check>`, or `none — editorial`, so every record states whether a machine watches it. |
| `status` | `approved`, `proposed`, or `deprecated` (with `superseded_by`). |
| `last_reviewed` | Date; staleness is a report item at kit releases. |

## Scoping rule

A term is `shared` only if the *relationship it names* is the same in every product that uses it. Where the relationship differs, the terms are different records with different scopes, and the registry says why: a Connect **member**, a Badger Gather **client**, and a SPILL **Student Supporter** are three different relationships (belongs to an organisation / buys a service / is trained and rostered to answer submissions), and collapsing them into one "user" vocabulary would make all three products' wording less accurate. Product-scoped terms are still checked centrally — the registry is one file set — but a site inherits only its scope's records plus the shared set.

---

## Cluster 1 — People and relationships

### `person.connect-member` — member

- **Definition:** a person who belongs to the organisation that runs a Connect instance and has an account on it.
- **Context:** interface, emails, help · **Scope:** `connect` · **Capitalisation:** lower case; a role title built on it ("Membership Coordinator") is a product proper noun.
- **Singular/plural:** member / members.
- **Variations:** none approved. **Avoid:** "user" for a member (the relationship is belonging, not use); "account holder" in member-facing text.
- **Example:** "Every member signs in with their @wisc.edu email through Google." **[invented — states the decided sign-in model]**
- **History:** DEC-L4, 3 Dec 2026 — member is Connect-scoped by decision, not by habit.
- **Review class:** O · **Mechanical check:** none — editorial (scope errors are judgment) · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.client` — client

- **Definition:** an organisation that buys a website platform service from Badger Gather under a quote and service agreement.
- **Context:** corporate site, contracts, billing, help · **Scope:** `corporate` · **Capitalisation:** lower case.
- **Singular/plural:** client / clients.
- **Variations:** "client organisation" where the organisation (not the relationship) is meant. **Avoid:** "customer" in contracts and billing (the decision register's word is client); "account" for the client itself.
- **Example:** "Each client organisation runs its own instance of a product." (corporate starter draft)
- **History:** the decision register (R1 series) uses "client" throughout; DEC-L4 confirms the scoping, 3 Dec 2026. Definition reworded 4 Dec 2026 when "managed" was retired (`service.website-platform-service`).
- **Review class:** O · **Mechanical check:** none — editorial · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.student-supporter` — Student Supporter

- **Definition:** a trained, rostered student who writes SPILL responses under a coordinator's oversight.
- **Context:** all SPILL surfaces, Connect role names · **Scope:** `spill` · **Capitalisation:** capitalised — it is a role title in the product.
- **Singular/plural:** Student Supporter / Student Supporters.
- **Variations:** "supporter" lower case in running text after the full title is established on the page. **Avoid:** therapist, counselor, counsellor, clinician, volunteer (a different relationship), "SPILLer" (machinery vocabulary from the email variable list; never member-facing — audit §3.7).
- **Example:** "…sync from Badger Supports Connect" is not one; the role in use: "Offers saved but not sent. Nothing goes out until you press…" addresses Student Supporters in the match step (SPILL, audit §2.6).
- **History:** SPILL's standing role name; the non-clinical boundary (`SENSITIVE.md` S2/H1) makes the avoid-list a safety matter, not a style one.
- **Review class:** L for the avoid-list (it protects the non-clinical boundary); O for the rest · **Mechanical check:** vale: `NonClinical` · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.coordinator` — Coordinator

- **Definition:** the named role in SPILL (and a promotion level in Connect) that oversees supporters, cases, or a programme area.
- **Context:** interface, help, emails · **Scope:** product-scoped per product (`spill`, `connect`) — the duties differ, so each product's record governs its own use · **Capitalisation:** capitalised as a role title; a specific office is named in full ("Membership Coordinator").
- **Singular/plural:** Coordinator / Coordinators.
- **Variations:** the full office name where the reader must act ("Contact the Membership Coordinator to change sessions." — owner's rewrite, 22 Nov 2026). **Avoid:** "admin" for a coordinator; "the team" where a named role must act (V2).
- **Example:** "Contact the Membership Coordinator to change sessions."
- **History:** owner's rewrite standard, 22 Nov 2026 (R-02).
- **Review class:** O · **Mechanical check:** none — editorial · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.administrator` — administrator

- **Definition:** a person with administrative permissions in a product — settings, membership, or system controls.
- **Context:** interface, help · **Scope:** shared · **Capitalisation:** lower case for the general role; a product's named admin role keeps its product casing ("SPILL Admin").
- **Singular/plural:** administrator / administrators.
- **Variations:** "admin" only inside a product's own named role or a space-constrained label. **Avoid:** "superuser", "owner" (ownership is a legal fact, not a permission level).
- **Example:** "Two people are already SPILL Admins. One has to lose the SPILL Admin label on Connect before anyone else can be confirmed." (SPILL error registry)
- **History:** seeded from product usage, audit §2.2.
- **Review class:** F · **Mechanical check:** none — editorial · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.submitter` — the person who sent this SPILL

- **Definition:** the student who submitted a SPILL and will read the response.
- **Context:** SPILL interface and coordinator text · **Scope:** `spill` · **Capitalisation:** lower case; the interface refers to the person descriptively, not by a title.
- **Singular/plural:** the writer / writers, where a short form is needed.
- **Variations:** "the writer" (SPILL's own short form in supporter instructions: "Address the writer directly."). **Avoid:** "SPILLer" (see `person.student-supporter`); "patient", "client", "case" for the person — a case is the work item, never the person.
- **Example:** "Write directly to the person who sent this SPILL" was rewritten by the owner to "Address the writer directly. Omit your name and contact details." (22 Nov 2026)
- **History:** owner's rewrite, 22 Nov 2026 (R-02); the audit (§3.7) records "SPILLer" as the term to keep out.
- **Review class:** O · **Mechanical check:** vale: `NonClinical` (patient/client are in its term list for SPILL-scoped prose) · **Status:** approved · **Reviewed:** 2026-12-03.

### `person.visitor` — visitor

- **Definition:** a person reading a public website who has no account and no relationship with the organisation yet.
- **Context:** Public pages and their help · **Scope:** `public` · **Capitalisation:** lower case.
- **Singular/plural:** visitor / visitors.
- **Variations:** none. **Avoid:** "user" in public-facing copy; "traffic" for people.
- **Example:** **[invented]** — Public's pages address the visitor directly ("you") and rarely name them; the record exists so generated copy does not import "user".
- **History:** DEC-L4 scoping, 3 Dec 2026.
- **Review class:** F · **Mechanical check:** none — editorial · **Status:** approved · **Reviewed:** 2026-12-03.

---

## Cluster 2 — The action verbs

Each verb is defined by its **system effect**. A product may not use a verb whose effect it does not perform (V6). Button labels are the verb plus the object where the verb alone is ambiguous.

### `verb.save` — Save

- **Definition:** store changes that take effect immediately in a settings context, with no separate publication step.
- **Context:** buttons, instructions · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** under the no-draft ruling, editors do not "save drafts"; where saving *is* publishing, the verb is Publish. Connect's "Use Save to update the site" is the known borderline case (audit §3.4) — accurate only if the reader already knows Save publishes there.
- **History:** DEC-L3, 3 Dec 2026.

### `verb.publish` — Publish

- **Definition:** make content live for its audience now.
- **Context:** buttons, editor text · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** the editor verb on all kit sites, per the no-draft-state ruling (an ordinary save edits the current version in place; there is no Save Draft). SPILL's draft → publish editor is the recorded exception in a production product, not the kit model (audit §1.1).
- **History:** DEC-L3, 3 Dec 2026; the underlying no-draft ruling predates it (28 Nov 2026, R-19's companion ruling).

### `verb.submit` — Submit

- **Definition:** hand a form to a workflow for someone else's later action (an application, a SPILL, a request). The submitter's part ends; the wording must say what happens next and who acts.
- **Context:** form buttons and their confirmation text · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Avoid:** "Submit" as the label for a settings save or an editor publish; "Send the form" for a filing (Connect's onboarding used Send/be in/Send for one act — audit §3.4).
- **History:** DEC-L3, 3 Dec 2026.

### `verb.send` — Send

- **Definition:** transmit a message or email to a named recipient or system.
- **Context:** buttons, statuses · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** a send is not true until it happened — "queued is not sent" (V4). A send described without the word (SPILL's "Goes once to each Student Supporter…") is rewritten to name it.
- **History:** DEC-L3, 3 Dec 2026.

### `verb.assign` — Assign

- **Definition:** give a case, task, or role to a named person; the assignment is recorded.
- **Context:** buttons, workflow text · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Example:** SPILL's "Assign to Me" — the button other lines quote by rendering its own text (the `{{button}}` dependency pattern, R-10).
- **History:** DEC-L3, 3 Dec 2026.

### `verb.approve` — Approve

- **Definition:** record a decision that unlocks the next step; only a person with the authority may do it, and the wording names what the approval unlocks.
- **Context:** buttons, workflow text · **Scope:** shared · **Review class:** O (approval states are never editable through any tier) · **Mechanical check:** none — editorial.
- **History:** DEC-L3, 3 Dec 2026.

### `verb.archive` — Archive

- **Definition:** remove from active views; retained and restorable; nothing is destroyed.
- **Context:** buttons, confirmations (`patterns/dialog.archive-confirmation.md`) · **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** the default verb for retiring material — archive, never delete, is the house rule for records.
- **History:** DEC-L3, 3 Dec 2026.

### `verb.delete` — Delete

- **Definition:** permanently remove; the wording must say it cannot be undone, and the deletion-warning pattern is mandatory (`patterns/dialog.deletion-warning.md`).
- **Context:** buttons, warnings · **Scope:** shared · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** never used where Archive is the truth.
- **History:** DEC-L3, 3 Dec 2026.

### `verb.cancel` — Cancel

- **Definition:** stop a pending thing — a process, a booking, a subscription.
- **Context:** buttons, subscription text · **Scope:** shared · **Review class:** F for processes; O for subscription text · **Mechanical check:** none — editorial.
- **Rule:** for subscriptions, the decided effect is part of the wording: cancellation takes effect at the end of the paid period, with no notice period (decision register R1-04). A Cancel control that abandons an unsaved form is a dialog control, labelled Cancel, and discards nothing already saved — the unsaved-changes pattern governs.
- **History:** DEC-L3, 3 Dec 2026; R1-04.

### `verb.pay` — Pay

- **Definition:** give money against a specific invoice; always carries its object ("Pay invoice BG-2026-0001").
- **Context:** buttons, billing flow · **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** payment itself happens only on the processor's hosted page; no kit page takes card details (kit AGENTS.md rule 8).
- **History:** DEC-L3, 3 Dec 2026.

---

## Cluster 3 — Environments

### `env.test` — test

- **Definition:** an internal, real-system environment running non-production data.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **History:** DEC-L5, 3 Dec 2026.

### `env.demonstration` — demonstration (demo)

- **Definition:** a client- or visitor-facing environment running sample data, always labelled as one.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Example:** the corporate starter draft's "(demo)" labelling of its invoice lookup; SPILL's rig banner: "Development preview with fictional data. Nothing here is real."
- **Rule:** a demonstration is never labelled "test" (different audience, different promise), and never left unlabelled.
- **History:** DEC-L5, 3 Dec 2026.

### `env.production` — production

- **Definition:** the real system, with real records.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** "live" is an adjective for state ("the site is live"), never the name of an environment. **"Staging" is banned until a staging environment exists** — naming one that does not exist is a V4 failure.
- **Avoid:** staging (until one exists), live (as a noun for the environment).
- **History:** DEC-L5, 3 Dec 2026 · **Mechanical check:** vale: `NoStaging`.

---

## Cluster 4 — Money

### `money.invoice` — invoice

- **Definition:** the numbered bill for a decided amount, issued through Stripe Invoicing, which is the system of record.
- **Scope:** `corporate` · **Capitalisation:** lower case; its number is `BG-YYYY-NNNN`, one continuous sequence with no yearly reset.
- **Review class:** O · **Mechanical check:** none — editorial.
- **History:** decision register R1-08, R1-15; numbering from the Stage 1 research.

### `money.quote` — quote

- **Definition:** the written offer that states a client's setup fee and rates before any invoice exists.
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** pricing lives in the quote and the invoice, nowhere public (DEC-L13).
- **History:** decision register R1-02.

### `service.subscription-framing` — Subscription framing (the offering)

- **Definition:** the governing presentation rule for what Badger Gather sells: everything is presented as **a subscription to use the products** — never as a service engagement. The structure is Squarespace's: the subscription is to the products; **add-ons** (`money.add-on` — administration, the Apps Script tools, backups and recovery, and the approved add-on list) are priced separately as their own lines and are never described as included in the subscription; the **setup fee** is one-time and sits outside the subscription. The platform work (the website platform service: build, maintain, and support) is what a subscription delivers — not a line on the bill — and the price presentation names no platform.
- **Context:** corporate site, quotes, contracts, billing · **Scope:** `corporate` · **Capitalisation:** "subscription" lower case in running text; "Subscription" capitalised as a line-item name.
- **Singular/plural:** subscription / subscriptions.
- **Variations:** "your subscription", "the subscription" once established. **Avoid:** "service engagement", "services engagement", "engagement" for the arrangement, and "services" as the name of what is sold — the subscription presentation is the one Nicholas directed (4 Dec 2026): a subscription to use the products is how the purchase is to be read (the GSSF classification discussion, PROCUREMENT-REVIEW.md). **Avoid also:** "included in the subscription" for anything that carries a price — if it adds cost, it is an add-on line, not an inclusion (Nicholas's correction, 4 Dec 2026, on the Squarespace presentation). The framing does not change the underlying facts — the data custody is what it is, and the GSSF classification remains ASM's call (DECISION-REGISTER.md, "Subscription framing").
- **Example:** "A subscription to the product — set up, maintained, and supported by us. Your officers run it and edit content through the site." (corporate site, plans panel)
- **History:** Nicholas, 4 Dec 2026 — DECISION-REGISTER.md, "Subscription framing". Applied the same day to the invoice, the quote record, and the corporate site; `service.website-platform-service` sits under this rule. Corrected later the same day to the Squarespace structure: the "Included in the subscription" group heading came off the invoice, the add-ons became their own priced lines, the setup fee was marked one-time outside the subscription, and the host's name came off the invoice's descriptors.
- **Review class:** O · **Mechanical check:** gate: `product-names` (services-engagement rule); vale: `ServicesEngagement` · **Status:** approved · **Reviewed:** 2026-12-04.

### `service.website-platform-service` — Website platform service

- **Definition:** the service Badger Gather sells: the client's site runs on Netlify; Badger Gather builds, maintains, and supports it; the client's own officers run it and make the decisions about it. Under the subscription framing (`service.subscription-framing`) the platform service is the work a subscription to a product delivers; it is not itself the headline offer, not a line on the bill, and priced add-ons do not sit under it. The definition names the host because it is the factual record; customer-facing price presentation (invoice descriptors, plans copy) does not.
- **Context:** corporate site, quotes, contracts, billing · **Scope:** `corporate` · **Capitalisation:** lower case in running text ("a website platform service"); capitalised as a line-item name.
- **Singular/plural:** website platform service / website platform services.
- **Variations:** "the platform service" once the full term is established on the page. **Avoid:** "managed website", "managed service", "managed websites", "managed services" for this service — **retired 4 Dec 2026**: "managed" says Badger Gather runs the client's site and organisation, which is false (the client's officers decide and run it) and would misstate the arrangement to a university reviewing a student organisation's purchase. The wording must also never claim Badger Gather provides the hosting (Netlify does) or the domain registration (Squarespace does).
- **Example:** "A subscription to the product — set up, maintained, and supported by us. Your officers run it and edit content through the site." (corporate site, plans panel)
- **History:** Nicholas, 4 Dec 2026 — chosen from three terms put to him ("Website platform service", "Netlify website service", "Website build and support"); "managed" retired the same day, for the reason recorded in Avoid. Placed under the subscription framing later the same day: the subscription is the headline; the platform service is the work it delivers. Corrected later still, with the Squarespace structure: the platform service is not an "inclusion" the priced add-ons sit under.
- **Review class:** O · **Mechanical check:** vale: `ManagedService`; gate: `product-names` · **Status:** approved · **Reviewed:** 2026-12-04.

### `money.subscription` — subscription

- **Definition:** a client's recurring right to use a product, on a Flexible (month-to-month) or Annual Commitment plan, in the Standard or Extended package. The website platform service is the work the subscription delivers; add-ons are priced separately as their own lines, and the setup fee is one-time and outside the subscription (`service.subscription-framing`, `money.add-on`).
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** commitment and billing frequency are separate axes and the wording must not merge them: an Annual Commitment may be paid in monthly installments or prepaid (R1-01, R1-03).
- **Avoid:** "Annual plan" used to mean "paid annually"; "membership" for a subscription.
- **History:** decision register R1-01, R1-03, R1-17 (Standard/Extended names). "Managed service" reworded 4 Dec 2026 on the retirement of "managed" (`service.website-platform-service`). Reworded again 4 Dec 2026 under the subscription framing, and corrected later the same day: the subscription is to the product — add-ons and the setup fee are not components of it but separate lines beside it.

### `money.setup-fee` — setup fee

- **Definition:** the one-time fee for implementing and configuring a client's instance; set per client in the quote and waivable per client.
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **History:** decision register R1-02 — fees exist, are customised per client, and may be waived; no figure is published. Presentation settled 4 Dec 2026 on the Squarespace structure: a one-time line outside the subscription; on the Badger Supports invoice it is a January item, shown waived.

### `money.add-on` — add-on

- **Definition:** an extra a client chooses beside a product subscription, priced separately and billed as its own line — administration, the Apps Script tools, and backups and recovery on the Badger Supports rate; the approved add-on list (R1-16) for the general offer. This is Squarespace's presentation: Email Campaigns, Scheduling, and Google Workspace are separate subscriptions beside the website plan, each with its own price, and none is described as included in the plan once it carries one.
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** a priced add-on is never described as "included in the subscription" — if it adds cost, it is an add-on line. The Extended package is the plan made of Standard plus the add-ons the client chooses.
- **Avoid:** "included in the subscription" for a priced item; bundling an add-on's price into the subscription line.
- **History:** Nicholas, 4 Dec 2026 — the correction of the subscription framing's first application, which had grouped the priced components under an "Included in the subscription" heading on the invoice (DECISION-REGISTER.md, "Subscription framing").

### `money.service-credit` — service credit

- **Definition:** value applied against future service, given when prepaid time goes unused.
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** none — editorial.
- **Rule:** never called a refund. Unused prepaid time returns as service credit (R1-05).
- **History:** decision register R1-05. Kept as "service credit" under the subscription framing, 4 Dec 2026: the term names the refund instrument, not the offering, so the framing sweep did not rename it.

### `money.refund` — refund

- **Definition:** money returned to the payer.
- **Scope:** `corporate` · **Review class:** L where it states the binding policy; O in summaries · **Mechanical check:** none — editorial.
- **Rule:** reserved for money actually returned — duplicates, errors, and service never delivered (R1-05). A summary of refund terms must say it is a summary and name the governing document (H3).
- **History:** decision register R1-05.

### `money.figures` — amount due / amount paid / balance

- **Definition:** the three figures on an invoice verification: what the invoice totals, what has been paid against it, and what remains.
- **Scope:** `corporate` · **Review class:** O · **Mechanical check:** gate: `undefined-variables` (the figures are always system-supplied variables, never typed).
- **Rule:** amounts are always supplied by the lookup or the record, never typed by the payer (the pay flow's core design rule).
- **History:** Stage 1 architecture §1.3; pattern `pay.confirmation`.

### `money.billing-email` — billing email

- **Definition:** the email address an invoice is issued to; with the invoice number, it is the lookup key for paying an invoice.
- **Scope:** `corporate` · **Review class:** F (the label); the address itself is Tier 0 configuration · **Mechanical check:** none — editorial.
- **Rule:** lookup-failure wording never reveals which half of the key failed (`patterns/pay.lookup-failure.md`).
- **History:** Stage 1 architecture §1.3; R1-11 (one mailbox, role aliases).

---

## Cluster 5 — Product and company names

### `name.badger-gather` — Badger Gather / Badger Gather LLC

- **Definition:** the company. "Badger Gather" is the brand; "Badger Gather LLC" is the legal name, used in the footer, contracts, and invoices.
- **Scope:** shared · **Review class:** O · **Mechanical check:** gate: `product-names`; vale: `BadgerGathers`.
- **Avoid:** "Badger Gathers" (an error wherever it appears — the GitHub organisation's name is the one out of line, not the company's).
- **History:** decision register R1-09; the company name was confirmed 28 Nov 2026 over the organisation name.

### `name.connect` — Connect Intranet

- **Definition:** the member intranet and organisational operations platform, as Badger Gather names it in its offering (the subscription catalogue, the quote, and invoices).
- **Scope:** `connect` · **Review class:** O · **Mechanical check:** gate: `product-names`.
- **Avoid:** "the intranet" as its name (a description, not the name); "BSS Intranet" (its former name); **"Connect" alone as the product's name** in the offering (superseded 4 Dec 2026 — the name is "Connect Intranet"); **"Intranet" alone as the product's name** (retired 4 Dec 2026 — "intranet" describes what the product is; alone it is never what the product is called).
- **History:** renamed "Connect" 3 October 2026. Product name confirmed as the one word **Connect** 4 Dec 2026: Nicholas rejected the proposed naming families (PRODUCT-NAMING.md) as buzzwords and ruled the name is simply Connect, superseding the same day's brief "just Intranet" direction. **Superseded later the same day:** Nicholas ruled the final form is **Connect Intranet**, and that is the name the offering uses everywhere (site, quote, invoice, this register).

### `name.public` — Public

- **Definition:** the public-facing website product, offered to clients as a website platform service.
- **Scope:** `public` · **Review class:** O · **Mechanical check:** gate: `product-names`.
- **Avoid:** "public website" as its name (a description); lower-case "public" where the product is meant.
- **History:** product naming, Stage 1 product review. "Managed" removed from the definition 4 Dec 2026 (`service.website-platform-service`).

### `name.spill` — SPILL / Badger SPILL

- **Definition:** the confidential written peer-support programme. "SPILL" is the licensed programme name; a campus's instance carries its campus prefix; "Badger SPILL" is UW–Madison's instance.
- **Scope:** `spill` · **Review class:** O · **Mechanical check:** gate: `product-names` ("Badger Spill" casing is an error).
- **Avoid:** "Badger Spill"; describing SPILL as therapy, treatment, or an emergency service (see `person.student-supporter`).
- **History:** multi-campus model adopted 16 Nov 2026; naming confirmed 28 Nov 2026.

### `name.support-badger-supports` — Support Badger Supports, Inc.

- **Definition:** the separate Wisconsin nonprofit that supports Badger Supports. A distinct legal entity from Badger Gather LLC and from Badger Supports (the student organisation).
- **Scope:** shared (as a name other products must get right) · **Review class:** L (legal name in policy text) · **Mechanical check:** gate: `product-names`.
- **Avoid:** "Support Badgers" (wrong name, never use); "Friends of Badger Supports" in new text (the earlier styling — recorded here because SPILL's current policies still carry it; flagged for verification in the audit §6.3, not asserted as an error, and not changed by this system).
- **History:** name corrected by Nicholas 28 Nov 2026; the three identities are never mixed.

---

## Cluster 6 — Peer support

### `peer.peer-support` — peer support

- **Definition:** support given by trained students to fellow students, under the programme's own oversight — not a clinical service.
- **Scope:** `spill`, `public` · **Review class:** L where it states the service boundary · **Mechanical check:** vale: `NonClinical`.
- **Example:** "Peer Support, Not Therapy" (SPILL About card).
- **History:** SPILL's standing boundary language; `SENSITIVE.md` H1 freezes the approved crisis/referral wording.

### `peer.non-clinical` — non-clinical

- **Definition:** the standing qualifier on peer support: no diagnosis, treatment, clinical monitoring, or emergency response is provided.
- **Scope:** `spill`, `public` · **Review class:** L · **Mechanical check:** none — editorial (its presence is checked by review, not pattern).
- **Example:** "Peer Support Groups are student-led, non-clinical peer support. They are not group therapy or crisis services." (Public FAQ)
- **History:** SPILL Terms of Use §2 and Public FAQ, quoted in the audit §6.1.

### `peer.submission` — a SPILL (submission)

- **Definition:** the message a student sends through SPILL, and the work item created from it. The product's own noun is "a SPILL".
- **Scope:** `spill` · **Capitalisation:** "a SPILL" for the item; lower-case "submission" in generic workflow text.
- **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** a submission is never called a "case" in student-facing text; "case" is coordinator workflow vocabulary for the work item, never for the person (`person.submitter`).
- **History:** SPILL product vocabulary, audit §1.2.

---

## Cluster 7 — System nouns

### `sys.settings` — settings

- **Definition:** user-facing configuration an administrator can change in the product, each with a plain label and a one-sentence factual description.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Example (the model):** SPILL `mail.mode` — label "Sending mode", description "Paused sends nothing; Test sends only to designated test recipients; Live sends to everyone."
- **History:** SPILL `SETTING_RULES`, audit §2.5 — adopted as the kit's admin-language model.

### `sys.configuration` — configuration

- **Definition:** Tier 0 facts (names, contacts, switches) held in `site.config.json`; a developer/operator word.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** never a label shown to members; members see "settings". A config file is never the home of an O or L statement (`SENSITIVE.md` §3).

### `sys.landing-page` — dashboard / home / Today

- **Definition:** a product's signed-in landing page. Page names are product proper nouns, named once here per product and used exactly in help text.
- **Scope:** product-scoped · **Review class:** F · **Mechanical check:** gate: `doc-references`.
- **Records:** SPILL's landing page is **Today** (a name, not a description). Connect's is **Home**. A new site names its landing page once, in its layer-3 registry delta, before any help text is written.
- **History:** audit §1.2; the feature-map rule (help names what the screen names).

### `sys.feature-switch` — feature switch

- **Definition:** a Tier 0 configuration switch that turns a defined capability on or off for a site.
- **Scope:** shared · **Review class:** F · **Mechanical check:** none — editorial.
- **Rule:** Connect's register term; kit sites use it instead of "flag", "toggle" (the control), or "option" (too broad).
- **History:** Connect vocabulary, proposal cluster 7.

---

## Note E-1 — the error register (a kit decision recorded here)

The products run two error registers: SPILL's sentence-case outcome statements ("That couldn't be found.") and Connect's headline-case labels ("Unable to Save More Than 60 Contacts."). The audit (§3.5) records the split as a decision made by accident. **The kit standard is the sentence-case outcome statement** — what happened, what was preserved, what to do next — because it carries the remedy in the same words a person reads, and because it is the register of the product whose error set is the ecosystem's reference set (audit §2.2). This decides kit components and new sites only; it changes no wording in Connect, Public, or SPILL.

## Note E-2 — the error reference registry (Nicholas, 4 December 2026)

Beside the register decision in E-1 stands the reference discipline. Every error carries the two-part reference of pattern `error.reference`: an E-number naming the type, plus an incident code for that one occurrence where the error reached the server. The E-numbers live in one machine-readable registry, `language/error-reference-registry.json`, and the registry is **append-only**: a number once shown to a user is never reused, renumbered, or given a new meaning; a new user-visible error type takes the next free number in its class (E1xx sign-in, E2xx permission, E3xx not found, E4xx can't-be-done-as-asked, E5xx wait-and-retry, E9xx server error); an error nobody can see gets no number and folds into E900. The registry maps each number to the product's existing machine code — the dotted code stays the machine key and the copy-key suffix; the E-number is the human layer on top. The reference is the one identifier an error may carry (STYLE-GUIDE §4 carve-out): an opaque support ID, generated, encoding nothing about the person or the system.
