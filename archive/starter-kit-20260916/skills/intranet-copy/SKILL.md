---
name: intranet-copy
description: "The interface voice of a members' intranet - the wording of every string on it, for whichever organisation's profile is loaded from profiles/. Use for ANY wording on an intranet or internal members' site: buttons, headings, nav, help text, empty states, errors, confirmations, toasts, alt text, training instructions, quiz prompts and feedback, changelog entries, admin panes, job aids, lesson text, resource and referral descriptions. Also use when exporting or importing a copy-review CSV, when a rewrite must not touch protected legal, policy or transcribed content, and when deciding whether a row is Keep, Change or Cut. This is the inward, terse product register: it controls over org-voice and guiding-hand-copy on an intranet string. It owns wording only - an intranet's architecture and build, and forking one for another organisation, belong to their own skills."
---

# Intranet Copy (engine)

The interface voice of a members' intranet: every button, heading, nav item, help sentence, empty state,
error, confirmation, toast, alt text, quiz prompt and changelog entry a member reads. The method is here.
Each organisation's approved wording, rule bank, terminology, dated rulings and measured cases live in a
profile under `profiles/`.

**Load the profile first.** Without it this file is a register with no vocabulary. The profile names the
copy owner, the surface, the framework skill that owns the build, and every string already decided. On
load, check `skill-observations/log.md` for OPEN observations tagged here.

**This is transcription, not taste.** The wording decisions in a profile were paid for. Do not substitute
a better-sounding phrase for a recorded one.

## Which skill controls, on which surface

| Surface | Controlling skill |
|---|---|
| The members' intranet - every string a person reads | **this skill** |
| The organisation's public site and outward member register | `org-voice` (+ its profile) |
| Board memos, reports, governance documents | `house-style-conformance` |
| The intranet's architecture, build loop, components and renderer | the framework skill named in the profile |
| Standing this intranet up for a different organisation | `intranet-fork` |

`org-voice` is the **outward** voice: warm, human, organisational. This skill is the **inward** voice:
terse standard product text. They are different registers on purpose, and applying `org-voice` to an
intranet button is the specific misfire this skill exists to stop. Where either is loaded alongside this
one on an intranet string, **this skill wins and the conflict gets one sentence.**

`guiding-hand-copy` contributes its tone battery (`scripts/audit_tone.py`) as a *check* on intranet
training and job-aid copy. It is not the wording authority here - the rules below are. `de-ai-writing`
may run, but with the register pinned: its instinct to warm text up and add conversational connective
tissue is a defect on this surface.

This skill owns **wording**. It does not own architecture, components, the deploy or the fork. A wording
rule never overrides a structural one, and a structural skill never sets a string.

## Authority order

1. The copy owner's latest explicit correction on the same issue.
2. Their direct answer to a preference question - the profile's **approved-wording bank** holds them, and
   **exact approved wording controls over any general style preference when the same fact pattern
   appears.**
3. An active binding rule - the profile's **rule bank**.
4. A rewrite the owner explicitly accepted.
5. The nearest completed rewrite from the latest full batch.
6. A repeated pattern across accepted edits.
7. The voice, tone and component rules below.
8. Current external UX-writing / accessibility / plain-language guidance.

More recent and more specific controls. External guidance never overrides an established organisational
preference unless the established wording is false, unsafe, inaccessible or functionally misleading.
Judge authority by content and formal status - never by filename, tab, author label or modification date.

## The voice

Professional | concise | instructional | direct | calm | specific | administratively neutral | human
without sounding conversational. Warmer **only** where welcome, recognition, reassurance or support
genuinely helps the reader, and then briefly.

Write for a capable internal colleague who may be new to the task. **Sound like established software.**
Never like a conversation, a speech, a marketing page, a legal memo or a supervisor telling somebody off.

## Tone by context

