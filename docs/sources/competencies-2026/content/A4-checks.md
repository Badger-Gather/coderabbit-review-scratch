# A4 · The ten checks

All ten 2024 checks for understanding, rebuilt per D11: multiple choice auto-grades and every wrong
answer keeps its 2024 explanation; the open reflection prompts stay and are visibly unscored; there
is no pass bar.

Authored against the site's existing quiz shape, verified in `repo/modules/compliance.json` on
2 August 2026:

```
{ "id", "q", "options": [...], "answer": <index>, "why", "whyWrong", "src" }
```

---

## One schema change is required, and D11 forces it

`whyWrong` is a single string. Four of the 2024 checks give a **different explanation for each wrong
option**, and D11 says every wrong answer keeps its 2024 explanation. One string cannot carry three.

**Change:** `whyWrong` accepts either a string (every existing quiz keeps working, unchanged) **or**
an array the same length as `options`, where the entry at the correct index is ignored. Backward
compatible, roughly a five-line renderer change, no migration.

Without it the choice is losing four sets of 2024 explanations or writing one blended string that
answers choices the reader did not make. Both are worse.

---

## Auto-graded — six checks

### 1 · Validation (L1-Q1, seven items) → lesson 3.2 Validate

The 2024 form is *"which of these are effective validations?"* over seven statements, each with its
own explanation. **Each statement becomes its own two-option question**, which is the only mapping
that preserves all seven explanations exactly.

Options for every item: `["An effective validation", "Not an effective validation"]`

| # | Statement | Answer | 2024 explanation, verbatim |
|---|---|---|---|
| 1 | "It sounds like you're really overwhelmed with everything going on. That must be tough." | Effective | "This statement acknowledges the member's feelings of being overwhelmed and validates their experience by recognizing the difficulty they are facing. It shows empathy and understanding, making the member feel heard and supported." |
| 2 | "This might be something you're blowing out of proportion, but it's good you shared." | Not | "This statement invalidates the member's feelings by suggesting they are overreacting. While it acknowledges the act of sharing, it undermines the legitimacy of their emotions, making the member feel dismissed." |
| 3 | "A lot of people feel this way, it's the typical wisco-experience!" | Not | "By generalizing / normalizing the member's experience and labeling it as typical, this response can make the member feel their unique struggles are being minimized and not taken seriously, which can discourage further sharing." |
| 4 | "You're feeling really anxious about this, and it's affecting your sleep. That's understandable." | Effective | "This response validates the member's anxiety and the impact it is having on their sleep, showing that their feelings are legitimate and understandable. It conveys empathy and reinforces that their emotions are reasonable given the situation." |
| 5 | "I think you're overreacting a bit, but I understand it's hard." | Not | "This response explicitly tells the member that their reaction is excessive, which invalidates their feelings. Even though it attempts to show understanding, the initial statement can cause the member to feel judged." |
| 6 | "It's clear that this situation is making you frustrated. It's okay to feel that way." | Effective | *See the change below* |
| 7 | "You're not alone; everyone goes through this kind of thing, I know you'll get through it." | Not | "While this response aims to provide reassurance, it can inadvertently minimize the member's current feelings by suggesting that their experience is common and implying that it is not as significant." |

**Fixes applied.**

- **§7B-D7** — item 3's question text and its answer key disagreed by one word (*"feel this way, it's"*
  against *"feel this way, so it's"*). The question's wording stands in both.
- **C15** — item 6's 2024 explanation credited the statement with *"reassures"* and *"normalizes"*,
  two moves the same guide restricts, so the explanation contradicted the lesson four pages earlier.
  Rewritten to name what the sentence actually does: **"This statement acknowledges the member's
  frustration and accepts it as a reasonable reaction. It validates their emotions without telling
  them how the situation turns out."** The verdict is unchanged.
- **C13** — item 7 keeps its verdict, and its explanation gains one clause naming the five words that
  make it fail: **"…and because 'I know you'll get through it' predicts an outcome nobody knows."**
  That is the tense test from lesson 5.1.

### 2 · Non-Judgmental Listening (LC-Q2, five paired responses) → lesson 1.2

The 2024 framing stays: *"During a peer-support group session, a member named Taylor shares various
personal challenges."* Five statements from Taylor, each with two peer-leader responses. **Each pair
becomes one question**; options are the two responses verbatim, `answer` is B in every case.

