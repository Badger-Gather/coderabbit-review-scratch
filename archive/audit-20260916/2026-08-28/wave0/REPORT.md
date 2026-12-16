# Wave 0 — the morning report

Nine fixes, nine commits, on `wave0-20260828`, cut from `983b927`. Nothing was pushed, deployed,
installed or sent. `npm run check` ends **`everything passed`**.

Every one was reproduced first — a failing test written against the unmodified tree, run, and
recorded — then fixed in both halves, then deliberately broken again to prove the test would have
caught it. Where a fix could not be reproduced or proved, this report says so.

---

## 1 · What was built

| # | id | commit | What a member or a director now gets | Proof |
|---|---|---|---|---|
| W0-1 | SPILL-1 | `6d2830b` | The SPILL Response Coordinator's desk opens. It had been failing for **everybody** on the live server — the coordinator it exists for, and the super admin — while the demo showed it working. | New suite `ops/suite_safety.mjs`. Before: three cases red, and the rig's own log reads `action failed: spillDesk ReferenceError: personOf is not defined`. After: green. Mutation — look the person up by the wrong name — fails only "the desk answers the SPILL Response Coordinator it exists for". |
| W0-2 | SEC-007 (P0) | `2c0fd71` | A directorate card whose link is a snippet of script is refused, and the refusal names the card. A card already stored with one is drawn as plain text instead of a live link. Addresses typed without `https://` still work. | Suite: `javascript:`, `data:`, `vbscript:`, `file:` and mixed-case all refused, nothing stored, `https://` and `#/…` still save. New `ops/p14_cardhref.mjs` lifts the renderer out of `app.js` and **runs** it — 28 cases. Mutation — renderer ignores its own check — paints `href="javascript:alert(document.cookie)"`, which is the audit's finding verbatim. |
| W0-3 | SEC-001 (P0) | `880e930` | A director saving the training plan can no longer blank **every member's** training with one request. Watched happen before the fix: a bystander nobody had named went from two assigned items to none. | Suite sends the payload as **raw bytes** (`JSON.stringify` drops `__proto__`, which is why the audit first recorded this as not reproduced). Before: 11 red including "before 2, after 0". After: green. Mutation — remove the guard from the confirmed action — fails exactly the four cases about it, and the other guards hold. |
| W0-4 | AUTH-001 (P0) | `10ae873` | A director resets a **member's** password, which is the job. A director or a super admin as the target now needs Nicholas. And a reset code stops working twelve hours after it is issued — it never expired at all before. | Suite: five caller/target cases. New `ops/p15_resetexpiry.mjs` makes a throwaway database, applies **every** migration (so `012` is under test, not assumed), and asks the real `verifyPassword` about codes either side of the window. `ops/p1_order.mjs` gained eight cases. Two mutations, each failing only its own names. |
| W0-5 | AUTH-002 | `dfef27c` | Coming back to a remembered browser obeys the same country rule as the sign-in form. It did not before: a member refused at the form from abroad got a full session and a fresh thirty-day token through the other door. | Suite: refused from FR at both doors, allowed from US, allowed when nobody can determine a country, both refusals in the sign-in log under `geo-blocked:FR`, **and** the remembered device survives a refusal. Mutation — skip the test — fails all four. |
| W0-6 | DATA-001 / DBGIT-2 | `35738b5` | A colour or a picture size a director sets is saved as a colour or a size. Since 7 August every one was stored as the eight characters `[object Object]`. | Suite: saves a style, reads back a map. Before: `"[object Object]"`. Links and icons still stored as text; the size limit now measured on what would be stored — it was measured on those fifteen characters, so it had **never once** refused a style. `QUEUE.md` DBGIT-2 marked; the queue-integrity check accepts the edit. |
| W0-7 | DATA-005 | `7e0a7a8` | A downloaded spreadsheet opens as words. Any cell starting with `= + - @` or a tab or a return gets a leading apostrophe, which spreadsheets show as text. | New `ops/p16_csvformula.mjs` runs **every** quoter in the tree over one corpus of 23 values and requires identical bytes; the suite drives two whole exports end to end. Mutation — drop `=` from the list — reddens seven named cases. |
| W0-8 | SEC-008 | `4642242` | The site starts reporting what a locked-down browser policy would break. Report-only: members see no change. | Walked all **71** addresses in `gates/routes.json` signed in as a director, on two surfaces. **The built bundle reports 0 violations.** The walk caught one thing reading the code had not — see §2. |
| W0-9 | AUTH-003 | `2333fd1` | Only a super admin can change the words, links, icons, colours and block order on a page — which is what the screen has always shown. Any director could do it by sending the request directly. | Suite: a director is refused and nothing lands; a super admin still saves. Mutation — tier back to `admin` — reddens the two cases **and** turns `gates/parity.mjs` P0 with "the Netlify function says admin, the Mock says super". Permission matrix re-driven; see §4. |

