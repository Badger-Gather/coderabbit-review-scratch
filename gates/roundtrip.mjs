/* ROUNDTRIP GATE — every write persists and reappears.
   =============================================================================
   Perform the action the way a person performs it, RELOAD, and assert the result is still
   there and still rendered correctly. The reload is the whole point: a save that updates
   the screen and never reaches storage looks identical to one that worked, right up until
   the next morning.

   This is the gate that would have caught the announcement images between 45,000 and 60,000
   characters, which saved, reported success, and silently blanked. So the image flows here
   assert the STORED bytes came back, not that a success toast appeared.

   Everything is driven through the UI. `api()` lives inside the app's closure and is not on
   window, which is a good accident: there is no way to test the persistence layer here
   without going through the same controls a director uses, so a broken button fails the
   gate rather than hiding behind a green API call.

   COVERAGE IS DECLARED, NOT IMPLIED. Flows this gate cannot yet exercise are listed in
   NOT_COVERED with the reason and the phase that will make them testable, and printed on
   every run. A suite that quietly tests eight of ten things reads exactly like one that
   tests ten.

   Run:  node gates/roundtrip.mjs        Calibrated by gates/cal_roundtrip.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.                          */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, writeFileSync, unlinkSync } from 'fs';
import { chromium } from 'playwright';

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it: BSI_CHROMIUM wins, then the sandbox path if it is
   really there, otherwise `undefined` — which tells Playwright to use the browser it
   installed itself. Without this every gate throws on a machine that is not the sandbox. */
import { existsSync as __ex } from 'fs';
const CHROMIUM = process.env.BSI_CHROMIUM
  || (__ex('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);


const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');
const FIX = join(ROOT, 'gates', 'fixtures');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });
const RESULTS = [];

/* Flows that cannot be exercised yet. Each names why and what changes it. */
/* Declared, not implied — a suite that quietly tests eight of ten reads exactly like one that
   tests ten. Each line says WHY, and the why has to stay true: the link-registry line still
   said "does not exist yet — Phase 6" after Phase 6 shipped it, which turns a coverage gap into
   a false excuse for one. Corrected, along with the two flows Phase 7 added. */
const NOT_COVERED = [
  ['a pin', 'pinning does not exist yet — Phase 10 builds it server-side per person'],
  ['a link registry entry', 'the registry SHIPPED in Phase 6 — this is a real gap now, not a missing feature'],
  ['a quiz edit', 'the quiz editor does not exist yet — Phase 9'],
  ['a badge award', 'badges do not exist yet — Phase 13'],
  ['an area card', 'not covered anywhere today — verify_v8 drove it (added, saved, reloaded, the directorate scope proved there) until the repository cut of 18 August 2026 (b16c67a) deleted that file, and nothing has replaced it; not duplicated here'],
  /* 3 September 2026 — see the retired flow further down. */
  ['the training plan', 'the flat plan editor this drove (#plan-box, #plan-save) was replaced by the four-step Set Up A Training wizard on 24 August 2026; the write is driven against the real server by ops/p11_sixfeatures.mjs and ops/p8_traintile.mjs']
];

const TAG = 'RT' + Math.floor(Date.now() % 100000);   /* unique per run, so a stale row cannot pass a check */

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Switching tiers has to DROP THE SESSION first. The app restores a remembered session on
   load, so a second signIn() lands on Home with no sign-in form and times out looking for
   one — which reads as "the app is broken" when it is the opposite. Clear the session keys
   and keep the demo store, so the data written by the director's flows is still there when
   the member signs in. */
async function signIn(page, user, pass) {
  await page.goto('file://' + PREVIEW);
  await sleep(500);
  await page.evaluate(() => {
    Object.keys(localStorage).forEach(k => { if (k !== 'bsi_mock_v5') localStorage.removeItem(k); });
    Object.keys(sessionStorage).forEach(k => sessionStorage.removeItem(k));
  });
  await page.goto('file://' + PREVIEW);
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', user);
  await page.fill('#in-pass', pass);
  await page.click('#btn-signin');
  await page.waitForSelector('#view', { timeout: 15000 });
  await sleep(900);
  await dismissWalkthrough(page);
}
/* THE FIRST-RUN WALKTHROUGH IS A MODAL, AND signIn() IS WHAT MAKES IT OPEN.
   Clearing every localStorage key except the demo store takes the "walkthrough seen" mark
   with it, so afterSignInPaint() opens the tour on Home on EVERY run (app.js:13007). It is a
   real `dialog` opened with showModal(), which makes the whole page behind it INERT: a
   page.fill() types into nothing and leaves the field empty, so no validation runs, no
   preview appears, no error is written, and the flow reports THE SITE as broken.
   Measured 14 September 2026: the two announcement picture-link flows failed exactly this
   way — `ann-img-url` still read "" after page.fill() — and were reported as site defects
   that had been live since 5 September. They were this.
   The flow further down that closes the tour before driving Links said "it is already marked
   seen and closed when this flow starts, so this is a defence rather than a step". That
   sentence was wrong: nothing closed it, and it was the eleventh flow to run.
   Closed the way ops/suite_search.mjs and gates/render.mjs close it — press Skip — and
   asserted, because a tour that will not close makes every flow after it a measurement of an
   inert page. The site publishes `<body data-tour>` synchronously for exactly this question
   (app.js:16314), so that is what is asked rather than a class on the overlay. */
async function dismissWalkthrough(page) {
  if (!await page.$('#spot-ov:not(.hide)')) return true;
  await page.click('#spot-skip');
  await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 }).catch(() => {});
  const left = await page.evaluate(() => ({
    tour: document.body.getAttribute('data-tour'),
    modal: Array.from(document.querySelectorAll('dialog')).filter(d => d.open && d.matches(':modal')).map(d => d.id)
  }));
  if (left.tour || left.modal.length) {
    throw new Error('the first-run walkthrough did not close from its own Skip control — data-tour="'
      + left.tour + '", modal dialogs still open: ' + (left.modal.join(', ') || '(none)')
      + '. Everything below would have been measured through an inert page.');
  }
  return true;
}
async function go(page, hash, ms) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await sleep(ms || 1200);
}
/* Rule 14's pipeline puts a CROP DIALOG between picking a file and staging it. A gate that
   drops the file in and waits sees an empty preview and reports the upload as broken; the
   dialog is the feature. Confirm it the way a person does. */
async function confirmCrop(page) {
  await sleep(2200);
  const dlg = await page.$('.crop-ov');
  if (!dlg) return 'no crop dialog appeared after picking a file';
  const clicked = await page.evaluate(() => {
    /* 21 Aug 2026 — THE BUTTON WAS RENAMED, from "Use this photo" to "Use Photo", and this
       gate went on looking for the old words. Three flows failed on it — the announcement
       image, the oversized-image refusal and the profile photo — and all three reported the
       control as MISSING, which reads as a broken screen rather than a stale check.
       Matched on the words, deliberately, and NOT on `.btn-primary`: the primary button in
       this overlay sits beside Cancel, and matching the class would let the check pass by
       clicking whatever happens to be primary next time the dialog is rearranged. */
    const btn = Array.from(document.querySelectorAll('.crop-ov button'))
      .find(b => /use\s*(this\s*)?photo/i.test(b.innerText || ''));
    if (!btn) return false;
    btn.click(); return true;
  });
  if (!clicked) return 'the crop dialog has no button matching /use (this) photo/ — it reads: '
    + (await page.evaluate(() => Array.from(document.querySelectorAll('.crop-ov button'))
        .map(b => (b.innerText || '').trim()).join(' | ')));
  await sleep(2200);
  return true;
}

