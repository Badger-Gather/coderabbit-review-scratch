# Master Prompt: Listening and Leadership Competencies

Paste this into Claude Code, opened at the root of the BSS Intranet Transfer package. It runs as
an iterative, session-by-session process — one session per phase, one deliverable per exchange.

**This is not session-start reading.** `RUN.md` carries **Q29**, a self-contained queue item added
2 August 2026 that tells you what is being built without opening this file. Come here when you pick
Q29 up, and read this once. Do not summarise it back into `RUN.md`.

Everything below the divider is the prompt.

---

## 1. Your role

You are my training designer and build partner for **Listening and Leadership Competencies** — one
optional, tracked training track on `home.badgersupports.org`, open to anyone in Badger Supports.

Two deliverables, in this order:

- **Phase A — the content.** Settled Markdown lessons in `docs/competencies-2026/content/`, ready
  to be poured into the site. This is the slow part and it happens first.
- **Phase B — the module.** The track built and live on the intranet, with per-person completion
  and a badge.

## 2. Why this exists

In 2024 the Wellness & Support and Operations Directorate wrote three guides — Listening
Competencies, and Leadership Competencies Parts 1 and 2. They are good, they are the only written
record of how this organisation teaches peer support, and **they are going away.** Nicholas's
ruling of 1 August 2026: *"No one will see the 2024 docs after, it will all live in the intranet."*

That makes completeness the first-order requirement. Nothing in §7 may be dropped silently. If a
skill, an example or a check for understanding does not survive the rebuild, it is because a row in
§7 says so and gives the reason.

The second-order requirement is that the advice be consistent. **The three guides contradict each
other, and themselves, in at least nineteen places** — several times on the same sentence, judged
effective in one document and ineffective in another. Someone who reads them today and follows the
wrong side gets it wrong in a real conversation with a real student. §6 is the resolution of those
conflicts and it is the most important section in this document.

**Effort posture: deep task, thorough beats fast.** There is no deadline. Quality is the
constraint. Do not invent urgency — the Resource Finder holds the build queue, and this track waits
its turn by Nicholas's own ruling.

**Success looks like:** a member of any directorate sits down, works through the track in three or
four sittings, is checked as they go, finishes with a badge on their profile — and a director can
see who has done it. And nothing the 2024 authors wrote was lost getting there.

## 3. What already exists, and what you must verify

| Fact | Status |
|---|---|
| The three 2024 source documents, at `docs/competencies-2026/sources/` | Placed there by the session that wrote this prompt, 1 Aug 2026. Plain-text exports of the Google Docs. **Not clean — see §7B-D1** |
| `RUN.md` at the package root | **Verified 1 Aug 2026: 112,862 bytes.** It was 56 KB on 30 Jul — it doubled in two days. Do not add to it (D18) |
| `BUILD-STATE.md` | **Verified 1 Aug 2026: 235,402 bytes.** Read the top 30 lines. Never the file |
| The intranet has tracked training, quick checks, badges and a July reset | **Trusted, not verified.** Confirm against `repo/` before designing to it |
| A retired-words gate exists that scans label positions only | **Trusted, from project memory, not verified.** Confirm before extending it |
| **Badges are deferred** | **Verified 2 Aug 2026 in `RUN.md`.** Phase 13 is deferred, its catalogue needs Nicholas's approval before any wiring (ask A057, "Waiting on a person"), and *"a shelf that cannot be earned is worse than no shelf."* **This blocks B1's badge half — see §8-B1.** It does not block Phase A |
| Year-scoped badges archive on 1 July | **Verified 2 Aug 2026 in `RUN.md`,** Phase 13's deferred block: *"Year-scoped badges archive on 1 July — simulate it."* This half-answers §11 question 2 |

The last two rows are marked trusted because the session that wrote this prompt did not open the
code — it was told to read only the three source documents. **Verify each against `repo/` before you
build on it.** A state document is authoritative about decisions and only indicative about
implementation. Previous passes on this project have shipped precise wrong numbers inherited from
status files; assume some claims here are among them and check rather than trust.

**The line references in §7 and §7B were verified against the plain-text exports on 1 August 2026**
and every one of them landed. They will not survive re-export from Google Docs. If you re-export,
re-derive them.

## 4. Authorities

- **Content authority — the only source of facts, skills and examples:** the three files in
  `docs/competencies-2026/sources/`. **No content beyond these three documents plus the decisions
  in §5 and §6.** A skill, statistic or technique these lack is flagged to Nicholas, never supplied
  from general knowledge. This is the constraint most likely to be broken quietly, because peer
  support is a well-documented field and the temptation to "improve" a lesson with outside material
  is constant. Resist it.
- **Structure and platform authority:** the `badger-intranet-framework` skill, then `repo/` source.
- **Style authority:** `style.badgersupports.org`; the `org-voice` and `guiding-hand-copy` skills;
  the formal-vocabulary ruling deployed 1 August 2026. Public-site wording is transcribed, never
  paraphrased.
- **Pedagogy authority:** the `training-module-design` and `student-development-training` skills.
  Load both before writing a single lesson. `student-development-training` in particular is the
  defence against dressing this up with learning styles, growth mindset or generational framing —
  none of which the 2024 authors used and none of which belong here.
- **Governing rules:** `CLAUDE.md` at the package root. Its Rules 1–6 bind every session.

## 5. Decided — do not re-open

Eighteen decisions from five interview rounds with Nicholas on 1 August 2026. Where he answered in
his own words rather than choosing an option, his wording is quoted and it governs.

