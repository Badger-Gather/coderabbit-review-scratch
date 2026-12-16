# The changelog — handoff

For whoever applies the next version entry to the site. Written 20 August 2026.

Read this before touching anything. It is short because the job is small; it is written down
because four of the traps in §6 have each already shipped as a live defect once.

---

## 1. State right now — THE SITE HAS NOT BEEN CHANGED, AND THE PORT IS ONE COMMAND

Nicholas's instructions, 20 August 2026: **"Do not edit the site, I just want a list of all the
changes."** Then, after settling the numbering: **"Other sessions are building, try to be ready to
port using one command, don't touch main files."**

So nothing on the site has moved. `repo/modules/changelog.json` and `ops/p6_changelog.mjs` are
byte-identical to `HEAD`, verified by md5 rather than by reading the diff. The page still holds 23
versions, newest v23, and its check is green on them: 15 of 15.

**The port is ready and waits for one command:**

```
node tools/port_changelog_semver.mjs --dry     # says what it would do, changes nothing
node tools/port_changelog_semver.mjs           # does it
```

It refuses in five places, copies both files aside under `_changelog-port-backup/<timestamp>/`
before writing a byte, and **rolls both files back automatically if the check goes red**. Proved
end to end against copies in a scratch tree, not against the real files: 14 assertions green after
the port, and seven deliberate breaks each caught by the assertion that names the cause.

**The files, and which is the source of which:**

| File | What it is |
|---|---|
| `CHANGELOG-consolidated-source.md` | **The source.** His consolidated changelog, 8 versions, 220 changes. Edit the wording here. |
| `tools/build_changelog_semver.mjs` | Turns that markdown into the page's data shape. Generated, never typed. |
| `changelog-v1.0.0-proposed.json` | Its output. What the port writes onto the page. |
| `tools/port_changelog_semver.mjs` | The one command. Guards, backup, apply, verify, roll back. |
| `changelog-v25-proposed.json`, `CHANGELOG-v0.1-to-v25.md` | **Superseded** by the above. They hold the earlier 25-version plan. Move them aside. |

## 2. His four rulings, 20 August 2026 — do not relitigate these

**Old numbers are gone.** Twenty-three counting numbers become eight three-part ones. He was shown
the trade — anything that ever quoted v22 stops resolving — and chose it anyway. There is no
mapping line and no "was v22" beside anything.

**No guesswork tag, anywhere.** Eleven entries used to carry a tag saying they were written
afterwards from the build record; he asked for that tag on 31 July and withdrew it on 20 August:
*"I don't need that tag."* The three assertions that enforced it are retired by the port, and one
new assertion replaces them — that no entry carries the flag at all. **The cost is real and is
written into the check: everything under v0.1.0, and parts of v0.2.0 and v0.4.0, was written after
the fact, and the page no longer says so.** A single re-added flag would be worse than none,
because it would mark one entry as uncertain and leave seven equally reconstructed ones reading as
record.

**The page's own date style, ranges kept.** `2–20 August 2026`, not `2026-08-02 to 2026-08-20`.

**Other sessions are building.** Do not edit in place and do not stage broadly. See §7.

### What the port does to the check

Fourteen assertions after, fifteen before. Two corrected, two replaced, three retired, two added.

- **corrected** — the version pattern (`/^v\d+[a-z]?$/` rejects `v1.0.0`), and the sort key.
- **the sort key is the one that mattered.** It was `Number(String(v).replace(/[^\d]/g, ""))`,
  which deletes the dots. Under the new numbering that gives v1.0.0 = 100 and v0.7.0 = 70, so the
  order comes out **right, by accident** — until a minor number reaches ten, at which point
  v0.10.0 also flattens to 100 and collides with v1.0.0. The list would have sorted wrong on the
  tenth release and nothing would have said a word.
- **replaced** — the gap walk becomes "the sequence steps one position at a time"; "where the
  record starts" becomes "the numbering paragraph names the version the site went live on".
- **added** — "every release's weight matches its version number", so the coloured band on a card
  is derived from the number rather than typed beside it.

## 3. There is one file, and this is the whole job

**`repo/modules/changelog.json` is the source and the only source.** Verified 20 August 2026:

