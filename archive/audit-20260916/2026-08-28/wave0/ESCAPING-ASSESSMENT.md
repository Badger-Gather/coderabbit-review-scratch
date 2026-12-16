# ASSESSMENT — the words that print their own tags

## 1. THE ONE-LINE ANSWER

Nothing is broken in the code — the site has two places words can live, one of which treats them as formatting and one of which treats them as plain letters, and last week a maintenance job moved a batch of your saved edits from the first place to the second without changing the words, so the same bytes that used to draw a link now spell one out.

## 2. THE ROOT CAUSE

The site paints a sentence one of two ways depending on where the sentence is stored.

- **A saved edit (an override) is painted as formatting.** `repo/assets/js/editor.js:381` — `setHtml(el, html)` is `el.innerHTML = html`. Whatever you saved is handed straight to the browser as markup. It is stored that way too: `editor.js:742` captures `el.innerHTML`, never the plain text.
- **The same sentence in the project files is painted as letters.** `repo/assets/js/app.js:357` — inside `ed()`, `if (!raw) body = esc(body)`. Every `<`, `>` and `&` is turned into something the browser shows rather than obeys.

Two renderers, one set of words. On 27 August, commit `86aebd0` ("The database sweeps itself, and 26 of your saved edits become the words in the project") copied 26 saved edits out of the database into the files, and then the follow-up cleanup deleted the database copies as "already equal to the files". The bytes were equal. The rendering was not. The moment the database copy went away, the file copy took over and started spelling the words out.

I can prove the two halves held identical bytes. `_run/db-to-git-20260828/snapshot-20260828.json` records a fingerprint of every override the cleanup deletes. Its fingerprint for `module:links:note` is `6bea8cab2718370f`, and the sha256 of the exact string now sitting at `repo/modules/links.json:4` is `6bea8cab2718370f`. Same for `account:signoutNote`: the snapshot says `d63acb38013f35f5`, and so does the literal at `repo/assets/js/app.js:26279`. Both keys are listed in `_run/db-to-git-20260828/kv-cleanup.mjs` under the reason `same` — deleted for being identical to the files.

**Are the three cases one cause?** Two of them are, one is not.

- **Case 1 (Links) and case 3 (`home:reportText`) are the same cause** — the 27 August fold. Case 1 is the fold plus the deletion: `86aebd0` replaced `links.json`'s note, which had read *"Your team first, then the ones everybody uses."*, with the full `<a href="https://links.badgersupports.org" …>` element. Case 3 is the fold alone: `86aebd0` changed `app.js:14305` from *"Have a question or concern? See reporting options below."* to the same sentence with a trailing `&nbsp;`. Three siblings were folded in the same commit and have the same defect.
- **Case 2 (the quiz) is an older, unrelated accident.** `<strong>NOT</strong>` was authored into `repo/modules/competencies.json` on 2 August by `9c4b551` and recased to `<strong>not</strong>` on 10 August by `e54c664`, against a renderer (`app.js:25418`, `esc(q.q)`) that has escaped since the repo's first commit. It looks like the others; it shares no cause with them.

**One correction to your report.** `home:reportText` is not a live wording override. It is absent from the 28 August snapshot entirely. The `&nbsp;` is a hard-coded default in the shipped file at `app.js:14305`. Editing an override will do nothing, because there is no override to edit.

## 3. IS THIS NEW?

**Not from today's 19 commits — but yes, this is new, from the night before them.**

Today's wave (`983b927..aeccb91`, 19 commits) did not touch a single one of these. `git diff --stat 983b927..aeccb91 -- repo/modules/links.json repo/modules/competencies.json` returns nothing at all, and none of the app.js changes in that range covers lines 14270, 14305, 19719, 25418, 26279 or 28943.

The brief I was handed said this was therefore not a regression. That is half right and it points at the wrong line. `git blame` on `app.js:19719` (the Links note renderer) and `app.js:25418` (`esc(q.q)`) is old, yes — but the renderer is not what moved. The *content* moved. `git log -S` on the links note returns exactly one commit: `86aebd0`, 27 August 2026, one day before the wave. Same for all four entity strings — `git show 86aebd0 -- repo/assets/js/app.js` shows every one of them being added.

