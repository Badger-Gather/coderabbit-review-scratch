#!/usr/bin/env python3
"""
AUG25-EVLINK-NOTE-BUILD.py — his ruling on the event-image divergence, written where it lives.

The server's checkImage() has accepted an https:// address on an allowed host since 15 August;
the Mock's checkImageClient() accepts base64 only and refuses every link. So an event photo can
be a link on the live site and cannot be one in the preview.

He was asked and ruled, 25 August 2026: "No need for the preview to accept image links unless I
ask for a preview for it."

WHY THIS NOTE IS NOT OPTIONAL. Twelve lines below checkImageClient() the file argues the
opposite, in bold: "a rule the server has and the Mock does not is a rule no browser check can
see... it is exactly how an empty alt attribute sat on the live site for weeks." A reader who
finds this gap and that paragraph, and no ruling between them, closes the gap — and would be
right to. The exception has to be written down beside the divergence or it is not an exception,
it is a bug waiting to be helpfully fixed.

  python3 AUG25-EVLINK-NOTE-BUILD.py --apply
  python3 AUG25-EVLINK-NOTE-BUILD.py --revert --apply
"""
import sys, os, io

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY  = "--apply"  in sys.argv
REVERT = "--revert" in sys.argv
EDITS = []
def edit(p, b, a, l): EDITS.append((p, b, a, l))
def read(p):
    with io.open(os.path.join(ROOT, p), encoding="utf-8") as f: return f.read()
def write(p, t):
    with io.open(os.path.join(ROOT, p), "w", encoding="utf-8") as f: f.write(t)

edit("repo/assets/js/app.js",
 '  var EVENT_IMAGE_TTL_DAYS = 30;\n  function checkImageClient(img) {\n',
 '  var EVENT_IMAGE_TTL_DAYS = 30;\n'
 '  /* THIS REFUSES A LINK AND THE SERVER DOES NOT, AND THAT IS A RULING, NOT AN OVERSIGHT.\n'
 '     netlify/lib/store.mjs checkImage() has accepted an https:// address on an allowed host\n'
 '     since 15 August, and checks it BEFORE the size ceiling. This function accepts\n'
 '     data:image/jpeg;base64 and nothing else. So an event photo can be a link on the deployed\n'
 '     site and cannot be one in the preview or in demo mode.\n'
 '\n'
 '     Nicholas was asked and ruled, 25 August 2026: "No need for the preview to accept image\n'
 '     links unless I ask for a preview for it."\n'
 '\n'
 '     READ THE PARAGRAPH BELOW BEFORE ACTING ON THIS. It says, correctly, that a rule the\n'
 '     server has and the Mock does not is a rule no browser check can see, and names the empty\n'
 '     alt attribute that sat live for weeks because of exactly that. That reasoning is sound\n'
 '     and it is why this gap is DECLARED here rather than left to be discovered: the cost is\n'
 '     understood and accepted, not unnoticed. Do not close it as a tidy-up. If event pictures\n'
 '     by link ever need proving in a browser, that is the moment this changes, and it changes\n'
 '     by mirroring checkImage() exactly rather than by inventing a third rule. */\n'
 '  function checkImageClient(img) {\n',
 "app.js — the event-image divergence is declared, with his ruling")

def run():
    order = list(reversed(EDITS)) if REVERT else EDITS
    plans = []
    for path, before, after, label in order:
        src, dst = (after, before) if REVERT else (before, after)
        if not src or not dst:
            print("BAD EDIT (an empty side cannot be found or undone): %s" % label); sys.exit(1)
        txt = read(path)
        n, m = txt.count(src), txt.count(dst)
        if src in dst: done = m >= 1
        elif dst in src: done = n == 0 and m >= 1
        else: done = n == 0 and m >= 1
        if done: plans.append((path, None, None, label, "already")); continue
        if n != 1:
            print("ANCHOR FAILED (%d source, %d result): %s\n  in %s" % (n, m, label, path)); sys.exit(1)
        plans.append((path, src, dst, label, "ok"))
    for path, src, dst, label, state in plans:
        if state == "already": print("  = %s" % label); continue
        if not APPLY: print("  · %s" % label); continue
        write(path, read(path).replace(src, dst, 1))
        print("  %s %s" % ("<" if REVERT else ">", label))
    print("\n%s %d edit(s)" % (("reverted" if REVERT else "applied") if APPLY else "dry run —", len(plans)))

run()