- No `kv` override exists for it. This is the **exception** to the standing rule that a repo
  module file is the floor and the database is the fact — that rule holds for `contacts_list`,
  `area_content`, `overrides`, `training_plan`, `event_types`, `wall_notes` and the rest. It does
  not hold here.
- No Netlify function serves it. `netlify/lib/builtin-content.mjs` and
  `netlify/lib/builtin-modules.mjs` contain the string `changelog` **zero times**.
- The browser fetches `/modules/changelog.json`. Netlify regenerates that from the repo file on
  every deploy by running `node ops/build_public.mjs` itself.

So the job is: **edit the JSON → run the gate → commit.** Nothing else. You do not need to rebuild
`public/` locally, and on this machine you cannot (§7).

---

## 4. Run the gate. It is not optional and it is not slow

```
node ops/p6_changelog.mjs          # 15 assertions, about a second
```

It should print `15 passed, 0 failed`. It is also assertion 4 of `node ops/check.mjs`.

**This gate reads the renderer to decide what to check.** It parses `renderChangelog()` out of
`repo/assets/js/app.js`, extracts every `r.<field>` the function touches, and fails on any field
present in the data that no code path will ever display. That design exists because of a real
defect: two releases stored their fixes under `fixes` and their known issues under `known`, while
the renderer reads `fixed` and `open`. Seven fixes and two known issues were in the file, in the
package, in every backup — and invisible on the page. Nothing errored. Nothing could have: the
JSON was valid and the renderer was correct.

**Consequence: adding a genuinely new field means teaching the renderer first.** That is the right
order and the gate enforces it.

---

## 5. The shape of one release

```json
{
  "v": "v26",
  "date": "1 September 2026",
  "title": "One line saying what the version was",
  "tone": "major",
  "reconstructed": true,
  "members": ["…"],
  "admins":  ["…"],
  "fixed":   ["…"],
  "open":    ["…"]
}
```

- **`v`** — `vN` today. Newest entry goes **first** in the array.
- **`date`** — free text. A range is fine (`"2–20 August 2026"`). Every entry must have one.
- **`title`** — every entry must have one.
- **`tone`** — one of `major`, `minor`, `patch`, `recon`, and **nothing else**. The gate reads the
  styled set out of `repo/assets/css/intranet.css` rather than from a list typed into the check,
  so a fourth tone renders as an unstyled band that reads as a broken card, and is a finding.
- **`reconstructed`** — only for a version packaged without notes, whose entry was written
  afterwards from the build record. It must **also** say so in words in one of the four lists;
  colour alone reads as fact to anyone who cannot see the difference.
- **the four lists** — at least one must be non-empty. An entry that says nothing fails.

**There is no `current` field and there must never be one.** The version the page reports as
running is derived from `releases[0].v`. It used to be stored beside the list, and it sat at v16
while the project reached v22 — six versions of quietly telling a director the wrong thing. The
gate asserts both halves: no stored `current`, and the renderer still deriving it.

---

## 6. His rulings, and the traps

**Numbering, 20 August 2026.** His prompt held two instructions that could not both hold
(*"renumber so the real record starts at 1"* and *"a map from v0.1 to v25, v25 is go-live"*).
Shown the count — eight entries below the point written notes begin, so restarting at 1 puts
go-live at 17 — he chose to keep 25. So: v1–v8 become **v0.1–v0.8**, and **v9 upward never moves**,
because a version number quoted in a note, an email or a file name is a fact about the past and
renumbering it is a lie about it. The eleven reconstructed entries are exactly v0.1–v0.8, v12,
v17, v20; the gate asserts that set.

**Headings.** The 23 existing entries keep the headings they have. Asked whether to rewrite them
plainly he said **leave them**. The record reads as it was written at the time.

**Voice, from v24 onward.** *"It is just supposed to be a change log, no narrative, text, morale
framing."* The drafted v24 and v25 are written that way — a flat statement of what changed, one
per line, no scene-setting and no congratulation. Do not impose it upward; see the heading ruling.

**Dates.** A version is dated the day it was **packaged and handed over**, not the day it reached
anybody.

**Still-open lists are load-bearing.** The `open` list is what earns the page its trust. Never drop
an item because it is embarrassing or has been open a while; move it to `fixed` when it is fixed.