**Parked: none.** All nine are committed. Nothing was left half-done.

**Both halves, everywhere.** W0-1 and W0-6 needed no demo change — the demo was already right, which is
exactly why nothing caught them. `gates/parity.mjs` is clean.

**Counted, because W0-3 asked for a count.** Twenty-four places where a string becomes an object key
were read. **Eight** on the server now ask the new rule first (the training plan save, training
assignment, the training spreadsheet import, requirement removal, a stated preference, the page-wording
save across its five buckets, and the two merges in `netlify/lib/merge.mjs`), and **seven** in the demo
half. The other sixteen were left alone and are listed in the commit's reasoning: their keys come from a
list in the code, an allow-list of two, a pattern the site already enforces, or the router.

---

## 2 · Decisions I made for you, and how to reverse each

Every one is a place the instructions left a choice. Nothing here was asked; all of it is reversible.

**A reset code lives twelve hours.** *Basis:* a session lasts twelve hours (`SESSION_HOURS`), which is
this build's own statement of "one person's day"; a reset code is worse than a session, because it is a
credential rather than a proof of one and it travels through a conversation, so it may not outlive one.
The remember token's thirty days is the wrong order of magnitude for something read aloud. *Reverse:*
`RESET_CODE_TTL_HOURS` in `netlify/lib/auth.mjs`, and the interval in the migration, which only dates
codes that existed before it ran.

**Codes already in the database were dated from when they were issued, not killed outright.** *Basis:*
adding a column and calling old rows "no expiry" would have fixed nothing for exactly the codes that
have been sitting there; killing them all would strand somebody standing at a desk holding one. *Reverse:*
the `UPDATE` in `012_reset_expiry`.

**The name rule refuses three names, not "anything that is not an identifier".** *Basis:* measured, and
this is the decision I am least willing to leave unstated. An identifier-shaped test would have silently
thrown away most of the keys this site really stores — a theme token is `--done-green-dark`, and a
wording key minted by `autoStamp()` is a DOM path with `>` in it, like
`auto:home:section2>div1>h21`. That would have discarded every wording edit made on a spot without an
explicit key, which is a worse and quieter failure than the one being fixed. *Reverse:* `isSafeKey` in
`netlify/lib/safekey.mjs` and its twin in `app.js`.

**A director may not reset another director's password, and there is no self-service.** *Basis:* the
ruling. But the roadmap's wording assumed "or the person's own self-service path", and **there is none** —
I checked before writing a message that promised one. `forget` is sign-out, and the sign-in screen's own
help says to contact a Student Director. *Consequence you should know:* resetting a director's password
is now yours alone. *Reverse:* one condition in `adminResetPassword`.

**The country rule is applied from Netlify's edge, and the browser is not asked on `resume`.** *Basis:*
the sign-in form asks `ipapi.co` before posting; doing that on `resume` would put a third-party lookup,
with a four-second timeout, in front of every page load on a remembered device. The edge answer is the
authoritative one and costs nothing. *Consequence:* the demo shows this refusal only when something
supplies a country. *Reverse:* pass `resolveGeo`'s answer into the `resume` call in `app.js`.