| # | Member says | A (ineffective) | B (effective) | 2024 explanations |
|---|---|---|---|---|
| 1 | "I'm having trouble with my partner." | "Is your boyfriend giving you a hard time?" | "Tell me more about what's been going on with your partner." | A: "Assumes the partner's gender." · B: "Uses inclusive language without assumptions." |
| 2 | "I feel like my religious views are not respected by my classmates." | "It must be tough being a Christian on campus." | "That sounds really tough. Share more about what's been happening and how it's affecting you." | A: "Assumes the member's religion." · B: "Invites sharing without assumptions." |
| 3 | "I'm really struggling with my identity and how others perceive me." | "Are you talking about your gender identity?" | "That sounds challenging. Tell me more about what you're experiencing." | A: "Assumes the nature of the identity struggle." · B: "Acknowledges the challenge without assumptions." |
| 4 | "I get really frustrated when people make assumptions about my background." | "What kind of assumptions do they make about your background?" | "It must be frustrating to feel misunderstood. Tell me more about what assumptions people are making and how it affects you." | A: "Jumps into questioning without validation." · B: "Validates frustration and invites sharing." |
| 5 | "I'm feeling really isolated because of my political beliefs." | "It must be hard being a conservative on a liberal campus." | "It sounds like you're feeling isolated. Would you like to share more about your experiences and how we can support you?" | A: "Assumes the member's political beliefs." · B: "Acknowledges isolation without assumptions." |

**Fixes applied.**

- **C19 / D41** — item 5's question said *"conservative"* and its key said *"moderate."* **The
  question's word stands: conservative.** Both viewpoint items survive; each is keyed as the
  ineffective response, which is the whole point of the check.
- **C2** — four B responses opened with *"Tell me more"* rewritten from *"Can you tell me more."*
  Item 5's *"Would you like to share more…?"* is an invitation and stays as written.
- **C17** — item 4 is the only place in all three guides where validate-before-questioning appears as
  a rule. It stands, and lesson 3.2 now carries the principle so it is not left in one answer key.

### 3 · Basic Listening Techniques (LC-Q3, three scenarios) → the reference card

Three scenarios, three responses each. Each scenario becomes one question with three options and a
`whyWrong` array, since exactly one response in each is the DON'T.

| Scenario | Options | Answer | Notes |
|---|---|---|---|
| Sara, overwhelmed by coursework | "I hear you. It's really tough to keep up sometimes." · "Why do you think you're struggling so much?" · "Tell me more about what you're finding challenging." | Two are effective | 2024 keys the first as **Acceptance** and the third as **Exploration**; the middle as **Requesting Explanations** |
| Mike, after a breakup | "It sounds like you're really hurting right now. What does it feel like when you think about the breakup?" · "You'll get over it soon. Everyone does." · "Has anything like this ever happened before? How did you handle it last time?" | Two are effective | 2024 keys the second as **Reassurance** |
| Jamie, feeling isolated | "That's a dumb idea, you should just go out and make new friends." · "It sounds like you're feeling really isolated and lonely. I'm here to listen." · "What do you feel about joining a new club or group to meet people?" | Two are effective | 2024 keys the first as **Rejection & Disapproval** |

Because two of three are correct in each scenario, these run as **"which one does NOT help?"** —
single answer, three options, per-option explanations from the 2024 key.

**Fixes applied.**

- **C19** — scenario 3's question says *"That's a dumb idea"* and its key says *"stupid."* **The
  question's word stands: dumb.**
- **C20** — the key files two effective answers under *"DOs — Reflecting Feelings."* Reflecting
  Feelings is a Part 2 skill, not one of the eighteen. Re-filed: Mike's first response is
  **Description of Feeling**, Jamie's second is **Unconditional Invitation**. Both were already
  co-credited to those DOs in the same lines.
- **C11 / D22** — Jamie's third response is a leader-originated suggestion keyed **effective**, while
  Part 2 keys a structurally identical one ineffective. Both stand. Its explanation gains the
  sequence clause: **"…and it comes after Jamie has been heard, which is what separates it from a
  suggestion offered instead of listening."**

### 4 · Open-Ended Questions (L1-Q3, seven items) → lesson 4.1

**§7B-D8 must be fixed before anything else here.** The 2024 question list runs 1–6 and its answer
key runs 1–7, because item 1 is stranded inside the prompt sentence. Every item is off by one.
**Corrected list, seven items, matching the key:**

| # | Question | Answer | 2024 explanation |
|---|---|---|---|
| 1 | "Tell me more about how that made you feel." `[C2]` | Open | "Invites the member to elaborate on their feelings, providing more detail and insight into their emotional state." |
| 2 | "Did that make you feel upset?" | Closed | "Close-ended, allowing a simple yes or no, which limits the conversation. This can be restated as a reflection instead: 'It sounds like that made you feel upset.'" |
| 3 | "What was going through your mind when that happened?" | Open | "Encourages the member to reflect on their thoughts during the event, promoting deeper discussion." |
| 4 | "Do you want to talk more about that?" | Closed | "Requires only a yes or no, which does not encourage the member to share more." |
| 5 | "How did that experience affect you?" | Open | "Prompts the member to consider and explain the impact of their experience." |
| 6 | "Are you feeling better now?" | Closed | "Close-ended and answerable with yes or no. Instead one could say 'how are you feeling now?'" |
| 7 | "What are some of the challenges you've been facing recently?" | Open | "Invites the member to share more about their current struggles, leading to a more comprehensive conversation." |

**Fix applied. C2 —** item 1 was *"Can you tell me more about how that made you feel?"*, keyed **good**
by a guide whose own rule says "can" makes a question closed. Rewritten, still keyed good. Items 2, 4
and 6 are the deliberate wrong answers and **stay exactly as written**.

