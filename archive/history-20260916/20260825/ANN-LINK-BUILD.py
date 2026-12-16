#!/usr/bin/env python3
"""
The announcement picture becomes a LINK, not an upload. His ruling, 25 August 2026.

    python3 ANN-LINK-BUILD.py                    check every anchor, change nothing
    python3 ANN-LINK-BUILD.py --apply            make the changes
    python3 ANN-LINK-BUILD.py --revert --apply   take them back out again

Idempotent. Every edit asserts its anchor matches EXACTLY ONCE before anything is written,
and nothing is written at all if any one of them does not.

WHAT IT CHANGES, IN ONE LINE EACH
  netlify/lib/store.mjs        one new named rule, checkAnnouncementImage()
  netlify/actions/content.mjs  the announcement handler uses it, and stores the NORMALISED link
  repo/assets/js/app.js        the same rule mirrored; file chooser out, one link box in; Mock
  gates/roundtrip.mjs          three flows: a link survives, a bad link is refused, a huge FILE
                               is still refused (repointed to the profile photo, which still uploads)
  gates/cal_roundtrip.mjs      two new cases, so both new assertions are proved to be able to fail,
                               and case 5 repointed - its anchor moved and it has been SKIPping
  gates/integrity.mjs          the announcement write gets the static refusal check the event write
                               has always had - it was never covered, because it called a different function

WHAT IT DOES NOT CHANGE, DELIBERATELY
  IMG_HOSTS stays at its four hosts on both sides. Narrowing that shared constant to Drive
  would also narrow the OVERRIDE PICTURE PICKER (editor.js via window.BSS_IMG, and
  content.mjs adminSaveOverrides), a surface nobody ruled on. Measured before deciding:
  picture-overrides.json holds 13 image links and all 13 are already lh3.googleusercontent.com,
  so narrowing would break nothing that exists today - and it would still be a silent rule
  change on a second surface, which is the failure class this harness exists to catch.
  Drive-only is expressed as its own predicate on the announcement path instead.

  checkImageClient() keeps refusing links. That is a REAL divergence - the server's checkImage
  has accepted links for events since 15 August and the Mock's copy never did - but it is the
  EVENT path, not this one, and widening it here would be a second unruled change riding along.
  Written down rather than fixed silently.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY = "--apply" in sys.argv
REVERT = "--revert" in sys.argv
edits, problems, pending = [], [], {}


def read(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return f.read()


PAIRS = []


def sub(rel, label, old, new, done_probe):
    """Record one edit. Nothing is touched until run_all() below.

    THE REVERT IS NOT A COURTESY, IT IS HOW THIS WAS VERIFIED. Proving a change did not
    disturb the other round-trip flows means running them on a tree WITHOUT the change, and the
    tree being edited here is a tarball extract with no git in it. Reversing the same literal
    pairs is the measurement, and it stays in the file so the next person can take the change
    back out on a machine where `git checkout` is not available either."""
    PAIRS.append((rel, label, old, new, done_probe))


def _apply(rel, label, old, new, done_probe):
    src = pending.get(rel, read(rel))
    if REVERT:
        if done_probe not in src:
            edits.append((rel, label, "not applied"))
            return
        n = src.count(new)
        if n != 1:
            problems.append(f"{rel} - {label} - REVERT anchor matched {n} times, expected exactly 1")
            return
        pending[rel] = src.replace(new, old, 1)
        edits.append((rel, label, "reverted" if APPLY else "would revert"))
        return
    if done_probe in src:
        edits.append((rel, label, "already done"))
        return
    n = src.count(old)
    if n != 1:
        problems.append(f"{rel} - {label} - anchor matched {n} times, expected exactly 1")
        return
    pending[rel] = src.replace(old, new, 1)
    edits.append((rel, label, "will change" if not APPLY else "changed"))


# ============================================================ 1. the rule, server side
sub("netlify/lib/store.mjs", "one named rule for what an announcement picture may be",
    """  if (s.length > max) return "That photo is too large. Try a smaller one.";
  return "";
}""",
    """  if (s.length > max) return "That photo is too large. Try a smaller one.";
  return "";
}

