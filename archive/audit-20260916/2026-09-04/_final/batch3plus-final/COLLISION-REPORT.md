# The f1 / f2 collision — what it actually was

**Tree `/home/claude/w`, branch `final-20260904`, handed over at `9469ac6` with three suites red.
One commit: `0be893f`. `node ops/check.mjs` now ends `everything passed — this is worth a
deploy`.**

---

## What the cause actually was

Not the shape any of us guessed. The backup does not enumerate a list f2 changed, does not read
a key f2 renamed, and does not write a shape f2's floor refuses. `SITE_STORES` already carries
both the override maps and the old wholesale keys (f2 put them there in the same edit), the
floor only runs inside `adminSaveContacts` / `adminSaveLinks` / `adminSaveWorkshops` and a
restore writes `kv` by statement, and the compatibility copies travel in the file exactly as
they should.

**`netlify/actions/content.mjs` lost `asMaintenance` from its `db.mjs` import while gaining ten
calls to it, and the two halves of that came from different lanes.**

```
/home/claude/f1/netlify/actions/content.mjs:9   import { sql, asMaintenance } from "../lib/db.mjs";
/home/claude/f2/netlify/actions/content.mjs:9   import { sql } from "../lib/db.mjs";
/home/claude/w /netlify/actions/content.mjs:9   import { sql } from "../lib/db.mjs";

uses of asMaintenance in that file:   f1 = 10      f2 = 1, and it is a comment saying so
```

