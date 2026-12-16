# Swapping the pictures without weighing down the site

15 August 2026. **An investigation.** Nothing was changed. Everything below was read out of the
code in the package; re-derive rather than quote.

---

## What happens today when somebody swaps a picture

**The picture goes into the database, as text.** A director clicks an image, picks a file, and the
browser turns it into a `data:image/jpeg;base64,…` string. That whole string is stored in the
`kv` table as `ovimg:<key>`, in a JSONB column with **no length limit of its own**.

The only limit is a constant: **`IMG_MAX_CHARS = 260000`** — about **190 KB of picture, per
image**. A person's profile photo has a tighter one, `PHOTO_MAX_CHARS = 24000`, about 18 KB.

**And every swapped picture is sent to every member on every page load.** `readOverrides()` reads
`kvPrefix("ovimg:")` — *all* of them — and returns them in one payload. There is no per-page
filtering: an image swapped on the Engagement page is downloaded by somebody opening Training.

**So your instinct is right, and the Engagement page is the worst case for it.** That page has
eight pictures: the hero, the photograph behind the dashboard card, and six in the strip. Swapped
through the current mechanism at the current ceiling, that is **up to about 1.5 MB added to every
signed-in page load, for every member, every time.**

## What you asked for does not work today, and fails quietly

Pasting a public link instead of uploading a file is refused. `checkImage()` accepts a string
**only** if it starts with `data:image/jpeg;base64,` — or `data:image/png;base64,` where PNG is
allowed, which is only here. An `https://…` link fails that test.

In the save path it is worse than a refusal: the image is **skipped, the rest of the edit saves,
and the key is added to a `dropped` list**. Nothing is lost, and nothing is stored either. Somebody
pasting a link would see the picture on screen while they edited and find it unchanged afterwards.

## There is already a hook for a file-based mode, and it is switched off

`editor.js` has a second branch: when `CFG.workerUrl` is set it sends `{ path, dataB64 }` — a file
path plus the bytes, for something else to write the file and serve it. **This site never sets
`workerUrl`, so that branch has never run.** It is inherited from the editor this one was forked
from. Worth knowing it exists; not worth reviving it for this.

---

## The four ways to do what you want

| | Weight on the database | Weight on a page load | Who can swap a picture | What it costs |
|---|---|---|---|---|
| **A · Allow a link, to your own domains only** | ~60 characters | none — the browser fetches the picture straight from your host | a director, on the page | one condition in one function, in both halves, plus a broken-link fallback |
| **B · Keep them in the site** | none | none, and the CDN caches them | you, with a push | free and safest; every swap waits for you |
| **C · Keep uploading, but cap them small** | ~18 KB each | ~110 KB on every page load, for everybody | a director, on the page | one number; thumbnails on a page about photography |
| **D · Point at the photo library you already have** | ~60 characters | none | a director, on the page | the same change as A, and one look from you at whether that library gives out direct picture links |

**A and D are the same change.** D is A with the answer to "which host" already decided.

## Since you said Google Drive — the one thing that will otherwise look broken

**The link Drive's own "Copy link" button gives you does not work in a picture.** It is a web page,
not an image: drop it into the site and nothing appears. Nobody pasting it has done anything wrong.

Checked against current reports rather than memory, because Google changed this in January 2024:

| What somebody pastes | Works as a picture? |
|---|---|
| `drive.google.com/file/d/<ID>/view?usp=sharing` — the Copy link button | **no** — it is a page |
| `drive.google.com/uc?export=view&id=<ID>` — the advice all over the internet | **no, dead since January 2024** |
| `drive.google.com/thumbnail?id=<ID>&sz=w1000` | yes, and it **rate-limits when a page carries several pictures** |
| `lh3.googleusercontent.com/d/<ID>=w1200` | yes — this is what actually serves the bytes |

**So the site should take whatever is pasted, find the file id inside it, and build the working
address itself.** That is one small function and it is the difference between a control people can
use and one that looks broken. It is built and working in the preview: paste any of the four
shapes into the box in the dark bar and the picture swaps. A link to one of your own addresses is
passed through untouched.

**Two things follow that are worth deciding now.**

1. **The file has to be shared "Anyone with the link".** A picture on a page every member opens
   cannot be a restricted file, and nothing the site does can change that. Worth saying out loud
   because a director will share it to the team, see it work for themselves, and not know it is
   broken for everybody else.
2. **The strip of six is the case that rate-limits.** The reports that mention it describe exactly
   this: several Drive pictures on one page. **The recommendation is Drive for the two big
   pictures — the hero and the card — and the six in the strip kept in the site**, where they
   already are and where they cost nothing. Those six barely change; the card photo is the one
   somebody will want to swap.

## The recommendation

**Accept a pasted link — Google Drive, as you said, plus your own addresses — and normalise it
before it is stored.** Three reasons, in order:

1. **It is the only option that is both light and self-service.** Sixty characters in the database
   instead of 190 KB, and a director can change a picture without you.
2. **Google will see who opens the page, and that is a real change worth naming once.** An
   `<img>` on somebody else's server tells that server the address and browser of every member who
   loads the page. This site otherwise records nothing about what members look at. In this case
   the third party is Google, which already holds the org's Drive, its Sheets and its scripts — so
   it is not a new party, and that is the argument for it rather than a reason to wave it through.
   **Restrict the accepted hosts to Google and your own domains**, so this stays a decision you
   made once rather than whatever a future director happens to paste.
3. **The failure is visible and cheap.** A dead link shows a broken picture, which somebody
   reports in a day. A 1.5 MB page load shows nothing at all and nobody ever reports it.

**Keep B for the hero photographs.** The five area heroes barely change, they are already in the
site, and they load faster from the site's own domain than from anywhere else.

## What it would take, named honestly

- **Allow the link:** `checkImage()` gains an accepted shape — an `https://` address on an allowed
  host — and the caller stores the string as it stands. **Both halves**, the function and the Mock,
  same shapes.
- **The allow-list is a constant, not a setting.** A director choosing which hosts are allowed is
  a director choosing who may see the members, and that is not a page-level control.
- **A broken-picture state.** An `onerror` that falls back to the picture shipped with the site
  rather than leaving a hole.
- **The picker has to offer it.** Today it opens a file chooser. It needs a second way in — paste
  an address — or the capability exists and nobody finds it.
- **One check.** That an image override is either a `data:` URL under the cap or an allowed
  address, and nothing else. Name it before building it.

**Classification: Refactor.** Existing action, changed response handling, both halves. Not a
migration — every picture already stored stays exactly as it is, because a `data:` URL is still
accepted.

## The thing worth fixing whatever you choose

`readOverrides()` returns every stored image to every page. Even with links this stays true for the
pictures already uploaded, and it is the actual weight rather than any single picture. **Sending
only the images a page asks for is a separate, larger piece of work** — worth naming now so it is
not discovered later as a surprise, and worth doing before the number of swapped pictures grows.