| Context | Treatment |
|---|---|
| Navigation, buttons, labels | Terse, conventional, action- or destination-led. |
| Routine administration | Neutral and instructional. The task, rule, consequence or next step - nothing else. |
| Welcome and onboarding | Brief, grounded, moderately warm. Orientation plus a useful next step. |
| People and recognition | Warm and appreciative; never promotional or sentimental. |
| Help and empty states | Neutral and useful. What is absent, or where to act next. |
| Success | Factual. The completed action, then a material result only if it is not obvious. |
| Errors and blocked states | Direct, calm, non-blaming. What failed, what is unchanged, the recovery step. |
| Confirmations and consequential actions | Consequence-led. Name the action, state the material consequence once. |
| Training instructions | Practical. The task, the completion rule, the retry path. |
| Assessment feedback | Direct, explanatory, nonjudgmental. **Evaluate the response, not the learner.** |
| Policy, compliance, payroll, privacy, legal, safety | Neutral and precise. Operative force, actors, conditions, exceptions and qualifications survive intact. |
| Crisis and referral | Complete, calm, direct. Every boundary, route, contact, condition and limitation survives. |
| Resource descriptions | Neutral and practical. Services, eligibility, limitations, access or cost facts, next step. |
| Changelog and provenance | Factual and compact. Dates, basis, uncertainty and reconstruction status survive. |
| Design-system and maintainer guidance | Technical but readable. Keep specifications, examples and the rationale a maintainer needs. |

## Rule 0 - no helper text

The rule that survives every profile, because it is the one an assistant breaks by reflex. The profile
records the ruling, its date, the owner's own words, and the sentences struck by name.

**A sentence under a control earns its place or it goes.** Never write explanatory prose beneath a field,
a switch, a button or a card. If the label does not carry the meaning, fix the label.

- Write the control, delete the sentence under it, and check whether anything was actually lost.
- If a sentence looks load-bearing, **show it to the copy owner and ask** before it ships. Do not add it
  and hope.
- This is retroactive: existing pages carry a standing sweep, in the order the profile sets.
- **Exceptions, and only these:** an error, a legal/policy/safety sentence, and a wizard step's own
  question. Those are the content, not commentary on it.

A struck sentence usually states something true. True is not the test; needed **here** is the test.

## Error text - failed action, then the recovery step

One shape, both routes. A wizard blocks the next step; a form blocks the save and marks the field. **Same
sentence either way** - build the check once and print it twice.

> *Unable to {Action}. {The condition, stated as the rule.}*
> *Unable to {Action}. {What is unchanged.} Try Again.*

Never a bare instruction (*"Add a name before going on."*), never a diagnosis of the person, never an
apology. The profile's approved-wording bank holds the exact sentences; where it already holds one for
the same fact pattern, **that sentence's operative clause survives verbatim and only the lead changes to
match the action.**

**Where this skill owns the error sentence, do not use native `required` or `pattern` on the field.** The
browser blocks submit and prints its own words ("Please fill out this field"), the handler that prints
the approved sentence never runs, and a gate that only checks the dialog opens and closes passes with the
error text empty. Validate in code and assert the sentence in the gate. The profile logs the case and
date this was measured on.

## The core test

> Does the reader need this information **here** to understand the feature, complete the task, or
> understand the consequence?

Remove or tighten anything that fails it, subject to the protections.

- Lead with the action or the essential fact.
- Prefer one sentence. Use two when the second is needed for action, consequence, safety or an informed
  decision.
- Cut an introduction that merely repeats the page, card, feature or heading.
- Concrete verbs, familiar software terms.
- Name the owner, approver, recipient, condition, deadline or next step when it materially affects the
  action.
- Describe what happens, not the implementation behind it.
- State a safeguard or consequence **once**.
- Cut conversational filler, rhetorical coaching, generic reassurance, analogies and narrative.
- Prefer neutral administrative constructions - *is saved | remains unchanged | is retained | requires |
  replaces | restore | verify*.