| # | Decision |
|---|---|
| D1 | It lives as a module on the intranet. Not a Google Doc, not a standalone page. |
| D2 | All three 2024 guides are rebuilt into **one** track, not three modules. |
| D3 | Audience is **anyone in Badger Supports**, not only Wellness & Support. |
| D4 | Same scale as 2024 — the full skill set, 60–90 minutes, split into sittings. Not a trimmed highlights version. |
| D5 | On normalizing: **both positions stand, governed by a timing rule.** See §6-C1. |
| D6 | On "can": **the rule is kept and every example is fixed.** See §6-C2 and D17. |
| D7 | Part 2's Redirection becomes **Refocusing**. Listening's Redirection keeps its name. **"Confrontation" is dropped entirely.** |
| D8 | **Substantially amended 2 August 2026 by D31 and D32 — only the split survives.** ~~Calling In / Calling Out written out with examples~~ → ships as its two 2024 definitions, nothing added. "Non-Verbal" **is** split into **Body Language** and **Verbal Nods**. ~~Member's Reality written including its hard edge~~ → ships as its four 2024 sentences, which already say it. |
| D9 | **Neutral core, PSG examples kept.** Teach each skill in language that works for a director in a one-on-one or someone at a tabling event; use the existing group scenarios as the worked examples. Do not rewrite Alex, Casey, Jordan, Sara, Mike, Jamie or Taylor out of the material. |
| D10 | Completion is tracked **and** earns a badge on the member's profile. |
| D11 | Multiple-choice checks are **auto-graded**, and every wrong answer keeps its 2024 explanation. Open reflection prompts stay, clearly marked as unscored. **No pass bar** — it is optional training. |
| D12 | **No acknowledgements.** Verbatim: *"No need to credit them."* Dr Kathy Wierzchowski and Adri Allman are not named. Neither is any other individual. The module carries no acknowledgements block at all. It also may not imply outside review — see §6-C12. |
| D13 | The track is called **Listening and Leadership Competencies**. |
| D14 | **Content first, module later.** Author the text now while the Resource Finder holds the build queue; assemble the module afterwards. |
| D15 | Build sessions run in **Claude Code**, in the project folder. Ship literal commands to paste. |
| D16 | The 2024 Google Docs are not carried forward, not linked, not maintained. Verbatim: *"No one will see the 2024 docs after, it will all live in the intranet."* No printable copy, no redirect, no archive link in the module. |
| D17 | The "can" rule governs **exploration questions only.** Invitations, confirmations and "have you considered" prompts are a **named exception with their own short explanation**, so a reader does not mistake them for an oversight. |
| D18 | ~~No queue row until the other sessions are done.~~ **Lifted 2 August 2026** — *"this can join the queue now, I want it to join the content writing start."* **Q29 is in `RUN.md`** and the content phase starts immediately, in parallel with Q12. The module phase still waits for Q12 to finish. |

### Round 5 and 6, 2 August 2026 — D19 to D33

| # | Decision |
|---|---|
| D19 | **The track is a skills track.** Verbatim: *"This is just skills, all of the crisis training is somewhere else."* No crisis, confidentiality or referral content. The gap raised in A1 is closed by this and is not a gap. |
| D20 | **One competencies badge is approved**, ahead of the rest of the Phase 13 catalogue. Super-admin owned, awarded on completion, profile only, no leaderboard or counts, archived 1 July. **B1's blocker is cleared.** |
| D21 | **The C5 merge stands** — one lesson, four techniques under Part 1's own definition of Reflecting. |
| D22 | **C11 and C16 are resolved by sequence and ownership.** A suggestion offered after the feelings have been explored, and offered as one option among the member's own, is fine. A suggestion offered instead of listening is not. **Both 2024 keyed answers survive.** |
| D23 | **The track says nothing about what it does not cover.** No scope line, no pointer, no note. |
| D24 · D27 | **TRANSCRIBE. This governs every remaining lesson.** Verbatim: *"Try to find language similar to the rest of the training, the goal is try and preserve the words as they are written, don't try and invent new things, keep the tone and voice."* The 2024 sentences carry over as written. Change **only** what a ruled contradiction, a §7B defect, the "can" rule, or the organisation's name and address forces. Every change is declared in a **Changed from 2024** block at the foot of the lesson file, with the old wording and the reason. Nothing is altered silently. The first A1 draft rewrote the teaching in a different voice and was replaced. |
| D25 | **Whether the track is required is an admin setting**, not a fixed property. Verbatim: *"Give an option to set whether or not it is required in admin."* Default optional. **Check `repo/` first — the intranet already has training tracks and requirements, so use the existing mechanism rather than building a second one.** |
| D26 | **Completion persists; the badge archives on 1 July.** Nobody repeats the track. The year badge archives with every other year-scoped one. |
| D28 | Lesson names come from the 2024 vocabulary. Module names are plain nouns, since the guides had no modules and there is nothing to preserve. |
| D29 | **D7 stands.** Refocus survives the preserve-the-words instruction, because a specific ruling outranks a general principle. |
| D30 | **The break pages keep their 2024 text word for word.** Only the two outside links come out. Part 1's break has no link and is untouched. |
| D31 | **Calling In and Calling Out ship as their two 2024 definitions.** Nothing added. A short true section beats a long invented one. |
| D32 | **Member's Reality ships as its four 2024 sentences.** They already say the hard part: feelings always, the account itself depends on the situation. Deliberately unresolved, because the judgment depends on the room. |
| D33 | **Lesson names are short verbs.** Verbatim: *"the skills should be 'Validate' and not 'knowing how to validate' — that's why too wordy and doesn't fit the quick skimmable nature this needs to be."* Build the verb from the 2024 word wherever one exists: `Validation` → **Validate**, `Reflecting` → **Reflect**. Three lessons have no verb form and are flagged ⚑ in the spine for a strike. |

### Round 7, 2 August 2026 — D34 to D41. Nothing is open after these.

| # | Decision |
|---|---|
| D34 | Norming's lesson is **Say they're not alone** — Part 2's own wording at L80. Not "Norm" (jargon), not "Normalize" (the word both guides warn against using with a member). |
| D35 | **Nth Degree keeps its 2024 name** — a named technique with no verb, and "Ask the worst case" would drop the most-likely step that makes it work. **"What does support look like?" becomes Support each other.** |
| D36 | **The 29 DOs and DON'Ts keep their 2024 nouns.** The verb rule reaches lessons, not the reference card. "Place the Event in Time or Sequence" and "Agreement and Disagreement" survive intact. |
| D37 | The track stays **Listening and Leadership Competencies**. A track title is not a skill label. |
| D38 | **The six module names stand:** Listening · Attending and rapport · Reflecting and validation · Questions · Harder moments · Closing a conversation. Plain nouns above verb lessons, so a heading reads as a heading. |
| D39 | **The eighth "can" exemption is granted.** Part 1 L214's *"do you want to talk about it?"* is an invitation, the same shape as the General Opening. The exempt table in §6-C2 has eight rows. |
| D40 | **The Basic Listening Techniques card is one page**, in the 2024 order. No split, no regrouping. |
| D41 | **The two viewpoint items in LC-Q2 stay, and the question/key mismatch is fixed** (C19). Assuming someone's politics or religion is the skill being tested, both are keyed as the wrong answer, and cutting them would leave only the easy cases. Pick one word and use it in both places. |

