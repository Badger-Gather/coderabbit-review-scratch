Finish Start of Year in the Badger Supports intranet package, end to end, and stop only
at the push. Every decision below is already made — none of them is a question for
Nicholas, and he is not available to answer one. Where you hit a genuine fork that is
not covered here, take the safest reversible path, write down what you chose and why,
and carry on.

FIND THE PACKAGE. A folder named "BSS Intranet Transfer v23". Work per CLAUDE.md.
SOY-1 and SOY-2 are already committed as e4ee755. You are starting at SOY-3.

READ: SOY-QUEUE.md, SOY-SPEC.md, SOY-PREVIEW-20260826.html. Nothing else.
DO NOT READ _history-20260825/ — superseded, and it disagrees.

VERIFY, DON'T TRUST. SOY-SPEC.md has carried false claims twice: four were found on
26 August, two of them files deleted by b16c67a that an earlier pass had read weeks
before and never re-checked. Anchor on text, never a line number. Any claim that
something does not exist must name the file that would contain it and confirm you
opened it. If you find a fifth wrong claim, fix the document as well as working round it.

THE RULE THIS PORT IS BUILT TO: build Start of Year without affecting the rest of the
site. SOY-3 through SOY-5 add; only SOY-6 removes. If you find yourself editing a
shipped function to make a slice work, stop — that is the rule failing.

────────────────────────────────────────────────────────────────────────────
DO THESE IN ORDER

0 · The browser check is dead and reports clean. Fix the blindness FIRST.
    ops/browser_check.mjs crashes on /^Sign in$/ — the button is "Sign In" — and
    check.mjs infers success from the absence of FAIL lines, so every "in a real
    browser — clean" in this project's history is unproven. Make check.mjs treat a
    crash or empty stdout as DID NOT RUN. Run it and watch the browser tier go red.
    Only then change the regex, and watch it go green. Green means nothing until it
    has been seen to go red. Two pre-existing check failures are not yours; confirm
    they are identical on a pristine tree and leave them.

1 · Commit skill-observations/log.md. The other session that was holding it has
    finished. Its own commit, its own message, not folded into a SOY commit.

2 · SOY-3, the file. ONE edit to shared code and no more: evWorkbookBuild's
    extraSheets loop calls evxSheet without opts.textAt, so Start of Year's dates and
    ids would come back mangled. Pass a textAt through, defaulted so every existing
    caller is byte-identical. CALIBRATE IT: build the events workbook before and
    after and compare bytes. Without that comparison the isolation claim is a claim.
    Upload path is H().wb.readGroups, then H().wb.toCsv per sheet, then that sheet's
    importer. Refuse a sheet whose header does not match what it was downloaded with.

3 · SOY-4, the three importers that do not exist. New actions only — never edit an
    existing one. adminImportTrainingPlan writes through adminSaveTrainingPlan, which
    already merges per id. adminImportContacts writes through adminSaveContacts.

    adminImportLinks: READ THIS TWICE. adminSetLinkHidden takes an ABSOLUTE MAP of
    the whole registry and un-hides every entry the map does not name
    (content.mjs:1490). Calling it per un-hide would un-hide every other hidden link
    on the site. Call it ONCE with the complete map for every entry. It is tier
    super, so adminImportLinks is tier super too — the pane is superOnly, nothing is
    lost. It refuses a map leaving nothing showing; surface that refusal by name.

    Each importer: apply:false returns a preview and writes nothing. Both halves.

4 · SOY-5, the restore point. Apply Changes takes one before the first importer runs
    and names it in the result. Nothing is applied without one. The Backup pane
    already snapshots every editable store together — no new mechanism.