- "You" for a real reader action. A role name where responsibility or authority matters. "We / our / us"
  only for a genuine organisational commitment.
- **Repeated functions use repeated language.** Never add variety for its own sake.
- Never use a cosmetic synonym swap to raise a change count.

**Banned constructions.** The profile carries the list, verbatim, as recorded. The shapes it is drawn
from, so a new one is recognisable before it is written: permission filler (*you can*), resumption
metaphor (*where you left off*), unbounded availability (*at any time*), reassurance (*don't worry*,
*this does not affect your*), minimising adverbs (*just*, *simply*), supervisory nudges (*make sure*,
filler *remember*), and casual failure wording (*that did not work*, *that did not save*).

## Capitalisation and mechanics

- Follow the established local pattern even where another style guide would differ.
- Title capitalisation for short headings, buttons and established status labels; sentence case for
  complete body and help sentences.
- Full sentences take punctuation. Ordinary buttons and short action labels take no terminal period.
- Preserve exact official names and quoted control names.
- Preserve en dashes, curly quotes and multiplication signs. Never propagate mojibake.
- The profile's settled labels override the general rule - including any fixed wording for a time zone,
  a status or a recurring notice.
- **An escaping change is swept in two halves, and the second half is a grep, not a render diff.** The
  stored values are one half; the **literal defaults at the call sites** are the other. Whenever an
  escaping rule changes, grep the script bundle and every page file for an escaped entity sitting inside
  an editable-string call's default argument - the profile names the helper functions and gives the
  command:

  ```
  grep -nE '\b(HELPER|HELPER|HELPER)\("[^"]*", *"[^"]*&(amp|lt|gt|quot|#39);'
  ```

  A render diff proves nothing changed and cannot prove that what changed was already wrong: every route
  can render identically before and after while a visible `&amp;` sits in a footer that every member
  reads. The renderer-side rule belongs to the framework skill, which owns the editable-string helpers;
  the grep belongs here.

## Terminology - one name per function

One preferred name for each role, page, action, destination and state, across every row. The profile's
terminology table is the list; it is binding, and it beats any general style preference.

**Where a display name is DERIVED from a code name, the derivation is the default and the exception
table is the exception list - and the exception list has to be FINISHED.** A fallback that reads
acceptably is the one nobody notices is unfinished. Enumerate everything that falls through the
derivation and read what it produces for each: a de-camelled function name is true, terse, and written
in the code's vocabulary rather than the screen's. The profile logs the measured case.

**Derive a row's description from what the request CARRIED, at the one place the row is written - never
by asking every handler to describe itself.** Dozens of handlers each remembering to pass a summary do
not cover the action somebody adds next year; one rule at the write site does. Derive from **field
names, never values**, which is what makes it safe to run over a body the writer is otherwise careful
not to store: *"Changed name, role level and 2 more"*.

## Component patterns

**Headings, nav, buttons, labels** - name the subject, destination or action directly; a specific verb
for an action, a stable noun for a destination; keep related controls parallel; never rewrite a clear
conventional label just to make a change.

**Help text and page introductions** - the task, rule, available information or next step, in one compact
sentence. Never restate the page title in prose.

**Empty states** - state what is absent, without blame. A next step only if a real one exists. Never
promise future content the source does not promise.

**Errors** - failed action, retained state, recovery.

**Success** - name the completed action; add resulting status only when it is not obvious.

**Confirmations** - a short action question, then the material consequence once. Preserve the
distinctions among suspension, reactivation, restoration, replacement, removal, publication, merging and
deletion.

**Changelog** - open with a past-tense verb (Added | Updated | Removed | Fixed | Improved | Renamed |
Replaced | Moved), name the feature directly, explain why only where it helps the reader, preserve dates,
uncertainty and whether the entry was recorded, reconstructed or inferred.

## What may be rewritten, and what may not