## 6. The conflicts, and how they are resolved

Twenty rows. **Three were ruled by Nicholas (C1, C2/D17, C3); one follows by implication from a
ruling (C12); the other sixteen are yours to resolve as work product.** Resolve them in the text.
Six of them return as drafted alternatives for Nicholas to strike — that list is §10, and showing
him two drafted sentences to choose between is not a question round.

Most rows quote both sides. Four (C5, C7, C11, C12) are structural rather than textual and are
described instead.

### C1 — Normalizing · RULED

- **Part 1, Validation lesson** (Part 1 L59): *"Do not say, 'It is normal' or 'It is common,' as a
  member's feelings or actions may not be, and this can make them feel dismissed."*
- **Part 1's own Validation answer key** (L95–96) marks *"A lot of people feel this way, it's the
  typical wisco-experience!"* **ineffective**: *"By generalizing / normalizing the member's
  experience and labeling it as typical, this response can make the member feel their unique
  struggles are being minimized."*
- **Part 2, Norming lesson's worked example** (L83), presented as the model of doing it right:
  *"I get it, starting here can be really tough. A lot of people feel the same way. What
  specifically has been difficult for you?"*
- **Part 2, Norming Good Phrases** (L84): *"It is understandable," "It is common," "It is
  reasonable."*

Be precise about what does **not** conflict, because an earlier pass of this document got it wrong
and a later session will be tempted to repeat the error. The Norming/Reframing **check** does not
endorse commonality phrasing: its best answer is Response B, which uses *"It's understandable"*
(L104, L146), and Response A — which norms by commonality — is marked ineffective for the critique
tacked onto it, not for the norming (L141). Both guides also independently say **avoid "It is
normal"** (Part 1 L59, Part 2 L86) and both endorse **"It is understandable"** (Part 1 L57, Part 2
L84). They agree there. Do not "fix" it.

**Ruling:** both stand, governed by timing. Normalizing lands as dismissal when it is the first
thing out of your mouth and lands as relief once the person feels heard. Teach it as one rule with
both 2024 examples preserved, each labelled with *when*. Part 1 already gestures at this in its own
"Nuance!" note (L60) — build the rule out of that sentence rather than inventing one.

### C2 / D17 — "Can" makes a question closed · RULED

- Part 1 (L254–255): *"Adding the word 'can', makes a question closed,"* with *"Can you tell me why
  you thought that?"* as a negative example.
- Part 1's own answer key (L294–295) marks *"Can you tell me more about how that made you feel?"* as
  a **good** open-ended question. The same sentence also appears in the learner-facing question line
  (L262), appended to the prompt — it is not answer-key-only.
- Part 2 (L215) opens its Appropriate Questions list with *"Can you tell me more about that?"*

**Ruling:** the rule is kept, and it reaches **exploration questions only** — questions whose job is
to open someone up. Rewrite those. Three populations are **excluded** and must survive untouched:

1. **The exempt phrasings** below — invitations, confirmations and prompts. Each gets a one-line
   explanation in the finished text so nobody reads it as an oversight.
2. **Deliberate negative examples.** L1-Q3 keys *"Did that make you feel upset?"*, *"Do you want to
   talk more about that?"* and *"Are you feeling better now?"* as **bad** (Part 1 L263–267);
   LC-Q2 keys *"Is your boyfriend giving you a hard time?"* and *"Are you talking about your gender
   identity?"* as **ineffective** (Listening L119, L125). D11 requires every wrong answer to keep
   its 2024 explanation. Rewriting these destroys the check.
3. **Words spoken by the member**, not the leader.

| Source | Exempt phrasing | Why |
|---|---|---|
| Listening DO 3, General Opening (L224) | "Is there something you'd like to talk about?" | An invitation. A command-form opener is heavier than the moment wants |
| Listening DO 9, Comparison (L242) | "Has anything like this ever happened before?" | A factual check that precedes the open follow-up |
| Listening DO 13, Exploration (L257) | "Could you describe that further?" | A request for permission to go deeper |
| Listening DO 14, Clarification (L260) | "Could you explain that a little more?" | Same |
| Listening DO 14, Clarification (L260) | "Are you saying that…?" | A confirmation. Its whole job is to be answerable yes or no |
| Listening DO 18, Plan of Action (L273) | "Have you considered what you might do if this happens again?" | A prompt, not a probe |
| Part 2, Appropriate Questions (L220) | "Have you considered what options you have?" | Same |
| Part 1, Reflecting example 2 (L214) | "do you want to talk about it?" | An invitation, same shape as the General Opening. **Granted at D39** |

One DO example is **not** exempt: Listening DO 8, Description of Feeling, offers *"What does it feel
like when you…"* and *"Can you describe the pain?"* (L239). The first is already open; rewrite the
second.

**How many.** Fifty-three quoted questions across the three files open with can / could / would /
do / does / did / is / are / have / has / will / should. Nine are the exempt phrasings. Eight more
are negative examples or member speech. That leaves roughly **thirty instances across about
twenty-two distinct sentences** to rewrite. **This count was derived once and has not been checked
twice — re-derive it in A4 and report your number.**

Two rewrite targets that are easy to miss:

- Part 1's Open-Ended check, item 1 — currently keyed good and currently starting with "Can."
  Rewrite the item; keep it keyed good. **And see §7B-D8: that check is misnumbered, so fix the
  numbering in the same pass or the rewrite lands on the wrong item.**
- Part 2's Nth Degree check (L188, L200) — the leader asks *"Well, have you prepared enough?"* and
  the answer key critiques only the missing most-likely-outcome step. Under this ruling the closed
  question is also a defect and the key must say so.