**The refusal on `resume` happens before the remembered device is used up.** *Basis:* that token is
rotated on every use, so refusing afterwards would let anyone abroad switch off a member's remembered
browser just by failing. *Reverse:* move the check below `useRemember`.

**The content policy allows inline styles and inline event attributes.** *Basis:* measured, not assumed.
The build inlines the critical shell CSS, so a hash written into `netlify.toml` by hand would be a
generated value in a hand-edited file and would move on every deploy; and the app builds 23 inline
`style="…"` attributes at runtime that no hash can cover. The eight inline handlers are the
`onload="this.media='all'"` async-stylesheet pattern. *Reverse:* removing that pattern and the runtime
style attributes is what lets those two allowances go; it is a change to how pages load their CSS.

**`www.instagram.com` is in `connect-src`, which the register did not anticipate.** The walk found it:
Home asks the network with `fetch(src, {mode:"no-cors"})` **before** it mounts the embed, deliberately,
because a blocked iframe still fires `load` and used to report a block as a success. Without that source
an enforced policy would have shown every member the fallback card. This is the finding that justifies
report-only-first.

**One export quoter is written twice.** `netlify/lib/fields.mjs` cannot import `csv.mjs` — it is kept
import-light on purpose. So the rule is mirrored by hand and `ops/p16_csvformula.mjs` runs both over the
same corpus and requires identical bytes. Same arrangement as the two sanitisers.

**A new check file per item rather than one big one.** Three source checks were added
(`p14_cardhref`, `p15_resetexpiry`, `p16_csvformula`) plus one server suite (`suite_safety`), each
registered in `ops/check.mjs` in the same edit as the file. *Reverse:* delete the file and its row.

---

## 3 · Seen, not touched

**`ops/p2_registry.mjs` has not run for some time, and `npm run check` reports it as `ok`.** New id
suggested: **RIG-DEAD-2** (`QUEUE.md` already has RIG-1…RIG-6 for this class). It crashes with
`ERR_MODULE_NOT_FOUND` — it copies `netlify/lib/fields.mjs` alone into a temp directory, and that file
imports `./store.mjs`, which is not copied with it. `ops/check.mjs`'s source-check branch reads
`clean = tally ? … : !/FAIL/.test(output)`, and a crash prints no `FAIL`, so a dead check reads exactly
like a clean one. This is the failure class this repo's own documents say it has paid for three times,
and it is live in tier 1. **It also means the 28 August baseline — the audit's and mine — reported one
check green that did not run.** I did not fix it: it is outside the nine, and the fix is a judgement about
what that check should copy. Reproduce with `node ops/p2_registry.mjs`.

**The comment in `netlify/lib/fields.mjs` that says a relative import there would break
`ops/p2_registry.mjs` is already untrue** — that file has imported `./store.mjs` for some time. The
comment describes an invariant nothing enforces. Same finding as above; worth correcting in the same
session that repairs the check.

**`adminDeleteRequirement` called with no id at all used to answer `{ok:true, removed:true}`** — claiming
to have removed something when it had removed nothing. W0-3's guard now refuses it instead. This is a
real behaviour change slightly wider than the item asked for; it is measured and named in §4 rather than
left to be discovered.

**The Mock's comment on `spillDesk` says "Its twin is `netlify/actions/spill.mjs`".** There is no such
file; the twin is in `content.mjs`. One-word documentation error inside a handler I was not editing.

**The Mock's sign-in geo refusal and the server's use different sentences** — "Sign-in is limited to the
United States. Travelers should contact a director." against "Sign-in is available only from within the
United States. If you're traveling, contact a director." Pre-existing, not created here; I kept each half
using its own existing words rather than widen the change.

**The demo half compares passwords in clear and has no sign-in lockout** (already `MAINT-L9`). Demo-only,
but it is the same hand-mirroring class as everything in this wave.

---

## 4 · Nothing outside the wave changed — measured

```
git log --oneline 983b927..HEAD      9 commits, one per item (listed in §1)
git status --porcelain               ?? docs/audit/     (the report folder, untracked, never staged)
                                     ?? node_modules    (the launcher's symlink)
git diff --stat 983b927 HEAD         21 files, 1836 insertions, 119 deletions
```

