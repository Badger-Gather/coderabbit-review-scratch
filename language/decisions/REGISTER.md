# Wording decision register — entries R-01…R-20

Seeded in full from the language audit, 3 December 2026. Each entry: original wording or state · problem · revised wording or ruling · reason as recorded · products · shared standard? · mechanically detectable?

---

### R-01 — Helper text cut across SPILL (22 Nov 2026)

- **Original:** 419 SPILL helper texts as shipped, including "Here's what needs your attention in Badger SPILL."
- **Problem:** narration, restatement, reassurance, and explanations of obvious controls.
- **Revised:** 108 removed, 80 shortened, in one approved decision (17:51 CST, 22 Nov 2026: "I approve the 188 removals or shortening, if something is missing I will ask you to restore it.").
- **Reason:** text earns its place only by stating an action, consequence, limit, format, or unseen fact.
- **Products:** SPILL first; the same audit then ran on Connect (16 of 825 removable) and Public.
- **Shared standard:** yes — the kit's helper-text rule (STYLE-GUIDE V3).
- **Detectable:** partly — restatement of the page heading is checkable; narration needs judgment.

### R-02 — The owner's rewrites are the voice (22 Nov 2026)

- **Original:** the 230 kept SPILL helper texts in the audit's wording.
- **Problem:** kept lines still carried filler and second-person narration.
- **Revised:** Nicholas rewrote all 230 himself and ruled (18:37 CST, 22 Nov 2026): "Use this revised text, keep the tone and voice for future use." Model pairs: "Your name, pronouns and addresses are synced from Badger Supports Connect." → "Name, pronouns, and addresses sync from Badger Supports Connect. Update them there." · "Up to 2,000 characters. Only the coordinators see it." → "Maximum 2,000 characters. Visible only to coordinators."
- **Reason:** his voice is the standard — short, direct, factual; name the actor and the place; plain limits and formats.
- **Products:** SPILL; adopted the same day as the standard for the Connect and Public audits.
- **Shared standard:** yes — the kit's voice definition (STYLE-GUIDE §1, §2.4).
- **Detectable:** no — voice is editorial; the paired examples are the enforcement.

### R-03 — Shared defaults carry no client's facts (22 Nov 2026)

- **Original:** "Designated test recipients" / "Daily email hour" descriptions with UW–Madison values implied.
- **Problem:** the owner's wording named @wisc.edu/@badgersupports.org and Central time literally; verbatim use would hardcode one campus into the shared multi-campus default.
- **Revised (ruled 19:09 CST, 22 Nov 2026):** keep his sentence shape, fill in each campus's configured values. Final: "Recipients for Test sending mode. Addresses must end in @wisc.edu or @badgersupports.org." / "Daily email hour in Central time, from 0–23. Example: 9 = 9 AM. Applies to work summaries, held mail, and new applications."
- **Reason:** shared defaults must not carry one client's facts.
- **Products:** SPILL (all campuses).
- **Shared standard:** yes — configuration values are substituted, never typed into shared text (layering, SENSITIVE.md §3).
- **Detectable:** yes — scan shared defaults for client-specific literals.

### R-04 — One name for the timezone (23 Nov 2026)

