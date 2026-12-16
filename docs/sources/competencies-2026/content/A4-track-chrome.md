# A4 · Track chrome, sittings and the build map

The front matter, the breaks, the closing, and how the 22 lessons map onto the site's existing
module shape. Everything here is verified against `repo/` on 2 August 2026, not taken from a status
document.

---

## The shape this ships in

`repo/modules/compliance.json` is the model, and the competencies track is authored the same way as
`repo/modules/competencies.json`.

**Track level:** `id · title · subtitle · purposeTitle · purposeHtml · ackTitle · ackHtml ·
ackButton · ackNote · modules[] · inPersonNote · standardTitle · sittingsNote`

**Module level:** `id · title · blurb · photo · minutes · sections[] · related · cites · outcome ·
inPersonCount · accent · standard · quiz[]`

**Section level:** `id · title · mode · html · activity · cites · steps`

The six modules are the six modules in the spine. **Each lesson becomes a `section`.** The lesson
title is `section.title`, the transcribed body is `section.html`, and the **Changed from 2024** block
is stripped — it is a build record, not content.

**No `source` field.** D47: *"Get rid of the transcribed note on the compliance training too."* Done
in the same session — `compliance.json`'s provenance line was removed and it is the only module that
had one. Neither track carries an origin note.

---

## Front matter

The three 2024 guides each open with a welcome, a paragraph on breaks, a skill count and a contact
address. **One welcome now, not three**, built from their sentences.

**Title:** Listening and Leadership Competencies
**Subtitle:** Optional Training: Listening and Leadership Competencies

**purposeHtml**, from the three welcomes:

> Active and empathetic listening is crucial for creating a supportive environment where Badgers feel
> comfortable sharing. Strong listening skills build trust, foster connections, and ensure peers feel
> heard.
>
> Your role is pivotal in creating a supportive and empathetic environment where Badgers feel
> comfortable sharing their experiences and emotions. This guide outlines key skills that will help
> you effectively facilitate discussions, build rapport, and support your group members.
>
> Your journey is not just about guiding others, but also about developing your own abilities to
> create a positive and uplifting environment. Read through the skills, reflect on the examples, and
> engage with the checks for understanding.

**Skill counts.** Every 2024 count was wrong (§7B-D2, D3, C18: *"seven (9) skills"*, *"eight (8)"*,
and no count at all in the third). The track states a true one: **22 skills across six modules, ten
checks for understanding.** Recount at build time; do not carry this number forward on trust.

**Contact.** `directors@badgersupports.org`, replacing `bsndirectors@gmail.com` in all three guides
(§7B-D5). It is a shared organisational account.

**No scope note.** D19 and D23: the track is a skills track and says nothing about what it does not
cover.

**Corrected.** Part 1's welcome had three group meeting times spliced mid-word into its opening
sentence — *"As a p1) Thursdays 4:30pm-5:30pm … eer leader"* (§7B-D1). The sentence is repaired and
**the meeting times do not go into `repo/`, which is public.**

---

## sittingsNote and the breaks

The 2024 guides say the same thing about breaks, word for word, in all three welcomes. It carries
over as the `sittingsNote`:

> Breaks are crucial for maintaining well-being and focus. Facilitating discussions can be
> emotionally taxing. We've included breaks in this guide to help you recharge. Step away, clear your
> mind, and return refreshed. Taking care of yourself is as important as supporting others.

Plus the site's own line, which is already true of this track: *each module remembers where you
stopped.*

**Four sittings, three break pages.** D30: the 2024 break text carries over word for word; only the
two outside links come out.

| Break | After | 2024 text | Change |
|---|---|---|---|
| 1 | Module 1 | *"Hey there! It's important to take breaks to recharge and keep yourself feeling good. We've set aside some time for you to relax and clear your mind."* Then The Wiki Game. | The invitation stays. **The Wiki Game link comes out** — Rule 5 wants every link real and checked, and it is an outside site |
| 2 | Module 3 | *"Take a moment to pause and reflect on what you've learned so far. To clear your mind and recharge, consider taking a short walk or practicing a few minutes of deep breathing. When you're ready, come back and continue."* | **Nothing. This one has no link.** |
| 3 | Module 5 | *"It's important to take breaks and give your mind a rest."* Then Eye-Spy. | The line stays. **The Eye-Spy link comes out.** |

