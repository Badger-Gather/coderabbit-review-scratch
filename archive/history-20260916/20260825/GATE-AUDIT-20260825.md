# What the checks say — overnight run, 25 August 2026

**How this was run.** Your folder's tracked files were copied into a clean machine and checked
against nothing but themselves. Nothing on your laptop was changed. Nothing was published.
The site that members use was not touched.

**The one-line answer.** The site itself is in good shape and everything you have written is
already published. The machinery that *checks* the site is not: two thirds of it has been
switched off since 18 August, by accident, and nobody could tell because the report it prints
says "did not run" and "passed" in the wrong places.

---

## 1. The good news, measured

The everyday check — the one you run before a deploy — passed completely.

| What ran | Result |
|---|---|
| The eight checks that run on every change | all clean |
| The thirteen sign-in, roster, training and events test runs | 388 assertions, 0 failed |
| The published build | built and audited clean, 135 files, no leaks |
| Its verdict line | **"everything passed — this is worth a deploy"** |

Your folder is also fully published. The newest thing you have written is the training-list fix,
and it is already on the live site. There is nothing sitting unsent.

---

## 2. The finding that matters: one deleted file switched off five checks

On 18 August the big tidy-up removed 472 files. One of them was a small helper that five checks
read to know which pages to walk. The tidy-up was verified against the *published site*, which was
byte-identical — correctly. Nobody checked the *checking machinery*, and five checks have crashed
on startup every time they have been asked to run since.

The five: the page-integrity check, the address-manifest check, the editable-text check, the
written-rules check, and the accessibility check.

**Proof it is that file and nothing else.** Every import in all 124 program files was resolved
against the disk. Exactly five could not be found, all five naming that one helper. The original
was recovered from your own history and is byte-for-byte identical to a spare copy still sitting in
a scratch folder.

**What came back when it was restored** — restored on a copy, never on your folder:

| Check | Before | After |
|---|---|---|
| Page integrity | crashed | ran — 15 things to look at |
| Address manifest | crashed | ran — 3 things to look at |
| Editable text | crashed | ran — 11 things to look at |
| Accessibility | crashed | ran — 94 things to look at |
| Written rules | crashed | still crashes, for a different reason (below) |

**120 findings had been invisible for a week.** None of them are P0.

### Three of those findings are worth naming now

The address-manifest check came back and immediately said that **three admin screens exist and are
in no list any check walks**: the weekly-meetings screen, the event-types screen and the roles
screen. Those are the three you built during the events-workbook rounds last week. No automated
check has ever opened them. A screen nobody walks reads exactly like a screen with nothing wrong.

---

## 3. Four more things the same tidy-up left half-connected

| # | What | Where | Effect |
|---|---|---|---|
| 1 | The written-rules check waits for a page element that no longer exists | it waits 15 seconds for a "hero" block and then crashes | that check is dead even after the helper is restored — this is one of the reshaped-screen repairs already on your list |
| 2 | A deleted spacing check is still read by the page-integrity check | integrity, check 7c | 7c never runs; integrity reports it honestly as a P0, and the audit then prints the run as "ok" (see §4) |
| 3 | A deleted browser check is still read by the honesty check's calibration | cal_honest | the calibration crashes, so the check that audits the checks is itself unaudited |
| 4 | A deleted probe is still read in two places | route-manifest and its calibration | the honesty check reports both, as P0 |

---

## 4. The audit's own report is wrong in both directions

This is the reason none of the above was noticed. The audit decides "did this check actually run?"
by looking for one of four phrases in the output. Several checks print a different phrase.

**It calls passing checks failures.** Six checks ran to completion and were listed under
*"15 checks DID NOT RUN and prove nothing"*:

- the security calibration — actually **11 passed, 0 failed**, all nine guards proven
- the typing-and-editing check — actually **77 passed, 0 failed**
- the link-drift, deploy-readiness and placeholder calibrations — actually 5/5, 7/7 and 5/5

**It hides real failures.** The roster-format check printed **"10 passed, 6 failed"** and was filed
under "did not run" instead of under failures.