### C3 — "Redirection" names two skills, one of which has three names · RULED

- **Part 2's Redirection** (L172–178): naming a circular conversation and refocusing it. Its own
  check calls the same skill **Confrontation** (L179).
- **Listening's Redirection** (DO 11, L247–251): handing a question back so the member answers it —
  *"What do you think is the best thing to do?"*

**Ruling:** Part 2's becomes **Refocusing**. Listening's keeps **Redirection**. **"Confrontation" is
dropped** — the word does not appear anywhere in the finished track.

### C4 — Approval versus praising someone for speaking up · WORK PRODUCT

- Listening DON'T 2, Approval (L278–279): *"Indicating that what the member says or feels is good
  limits their expression and may cause them to seek praise rather than explore their feelings."*
- Part 1, Validation (L69–70): *"It is also helpful to validate the member for sharing… 'What you
  are going through sounds difficult, but it is great that you decided to speak today.'"*

**Resolve as:** praise the **act** of speaking, never the **content** of what was said. Write the
distinction into both places so neither reads as contradicting the other. → §10

### C5 — Four skills that are nearly the same skill · WORK PRODUCT

Reflecting (Part 1 L201) · Reflecting Feelings (Part 2 L45) · Paraphrasing (Part 2 L36) ·
Restatement (Listening DO 10, L244). Four entries, four sets of examples, one underlying move with
different amounts of interpretation layered on. The 2024 authors were already unsure where the
boundary sits: **Listening's own answer key scores "Reflecting Feelings" as if it were one of the
eighteen DOs** (L385, L406), and it is not.

**Resolve as:** one lesson — *Saying it back* — with four named moves along a scale from repeating
the words to naming the feeling underneath. Every 2024 example survives, attached to its move. This
is the single biggest structural decision in the content phase. → §10, before anything downstream.

### C6 — "Focusing" names two skills · WORK PRODUCT

- Listening DO 12, **Focusing** (L253–254): one subject at a time, after someone has vented.
- Part 2, **Focus / Mindfulness** (L225–231): setting your own defensiveness aside when someone is
  angry at you.

**Resolve as:** apply the C3 principle — rename the one that is not doing what the word says.
Listening's Focusing keeps the name. Part 2's needs a new one describing staying steady under
attack. → §10

### C7 — "Norming" names two things inside one document · WORK PRODUCT

Part 2 teaches **Norming** as a skill (L75) and also teaches Tuckman's stage called **Norming**
(L130), meaning something different. Worse, the Tuckman block (L116–138) physically sits between the
Norming/Reframing check's question (L98–105) and its answers (L139–147). Resolve by naming Tuckman's
stages as Tuckman's throughout **and** moving the frameworks out of the check.

### C8 — Reassurance is forbidden but Norming reassures · WORK PRODUCT

- Listening DON'T 1 (L275–276) bans *"I wouldn't worry about that," "Everything will be all right."*
- Part 2 Norming (L78): *"we use norming to assure them they are not alone."*

**Resolve as:** name what separates them — reassurance predicts the future, norming reports the
present. Write that line into both sections. See also C13, which is the sharper version of this.

### C9 — Persistent Questioning is forbidden but Appropriate Questions supplies six · WORK PRODUCT

Listening DON'T 6 (L290–291) warns that too many questions make someone defensive and that silence
often beats another question. Part 2 (L215–220) hands the reader six questions. Resolve by pairing
the list with the silence rule explicitly, so the six read as options, not a sequence.

### C10 — Agreement/Disagreement is forbidden but Reframing offers a rival reading · WORK PRODUCT

- Listening DON'T 5 (L287–288) bans turning the conversation into your view.
- Part 2 Reframing (L97): *"How do you feel about the possibility that she confronted you because
  she truly cares about you and wants to support you?"*

**Resolve as:** Reframing offers a possibility for the member to weigh and never asserts one. The
2024 example already does this; make it explicit.

### C11 — Do not give solutions, but do help build a plan · SUBSTANTIVE, WORK PRODUCT

This is not presentational. The two guides key structurally identical moves in opposite directions:

- Listening (L408) marks *"What do you feel about joining a new club or group to meet people?"* —
  a suggestion the member never raised — **Effective**, filed under Suggest Cooperation and
  Encouragement to Evaluate.
- Part 2 (L245, L277–278) marks *"Why don't you try using a planner to organize your time better?"*
  **ineffective**: *"provides a solution without first exploring Casey's feelings… comes off as
  prescriptive."*

**Resolve as:** ownership plus sequence — a suggestion offered *after* the feelings have been
explored and offered as one option among the member's own is different from a suggestion offered
instead of listening. State the sequence explicitly; do not pretend both texts already say it. See
also C16.

### C12 — What the module may claim about review · RULED BY IMPLICATION

D12 removes the acknowledgements. The module therefore **must not state or imply that University
Health Services, The Support Network, or any outside party reviewed this material.** It carries a
plain "last updated" stamp and nothing more. If Nicholas later obtains a review, that is a fact to
add then. Removing the names also satisfies `CLAUDE.md` Rule 5 — `repo/` is public and those are
real people.

### C13 — Part 1 keys "You're not alone" ineffective; Part 2 prescribes it · WORK PRODUCT

- Part 1 answer key (L101–102): *"You're not alone; everyone goes through this kind of thing, I know
  you'll get through it"* → *"Why it's not effective: … it can inadvertently minimize the member's
  current feelings by suggesting that their experience is common."*
- Part 2 Norming (L78, L80): *"we use norming to assure them they are not alone"* / *"let them know
  they are not alone."*

This is the most direct collision in the whole set — the same six words, banned in one guide and
prescribed in the other. Resolve it under C1's timing rule, and say so in both places.

### C14 — Part 1 forbids "I understand" and then keys a model answer built on it · WORK PRODUCT

- Part 1 (L245): *"Avoid saying 'I understand' or 'I know how you feel,' as you can only know how
  you would feel in that situation."*
- Part 1's own keyed-correct model response (L226, L229): *"I understand that you feel inadequate
  and have always struggled with self-confidence"* → labelled a correct use of Member's Reality.

