# Checks for the Style Guide editor

Three suites, 44 checks. They need `node` and `playwright`; nothing reaches the network — Drive
and the editing Worker are both intercepted.

```bash
npm i playwright
node test/worker.test.mjs     # the Worker: what it stores, refuses, and no longer writes  (10)
node test/page.test.mjs       # the page: pencil, panel, three refusals, the 8s clock       (23)
node test/shipped.test.mjs    # the page as shipped: every Drive address paints, at width   (11)
```

`test/expected-images.json` is the hand-written list of which Drive file each moved slot points
at and how wide it is asked for. `shipped.test.mjs` checks the page against it — it never reads
the answer back off the page.

**A suite's result is its printed tally, never its exit code alone.** No output means it did not
run. Every check was calibrated by breaking the thing it watches, one at a time, and confirming
it went red under its own name:

| break | the check that must go red |
|---|---|
| remove the fallback in `setImgSrc` | a dead address falls back to the picture that ships with the page |
| make the panel accept any host | a host off the allow-list is refused and the allowed hosts are named |
| make `widthFor` return a constant | a small picture asks for 400, not the 1200 default |
| guard the pencil on the parent, not the image | one 44x44 pencil per stamped picture (59 for 60) |
| stop reading `imagesSaved` | a service that drops pictures is reported, not read as saved |
| remove the 8-second clock | an address that never answers is reported after 8 seconds |
| drop the canonical-address guard in `worker.js` | a canonical address keeps the width the page chose |
| allow any host in `worker.js` | a host off the allow-list is refused, not stored |
| point a slot back at a removed file | nothing on the page still points at a removed file |
| change a width in `expected-images.json` | every width matches what the slot is actually drawn at |

`SKIP_HANG=1` skips the one check that deliberately waits eight seconds.

## Bringing a removed picture back

Eleven pictures moved to Drive and their files left `images/`. Every byte is still in git:

```bash
git checkout 1e0093d -- images/WEEK.jpg
```

…and the same for `TOTE.jpg`, `STICKER.jpg`, `RECAP.jpg`, `FLYER1.jpg`, `FLYER_BW.jpg`,
`EMAIL.jpg`, `DOGS.jpg`, `CC.jpg`, `ASM.jpg`. Point the slot's `src` back at the file in
`index.html` and `shipped.test.mjs` will want its row removed from `expected-images.json`.

**What the removal costs, plainly:** these eleven slots have no local picture to fall back to
any more. If a Drive file stops being shared, that figure is empty rather than showing the old
picture. The other 35 pictures still ship with the page and still fall back.
