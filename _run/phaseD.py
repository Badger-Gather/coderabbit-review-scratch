#!/usr/bin/env python3
"""
Phase D — turn the look on. The one visible batch.

His ruling, 27 August 2026: option 1, Clean, plus the page-colour wash. Every value below is
transcribed from the CSS the preview applied when he pressed "Chosen look"
(../Intranet Visual Refresh 20260827/bsi-refresh-preview.html, the `pick` entry of OPTS), not
from the table in 4-TOKENS-AND-CONSOLIDATION.md — that table shows the option-2 values first
and the chosen ones in brackets, and the preview is the artefact he ruled on. Where the two
agree the point is moot; where a reader might misread the table's bolding, the preview wins.

  tokens.css     --cream #F2EBE1 → #FAF7F2 · --cream-deep #EAE0D0 → #F0EAE0 · --line #E6DDD0 →
                 #E8E0D4 · --surface-shelf #FBF7F1 → #FCFAF6 · --surface-foot #FBF9F5 → #FBF9F6 ·
                 --surface-page-evening #EDE1D2 → #F3EDE4 · --radius 14 → 10px · --radius-sm
                 10 → 8px · --radius-btn 8 → 6px · --shadow and --shadow-lift quieter.
                 (--surface-quiet #FAF8F4 is what the preview set and what the file already holds.)
  intranet.css   .page-head.is-band's tinted gradient becomes a plain card surface — the page
                 colour moves from the band to the wash.
  base.css       THE WASH: the five colour-owning pages open with a soft wash of their own colour
                 and settle to paper by 430px. One rule, reading the body[data-page] tokens the
                 site already sets. `fixed` is what the preview used; on iOS the attachment is
                 ignored and the wash scrolls with the page, which reads the same at the top.

Not here: the kicker tracking (--track-caps .09 → .11em) and the find bar's corner token are
phase E's, so the loud change is judged on today's type before two changes stack.

    python3 _run/phaseD.py            # dry run
    python3 _run/phaseD.py --apply    # a second --apply writes nothing
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSS = ROOT / 'repo' / 'assets' / 'css'
APPLY = '--apply' in sys.argv
writes = skips = 0


def edit(path, old, new, label):
    global writes, skips
    s = path.read_text(encoding='utf-8')
    # The result is checked BEFORE the anchor: an anchor that is also the first line of its
    # replacement (the wash edit) would otherwise match again on a second run and append twice.
    if new in s:
        skips += 1
        print(f'  already applied  {label}')
        return
    n = s.count(old)
    if n != 1:
        print(f'  FAILED: {label}: old text found {n} times in {path.name}')
        sys.exit(1)
    print(f'  {"wrote" if APPLY else "would write":12} {label}')
    if APPLY:
        path.write_text(s.replace(old, new, 1), encoding='utf-8')
        writes += 1


tok = CSS / 'tokens.css'
intr = CSS / 'intranet.css'
base = CSS / 'base.css'

edit(tok, "  --cream:#F2EBE1;            /* the page */",
     "  --cream:#FAF7F2;            /* the page — warm off-white. Ruled 27 August 2026 (option 1, Clean);\n"
     "                                 was #F2EBE1, which is now roughly the SUNKEN colour below. */",
     'D --cream → #FAF7F2')
edit(tok, "  --cream-deep:#EAE0D0;       /* a sunken track, a rail, a sheet of paper inside a card */",
     "  --cream-deep:#F0EAE0;       /* a sunken track, a rail, a sheet of paper inside a card. 27 Aug 2026; was #EAE0D0 */",
     'D --cream-deep → #F0EAE0')
edit(tok, "  --line:#E6DDD0;             /* the hairline. One border colour on this site. */",
     "  --line:#E8E0D4;             /* the hairline. One border colour on this site. 27 Aug 2026; was #E6DDD0 */",
     'D --line → #E8E0D4')
edit(tok, "  --surface-page-evening:#EDE1D2;   /* after 19:00, before 06:00 */",
     "  --surface-page-evening:#F3EDE4;   /* after 19:00, before 06:00 — the same step down from the new paper\n"
     "                                       that #EDE1D2 was from the old one. 27 Aug 2026 */",
     'D --surface-page-evening → #F3EDE4')
edit(tok, "  --surface-shelf:#FBF7F1;", "  --surface-shelf:#FCFAF6;          /* 27 Aug 2026; was #FBF7F1 */", 'D --surface-shelf → #FCFAF6')
edit(tok, "  --surface-foot:#FBF9F5;           /* a dialog footer — quieter than the body, warmer than cream */",
     "  --surface-foot:#FBF9F6;           /* a dialog footer — quieter than the body, warmer than cream. 27 Aug 2026; was #FBF9F5 */",
     'D --surface-foot → #FBF9F6')
edit(tok, "  --radius:14px;        /* a card, a dialog, a panel */\n  --radius-sm:10px;     /* something inside a card */\n  --radius-btn:8px;     /* a button, an input */",
     "  /* ONE STEP LESS ROUNDING — his ruling, 27 August 2026 (option 1, Clean). Was 14 / 10 / 8. */\n"
     "  --radius:10px;        /* a card, a dialog, a panel */\n  --radius-sm:8px;      /* something inside a card */\n  --radius-btn:6px;     /* a button, an input */",
     'D radii 14/10/8 → 10/8/6')
edit(tok, "  --shadow:0 1px 3px rgba(57,55,55,.07), 0 8px 24px rgba(57,55,55,.06);\n  --shadow-lift:0 2px 6px rgba(57,55,55,.10), 0 16px 40px rgba(57,55,55,.10);",
     "  /* QUIETER SHADOWS — 27 August 2026 (option 1, Clean). Were .07/.06 and .10/.10. */\n"
     "  --shadow:0 1px 2px rgba(57,55,55,.05), 0 6px 18px rgba(57,55,55,.05);\n  --shadow-lift:0 2px 5px rgba(57,55,55,.08), 0 12px 30px rgba(57,55,55,.09);",
     'D shadows quieter')

edit(intr,
"""  /* The flat tint first, so a browser that does not know color-mix still gets
     the band rather than a transparent one. */
  background:var(--page-tint);
  background:linear-gradient(158deg, var(--cream) 0%, color-mix(in srgb, var(--page-tint) 45%, var(--cream)) 52%, var(--page-tint) 100%);
  padding:var(--s3) var(--s4); margin:0;""",
"""  /* A PLAIN CARD SURFACE — 27 August 2026, the chosen look. The band used to carry the page
     colour as a tinted gradient; the page colour now opens the PAGE (the wash in base.css,
     reading the same --page-tint) and the band sits on it as a card. The 5px --page-accent cap
     and the --page-ink title still say where you are. */
  background:var(--surface-card);
  padding:var(--s3) var(--s4); margin:0;""",
     'D the banded head is a plain card surface')

edit(base,
"""body.is-evening { background: var(--surface-page-evening); }""",
"""body.is-evening { background: var(--surface-page-evening); }

