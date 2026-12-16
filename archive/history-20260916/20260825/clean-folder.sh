#!/bin/bash
# Clean out the Badger Supports intranet project folder.
#
#   bash clean-folder.sh            <- shows what it WOULD do, changes nothing
#   bash clean-folder.sh --do       <- actually does it
#   bash clean-folder.sh --do 3     <- runs only step 3
#
# Run it from inside "BSS Intranet Transfer v23".
# Every step is independent. Stop after any of them.
set -u
cd "$(dirname "$0")" || exit 1
[ -d .git ] && [ -d gates ] || { echo "Run this from inside BSS Intranet Transfer v23."; exit 1; }

DO=0; ONLY=""
for a in "$@"; do case "$a" in --do) DO=1 ;; [0-9]) ONLY="$a" ;; esac; done
[ $DO -eq 1 ] || echo ">>> DRY RUN. Nothing will change. Add --do to act. <<<"
echo

PARENT="$(cd .. && pwd)"
run()  { if [ $DO -eq 1 ]; then eval "$1"; else echo "   would: $1"; fi; }
step() { [ -z "$ONLY" ] || [ "$ONLY" = "$1" ]; }
size() { du -sh "$1" 2>/dev/null | cut -f1; }

# ---------------------------------------------------------------- 1
if step 1; then
echo "STEP 1 — close the accidental-commit hole (206 files, 79 MB, one command from permanent history)"
for p in '/*-PREVIEW.html' '/*-PREVIEW-*.html' '/*-PREVIEW*.html' '/*-OPTIONS.html' '/*-LAYOUTS.html' '/MAP-VIZ.html' '/_history-*/'; do
  if grep -qxF "$p" .gitignore 2>/dev/null; then echo "   already ignored: $p"
  else run "printf '%s\n' '$p' >> .gitignore"; fi
done
echo "   (this only adds ignore lines — it deletes nothing)"
echo
fi

# ---------------------------------------------------------------- 2
if step 2; then
echo "STEP 2 — scratch folders inside the project ($(size _xfer) + $(size _to_delete))"
run "rm -rf '_xfer'"
run "rm -rf '_to_delete'"
echo
fi

# ---------------------------------------------------------------- 3
if step 3; then
echo "STEP 3 — repository housekeeping (about 120 MB of loose objects; changes no history)"
run "find .git -name 'tmp_obj_*' -delete"
run "find .git -name 'tmp_pack_*' -delete"
run "find .git -name 'tmp_idx_*' -delete"
run "git gc --prune=now --quiet"
echo
fi

# ---------------------------------------------------------------- 4
if step 4; then
echo "STEP 4 — outputs one command rebuilds (about 80 MB)"
for d in public.stale-9 public.stale-50 public.stale-143 out shots _publish _port-report-19aug .port-backup-events _changelog-port-backup; do
  [ -e "$d" ] && run "rm -rf '$d'"
done
for f in preview/BSS_Home_Options_20260811.html preview/BSS_Home_Round2_20260811.html \
         preview/BSS_Home_Training_Round4_20260811.html preview/BSS_Home_Training_Round5_20260811.html \
         preview/BSS_Home_Training_Round6_20260811.html preview/Badger_Supports_Intranet_PREVIEW_new-photos.html \
         preview/LOOK-AT-THESE.html image-audit.json link-plan.json drive-files.json picture-swap.html; do
  [ -e "$f" ] && run "rm -f '$f'"
done
echo "   rebuild the current preview and published copy any time with:"
echo "     python3 repo/scripts/fold_preview.py repo preview/Badger_Supports_Intranet_PREVIEW.html && node ops/build_public.mjs"
echo
fi

# ---------------------------------------------------------------- 5
if step 5; then
echo "STEP 5 — loose package archives at the top (about 101 MB)"
for f in _p.tgz _p2.tgz _pubstage.tgz _rebase.tgz _rebase2.tgz _spillsrc.tgz _wk.tgz; do
  [ -e "$f" ] && run "rm -f '$f'"
done
echo
fi

