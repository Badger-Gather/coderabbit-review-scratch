# Preflight review — batch 3 + lanes 4/5a/5b/6, held before publication

**4 September 2026. The 54 commits are applied locally and are NOT pushed.**

`docs/audit/2026-09-04/batch3plus/apply.sh` applies the batch and pushes it in one command. Everything
up to the push was run and verified. The push was held on the evidence below.

## What was verified as good

| | |
|---|---|
| Patches | All 54 apply cleanly onto `4b25af8`, zero conflicts |
| Local gate | `node ops/check.mjs` — 40 checks, **0 FAIL**, "everything passed — this is worth a deploy" |
| Scope of that run | The full 1135-file repository. The batch's own `check-final.txt` was produced on a 448-file extraction |
| Route manifest | The seven removed addresses are genuine non-routes; every real address is still walked. Coverage **rose** to 264 loads (66 routes x 4 widths) |
| Backup / restore tier | `adminSiteBackup` and `adminRestoreBackup` are both `super`, not reachable by a student |
| Migration `013` | Insert-only, idempotent via `NOT EXISTS`, applies itself on deploy, needs no manual step |
| Environment | No new variable, no manual step, no one-off script. The build cannot be skipped and demonstrably succeeds |
| Secrets | None. Every match in the diff reads from a test fixture |

## Why it was held

Ten independent reviewers raised 45 findings. Each was put to three verifiers instructed to refute it.
**20 survived. 25 were refuted and are not repeated here.**

### The decisive one: this push cannot be undone