Breaks 1 and 3 lose a sentence each — the one that only existed to introduce the game. Nothing else
in them changes.

---

## standardTitle and the six outcomes

`standardTitle`: **What you should be able to do afterwards**

| Module | `standard` |
|---|---|
| 1 · Listening | You can tell which level you are listening at, and move yourself to the one the moment needs. |
| 2 · Attending and rapport | You can make someone feel it is safe to start talking, before they have said anything difficult. |
| 3 · Reflecting and validation | You can show someone you heard them, and find out straight away if you heard them wrong. |
| 4 · Questions | You can ask something that gets a paragraph back instead of a word, and know when not to ask at all. |
| 5 · Harder moments | You have something to do when a conversation stops moving. |
| 6 · Closing a conversation | You can end a conversation somewhere, rather than having it stop. |

---

## inPersonNote

The compliance track uses this to say what is covered live rather than online. This track has
**one** such item: Member's Reality's judgment about when you do not accept someone's account of
their situation, which the 2024 authors deliberately left to in-person training (§7B-D12, D32).

`inPersonCount` on module 3 is **1**. Everything else is 0.

---

## Photos

D48: reuse what is already on the site. `repo/assets/img/` holds cleared campus marks with no people
in frame, no UW logos and no Bucky.

| Module | `photo` |
|---|---|
| 1 · Listening | `carillon-red.png` |
| 2 · Attending and rapport | `union-red.png` |
| 3 · Reflecting and validation | `bascom-red.png` |
| 4 · Questions | `observatory-red.png` |
| 5 · Harder moments | `redgym-red.png` |
| 6 · Closing a conversation | `arch-red.png` |

All six are existing assets already shipping on the site. **Nothing new is photographed, and no
photo-compliance pass is needed.** Confirm each filename against `repo/assets/img/` at build time.

---

## Closing

The 2024 guides end with a congratulations line, an exit-form link, a feedback link and a home link.

**The exit-form goes** (§7B-D15). It was the 2024 completion mechanism and the site replaces it with
tracked completion and a badge. Nothing in the finished text may still tell someone to fill in a form.

**The congratulations line stays**, merged from the three:

> Peer Leaders are essential to the mission of Badger Supports. Your expertise and dedication make
> our work as a peer-support network possible.

*"Badger Support Network"* becomes **Badger Supports** here and in two other places (§7B-D6).

**No acknowledgements** (D12). **No year stamp from 2024** — the site's own "last updated" is the only
date (§7B-D7).

---

## Requirements: what changed in the code today

**The empty "Facilitation basics" requirement was removed from `repo/modules/training.json`** (D49).
It was assigned to Wellness & Support, due 1 October, and had **no module behind it** — a requirement
nobody could complete. Three requirements remain: `compliance`, `brand`, `skills-guide`.

The track ships **open and un-required**. Making it required is a row a director adds from the admin
panel, scoped by area with a due date — the mechanism D25 asked for already exists and is already in
use by the other three.

**Verified, not trusted:** the renderer reads only `assign`, `due` and `module` on a requirement row.
There is no optional flag. A row in `requirements` is required, which is why the empty one had to come
out rather than be pointed at this module.

---

## The A4 sweep

Run over the lesson text **above** each file's `## Changed from 2024` heading. Those blocks quote the
retired words on purpose.

| Check | Expect |
|---|---|
| `Badger Support Network` | 0 |
| `bsndirectors@gmail.com` | 0 |
| `Confrontation` | 0 |
| `Non-Verbal` as a heading | 0 |
| exit-form instruction | 0 |
| Any real person's name | 0. **The fictional members stay** — Alex, Casey, Jordan, Sara, Mike, Jamie, Taylor |
| Thursday meeting times | 0 |
| Anchored comments `[a] [b] [c]` | 0 |
| Exploration questions opening can/could/would/do/does/did/is/are/have/has/will/should | 0 **outside the three excluded populations** |
| The eight exempt phrasings | **present and intact** |
| The deliberate wrong answers in checks 2 and 4 | **present and intact** |

**A sweep that reports zero hits on the last two rows has eaten the wrong answers.** Assert their
presence; do not only assert the absence of the others.

Extend the existing retired-words gate rather than building a sibling — `CLAUDE.md` and the framework
skill both hold the line that no gate is added unless one retires. Confirm the gate exists before
extending it; it is still marked trusted in §3 of the master prompt.