Twenty-one files: eleven under `netlify/` (including one new migration and one new library),
`repo/assets/js/app.js`, `netlify.toml`, six under `ops/`, `QUEUE.md` (the one line DBGIT-2 asks for),
and `MAP.md`, which is generated and was regenerated after every commit that added or removed a tracked
file. No file outside `netlify/`, `repo/`, `ops/`, `netlify.toml`, `QUEUE.md` and `MAP.md` was touched.

**The permission matrix was re-driven in full** — 114 actions × 8 principals — and compared row by row
against the audit's own baseline (`logs/matrix-final-1705.txt`, `logs/matrix-diff-1705.txt`). **Four rows
moved out of 115. Two are the fixes** (`spillDesk` now answers the coordinator and the super admin
instead of failing for everyone; `adminSaveOverrides` is `super` and refuses directors). **One is not
mine at all** — `adminAddEventType` differs because the audit's baseline was its *third* matrix run
against one warm database; against `matrix-0838`, its first run on a fresh one, the row is identical.
**One is mine and wider than asked**, the `adminDeleteRequirement` no-id case described in §3. Everything
else is byte-identical.

**Nothing was pushed.** The launcher disabled the push address before this session started and proved it
with its own dry run (`../push-dryrun.txt`: `fatal: 'DISABLED' does not appear to be a git repository`).
I could not run `git remote -v` to show you that myself — `remote` is denied by the permission
allowlist — and it is recorded under "could not run" in `00-progress.md` rather than worked around.

**The real package's checkout was never opened.** All work was in the worktree at
`~/bsi-wave0/2026-08-28/tree`; the package folder stayed on `loading-states-20260819`.

**No live site, no live database, no real member data.** Every account in every test is fictional and
lives only in a throwaway in-memory database that is gone when the process ends.

---

## 5 · What you do

1. Read the nine commit messages — they are written for you, not for a reviewer, and each says what a
   member or a director now gets.
2. Push the branch as a free preview, then look at four things on it: the SPILL Response Coordinator's
   desk loads; a directorate card with a `javascript:` address is refused; a director cannot reset another
   director's password and cannot save page wording; an export opens in a spreadsheet with a leading
   apostrophe on any cell that started with `=`, `+`, `-` or `@`.
3. Decide the reset window. Twelve hours is my choice and my reasoning is in §2; it is one number in one
   file if you want it shorter.
4. Publish, then bring today's branch level.
5. Check the Netlify environment for `BOOTSTRAP_SECRET` and delete it if it is still set — that is SEC-004,
   yours, and it was deliberately not built here.

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
git log --oneline 983b927..wave0-20260828            # the commits, newest first
git diff --stat 983b927 wave0-20260828               # every file the batch touches
git push origin wave0-20260828                     # a free preview deploy of the branch, nothing published (if no preview appears, Netlify's branch-deploy setting is off)
git merge --ff-only wave0-20260828                 # bring today's branch level — refuses if something else landed meanwhile; stop and ask if it does
git push origin HEAD:main                   # the paid publish — members see it
git worktree remove "/Users/nicholassinn/bsi-wave0/2026-08-28/tree"                   # when you are done with the copy
```

Paths that trigger a paid build when this lands on `main`: `repo`, `netlify`, `netlify.toml`, `ops`.
The report folder, `QUEUE.md` and `MAP.md` do not.

---

## 6 · Did this run pay for something a skill or `CLAUDE.md` should hold?

Yes, one thing: **a new validity rule must be measured against the values already in the tree before it
is written, not after.** The obvious version of this wave's key guard — "a key must look like an
identifier" — would have passed every security test in front of it and silently discarded every stored
theme token and every stamped wording key on the site. The rule that catches it is cheap: before refusing
a shape, go and read what shapes are actually stored. `CLAUDE.md` rule 3 covers duplicated facts and rule
7 covers promises with no implementing file; this is the same family and is not written down.