Reverting the 54 commits and redeploying does NOT restore the site. Two commits perform one-way data
migrations on an ordinary member's read, and both delete what they migrated from.  (1)
content.mjs:360 deletes the kv rows `linkRegistry`, `contacts_list` and `workshops` after converting
them to `links_ov` / `contacts_ov` / `workshops_ov`. The pre-batch code reads ONLY the deleted keys,
so after a revert the Links list, the Who-to-Ask cards on Home / People / all six directorate pages,
and the Workshops list silently fall back to the shipped repo/modules files — every director edit,
added link and hidden row gone, with nothing on screen explaining it. Worse, one Save under the
reverted code writes a wholesale copy of the shipped file back to the old key, and on any roll-
forward that copy WINS over the override map by design (content.mjs:340-343), destroying the real
edits permanently.  (2) training.mjs:400-419 deletes every `req:<id>:note` key out of the
`overrides` bucket after folding it into `training_plan`. That direction is survivable (the reverted
renderer falls through to the plan's note, which now holds the same words), but it is still a bucket
the revert cannot put back.  Everything else in the batch reverts cleanly: migration 013 only ADDS
rows to an append-only table and leaving them in place is harmless; `idem:` rows expire in ten

### Confirmed defects

#### 1. [BLOCKING] A restore can never be applied on the live site: the backup body exceeds the 1 MB request ceiling added in this same batch

`netlify/functions/api.mjs` line 205

Refuted by 0 of 3 verifiers.

The restore UI posts the entire parsed file as the JSON request body — `api("adminRestoreBackup", {
backup: bkFull, apply: false })` at app.js:35104 and again with `apply: true` at app.js:35125.
Commit b58749e (this batch) set `BODY_MAX_BYTES = 1024 * 1024` and dispatch() refuses anything
larger at api.mjs:873-885 with 413 and MSG.tooBig. The backup file is far larger than 1 MB on any
established site, from three independent sources: (a) `readBackup()` excludes only `ver:%`, `rate:%`
and `backup_before_restore` (content.mjs:483-487), so it includes the wholesale `resources` kv row —
repo/modules/resources.json is 490 KB — plus up to 12 `resver:NNNN` rows, each of which stores
`data: next`, another whole copy of that list (content.mjs:3500-3516, RES_VER_KEEP = 12). Twelve
resource edits is ~6 MB in kv alone, and every director-tier resource save writes one. (b)

#### 2. [BLOCKING] A restore is not atomic and cannot finish: DELETE-then-per-row-INSERT over a per-statement HTTP driver, inside a function with a hard execution limit

`netlify/actions/content.mjs` line 538

Refuted by 1 of 3 verifiers.

`writeBackup()` issues `DELETE FROM kv …` (549), `DELETE FROM person_alias` (555), `DELETE FROM
prefs` (561) and `DELETE FROM progress` (566), each followed by a JavaScript `for` loop that awaits
one `sql` template per row. There is no transaction anywhere: db.mjs exposes only a tagged-template
`sql` and no BEGIN/COMMIT helper, and on the deployed site `db.sql` is `waddlerNeonHttp`
(node_modules/@netlify/database/dist/main.js), i.e. one HTTPS round trip per statement, which cannot
span a transaction at all. A real restore is therefore thousands of sequential HTTPS requests: ~100
trackable items per person per year across the compliance training (68) and competencies (34) means
a 40-person year is ~4,000 progress rows, plus every kv row and every person. At even 15 ms per
round trip that is a minute of wall clock against a Netlify synchronous function limit of 10 s (26 s

#### 3. [BLOCKING] The bulk checkbox added to every training row breaks the .trn-row grid — Admin › Training rows wrap, and on ≤767px the training title is squeezed into a 56px column

`repo/assets/js/app.js` line 29708

Refuted by 0 of 2 verifiers.

Any director opens #/admin/training after this deploy. trnRow() now emits FOUR in-flow children
(.trn-sel, .trn-tile, .trn-body, .trn-acts) into a grid that training.css:58 declares with THREE
columns (`grid-template-columns: var(--trn-pick) minmax(0,1fr) auto`). The fourth child auto-wraps.
Measured with Playwright against the merged tree's own
tokens/base/components/pages/training/intranet CSS: at 1280px the row grows 78px -> 150px; the tile
slides out of column 1 into the 1fr column leaving ~600px of dead space; .trn-body is shoved to
x=859 and squeezed from 709px to 273px; and .trn-acts (Active/Inactive toggle, move-up, move-down,
edit pencil) drops to a second grid row at x=162 in a 56px-wide column, so the controls overflow
their cell. At 700px the @media(max-width:767.98px) rule at training.css:279 drops the grid to two

#### 4. [HIGH] A crash in gates/rules.mjs is now classified 'ok' by ops/audit.mjs — the gate reports green having checked nothing

`gates/rules.mjs` line 250

Refuted by 0 of 3 verifiers.

Commit 6ed08ba wrapped the whole of rules.mjs in try/catch (line 244) and turned any throw into
`find('P1','crashed',…)` at line 250. The file's tally (last line) prints only P1 and P2 counts: `1
findings (1 P1, 0 P2)`. ops/audit.mjs classify() reads `p0` from /(\d+)\s+P0/ (no match -> 0),
`failedN` from /(\d+)\s+failed/ (no match), and sawFail from /^\s*FAIL\b/m (no match), while RAN
matches `\d+ findings`. I simulated exactly that output through the real regexes: verdict 'ok'. So
if `await page.waitForSelector('#in-user')` times out — the sign-in input renamed, Chromium missing,
the walkthrough overlay changing again (the file's own header says it spent six days dead that way)
— the audit prints `ok  rules  1 findings (1 P1, 0 P2)` and NONE of the content-policy assertions
ran: the AUDIT/CITE/AI_LABEL scans over every route, the self-reported-requirement honesty check,

#### 5. [HIGH] Remove on the Link Registry pane is now a no-op for every shipped link — the save reports success and the row comes back

`netlify/actions/content.mjs` line 2210

Refuted by 0 of 3 verifiers.

A director opens #/admin/links, presses Remove on a shipped link that no tile references (the
`usedBy` guard permits it — dozens of the 75 shipped rows read "· not shown yet"), then presses
"Save Link Registry". `lkdel` splices the row out of the pane's local `reg.entries`;
`adminSaveLinks` computes `listDiff(shipped, reg.entries)`, which correctly sets `hidden[id]=true`
from the absence — and then line 2210 passes `keepHidden = (prev && prev.hidden) || {}`, which
`saveListOverrides` uses to REPLACE `ov.hidden` wholesale. The absence-derived hide is discarded.
The pane prints "Changes Saved. Linked pages updated." and does not repaint, so the row stays gone
on screen; on the next visit to #/admin/links (or any member's next page load) the link is back on
the Links list and on the directorate pages. Before this batch, `kvSet("linkRegistry", reg)` stored

#### 6. [HIGH] adminSaveContacts has no minimum-rows floor: a short or empty save hides every shipped contact site-wide, with no way to un-hide through the UI

`netlify/actions/content.mjs` line 2217

Refuted by 0 of 3 verifiers.

`ensureData("contacts")` resolves FALSE rather than rejecting when modules/contacts.json fails to
fetch, and route()'s gate deliberately paints anyway for a non-module page ("A shared file that
failed leaves its own pages thinner and is not worth a dead end here", app.js:12935-12938). So
#/admin/contacts renders with `DATA.contacts === null` → `rows = []` (app.js:35835) → an empty pane
with an enabled "Save the list" button. The director presses Save (or presses "Add a need", fills
one row, and saves). `adminSaveContacts` accepts it — unlike `adminSaveLinks` (content.mjs:2171
"Nothing to save.") and `adminSaveWorkshops` (content.mjs:1802 + "Leave at least one workshop
showing"), it has no length check and no leave-one-showing rule — and `saveListOverrides("contacts",
clean)` runs `listDiff`, whose absence rule marks all 12 shipped contact ids hidden. Every Who-to-

#### 7. [HIGH] Row order is not part of the override map, so Move Up / Move Down on the Contacts and Links panes silently do nothing

`netlify/lib/merge.mjs` line 470

Refuted by 0 of 3 verifiers.

Both editable-list panes ship explicit reorder controls. A director on #/admin/contacts presses Move
Up on "Media Requests" and presses "Save the list": `listDiff` stores `{v:2, rows:{…}, added:[…],
hidden:{…}}` — a keyed object plus an appended-only `added` array, with no position information at
all — and `mergeList` re-emits shipped rows in the FILE's order. The pane then does
`setListOv("contacts", r.contacts); rows = deep copy of DATA.contacts.contacts; paint();` so the
order visibly snaps back under the message "Changes Saved. People and Area Pages Updated." On
#/admin/links the same loss happens but the pane does NOT repaint, so the director sees their new
order until they navigate away and only discovers the reversion on the next visit. This is member-
facing, not cosmetic: `dpLinkList` renders "Forms and Tools" in registry order at the call sites

#### 8. [HIGH] The 1 MB body ceiling (0003) makes the new whole-site restore (c1363e2) permanently unusable in production — and its own suite passes because it runs on a near-empty database

`netlify/functions/api.mjs` line 875

Refuted by 0 of 3 verifiers.

A super admin picks a backup file in Admin › Maintenance. repo/assets/js/app.js:35104 posts the
entire parsed file as one JSON body: api("adminRestoreBackup", { backup: bkFull, apply: false }).
dispatch() reads Content-Length at api.mjs:875 and refuses anything over BODY_MAX_BYTES = 1 MB
(api.mjs:205) with a 413 and MSG.tooBig — "That was too large to send. If you were adding a photo,
try a smaller one." A real backup is far over 1 MB: readBackup (content.mjs:482) carries EVERY kv
row except ver:/rate:, which includes the `resources` row (repo/modules/resources.json is ~400 KB
and adminSaveResources/adminImportResources store it whole), `overrides`, every `ann:` and `evimg:`
image (IMG_MAX_CHARS = 260,000 base64 chars each), every `photo:` (24,000 chars each), plus twelve
months of `signins`, all `progress` and all `events`. Two stored images alone clear the ceiling. So

#### 9. [HIGH] The backup file carries `rem:` remember-me tokens, and a restore resurrects remembered devices that had been signed out, merged away or already spent

`netlify/actions/content.mjs` line 483

Refuted by 1 of 3 verifiers.

issueRemember (api.mjs:302) stores a 30-day credential as a kv row keyed `rem:<sha256(token)>` with
value {u, exp}. readBackup (content.mjs:483) selects every kv row except `ver:%`, `rate:%` and
backup_before_restore — so every live remember token is in the file. writeBackup
(content.mjs:551-554) deletes all kv rows on the same filter and re-inserts the file's, and `rem:<64
hex>` passes isSafeKey, so the rows are written back. Concretely: a member signs out on a shared
machine (forget → useRemember → kvDel, api.mjs:308-312) or an account is absorbed by
adminMergePeople (people.mjs deletes `rem:` rows by the account named inside them). Weeks later a
super admin restores a backup taken before that revocation to undo a content mistake. Every revoked
token is live again; anyone still holding one calls `resume` and gets a full 12-hour session plus a

#### 10. [HIGH] components.wizard() deletes the saved draft BEFORE the write is confirmed, so a refused or unreachable server destroys exactly the answers the draft feature exists to protect

`repo/assets/js/ui/components.js` line 1033

Refuted by 1 of 3 verifiers.

applyAll() runs `dropDraft(); dlg.close("done"); o.apply.onApply(state);` in that order, and
advance()'s Finish branch (line 1019) does the same. For the two wizards whose onApply posts
directly rather than filling a pane — announce (annWizPost, app.js:31853) and addperson (apFinish,
app.js:32862) — the dialog is gone and the server-side draft row is already deleted by the time the
reply arrives. Concretely: a director writes a banner announcement over five steps (draft saved on
each Next), presses "Post Announcement"; the POST comes back ok:false — the rate limiter refuses it
(netlify/lib/ratelimit.mjs), the function cold-starts past the timeout, or the connection drops and
api()'s own catch resolves with ok:false — and annWizPost does `toast(res.error || "Unable to Post
Announcement. Try Again."); return;`. The dialog is closed, the pane's own form is still empty

#### 11. [HIGH] The Undo button is never removed from the toast, so after the 6-second offer expires it stays an invisible, keyboard-focusable control that still re-runs the write

`repo/assets/js/app.js` line 1181

Refuted by 0 of 3 verifiers.

A director ticks 12 people on Admin › People, presses Set Directorate, picks "Engagement".
toastUndo() appends <button class="toast-undo"> to #toast and arms a 6 s timer that only does
t.classList.remove("show","toast-act"). Nothing ever removes the button. .toast hides with opacity:0
(intranet.css:1380-1384) — no display:none, no visibility:hidden — so the element stays in layout,
in the tab order and in the accessibility tree, pinned bottom-centre. #toast lives in index.html
outside #view, so it survives every route change. Ten minutes and several screens later the director
Tabs past the last control on a page, lands on an announced but invisible "Undo", presses Enter, and
the closure at app.js:29338-29341 re-issues adminSavePerson for all 12 usernames with the
directorates they held before — silently reverting the intervening work with no confirmation and

#### 12. [HIGH] Bulk Deactivate never excludes the acting director, so "Select everyone shown" + Suspend suspends the actor mid-loop, signs them out, abandons the remaining rows and paints the admin pane over the sign-in screen

`repo/assets/js/app.js` line 29401 (found independently by 2 reviewers: app-js-integrity, dialogs-undo-bulk)

Refuted by 0 of 3 verifiers.

A director opens Admin › People, ticks the header checkbox (selAllTick, app.js:29187-29188, "Select
everyone shown" — it ticks every non-.hide row, including their own), presses Deactivate, reads
"Suspend 30 accounts? They cannot sign in until each one is reactivated." (which lists only the
first 8 names and never says the reader is one of them) and confirms. selRun walks the ids
sequentially. When it reaches the actor, netlify/actions/people.mjs adminSetActive runs `UPDATE
people SET active = false` and then `DELETE FROM sessions WHERE username = u` — wouldEmptySuper only
refuses when this would empty the *super* tier, so a director, or a super with another super still
active, is not protected. The very next api() call in the loop comes back `auth:true`, and
app.js:10643 `if (res && res.auth && SESSION) signOut(true);` sends the page to #/signin. The loop

#### 13. [HIGH] The whole-site restore cannot accept a real backup: the router rejects any body over 1 MB before dispatch, and the backup file is inflated by 12 months of sign-in rows the restore never writes

`netlify/actions/content.mjs` line 2476

Refuted by 0 of 3 verifiers.

`adminSiteBackup` (content.mjs:2456) returns the entire site as one JSON object with no size ceiling
of any kind. To put it back, app.js:35104 and app.js:35125 POST that whole object as `{ backup:
bkFull, apply: false|true }`. api.mjs:874 and api.mjs:890 refuse any request body over
`BODY_MAX_BYTES = 1024 * 1024` (api.mjs:205) with 413 and `MSG.tooBig`, before JSON.parse and before
the action runs — so both the dry run and the apply fail, and the sentence a director reads on the
restore pane is "That was too large to send. If you were adding a photo, try a smaller one."
(api.mjs:102), which points at the wrong thing entirely. Above Netlify's own 6 MB edge cap the reply
is not JSON at all, so `r.json()` throws and app.js:10644 turns it into "Unable to Connect to the
Server. Try Again.". readBackup (content.mjs:482-508) puts every kv row except `ver:`/`rate:` into

#### 14. [MEDIUM] A restore changes people.tier and people.active but never touches the sessions table, so a demotion or deactivation it applies does not take effect

`netlify/actions/content.mjs` line 539

Refuted by 0 of 3 verifiers.

`writeBackup()` upserts `people` with `tier`, `active` and `must_change` from the file and writes
nothing else — no `DELETE FROM sessions`, no `UPDATE sessions SET tier`. The router authorises from
the session row, not from people: api.mjs:1026 `if (route.tier === "super" && session.t !==
"super")` and api.mjs:1023 `if (route.tier !== "user" && !session.a)`. The two actions that change
these columns deliberately fix this — adminSetTier does `UPDATE sessions SET tier = ${tier} WHERE
username = ${u}` (people.mjs:317, with the comment "a permission change that waits six hours is a
permission change somebody has to remember") and adminSetActive does `DELETE FROM sessions WHERE
username = ${u}` (people.mjs:285). Scenario: someone is promoted to super in September and it is a
mistake; a director restores the August backup to undo it. people.tier goes back to director, but

#### 15. [MEDIUM] A resumed wizard draft is silently truncated at 2000 characters per field, so a long announcement comes back cut off under a banner that says the answers are back

`repo/assets/js/app.js` line 99

Refuted by 1 of 3 verifiers.

wizDraftPlain() caps every string at 2000 characters on the way into the draft, and the server and
the Mock cap it again at the same 2000 (netlify/actions/content.mjs:1673, app.js:6446).
adminPostAnnouncement accepts 6000 characters of HTML (netlify/actions/content.mjs:2557), so the
wizard's own write path allows three times what its draft can hold. A director drafts a semester-
opening announcement in the ✨ — a few paragraphs with bold, a list and a link is easily over 2000
characters of innerHTML — leaves step 3 (which triggers keepDraft), is interrupted, and returns.
components.wizard() restores the draft and paints "Your unfinished answers are back. Discard Draft
starts again." — a positive claim of completeness — over a body that has lost everything past
character 2000, cut mid-tag. Nothing warns: wizDraftWrite's own comment states "nothing here reports

#### 16. [MEDIUM] The training requirement's reason lost its copy key and is now auto-stamped with a positional key, reinstating the exact two-layer bug IA-L30 claims to close

`repo/assets/js/app.js` line 27670

Refuted by 1 of 3 verifiers.

Commit 7f62cb6 replaced `ed("req:" + r.id + ":note", r.note, "p", "step-reason")` with a bare `'<p
class="step-reason">' + esc(r.note) + "</p>"` and gave it neither a key nor `data-nostamp` — the
sibling `.req-due` two lines below (app.js:27683) does carry `data-nostamp`, so the omission is not
the house pattern. `AUTO_SEL` (app.js:13588) includes `p`; the element is inside #view, has no
`data-edit` of its own, no `[data-edit]` ancestor (the h3 beside it is a sibling, not a parent) and
no `[data-edit]` descendant, so `autoStampRun()` (app.js:13638-13671) stamps it `data-
edit="auto:module/training:…"`. Repro: a director opens #/module/training, presses Edit, rewrites
the reason under "Brand Standards" and saves. editor.js records `state.data.text[key] =
el.innerHTML` (editor.js:1096) and `applyText()` (editor.js:382) writes it back on every render — so

#### 17. [MEDIUM] Ctrl-K palette paints an empty subtitle on every non-admin route in the published bundle — the 0028 blank-control class, recurred

`repo/assets/js/app.js` line 14071

Refuted by 0 of 3 verifiers.

`paletteFor()` builds each action row with `sub: tcHead(p.title)`, where `p` comes from `navPanes()`
→ `adminPanesBuild()` (app.js:28285), which sits INSIDE the ADMIN-TEXT region (28145-37601).
`ops/publish.mjs`'s `stripAdminText()` therefore rewrites every one of those titles to
`A("app:top:…")` in the shipped file — verified in the built bundle:
public/assets/v/ve89893be5468/js/app.js:11822 reads `title: edt("app:top:announcements",
A("app:top:announcements"))`, and line 3503 of the same file still reads `sub: tcHead(p.title)`.
`A()` returns "" until `ensureAdminText()` has run, and the only thing that runs it is
`adminRouteWantsText(page)`, which is `page === "admin"` (app.js:28312) — the Ctrl-K handler added
by 7e4b6a4 (app.js:11998-12009) fires on every route. Repro: a director signs in, lands on #/home,

#### 18. [MEDIUM] The toast's Undo button stays in the DOM and in the tab order after the toast fades, so a stale Undo can silently re-run a bulk revert

`repo/assets/js/app.js` line 1170

Refuted by 0 of 3 verifiers.

toastUndo() appends a real <button> into #toast. When the 6-second timer expires it removes only the
`show` and `toast-act` classes; the button is never removed. `.toast` (intranet.css:1380) is
`opacity:0; pointer-events:none` with no `display:none` or `visibility:hidden`, and neither opacity
nor pointer-events removes an element from the tab order. So after any Undo-bearing toast expires,
an invisible, focusable "Undo" button remains at the end of the document (#toast sits at
index.html:440, after everything) until some unrelated code happens to call toast(), which clears it
via textContent. A keyboard or screen-reader user tabbing to the end of the page lands on a control
with no visible focus ring (opacity 0) and, if they activate it, fires the stale closure: for a bulk
Set Directorate or Assign Training that means selRun() re-writes the captured prior values back

#### 19. [LOW] A content-policy report can inject forged lines into the function log the batch tells operators to read, from any unauthenticated caller

`netlify/functions/api.mjs` line 142

Refuted by 1 of 3 verifiers.

policyReportLines truncates to POLICY_LINE_MAX but strips no control characters, and the three
values it interpolates — violated-directive, blocked-uri, document-uri — come straight off the
request body. api.mjs:926 writes them with console.error, one call per line. A POST to /api with
Content-Type: application/csp-report and body [{"csp-report":{"blocked-uri":"x\ncsp:
directive=script-src blocked=https://evil.example page=https://home.badgersupports.org/"}}] prints
two log lines, the second indistinguishable from a genuine report. No session, no Origin and no Sec-
Fetch-Site are needed: fromAnotherSite (api.mjs:174-181) returns false when both headers are absent,
which is exactly the curl/script case, and the branch sits before any route or tier lookup.
netlify.toml's instruction is "deploy, leave it a week, read the reports … The function log is what

## Verdict

The completeness critic returned **stop**, rollback-safe **False**.

The deploy MECHANICS are clean, and I want to say that plainly because it is the thing everyone
worries about and it checks out: no environment variable, no manual step, no one-off script; the one
migration is idempotent, append-only and blocks the publish if it fails rather than half-applying;
the build cannot be skipped by the ignore rule and demonstrably succeeds on this tree; the router
boots with all three module-load assertions passing; the generated file the build does not
regenerate is in sync; the CSP stays report-only. Nothing here takes the site down on the first
request after deploy.  I still say stop, for one reason that is mine and one that is not.  Mine:
this push has no cheap undo. Two migrations delete live kv rows on an ordinary member's page load,
and reverting the commits leaves the Links list, the Who-to-Ask contacts and the Workshops list
reading the shipped defaults with every director edit invisible — and one Save in that state
destroys them for good. Twelve of the 54 commits also carry a destructive earlier version of that
same migration, so bisect and partial deploys are off the table. A batch you cannot back out of has
to be right the first time.  Not mine: it is not right the first time. Six findings already survived
adversarial verification, and they are not edge cases — Admin > Training's row grid breaks for every
director on every viewport; Remove on the Link Registry reports "Changes Saved" and the row comes
back, leaving a plain admin no working way to take a link off the site; a short Contacts save hides
all twelve shipped contacts site-wide, including the SPILL desk and the injury row, with no UI path
back; and the whole-site restore — the thing the runbook now documents as the way back from a
mistake — can never accept a real backup because the batch's own 1 MB body cap refuses it, and would
not be atomic if it could. That last one is the dangerous combination: an operator downloads a file,
believes they have a backup, and finds out they do not on the day they need it.  Fix those, re-cut,
take a restore point first, and push the whole thing as one commit range. The batch is good work and
most of it is correct; it just needs one more pass before it touches a database it cannot be rolled
back out of.

## Also fixed while applying

`apply.sh` regenerates `MAP.md` *before* staging the 71 files of the batch record, so the committed map
would have claimed 1064 tracked files against a tree of 1135 and failed the "code map still matches the
tree" check on the next run. The record was staged first here, and the map gate passes at 1135.

A bulk `git am` of all 54 patches failed twice, at different patches, with "does not match index". That
is not a patch defect: files written and indexed inside the same second are racily-clean and git refuses.
Each patch applies alone, and all 54 applied cleanly in a fresh worktree. That verified chain was used.

---

Generated from 146 review agents (4235 tool calls). Three verifiers errored on
provider safeguards; their findings were judged on the remaining votes.