/* A reload is the assertion. Anything that only lives in a JS variable dies here. */
async function reloadTo(page, hash) {
  await page.reload();
  await page.waitForSelector('#view', { timeout: 15000 });
  await sleep(1200);
  await go(page, hash, 1400);
}

/* ---------------------------------------------------------------- the event editor
   REPOINTED 3 September 2026 (TEST-002). The flat form these two flows drove — `#ev-name`,
   `#ev-date`, `#ev-save`, mounted straight onto #/admin/events — was removed when the events
   page was lifted out of app.js into repo/assets/js/pages/events.js. app.js:21119 records why:
   `eventFormHtml()`/`wireEventForm()` were mounted TWICE, in the card and in the admin pane,
   sharing `id="ev-name"`, so only one could be open at a time. "Editing is a pop-up now."

   THE SUBJECT DID NOT GO ANYWHERE, so neither did these flows: a director still publishes an
   event from this pane and still edits one from its row, and the write is still the one thing
   worth reloading for. What changed is the door. The editor opens as `dialog#ev-dialog` on a
   seven-step wizard, and the wizard's own footer carries "Use The Full Form" — the flat screen
   with every field on it, which is what these two drive.

   THE FULL FORM RATHER THAN THE SEVEN STEPS, deliberately. It is one screen, it writes through
   the same commit() the wizard does, and it is addressed by its ROW LABELS ("Name", "Where",
   "Date") rather than by ids, which that screen does not give its fields. Driving the seven
   steps would mean this gate breaking every time a step is reordered — and a step being
   reordered is a legitimate change, not a defect, which is the test CHECKS.md sets for whether
   a check forbids a permitted state. */
async function evOpenFullForm(page) {
  const opened = await page.evaluate(() => {
    const foot = Array.from(document.querySelectorAll('#ev-dialog .ev-dlg-ft button'));
    const words = foot.map(b => (b.innerText || '').trim());
    /* ALREADY ON THE FULL FORM IS NOT A MISSING CONTROL. Admin › Events opens its editor with
       openWizard(null, { full: true }) — events.js:2965 — and events.js:1717 says why: that
       pane is the operator's screen, "a pop-up editor, one row per field", and the
       step-by-step is one press away on the ✨ in its bottom toolbar. So the dialog this
       helper meets from that pane carries the full form's OWN footer, "Back To The Guided
       Steps | Save", and no "Use The Full Form" button, because there is nothing left to
       open. Measured 14 September 2026: both event flows failed on the absent button and
       were reported as the site failing to publish and to edit an event.
       The Events page's own ＋ Add Event still opens the wizard (events.js:818), and a row's
       Edit still opens it pre-filled (events.js:3026), so both doors are still real and this
       accepts either one. */
    if (words.some(w => /back to the guided steps/i.test(w))) return true;
    const btn = foot.find(b => /use the full form/i.test(b.innerText || ''));
    if (!btn) return 'the event editor is on neither the wizard nor the full form — its footer reads: '
      + (words.join(' | ') || '(nothing)');
    btn.click(); return true;
  });
  if (opened !== true) return opened;
  await sleep(900);
  return true;
}
/* One row, found by the label a director reads, and the field inside it. A select is set by the
   OPTION TEXT for the same reason — the stored id is the code's, the words are the contract. */
async function evSetField(page, label, value) {
  return await page.evaluate(([lab, val]) => {
    const rows = Array.from(document.querySelectorAll('#ev-dialog .ev-dlg-bd .frow, #ev-dialog .ev-dlg-bd label'));
    const row = rows.find(r => ((r.querySelector('.k') || r).textContent || '').trim().toLowerCase() === lab.toLowerCase());
    if (!row) return 'the full form has no row labelled "' + lab + '"';
    const holder = row.closest('.frow') || row.parentElement || row;
    const el = holder.querySelector('input, select, textarea');
    if (!el) return 'the "' + lab + '" row carries no field';
    if (el.tagName === 'SELECT') {
      const opt = Array.from(el.options).find(o => (o.textContent || '').trim().toLowerCase() === String(val).toLowerCase());
      if (!opt) return 'the "' + lab + '" list has no option "' + val + '" — it offers '
        + Array.from(el.options).map(o => (o.textContent || '').trim()).join(' | ');
      el.value = opt.value;
    } else { el.value = val; }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, [label, value]);
}
async function evSaveForm(page) {
  const clicked = await page.evaluate(() => {
    const foot = Array.from(document.querySelectorAll('#ev-dialog .ev-dlg-ft button'));
    const btn = foot.find(b => /^save$/i.test((b.innerText || '').trim()));
    if (!btn) return 'the full form has no Save control — its footer reads: '
      + (foot.map(b => (b.innerText || '').trim()).join(' | ') || '(nothing)');
    btn.click(); return true;
  });
  if (clicked !== true) return clicked;
  await sleep(1800);
  const err = await page.evaluate(() => ((document.querySelector('#ev-dialog .msg-error') || {}).innerText || '').trim());
  return err ? 'the form refused the save: ' + err.slice(0, 120) : true;
}
/* TEN DAYS OUT, COMPUTED, NEVER A LITERAL DATE. This was '2026-11-14' and it published fine —
   and then failed on the member-facing half, because #/events shows a window and November is
   outside it. A fixed date in a persistence check has a shelf life; the assertion is that the
   write survives a reload, not that a particular Saturday does. */
const SOON = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);

/* ------------------------------------------------------- the member-facing resources page
   REPOINTED 3 September 2026 (TEST-002). Both resource flows reloaded to `#/module/resources`
   and searched `#res-q`, reading `#res-list`. Phase 8 replaced that module with the finder at
   `#/resources`; the old address still forwards, so the reload landed on a page that answered
   and simply carried neither element, and both flows reported "the resources page did not
   render its search" — which reads as the finder being broken rather than as this list being
   out of date. `#find-q` and `#find-list` are what it draws now. Reloads first: the reload IS
   the assertion, and searching before it would only prove the tab still holds its own state. */
async function finderCarries(page, query, want) {
  await reloadTo(page, '#/resources');
  const html = await page.evaluate(q => {
    const box = document.getElementById('find-q');
    if (!box) return { err: 'the finder at #/resources drew no search box (#find-q)' };
    box.value = q;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    return new Promise(res => setTimeout(() => {
      const list = document.getElementById('find-list');
      res(list ? { html: list.innerHTML } : { err: 'the finder drew a search box and no list (#find-list)' });
    }, 700));
  }, query);
  if (html.err) return html.err;
  return html.html.includes(want);
}