### 5 · Norming and Reframing (L2-Q2, three options) → lesson 5.1

Alex: *"I feel like I'm constantly failing at everything I do here."*

| Option | Verdict | 2024 explanation |
|---|---|---|
| A: "Many students feel the same way when they first start here. Maybe you're just not managing your time well enough." | Wrong | "Attempts to norm Alex's feelings but ends with a critique that could be demotivating and does not reframe the situation positively." |
| **B: "It's understandable to feel stressed with all the demands. Could it be that you're actually handling a lot and that stress is a sign of your dedication and hard work?"** | **Correct** | "Effectively uses norming by acknowledging that feeling stressed is common among students. It also uses reframing by suggesting that Alex's stress is a sign of their dedication and hard work, offering a positive perspective on their efforts." |
| C: "Feeling overwhelmed is common among students. Why don't you take a break and stop worrying so much?" | Wrong | "While this response tries to normalize Alex's feelings, it dismisses the seriousness of Alex's concerns by suggesting to 'stop worrying so much,' which can feel invalidating and does not reframe the situation positively." |

No fixes. Note for the build: this check is where the Theoretical Frameworks block used to sit
between the question and the answers (§7B-D9). It now has its own reference page.

### 6 · Avoiding quick solutions, appropriate questions and focusing (L2-Q4, four options) → 4.4

Casey, balancing a part-time job, coursework and personal life.

| Option | Verdict | 2024 explanation |
|---|---|---|
| A: "You should drop some of your extracurricular activities. That will give you more time to study." | Wrong | "Offers a quick solution without understanding the full scope of Casey's situation. It may come off as dismissive and doesn't allow Casey to express their feelings or consider their own solutions." |
| **B: "It sounds like you're dealing with a lot right now. Tell me more about what's been the most challenging for you."** `[C2]` | **Correct** | "Avoids offering a quick solution and instead invites Casey to share more about their feelings and specific challenges. It demonstrates active listening and encourages Casey to explore their emotions and potential solutions." |
| C: "I understand. Maybe you just need to work harder and push through it." | Wrong | "Dismissive and implies that Casey isn't already working hard enough. It fails to acknowledge the emotional and mental strain Casey is experiencing and may make them feel invalidated." |
| D: "Why don't you try using a planner to organize your time better?" | Wrong | "While well-intentioned, this response provides a solution without first exploring Casey's feelings and challenges. It can come off as prescriptive and doesn't encourage Casey to reflect on what might work best for them personally." |

**Fixes applied.** **C2** — B was *"Can you tell me more about…"*. **C14** — option C opens with
*"I understand"*, which lesson 2.3 sets aside; it is a wrong answer and stays as written, and its
explanation gains no comment, because the check is not testing that.

---

## Unscored reflection — four checks

These have no right answer, are marked visibly as think-about-it, and reveal the 2024 discussion on
click. They are not graded and do not affect completion.

**7 · Levels of Listening (LC-Q1) → lesson 1.1.** Three scenarios with the guide's own answers:
recognising your internal dialogue and redirecting; why unspoken reactions like fidgeting matter; why
follow-up questions matter in focused listening. All three transcribed whole.

**8 · Reflecting, Member's Reality and Rapport (L1-Q2) → lesson 3.3.** The Alex response, with the
guide's breakdown of which sentence is doing which job. **The "What does support look like?" block
that followed it is no longer part of this check** — it is teaching content and is now lesson 6.2.

**9 · Attending, Paraphrasing and Reflecting Feelings (L2-Q1) → lesson 3.1.** What the leader did
right and wrong for each, including the guide's own verdict that the leader assumed Alex felt
hopeless without confirmation.

**10 · Refocus and the Nth Degree (L2-Q3) → lesson 5.4.** Two scenarios.

**Fixes applied.** **C3** — this check was titled *"Confrontation and Nth Degree"*; the word is
retired and it is now **Refocus and the Nth Degree**. **C2** — the Nth Degree scenario has a leader
ask *"Well, have you prepared enough?"* and the 2024 key criticises only the missing most-likely
step. The key gains one clause: **"…and it is a closed question, which invites a yes rather than a
plan."**

---

## Summary of every fix

| Check | Fixes |
|---|---|
| 1 Validation | §7B-D7 wording mismatch · C15 explanation contradicting its own guide · C13 clause naming the failing words |
| 2 Non-Judgmental | C19/D41 conservative-vs-moderate · C2 ×4 · C17 principle relocated to 3.2 |
| 3 Basic Listening | C19 dumb-vs-stupid · C20 two answers misfiled as DOs · C11/D22 sequence clause |
| 4 Open-Ended | **§7B-D8 off-by-one numbering — fix first** · C2 on the keyed-good item |
| 5 Norming/Reframing | none; §7B-D9 resolved by moving the frameworks out |
| 6 Quick solutions | C2 |
| 7–10 reflections | C3 title · C2 clause on the Nth Degree key · L1-S removed from check 8 |
