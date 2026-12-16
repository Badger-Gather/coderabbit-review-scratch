# Phishing training — SOURCE MATERIAL

**Supplied by Nicholas on 8 August 2026, with two real attacks against Badger Supports.**

**WHERE THIS FILE MAY AND MAY NOT GO.** This document lives in `docs/`, which is the package around
`repo/`, and that is deliberate. **Site rule 6: no real member data in `repo/`, ever.** The two real
examples below name real people. **The training that ships inside `repo/` must use fictional names,
fictional addresses and fictional signatures** — recreate the attacks, do not paste the screenshots.
The recreations must stay faithful to the *mechanics*; only the identities change.

---

## HIS DESIGN INSTRUCTION, and it outranks the brief

He was asked whether the training should be read-and-acknowledge or a real module. He chose the
module and added, in his own words:

> *"this one should be similar to what a student might encounter in a student org, it should be
> super realistic and convincing, like you should have to practice like checking the email address"*

Three requirements come out of that, and all three are binding:

1. **The scenarios are STUDENT-ORG scenarios**, not generic corporate ones. A treasurer asking about
   a reimbursement, a "director" needing something before a tabling event, an advisor sharing a
   form, a vendor invoice for an event — the world a UW–Madison RSO member actually lives in.
2. **The member must PRACTISE CHECKING THE ADDRESS, as an action, not as advice.** In Gmail the
   display name is shown and the address is hidden behind it — which is exactly how both real
   attacks worked. **So the exercise must present the display name first and require the person to
   reveal the real address before they can answer.** A screen that shows name and address together
   teaches nothing, because the whole trick is that people never expand it.
3. **Convincing, not obviously fake.** No comic-book spelling errors, no "Dear Valued Member". The
   real attack below is polite, well-written, and plausible — that is why it works, and the training
   is worthless if its examples are easier than the real thing.

---

## REAL ATTACK 1 — the gift-card ask (Business Email Compromise)

An impersonation of **Nicholas Sinn** (Board Alumni Advisor) to another member. Reproduced in
substance; recreate with fictional identities.

- Display name: the director's real full name. The member replied to it believing it was him.
- Message 1 (9:22 AM): planning to send out gift cards "as part of the team incentive", asks the
  member to check a nearby Sephora or Macy's, **"a total of $1,800 worth of the gift cards, so I
  will need you to purchase 9 cards with $200 values on each"**, then to *"scratch off the back of
  each card, take clear photos of the codes, and email them to me along with the receipts for
  reimbursement"*, then *"do send me your bank details for reimbursement"*, and closes with a
  **special incentive for you** and **"I plan on sending them out today"**.
- The member replied helpfully and offered to ask another student to go instead.
- Message 2 (9:33 AM) applied pressure politely: *"I suggest you go after your activities today.
  Just let me know what time that would be, so I will know when to expect the details."*

**The tells worth teaching, in order of how useful they are:**
1. **Money.** Badger Supports never asks a member to buy anything, front any money, or share bank
   details. A request to spend $1,800 of your own money is the whole answer on its own.
2. **Gift cards specifically.** Untraceable and irreversible. No legitimate organisation buys
   incentives this way.
3. **Urgency plus flattery** — "today", plus a special incentive for you.
4. **Codes and receipts by email**, and then bank details. Each step alone sounds administrative.
5. **The reply chain never went through `directors@badgersupports.org`.**

**Teach the recovery, not just the catch.** The member in this real exchange replied twice before
anything went wrong. **Replying is not the failure; buying the cards would have been.** The training
must say so plainly, or people who have already replied to something will hide it.

## REAL ATTACK 2 — the display-name swap

- Header as Gmail renders it: **`Lucy J. Heideman <officeinmail@bk.ru>`**
- Body, complete: *"Hi Nicholas, I hope you're doing well. I'm reaching out to get in touch with you
  regarding something I'd like to discuss. When you have a moment, could you please let me know if
  you're available? I look forward to hearing from you. Kind regards, Lucy J. Heideman"*