So: the Links note and the three `&nbsp;`/`&amp;` strings are three days old and came from the database-to-git fold, not from anything published today. The quiz is 26 days old and predates all of it.

## 4. HOW BIG IS IT

Six strings are printing wrong right now, not three. Four more are wrong but currently unreachable.

**Printing to every signed-in person (4 strings, 3 screens):**

| What it says now | Where | Since |
|---|---|---|
| `<a href="https://links.badgersupports.org" target="_blank" rel="noopener">Find all links at links.badgersupports.org</a>` | Links page, the hint line under the heading, on the default board view | the cleanup deleted the override (27–28 Aug) |
| `Badger Supports Resource Finder&nbsp;` | Home, Resources card (`app.js:14270`, key `home:resText`) | 27 Aug |
| `Have a question or concern? See reporting options below.&nbsp;` | Home, Concerns strip (`app.js:14305`) | 27 Aug |
| `This signs you out on this device. Work &amp; Progress are saved.` | My Account, the Sign Out card (`app.js:26279`) | the cleanup deleted the override |

Two of those are on Home, the first screen after sign-in, in cards side by side. You reported one of them and not the other.

**Printing to directors and supers (2 strings):**

- `Add additional permissions.&nbsp;` — Admin → one person → Permissions (`app.js:28943`), since 27 August.
- `… Such as &amp;` — the notice-import "Automatic Corrections" summary (`app.js:33179`), which is a line about fixing entities that prints an unfixed one. The investigators date this to early August, from a different commit; I did not verify that date myself.

**Wrong but nobody can see it (4 strings):**

The three quiz questions in `competencies.json:736, :753, :770` are real, but the module is switched off. `repo/modules/registry.json:222` sets `"status": "soon"` with `"hidden": true`, and `app.js:17867` answers *"Page Not Found"* for any module in that state before it renders anything. Commit `8a8f0f8` on 18 August did that. So members read the literal tags from 2 August to 18 August — sixteen days — and cannot reach the page today. It will come back the day that module is turned on. There is also an inert `&rsquo;` at `competencies.json:289` in a field nothing currently paints.

Two of the six investigators reported the quiz as currently visible to members. Having read the registry and the short-circuit myself, I think they are wrong and the module is unreachable. That is worth you confirming with one click, because it changes whether the quiz is urgent or merely pending.

**Why nothing caught it.** The only check that reads a finished page the way a person would, `gates/rules.mjs:167`, strips `&nbsp;` to a space and decodes `&amp;` before any rule runs — so a printed `&nbsp;` disappears from the check entirely, and printed tags survive only as the stray words "strong not /strong", which nothing tests for. And `app.js:346-347` carries a written, dated claim that no module file reaches this renderer carrying markup. It was true when it was written on 20 August. `links.json` made it false seven days later, and nothing re-runs the measurement.

## 5. THE INVERSE RISK

You asked about words showing as tags. The opposite problem also exists, and it is more serious than the one you reported.

**Three fields are painted as live formatting when they should be plain letters, and any director can write them.** `app.js:363`, the helper `edt()`, returns its default *completely untouched* when no saved edit exists — the tag-stripping only happens on the override branch. Three places hand it a stored value as that default and drop the result straight into the page:

- `app.js:15504` and `:15505` — a resource's **name** and **description**, on the Wellness page's Recognize/Respond/Refer card.
- `app.js:15547` — a resource's **name**, in the Featured Resources block on Wellness, Business Development and Programs.
- `app.js:16845` — a link registry entry's **label**, on the Executive page.

Nothing filters those on the way in. `netlify/actions/content.mjs:1802` (`adminSaveResources`) runs `checkResources()`, which I read at `content.mjs:2536-2589`: it checks the id format, that a name is non-empty, the web address, and the tag vocabulary — it never touches `name` or `what` — and then stores the caller's object whole at `content.mjs:1809`. `adminSaveLinks` (`content.mjs:1672`) checks only that a row has an id, a label and an https address. And the stored copy wins over the file: `app.js:10576` replaces the built-in resources with whatever the database holds. So a director editing a resource name can put script into it and it runs in every member's browser on those pages. Two lines beside it show the intended contract — `app.js:15557` writes `esc(r.actLabel || …)`, and the Resources page's own card writes `esc(it.name)`.

