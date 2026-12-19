# Sensitive and regulated language — standards and review classes

Not all text may be edited by the same people in the same way. Every registry record, every pattern, and every content item carries one of three review classes. Approved with the language system, 3 December 2026 (DEC-L8).

## 1. The three classes

| Class | What it covers | Who may change it | How it ships |
|---|---|---|---|
| **F — Freely editable** | Routine interface text: headings, labels, descriptions, empty states, routine confirmations, navigation. | An authorised editor at the site's editing tier, within their permissions. | Through the site's normal editing path (kit editing model). |
| **O — Organisational approval** | Anything that states what the company or a product *does or promises*: capability descriptions, plan and pricing summaries, privacy and accessibility statement summaries, institutional-relationship statements (e.g. the UW–Madison independence statement, decision register R1-13), product claims in emails and help. | Nicholas for Badger Gather text; the client organisation's designated approver for client-site text. Recorded approval, with the version. | Through Tier 1's documented procedure or a Tier 2 approval step — never as a casual in-place edit. |
| **L — Legal / professional review** | Operative legal text (contracts, policies, refund and cancellation terms as they bind), SPILL's crisis, safety, and referral language, security and confidentiality claims, tax-exemption statements. | Attorney (commercial/legal) or the responsible professional (SPILL safety language) reviews before publication **and before any change**. | Only as versioned legal/sensitive files. **No editing tier exposes Class L text for in-place editing** — it renders from the versioned file, and the edit layer's coverage check treats Class L elements as deliberately non-editable, recorded as such rather than flagged as faults. |

## 2. Mapping onto the kit's editing tiers

- **Tier 0 (configuration)** holds Class F facts only (names, contacts, switches) — a config file is never the home of an O or L statement.
- **Tier 1 (central content source)** holds F and O, with O changes following the documented approval procedure.
- **Tier 2 (in-browser edit layer)** exposes F only; O content is editable solely through its approval step; L is outside the layer entirely — it renders with no edit affordance at all.

This preserves the kit's absolute boundary — no editing path can change security controls, permissions, payment logic, or approval states — and extends the same logic to words: no editing path can change what the company has promised or what a person in crisis is told. The locked-files check (`checks/`) is the mechanical guard: a Class L file changed without a version bump and an approval record is the one hard gate in the language system.

## 3. The five content layers (resolution order)

A site's effective wording for any item is the first layer that defines it:

| Layer | Content | Home |
|---|---|---|
| 1. Shared defaults | Kit pattern defaults, shared registry records, interface standards. | This kit repo, versioned with the kit. |
| 2. Product language | Product-scoped registry records and pattern deltas. | The kit's `language/` (product-scoped records), or the product's own repo where the product has not adopted the kit — the record states which. |
| 3. Client content and terminology | The organisation's own names, programme names, terminology overrides, contact facts, its content. | The site's Tier 0 `site.config.json` (facts) and Tier 1 content source (text). |
| 4. Environment notices | Test/demonstration/production notices, maintenance banners. | Generated from environment configuration — never hand-typed per page. |
| 5. Approved legal and sensitive content | Class L text: policies' operative text, crisis/referral language, binding terms. | Versioned legal files (`locked/` in a consuming system, listed in `checks/locked-files.json`). |

Layer 3 beats layer 2 beats layer 1 for that site's text. Layer 5 beats everything and is beaten by nothing. On a kit update, a site's layer-3 overrides are preserved through its `language-overrides` manifest — files that diverge from the old kit version are reported, never overwritten (kit vendoring rule; governance in `../docs/language/GOVERNANCE.md`).

## 4. Hard rules — not style preferences

- **H1 — Crisis and referral language is frozen.** SPILL's approved safety, crisis, and referral text is never rewritten for stylistic consistency, tone harmonisation, or a kit update. A style pass that touches it has failed, whatever it improved elsewhere. Changes follow SPILL's own approval route only. The kit carries the locked *record* (`locked/spill-crisis-referral.md`) — the reference and its approval route — not a reusable copy of the text: crisis lines carry campus-specific facts (phone numbers, services) that are layer-3/layer-5 content in the owning product, never kit defaults.
- **H2 — No security or privacy overclaims.** Text may claim only a protection the system actually implements, stated as the mechanism, not as an absolute: never "completely secure", "fully anonymous", "no one can access", "100% accessible". Where a protection is real, name it plainly: "Card details are entered on Stripe's payment page. They do not pass through this website." The model is SPILL's Privacy Policy: "The Service is not anonymous, and absolute confidentiality cannot be guaranteed." — and its Accessibility Statement's honesty: conformance "has not been established" where it has not. The Vale `SecurityClaims` rule watches the absolute forms.
- **H3 — No invented commercial commitments.** No uptime, response-time, refund, price, or performance statement exists in any text unless the decision register contains the decision. Marketing description and contractual commitment are different classes of sentence; a summary of terms must say it is a summary and name the governing document.
- **H4 — Institutional relationships are stated exactly.** Badger Gather LLC, its clients, their universities, and funders are distinct parties; no text implies affiliation, endorsement, ownership, or authority that does not exist. SPILL's Terms are the model: "Neither organization acts on behalf of UW–Madison." The R1-13 class of statement is Class O at minimum, and Class L where it appears in a contract or policy.
- **H5 — Approved legal language is never silently modified.** Not by an editor, not by a style pass, not by a kit sync. The locked-files gate makes a silent modification a hard failure, not a warning.

## 5. Peer-support language (the standing boundary)

- SPILL provides **non-clinical written peer support**. Supporters are **Student Supporters** — never therapists, counselors, or clinicians — and the service is never described as therapy, diagnosis, treatment, clinical monitoring, or an emergency service (registry cluster 6; the Vale `NonClinical` rule watches the role terms).
- Approved safety and referral language is preserved as approved (H1). It is not rewritten for stylistic consistency.
- Short-form copy must not outrun the policy text. The audit (§6.1) flags the two live compressions — testimonials describing the service as "anonymous" near the "Confidential, Not Anonymous" cards, and a crisis-support card that drops the Privacy Policy's safety-procedure qualifier. The kit standard drawn from them: **any short-form claim is checked against the policy text it compresses before it ships**, and testimonial selection is checked against the boundary claims, not just permissioned. (Fixing those two instances is SPILL's own project; this system does not edit product wording.)
- Confidential content never enters email except under an explicitly authorised workflow (`EMAIL.md` §7).