/* ---------- AN ANNOUNCEMENT PICTURE IS A DRIVE LINK, AND ONLY A DRIVE LINK ----------
   HIS RULING, 25 August 2026: "The announcement should only take images as links", and asked
   which links, "Google Drive links only". Asked whether anything already posted would be
   stranded by that: "There are no old pictures." So there is no migration and no tolerance
   period to build - the rule can simply be the rule.

   WHY THIS IS A SEPARATE PREDICATE AND NOT A NARROWER IMG_HOSTS. IMG_HOSTS is shared: it also
   governs the override picture picker, which reaches it through window.BSS_IMG in
   repo/assets/js/editor.js and through normalizeImageUrl() in adminSaveOverrides. Narrowing the
   shared constant would quietly narrow that surface too. Measured before choosing: all 13 image
   links in picture-overrides.json are already lh3.googleusercontent.com, so narrowing would have
   broken nothing TODAY - and a rule change on a surface nobody asked about, which happens to be
   invisible today, is exactly the kind of change this project has been bitten by. So the
   announcement gets its own rule, named, and the shared list is left alone.

   IT NORMALISES AND RETURNS, RATHER THAN VALIDATING IN PLACE. checkImage() answers with an error
   string and the caller stores whatever it was handed; that is safe for base64, where the value
   is already final. A link is NOT final - the address Drive's Share button gives you is a web
   page, and putting it in an <img> shows nothing. So this returns the address that works, and
   the caller stores THAT. A validator whose caller can still store the unvalidated original is
   not a validator.

   DRIVE_IMG matches the OUTPUT of normalizeImageUrl, not the input, so every accepted shape -
   /file/d/<id>/view, ?id=<id>, an lh3 address already - converges on one stored value. */
const DRIVE_IMG = /^https:\\/\\/lh3\\.googleusercontent\\.com\\/d\\/[-\\w]{20,}/;