**Three smaller ones, super-admin only:**

- Five saved-edit keys are not sentences at all — they are the fragment `target="_blank" rel="noopener"`, spliced into the middle of a link's opening tag at seven places (`app.js:15465, 15754, 17014, 17072, 17184, 19856, 20506`). A value written there needs no `<` in it, so the server's cleaner passes it through unchanged.
- The saved-link store accepts any text as a web address. `content.mjs:2124-2128` applies only `String()` and a length ceiling — no scheme check — and `editor.js:409` sets it as a link's destination for every viewer. That is the same shape as the hole you had fixed this morning for directorate cards, on a different store.
- The cleaner that runs when you paste into an editor has a gap. `app.js:1128-1132` and `:1148-1151`: when it meets a tag it doesn't recognise, it lifts that tag's children into the page and then deletes the wrapper — but it never inspects the children it just lifted. So `<section><img src=x onerror=…>` comes out with the image and its handler intact. Pasting from Word or a web page is the documented normal way to use that editor.

**What I checked and found clean:** announcements are cleaned on the server and again on read; the notice document and event descriptions are cleaned on the server, and one investigator put 24 hostile inputs through that server cleaner and into a real browser with nothing executing; the Resources page cards, people cards, shout-outs, workshops, link tiles, job aids and the quiz all escape properly; the wording-override store itself is cleaned on save. The three reported symptoms are **not** security problems — the escaping is working exactly as designed.

I would treat the resource-name path as the most urgent thing in this whole assessment, ahead of the cosmetic problem you reported. It is a source read, not a browser test — one investigator says they reproduced it — so confirm it before acting on it, but the read is unambiguous.

## 6. THE CHOICE HE HAS TO MAKE

**The Links note.** Make it plain text. The link is worth having, but smuggling an anchor into a field called `note` is the wrong way to get it — nine other module notes are painted the same way and would all have to become formatting-capable to make this one work, and one of those notes is director-editable. Turning that renderer into a formatting renderer for the sake of one sentence widens a door across ten screens. Cost of plain text: the sentence stops being clickable unless the Links page is given a real button or link element of its own, which is the change actually worth making. Recommendation: **plain text now, a proper link element later.**

**The four entity strings** (`home:resText`, `home:reportText`, `account:signoutNote`, `app:onePerson:permHow`). Make them plain. Three of the four are a trailing hard space that does nothing at the end of a paragraph — an artefact of somebody pressing space in the editor — and the fourth is an ampersand. There is nothing here anyone wants rendered. Do **not** turn these into formatting fields: they are saved-edit keys, so allowing formatting on them means whatever any super types there is handed to the browser as markup at four places on Home, Account and the admin screen. Recommendation: **plain text, zero cost.**

**The quiz.** This is the one that is genuinely two-sided, and the two halves of the site currently disagree with each other. The server stores quiz text as formatting — `netlify/actions/content.mjs:1772` runs the question through the cleaner, and `:1773`, `:1775`, `:1780`, `:1782` do the same for the options, the explanations and the source line. The page then prints all five as letters (`app.js:25418, 25421, 25424, 25425`). Both halves are internally consistent and both are wrong about each other, which is exactly why no check flags it. The consequence outlives any content fix: a director who types bold into the question editor gets it saved, gets told it saved, and every member reads the tag names.

- *Allow formatting on quiz text.* Emphasis on "which response does **not** help" is genuinely load-bearing — stripping it silently flattens three questions whose whole point is the negative. But this direction means a director-typed link can appear inside a member-facing question, and it leans on the paste cleaner that currently has the gap described above. I would not take this direction while that gap is open.
- *Make quiz text plain.* Change the server to store it as plain letters, mirrored in the demo twin, and take the tags out of the three questions. Cost: emphasis in a quiz question becomes impossible until someone builds a proper way to do it, and any formatting a director has already saved in a quiz is dropped on their next save.

Recommendation: **plain, for now** — take the tags out and let the questions carry the weight in words ("Which response does not help?" with the negative spelled out, or "Which response is unhelpful?"). Then close the server/page disagreement in a separate, deliberate change, both halves in one edit. The module is switched off, so you have time to do this properly rather than fast.