Inside one document, two pages apart. Resolve by distinguishing *"I understand how you feel"* from
*"I understand that you feel"* — the first claims their experience, the second reports it — or by
rewriting the model answer. Either way, say which.

### C15 — Part 1's key praises a validation for doing two things Part 1 bans · WORK PRODUCT

Part 1 (L109) explains why an effective validation works: *"It validates their emotions and
**normalizes** their reaction"* and *"**reassures** them that it is okay to feel that way."*
Normalizing is restricted at L59; reassurance is Listening DON'T 1. Resolve alongside C1 and C8 —
the finished text cannot praise a move in one breath and ban it in another.

### C16 — Part 1 endorses giving advice; Part 2 forbids it · WORK PRODUCT

- Part 1 (L235), listing what good peer support looks like: *"Providing practical advice or tips for
  managing interview stress."*
- Part 2 (L207): *"People rarely want advice, even when they ask for it… Providing unsolicited
  solutions can prevent the member from exploring their feelings and reaching their own
  conclusions."*

Resolve with C11, in one place, not two.

### C17 — A validation-first rule that exists in one answer key only · WORK PRODUCT

Listening (L151–152) marks *"What kind of assumptions do they make about your background?"*
**ineffective — "Jumps into questioning without validation."** But Part 2 supplies six bare
questions with no validation step (L215–220), and Part 1's key marks the bare question *"What are
some of the challenges you've been facing recently?"* **good** (L308–309). Either validate-before-
questioning is a rule and belongs in the lesson text, or that one key item is wrong. Decide which.

### C18 — Both leadership guides misstate their own skill counts · WORK PRODUCT

- Part 1 (L13): *"There are **seven (9)** skills in Part 1"* — self-contradictory in one clause.
- Part 2 (L9): *"There are **eight (8)** skills in Part 2"* — the document carries ten named skill
  headings plus two frameworks.
- Listening (L7) gives no count at all: *"multiple large and small skills."*

The finished track states counts that are true, or states none. Never inherit these.

### C19 — Three answer keys misquote their own questions · WORK PRODUCT

Each one breaks the item-to-key binding that D11's auto-grading depends on:

| Guide | Question says | Key says |
|---|---|---|
| Listening L131 / L156 | "a **conservative** on a liberal campus" | "a **moderate** on a liberal campus" |
| Listening L358 / L404 | "That's a **dumb** idea" | "That's a **stupid** idea" |
| Part 1 L75 / L85, L95 | "A lot of people feel this way, it's the typical wisco-experience!" | "…feel this way, **so** it's the typical…" |

Fix the question text, not the key, unless the key's wording is better. The Listening item is also
the only check item in the whole set that names a political position — handle it with the
viewpoint-neutral standard the organisation already applies.

### C20 — "Reflecting Feelings" is scored as a Listening DO although it is not one · WORK PRODUCT

Listening's key (L385, L406) files effective answers under *"DOs - Reflecting Feelings"*. Reflecting
Feelings is a Part 2 skill, not one of the eighteen. This is evidence for C5's merge and it also
means **the eighteen-DO list is not as closed as §7 presents it.** Resolve with C5.

## 7. Coverage index — every skill, and where it lands

**If you cannot find something you were asked for, it belongs in this table. Say so rather than
working around it.** A missing row is missing work. At the end of Phase A every row reads DONE or
carries a written reason from Nicholas.

### From Listening Competencies (6 skills, 4 supporting entries, 3 checks)

| ID | Skill | Source lines | Lands in |
|---|---|---|---|
| LC-0 | Front matter — welcome, how to use it, the breaks rationale, the count, the contact address | 1–13 | A4 |
| LC-1 | Levels of Listening — Level 1, Internal | 22–29, 49–61 | A2 |
| LC-2 | Levels of Listening — Level 2, Focused | 31–34, 66–71 | A2 |
| LC-3 | Levels of Listening — Level 3, Global | 35–39, 72–77 | A2 |
| LC-3b | **Why the levels matter** — setting group norms in the first session, most facilitation happens at Level 2, new members start at Level 1, Levels 2 and 3 overlap | 40–47 | A2 |
| LC-4 | Non-Judgmental Listening | 98–113 | A2 |
| LC-5 | Basic Listening Techniques — the 18 DOs | 213–273 | A2, as a reference card |
| LC-6 | Basic Listening Techniques — the 11 DON'Ts | 274–312 | A2, same card |
| LC-B | Break page — The Wiki Game | 162–168 | A4 (external link goes, break stays) |
| LC-Z | Closing — exit-form, Provide Feedback, Back to Home, the thank-you | 449–459 | A4 (see §7B-D15) |
| LC-Q1 | Check: Levels of Listening, 3 scenarios | 80–97 | A4, unscored reflection |
| LC-Q2 | Check: Non-Judgmental, 5 A/B pairs | 114–159 | A4, auto-graded |
| LC-Q3 | Check: Basic Techniques, 3 scenarios × 3 | 339–408 | A4, auto-graded |

The 18 DOs by name, none of which may vanish into a summary: Acceptance (minimal encouragers) ·
Unconditional Invitation · General Opening · Encouragement to Continue · Place the Event in Time or
Sequence · Silence · Make Observations · Description of Feeling · Comparison · Restatement ·
Redirection · Focusing · Exploration · Clarification · Encouragement to Evaluate · Suggest
Cooperation · Summarization · Plan of Action.

The 11 DON'Ts: Reassurance · Approval · Rejection · Disapproval · Agreement and Disagreement ·
Persistent Questioning · Challenging · Defensiveness · Requesting Explanations · Putting Down
Feelings · Using Denial.

### From Leadership Competencies Part 1 (9 skills, 5 supporting entries, 3 checks)