* **f2, commit `bd8e17c`** (item 1 — no migration runs on a member's read) made `listOverrides()`
  convert a wholesale copy **in memory** and store nothing. Its own report says it plainly: *"No
  `asMaintenance`, because there is no write at all."* That was the file's only caller. The name
  came off line 9 with the call, correctly, in a tree where nothing else needed it.
* **f1, commits `f21ce2e`..`9469ac6`** made the backup travel in parts and put every one of the
  new *carrying* writes through `asMaintenance()` — `stageParts`, `dropParts`,
  `adminRestoreBegin`'s head row, `adminRestorePart`, and the restore's own cursor row — so the
  edit log keeps the one row that says a copy was taken instead of twenty rows that say a part
  arrived. In f1's tree line 9 already read `import { sql, asMaintenance }`, so f1 never had to
  touch it.

Two edits to one file, on different lines. Git merged them without a word, and took f2's line 9
together with f1's ten call sites. Every one of those call sites is on the path a super admin
takes when they press Download or choose a file to restore, so both actions threw a
`ReferenceError` at the first thing they did, and the router turned it into *"Something went
wrong. Try again."*

**Neither lane's design gave, and neither had to.** f1's staging-and-parts design is right and
untouched; f2's read-writes-nothing design is right and untouched. The collision was a missing
name, not a disagreement.

## What I changed

One line in `netlify/actions/content.mjs`, plus ten lines of comment above it:

```js
import { sql, asMaintenance } from "../lib/db.mjs";
```

The comment says that `asMaintenance` is as load-bearing in this file as `sql` is, names what
uses it and why, and says the thing that would have prevented this: *a missing import is not a
syntax error — it is a ReferenceError thrown at the moment a super admin presses Download,
swallowed by the router — so if you remove the last use of it, run the backup once before you
tidy this line.*

**Both halves**: the Mock in `repo/assets/js/app.js` has no imports to lose and is untouched;
`gates/parity.mjs` is clean. **No limit moved**: the 1 MB body ceiling stands, f1's 300,000
characters/240 parts stand, f2's ~22 KB of compatibility copies still travel in the file, so
nothing was appended to `CONTRACT.md`.

## The proof

**Reproduced first** (`evidence/01-repro.txt`). The router swallows the error into one sentence,
but a caller holding the build key gets the stack beside it (`netlify/functions/api.mjs:1185`),
so the rig on port 8910 was driven with `secret` set rather than by calling the handler directly:

```
adminSiteBackup    ReferenceError: asMaintenance is not defined
                     at stageParts (netlify/actions/content.mjs:1122:3)
                     at Object.run (netlify/actions/content.mjs:3163:35)
adminRestoreBegin  ReferenceError: asMaintenance is not defined
                     at Object.run (netlify/actions/content.mjs:3191:7)
```

and, on the same rig after the fix, `{"ok":true,"id":"98f71dbb…","part":0,"parts":1,…}` and
`{"ok":true,"id":"7d9ad997…","partChars":300000,"partMax":240,"parts":1}`.

**Green** (`evidence/02-check-green.txt`, and again on the committed tree after the
refold and the rebuild — `evidence/05-check-final.txt`), all three suites under their own names:

| suite | handed over | now |
|---|---|---|
| the edit log — and that reads leave no trace | 83 passed, **5 failed** | **88 passed, 0 failed** |
| every action, every tier of caller | 1188 passed, **2 failed** | **1190 passed, 0 failed** |
| a copy of the whole intranet, taken and put back | 4 passed, **2 failed** | **57 passed, 0 failed** |

The backup suite's jump from 6 assertions to 57 is the fix, not a change of scope: the suite
seeds a 5 MB database and then stops at its first assertion when the download throws, so the
other 51 never ran.

## The mutation

`asMaintenance` taken off the import again, and the whole of `node ops/check.mjs` re-run
(`evidence/03-mutation.txt`). All three suites redden **under their own names**, and the last
thirty lines of that run are byte-identical to `out/check-final86.txt` — the failure this task
was handed:

```
$ diff <(tail -30 out/fix2/evidence/03-mutation.txt) <(tail -30 out/check-final86.txt)
$ echo $?
0
```

so the mutation does not merely redden something, it reproduces exactly the five edit-log
failures, the two tier-matrix failures and the one backup failure, with the same counts.

---

## What would have caught this before integration

**A pass that resolves every identifier in every server module against that module's imports
and declarations, run on the merged tree the moment the merge exists.** This bug is invisible
to every net that was actually in the way: git merged it silently because the deletion and the
uses are on different lines; `node --check` sees nothing because the file is syntactically
perfect; importing the module raises nothing because the *import statement* is valid — ESM only
complains about a missing **export**, never about a name a function will reach for later; and
both lanes' own suites were green because each drove its own actions in a tree where line 9 said
what that lane needed. The only net that did catch it is the tier matrix, which drives all 1,190
action-and-tier pairs against a seeded database — the most expensive check in the repo, run last,
after a build. I wrote the cheap one as a prototype to make sure this recommendation is a
measurement and not a suggestion: 100 lines on the `acorn` and `acorn-walk` this repo already
depends on, run over `netlify/actions`, `netlify/lib` and `netlify/functions`, and it prints
`FREE netlify/actions/content.mjs:1132 asMaintenance` in **540 ms**, with no database, no rig and
no build (`evidence/04-freeids.txt`, `evidence/freeids-prototype.mjs`; on the fixed tree it is
silent but for `Response`, a web global the prototype's list does not yet name). That is the
narrow answer. The wide one is the same one `CONTRACT.md` already made about numbers, and this is
the second time in one day because it was only ever made about numbers: **a name is a shared
resource exactly like a limit is.** f2 deleted a binding it had made unnecessary; f1 added ten
uses of that binding; both were right, and nothing anywhere compared the two patches, even though
the collision is legible in them without merging at all — f2's patch contains
`-import { sql, asMaintenance }` and f1's contains ten `+ await asMaintenance(`, in the same
file. So the integration step needs two things it did not have: a whole-tree free-identifier
pass as its *first* gate rather than a full seeded `check.mjs` as its only one, and a line in
`CONTRACT.md` saying that when two lanes rewrite the same file, the bindings one lane removes
are checked against the lines the other lane adds — the list both lanes read, extended from
limits to names.