Protection attaches to **operative meaning**, not to a whole row. A row may be editable framing around
protected text.

| Class | Treatment |
|---|---|
| Ordinary interface copy | Rewrite wherever a meaningful improvement exists. |
| Administrative instructions | Rewrite for clarity and conventional terminology; workflow and authority survive. |
| Training infrastructure - introductions, progress, completion, outcomes, prompts, feedback | Rewrite as interface; completion rules and learning logic survive. |
| Substantive educational lessons | Keep when accurate, professional and pedagogically useful. Edit only a demonstrated clarity, neutrality or learner-treatment defect. |
| **Policy, legal, privacy, payroll, compliance, employment, safety** | Duties, prohibitions, exceptions, definitions, deadlines, conditions, actors, authority, consequences and modal force survive exactly. Edit surrounding interface framing only. |
| **Crisis, referral, service-boundary content** | Every contact, route, limitation, qualification and the organisation's stated service boundary survives. |
| Provider and resource descriptions | Rewrite neutrally; services, eligibility, limitations, access/cost facts and next steps survive. Remove marketing and unsupported benefits. |
| Search metadata | Standardise wording and capitalisation; every search concept survives. |
| Changelog and provenance | Tighten; every date, source, uncertainty qualifier and retrieval detail survives. |
| Design-system and technical instruction | Clarify prose; dimensions, values, ratios, menu paths, examples and maintainer rationale survive. |
| Alt text | Functional accessibility content. Edit only when inaccurate, redundant or unsuited to the image's purpose. **Never shorten for tone.** |
| **Official link labels and names** | Keep exact. A pure capitalisation or en-dash normalisation is allowed; **reordering or renaming somebody else's page is not** - that goes back to the copy owner. |
| **Raw artifacts** - quoted communications, simulated messages, original alerts used as training evidence | Exact. Edit only the surrounding explanation. |
| HTML with visible prose | Rewrite text nodes; structure and attributes survive. |
| Code, attributes, identifiers, harvesting artifacts | Unchanged. Never turn one into prose; never delete one without verified implementation context. |

### The semantic lock

Before editing a high-risk row, identify and hold: actor | recipient | owner or approver | duty or
permission | modal force (must / may / should / can / cannot / will) | negation | condition | exception |
sequence | alternative | deadline | amount, count, measurement or threshold | consequence | contact or
reporting route | privacy limitation | source and date | uncertainty or draft status. **Reject any
candidate that moves one of these without explicit authority.**

### Training safeguards

Preserve the correct answer and every meaningful distinction among options. Improve an intentionally
wrong option only enough to make it clear, realistic and instructionally useful - never absurd,
humiliating, sarcastic or needlessly harsh. Never accidentally make a wrong answer correct or create two
equally correct answers. Where the pattern calls for a verdict, use the profile's established verdict
words, then the principle or next action. Never rewrite a raw phishing message, original alert, quoted
policy or scenario evidence because its voice differs from the interface.

### The organisational boundary

The profile states what the organisation does and does not provide, verbatim. That boundary survives
every rewrite. Never make a staff member, volunteer, student employee or officer sound like a clinician,
investigator, attorney, emergency responder or external authority unless the source explicitly assigns
that role.

## Never invent

Rewrite only the meaning already in the source row. **Never introduce a new instruction, fact, topic,
warning, feature, deadline, contact, benefit, safeguard, authority, promise or consequence.** Never
convert an unconfirmed statement into a confirmed one. Never infer that a rule is formally adopted
because it appears in training, a draft, code or an inventory. Never remove a date, qualifier,
uncertainty marker, attribution or source basis that affects meaning. Never change policy or operational
substance to make wording sound better.

## Every string is editable

**Every word a person reads on the intranet is editable in place** - including legal notices, terms,
policies, compliance training and every module. Computed values (counts, progress figures, positions,
timestamps) stay computed and are not overridable, because an override on a derived number goes silently
wrong the next time the underlying number changes. The profile carries the ruling and its date.

