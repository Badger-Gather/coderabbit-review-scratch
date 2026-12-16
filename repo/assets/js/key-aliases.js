/* PERMANENT. APPEND-ONLY. Old edit key -> new edit key.
   ==========================================================================================
   WHY THIS FILE EXISTS
   ==========================================================================================
   Every editable string on this site is stored under the key the markup carried at the moment a
   director pressed save. There are 3,899 of those keys, they were hand-typed into one flat global
   map, and 828 of them are not names at all but DOM paths minted by autoStamp() — "auto:home:
   div4>section>div3>a". Rebuild a screen and its markup changes; change the markup and the key
   changes; change the key and the edit a director saved yesterday stops applying. The words
   revert. Nothing errors, nothing is logged, and the store still holds the row.

   A row in this file is what stops that. editor.js resolves an old key to its new one AT APPLY
   TIME (see the block above applyAll() for why it must not happen on load), so a stored override
   keeps painting across a re-key without the stored row being touched.

   ==========================================================================================
   THE FOUR RULES, AND EACH ONE IS THE REASON THIS IS REVERSIBLE
   ==========================================================================================
   1. NEVER DELETE A ROW. NEVER EDIT A ROW. Only append. A director's saved edit may be the only
      copy of a sentence somebody wrote, and this file is the map back to it. If a name turns out
      wrong, the answer is to leave the row and give the NEW key a further alias — not to correct
      this one, because you cannot know who is still holding the old one.
   2. NEVER RENAME A KEY WITHOUT ADDING ITS ROW IN THE SAME COMMIT. A rename in one commit and its
      alias in the next is a window in which edits are lost, and the window is however long the
      first commit is live.
   3. ONE OLD KEY, ONE NEW KEY. This map cannot express a split. Where one key rendered in several
      places and those places are being given separate keys, the FIRST of them keeps the old key
      outright and only the others are renamed — because a stored row can only paint one of them.
      That is what was done to the Skills Guide "Try" labels on 14 August 2026; see below.
   4. THE NEW NAMES MUST STAY UNIQUE. Nothing in the build checks that yet. Two old keys aliased
      onto one new key recreate the exact fault this migration exists to end: one stored override
      rewriting two spots that do not say the same thing.

   ==========================================================================================
   WHAT IS AND IS NOT IN HERE, 15 AUGUST 2026
   ==========================================================================================
   ONE ROW, and that is the shipped state of the mechanism rather than an unfinished one. Rows
   arrive with the screen they belong to, in that screen's own commit — which is the order
   tools/rekey_plan.md §3 sets out, and the order that means no screen is ever exposed.

   The one row is the worked example and the proof: Home's greeting moved from `home:kicker` to
   `home:hero:kicker`. It also cost the lesson worth having. `gates/verify_v8.mjs` asserted
   something ABOUT `home:kicker`; left alone, that assertion would have gone on passing against a
   key nothing emits, green for a reason it does not name. Renaming a key means grepping for it
   until the grep is exhausted — client, server, Mock, gates, fixtures — not until the count
   matches what you expected.

   A full machine-generated map of all 3,899 keys exists at out/rekey/proposed.csv and is NOT in
   here on purpose. Reading its low-confidence half on 15 August found 1,066 of 1,814 names wrong,
   and wrong in the one way that matters: the generator derives the permanent name from the words
   currently on screen — the words a director is about to change. Against production data the same
   code path writes live roster names into permanent key names, inside repo/. Since this file can
   never be corrected, only appended to, a bad name committed here is permanent. So the mechanism
   ships and the names wait.

   NOT COVERED BY THIS FILE, and worth knowing before trusting it:
   - The Skills Guide "Try" labels. On 14 August six lessons sharing sg.try.canva-badgersupports-org
     were split so that only the first keeps that key. That is rule 3 working as designed, but it
     means any override a director had saved under the shared key stopped showing on the other five
     lessons that day. No alias can undo a split. If those labels look wrong on the live site, the
     words are recoverable from the edit log: the save that SET them is a row whose `next` names
     the key and carries what was typed, and since 16 September 2026 (EDIT-4) the save that
     REPLACED them carries the old value too, in `prev` — netlify/actions/content.mjs's
     adminSaveOverrides records the previous value of every key it applied.
     AND THE ONE LIMIT, because it is the limit that bites here: the log stores a string of more
     than 400 characters as its length rather than its words (netlify/lib/editlog.mjs, BIG),
     while a wording save allows 20,000. A "Try" label is a few words and is well inside that; a
     rewritten paragraph is not, and for one of those the log says how long it was and not what
     it said. That sentence used to read "which records the old key and its values", and on
     14 August 2026 that was not true of any action but one: `prev` was written by 1 of 125.
   - Anything stored under a key nobody has ever exported: a dialog never opened, a wizard step, an
     error branch, a production row the demo fixture does not hold. An alias cannot be written for
     a key nobody has seen.

   Loaded by repo/index.html before editor.js, and inlined into the folded preview by
   repo/scripts/fold_preview.py. Both lists name this file explicitly and refuse on a miss. */