# ---------------------------------------------------------------- 6
if step 6; then
echo "STEP 6 — old previews and finished one-round work -> one history folder (moved, not deleted)"
ARCH="_history-20260825"
run "mkdir -p '$ARCH'"
moved=0; SEEN=""
for f in *-PREVIEW.html *-PREVIEW*.html *-OPTIONS.html *-LAYOUTS.html MAP-VIZ.html \
         *.patch *.py *.mjs *.txt *.sh \
         EVENTS-PORT.md EVENTS-WORKBOOK-QUEUE.md EVENTS-WORKBOOK-SPEC.md PAGE-LOOK-SPEC.md \
         PAGE-LOOK-PORT-REPORT.md PROG-AREA-PORT.md REPORT-A-CONCERN-PORT-SPEC.md REPORT-PAGE-PORT.md \
         SEARCH-AND-FIGURE-REPORT.md SOY-PORT-READINESS.md SOY-WIZARD-SPEC.md SPILL-PORT.md \
         SPILL-PREVIEW-NOTES.md SPILL-EVENTS-HOW-TO.md TRAINING-BADGE-REPORT.md TRAINING-EDITS-REPORT.md \
         HOME-AND-PROGRAMS-REPORT.md WALKTHROUGH-PORT.md WS-AREA-OPTIONS.md WS-AREA-PORT.md \
         ADD-ACCOUNT-PUBLISH.md changelog-v25-proposed.json 'changelog-v25-proposed 2.json' \
         changelog-v1.0.0-proposed.json SPILL-EVENTS-ROWS.csv WALKTHROUGH-TEXT.xlsx master-prompt-writer.skill; do
  [ -e "$f" ] || continue
  case " $SEEN " in *" $f "*) continue ;; esac
  SEEN="$SEEN $f"
  case "$f" in clean-folder.sh|restore-dead-gates.sh|FIX-DEAD-GATES-BUILD.py|COMMIT-DEAD-GATES.txt) echo "   KEPT (this toolkit): $f"; continue ;; esac
  git ls-files --error-unmatch "$f" >/dev/null 2>&1 && { echo "   KEPT (tracked): $f"; continue; }
  run "mv -n '$f' '$ARCH/'"; moved=$((moved+1))
done
echo "   $moved item(s) to $ARCH"
run "printf '# What is in here\n\nOld previews, finished one-round build scripts, patches and round reports,\nmoved out of the top of the project on 25 August 2026. Nothing here is read by\nthe build, the checks or the site. Kept because a preview is the record of a\ndesign decision.\n\nDelete the whole folder whenever you like.\n' > '$ARCH/INDEX.md'"
echo
fi

# ---------------------------------------------------------------- 7
if step 7; then
echo "STEP 7 — the three folder copies beside this one (about 7.9 GB)"
echo "   checked: every file in them is either in this project's history or a rebuildable output"
for d in "BSS Intranet Transfer v23 copy" "BSS Intranet Transfer v23 copy 2" "BSS Intranet Transfer v23 before clean up"; do
  [ -d "$PARENT/$d" ] && run "rm -rf '$PARENT/$d'"
done
echo
fi

# ---------------------------------------------------------------- 8
if step 8; then
echo "STEP 8 — stray working copies this repository still has registered"
echo "   These are NOT ordinary folders. Deleting one in Finder leaves the repository"
echo "   believing it still exists, so it is never cleaned up."
echo
echo "   THE ADDRESSES COME FROM GIT, NOT FROM THIS SCRIPT. The first version of this step"
echo "   rebuilt them from the parent folder, and every command failed with \"is not a"
echo "   working tree\" — the repository had them recorded under a completely different"
echo "   address, which only git knows. A value the tool owns is read from the tool."
echo
WTLIST="$(git worktree list --porcelain 2>/dev/null)"
SELF="$(pwd -P)"
FOUND=0
P=""
while IFS= read -r LN; do
  case "$LN" in
    "worktree "*) P="${LN#worktree }" ;;
    "locked"*)
      [ -n "$P" ] || continue
      [ "$P" = "$SELF" ] && continue
      FOUND=$((FOUND+1))
      echo "   found: $P"
      if [ -d "$P" ]; then echo "          the folder is still there — $(du -sh "$P" 2>/dev/null | cut -f1)"
      else echo "          the folder is already gone; only the registration is left"; fi
      if [ $DO -eq 1 ]; then git worktree unlock "$P" || true
      else echo "   would: git worktree unlock \"$P\""; fi
      ;;
  esac
done <<EOF
$WTLIST
EOF
if [ $FOUND -eq 0 ]; then
  echo "   nothing registered and locked besides this folder — nothing to do"
else
  if [ $DO -eq 1 ]; then git worktree prune; else echo "   would: git worktree prune"; fi
  echo "   every branch keeps its commits — a working copy holds no history of its own"
fi
echo
fi

echo "--------------------------------------------------------------"
if [ $DO -eq 1 ]; then echo "Done. Folder is now: $(du -sh . 2>/dev/null | cut -f1)"
else echo "That was the dry run. Re-run with --do when you are happy."; fi