**The general risk of the "allow formatting" direction.** Every field you move to that side is a field where a director or super's typing is handed to browsers as instructions rather than words. The server cleaner is genuinely sound — it survived every attack the investigators threw at it — but the page's own second cleaner has the hoisting gap, the saved-link store has no address check, and five saved-edit keys are tag fragments rather than sentences. Widening what renders as formatting multiplies the value of all three of those. Whatever you decide, nothing typed into a form should reach the page as formatting without going through the cleaner on both sides.

## 7. WHAT I WOULD DO FIRST

One commit, content only, no renderer touched:

- `repo/modules/links.json:4` → `"Find all links at links.badgersupports.org"`
- `repo/assets/js/app.js:14270` → drop the trailing `&nbsp;`
- `repo/assets/js/app.js:14305` → drop the trailing `&nbsp;`
- `repo/assets/js/app.js:26279` → `Work & Progress are saved.`
- `repo/assets/js/app.js:28943` → drop the trailing `&nbsp;`
- `repo/assets/js/app.js:33179` → `Such as &`
- `repo/modules/competencies.json:736, :753, :770` → take out the `<strong>` tags and reword the negative; `:289` → a real apostrophe

Then regenerate the built copies — `netlify/lib/builtin-admintext.mjs` and `netlify/lib/builtin-content.mjs` carry the same bytes, and `repo/assets/js/copy-index.js` is generated — or the published site will not change for the admin strings.

**And one thing before you call it fixed.** The editor stores what it captures from the page, and what it captures is markup. If any super has entered edit mode and saved on the Home concerns paragraph, the Account sign-out note or the Links hint since 27 August, the already-broken form is now baked into the database as a saved edit, and a saved edit wins over the file. Fixing the file will look like it did nothing. Check the saved-edit store for `home:resText`, `home:reportText`, `account:signoutNote`, `app:onePerson:permHow` and `module:links:note`, and delete any that hold the mangled version.

**What this does not fix:**

- The Links hint stops being a clickable link until a real link element is added to that page.
- The server and the page still disagree about the quiz. The next director who types bold into a question gets tags, with no warning.
- The fold job will do this again. It verified that the copied bytes matched the database — which is precisely the check that cannot see this problem. It needs to compare what a person *reads* on both sides, not what is stored.
- No check anywhere looks for a printed tag or a printed `&nbsp;`, and the one place that reads a finished page erases both before it looks.
- None of the security items in section 5 is touched by any of this.

## 8. WHAT IS STILL UNKNOWN

- **Whether saved edits still exist for these keys in the live database.** I could not look — the database was out of bounds for this work. What I can prove is that on 28 August the cleanup's own snapshot listed `module:links:note` and `account:signoutNote` with fingerprints matching the file bytes exactly, and marked both for deletion. The fact that you are seeing the tags is itself the evidence that the deletion landed. A useful confirmation: **if the Links page shows tags, the Account page should be showing `Work &amp; Progress are saved.` right now.** If it is, the story in section 2 is right. If it is not, the override for that key survived and the picture needs revisiting.
- **Whether you actually saw the quiz tags on the live site.** That module answers *Page Not Found* today. Either you saw it before 18 August, or you saw it somewhere other than the member-facing page, or my reading of the switch is wrong. Worth one click.
- **The security findings in section 5 are source reads.** They are unambiguous reads, and one investigator reports having reproduced the resource-name one and the paste-cleaner one in a real browser, but I could not run either myself here. Confirm in a browser before acting.
- **Whether a bare web address in the Links hint would still be clickable.** One investigator says that field does not get automatic link detection; I did not check it. A browser test settles it, and it decides whether "plain text" costs you the link or not.
- **Two investigators measured the two halves of the cleaner against each other and found them disagreeing on 7 of 12 and 30 of 55 test inputs**, against a comment in `netlify/lib/sanitize.mjs:51` that claims they are identical. Neither result is a security gap — the page's half is equal or stricter each time — but one difference is visible: the server adds "open in a new tab" to in-page links where the page's half deliberately does not, so an internal link in the privacy notice or a saved announcement starts opening a second tab once a director has saved that document. I did not re-run that comparison.