- **Original:** UW–Madison's timezone label "Madison time".
- **Problem:** one campus, two names for the same zone across surfaces.
- **Revised (ruled 00:21 CST, 23 Nov 2026):** "Use central time." — changed everywhere it is used, email templates included.
- **Reason:** one term per concept.
- **Products:** SPILL and its email templates.
- **Shared standard:** yes — registry record (V7's timezone rule).
- **Detectable:** yes — term scan.

### R-05 — Wizard buttons say "Start Wizard" (3 Dec 2026)

- **Original:** wizard entry buttons labelled "Start: ‹name›".
- **Problem:** the label did not signal that a multi-step wizard follows.
- **Revised:** every wizard button reads "Start Wizard: ‹name›".
- **Reason:** the label must say what kind of thing opens.
- **Products:** all three sites.
- **Shared standard:** yes — button-label rule (STYLE-GUIDE V6; the kit's wizard-shell component carries it).
- **Detectable:** yes — label pattern check.

### R-06 — No near-identical names for different controls (3 Dec 2026)

- **Original:** two controls on one screen: "Saved template" (toggle) and "Save as a Template" (press).
- **Problem:** near-identical names for different jobs.
- **Revised:** recorded as a fault class — two controls on one screen must not carry near-identical names for different jobs.
- **Reason:** a name must identify one control.
- **Products:** SPILL (email templates screen); the rule is general.
- **Shared standard:** yes — control-naming rule (STYLE-GUIDE N1).
- **Detectable:** yes — same-screen label similarity check.

### R-07 — No reason prompts gating an action (14 Nov 2026)

- **Original:** actions gated by a "why" prompt (a reason required before proceeding).
- **Problem:** reason prompts gating an action, disliked across all sites.
- **Revised:** removed across Connect, Public, SPILL (directed 14 Nov 2026); who/when audit logging is unaffected.
- **Reason:** recording a reason is not a precondition for acting.
- **Products:** all three.
- **Shared standard:** yes.
- **Detectable:** partly — a required reason field is detectable in form schemas.

### R-08 — Placeholders are optional, never enforced (17 Nov 2026)

- **Original:** editors blocked from saving a template over a missing `{{placeholder}}`.
- **Problem:** a template could not be saved without, e.g., the SPILL ID.
- **Revised:** placeholders are optional everywhere — editors may list available placeholders as information; they never enforce them; a saved wording is used as written.
- **Reason:** removing a placeholder is a legitimate editorial act.
- **Products:** all three (SPILL templates, Connect `srv:` mail).
- **Shared standard:** yes (STYLE-GUIDE §4; EMAIL.md §5).
- **Detectable:** yes — validation-rule check.

### R-09 — Ported forms keep the original's language (24 Nov 2026)

- **Original:** the ported Connect onboarding form — 28 added lines, 41 changed lines, only 10 lines matching the original Google Form exactly.
- **Problem:** the port silently wrote new language in the original's voice.
- **Revised (ruling, 24 Nov 2026):** "Do not add language not in the original form" — a ported form carries the original's wording only; necessary additions are declared as additions.
- **Reason:** a port is a copy, not a rewrite.
- **Products:** Connect; any future port.
- **Shared standard:** yes — the port rule.
- **Detectable:** yes — diff against source, as the 24 Nov audit did.

### R-10 — Lines naming controls render the control's own text (25 Nov 2026)

- **Original:** SPILL's shortage sentence quoting "Also show supporters below the topic minimum".
- **Problem:** the quote matched neither the built label ("Show Supporters Below the Topic Minimum (Override)") nor its short form; the build stopped rather than ship an approximation.
- **Revised (ruled 25 Nov 2026, option (a)):** verbatim-label quoting — the sentence renders the label's own value via the `{{button}}` pattern ("Nothing goes out until you press "{{button}}".").
- **Reason:** a line naming a control must render the control's current text.
- **Products:** SPILL.
- **Shared standard:** yes — the dependency pattern (patterns cite labels by reference, never by retyping).
- **Detectable:** yes — quote-vs-label comparison; the dependency audit is the prototype check.

### R-11 — "All text on this page" had drifted (25 Nov 2026)

- **Original:** `editor.onpage.started` — "Editing text. Click any outlined text, or use "All text on this page"."
- **Problem:** the control is labelled "All Text"; no key carries the quoted phrase. The sentence had already drifted from the control's real name.
- **Revised:** recorded as drift (dependency audit §20); no target line exists to link to.
- **Reason:** documentation and help text must use exact displayed names.
- **Products:** SPILL.
- **Shared standard:** yes — same standard as R-10; the `doc-references` check is its mechanical form.
- **Detectable:** yes — same check.

### R-12 — Status labels narrower than their contents (24 Nov 2026) — OPEN

- **Original:** SPILL Today views "Pending / Hold / Completed"; Practice Review "In Progress"; Mail Queue folds "Queued / Cancelled".
- **Problem:** each label's plain meaning is narrower than what it holds — "Queued" also holds held, failed, and unknown-outcome mail; "In Progress" holds attempts still queued and attempts whose email failed.
- **Revised:** **open** — proposals prepared 24 Nov 2026 (To Do / Waiting / Completed; Out With a Trainee / Not Sent Yet), none ruled.
- **Reason (for deciding):** labels must cover what they hold — "State actual outcomes: queued is not sent… unknown is not failed."
- **Products:** SPILL.
- **Shared standard:** yes — the status-label standard (STYLE-GUIDE §4), once ruled.
- **Detectable:** no — needs a contents-vs-label judgment per label.

### R-13 — Helper text removed entirely (3 Dec 2026)

- **Original:** SPILL mail home helper text (Connect) — first trimmed, then still present.
- **Problem:** residual helper text on a screen that needed none.
- **Revised:** removed entirely, on the direction "Get rid of the helper text."
- **Reason:** less is more; text only where a person cannot act correctly without it (also the Gather ruling, 3 Dec 2026).
- **Products:** Connect.
- **Shared standard:** yes — reinforces R-01.
- **Detectable:** no.

### R-14 — Status language states facts, no soft narration (28 Nov 2026)

- **Original:** soft narration in status and report language, e.g. "your okay is saved", "update set".
- **Problem:** report and status language narrated instead of stating.
- **Revised:** plain labels and direct factual sentences, in the sites' own words.
- **Reason:** status text states facts.
- **Products:** all three, plus agent reporting.
- **Shared standard:** yes (STYLE-GUIDE V3/V4).
- **Detectable:** partly — a banned-phrase list is checkable (Vale `Filler` / `Intensifiers`).

### R-15 — Quoted wording is verified before it is asked about (13 Nov 2026)

- **Original:** wording-interview questions about lines that exist nowhere in the site, source, or history.
- **Problem:** questions invented rather than verified.
- **Revised (standing correction):** every quoted "current" wording is verified verbatim in its owning system before it is presented; wording questions use the CURRENT/PROPOSED format with no framing prose (format set 13 Nov 2026).
- **Reason:** a decision about wording must be about real wording.
- **Products:** all three.
- **Shared standard:** yes — process standard (GOVERNANCE.md).
- **Detectable:** yes — existence check against the stores.

### R-16 — Field errors tied to their fields (30 Nov 2026)

- **Original:** Connect form errors unmarked — one `aria-invalid` in ~99,000 lines; errors not tied to fields.
- **Problem:** a person could not tell which field an error belonged to (WCAG 3.3.1 / 1.3.1 / 3.3.3).
- **Revised:** the shared field-error helper ported from Public's pattern — error tied to its field; summary box "There is 1 problem." / "There are {n} problems."; links named `Label: message`.
- **Reason:** error language is part of the error's fix.
- **Products:** Connect (from Public).
- **Shared standard:** yes — the validation patterns (`patterns/form.validation-*.md`).
- **Detectable:** yes — aria tie checks exist in the build's proof rig.

### R-17 — Cut the words, keep the slot (22 Nov 2026)

- **Original:** SPILL tutorial summaries and walkthrough bodies slated for deletion under R-01.
- **Problem:** the tutorial machinery requires a registry entry for every summary/heading slot; deletion failed the repo check with 20 errors.
- **Revised:** 20 entries stand **empty** — words gone from every screen, slots retained.
- **Reason:** a standard that cannot survive the platform's constraints gets quietly reversed; the empty slot is the honest form.
- **Products:** SPILL.
- **Shared standard:** yes — pattern: cut the words, keep the slot where machinery requires it.
- **Detectable:** yes — the check that forced it already exists (`ops/tutorial-gates.mjs` in SPILL).

### R-18 — Joining questions route to hiring@ (16 Nov 2026)

- **Original:** Public form wording and SPILL wording routing joining/staff questions to directors@.
- **Problem:** the wrong mailbox in public wording.
- **Revised:** all joining/staff/volunteer questions route to hiring@badgersupports.org (16 Nov 2026); SPILL's template footer line: "Questions? Email hiring@badgersupports.org."
- **Reason:** one routing term per kind of question.
- **Products:** Public, SPILL templates.
- **Shared standard:** yes (EMAIL.md §6).
- **Detectable:** yes — address scan.

### R-19 — Legal versions only on an explicit decision (28 Nov 2026)

- **Original:** Connect legal notices re-issued as new versions for ordinary edits.
- **Problem:** members forced to re-agree on unchanged substance.
- **Revised:** members are asked to accept a new version only when Nicholas explicitly says so; an ordinary save edits the current version in place.
- **Reason:** version language is a user-facing act, not an implementation detail.
- **Products:** Connect.
- **Shared standard:** yes (`patterns/policy.update.md`).
- **Detectable:** no.

### R-20 — Quotations are read from the source, never from memory (23 Nov 2026)

- **Original:** SPILL helper descriptions for rows 223–224 as quoted in a build handoff.
- **Problem:** the handoff's quotes were invented — they appear nowhere in Nicholas's spreadsheet and read like shipped code descriptions.
- **Revised:** corrected 23 Nov 2026 against `2SPILL-HELPER-TEXT-REVISED.xlsx`; rule — quote the owner's text from its source file, never from memory.
- **Reason:** quotations are wording too.
- **Products:** process, all products.
- **Shared standard:** yes.
- **Detectable:** yes — quote-vs-source diff.
