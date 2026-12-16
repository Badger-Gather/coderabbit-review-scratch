# HOW TO GET THE HOME PAGE BACK

**Read this if the home page looks wrong, or older than you remember.** It is written to be usable
by somebody who has never seen this code, months from now, with nothing but the folder and a
terminal.

Written 15 August 2026, the day the home page silently went back a version and nobody noticed for
two commits. Everything below has been run.

---

## 1. What the home page is supposed to look like

Sign in and look at the top of the page. All five must be true:

1. A **wide photograph** running the full width of the page — the Badger Supports counter in the
   Student Mental Health Hub, with the neon sign and the free stickers.
2. A **white card hanging over the bottom edge of that photograph**, overlapping it.
3. A **red bookmark ribbon** in the top-right corner of that white card, with the hand mark on it.
4. The greeting on the card reads **"Good Morning"**, **"Good Afternoon"** or **"Good Evening"**
   depending on the time of day, then your first name.
5. Two buttons on the card: **Find Someone** filled in solid red with white writing, and
   **All Links** hollow, in that order — people first.

Further down: **Arrange Your Cards** is the very last thing on the page, below the Instagram feed,
pushed to the right. **Coming Up** has a small pencil for directors.

If you see a photograph with **no white card overlapping it**, or the greeting reads
**"Good to see you"**, or **All Links** comes first and is the solid one — the page has gone back to
an older version and the rest of this document is what you need.

---

## 2. Check it in one command

Run this in the project folder. It prints a line per thing and the word `MISSING` if anything is
gone. It reads the source, so it works even if you cannot open the site.

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23" && for m in home-welcome:1 home-ban:3 overcard:3 overcard-actions:1 greetWord:2 res-tail:1 home-arrange:6 comingUp:2; do k=${m%%:*}; want=${m##*:}; got=$(grep -c -- "$k" repo/assets/js/app.js); [ "$got" -ge "$want" ] && printf '  ok   %-18s %s\n' "$k" "$got" || printf '  MISSING %-16s %s, expected %s\n' "$k" "$got" "$want"; done
```

`home-welcome`, `home-ban`, `overcard`, `overcard-actions` and `greetWord` are the welcome banner.
`res-tail` is the fix that keeps the little ↗ arrow on the same line as the last word of a resource
name. `home-arrange` and `comingUp` are the Arrange Your Cards footer and the Coming Up picker.

**The full proof** — drives the real page in a browser at six widths, as a member and as a
director, and checks 402 things including that the card overlaps the photograph by the right amount:

```bash
node ops/_probe_homeport.mjs
```

It must end `402 passed, 0 failed`. Anything else, read the FAIL lines — each one names what it
measured.

---

## 3. Where every piece lives

| The thing you can see | Where it is written |
|---|---|
| The banner, the greeting, the two buttons | `repo/assets/js/app.js`, inside `renderHome()` — search for `THE WELCOME BANNER` |
| The arrow staying on the last word | `repo/assets/js/app.js` — search for `THE ICON IS GLUED TO THE LAST WORD` |
| Arrange Your Cards at the foot | `repo/assets/js/app.js` — search for `home-arrange-foot` |
| The Coming Up picker | `repo/assets/js/app.js` — search for `THE CHOSEN EVENTS` |
| How all of it looks | `repo/assets/css/intranet.css` — `.home-welcome`, `.home-ban`, `.overcard`, `.bm-wave` |
| The photograph, heading and tagline | `repo/modules/registry.json`, the `home` block |
| The 402-check proof | `ops/_probe_homeport.mjs`, registered in `gates/registry.mjs` |

**The commits Home was built from**, in order. These are the recovery points:

| Commit | What it added |
|---|---|
| `e28c7f2` | Arrange Your Cards, the tour, the Coming Up pencil, the bookmark |
| `38a6ec8` | The welcome banner, the clock greeting, right-aligned card actions, the Coming Up picker |
| `2ae7ddd` | **the one that broke it** — carried a stale copy of `app.js` and reverted `38a6ec8` |

The restore of 15 August 2026 is the next commit touching `app.js` after `2ae7ddd`. Find any of
these again with:

```bash
git log --oneline -- repo/assets/js/app.js | head -20
```

---

## 4. Getting it back

### DO NOT do this

```bash
git checkout 38a6ec8 -- repo/assets/js/app.js        # ← NO
```

`app.js` is one file holding the whole site. Taking the whole file from an old commit brings back
the home page **and throws away every Admin, Training, Events and Resources change made since**.
That is exactly the mistake this document exists because of — the same mistake in the other
direction.

### Do this instead — put back only the missing pieces

```bash
cd "/Users/nicholassinn/Documents/Claude/Projects/Badger Supports (2)/BSS Intranet Transfer v23"
mkdir -p _xfer/home-recovery
git show 38a6ec8:repo/assets/js/app.js > _xfer/home-recovery/app.good.js
git show 38a6ec8~1:repo/assets/js/app.js > _xfer/home-recovery/app.before.js
```

You now have three versions: the current file, the file with Home right (`app.good.js`), and the
file just before Home was added (`app.before.js`). The pieces to restore are exactly the difference
between the last two.

Save this as `_xfer/home-recovery/restore.cjs` and run it. The `.cjs` ending matters — this project
is an ES-module package and a plain `.js` file would fail to load.

```js
const fs = require('fs');
const cur  = fs.readFileSync('repo/assets/js/app.js', 'utf8').split('\n');
const good = fs.readFileSync('_xfer/home-recovery/app.good.js', 'utf8').split('\n');
const bad  = fs.readFileSync('_xfer/home-recovery/app.before.js', 'utf8').split('\n');
/* The two regions, as they read in the version BEFORE Home, and as they read WITH Home.
   Line numbers locate them in those two OLD files, which never change again. The current
   file is searched by TEXT, so it does not matter where the region has drifted to. */