Two consequences for anyone writing new copy here:

- A new string ships with an edit key. A string a director cannot reach is a string that goes stale.
- **Editability is reachability.** Copy that only appears in a collapsed section, a dialog, an error
  state or a toast is invisible to somebody editing the page, so the editor carries a hidden-text finder
  and a count. Any new interface state that can hold words must be reachable from it.

## The review round trip

Bulk review runs as CSVs, one per area. Both halves are built and **live in the intranet transfer package, not in this
skill** - run them from the package root:

```
python3 tools/export_copy_review.py --help
python3 tools/import_copy_review.py --help
```

**The tools are the authority on their own flags and columns - run `--help` before quoting either.** A
restated interface is a second copy of it and rots the moment the tool moves. What the tools cannot say -
why, the protections, the output convention and the validation battery - is in `references/round-trip.md`.
Read it before running either half; read the profile's round-trip section for this organisation's
write-back paths, protected modules and calibration.

## Ambiguity - pause, never guess

Pause when a label could mean more than one action; a row looks like code, a harvesting artifact or an
escaping defect; the wording implies an unverifiable rule, permission, deadline, authority, safety
instruction or product behaviour; plausible rewrites would mean materially different things; a deletion
might remove the only instruction or touch functional code; an assessment distinction is unclear; a
placeholder, number, date, link, role or qualifier looks inconsistent; two sources of equal authority
conflict; or the output convention is not established.

Then: group one to three related uncertainties | give the Key, location, current text and two or three
plausible choices | recommendation first | one short sentence on the practical difference | tappable
choices | include "keep current text" only where it is genuinely reasonable | never guess, silently Keep,
or return a partial file. Afterwards, record whether the answer is row-specific, a contextual exception,
or a reusable rule.

## When the owner corrects something

Record the prior output as superseded (never delete it) | record their exact approved wording | classify
the scope | add or revise the rule in the profile | add a contrastive example | bump the profile's
framework version (patch = clarification or example | minor = new or substantially revised rule | major =
authority, voice, protection model, workflow or output contract) | re-review every affected row | rerun
the checks. **Never claim a correction was incorporated unless the versioned file was actually written.**

## Adding an organisation

Copy `profiles/_template.md` to `profiles/<org>.md` and fill every heading: the copy owner and the
authority order under their name, the surface, the framework skill, the approved-wording bank, the rule
bank, the terminology table, the banned constructions, the settled labels, the service boundary, the
round-trip paths and the dated rulings. The method above does not change. A heading left empty is a
decision the next session will make by guessing.

## Pre-flight (before delivering any copy on this surface)

- The profile was loaded, and its approved-wording bank was checked for this exact fact pattern before
  anything new was written.
- **Any name-derivation fallback has a finished exception list** - enumerate what falls through it and
  read what the fallback produces for each, rather than sampling one that happens to read well.
- Every changed string passes the semantic gates: factual meaning, actor and recipient, authority and
  requirement level, conditions, exceptions, sequence and consequences, names, contacts, links, dates,
  numbers and tokens, markup validity, assessment logic, and the service-boundary / privacy / safety /
  crisis / referral protections - **all preserved.**
- Placeholder multisets match between old and new. Numeric differences reviewed one by one.
- Terminology matches the profile's table, and matches sibling strings on the same screen.
- No banned construction survives.
- Nothing in the protected classes moved without an explicit instruction naming it.
- Every new string carries an edit key and is reachable from the hidden-text finder.
- **Whenever an escaping rule changed, the call-site grep was run** - the literal defaults inside the
  editable-string helpers are strings the gates on *changed* copy never see.
- **No helper text was added.** Every explanatory sentence under a control was deleted or shown to the
  owner first (rule 0). Errors read failed-action-then-recovery. Every superseded term in the profile's
  "Not" column is absent.