5 · SOY-6, the swap. This is the only slice that removes anything.
    · delete the yearsetup pane entry and adminYearSetup()
    · hidden comes off yearsetup-new and it takes the yearsetup id
    · #/admin/yearsetup redirects — a deleted pane without one falls through to the
      section screen silently
    · add the new address to gates/routes.json. Until now it was absent, so
      gates/render.mjs has never walked this screen
    · rewrite ops/p3_yearsetup.mjs. Three of its assertions are about properties this
      design deletes: the groups: regex, /^#\//.test(s.route), and
      (s.what||"").length > 40 — that last one is the old helper text asserted as a
      test. Replace with: sheet ids unique · every sheet id names an action in ROUTES
      · the generated copy matches the backend · marking a non-sheet is refused · a
      director cannot reach it. Calibrate each.
    · app:admin:ysNudge counts sheets
    · KEY ALIASES, IN THE SAME COMMIT. Four alias cleanly:
        app:yearsetup:loading    -> admin:soy:loading
        app:yearsetup:not-loaded -> admin:soy:not-loaded
        app:yearsetup:not-saved  -> admin:soy:not-saved
        app:top:what-to-set-up-each -> admin:soy:note   (both the pane's never-drawn
        search note, same role, no placeholders)
      Three have no successor and SHIP ANYWAY — decided, do not re-open:
        yearsetup:intro      "Complete the 14-step Start of Year Checklist…"
        app:yearsetup:open   "Open Page"
        app:yearsetup:by     "completed by {who}"
      Each describes a control that is going away, so none can be the only copy of a
      sentence somebody wrote — which is what that file exists to protect. It cannot
      express a deletion, so record all three in its header with the date, the way the
      Skills Guide split is recorded. app:yearsetup:by must NOT alias to
      app:soy:applied: the placeholder sets differ and it would paint an unfilled {date}.
    · regenerate builtin-admintext.mjs and ASSERT the count did not fall. 941 before
      SOY-1, 944 after. ops/_probe_admintext.mjs was the check for this and was
      DELETED by b16c67a, so assert it in the verify instead — a regeneration from a
      stale tree dropped 78 strings on 19 August and nothing caught it.

────────────────────────────────────────────────────────────────────────────
HOW

Each slice gets its own BUILD.py, VERIFY.mjs and COMMIT.txt in the shape SOY1-* uses:
anchored all-or-nothing edits that write nothing if an anchor has moved; a verify that
slices the SHIPPED source rather than holding a copy; and calibrations that break
something on purpose and require the check to go red. A suite with no calibration
proves only that it can print "ok". Commit each slice separately.

The screen is already approved — SOY-PREVIEW-20260826.html is the approval. Do not ask
for it again. Prove conformance mechanically instead: no text under 14px, no horizontal
overflow at 320px, no console error, and no element in the page view holding more than
six words, which is the no-helper-text rule asserted. ops/_probe_soy.mjs already does
this; extend it rather than writing a second probe.

CLAUDE.md's rules are not negotiable — both halves for every backend change, one copy
of any fact grepped until the grep is exhausted, edit repo/ and never a generated file.
Never --dangerously-skip-permissions. Run npm run check after every slice; ops/audit.mjs
only if something looks wrong. A check's result is its stdout, never its exit code.

Do not stop to report progress between slices. Work through to the end.

────────────────────────────────────────────────────────────────────────────
WHERE YOU STOP

At the push, and nowhere else. Publishing is Nicholas's, in person: a push to main
reaches members and costs credits; this branch is free. Leave everything committed and
unpushed, run git show --stat and say which paths would trigger a paid build — only
repo, ops, netlify, netlify.toml, package.json and package-lock.json do.

Then report: at most five numbered things he does next, one sentence each, each an
action of his, plain words with no file or function names, commands in a code block
underneath. No time estimates of any kind — CLAUDE.md forbids them. If Start of Year is
finished and only the push remains, say that in one line and skip the list.

If a slice cannot be finished, stop at the last green one, say which and why in one
sentence, and leave the tree committed and working. A half-applied slice is the one
outcome worse than an unfinished port.

Last: did anything this session paid for — a defect class, a reproduction, a correction
— belong in a skill or in the observation log rather than only here? Name it, or say
nothing in one line.