/* THE WASH — his ruling, 27 August 2026. The five pages that own a colour open with a soft
   wash of it and settle to paper by 430px. One rule; the body[data-page] tokens intranet.css
   already sets (--page-tint, per page) do the rest, so a sixth coloured page is one line
   there and none here. Transcribed from the preview he chose, `fixed` included: on iOS the
   attachment is ignored and the wash scrolls with the page, which reads the same at the top.
   The paper grain is body::before and is unaffected. Signed-out chrome has no owner and no
   data-page, so the sign-in, notice and legal screens never wash. */
body[data-page="resources"], body[data-page="links"], body[data-page="events"],
body[data-page="people"], body[data-page="training"] {
  /* Longhands, not the shorthand the preview used: the shorthand resets background-color to
     transparent, and a fixed tile is the viewport's size, so anything painted beyond one
     viewport (a full-page capture, a print) showed the html ground instead of paper. The
     colour from `body { background: var(--surface-page) }` above stays underneath; on screen
     the two forms are identical. */
  background-image: linear-gradient(180deg,
    color-mix(in srgb, var(--page-tint) 30%, var(--cream)) 0,
    var(--cream) 430px);
  background-attachment: fixed;
  background-repeat: no-repeat;
}""",
     'D the wash over the five colour-owning pages')

print(f'\nphaseD: {"applied" if APPLY else "dry run"} — {writes} written, {skips} already applied')
