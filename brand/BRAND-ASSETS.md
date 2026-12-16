# Badger Supports — canonical logo files

**Ruled by Nicholas, 11 August 2026: these are the files to use everywhere, eventually.**
They replace `repo/assets/img/bss-logo.png` and `repo/assets/img/bss-mark.png` when the
sitewide swap is scheduled. Nothing in `repo/` has been changed yet — dropping a file into
`repo/assets/img/` changes what `fold_preview.py` inlines and what the image count reports,
so the swap is a build task, not a copy.

| File | Size | Bytes | Use |
|---|---|---|---|
| `bss-lockup-red.png` | 700 × 414 | 15.9 KB | The full lockup on cream or white. Sign-in, print, anywhere the wordmark is wanted. |
| `bss-lockup-white.png` | 700 × 415 | 12.4 KB | The same lockup on red, charcoal or a photograph. |
| `bss-hand-red.png` | 301 × 440 | 6.1 KB | The hand mark alone on cream or white. Favicon, avatar, tight chrome. |
| `bss-hand-cream.png` | 301 × 440 | 5.9 KB | **Cream hand, red heart.** The one he chose for the sign-in bookmark on 11 Aug — it is the version that reads on a red field, because the heart stays brand red instead of dropping out. |
| `bss-hand-white.png` | 301 × 440 | 5.3 KB | Hand solid white, heart knocked out so the background shows through. For charcoal bars and photographs where a red heart would not read. |

**On red, use `bss-hand-cream.png`.** `bss-hand-white.png` is the fallback for surfaces that are
not brand red.

## What was done to the originals

Each source file carried 20–23 % empty pixels. Every file here was trimmed to its content and
then **re-padded deliberately: 10 % of the content height at the top and bottom, 3 % either
side** — his instruction, 11 August 2026: *"There should be more space in the logo at the top
and the bottom, it shouldn't be too tight."* The padding is now a chosen value rather than
whatever the export happened to leave, so the same margin holds at every size.

Colours are unchanged. Each file was re-encoded to the smallest palette that is visually
identical to the source, per iron rule 11 (an image ships at the minimum size it needs).

## The heart in the red hand is white — 8 October 2026

His message of 8 October 2026, with a picture of the lockup: *"The heart should be that white"*. The heart in the red
hand was cream, `#F2EBE1` (`#F1EAE0` in the hand alone), two points from the sign-in panel's `--cream-deep`
(`#F0EAE0`), so on its own page it vanished into the panel and read as a hole. It is now white, `#FFFFFF`, in
`bss-lockup-red.png` and `bss-hand-red.png` here and in the three files built from them in `repo/assets/img/`
(`bss-lockup-red.png`, `bss-mark.png`, `bss-logo.png`). Only the heart moved: each pixel's share of cream, read off its
blue channel, moved the same share of the way to white, so the red, the transparent edge and the heart's anti-aliased
rim keep their shape. The palette files changed their palette alone. `bss-hand-cream.png` and the app icons are the
reverse colourway (a cream hand around a red heart) and are unchanged.

## What still points at the old files

`repo/assets/js/app.js` → `logoSrc()` reads `IMG["bss-logo.png"]`. Swapping the asset means
changing that key, refolding, and confirming the fold's image count — in one build, not by
hand-editing the folded preview.