export function checkAnnouncementImage(raw) {
  const u = String(raw || "").trim();
  if (!u) return { err: "", img: "" };
  if (/^data:/i.test(u)) {
    return { err: "Announcements take a picture link now, not an uploaded file. Open the picture in Google Drive, press Share, copy the link, and paste it here.", img: "" };
  }
  if (!/^https:\\/\\//i.test(u)) {
    return { err: "That needs to be a link starting with https:// - paste the one Google Drive's Share button gives you.", img: "" };
  }
  const img = normalizeImageUrl(u);
  if (!DRIVE_IMG.test(img)) {
    return { err: "That is not a Google Drive picture link. Open the picture in Drive, press Share, copy the link, and paste it here.", img: "" };
  }
  return { err: "", img };
}""",
    "AN ANNOUNCEMENT PICTURE IS A DRIVE LINK, AND ONLY A DRIVE LINK")

# ============================================================ 2. the server handler
sub("netlify/actions/content.mjs", "import the new rule",
    """  AREA_IDS, shortId, checkImage, IMG_MAX_CHARS, PHOTO_MAX_CHARS, normalizeImageUrl } from "../lib/store.mjs";""",
    """  AREA_IDS, shortId, checkImage, IMG_MAX_CHARS, PHOTO_MAX_CHARS, normalizeImageUrl,
  checkAnnouncementImage } from "../lib/store.mjs";""",
    "checkAnnouncementImage } from")

sub("netlify/actions/content.mjs", "the announcement handler checks and stores the normalised link",
    """      const imgErr = checkImage(body.img, IMG_MAX_CHARS);
      if (imgErr) return no(imgErr);""",
    """      /* NORMALISED HERE, NOT JUST CHECKED. This was checkImage(body.img, IMG_MAX_CHARS),
         which accepts a link on any allowed host and leaves the caller to store the raw string.
         Two things were wrong with that once the form starts sending links:
           1. It let any of the four IMG_HOSTS through, and the ruling is Drive only.
           2. It did not normalise. A /file/d/<id>/view address passed the check, was stored
              exactly as pasted, and rendered as a broken image on every member's home page -
              a save that reports success and shows nothing, which is the precise failure this
              file already carries a comment about at the 45,000-character boundary.
         checkAnnouncementImage returns the address that works and it is that address that is
         stored below. */
      const imgChk = checkAnnouncementImage(body.img);
      if (imgChk.err) return no(imgChk.err);""",
    "NORMALISED HERE, NOT JUST CHECKED")

sub("netlify/actions/content.mjs", "store the normalised value, not the raw one",
    """        img: String(body.img || ""), by: session.u, ts,""",
    """        img: imgChk.img, by: session.u, ts,""",
    "img: imgChk.img, by: session.u, ts,")

# ============================================================ 3. the same rule, browser side
sub("repo/assets/js/app.js", "mirror the rule where the form and the Mock can both reach it",
    """  var EVENT_IMAGE_TTL_DAYS = 30;""",
    """  /* ---------- an announcement picture is a Drive link, and only a Drive link ----------
     The browser half of checkAnnouncementImage in netlify/lib/store.mjs, mirroring it rule for
     rule and in the same order. That file carries the reasoning in full and this pair must not
     be changed without changing that one.

     BOTH CALLERS ARE IN THIS FILE and that is why there is one copy rather than two: the
     announcement FORM validates as you paste, and the MOCK's adminPostAnnouncement validates on
     submit. Every browser gate on this project runs against the Mock, so a rule the server has
     and the Mock does not is a rule no browser check can see - which is how an empty alt
     attribute sat on the live site for weeks while the preview rendered it correctly. */
  var DRIVE_IMG = /^https:\\/\\/lh3\\.googleusercontent\\.com\\/d\\/[-\\w]{20,}/;
  function checkAnnouncementImage(raw) {
    var u = String(raw || "").trim();
    if (!u) return { err: "", img: "" };
    if (/^data:/i.test(u)) {
      return { err: fmt("srv:photo:announcements-take-a-link", "Announcements take a picture link now, not an uploaded file. Open the picture in Google Drive, press Share, copy the link, and paste it here."), img: "" };
    }
    if (!/^https:\\/\\//i.test(u)) {
      return { err: fmt("srv:photo:that-needs-to-be-a-link", "That needs to be a link starting with https:// - paste the one Google Drive's Share button gives you."), img: "" };
    }
    var img = normalizeImageUrl(u);
    if (!DRIVE_IMG.test(img)) {
      return { err: fmt("srv:photo:that-is-not-a-drive-link", "That is not a Google Drive picture link. Open the picture in Drive, press Share, copy the link, and paste it here."), img: "" };
    }
    return { err: "", img: img };
  }

  var EVENT_IMAGE_TTL_DAYS = 30;""",
    "an announcement picture is a Drive link, and only a Drive link")

sub("repo/assets/js/app.js", "the Mock applies the same rule and stores the same normalised value",
    """        var achk = checkImageClient(p.img);
        if (!achk.ok) return done(achk);      /* say so; never post the announcement minus its picture */
        var img = achk.img;""",
    """        /* THE MOCK RUNS THE ANNOUNCEMENT RULE, NOT THE GENERAL PHOTO ONE (25 Aug 2026).
           This was checkImageClient(p.img), which only ever accepted data:image/jpeg - so once
           the form sends a link, the Mock refuses every announcement the real server accepts,
           and every browser gate reports a broken screen. It also stored the value UNNORMALISED,
           where the server now stores the address that works: the two halves would have
           disagreed about what is in the database, which no gate here could have seen because
           they all render the Mock. */
        var achk = checkAnnouncementImage(p.img);
        if (achk.err) return done({ ok: false, error: achk.err });   /* say so; never post the announcement minus its picture */
        var img = achk.img;""",
    "THE MOCK RUNS THE ANNOUNCEMENT RULE, NOT THE GENERAL PHOTO ONE")

sub("repo/assets/js/app.js", "one link box where the file chooser was",
    """      '<label class="rt-img">' + icon("i-image") + 'Add image<input type="file" id="ann-img-in" class="sr-only"></label></div>' +""",
    """      /* THE FILE CHOOSER IS GONE. It read
           <label class="rt-img">[icon]Add image<input type="file" id="ann-img-in"></label>
         and it sat inside the toolbar. An uploaded picture is stored as base64 in the database,
         up to 260,000 characters, and readOverrides() hands EVERY stored image to EVERY member
         on EVERY page load. A link is about sixty characters and costs nothing to anyone who
         does not look at it. One box, on its own row where the chooser was, with the preview
         it already had directly underneath. */
      '</div>' +
      ("<div class=\\"rt-linkrow\\"><label for=\\"ann-img-url\\">" + edb("app:adminAnnounce:image-link", "Image link") + "</label>") +
      '<input type="url" id="ann-img-url" placeholder="https://drive.google.com/file/d/\\u2026" autocomplete="off" spellcheck="false"></div>' +
      ("<p class=\\"muted\\" id=\\"ann-img-hint\\">" + edb("app:adminAnnounce:image-link-hint", "Open the picture in Google Drive, press Share, copy the link, and paste it here. It appears below when it is one the site can show.") + "</p>") +""",
    "THE FILE CHOOSER IS GONE. It read")

sub("repo/assets/js/app.js", "validate and preview as it is pasted",
    """    document.getElementById("ann-img-in").setAttribute("accept", PHOTO_TYPES);
    document.getElementById("ann-img-in").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      e.target.value = "";
      pickPhoto(f, { ratio: 3 / 2, outW: 760, budget: IMG_MAX_CHARS, title: edt("app:adminAnnounce:crop-the-header-image", "Crop Header Image") }, function (dd, err) {
        if (err) { toast(err); return; }
        if (!dd) return;
        annImg = dd;
        document.getElementById("ann-img-tag").src = dd;
        document.getElementById("ann-img-prev").classList.remove("hide");
      });
    });
    document.getElementById("ann-img-rm").addEventListener("click", function () {
      annImg = ""; document.getElementById("ann-img-prev").classList.add("hide");
    });""",
    """    /* SHOWN, NOT DESCRIBED. The one thing a pasted address cannot do that a chosen file can is
       tell you it is the right picture, so the box answers immediately: paste it and either the
       picture appears or the line underneath says what is wrong with it, in the same words the
       server would have used. Nobody discovers on the members' home page that they pasted the
       Drive folder instead of the file.

       THE MESSAGE GOES UNDER THE FIELD, NOT IN A TOAST. A toast is for something that has
       happened; this is a field that is not right yet, and it has to still be readable while you
       fix it. aria-invalid so it is not only a colour. */
    var annUrl = document.getElementById("ann-img-url");
    var annHint = document.getElementById("ann-img-hint");
    var ANN_HINT = annHint.textContent, annTimer = 0;
    function annImgShow() {
      var prev = document.getElementById("ann-img-prev");
      var chk = checkAnnouncementImage(annUrl.value);
      annImg = chk.img;
      if (chk.err) {
        prev.classList.add("hide");
        annUrl.setAttribute("aria-invalid", "true");
        annHint.className = "form-error"; annHint.textContent = chk.err;
        return;
      }
      annUrl.removeAttribute("aria-invalid");
      annHint.className = "muted"; annHint.textContent = ANN_HINT;
      if (!chk.img) { prev.classList.add("hide"); return; }
      document.getElementById("ann-img-tag").src = chk.img;
      prev.classList.remove("hide");
    }
    /* Typed a character at a time, so it waits for a pause rather than shouting at every
       keystroke; pasted or left, so it answers at once. */
    annUrl.addEventListener("input", function () { clearTimeout(annTimer); annTimer = setTimeout(annImgShow, 250); });
    annUrl.addEventListener("paste", function () { setTimeout(annImgShow, 0); });
    annUrl.addEventListener("blur", annImgShow);
    document.getElementById("ann-img-rm").addEventListener("click", function () {
      annUrl.value = ""; annImgShow();
    });""",
    "SHOWN, NOT DESCRIBED. The one thing a pasted address")

sub("repo/assets/js/app.js", "post what is in the box, so one rule decides and not two",
    """      api("adminPostAnnouncement", { type: annType, title: document.getElementById("ann-title").value, html: sanitizeHTML(edr.innerHTML), img: annImg })""",
    """      /* THE BOX IS WHAT IS POSTED, NOT THE STAGED PREVIEW VALUE. This sent `annImg`, which
         checkAnnouncementImage sets to "" whenever the link is not one the site can show. So
         pasting a link the form had ALREADY REFUSED under the field, and pressing Post anyway,
         posted the announcement with the picture silently dropped - the exact failure this
         form's round-trip flow exists to catch, reintroduced by the change that removed the
         uploader. It was caught by that flow on the first run, which is the only reason it is
         not in this commit.

         Guarding the submit here would have worked and is the wrong fix: it makes a SECOND
         place that decides whether a picture is postable, and the two can then disagree - the
         defect this repo has already paid for three times. Sending the raw box instead leaves
         exactly one decider, checkAnnouncementImage, reached through the Mock or the server.
         A good link is normalised there and stored; a bad one comes back as an error and
         nothing is posted; an empty box stores "". `annImg` is now what its name says - the
         value behind the preview - and nothing else reads it. */
      api("adminPostAnnouncement", { type: annType, title: document.getElementById("ann-title").value, html: sanitizeHTML(edr.innerHTML), img: annUrl.value.trim() })""",
    "THE BOX IS WHAT IS POSTED, NOT THE STAGED PREVIEW VALUE")

sub("repo/assets/js/app.js", "clear the link box after a post, the way the title clears",
    """          document.getElementById("ann-title").value = ""; edr.innerHTML = ""; annImg = "";
          document.getElementById("ann-img-prev").classList.add("hide");""",
    """          document.getElementById("ann-title").value = ""; edr.innerHTML = ""; annImg = "";
          /* the box too, not just the staged value - a link left sitting in a cleared form is
             the next announcement's picture by accident */
          annUrl.value = ""; annUrl.removeAttribute("aria-invalid");
          annHint.className = "muted"; annHint.textContent = ANN_HINT;
          document.getElementById("ann-img-prev").classList.add("hide");""",
    "the box too, not just the staged value")

# ============================================================ 4. the round-trip proof
sub("gates/roundtrip.mjs", "prove a pasted link survives a reload, normalised",
    """  await flow('announcement-image', 'posting an announcement with an image', async () => {
    await go(page, '#/admin/announce', 1500);
    if (!await page.$('#ann-title')) return 'the announcement form is not on #/admin/announce';
    await page.fill('#ann-title', 'Roundtrip notice ' + TAG);
    await page.evaluate(() => {
      const ed = document.querySelector('#ann-editor, [contenteditable]');
      if (ed) { ed.innerHTML = '<p>A roundtrip body.</p>'; ed.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    const small = join(FIX, 'test-upload.jpg');
    if (!existsSync(small)) return 'fixture test-upload.jpg is missing';
    await page.setInputFiles('#ann-img-in', small);
    const cropped = await confirmCrop(page);
    if (cropped !== true) return cropped;
    const staged = await page.evaluate(() => {
      const t = document.getElementById('ann-img-tag');
      return !!(t && t.src && t.src.startsWith('data:image'));
    });
    if (!staged) return 'the image never reached the form preview, so the save had nothing to store';""",
    """  /* REWRITTEN 25 August 2026 - the announcement picture is a Drive LINK now, not an upload.
     The flow used setInputFiles('#ann-img-in') and a crop dialog; neither exists on this form
     any more. The bug being guarded has not changed shape at all: the row survives and the
     PICTURE is silently blank. It has one new way to happen - a link stored exactly as pasted
     rather than normalised renders as a broken image everywhere - so the assertion is now on
     the STORED SHAPE and not merely on the stored length.

     DRIVE_LINK is a /file/d/<id>/view address, which is what Drive's own Share button gives
     you and what a director will actually paste. Asserting it comes back as the lh3 address
     proves the normalisation ran on the write path; asserting it comes back at all proves the
     write path ran. Pasting the lh3 address directly would have proved only the second. */
  const DRIVE_ID_FIX = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
  const DRIVE_LINK = 'https://drive.google.com/file/d/' + DRIVE_ID_FIX + '/view?usp=sharing';
  const DRIVE_WANT = 'https://lh3.googleusercontent.com/d/' + DRIVE_ID_FIX + '=w1200';

  await flow('announcement-image', 'posting an announcement with a picture link', async () => {
    await go(page, '#/admin/announce', 1500);
    if (!await page.$('#ann-title')) return 'the announcement form is not on #/admin/announce';
    await page.fill('#ann-title', 'Roundtrip notice ' + TAG);
    await page.evaluate(() => {
      const ed = document.querySelector('#ann-editor, [contenteditable]');
      if (ed) { ed.innerHTML = '<p>A roundtrip body.</p>'; ed.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    if (!await page.$('#ann-img-url')) return 'no picture-link box on the announcement form';
    await page.fill('#ann-img-url', DRIVE_LINK);
    await page.evaluate(() => document.getElementById('ann-img-url').dispatchEvent(new Event('blur')));
    await sleep(600);
    const staged = await page.evaluate(w => {
      const t = document.getElementById('ann-img-tag');
      const p = document.getElementById('ann-img-prev');
      if (!t || !p) return 'the form has no preview element';
      if (p.classList.contains('hide')) return 'the preview stayed hidden, so the link was not accepted';
      return t.src === w ? true : 'the preview shows "' + t.src + '" rather than the normalised address';
    }, DRIVE_WANT);
    if (staged !== true) return staged;""",
    "REWRITTEN 25 August 2026 - the announcement picture is a Drive LINK now")

sub("gates/roundtrip.mjs", "assert the stored shape, not just the stored length",
    """    /* the bug this gate exists for: the row survives and the IMAGE is silently blank */
    const img = await page.evaluate(t => {
      const s = JSON.parse(localStorage.getItem('bsi_mock_v5') || '{}');
      const a = (s.announcements || []).find(x => (x.title || '').includes(t));
      if (!a) return 'stored announcement not found';
      const src = a.img || a.image || '';
      return src && src.length > 100 ? true : 'stored image is ' + (src ? src.length + ' chars' : 'empty') + ' — it blanked on write';
    }, 'Roundtrip notice ' + TAG);
    return img;
  });""",
    """    /* the bug this gate exists for: the row survives and the PICTURE is silently blank.
       Compared against the exact address rather than a length, because a link that survives
       UNNORMALISED has a perfectly respectable length and shows nothing. */
    const img = await page.evaluate(a => {
      const s = JSON.parse(localStorage.getItem('bsi_mock_v5') || '{}');
      const row = (s.announcements || []).find(x => (x.title || '').includes(a.t));
      if (!row) return 'stored announcement not found';
      const src = row.img || row.image || '';
      if (!src) return 'stored picture is empty — it blanked on write';
      if (src === a.w) return true;
      if (src === a.raw) return 'the link was stored exactly as pasted — normalisation did not run on the write path, and this renders as a broken image';
      return 'stored picture is "' + String(src).slice(0, 90) + '"';
    }, { t: 'Roundtrip notice ' + TAG, w: DRIVE_WANT, raw: DRIVE_LINK });
    return img;
  });

  /* THE OTHER HALF OF THE SAME RULE. A picture that cannot be saved must be REFUSED with a
     message, never accepted and blanked. That was tested with an oversized file; the form takes
     links now, so the way to hand it something unusable is a link it will not load. Kept as its
     own flow rather than folded into the one above: "a good link survives" and "a bad link is
     refused" fail for different reasons and a single flow reporting one of them hides the other. */
  await flow('announcement-bad-link', 'a picture link the site cannot load is refused, not blanked', async () => {
    await go(page, '#/admin/announce', 1500);
    if (!await page.$('#ann-img-url')) return 'no picture-link box on the announcement form';
    await page.fill('#ann-title', 'Roundtrip bad link ' + TAG);
    await page.fill('#ann-img-url', 'https://example.com/not-a-drive-picture.jpg');
    await page.evaluate(() => document.getElementById('ann-img-url').dispatchEvent(new Event('blur')));
    await sleep(600);
    const said = await page.evaluate(() => {
      const p = document.getElementById('ann-img-prev');
      const h = document.getElementById('ann-img-hint');
      const shown = p && !p.classList.contains('hide');
      const msg = ((h && h.textContent) || '').trim();
      const flagged = document.getElementById('ann-img-url').getAttribute('aria-invalid') === 'true';
      if (shown) return 'the preview accepted a link that is not a Drive picture';
      if (!msg || !/drive/i.test(msg)) return 'nothing under the field said what was wrong — it reads: "' + msg.slice(0, 80) + '"';
      if (!flagged) return 'the field was not marked aria-invalid, so the refusal is colour only';
      return true;
    });
    if (said !== true) return said;
    /* and it must not post the announcement minus its picture either */
    await page.evaluate(() => document.getElementById('f-ann').requestSubmit
      ? document.getElementById('f-ann').requestSubmit()
      : document.getElementById('f-ann').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await sleep(1500);
    await reloadTo(page, '#/admin/announce');
    return await page.evaluate(t => {
      const s = JSON.parse(localStorage.getItem('bsi_mock_v5') || '{}');
      const row = (s.announcements || []).find(x => (x.title || '').includes(t));
      if (!row) return true;                       /* refused outright, which is correct */
      return row.img ? 'it posted and stored "' + String(row.img).slice(0, 60) + '"'
                     : 'it posted the announcement with the picture silently dropped';
    }, 'Roundtrip bad link ' + TAG);
  });""",
    "THE OTHER HALF OF THE SAME RULE")

sub("gates/roundtrip.mjs", "keep the oversized-file refusal, on the surface that still uploads",
    """  await flow('image-refusal', 'an image the pipeline cannot save is refused, not blanked', async () => {
    const huge = join(FIX, 'test-huge.jpg');
    if (!existsSync(huge)) return 'fixture test-huge.jpg is missing — cannot test the refusal path';
    await go(page, '#/admin/announce', 1500);
    await page.fill('#ann-title', 'Roundtrip huge ' + TAG);
    await page.setInputFiles('#ann-img-in', huge);""",
    """  /* REPOINTED 25 August 2026, NOT RETIRED. This drove the announcement form, which no longer
     uploads anything. Rule 14 - an oversized picture is compressed to fit or refused with a
     message naming what works, and what must never happen is a stored value that is empty or
     over budget - still governs every surface that DOES upload. Measured before repointing:
     #photo-in on #/account is the only file input left that goes through pickPhoto with a
     budget (the event form has none), so it is the surface this rule can still be proved on.
     Deleting the flow instead would have retired a rule the site still enforces, which reads
     in the summary line as one fewer thing to worry about. */
  await flow('image-refusal', 'an image the pipeline cannot save is refused, not blanked', async () => {
    const huge = join(FIX, 'test-huge.jpg');
    if (!existsSync(huge)) return 'fixture test-huge.jpg is missing — cannot test the refusal path';
    await go(page, '#/account', 1600);
    if (!await page.$('#photo-in')) return 'no photo input on #/account — the refusal path has no surface left to test';
    await page.setInputFiles('#photo-in', huge);""",
    "REPOINTED 25 August 2026, NOT RETIRED")

sub("gates/roundtrip.mjs", "the refusal flow reads the profile photo's own preview and budget",
    """    const state = await page.evaluate(() => {
      const t = document.getElementById('ann-img-tag');
      const src = (t && t.src) || '';
      const toast = (document.querySelector('.toast, .el-err, #toast, .crop-ov .el-err') || {}).innerText || '';
      return { len: src.startsWith('data:') ? src.length : 0, toast: toast.trim().slice(0, 120) };
    });
    if (cropped !== true && !state.toast) return 'the file was neither cropped nor refused with a message (' + cropped + ')';
    /* Rule 14: it is compressed to fit, or refused with a message naming what works.
       What must never happen is a stored value that is empty or over budget. */
    if (state.len > 0 && state.len <= 60000) return true;""",
    """    const state = await page.evaluate(() => {
      const img = document.querySelector('#view img.avatar, #view .acct-photo img, #view .avatar img, #view img[alt*="photo" i]');
      const src = (img && img.src) || '';
      const toast = (document.querySelector('.toast, .form-error, #toast, .crop-ov .form-error') || {}).innerText || '';
      return { len: src.startsWith('data:') ? src.length : 0, toast: toast.trim().slice(0, 120) };
    });
    if (cropped !== true && !state.toast) return 'the file was neither cropped nor refused with a message (' + cropped + ')';
    /* Rule 14: it is compressed to fit, or refused with a message naming what works.
       What must never happen is a stored value that is empty or over budget.
       24,000 is this surface's own ceiling - PHOTO_MAX_CHARS, not the announcement's 260,000 -
       and the check has to use the budget of the form it is driving or it proves nothing. */
    if (state.len > 0 && state.len <= 24000) return true;""",
    "24,000 is this surface's own ceiling")

sub("gates/roundtrip.mjs", "the over-budget message names the right number",
    """    return 'the staged image is ' + state.len + ' chars, over the 45,000 budget, with no refusal';""",
    """    return 'the staged image is ' + state.len + ' chars, over this form\\'s 24,000 budget, with no refusal';""",
    "over this form\\'s 24,000 budget")

# ============================================================ 5. the same static assertion, for announcements
sub("gates/integrity.mjs", "read the file the announcement rule lives in",
    """const srvEvents = readRoot('netlify/actions/events.mjs');""",
    """const srvEvents = readRoot('netlify/actions/events.mjs');
const srvContent = readRoot('netlify/actions/content.mjs');""",
    "const srvContent = readRoot('netlify/actions/content.mjs');")

sub("gates/integrity.mjs", "assert the announcement refusal the way the event one is asserted",
    """  if (!/const err = checkImage\\(inc\\.image, IMG_MAX_CHARS\\)/.test(srvEvents) ||
      !/if \\(err\\) return no\\(err\\)/.test(srvEvents)) {
    find('P1', 'imgcap', 'the server can still store a record with its image silently blanked');
  }""",
    """  if (!/const err = checkImage\\(inc\\.image, IMG_MAX_CHARS\\)/.test(srvEvents) ||
      !/if \\(err\\) return no\\(err\\)/.test(srvEvents)) {
    find('P1', 'imgcap', 'the server can still store a record with its image silently blanked');
  }

  /* THE SAME ASSERTION FOR ANNOUNCEMENTS, ADDED 25 August 2026. The check above has guarded the
     EVENT write since it was written; the announcement write - the one the whole roundtrip gate
     was built around, where the row saved and the picture vanished - was never covered by it,
     because it called a different function. Nobody noticed while both called checkImage. The
     announcement takes a Drive link now and has its own rule, so the gap is worth closing in
     the same shape and for the same reason: a PRESENCE test, because an absence test passes on
     any file that never had the defect, including an empty one.

     Both halves are asserted. Checking and then storing body.img rather than the checked value
     is the specific way this can be got wrong - the check passes, the raw address is stored, and
     it renders as a broken image on every member's home page. */
  if (!/const imgChk = checkAnnouncementImage\\(body\\.img\\)/.test(srvContent) ||
      !/if \\(imgChk\\.err\\) return no\\(imgChk\\.err\\)/.test(srvContent)) {
    find('P1', 'imgcap', 'the announcement write no longer refuses a picture it cannot show');
  }
  if (/img: String\\(body\\.img/.test(srvContent)) {
    find('P1', 'imgcap', 'the announcement stores the raw pasted address rather than the normalised one',
      'a Drive share link stored as pasted is a web page, not a picture, and renders as nothing');
  }""",
    "THE SAME ASSERTION FOR ANNOUNCEMENTS, ADDED 25 August 2026")

# ============================================================ 5. calibrate the two new assertions
sub("gates/cal_roundtrip.mjs", "calibrate the refusal - the defect this build actually shipped once",
    """    expect: /an in-page text edit did not survive/ }
];""",
    """    expect: /an in-page text edit did not survive/ },

  /* CASE 6 IS A DEFECT THIS BUILD ACTUALLY SHIPPED, FOR ABOUT FORTY MINUTES.
     When the uploader came out and the link box went in, the submit handler still sent
     `annImg` - the value behind the PREVIEW, which checkAnnouncementImage sets to "" for a link
     it will not show. So a director could paste a link the form had already refused under the
     field, press Post, and get an announcement with the picture silently dropped. The screen
     said Posted. Nothing said otherwise.

     The new announcement-bad-link flow caught it on its first run, which is the only reason it
     is not in this commit. This case is that run, kept: it puts the old `img: annImg` back and
     requires the flow to say so. A gate that catches a defect once and cannot catch it again is
     an anecdote. */
  { name: 'a refused picture link posts anyway, with the picture silently dropped',
    break: s => s.replace(
      'html: sanitizeHTML(edr.innerHTML), img: annUrl.value.trim() })',
      'html: sanitizeHTML(edr.innerHTML), img: annImg })'),
    expect: /picture silently dropped/ },

  /* CASE 7 CALIBRATES THE SHAPE, NOT THE LENGTH. The old announcement-image flow asserted the
     stored value was longer than 100 characters, which a base64 photo either is or is not. A
     LINK breaks that test: an address stored exactly as pasted is a perfectly respectable
     length and renders nothing at all, because the address Drive's Share button gives you is a
     web page and not a picture. So the flow now compares against the exact normalised address,
     and this case proves that comparison is load-bearing by storing the raw one. */
  { name: 'the picture link is stored exactly as pasted, so it renders as a broken image',
    break: s => s.replace(
      'if (achk.err) return done({ ok: false, error: achk.err });   /* say so; never post the announcement minus its picture */\\n        var img = achk.img;',
      'if (achk.err) return done({ ok: false, error: achk.err });\\n        var img = String(p.img || "");'),
    expect: /normalisation did not run on the write path/ }
];""",
    "CASE 6 IS A DEFECT THIS BUILD ACTUALLY SHIPPED")

sub("gates/cal_roundtrip.mjs", "repoint case 5 - its anchor moved and it has been SKIPping",
    """  { name: 'the edit layer reports a successful save and stores nothing',
    break: s => s.replace(
      'put(s); return done({ ok: true, overrides: s.overrides });',
      'return done({ ok: true, overrides: s.overrides });'),
    expect: /an in-page text edit did not survive/ },""",
    """  /* REPOINTED 25 August 2026, not retired. The anchor was the one-line
       put(s); return done({ ok: true, overrides: s.overrides });
     and adminSaveOverrides has since been rebuilt: the persist is on its own line and the answer
     is assembled into `var res` over the eleven lines after it, so the literal no longer exists
     anywhere in app.js. The case has been reporting SKIP - which is the honest outcome and the
     reason it was found at all, rather than the silent MISSED that a bare .replace() would have
     produced. Same break, same assertion, at the line the write moved to. */
  { name: 'the edit layer reports a successful save and stores nothing',
    break: s => s.replace(
      '        put(s);\\n        var res = {\\n          ok: true, overrides: s.overrides,',
      '        /* calibration: the save is never persisted */\\n        var res = {\\n          ok: true, overrides: s.overrides,'),
    expect: /an in-page text edit did not survive/ },""",
    "REPOINTED 25 August 2026, not retired. The anchor was the one-line")

sub("gates/cal_roundtrip.mjs", "the header says how many cases there are",
    """   Run: node gates/cal_roundtrip.mjs     (expect 5/5). CAL_FROM / CAL_TO slice it — each""",
    """   Run: node gates/cal_roundtrip.mjs     (expect 7/7). CAL_FROM / CAL_TO slice it — each""",
    "(expect 7/7)")

# ============================================================ report
# EDITS COME BACK OUT IN THE ORDER THEY WENT IN, REVERSED. Two of these edits build on the
# text an earlier one produced - the case-5 anchor only carries its trailing comma once the
# case-6/7 edit has added the cases after it. Reverting in forward order takes that comma away
# first and then cannot find the anchor, which is exactly what happened on the first revert run:
# "REVERT anchor matched 0 times". An ordered edit list is undone from the end.
for _p in (reversed(PAIRS) if REVERT else PAIRS):
    _apply(*_p)

w = max(len(r) for r, _, _ in edits) if edits else 10
print()
for rel, label, state in edits:
    print(f"  {rel:<{w}}  {state:<14} {label}")
print()
if problems:
    print("PROBLEMS - nothing was written:")
    for p in problems:
        print("   " + p)
    sys.exit(1)
if not APPLY:
    verb = "would be reverted in" if REVERT else "would change across"
    tail = " --revert --apply" if REVERT else " --apply"
    print(f"  {len(pending)} file(s) {verb} {len(edits)} edits. Re-run with{tail}.")
    sys.exit(0)
for rel, text in pending.items():
    with open(os.path.join(ROOT, rel), "w", encoding="utf-8") as f:
        f.write(text)
print(f"  {len(pending)} file(s) written.")