### The traps, each of which has cost something

1. **`fixes` / `known` instead of `fixed` / `open`.** Shipped, invisible, sat there. §4.
2. **A stored `current`.** Shipped, drifted six versions. §5.
3. **An unmarked entry below the record.** Fiction in a release note is worse than a gap. The gate
   fails any entry numbered below v9 that is not `reconstructed`.
4. **A check that passes by accident.** Renumbering to `v0.N` breaks one assertion loudly (the
   `/^v\d+[a-z]?$/` pattern) and three quietly. `num()` is
   `Number(String(v).replace(/[^\d]/g, ""))`, which reads `"v0.1"` as `1` — the correct sort
   position, reached by deleting the character that carried the meaning, and correct only until a
   `v0.10` reads as `10`. The gap walk is worse: one loop stepping by 1 from `Math.min()` starts at
   0.1 and asks after v1.1, v2.1, v3.1, reporting all of them missing. And the reconstructed-set
   assertion compares those accidental integers against a hardcoded `[1..8, 12, 17, 20]`.
   **After any change to the shape of `v`, read every assertion that touches it and say out loud
   why each still passes.** Green is evidence of nothing until its reason is stated.
5. **Calibrate in both directions.** Four deliberate breaks are enough and were used once already:
   a version numbered `vX` · one removed from the middle of a run · one wrongly marked
   reconstructed · one left unmarked below the record. Each must be caught by the assertion that
   names the cause, not by a neighbour.
6. **Gaps.** If you create one, the scheme note on the page has to explain it — the gate greps for
   the word `gap`. The note must also keep the phrase `record starts` or `starts at`.

---

## 7. Environment — the Cowork device bridge

- **This filesystem refuses `unlink`.** `rm`, `rmdir` and anything whose write path is
  delete-then-create fails with `EPERM` / `Operation not permitted`.
- **`ops/build_public.mjs` cannot finish here.** It prunes empty directories with `rmdirSync` and
  dies at the end. This does not matter: `public/` is gitignored scratch and Netlify runs the build
  itself on its own disk.
- **`git checkout -- <file>` fails.** Use `git show HEAD:<file> > <file>` — a plain write.
- **`git add` and `git commit` both work**, but leave `.git/index.lock`, `.git/HEAD.lock` and
  `.git/objects/**/tmp_obj_*` behind. A leftover `index.lock` blocks the next git write. Open every
  git-write call with:
  `for L in HEAD.lock index.lock; do [ -e ".git/$L" ] && mv ".git/$L" ".git/$L.stale-$(date +%s%N)"; done`
- **More than one session works in this folder at once.** Naming paths in `git add` does not bound
  a commit: the index is shared, and a concurrent session's staged work will be swept in. That
  happened on 20 August — a commit meant to carry 2 files carried 13. **Run
  `git diff --cached --name-only` immediately before every commit**, or commit with an explicit
  pathspec (`git commit -F msg -- path1 path2`), which ignores the index for everything else.
- **`git push` is Nicholas's**, and a push to `main` is a paid production deploy.

---

## 8. Where the facts for a new entry come from

Not from memory, and not from a state block. From the build record:

```
git log --since=<date of the last entry> --date=short --pretty=format:"%ad  %h  %s"
git log <first new commit>^..HEAD --pretty=format:"%h|%ad|%s%n%b%n---END---" --date=short
```

The commit bodies in this repository are unusually complete — most of the drafted v24 was written
straight out of them. Sort what you find into the four lists by **who sees it**, not by what part
of the code it touched: a member does not care that a stylesheet declared `.btn` twice, they care
that every pencil on the site was a hairline.

---

## 9. Before you finish

- `node ops/p6_changelog.mjs` → `15 passed, 0 failed`.
- Every assertion you changed, calibrated on a deliberate break.
- The generator re-run, so the document and its source agree.
- The existing entries carried through unchanged — **count them, do not assume.** Compare against
  a copy taken before you started and report the number that matched.
- `git diff --cached --name-only` read immediately before the commit, or an explicit pathspec.
  Never `git add -A`: the working tree carries other sessions' files, and
  `.claude/settings.local.json` is not ignored in this package.
- Tell Nicholas what is in it, in plain words, and leave the push to him.