const REGIONS = [
  { name: 'welcome banner',  badFrom: 11262, badTo: 11276, goodFrom: 11275, goodTo: 11324 },
  { name: 'resource arrow',  badFrom: 17617, badTo: 17618, goodFrom: 17733, goodTo: 17744 },
];
let out = cur.slice();
for (const r of [...REGIONS].reverse()) {
  const needle = bad.slice(r.badFrom - 1, r.badTo);
  const hits = [];
  for (let i = 0; i <= out.length - needle.length; i++)
    if (needle.every((l, j) => out[i + j] === l)) hits.push(i);
  if (hits.length !== 1) { console.log(`STOP - ${r.name}: found ${hits.length} places, expected 1. Do not guess; get help.`); process.exit(1); }
  out.splice(hits[0], needle.length, ...good.slice(r.goodFrom - 1, r.goodTo));
  console.log(`restored ${r.name} at line ${hits[0] + 1}`);
}
fs.writeFileSync('repo/assets/js/app.js', out.join('\n'));
```

```bash
node _xfer/home-recovery/restore.cjs
```

**It refuses rather than guesses.** If it says `STOP`, the surrounding lines have themselves been
edited and it will not risk a wrong splice — see "if the line numbers stop working" below.

**This was run, on 15 August 2026, against the actual broken file.** It printed
`restored resource arrow at line 17698` and `restored welcome banner at line 11275`; both regions
came out byte-identical to `38a6ec8`; `app.js` parsed; and the Arrange Your Cards footer, the Coming
Up picker and the Admin and Training work in the same file were all still there afterwards.

Then the photograph and the words, which live in their own file:

```bash
git checkout 38a6ec8 -- repo/modules/registry.json
```

That one **is** safe to take whole: `registry.json` is only Home's own content.

Then rebuild and check:

```bash
python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html
node --check repo/assets/js/app.js && node ops/_probe_homeport.mjs | tail -3
node ops/check.mjs
```

`_probe_homeport` must read `402 passed, 0 failed` and `check.mjs` must end
`everything passed`.

### If the line numbers stop working

They will, eventually — `app.js` is edited constantly. The line numbers are only a convenience; the
regions are identified by their **text**, and the script finds that text wherever it has moved to.
It only stops if the surrounding lines were themselves edited. When that happens:

```bash
git log --oneline -20 -- repo/assets/js/app.js      # find the commit that has Home right
git diff <that-commit>~1 <that-commit> -- repo/assets/js/app.js > /tmp/home.patch
git apply --3way /tmp/home.patch                    # re-apply just that commit's change
```

`--3way` is the important flag: it merges rather than overwrites, so other work in the file
survives. If it conflicts, the conflict markers show you exactly the two regions above.

---

## 5. Committing the repair

**The repair will trip the commit gate, and that is correct.** Putting the banner back *is* undoing
the commit that removed it, which is precisely what `.githooks/pre-commit` is built to stop. Read
what it prints — it will name the commit you are undoing. If that commit is the one that broke Home,
this is the deliberate case:

```bash
git commit --no-verify -m "Restore the Home welcome banner"
```

Use `--no-verify` **only** when you have read the gate's output and it names the commit you meant to
undo. If it names something else, stop: you are about to lose that work too.

---

## 6. Why this happened, so you can tell whether it is happening again

The repo is copied to a cloud container, edited there, and copied back. Git is handed a finished
file with no history, so **a copy that is simply old looks exactly like a deliberate rewrite** —
there is no merge, so there is no conflict, and every check passes because the older file is
perfectly valid code for an older site.

The tell is always the same: **the new lines are gone AND the exact old lines are back**. On 15
August the four lines in `registry.json` flipped back word for word. Nothing an author does produces
that; only a stale file does.

`.githooks/pre-commit` now catches it before the commit. Make sure it is switched on — it is a
per-clone setting and a fresh clone will not have it:

```bash
git config core.hooksPath .githooks        # prints nothing; run `git config core.hooksPath` to confirm
```

Before staging anything, name the files you meant to change and let it tell you about the rest:

```bash
node ops/commit_scope.mjs repo/assets/js/app.js repo/assets/css/intranet.css
```

Anything it lists as **UNEXPECTED** came back different without anybody meaning it to. That is the
whole failure, visible before it costs anything.