/* ==========================================================================================
   START OF YEAR, 26 AUGUST 2026 - AND THE THREE THIS FILE CANNOT CARRY
   ==========================================================================================
   SOY-6 deleted the fourteen-step checklist. TEN of its keys stopped being emitted; the
   list was taken by diffing the served copy either side of the commit rather than by
   remembering, because the queue's own list was four short. FIVE alias cleanly and are rows
   below. FIVE HAVE NO SUCCESSOR, and rule 1 says a row is never deleted and never edited -
   so the only honest place for them is here, in prose, dated, the way the Skills Guide split
   is recorded above:

     yearsetup:intro       "Complete the 14-step Start of Year Checklist..." - the paragraph
                           above the checklist. The new screen has no prose at all, ruled
                           19 August, so there is nothing for an override to paint.
     app:yearsetup:open    "Open Page" - the link on each step. Areas have nowhere to go;
                           the work happens on the screen.
     app:yearsetup:by      "completed by {who}" - the per-step credit. NOT aliased onto
                           admin:soy:applied, which carries {when} and not {who}: rule 4 is
                           about uniqueness, and this would be worse than a collision - it
                           would paint an unfilled placeholder on a real screen.
     app:yearsetup:left    "{n} of {total} Steps Remaining for {year}." - the count line
                           above the checklist. The new screen has no count line. It briefly
                           had a descendant on the Admin side card; see the 26 August entry
                           below, which removed that too.
     app:yearsetup:alldone "All {total} Steps Completed for {year}." - the same line in its
                           other state. Same reason.

   Each of the three describes a control that is going away, so none of them can be the only
   copy of a sentence somebody wrote, which is what this file exists to protect. An override
   saved on any of them is still in the store and still in the edit log; it simply has
   nowhere to paint.

   ==========================================================================================
   THE ADMIN SIDE CARD, 26 AUGUST 2026 - ONE MORE WITH NO SUCCESSOR
   ==========================================================================================
   The day after Start of Year shipped, the muted card under the five section cards on
   #/admin was removed: the screen has its own card in Maintenance, with the shield and the
   sparkle, and one job does not need two doors on the same page.

     app:admin:ysNudge     "Start of Year: {n} of {total} Areas Remaining" - the only string
                           that card ever drew, and nothing else drew it. RETIRED, not
                           renamed: nothing replaces the card, so there is no successor key
                           for a row to point at. An override saved on it is still in the
                           store and still in the edit log; it simply has nowhere to paint.

   A FOURTH WAS NAMED IN THE QUEUE AND IS NOT HERE. `app:yearsetup:loading` does not exist
   and never did - not in app.js, not among the keys of netlify/lib/builtin-admintext.mjs,
   not in repo/assets/js/copy-index.js. Its only occurrences in the tree were the queue row
   itself and SOY-RUN.md, both corrected 26 August. A row here carries a saved override
   forward, and there can be no override for a key nothing ever wrote. */
window.KEY_ALIASES = {
  /* screen   old key                       ->  new key */
  /* home */  "home:kicker":                    "home:hero:kicker",
  /* soy  */  "app:top:start-of-year":          "admin:soy:title",
              "app:top:start-of-year-nav":      "admin:soy:nav",
              "app:yearsetup:not-loaded":       "admin:soy:not-loaded",
              "app:yearsetup:not-saved":        "admin:soy:not-saved",
              /* both are the pane's never-drawn note, same role, neither carries a
                 placeholder, so the alias is safe */
              "app:top:what-to-set-up-each":    "admin:soy:note",
  /* SAME WORD, SAME MEANING, ONE KEY — cleared by Nicholas 28 August 2026: "As long as they are
     editable that's fine." Written in the SAME COMMIT as the rename, per rule 2.

     WHY THIS IS TWO GROUPS AND NOT ONE. Six buttons said "Remove" and every one of them means
     remove this row. They cannot all share a key: three are inside app.js's ADMIN-TEXT region and
     three are outside it, and ops/publish.mjs REFUSES a key used on both sides — the inside call
     is served from the backend and the outside one would render blank for every member. So the
     merge goes as far as the bundle split allows and stops: one key for the member-facing three,
     one for the admin three. Closing that last gap needs an AT_SHARED entry or a call site moved
     out of the region, and both are Nicholas's call, not this file's. */
  /* remove, member-facing */
              "app:paint:remove-2":             "app:paint:remove",
              "app:qed:remove":                 "app:paint:remove",
  /* remove, admin */
              "app:paint:remove-3":             "app:row:remove",
              "app:paintAnns:remove":           "app:row:remove",
  /* the contact card's fallback words, which drew from a different key on each page that
     draws a band. app:adminContacts:ask is NOT here: it is inside the region, same reason. */
              "app:directory:ask":              "app:area:ask",
              "app:directory:open":             "app:area:open",
              "help:a-words-mean:go:admin-backup": "help:a-words-mean:go:admin-backup-points"
};