const browser = await chromium.launch({ executablePath: CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

async function flow(id, name, fn) {
  try {
    const r = await fn();
    RESULTS.push({ id, name, ok: r === true, detail: r === true ? '' : String(r) });
    if (r !== true) find('P0', 'roundtrip', name + ' did not survive a reload', String(r).slice(0, 170));
  } catch (e) {
    RESULTS.push({ id, name, ok: false, detail: 'threw: ' + String(e).split('\n')[0] });
    find('P0', 'roundtrip', name + ' threw while being exercised', String(e).split('\n')[0].slice(0, 170));
  }
}

try {
  /* ============================ DIRECTOR TIER ============================ */
  await signIn(page, 'director@wisc.edu', '654321');

  await flow('event-publish', 'publishing an event', async () => {
    await go(page, '#/admin/events', 1700);
    const added = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#view button')).find(b => /add event/i.test(b.innerText || ''));
      if (!btn) return 'there is no Add Event control on #/admin/events';
      btn.click(); return true;
    });
    if (added !== true) return added;
    await sleep(1100);
    const form = await evOpenFullForm(page);
    if (form !== true) return form;
    /* The type is set explicitly rather than left on the list's first option: the select shows
       one but the draft holds none until something changes it, and the save answers "Choose an
       event type" — which is the form validating, not the write failing. */
    for (const [label, value] of [['Event type', 'Workshop'], ['Name', 'Roundtrip event ' + TAG],
                                  ['Where', 'Red Gym ' + TAG], ['Date', SOON],
                                  ['Starts', '17:00'], ['Ends', '18:30'],
                                  /* "No Sign Up" rather than a link: the sign-up half is the
                                     signup flow's subject, and a link box left empty under
                                     "Sign Up Required" is refused by the form's own rule. */
                                  ['Sign-ups', 'No Sign Up']]) {
      const r = await evSetField(page, label, value);
      if (r !== true) return r;
    }
    const saved = await evSaveForm(page);
    if (saved !== true) return saved;
    await reloadTo(page, '#/events');
    const seen = await page.evaluate(t => (document.getElementById('view').innerText || '').includes(t), 'Roundtrip event ' + TAG);
    return seen || 'the event is not on #/events after a reload';
  });

  await flow('event-edit', 'editing a published event', async () => {
    await go(page, '#/admin/events', 1600);
    const clicked = await page.evaluate(t => {
      /* 21 Aug 2026 — `#ev-admin-list` no longer exists and the row class is `ev-evrow`, not
         `ev-row`. Measured on the current pane: rows carrying their ownership colour
         (`own-craft`) and `is-past`, with an Edit button and a `⋯` menu inside.
         3 Sep 2026 — and Edit opens the same seven-step wizard Add Event opens, pre-filled, so
         the flow takes the same "Use The Full Form" escape the publish flow above does. */
      const rows = Array.from(document.querySelectorAll('#view .ev-evrow, #ev-admin-list tr, #ev-admin-list li'));
      const row = rows.find(r => (r.innerText || '').includes(t));
      if (!row) return 'no admin row for the event (' + rows.length + ' rows on the pane)';
      const btn = Array.from(row.querySelectorAll('button, a')).find(b => /edit/i.test(b.innerText || ''));
      if (!btn) return 'no Edit control on the row';
      btn.click(); return true;
    }, 'Roundtrip event ' + TAG);
    if (clicked !== true) return clicked;
    await sleep(1200);
    const form = await evOpenFullForm(page);
    if (form !== true) return form;
    const renamed = await evSetField(page, 'Name', 'Roundtrip edited ' + TAG);
    if (renamed !== true) return renamed;
    const saved = await evSaveForm(page);
    if (saved !== true) return saved;
    await reloadTo(page, '#/events');
    const t = await page.evaluate(() => document.getElementById('view').innerText || '');
    if (!t.includes('Roundtrip edited ' + TAG)) return 'the edited name is absent after a reload';
    if (t.includes('Roundtrip event ' + TAG)) return 'the edit created a second event instead of changing one';
    return true;
  });

  /* REWRITTEN 25 August 2026 - the announcement picture is a Drive LINK now, not an upload.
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
    await page.click('#ann-add');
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
    if (staged !== true) return staged;
    await page.evaluate(() => document.getElementById('f-ann').requestSubmit
      ? document.getElementById('f-ann').requestSubmit()
      : document.getElementById('f-ann').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await sleep(1800);
    await reloadTo(page, '#/admin/announce');
    const listed = await page.evaluate(t => (document.getElementById('view').innerText || '').includes(t), 'Roundtrip notice ' + TAG);
    if (!listed) return 'the announcement is not listed after a reload';
    /* the bug this gate exists for: the row survives and the PICTURE is silently blank.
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
    await page.click('#ann-add');
    if (!await page.$('#ann-img-url')) return 'no picture-link box on the announcement form';
    await page.fill('#ann-title', 'Roundtrip bad link ' + TAG);
    await page.fill('#ann-img-url', 'https://example.com/not-a-drive-picture.jpg');
    await page.evaluate(() => document.getElementById('ann-img-url').dispatchEvent(new Event('blur')));
    await sleep(600);
    const said = await page.evaluate(() => {
      const p = document.getElementById('ann-img-prev');
      /* `ann-img-err`, NOT `ann-img-hint`. The two helper sentences that stood under this
         field moved BELOW the form on his ruling of 13 September 2026, and what stayed is an
         empty ERROR slot with a new id — app.js:33152 and intranet.css:2362 both record the
         change. This gate went on reading the old id, found nothing, and reported the site as
         saying nothing at all about a link it had in fact refused. */
      const h = document.getElementById('ann-img-err');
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
  });

  /* REPOINTED 25 August 2026, NOT RETIRED. This drove the announcement form, which no longer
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
    await page.setInputFiles('#photo-in', huge);
    const cropped = await confirmCrop(page);
    /* a refusal BEFORE the crop dialog is a legitimate outcome, so long as it says something */
    await sleep(2500);
    const state = await page.evaluate(() => {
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
    if (state.len > 0 && state.len <= 24000) return true;
    if (state.len === 0 && state.toast) return true;
    if (state.len === 0 && !state.toast) return 'the image vanished with no message — silent refusal';
    return 'the staged image is ' + state.len + ' chars, over this form\'s 24,000 budget, with no refusal';
  });

  await flow('contacts-edit', 'editing a contact row', async () => {
    await go(page, '#/admin/contacts', 1600);
    if (!await page.$('#ct-save')) return 'the contacts editor is not on #/admin/contacts';
    /* Contact fields are built only after the row's Edit action opens its focused popup. */
    await page.evaluate(() => { const b = document.querySelector('#ct-rows [data-ct-edit]'); if (b) b.click(); });
    await sleep(600);
    /* NAMED BY CLASS, 3 September 2026 (TEST-002). `#ct-rows input[type="text"]` was the row's
       Need box by accident of ordering; `.ct-need` is what the pane calls it, and the pane has
       four text boxes per row that a reorder would have silently swapped between. */
    const set = await page.evaluate(t => {
      const inp = document.querySelector('.ct-editor-dlg[open] .ct-need');
      if (!inp) return 'no .ct-need field in #ct-rows';
      inp.value = 'Roundtrip need ' + t;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, TAG);
    if (set !== true) return set;
    /* Done keeps the row's answers for the list-level Save; closing the popup is not a save. */
    await page.click('.ct-editor-dlg[open] .dlg-foot .btn-primary');
    await page.evaluate(() => document.getElementById('ct-save').click());
    await sleep(1800);
    /* READ THE PANE'S OWN ANSWER FIRST. This flow used to report "the edited value did not come
       back", which sends the next person to the persistence layer — and the persistence layer is
       not where this fails. #ct-save validates before it writes and refuses the WHOLE pane when
       any row is incomplete, so a refusal here means nothing was ever sent. Measured 3 September
       2026 with nothing edited at all: "Unable to Save. Complete the description and
       identification fields for 1 rows, then try again." */
    const refusal = await page.evaluate(() => ((document.getElementById('ct-msg') || {}).textContent || '').trim());
    if (/unable to save/i.test(refusal)) {
      const which = await page.evaluate(() => Array.from(document.querySelectorAll('.ct-editor-dlg[open] .ct-need'))
        .map((i, n) => (i.value.trim() ? null : 'row ' + n)).filter(Boolean).join(', '));
      return 'the pane refused the save before writing anything: "' + refusal.slice(0, 110) + '"'
        + (which ? ' — ' + which + ' has an empty Need' : '');
    }
    await reloadTo(page, '#/admin/contacts');
    /* Reload removes popup fields, so open the same first row before the stored read-back. */
    await page.evaluate(() => { const b = document.querySelector('#ct-rows [data-ct-edit]'); if (b) b.click(); });
    await sleep(600);
    const back = await page.evaluate(t =>
      Array.from(document.querySelectorAll('.ct-editor-dlg[open] .ct-need')).some(i => i.value.includes(t)), TAG);
    await page.click('.ct-editor-dlg[open] .dlg-foot .btn-primary');
    return back === true ? true : 'the edited value did not come back';
  });

  /* Phase 8. Two writes, not one: the pane's own editor and the CSV import share a validator
     and a store, and either could persist while the other quietly did not. The import half
     also proves the thing that matters most about a preview — that applying it writes what
     the preview said it would. */
  /* CLASS-C C1, 12 November 2026: the list editor moved to its own address, #/admin/resources/list —
     #/admin/resources is the pane's entry page of doors now. Both resource flows go to the list. */
  await flow('resource-edit', 'editing one resource in the pane', async () => {
    await go(page, '#/admin/resources/list', 1700);
    if (!await page.$('#rsx-save')) return 'the resources editor is not on #/admin/resources/list';
    /* The pane pages at 25 rows, so a resource at index 47 is not on screen until you
       narrow. Searching first is what a director actually does, and it is what makes the
       row exist at all.
       THE ROW'S ID IS TAKEN FROM THE SEARCH, NOT TYPED, 3 September 2026 (TEST-002). The
       anchor was `[data-rsx="recwell"]` and the resource's id is `recwell-student-gym-
       membership` — a rename in the resource file, not a change to this pane, and the flow
       reported "the resource row has no editable field after opening", which names the wrong
       thing. Whatever the search turns up is what gets edited. */
    const rid = await page.evaluate(() => {
      const q = document.getElementById('rsx-q');
      q.value = 'recwell';
      q.dispatchEvent(new Event('input', { bubbles: true }));
      return new Promise(res => setTimeout(() => {
        const r = document.querySelector('[data-rsx]');
        res(r ? r.getAttribute('data-rsx') : null);
      }, 600));
    });
    if (!rid) return 'searching the pane for "recwell" turned up no row to edit';
    /* The summary list builds only the requested record's full editor. Keep the same
       real id through the dialog and the explicit whole-library save below. */
    await page.locator('[data-rsxedit="' + rid + '"]').click();
    await page.locator('dialog.adm-collection-dialog[open] [data-rsx="' + rid + '"]').waitFor();
    /* `what`, NOT `where`, 3 September 2026 (TEST-002), and the reason is the member-facing
       half rather than the pane. The pane still has a free-text `where` box and the write still
       persists — measured: the mock store came back holding `Roundtrip place …` on the row. The
       FINDER does not draw it. findCardHTML() (app.js:22090) builds its "where" chip from
       `it.campus`, a category, so a free-text location has had no member-facing surface since
       Phase 8 and asserting on one was asserting on a screen that no longer exists. `what` is
       the blurb the card prints, which is what makes the round trip visible to a member. */
    const set = await page.evaluate(([id, t]) => {
      const inp = document.querySelector('dialog.adm-collection-dialog[open] [data-rsx="' + id + '"] [data-f="what"]');
      if (!inp) return 'the resource row ' + id + ' has no editable blurb field after opening';
      inp.value = 'Roundtrip blurb pane ' + t;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, [rid, TAG]);
    if (set !== true) return set;
    await page.locator('dialog.adm-collection-dialog[open]').getByRole('button', { name: 'Done', exact: true }).click();
    await page.locator('dialog.adm-collection-dialog').waitFor({ state: 'detached' });
    await page.evaluate(() => document.getElementById('rsx-save').click());
    await sleep(1600);
    const back = await finderCarries(page, 'recwell', 'Roundtrip blurb pane ' + TAG);
    if (typeof back !== 'boolean') return back;
    return back || 'the edit did not reach the member-facing page after a reload';
  });

  await flow('resource-import', 'applying a CSV import', async () => {
    await go(page, '#/admin/resources/list', 1700);
    if (!await page.$('#rsx-file')) return 'the CSV control is not on #/admin/resources/list';
    await page.locator('#rsx-csv-tool > summary').click();
    const live = await page.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('bsi_mock_v5') || '{}');
      return st.resources || null;
    });
    if (!live || !live.items) return 'no saved resource list to round-trip — the pane never wrote one';
    const COLS = ['id', 'name', 'url', 'hours', 'what', 'where', 'phone', 'needs', 'criteria', 'urgent', 'ours'];
    const cell = v => { const x = String(v == null ? '' : v); return /[",\n\r]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const items = JSON.parse(JSON.stringify(live.items));
    const target = items.find(i => i.id === 'the-open-seat') || items[0];
    target.what = 'Roundtrip blurb ' + TAG;
    const csv = [COLS.join(',')].concat(items.map(it => COLS.map(c =>
      (c === 'needs' || c === 'criteria') ? cell((it[c] || []).join(';')) :
      (c === 'urgent' || c === 'ours') ? (it[c] ? 'yes' : '') : cell(it[c])).join(','))).join('\n');
    const file = join(ROOT, 'gates', '_rt_res.csv');
    writeFileSync(file, csv);
    await page.setInputFiles('#rsx-file', file);
    await sleep(1100);
    const previewed = await page.evaluate(() =>
      ((document.getElementById('rsx-preview') || {}).innerText || ''));
    if (!/1 changed/.test(previewed)) { try { unlinkSync(file); } catch (e) {} return 'the preview did not name the one row that changed: ' + previewed.replace(/\n/g, ' ').slice(0, 90); }
    await page.evaluate(() => { const b = document.getElementById('rsx-apply'); if (b) b.click(); });
    await sleep(1400);
    try { unlinkSync(file); } catch (e) {}
    const back = await finderCarries(page, 'open seat', 'Roundtrip blurb ' + TAG);
    if (typeof back !== 'boolean') return back;
    return back || 'the applied import did not survive a reload';
  });

  /* RETIRED IN PLACE 3 September 2026 (TEST-002) — `saving the training plan`.
     It drove `#plan-box`, four collapsed disclosures of MM-DD due-date text boxes, and
     `#plan-save`. None of them exists: the Training pane was rebuilt around the four-step
     "Set Up A Training" wizard on BSI.components.wizard() (app.js, 24 August 2026), and the
     pane now draws `#trn-plan`, `#trn-add`, `#trn-assign` and `#trn-spark` with the due date
     inside the wizard's own step. The flow reported "no due-date field on the training plan",
     which reads as a broken screen and is a stale fixture.
     NOT REPOINTED AT THE WIZARD, and that is a decision rather than an omission: a fixture that
     walks four dialog steps is the fixture that goes stale next, and the write it guards is not
     uncovered — `adminSaveTrainingPlan` is driven against the real server by
     ops/p11_sixfeatures.mjs and ops/p8_traintile.mjs, and a member's own progress by
     ops/p12_localfirst.mjs. Listed in NOT_COVERED above so the gap is declared rather than
     implied, which is the rule this file opens with. */

  /* MOVED OUT OF THE MEMBER TIER 3 September 2026 (TEST-002), and driven as the director
     instead. The flow reported "no self-tick requirement is available to mark", which reads as
     the control being broken. Measured on the current demo store: demo@wisc.edu is assigned two
     requirements and BOTH are module-backed, so both draw `.item-check.locked` with no
     `data-reqkey` — a member who has nothing to self-report is not a defect, it is what that
     account's assignment says. director@wisc.edu is assigned all three shapes, including the
     self-reported one this flow exists to persist, which is why gates/rules.mjs signs in as the
     director for the same reason (rules.mjs:118).
     The MEMBER's own tile is not left uncovered: ops/p8_traintile.mjs drives it against the
     real server, including a completion the server is supposed to refuse. */
  await flow('completion', 'marking a requirement done', async () => {
    await go(page, '#/module/training', 1600);
    const clicked = await page.evaluate(() => {
      const b = document.querySelector('.item-check[data-reqkey][aria-pressed="false"]');
      if (!b) return 'no self-tick requirement is available to mark';
      const id = b.getAttribute('data-reqkey');
      b.click();
      return id;
    });
    if (typeof clicked !== 'string' || clicked.startsWith('no ')) return clicked;
    await sleep(1500);
    await reloadTo(page, '#/module/training');
    const state = await page.evaluate(id => {
      const b = document.querySelector('.item-check[data-reqkey="' + id + '"]');
      if (!b) return 'the requirement row is gone after a reload';
      return b.getAttribute('aria-pressed') === 'true' ? true : 'aria-pressed came back "' + b.getAttribute('aria-pressed') + '"';
    }, clicked);
    return state;
  });

  await flow('text-edit', 'an in-page text edit', async () => {
    await go(page, '#/home', 1500);
    /* The app sets EDIT_CONFIG.ownButton = true, so editor.js's own .el-editbtn is never
       rendered — the host owns the control and it is #btn-edit (.edit-fab), shown only to a
       super admin. Looking for .el-editbtn reported "the edit layer is not reachable" on a
       build where it was reachable the whole time, from a control four lines away. */
    const hasBtn = await page.evaluate(() => {
      const b = document.getElementById('btn-edit');
      return b ? !b.classList.contains('hide') : false;
    });
    if (!hasBtn) return '#btn-edit is absent or hidden on #/home — the edit layer is not reachable for this tier';
    await page.evaluate(() => document.getElementById('btn-edit').click());
    await sleep(1400);
    const key = await page.evaluate(t => {
      const el = document.querySelector('#view [data-edit]');
      if (!el) return 'nothing stamped with data-edit on #/home';
      el.focus();
      el.textContent = 'Roundtrip copy ' + t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
      return el.getAttribute('data-edit');
    }, TAG);
    if (typeof key !== 'string' || key.startsWith('nothing ')) return key;
    const saved = await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('.el-ui button, .el-bar button, .el-ui [role="button"]'))
        .find(b => /^(save|publish|done)/i.test((b.innerText || '').trim()));
      if (!btn) return 'no Save control in the editor bar — found: ' +
        Array.from(document.querySelectorAll('.el-ui button')).map(b => (b.innerText || '').trim()).filter(Boolean).slice(0, 8).join('/');
      btn.click(); return true;
    });
    if (saved !== true) return saved;
    await sleep(1800);
    await reloadTo(page, '#/home');
    const back = await page.evaluate(k => {
      const el = document.querySelector('#view [data-edit="' + CSS.escape(k) + '"]');
      return el ? (el.textContent || '') : '__gone__';
    }, key);
    if (back === '__gone__') return 'the stamped element is gone after a reload';
    return back.includes(TAG) ? true : 'the edit did not survive — came back as "' + back.slice(0, 60) + '"';
  });


  /* A CLICK INTO THE CHOSEN LABEL KEEPS ITS CARET, 14 September 2026, from the fourth review of the
     view-switch fix. In edit mode an option's words are a field, and Links moves focus to the chosen
     option when it is pressed again. Done unconditionally, that took the caret out of the words a
     super admin had just clicked into, so the next arrow key switched the view and saved a
     preference instead of moving the caret. A real mouse click, because a synthetic one moves no
     focus. The member signing in next drops edit mode with the session. */
  await flow('continuity-label-edit', 'in edit mode the chosen Links label takes a click and an arrow key as text', async () => {
    /* The walkthrough opens itself after a first sign-in as a modal <dialog>, and a real click lands
       on it rather than on the page — a probe that signed in and went straight to Links did exactly
       that. In this run it is already marked seen and closed when this flow starts, so this is a
       defence rather than a step. Closed the way ops/suite_search.mjs closes it, and before going to
       Links, because closing it puts the person back on the page where it started. */
    if (await page.$('#spot-ov:not(.hide)')) {
      await page.click('#spot-skip');
      await page.waitForSelector('#spot-ov.hide', { state: 'attached', timeout: 5000 }).catch(() => {});
    }
    if (await page.$('#spot-ov:not(.hide)')) return 'the walkthrough did not close from its own Skip control, so nothing behind it can be clicked';
    await go(page, '#/module/links', 2000);
    const hasBtn = await page.evaluate(() => {
      const b = document.getElementById('btn-edit');
      return b ? !b.classList.contains('hide') : false;
    });
    if (!hasBtn) return '#btn-edit is absent or hidden on #/module/links — the edit layer is not reachable for this tier';
    await page.evaluate(() => document.getElementById('btn-edit').click());
    const CHOSEN = '.page-ctl-side [role="radio"][aria-checked="true"]';
    const LABEL = CHOSEN + ' [data-edit][contenteditable="true"]';
    const armed = await page.waitForSelector(LABEL, { timeout: 5000 }).then(() => true, () => false);
    if (!armed) return 'edit mode did not make the chosen Links label editable — nothing matches ' + LABEL;
    const before = await page.evaluate(sel => { const r = document.querySelector(sel); return r && r.getAttribute('data-lview'); }, CHOSEN);
    /* A computer holding an unsaved draft is offered it on entering edit mode, in the edit layer's
       own overlay, and the text-edit flow above leaves one behind in this run; that overlay is what
       the first two runs of this flow timed out on. Answered as a person would: those words were
       saved there, so the parked copy is thrown away. Anything else in that overlay is reported, not
       clicked through. */
    const draft = await page.evaluate(() => {
      const ov = document.querySelector('.el-overlay');
      if (!ov) return 'none';
      if (!/Unsaved changes from earlier/.test(ov.textContent || '')) return 'other: ' + (ov.textContent || '').trim().slice(0, 80);
      const b = [...ov.querySelectorAll('button')].find(x => /throw them away/i.test(x.textContent || ''));
      if (!b) return 'no Throw Them Away control';
      b.click(); return 'thrown';
    });
    if (draft !== 'none' && draft !== 'thrown') return 'the edit-layer overlay open over Links is not the draft offer — ' + draft;
    const cover = await page.evaluate(() => { const d = document.querySelector('dialog[open], .el-overlay'); return d ? (d.id || d.className) : ''; });
    if (cover) return 'a dialog (' + cover + ') is open over Links in edit mode, so the label cannot be clicked';
    /* A refused click names what refused it: Playwright's call log carries the reason, and the first
       line of its error says only that the wait ran out. */
    const ansi = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g');
    const clicked = await page.click(LABEL, { timeout: 5000 }).then(() => true, e => {
      const why = String(e.message || e).split('\n').map(l => l.replace(ansi, '').trim())
        .filter(l => /intercepts pointer events|not visible|not stable|not enabled|detached|outside of the viewport/.test(l));
      return 'the chosen Links label in edit mode could not be clicked — ' + (why.length ? why[why.length - 1].slice(0, 200) : String(e.message || e).split('\n')[0]);
    });
    if (clicked !== true) return clicked;
    const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    await frames();
    const f1 = await page.evaluate(sel => {
      const a = document.activeElement, l = document.querySelector(sel);
      return { onLabel: !!l && a === l,
               what: a ? a.tagName.toLowerCase() + (a.getAttribute('data-lview') ? '[data-lview=' + a.getAttribute('data-lview') + ']' : '') + (a.isContentEditable ? '[contenteditable]' : '') : 'nothing' };
    }, LABEL);
    if (!f1.onLabel) return 'clicking into the chosen Links label in edit mode left focus on ' + f1.what + ', not in the label';
    await page.keyboard.press('ArrowRight');
    await frames();
    const after = await page.evaluate(sel => { const r = document.querySelector(sel); return r && r.getAttribute('data-lview'); }, CHOSEN);
    if (after !== before) return 'ArrowRight in the chosen Links label switched the view from ' + before + ' to ' + after + ' — in edit mode the label is text';
    return true;
  });

  /* ============================== MEMBER TIER ============================== */
  await signIn(page, 'demo@wisc.edu', '123456');

  await flow('profile-photo', 'uploading a profile photo', async () => {
    await go(page, '#/account', 1600);
    if (!await page.$('#photo-in')) return 'no photo input on #/account';
    const small = join(FIX, 'test-upload.jpg');
    await page.setInputFiles('#photo-in', small);
    const cropped = await confirmCrop(page);
    if (cropped !== true) return cropped;
    await sleep(1500);
    await reloadTo(page, '#/account');
    const src = await page.evaluate(() => {
      const img = document.querySelector('#view img.avatar, #view .acct-photo img, #view .avatar img, #view img[alt*="photo" i]');
      return img ? (img.src || '').slice(0, 24) : '__none__';
    });
    if (src === '__none__') return 'no profile image element after a reload';
    return src.startsWith('data:image') ? true : 'the photo came back as "' + src + '" rather than stored data';
  });

  await flow('password-change', 'changing a password and signing in with it', async () => {
    await go(page, '#/account', 1500);
    const filled = await page.evaluate(() => {
      const pw = Array.from(document.querySelectorAll('#view input[type="password"]'));
      if (pw.length < 2) return 'the change-password form needs at least two password fields, found ' + pw.length;
      pw[0].value = '123456';
      for (let i = 1; i < pw.length; i++) pw[i].value = 'rt-pass-9931';
      pw.forEach(p => p.dispatchEvent(new Event('input', { bubbles: true })));
      const btn = Array.from(document.querySelectorAll('#view button')).find(b => /change|update|save/i.test(b.innerText || ''));
      if (!btn) return 'no submit control on the change-password form';
      btn.click(); return true;
    });
    if (filled !== true) return filled;
    await sleep(1800);
    await signIn(page, 'demo@wisc.edu', 'rt-pass-9931');
    const inNow = await page.evaluate(() => !document.getElementById('in-user'));
    return inNow ? true : 'the new password did not sign in after the change';
  });

  /* ====================== CONTINUITY ======================================================
     Added 14 September 2026 with the continuity work. A ROUND TRIP IS NOT ONLY A RELOAD.
     The defect this batch fixed never lost anything to storage: it lost it to a repaint, one
     control away, with the page never leaving the tab. "Type a search, press the button
     beside it, look at the box" is the same question this gate already asks about a save —
     did the thing I did survive the next thing I did — so it belongs here rather than in a
     fifth gate. Each flow asserts the ADDRESS and the SCREEN agree, because on two of these
     pages they disagreed and that is what made one URL render two pages. */

  await flow('continuity-weekly-month', 'Weekly Meetings survives the switch to Month and back', async () => {
    /* CALIBRATED AT THE CONNECT PASS MERGE, 15 November 2026: the Filter dialog and its
       layer/scope chips were removed with the filter chips site-wide. Weekly Meetings is a
       chip on the list bar itself now, and a month draws the scope its address names — so
       what survives the switch is read off the bar chip and the address, not a dialog. */
    await go(page, '#/events/weekly', 1800);
    const start = await page.evaluate(() => {
      const chip = document.querySelector("[data-ev-scope='weekly']");
      if (!chip) return 'the list bar drew no Weekly Meetings chip';
      return chip.getAttribute('aria-pressed');
    });
    if (start !== 'true') return 'the Weekly Meetings chip stood unpressed on its own list';
    const r = await page.evaluate(() => {
      const b = document.querySelector("[data-ev-view='month']");
      if (!b) return 'the Events toolbar drew no Month control';
      b.click(); return true;
    });
    if (r !== true) return r;
    await sleep(1600);
    const mid = await page.evaluate(() => {
      const focus = document.activeElement && document.activeElement.getAttribute('data-ev-view');
      return { hash: location.hash, focus };
    });
    if (mid.hash !== '#/events/weekly/month') return 'pressing Month left the address at ' + mid.hash + ', not #/events/weekly/month';
    if (mid.focus !== 'month') return 'focus moved off the Month control to ' + mid.focus + ' — an in-place change must not move focus';
    const back = await page.evaluate(() => {
      const b = document.querySelector("[data-ev-view='list']"); if (!b) return 'no List control';
      b.click(); return true;
    });
    if (back !== true) return back;
    await sleep(1600);
    const end = await page.evaluate(() => {
      const chip = document.querySelector("[data-ev-scope='weekly']");
      return { hash: location.hash, weekly: !!(chip && chip.getAttribute('aria-pressed') === 'true') };
    });
    if (end.hash !== '#/events/weekly') return 'pressing List landed on ' + end.hash + ', not back at #/events/weekly';
    if (!end.weekly) return 'the Weekly Meetings chip came back unpressed';
    return true;
  });

  await flow('continuity-month-subview', 'Calendar and Agenda change the layout and nothing else', async () => {
    /* CALIBRATED AT THE CONNECT PASS MERGE, 15 November 2026: the layer chips the old flow
       read in the Filter dialog are gone — a month draws the scope its address names. What
       the subview switch must still prove is that it changes the layout and nothing else:
       the address stands, and the pressed layout button is the one that was pressed. */
    await go(page, '#/events/both/month', 1900);
    const read = () => page.evaluate(() => {
      const seg = [...document.querySelectorAll('.ev-layers .ev-seg button')];
      const on = seg.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => (b.innerText || '').trim().toLowerCase());
      return { hash: location.hash, on: on.join(',') };
    });
    const before = await read();
    if (!before.on) return 'the month drew no pressed layout control';
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.ev-layers .ev-seg button')].find(x => x.getAttribute('aria-pressed') !== 'true');
      if (!b) return 'the month drew no second layout control';
      const name = (b.innerText || '').trim().toLowerCase();
      b.click(); return name;
    });
    if (typeof clicked !== 'string') return clicked;
    await sleep(1200);
    const after = await read();
    if (after.hash !== before.hash) return 'switching the month layout changed the address to ' + after.hash;
    if (after.on !== clicked) return 'switching the month layout left it on "' + after.on + '", not "' + clicked + '"';
    return true;
  });

  await flow('continuity-finder-map', 'a Resources search survives the Map switch', async () => {
    await go(page, '#/resources', 2000);
    const typed = await page.evaluate(() => {
      const box = document.getElementById('find-q'); if (!box) return 'no #find-q';
      box.value = 'badger'; box.dispatchEvent(new Event('input', { bubbles: true }));
      return new Promise(r => setTimeout(() => r(true), 900));
    });
    if (typed !== true) return typed;
    const before = await page.evaluate(() => ({ hash: location.hash, q: document.getElementById('find-q').value }));
    if (!/\/s\/badger/.test(before.hash)) return 'typing did not reach the address — it reads ' + before.hash;
    const sw = await page.evaluate(() => {
      const b = document.querySelector('.rf-views [data-view="map"]'); if (!b) return 'no Map control'; b.click(); return true;
    });
    if (sw !== true) return sw;
    await sleep(1800);
    const after = await page.evaluate(() => ({
      hash: location.hash, q: (document.getElementById('find-q') || {}).value
    }));
    if (after.q !== 'badger') return 'the Map switch emptied the search box (it reads "' + after.q + '") while the address still said ' + after.hash;
    if (after.hash !== before.hash) return 'the Map switch changed the address from ' + before.hash + ' to ' + after.hash;
    return true;
  });

  await flow('continuity-links-view', 'a Links search survives Board and List, both ways', async () => {
    await go(page, '#/module/links', 2000);
    const typed = await page.evaluate(() => {
      const box = document.getElementById('lk-q'); if (!box) return 'no #lk-q';
      box.value = 'budget'; box.dispatchEvent(new Event('input', { bubbles: true }));
      return new Promise(r => setTimeout(() => r(true), 700));
    });
    if (typed !== true) return typed;
    for (const want of ['list', 'board']) {
      const sw = await page.evaluate(v => {
        const b = document.querySelector('[data-lview="' + v + '"]'); if (!b) return 'no ' + v + ' control'; b.click(); return true;
      }, want);
      if (sw !== true) return sw;
      await sleep(1200);
      const box = await page.evaluate(() => (document.getElementById('lk-q') || {}).value);
      if (box !== 'budget') return 'switching to ' + want + ' emptied the search box (it reads "' + box + '")';
    }
    return true;
  });

  /* THE CONTROL THAT IS ALREADY SELECTED. Added 14 September 2026, after the review of this batch
     found that pressing it rebuilt the Events page into a node nothing ever put on screen — so
     every in-place control after it (the month arrows, Today, Not Interested, a director's Save)
     painted into that node and the visible page stopped answering until something navigated.
     Every flow above presses a control that CHANGES something, which is exactly why none of them
     could see it. This one presses the active control, then an in-place one, and asserts the
     VISIBLE page moved. Nothing waits between the two presses: the defect detaches the page at
     once, so nothing arriving later can move the visible label on its behalf. */
  await flow('continuity-active-control', 'the Events page keeps working after pressing the view that is already selected', async () => {
    await go(page, '#/events/month', 1900);
    const before = await page.evaluate(() => {
      const now = document.querySelector('.ev-mnav .now');
      const b = document.querySelector("[data-ev-view='month']");
      if (!now) return { err: 'the month drew no month label' };
      if (!b) return { err: 'the Events toolbar drew no Month control' };
      const label = now.textContent;
      b.click();
      return { label };
    });
    if (before.err) return before.err;
    const stepped = await page.evaluate(() => {
      const next = document.querySelector('.ev-mnav button[aria-label="Next month"]');
      if (!next) return 'no Next month control after pressing Month again';
      next.click(); return true;
    });
    if (stepped !== true) return stepped;
    await page.waitForFunction(was => ((document.querySelector('.ev-mnav .now') || {}).textContent || '') !== was,
      before.label, { timeout: 3000 }).catch(() => {});
    const after = await page.evaluate(() => ({
      hash: location.hash,
      label: (document.querySelector('.ev-mnav .now') || {}).textContent || ''
    }));
    if (after.label === before.label) return 'pressing Month while Month was selected left the page detached — Next month changed nothing on screen, which still reads "' + after.label + '"';
    if (after.hash !== '#/events/month') return 'pressing the selected Month control moved the address to ' + after.hash;
    return true;
  });

  /* THE KEYS A RADIOGROUP PROMISES, A CHOICE YOU CAN SEE, AND A PRESS THAT STAYS ON THE PAGE. Added
     14 September 2026. The batch made List/Month and Board/List radiogroups with no keys and no style
     for the chosen option, and made every Events press a whole navigation. Asserted in a real browser:
     on both switches exactly one chosen option, drawn differently from the other, and one Tab stop on
     it; on Events, after every press in the key table, the chosen option, the address, the same page
     node and history length, focus and the Tab stop — for ArrowRight, ArrowLeft, End, Home, ArrowDown,
     ArrowUp and the wrap from the last option to the first, and for Alt, Cmd and Ctrl chords, which must
     choose nothing; an Alt, Ctrl or Cmd arrow is left to the browser rather than cancelled; an auto-repeated key
     chooses nothing; List/Month on the Weekly Meetings list repaints in place in both directions, where
     the choice, the address, the page node and history are checked; on Links, the chosen option pressed
     again repaints nothing, an arrow pressed on the unchosen option leaves focus on the chosen one, and
     the arrows choose and keep focus.
     Page arrivals use go(), the fixed wait every flow in this file uses; replacing it is a change to
     the whole suite, not to this flow. After a key that should choose, the wait is on the chosen
     option; after one that should choose nothing, two animation frames, because the choice would be
     synchronous and an absence has no condition to wait for. */
  await flow('continuity-view-switch-keys', 'List/Month and Board/List move with the arrow keys, show which is chosen, and stay on the page', async () => {
    const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 3000 }).catch(() => {});
    const chosen = (attr, v) => until(([a, x]) => !!document.querySelector('[' + a + '="' + x + '"][aria-checked="true"]'), [attr, v]);
    const frames = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    const mark = sel => page.evaluate(s => { const el = document.querySelector(s); if (el) el.dataset.rtMark = '1'; return !!el; }, sel);
    const look = (sel, attr) => page.evaluate(([sel, attr]) => {
      const g = document.querySelector(sel);
      if (!g) return { err: 'no radiogroup at ' + sel };
      const rs = [...g.querySelectorAll('[role="radio"]')];
      const on = rs.filter(r => r.getAttribute('aria-checked') === 'true');
      if (rs.length < 2 || on.length !== 1) return { err: sel + ' has ' + rs.length + ' options and ' + on.length + ' chosen' };
      const off = rs.find(r => r !== on[0]);
      const bg = el => getComputedStyle(el).backgroundColor;
      const evPage = document.querySelector('.ev-page');
      return { on: on[0].getAttribute(attr), off: off.getAttribute(attr), onBg: bg(on[0]), offBg: bg(off),
               tabOk: rs.every(r => r.tabIndex === (r === on[0] ? 0 : -1)),
               tab: rs.map(r => r.getAttribute(attr) + ':' + r.tabIndex).join(','),
               focus: document.activeElement && document.activeElement.getAttribute(attr), hash: location.hash,
               marked: !!(evPage && evPage.dataset.rtMark === '1'), groupMarked: g.dataset.rtMark === '1', hist: history.length };
    }, [sel, attr]);

    const EV = '.ev-toolbar [role="radiogroup"]';
    await go(page, '#/events', 1800);
    const e0 = await look(EV, 'data-ev-view');
    if (e0.err) return e0.err;
    if (e0.on !== 'list') return 'Events opened with ' + e0.on + ' chosen, not List';
    if (e0.onBg === e0.offBg) return 'the chosen Events view is drawn exactly like the other one (' + e0.onBg + ')';
    if (!e0.tabOk) return 'the Events switch is not one Tab stop on the chosen option — tabindex reads ' + e0.tab;
    await mark('.ev-page');
    await page.focus("[data-ev-view='list']");
    /* One press on the Events switch, then everything that must hold after any press. `want` is the
       option that must be chosen afterwards and `moves` whether the press should change it. */
    const press = async (key, want, hash, moves, what) => {
      await page.keyboard.press(key);
      if (moves) await chosen('data-ev-view', want); else await frames();
      const s = await look(EV, 'data-ev-view');
      if (s.err) return s.err;
      if (s.on !== want || s.hash !== hash) return what + ' — ' + s.on + ' is chosen and the address reads ' + s.hash;
      if (!s.marked || s.hist !== e0.hist) return key + ' on the Events switch navigated instead of repainting in place — ' + (s.marked ? 'the same page node' : 'a new page node') + ', history ' + e0.hist + ' -> ' + s.hist;
      if (s.focus !== want) return key + ' left focus on ' + s.focus + ', not on ' + want;
      if (!s.tabOk) return 'after ' + key + ' the Tab stop did not follow the choice — tabindex reads ' + s.tab;
      return true;
    };
    for (const st of [
      ['ArrowRight', 'month', '#/events/month', true, 'ArrowRight on List did not choose Month'],
      ['ArrowLeft', 'list', '#/events', true, 'ArrowLeft on Month did not choose List'],
      ['End', 'month', '#/events/month', true, 'End on List did not choose Month'],
      ['Home', 'list', '#/events', true, 'Home on Month did not choose List'],
      ['Alt+ArrowRight', 'list', '#/events', false, 'Alt+ArrowRight on List changed the view'],
      ['Meta+ArrowRight', 'list', '#/events', false, 'Meta+ArrowRight on List changed the view'],
      ['Control+ArrowRight', 'list', '#/events', false, 'Control+ArrowRight on List changed the view'],
    ]) { const r = await press(...st); if (r !== true) return r; }
    for (const [mod, label] of [['altKey', 'Alt'], ['ctrlKey', 'Ctrl'], ['metaKey', 'Cmd']]) {
      const leftToBrowser = await page.evaluate(m => {
        const b = document.querySelector("[data-ev-view='list']");
        return !!b && b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', [m]: true, bubbles: true, cancelable: true }));
      }, mod);
      if (!leftToBrowser) return label + '+ArrowLeft on List was cancelled — a modified arrow must be left to the browser, where Alt+Left and Cmd+Left are Back';
    }
    await page.evaluate(() => {
      const b = document.querySelector("[data-ev-view='list']");
      if (b) b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true, bubbles: true, cancelable: true }));
    });
    await frames();
    const e6 = await look(EV, 'data-ev-view');
    if (e6.err) return e6.err;
    if (e6.on !== 'list') return 'a repeated ArrowRight on List chose ' + e6.on + ' — a held key must choose nothing';
    for (const st of [
      ['ArrowDown', 'month', '#/events/month', true, 'ArrowDown on List did not choose Month'],
      ['ArrowRight', 'list', '#/events', true, 'ArrowRight on Month did not wrap to List'],
      ['ArrowUp', 'month', '#/events/month', true, 'ArrowUp on List did not choose Month'],
      ['Home', 'list', '#/events', true, 'Home on Month did not choose List'],
    ]) { const r = await press(...st); if (r !== true) return r; }

    await go(page, '#/events/weekly', 1800);
    const w0 = await look(EV, 'data-ev-view');
    if (w0.err) return w0.err;
    await mark('.ev-page');
    await page.focus("[data-ev-view='list']");
    await page.keyboard.press('ArrowRight');
    await chosen('data-ev-view', 'month');
    const w1 = await look(EV, 'data-ev-view');
    if (w1.err) return w1.err;
    if (w1.on !== 'month' || w1.hash !== '#/events/weekly/month') return 'ArrowRight on the Weekly Meetings list did not choose Month — ' + w1.on + ' is chosen and the address reads ' + w1.hash;
    if (!w1.marked || w1.hist !== w0.hist) return 'Month on the Weekly Meetings list navigated instead of repainting in place — ' + (w1.marked ? 'the same page node' : 'a new page node') + ', history ' + w0.hist + ' -> ' + w1.hist;
    await page.keyboard.press('ArrowLeft');
    await chosen('data-ev-view', 'list');
    const w2 = await look(EV, 'data-ev-view');
    if (w2.err) return w2.err;
    if (w2.on !== 'list' || w2.hash !== '#/events/weekly') return 'ArrowLeft on the Weekly Meetings month did not choose List — ' + w2.on + ' is chosen and the address reads ' + w2.hash;
    if (!w2.marked || w2.hist !== w0.hist) return 'List on the Weekly Meetings month navigated instead of repainting in place — ' + (w2.marked ? 'the same page node' : 'a new page node') + ', history ' + w0.hist + ' -> ' + w2.hist;

    await go(page, '#/module/links', 2000);
    const LK = '.page-ctl-side [role="radiogroup"]';
    const l0 = await look(LK, 'data-lview');
    if (l0.err) return l0.err;
    if (l0.onBg === l0.offBg) return 'the chosen Links view is drawn exactly like the other one (' + l0.onBg + ')';
    if (!l0.tabOk) return 'the Links switch is not one Tab stop on the chosen option — tabindex reads ' + l0.tab;
    await mark(LK);
    const pressedAgain = await page.evaluate(v => { const b = document.querySelector('[data-lview="' + v + '"]'); if (!b) return false; b.click(); return true; }, l0.on);
    if (!pressedAgain) return 'no chosen Links option to press again';
    await frames();
    const lSame = await look(LK, 'data-lview');
    if (lSame.err) return lSame.err;
    if (!lSame.groupMarked) return 'pressing the chosen Links view again repainted the page — the path that also saves the preference, which a held Enter repeats on every key repeat';
    await page.focus('[data-lview="' + l0.on + '"]');
    await page.keyboard.press('ArrowRight');
    await chosen('data-lview', l0.off);
    const l1 = await look(LK, 'data-lview');
    if (l1.err) return l1.err;
    if (l1.on !== l0.off) return 'ArrowRight on Links ' + l0.on + ' did not choose ' + l0.off + ' — ' + l1.on + ' is still chosen';
    if (l1.focus !== l0.off) return 'ArrowRight chose Links ' + l1.on + ' but focus is on ' + l1.focus;
    if (!l1.tabOk) return 'after ArrowRight the Links Tab stop did not follow the choice — tabindex reads ' + l1.tab;
    await page.keyboard.press('ArrowLeft');
    await chosen('data-lview', l0.on);
    const l2 = await look(LK, 'data-lview');
    if (l2.err) return l2.err;
    if (l2.on !== l0.on) return 'ArrowLeft did not bring Links back to ' + l0.on + ' — ' + l2.on + ' is chosen';
    if (l2.focus !== l0.on) return 'ArrowLeft chose Links ' + l2.on + ' but focus is on ' + l2.focus;
    if (!l2.tabOk) return 'after ArrowLeft the Links Tab stop did not follow the choice — tabindex reads ' + l2.tab;
    await page.focus('[data-lview="' + l0.off + '"]');
    await page.keyboard.press('ArrowLeft');
    await until(v => (document.activeElement && document.activeElement.getAttribute('data-lview')) === v, l0.on);
    const l3 = await look(LK, 'data-lview');
    if (l3.err) return l3.err;
    if (l3.on !== l0.on || l3.focus !== l0.on) return 'an arrow on the unchosen Links option left ' + l3.on + ' chosen and focus on ' + l3.focus + ', not on the chosen ' + l0.on;
    return true;
  });

} catch (e) {
  find('P0', 'harness', 'roundtrip.mjs did not finish', String(e).split('\n')[0].slice(0, 170));
} finally {
  await browser.close();
}

/* --------------------------------------------------------------------------- output */
console.log('FLOWS');
RESULTS.forEach(r => console.log('  ' + (r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '  — ' + r.detail : '')));
console.log('\nNOT COVERED (declared, not implied)');
NOT_COVERED.forEach(([w, why]) => console.log('  ' + w + ' — ' + why));

if (!F.length) console.log('\nno findings');
else {
  console.log('');
  const order = { P0: 0, P1: 1, P2: 2 };
  F.sort((a, b) => order[a.sev] - order[b.sev]);
  F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '  — ' + f.detail : '')));
}
console.log('\n' + RESULTS.filter(r => r.ok).length + '/' + RESULTS.length + ' flows round-tripped · ' +
  F.length + ' findings · ' + NOT_COVERED.length + ' flows not yet testable');