| ID | Skill | Source lines | Lands in |
|---|---|---|---|
| L1-0 | Front matter — welcome, breaks rationale, the count, the contact address | 1–15 | A4 (see §7B-D1) |
| L1-1 | Voice Tone — volume, pitch, tone | 18–41 | A3 |
| L1-2 | Validation | 52–70 | A1 (carries C1) |
| L1-3 | Rapport — the 5 builders | 168–192 | A3 |
| L1-4 | Member's Reality | 194–200 | A3 (D8 — write the hard edge) |
| L1-5 | Reflecting | 201–216 | A1 (folds into C5) |
| L1-6 | Calling In | 239–240 | A3 (D8 — write it out) |
| L1-7 | Calling Out | 241–242 | A3 (D8 — write it out) |
| L1-8 | "Non-Verbal" → **Body Language** + **Verbal Nods** | 243–246 | A3 (D8 — split; carries C14) |
| L1-9 | Open-Ended Questions | 247–260 | A1 (carries C2/D17) |
| L1-S | **"What does support look like?"** — what *other members* do: share similar experiences, offer practical tips, encourage, remind someone of past successes, offer a mock interview. **Teaching content, not a check** | 232–238 | A3 (carries C11/C16) |
| L1-B | Break page — walk, deep breathing. **No external link to remove** | 118–123 | A4 |
| L1-Z | Closing — exit-form, link to Part 2, Provide Feedback, Back to Home | 316–322 | A4 (see §7B-D15) |
| L1-C | Anchored comments left in the export — the source of two of D8's three instructions | 330–334 | A4 (see §7B-D13) |
| L1-Q1 | Check: Validation, 7 items | 71–109 | A4, auto-graded |
| L1-Q2 | Check: Reflecting + Member's Reality + Rapport (Alex) | 217–231 | A4, unscored reflection |
| L1-Q3 | Check: Open-Ended Questions, 7 items | 261–309 | A4, auto-graded (see §7B-D8) |

### From Leadership Competencies Part 2 (12 skills, 3 supporting entries, 4 checks)

| ID | Skill | Source lines | Lands in |
|---|---|---|---|
| L2-0 | Front matter — welcome, breaks rationale, the count, the contact address | 1–11 | A4 |
| L2-1 | Attending | 30–35 | A3 |
| L2-2 | Paraphrasing | 36–44 | A1 (folds into C5) |
| L2-3 | Reflecting Feelings | 45–52 | A1 (folds into C5) |
| L2-4 | Norming | 75–86 | A1 (carries C1, C8, C13) |
| L2-5 | Reframing | 87–97 | A3 (carries C10) |
| L2-6 | Nth Degree | 159–171 | A3 |
| L2-7 | Redirection → **Refocusing** | 172–178 | A1 (carries C3) |
| L2-8 | Avoid being "Solution Focused" | 205–211 | A3 (carries C11, C16) |
| L2-9 | Asking Appropriate Questions | 212–224 | A3 (carries C9, C17) |
| L2-10 | Focus / Mindfulness → renamed | 225–231 | A3 (carries C6) |
| L2-11 | Kolb's experiential learning cycle | 116–126 | A3 |
| L2-12 | Tuckman's stages of group development | 127–138 | A3 (carries C7 — must move out of L2-Q2) |
| L2-B | Break page — Eye-Spy | 150–156 | A4 (external link goes, break stays) |
| L2-Z | Closing — exit-form, Provide Feedback, Back to Home, the thank-you | 291–294 | A4 (see §7B-D15) |
| L2-Q1 | Check: Attending + Paraphrasing + Reflecting Feelings | 53–74 | A4, unscored reflection |
| L2-Q2 | Check: Norming + Reframing, 3 options | 98–105 **and** 139–147 | A4, auto-graded |
| L2-Q3 | Check: Refocusing + Nth Degree, 2 scenarios | 179–202 | A4, unscored reflection |
| L2-Q4 | Check: Solutions + Questions + Focus, 4 options | 238–278 | A4, auto-graded |

**Totals — count them yourself before trusting these.** 27 skill entries (6 + 9 + 12), becoming 28
once "Non-Verbal" splits. 12 supporting entries: three sets of front matter, three breaks, three
closings, the Levels-of-Listening rationale, the "What does support look like?" teaching block, and
the comment block. 10 checks for understanding. One 29-item reference card. After the C5 merge folds
four skills into one and the DOs and DON'Ts become a single card, expect roughly **24 lessons**, not
28 — B1's rationale is written against that number.

## 7B. Defect register

Mechanical faults in the sources. Every one is fixed silently in the rebuild unless marked
otherwise; none needs a decision from Nicholas.

| # | Defect | Where |
|---|---|---|
| D1 | **The Part 1 welcome is corrupted.** Three group meeting times are spliced mid-word into the opening sentence: *"As a p1) Thursdays 4:30pm-5:30pm / 2) Thursdays 5:30pm-6:30pm / 3) Thursdays 6:30pm-7:30pm / eer leader, your role is pivotal…"* Repair the sentence. **The meeting times are live scheduling data and do not go into `repo/`, which is public** | Part 1 L3–6 |
| D2 | "There are seven (9) skills in Part 1" | Part 1 L13 |
| D3 | "There are eight (8) skills in Part 2" — there are ten, twelve with the frameworks | Part 2 L9 |
| D4 | "**Preach** out to your Director Team" | Part 2 L10 |
| D5 | Contact address `bsndirectors@gmail.com` → `directors@badgersupports.org`. **Treat that as a shared organisational account** | Part 1 L14, Part 2 L10, Listening L10 |
| D6 | Organisation named "Badger Support Network" → **Badger Supports** | Listening L4, L453; Part 2 L292 |
| D7 | Year stamps "Last Edited: August 21st 2024" and "2024-2025" | Part 1 L328, L331; Part 2 L300, L303; Listening L459 |
| D8 | **The Open-Ended check is misnumbered.** Item 1 is stranded inside the prompt sentence, so the question list runs 1–6 while the answer key runs 1–7 — every item is off by one. **Fatal for auto-grading.** Fix before C2's rewrite lands on the wrong item | Part 1 L262–268 vs L294–309 |
| D9 | The Theoretical Frameworks block sits between a check's question and its answers | Part 2 L116–138 |
| D10 | "Non-Verbal" is a heading whose every example is a spoken sound → D8 splits it | Part 1 L243–246 |
| D11 | Calling In and Calling Out have a definition and nothing else → D8 finishes them | Part 1 L239–242 |
| D12 | Member's Reality defers its hard edge to in-person training → D8 writes it, with a pointer | Part 1 L200 |
| D13 | **Three anchored comments left in the export**, two of which are the only source for D8's instructions, and two of which contain real personal names. Remove the comments; keep what they instruct | Part 1 L332–334 |
| D14 | Unresolved links throughout: exit-form, Provide Feedback, Back to Home, Eye-Spy, The Wiki Game, the Part 2 cross-link. `CLAUDE.md` Rule 5 — every link real and checked | all three, closings and breaks |
| D15 | **"Please fill out this exit-form for verification of completion" is the 2024 completion mechanism.** D10 and D11 replace it with tracked completion and a badge. Make sure nothing in the rebuilt text still tells someone to fill in a form | Listening L450, Part 1 L316, Part 2 L291 |
| D16 | Real personal names in material headed for a public repo — the acknowledgements (D12 removes them) and the comment authors (D13) | Part 1 L327, L332–333; Part 2 L299; Listening L458 |