**This is the one the module is built around.** The display name is a real director's. The address is
a Russian free webmail domain. **Nothing in the body is wrong** — no spelling errors, no link, no
attachment, no request. It is a conversation-opener designed to get a reply first and ask second,
which is why "look for bad grammar" is poor advice and "expand the address" is good advice.

Gmail did put it in Spam, but **do not teach that the spam folder is the safety net** — the gift-card
attack above landed in the inbox.

---

## HIS ALERT TEXT — the lesson body, verbatim

Transcribe; do not rewrite (site rule 10). Note the parenthetical and the link he included.

> **Phishing Alert**
>
> Hello Badger Supports Community,
>
> We have been alerted to a scam email where someone tried to pretend to be a Badger Supports
> Director in an attempt to ask another member to purchase gift cards. That message isn't from us,
> and it's part of a phishing attempt. Please don't follow any instructions from it or share any
> personal info.
>
> To help you verify that an email is genuinely from Badger Supports, keep in mind the following:
>
> * Official email domain: Authentic emails come from an @wisc.edu address or @badgersupports.org
>   and will typically include a profile photo.
> * Email signature: Official messages typically include a Badger Supports email
>   signature (not all Directors/Coordinators do this).
> * Shared correspondence: All formal communications include directors@badgersupports.org in the
>   CC line.
>
> If one or more of these indicators are missing, it may be fraudulent. Before responding or taking
> action, please forward or copy the message to directors@badgersupports.org for verification.
>
> If interested, UW DoIT provides a fairly interactive Cybersecurity Awareness Training, you can view
> it here.
>
> Finally, please remember that Badger Supports never collects dues, membership fees, or asks for any
> financial contribution with urgency.
>
> Thank you for staying alert and helping keep our community safe and informed.
>
> With appreciation,
> Badger Supports
> Business Operations Team

**One honesty note the training must carry.** His own text says official mail comes from `@wisc.edu`
**or** `@badgersupports.org`. UW–Madison's own guidance (retrieved 8 August 2026) lists *"unusual
'From' or 'Reply-To' addresses, **including compromised @wisc.edu addresses**"* among its warning
signs. So a `@wisc.edu` sender is a good sign, **not a guarantee** — a compromised student account is
a real attack path on this campus. Say that, gently, rather than teaching a rule that will fail.

---

## UW–Madison sources, retrieved 8 August 2026

- **Recognise and report phishing** —
  `https://it.wisc.edu/learn/learn-how-to-recognize-and-report-phishing/`
  Their definition: *"a form of fraud where a scammer attempts to have you reveal personal financial
  or confidential information by posing as a reputable entity."*
  **Their seven warning signs:** unexpected requests to update personal identity information ·
  artificial urgency · unusual From/Reply-To addresses, **including compromised @wisc.edu addresses**
  · links that don't match the real URL · grammatical errors · unsolicited job offers with
  unrealistic pay · **impersonation of university leaders requesting urgent tasks (Business Email
  Compromise)** — which is exactly attack 1.
  **Their reporting route:** Outlook users click **Report Suspicious** in the ribbon; everyone else
  forwards to **`report-spam@doit.wisc.edu`**; when unsure, *"do not respond to it!"* and contact the
  DoIT Help Desk.
- **Cybersecurity Awareness Training** (the link in his alert) —
  `https://it.wisc.edu/about/division-of-information-technology/enterprise-information-security-services/office-of-cybersecurity/cybersecurity-awareness-training/`
- **Scam alerts** — `https://it.wisc.edu/scam-alerts/`
- **Beware the phish** — `https://it.wisc.edu/top-story/dont-touch-that-phish/`

**Teach BOTH reporting routes.** His alert says forward to `directors@badgersupports.org`; UW says
`report-spam@doit.wisc.edu`. They are not in conflict — one protects the organisation, the other the
campus — and a member should do both. **Verify every one of these URLs is still live before the
training ships; one ASM link in this project's own templates has been dead for a year.**

## Not settled, and not to be guessed

- Whether the site should ALSO carry his alert as an announcement, and when.
- Whether the module ends in a quick check that must be passed, or simply completed.
- Whether it is assigned to everyone or to directors first.