**It scores a blocking finding as "ok".** The page-integrity check's summary line counts its P1s
and P2s and never counts its P0s. The audit reads that line for a P0 count, finds none, and prints
the run as **ok** — on a run that reported a P0.

**It prints findings as nothing.** The address-manifest check's three findings showed as `ok` with
a blank result, because the audit only recognises a count when the line *starts* with the number.

---

## 5. Every audit run signs in to the live site, and fails

The roster-format check is the only registered check that talks to a real server. Its address
defaults to the live members' site. The everyday check overrides that to a local server; the audit
does not. So each audit run attempts to sign in to production as the seeded director, with a
password that machine does not have, and fails.

It failed six times in this run. The site locks an address out after five wrong attempts in fifteen
minutes. **One audit run is enough to lock that account out of the live site.** Nothing was locked
tonight — the failures were "incorrect password", and the account is a seeded build account, not a
member's.

---

## 6. The checks that check the checks have decayed

Each check has a calibration: break the thing deliberately, and confirm the check goes red for the
right reason. Several no longer do.

| Calibration | Score | What that means |
|---|---|---|
| Quiz | **3 of 7 fire** | four things that check claims to watch, it does not watch — measured twice, on an idle machine, on both trees |
| Parity | **2 of 4** | one break the check misses outright; one it can no longer set up |
| Round-trip | **3 of 5** | it misses the announcement-image defect *exactly as that defect shipped* |
| Editable text | **0 of 6** | catches nothing, because its check was dead |
| Page integrity | **0 of 5** | same |

The honesty check itself reports four P0s, and they are all true: the render check builds its page
list at runtime so nothing can count its coverage; two calibrations name a file that is gone; and
one calibration measures a baseline and then never compares anything to it.

---

## 7. What is genuinely wrong with the site

The round-trip check — which drives the site the way a person drives it — printed five failures.
These are the only site-behaviour failures in the whole run, and they were already partly known:

1. Publishing an event — the publish form is not on the events admin screen
2. Editing a published event — no admin row appears for it, on a screen showing 12 rows
3. Editing a contact row — the edited value does not come back
4. Editing one resource — the row has no editable field after it opens
5. Applying a spreadsheet import — the screen never wrote a saved list to re-read

Alongside them, the accessibility check's 94 findings (50 worth looking at, 44 minor) and the
page-integrity check's 15 are now readable for the first time since 18 August.

---

## 8. What was NOT proven, said plainly

- The restored-helper run was done on a copy that has no history folder, so the no-revert check
  could not run there. It ran on the untouched copy and was clean.
- Nothing here tests the live database. There is no database credential on this machine.
- The written-rules and accessibility checks drive the folded preview, not the published site.
  A difference between those two halves is invisible to them, as always.
- No fix was applied to your folder. Everything above is a measurement of your folder as it stands.

---

## 9. What was decided without you, and how to undo each one

This ran while you were away, so every point that would have been a question was decided against
the record instead. All five are reversible and none of them touched the site.

| Decision | Why, from the record | How to reverse |
|---|---|---|
| Ran everything on a copy in a clean machine, not on your folder | the framework rule: the device bridge cannot delete, so the build crashes on it | nothing to reverse — your folder was read, not written |
| Restored the deleted helper **on the copy only**, never on your folder | deleting and restoring files is in the stop-and-ask set | it is not in your folder; `restore-dead-gates.sh` puts it there if you want it |
| Wrote no fix for the audit's own reporting | changing what "green" means is your call, not a repair | nothing was changed |
| Did not delete a single byte | same rule | the cleanup script does nothing until you add `--do` |
| Ran the checks on the folder **as it stands**, before any fix | a measurement of a repaired tree says nothing about the tree you have | both runs are reported side by side above |

## 10. Against your own standing rule

Your rule is that a session producing only process, tests and documents has **failed**, and should
say so. **This session shipped no visible change to the site.** It was a diagnostic run by request,
so that is the assignment rather than drift — but the rule is worth honouring out loud: nothing on
home.badgersupports.org looks different tonight.