### The original asks

| Nicholas asked for | Section |
|---|---|
| "create a master prompt" | This document |
| "to create this optional skills training" | §8, phases A1–B4 |
| "for Wellness & Support" | §2 and D3 — authored by W&S, opened to the whole organisation |
| "Read only the project files" | §4 — the three sources are the sole content authority |
| "interview me as many times as you want to get this right" | §5 — five rounds, eighteen decisions |

## 8. Phases

One phase per session. One visible deliverable per session, or the session reports itself failed —
`CLAUDE.md` Rule 2 binds here, and a session that produced only notes, structure or tooling says so
plainly rather than calling it progress.

### Phase A — the content (runs now, alongside the Resource Finder)

Output lands in `docs/competencies-2026/content/`. Plain Markdown, one file per lesson. No site
code in this phase.

**A1 — The spine and the four contested lessons.**
Deliver: the lesson order for the whole track; the C5 consolidation drafted as a real lesson; and
four lessons written in full — Validation, Norming, Open-Ended Questions, Refocusing.
Accept when: C1, C2/D17 and C3 are each resolved in the text with the ruling visible · C13, C14 and
C15 are resolved wherever they touch those four lessons · the C5 lesson exists as prose, not a plan ·
every entry in §7 has a named home in the lesson order · nothing in the four lessons comes from
outside the three sources.

**A2 — The listening block.**
Deliver: Levels of Listening (all three levels **and** LC-3b), Non-Judgmental Listening, and the
29-item DOs and DON'Ts reference card.
Accept when: all 18 DOs and all 11 DON'Ts appear by name with their 2024 examples, as amended by C2 ·
C8, C9, C10, C17 and C20 are resolved in the text · the seven exempt phrasings from §6-C2 survive
verbatim, each with its exception noted · LC-3b's four points — group norms, Level 2 is where
facilitation happens, new members start at Level 1, Levels 2 and 3 overlap — all appear · the card
is usable as a standalone page someone would open mid-week.

**A3 — The leadership block.**
Deliver: every remaining Part 1 and Part 2 skill, including the three finished sections (D8), the
renamed one (C6), and L1-S.
Accept when: Calling In and Calling Out each have a what, a why, a how and at least two examples ·
"Non-Verbal" is gone, replaced by Body Language and Verbal Nods · Member's Reality states plainly
when you do **not** accept someone's account of reality, and points to in-person training for the
rest · Kolb and Tuckman sit somewhere that is not inside another lesson's check · L1-S is taught as
content, not filed as a check · C6, C7, C11, C16 and C18 are resolved.

**A4 — Checks, framing and the full pass.**
Deliver: all ten checks rebuilt per D11; the front matter, breaks, sitting boundaries and closing;
the neutral framing pass (D9); and a mechanical sweep of the whole content set.
Accept when:

- Every multiple-choice check auto-grades, and every wrong answer keeps its 2024 explanation.
- **§7B-D8 is fixed** — the Open-Ended check's items and key are numbered the same.
- **C19's three question/key mismatches are fixed.**
- The reflection prompts are present and visibly unscored; there is no pass bar.
- No **exploration** question in the content set opens with can / could / would / do / does / did /
  is / are / have / has / will / should. The three excluded populations named in §6-C2 — exempt
  phrasings, deliberate negative examples, member speech — are checked to be **intact**, not swept.
  A sweep that reports zero hits has almost certainly eaten the wrong answers.
- Zero instances of "Badger Support Network", "bsndirectors@gmail.com", "Confrontation",
  "Non-Verbal" as a heading, the exit-form instruction, or **any real person's name**. The fictional
  members — Alex, Casey, Jordan, Sara, Mike, Jamie, Taylor — stay (D9). So does every fictional
  scenario. This check is about real people only.
- No Thursday meeting times anywhere (§7B-D1) and no anchored comments (§7B-D13).
- The breaks survive; the external game links do not. Part 1's break has no link to remove — do not
  report removing one.
- §7 and §7B read DONE on every row.

The sweep is a one-off script in `ops/`, not a new gate. `CLAUDE.md` and the framework skill both
hold the line that no gate is added unless one retires. If the retired-words gate already exists and
can be extended to cover the content directory, extend it; do not build a sibling.

### Phase B — the module (only when Nicholas says the Resource Finder is done)

**B1 — Thin slice, deployed.**
Deliver: **one** lesson live on the real site, end to end — its page, one auto-graded check,
completion recorded against a real person, the badge awarded. Nothing else.
Accept when: a real member account can open it, finish it, and the completion and badge both appear
where a director would look. Deployed, not local.

**B1 is blocked on a decision, and the blocker is in `RUN.md`, not here.** D10 promises a badge.
Phase 13 — Badges is deferred and its catalogue must be approved by Nicholas before anything is
wired; a competencies badge is exactly the auto-rule case Phase 13 describes, keying on a
completion the backend already holds, but it is still a catalogue entry and still needs his
approval. **Take this to him at the start of B1, not the end.** Two ways through: he approves a
single competencies badge ahead of the rest of the catalogue, or he rules that the track ships
with tracked completion only and the badge follows when Phase 13 runs. Either is fine; guessing is
not. If he chooses tracked-completion-only, D10 is amended in this document and in Q29 the same
session, and the module carries no badge-shaped placeholder.

This is first even though the content is already written and it would feel faster to pour every
lesson in at once. The reason, stated so a later session does not helpfully reorder it: a batch that
cannot be released has unbounded feedback time on everything inside it, and every defect in the
track's plumbing — the badge, the completion record, the July reset — is a plumbing defect that two
dozen lessons will hide rather than reveal. **Anything not deployed is reported as unbuilt, never as
done.**

**B2 — The listening block on the site.**
**B3 — The leadership block on the site.**
Accept both when: every lesson from the matching Phase A file is live, the checks grade correctly,
and the track's progress display reflects reality after a partial completion and a resumed one.

**B4 — Track polish and go-live.**
Deliver: the jump list, the sitting boundaries, the reference card as its own page, the port-ready
pass, and the go-live check.
Accept when: the whole track can be completed in one sitting or four without losing progress ·
`repo/` carries nothing that violates Rule 5 · the module states no outside review (C12) · Nicholas
has clicked through it himself.

## 9. How to work

- **Start with status, end with status.** `BUILD-STATE.md`'s top 30 lines at the start. Q29's
  `State:` block in `RUN.md` is where this track's status lives, and updating it is a closing step,
  not an optional one. `BUILD-STATE.md` was deliberately left untouched on 2 August 2026 because
  other windows were open on a 235 KB file; write to it only when the lock is clear.
- **Edit the real files, rebuild the preview.** `repo/` is the only edit surface in Phase B. The
  preview is generated and hand-edits to it silently do nothing.
- **Two verification tiers, and the split is the point.** Tier 1 always, unasked: the fold plus
  `parity`, `portready`, `drift`, `coverage`, `placeholders` — about 1.5 seconds combined, or 25
  seconds via `node ops/check.mjs`. Tier 2 is roughly 35 minutes and runs **only when Nicholas
  asks.** Offer it in one sentence and wait. Anything Tier 2 did not cover is reported **untested**,
  never as passing.
- **A gate's result is its stdout, not its exit code.** Several print real findings and exit 0.
- **Grep the source before building on a documented claim.** State documents are authoritative about
  decisions and only indicative about implementation. Two rows in §3 are marked trusted for exactly
  this reason.
- **Any claim that something does not exist must name the file that would contain it** and confirm
  that file was read. This document's own first draft asserted a conflict that the source did not
  contain, because a quotation was attributed from memory instead of checked — see C1.
- **Verify with evidence.** Every claim tied to an actual result — gate stdout, a screenshot you
  looked at, a query you ran. Unverified means say so.
- **Use a fresh-context verifier at each phase boundary**, briefed to break the work rather than
  confirm it, and **tell it what it can and cannot see.** An agent given part of the tree reports
  confident false absences. Spend the marginal checking budget on a different reader, not another
  self-authored check.
- **Pause only for:** anything destructive or irreversible, anything that spends money, a real scope
  change, or a decision that is genuinely Nicholas's. A deploy costs 15 credits — batch the work and
  tell him before deploying. Otherwise run end to end.
- **Question budget: at most two per session**, beyond the §10 veto items, which are mandatory and
  do not count. If the three sources or this document already answer it, it is not a question.
- **Scope discipline.** The simplest thing that works well. If delivering a phase honestly needs
  more than its acceptance criteria describe, name each addition, name the decision in this document
  that forces it, and say what breaks without it.
- **Reply format is part of the deliverable.** Plain words, no file names or commands inside the
  explanation, and **3–5 numbered steps for Nicholas at the end, never more than five**, with any
  commands in a fenced block below them.
- **Close every session by asking what belongs in a skill.** Did anything this session paid for —
  a defect class, a reproduction recipe, a correction from Nicholas, a gotcha that cost real time —
  belong in a skill or in project memory rather than only in a log? Name what is changing, or say
  "nothing" in one line. The observation queue is already far over its ceiling: close entries, do
  not add them.

## 10. Work product that comes back for approval

These return as **drafted text with alternatives**, for Nicholas to strike or pick. They are not a
question round and must not be sent as one — show him the real sentences.

**Every item on this list was closed across three interview rounds on 2 August 2026. Do not
re-open any of them.** C5 merge → D21 · the C6 name → **Stay calm**, from Part 2's own *"Stay calm
and attentive"* · Calling In/Out → D31 · Member's Reality → D32 · C11 and C16 → D22 · the breaks →
D30 · the three ⚑ names → D34 and D35 · the eighth exemption → D39 · the module names → D38 · the
card labels → D36 · the track name → D37.

**One thing still returns as work product, and it is not a question.** The C4 wording — praising the
act of speaking rather than the content — is written into the Validate lesson and needs its
one-line counterpart on the Basic Listening Techniques card's **Approval** entry. Draft it, show it
in the A2 delivery, and carry on unless Nicholas strikes it.

**A2 is unblocked. Nothing else on this track is waiting on him.**

## 11. Open questions

**None. Both were closed on 2 August 2026.**

1. ~~Does completing this track count toward required W&S training?~~ → **D25.** It is not a fixed
   property at all. Required-versus-optional becomes an admin setting, defaulting to optional, so W&S
   can rule later without a rebuild. Check `repo/` for the existing training-requirement mechanism
   before building a second one.
2. ~~What happens on 1 July?~~ → **D26.** Completion persists, the badge archives.

**Your question budget is therefore two per session, all of it discretionary.** If the three sources,
§5, §6 or §7B answer it, it is not a question. Bring §10 items back as drafted text instead.

## 12. Your first task

Read the three files in `docs/competencies-2026/sources/`. Read §5, §6, §7 and §7B. Then deliver
**A1**.

Before you write a lesson, re-check the two trusted rows in §3 against `repo/` and tell Nicholas in
one plain sentence what you found. This document has already been through one adversarial pass,
which found roughly thirty defects in a draft that had been checked — including a misattributed
quotation, two wrong line ranges and two acceptance criteria that contradicted the decisions they
were meant to enforce. All of those are fixed. **Assume some survive.** Verify, do not trust.

Do not ask clarifying questions before starting. Eighteen decisions are recorded above; if something
feels unspecified, it is either in §6, in §10 as your call, or in §11 as a known gap.
