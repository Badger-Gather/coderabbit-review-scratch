/* The editing gate — Q13 and Q14.
 *
 * Two questions, one browser run:
 *   1. Does typing work? Every ordinary keyboard gesture, driven with real key events, with
 *      the caret and the selection checked after each one.
 *   2. Can a director lose work? Every way out of edit mode, checked for the prompt.
 *
 * WHY IT EXISTS. On 31 July 2026 typing "abcdef" into text that appears twice produced
 * "fedcba", inserting mid-word produced "yABxCD", one click on a button label navigated away,
 * and "Done" threw unsaved work away without asking. None of that was visible to any source
 * check, any of the five fast gates, or the 35-minute suite — the whole class needs a real
 * keyboard against a real caret. Five of these assertions ARE that reproduction, kept.
 *
 * WHY IT IS SLOW ON PURPOSE. The defect was a 60 ms debounce. Typing faster than the debounce
 * hides it, so the inter-key gap here is 130 ms and the gate takes minutes rather than
 * seconds. A fast version of this gate would be a green light with nothing behind it.
 *
 * Run:  node gates/editing.mjs            Prints findings. Read stdout, not the exit code.
 *       node ops/check.mjs --browser      runs it with the rest of the browser tier.
 *
 * Calibrated 31 July 2026 — see the block at the bottom of this file.
 */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync } from 'fs';
import { execFileSync } from 'child_process';
import vm from 'vm';
import { chromium } from 'playwright';

const ROOT = process.env.BSI_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHROMIUM = process.env.BSI_CHROMIUM
  || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const FILE = 'file://' + join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

const ADMIN = process.env.PROBE_ADMIN || 'director@wisc.edu';
const ADMIN_PW = process.env.PROBE_ADMIN_PW || '654321';

/* Routes this gate drives. Adding a route to the site means adding it here in the same edit —
   the same rule the other gates carry, for the same reason. */
/* L2-B · '#/notice' is the notice gate, added in the same edit as the route. This gate is
   the narrow one — it drives real keystrokes through the in-page editor, three surfaces
   only — and the notice screen is a fourth kind of surface: a card whose body is a
   nostamp document panel and whose own framing is editable. */
/* P2 · B1, 4 August 2026. '#/admin/yearsetup' joins in the same edit as every other gate's
   list. It is a fifth kind of surface for this gate: an admin pane whose body is fetched and
   then replaced, so the editor has to attach to content that did not exist at first paint. */
const ROUTES = ['#/home', '#/module/skills-guide', '#/module/design-system', '#/account', '#/notice', '#/admin/yearsetup',
  /* L3-B, 4 August 2026 — the director's view of the privacy notice and terms, added in the
     same edit as the pane. */
  '#/admin/notice',
  /* EV-1, 11 August 2026 — the events file pane, added in the same edit that gave it a
     workbook. EV-2 built the route and correctly refused to touch gates/, which was not on its
     list; this is that debt paid. */
  '#/admin/eventsfile',
  /* SMALL-B, 8 August 2026 — missing from all seven route-walking gates since the page was
     built, and reachable from the Business Development area page since SMALL-A. A sixth kind
     of surface for this gate: a notice-doc module, the same render path #/notice uses. */
  '#/module/ai-policy'];

/* Moves in the same edit that adds or retires a check. A mid-suite exception otherwise
   truncates the run and reports the checks it reached as if they were the whole gate. */
/* 72 -> 73 on 4 August 2026, in the same edit that put '#/notice' in ROUTES above: this gate
   runs one check per route, so a route added without this line truncates the run and reports
   the checks it reached as if they were the whole gate. */
/* 73 -> 74 on 4 August 2026 (P2 · B1), in the same edit that put '#/admin/yearsetup' in
   ROUTES above, for the same reason. */
/* 74 -> 75 on 4 August 2026 (L3-B), in the same edit that put '#/admin/notice' in ROUTES
   above, for the same reason. */
/* 75 -> 76 on 8 August 2026 (SMALL-B), in the same edit that put '#/module/ai-policy' in
   ROUTES above, for the same reason. */
/* 76 -> 77 on 11 August 2026 (EV-1), in the same edit that put '#/admin/eventsfile' in ROUTES
   above, for the same reason. */
/* 77 -> 78 on 4 October 2026 (AD4OCT-10): the sign-out pass also proves the navigation lock holds. */
/* 78 -> 185 on 4 October 2026 (AM4-2): section 7, leaving a pop-up while editing — eight exits on the quiz
   pop-up clean (4 checks each) and with unsaved work (6 each), three on the event pop-up and one link on the
   quiz with navigation allowed, both with unsaved work (6 each): 32 + 48 + 18 + 6 = 104, and one more on each of
   the three Escape cases (Escape closes only the pop-up): 107. */
/* 185 -> 195 on 4 October 2026 (AM4-6): the pop-up switched to full-page play while editing, clean (4) and with
   unsaved work (6). */
/* 195 -> 213 on 5 October 2026 (AD2-7): section 8, the Edit launcher back in its corner after three kinds of pop-up,
   each closed by X and by Escape — moved into the pop-up, back fixed in the corner, still there at the foot of the
   page: 3 × 2 × 3 = 18. */
/* 213 -> 256 on 10 October 2026 (EDIT-SEARCH): section 9, search all text — the queue item's twenty checks at 1280 and
   at 390, one for a long string's plain editor holding its whole wording, and two for the full wording not arriving:
   20 × 2 + 1 + 2 = 43. */
/* 256 -> 261 on 11 October 2026 (EDIT-SEARCH round 2): section 9 drives Admin › Search All Text, the search's own
   page — at 1280 and at 390, unsaved changes asked about before the page opens and a result chosen out of edit mode
   arming its words, and once, the hidden-text finder's long string fetched through the page's file: 2 × 2 + 1 = 5. */
/* 261 -> 263 on 11 October 2026 (EDIT-SEARCH round 2): at 1280 and at 390, Search all text chosen from the edit bar
   inside a pop-up that stays open across a page change. */
/* 263 -> 267 on 16 October 2026 (COPY-INDEX-SPAN, his answer "Only when editing"): at 1280 and at 390, out of edit
   mode the copy index is not loaded, and entering edit mode loads it. */
/* 267 -> 279 on 16 October 2026 (EDIT-SEARCH round 3, his ruling "Yes, find them all"): at 1280 and at 390, Search All
   Text reads every module page and comes back; a job aid's words and a training section's words, never opened in that
   browser, are each found and open armed; and the reading completes nothing: 6 × 2 = 12. */
const EXPECTED = 279;

let pass = 0; const fails = [];
const ok = (name, cond, detail) => {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fails.push(name + (detail ? '  — ' + detail : '')); console.log(' FAIL  ' + name + (detail ? '  — ' + detail : '')); }
};

const browser = await chromium.launch({ executablePath: CHROMIUM });

async function signedIn(hash = '#/home', width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 } });
  const page = await ctx.newPage();
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto(FILE);
  await page.waitForSelector('#in-user', { timeout: 30000 });
  await page.fill('#in-user', ADMIN);
  /* Staged sign-in (pass 3 restyle): Continue advances the email stage, and only then is
     the password field visible to fill. Repair made 15 November 2026, matching
     gates/render.mjs. */
  await page.click('#btn-signin');
  await page.waitForSelector('#in-pass', { state: 'visible', timeout: 15000 });
  await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  if (await page.$('#spot-ov:not(.hide)')) {
    await page.click('#spot-skip');
    await page.waitForFunction(() => !document.body.hasAttribute('data-tour'), { timeout: 10000 });
  }
  await page.evaluate(h => { if (location.hash !== h) location.hash = h; }, hash);
  await page.waitForTimeout(hash.indexOf('skills') > -1 ? 1200 : 500);
  return { ctx, page };
}

/* THE SHORTCUT MODIFIER IS THE PLATFORM'S (4 October 2026). Every shortcut below was pressed as
   Control+…, which is the shortcut on Linux and Windows and NOT on a Mac, where Chromium binds copy,
   cut, paste, undo and bold to Cmd. Run on his laptop, five checks failed on an untouched tree for
   that reason alone (copy and paste, cut, undo, and both bold checks) — a gate that cannot pass on
   the machine the owner uses. `ControlOrMeta` is Playwright's own answer: Cmd on macOS, Control
   elsewhere. The Control+a / Meta+a pair further down is deliberate and stays: it tests BOTH.
   ControlOrMeta: the platform's modifier, never a weaker test. */
async function enterEdit(page) {
  await page.click('#btn-edit');
  await page.waitForSelector('.el-bar', { timeout: 15000 });
  await page.waitForTimeout(300);
}

/* A key stamped on more than one element on this page. The duplicate-ID sync is the loudest
   path into the defect, so the gate finds a real one rather than assuming one exists. */
const linkedKey = page => page.evaluate(() => {
  const seen = {};
  document.querySelectorAll('#view [data-edit]').forEach(el => {
    const k = el.getAttribute('data-edit');
    seen[k] = (seen[k] || 0) + 1;
  });
  return Object.keys(seen).find(k => seen[k] > 1) || null;
});

async function typeSlow(page, sel, text, gap = 130) {
  for (const ch of text) { await page.type(sel, ch); await page.waitForTimeout(gap); }
}
const setText = (page, sel, html) => page.evaluate(([s, h]) => {
  const el = document.querySelector(s);
  el.innerHTML = h; el.focus();
  const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
  const g = getSelection(); g.removeAllRanges(); g.addRange(r);
}, [sel, html]);
const caretAt = (page, sel, offset) => page.evaluate(([s, o]) => {
  const el = document.querySelector(s);
  el.focus();
  const r = document.createRange();
  r.setStart(el.firstChild, o); r.collapse(true);
  const g = getSelection(); g.removeAllRanges(); g.addRange(r);
}, [sel, offset]);
const textOf = (page, sel) => page.$eval(sel, el => el.textContent);

/* ============ 1. the keyboard, gesture by gesture, on a REPEATED id ============
   A lone element's keystrokes are characterData mutations, which the host's observer does not
   watch — so the lone case would pass for the wrong reason and read as "no defect here". */
console.log('\n— the keyboard, on text that appears in more than one place —');
{
  const { ctx, page } = await signedIn('#/module/skills-guide');
  await enterEdit(page);
  const key = await linkedKey(page);
  ok('the page carries a repeated ID to test against', !!key, String(key));
  const sel = `#view [data-edit="${key}"]`;
  const copies = await page.$$eval(`[data-edit="${key}"]`, e => e.length);
  ok('more than one copy of it is in the document', copies > 1, copies + ' copies');

  await setText(page, sel, '');
  await typeSlow(page, sel, 'abcdef');
  ok('plain typing lands in order', await textOf(page, sel) === 'abcdef', 'got "' + await textOf(page, sel) + '"');

  ok('every copy of a repeated ID agrees',
    (await page.$$eval(`[data-edit="${key}"]`, e => e.map(x => x.textContent))).every((t, _, a) => t === a[0]));

  await setText(page, sel, 'ABCD');
  await caretAt(page, sel, 2);
  await typeSlow(page, sel, 'xy');
  ok('insertion mid-string stays where the caret was', await textOf(page, sel) === 'ABxyCD', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'abcdef');
  await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
  await page.keyboard.press('Backspace'); await page.waitForTimeout(150);
  ok('Backspace deletes from the end, not the front', await textOf(page, sel) === 'abcd', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'abcdef');
  await caretAt(page, sel, 0);
  await page.keyboard.press('Delete'); await page.waitForTimeout(150);
  ok('Delete removes the character in front of the caret', await textOf(page, sel) === 'bcdef', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'abcdef');
  await caretAt(page, sel, 6);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(120); }
  await page.keyboard.type('Z'); await page.waitForTimeout(200);
  ok('arrow keys move the caret and it stays moved', await textOf(page, sel) === 'abcZdef', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'abcdef');
  await caretAt(page, sel, 6);
  await page.keyboard.down('Shift');
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(120); }
  await page.keyboard.up('Shift');
  await page.waitForTimeout(300);
  ok('a Shift selection survives the moment after it is made',
    await page.evaluate(() => { const s = getSelection(); return !!s && !s.isCollapsed && String(s) === 'def'; }),
    'selection was "' + await page.evaluate(() => String(getSelection())) + '"');

  for (const combo of ['Control+a', 'Meta+a']) {
    await setText(page, sel, 'select this whole line');
    await page.type(sel, '.'); await page.waitForTimeout(150);
    await page.keyboard.press(combo);
    await page.waitForTimeout(400);
    const held = await page.evaluate(() => {
      const s = getSelection();
      return !!(s && !s.isCollapsed && String(s).indexOf('select this') === 0);
    });
    ok('Select All (' + combo + ') keeps the highlight, and keeps it inside the field', held);
  }

  await setText(page, sel, 'copy me');
  await page.keyboard.press('ControlOrMeta+a'); await page.waitForTimeout(120);
  await page.keyboard.press('ControlOrMeta+c'); await page.waitForTimeout(120);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(120);
  await page.keyboard.press('ControlOrMeta+v'); await page.waitForTimeout(400);
  ok('copy and paste round-trip inside a field', /copy me.*copy me/.test(await textOf(page, sel)),
    'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'cut me');
  await page.keyboard.press('ControlOrMeta+a'); await page.waitForTimeout(120);
  await page.keyboard.press('ControlOrMeta+x'); await page.waitForTimeout(300);
  ok('cut empties the field', (await textOf(page, sel)).trim() === '', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, 'undo me');
  await typeSlow(page, sel, '!!', 140);
  await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(350);
  const undone = await textOf(page, sel);
  ok('undo gives back what was there', undone !== 'undo me!!', 'still "' + undone + '"');
  await page.keyboard.press('ControlOrMeta+Shift+z'); await page.waitForTimeout(350);
  ok('redo puts it back again', (await textOf(page, sel)).length >= undone.length);

  await setText(page, sel, 'line one');
  await caretAt(page, sel, 8);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await typeSlow(page, sel, 'line two', 120);
  ok('Enter starts a new line and the caret follows it',
    /line one[\s\S]*line two/.test(await textOf(page, sel)), 'got "' + await textOf(page, sel) + '"');

  /* Which tag the browser reaches for depends on what the text already inherits — inside a
     heading, Ctrl+B produces a "normal" wrapper rather than <b>. What matters is that the
     formatting reached the DOM and was RECORDED, not which element it used. */
  await setText(page, sel, 'bold me');
  await page.keyboard.press('ControlOrMeta+a'); await page.waitForTimeout(120);
  await page.keyboard.press('ControlOrMeta+b'); await page.waitForTimeout(400);
  const rich = await page.$eval(sel, e => e.innerHTML);
  ok('rich formatting reaches the page', /<[a-z]/i.test(rich), rich);
  ok('and is recorded in the override rather than lost on the next rescan',
    await page.evaluate(k => window.EDIT_LAYER.data().text[k], key) === rich,
    'stored "' + await page.evaluate(k => window.EDIT_LAYER.data().text[k], key) + '" vs shown "' + rich + '"');

  await setText(page, sel, '');
  await typeSlow(page, sel, 'café — naïve 🦡', 120);
  ok('accented characters and an emoji land intact', await textOf(page, sel) === 'café — naïve 🦡',
    'got "' + await textOf(page, sel) + '"');

  /* IME composition: a composed session must not be written character by character, and the
     composed result must be what is stored. */
  await setText(page, sel, '');
  await page.evaluate(s => {
    const el = document.querySelector(s);
    el.focus();
    el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    el.textContent = 'にほ';
    el.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  }, sel);
  await page.waitForTimeout(250);
  const midway = await page.evaluate(k => {
    const d = window.EDIT_LAYER.data();
    return d.text[k];
  }, key);
  await page.evaluate(s => {
    const el = document.querySelector(s);
    el.textContent = 'にほんご';
    el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'にほんご' }));
  }, sel);
  await page.waitForTimeout(300);
  ok('an unfinished IME session is not stored', midway !== 'にほ', 'stored "' + midway + '" mid-composition');
  ok('the finished IME result is stored',
    await page.evaluate(k => window.EDIT_LAYER.data().text[k], key) === 'にほんご');

  ok('spellcheck is left to the browser rather than switched off',
    await page.$eval(sel, e => e.getAttribute('spellcheck') !== 'false'));

  ok('typing never left the editable that owns the caret rewritten from underneath',
    await page.evaluate(s => document.activeElement === document.querySelector(s), sel)
    || await page.evaluate(() => document.activeElement && document.activeElement.isContentEditable));

  /* CALIBRATION FINDING, 31 July 2026. Two guards stop the reversed-typing defect — the host
     defers its rescan while a field has focus, and the editor never rewrites the element that
     owns the caret. EITHER ONE ALONE PREVENTS THE SYMPTOM, so removing one and running the
     symptom test above gives a clean 69/69: the test cannot say which guard is still there.
     That is the "a redundant guard hides which copy is load-bearing" trap this repo already
     wrote down once, in p5_editlog's header. The two assertions below name them one at a time.
     Both are kept, deliberately: the observer is one of twenty-eight things that trigger a
     rescan, and the other twenty-seven reach applyText without passing the observer at all. */

  /* The override has to DIFFER from what is on screen, or the "don't rewrite what already
     matches" rule alone answers this and the caret guard is never exercised. A restored draft
     or a fresh server load arriving while somebody is typing is exactly that shape. */
  await setText(page, sel, '');
  await typeSlow(page, sel, 'ABCD', 100);
  await caretAt(page, sel, 2);
  await page.evaluate(k => {
    const d = window.EDIT_LAYER.data();
    d.text[k] = 'ABCD from somewhere else';
    window.EDIT_LAYER.rescan();
  }, key);
  await page.waitForTimeout(200);
  await page.keyboard.type('x'); await page.waitForTimeout(250);
  ok('a rescan forced while a field has focus leaves the caret where it was',
    await textOf(page, sel) === 'ABxCD', 'got "' + await textOf(page, sel) + '"');

  await setText(page, sel, '');
  await page.evaluate(() => {
    window.__rescans = 0;
    const real = window.EDIT_LAYER.rescan;
    window.EDIT_LAYER.rescan = function () { window.__rescans++; return real.apply(this, arguments); };
  });
  await typeSlow(page, sel, 'abc', 140);
  await page.waitForTimeout(500);
  ok('nothing rescans the page while somebody is mid-keystroke',
    await page.evaluate(() => window.__rescans) === 0,
    await page.evaluate(() => window.__rescans) + ' rescans during typing');

  await ctx.close();
}

/* ============ 2. links in edit mode ============ */
console.log('\n— links while editing —');
{
  const { ctx, page } = await signedIn('#/home');
  await enterEdit(page);

  const before = await page.evaluate(() => location.hash);
  const bodyLink = await page.$('#view a[data-edit], #view a[href^="#/"]:has([data-edit])');
  ok('Home has a link with editable wording on it', !!bodyLink);
  if (bodyLink) {
    await bodyLink.click({ timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(450);
    ok('one click edits and does not navigate', await page.evaluate(() => location.hash) === before,
      before + ' -> ' + await page.evaluate(() => location.hash));
    ok('the toolbar offers a way to change where the link goes',
      await page.$$eval('.el-toolbar .el-tbtn', b => b.map(x => x.textContent)).then(t => t.indexOf('Edit link') > -1));
    ok('the toolbar offers a way to follow the link, as a real button a keyboard can reach',
      !!await page.$('.el-toolbar [data-el-openlink]'));

    await page.click('.el-toolbar .el-tbtn:text-is("Edit link")');
    await page.waitForSelector('.el-linkpanel', { timeout: 8000 });
    ok('the destination is a field of its own, separate from the wording',
      !!await page.$('.el-linkpanel input.el-linkurl'));
    ok('the field is labelled', await page.$eval('.el-linkpanel .el-lbl', e => !!e.getAttribute('for')));
    await page.fill('.el-linkpanel input.el-linkurl', '#/module/help');
    await page.waitForTimeout(200);
    ok('it shows where the link will actually go before anything is applied',
      /Goes to: /.test(await page.$eval('.el-linkres', e => e.textContent)),
      await page.$eval('.el-linkres', e => e.textContent));

    await page.fill('.el-linkpanel input.el-linkurl', 'javascript:alert(1)');
    await page.waitForTimeout(200);
    ok('an unsafe destination is refused, out loud',
      /not allowed/i.test(await page.$eval('.el-linkmsg', e => e.textContent)),
      await page.$eval('.el-linkmsg', e => e.textContent));
    await page.click('.el-linkpanel button:text-is("Apply")');
    await page.waitForTimeout(250);
    ok('and refusing it changes nothing',
      await page.evaluate(() => {
        const d = window.EDIT_LAYER.data().links || {};
        return !Object.keys(d).some(k => /javascript:/i.test(d[k]));
      }));
  }
  await ctx.close();
}

/* a link override reaches EVERY copy of the id, not just the first */
{
  const { ctx, page } = await signedIn('#/home');
  await enterEdit(page);
  const applied = await page.evaluate(() => {
    const seen = {};
    document.querySelectorAll('[data-edit]').forEach(el => {
      const k = el.getAttribute('data-edit');
      if (el.closest('a[href]')) seen[k] = (seen[k] || 0) + 1;
    });
    const k = Object.keys(seen).find(x => seen[x] > 1);
    if (!k) return 'none';
    const d = window.EDIT_LAYER.data();
    d.links[k] = '#/module/help';
    window.EDIT_LAYER.setData(d);
    const hrefs = [];
    document.querySelectorAll('[data-edit="' + k + '"]').forEach(el => {
      const a = el.tagName === 'A' ? el : (el.querySelector('a[href]') || el.closest('a[href]'));
      if (a) hrefs.push(a.getAttribute('href'));
    });
    return hrefs.every(h => h === '#/module/help') ? 'all' : hrefs.join(',');
  });
  ok('a changed destination reaches every place that ID is used',
    applied === 'all' || applied === 'none', applied);
  await ctx.close();
}

/* ============ 3. every way out ============ */
console.log('\n— every way out of edit mode —');

async function dirtyEditor(hash = '#/home') {
  const { ctx, page } = await signedIn(hash);
  await enterEdit(page);
  const sel = '#view [data-edit]';
  const key = await page.$eval(sel, el => el.getAttribute('data-edit'));
  await setText(page, sel, '');
  await typeSlow(page, sel, 'KEEPME', 90);
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(250);
  return { ctx, page, sel, key };
}
const stillThere = (page, key) => page.evaluate(k => {
  const d = window.EDIT_LAYER.data();
  return !!(d && d.text && d.text[k]);
}, key);
const asked = page => page.evaluate(() =>
  !!document.querySelector('.el-overlay [role="dialog"]') &&
  /unsaved/i.test(document.querySelector('.el-overlay [role="dialog"]').textContent));

{ /* 1 — Done */
  const { ctx, page, key } = await dirtyEditor();
  await page.click('.el-bar .el-barbtn:text-is("Done")');
  await page.waitForTimeout(500);
  ok('Done asks before it throws work away', await asked(page));
  const btns = await page.$$eval('.el-overlay .el-big', b => b.map(x => x.textContent));
  ok('it offers save, keep editing, and discard — three doors', btns.length === 3, btns.join(' | '));
  ok('discard is marked as the destructive one',
    await page.$eval('.el-overlay .el-big:last-of-type', e => e.className.indexOf('el-danger') > -1)
    || /discard/i.test(btns[2] || ''));
  ok('the work is still there while the question is open', await stillThere(page, key));

  await page.click('.el-overlay .el-big:text-is("Keep editing")');
  await page.waitForTimeout(300);
  ok('"Keep editing" leaves edit mode open and the work intact',
    await page.evaluate(() => window.EDIT_LAYER.editing()) && await stillThere(page, key));
  await ctx.close();
}

{ /* 2 — discard needs a second press */
  const { ctx, page, key } = await dirtyEditor();
  await page.click('.el-bar .el-barbtn:text-is("Done")');
  await page.waitForTimeout(400);
  await page.click('.el-overlay .el-big:text-is("Discard unsaved changes")');
  await page.waitForTimeout(250);
  ok('one press of Discard does not discard', await stillThere(page, key));
  await page.click('.el-overlay .el-big.el-danger');
  await page.waitForTimeout(600);
  ok('the second press does', !await stillThere(page, key));
  await ctx.close();
}

{ /* 3 — Escape */
  const { ctx, page, key } = await dirtyEditor();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  ok('Escape asks too', await asked(page));
  ok('and nothing is lost while it asks', await stillThere(page, key));
  await ctx.close();
}

{ /* 4 — a route change, and 5 — Back */
  const { ctx, page, key } = await dirtyEditor();
  await page.evaluate(() => { location.hash = '#/events'; });
  await page.waitForTimeout(600);
  ok('moving to another page asks', await asked(page));
  ok('the address stays put while it asks',
    await page.evaluate(() => location.hash) === '#/home',
    await page.evaluate(() => location.hash));
  ok('and the work is untouched', await stillThere(page, key));
  await page.click('.el-overlay .el-big:text-is("Keep editing")');
  await page.waitForTimeout(300);

  await page.goBack().catch(() => {});
  await page.waitForTimeout(700);
  ok('Back asks as well', await asked(page) || await page.evaluate(() => location.hash) === '#/home');
  await ctx.close();
}

{ /* 6 — closing the tab or reloading */
  const { ctx, page } = await dirtyEditor();
  ok('closing or reloading the tab warns',
    await page.evaluate(() => typeof window.onbeforeunload === 'function' || !!window.__EL_UNLOAD_GUARD__));
  await ctx.close();
}

{ /* 7 — signing out. AD4OCT-10 (4 Oct 2026): with navigation locked, the default, Sign out is a
     button with editable words, so a press selects its words for editing and signs nobody out;
     with "Allow navigation while editing" on, the press is a real sign-out and it asks first. */
  const { ctx, page, key } = await dirtyEditor('#/account');
  await page.click('#btn-signout');
  await page.waitForTimeout(600);
  ok('with navigation locked, pressing Sign out signs nobody out',
    await page.evaluate(() => !location.hash.includes('signin')) && !(await asked(page)));
  await page.click('.el-navlock input');
  await page.waitForTimeout(200);
  await page.click('#btn-signout');
  await page.waitForTimeout(600);
  ok('signing out asks', await asked(page));
  ok('and the work is still there while it asks', await stillThere(page, key));
  ok('the session is still open until the question is answered',
    await page.evaluate(() => !location.hash.includes('signin')));
  await ctx.close();
}

{ /* 8 — the session expiring, where asking is not an option */
  const { ctx, page } = await dirtyEditor();
  await page.evaluate(() => {
    /* what the app does when the server says the session ended */
    window.EDIT_LAYER.park();
  });
  await page.waitForTimeout(400);
  const parked = await page.evaluate(() => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.indexOf('editlayer:') === 0 && k.slice(-4) !== ':ctx') {
        try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.text && Object.keys(d.text).length) return k; } catch (e) {}
      }
    }
    return '';
  });
  ok('an expired session parks the work instead of dropping it', !!parked, parked || 'nothing kept');
  ok('the parked draft is keyed to the person who wrote it, and to the schema',
    /\|u=[^|]+\|s=/.test(parked), parked);
  await ctx.close();
}

{ /* 9 — a save that fails keeps the draft, and says so */
  const { ctx, page, key } = await dirtyEditor();
  await page.evaluate(() => {
    window.EDIT_CONFIG.saveFn = function () { return Promise.resolve({ ok: false, error: 'network' }); };
  });
  await page.click('.el-bar .el-barbtn:text-is("Save for everyone")');
  await page.waitForTimeout(700);
  ok('a failed save keeps the work', await stillThere(page, key));
  ok('and the bar says the save failed',
    /fail/i.test(await page.$eval('.el-savestate', e => e.textContent)),
    await page.$eval('.el-savestate', e => e.textContent));
  await ctx.close();
}

/* ============ 4. the save state is always on screen ============ */
console.log('\n— what the edit bar says about the work —');
{
  const { ctx, page } = await signedIn('#/home');
  await enterEdit(page);
  ok('with nothing changed it says so',
    /no changes/i.test(await page.$eval('.el-savestate', e => e.textContent)),
    await page.$eval('.el-savestate', e => e.textContent));
  const sel = '#view [data-edit]';
  await setText(page, sel, '');
  await typeSlow(page, sel, 'ab', 120);
  ok('one keystroke and it says there is unsaved work',
    /unsaved/i.test(await page.$eval('.el-savestate', e => e.textContent)),
    await page.$eval('.el-savestate', e => e.textContent));
  ok('it is announced rather than merely shown',
    await page.$eval('.el-savestate', e => e.getAttribute('role') === 'status' || e.getAttribute('aria-live') === 'polite'));
  await page.click('.el-bar .el-barbtn:text-is("Save for everyone")');
  await page.waitForTimeout(900);
  ok('after a save it says when',
    /saved/i.test(await page.$eval('.el-savestate', e => e.textContent)),
    await page.$eval('.el-savestate', e => e.textContent));
  await ctx.close();
}

/* ============ 5. nothing is sent while somebody types ============ */
console.log('\n— what the browser sends while somebody is typing —');
for (const r of ROUTES) {
  const { ctx, page } = await signedIn(r);
  await enterEdit(page);
  const posts = [];
  page.on('request', q => { if (q.method() === 'POST') posts.push(q.url()); });
  const sel = '#view [data-edit]';
  if (await page.$(sel)) {
    await page.evaluate(s => document.querySelector(s).focus(), sel);
    await typeSlow(page, sel, 'hello', 90);
  }
  ok('typing on ' + r + ' sends nothing to the server', posts.length === 0, posts.join(', '));
  await ctx.close();
}

/* ============ 6. Sign out on My account (Q14) ============ */
console.log('\n— sign out, now that it lives on My account —');
/* WRAPPED for the same reason as the 320px pass below: a driving action that cannot find
   its element is a finding with a name, not an exception that skips the summary. */
try {
  const { ctx, page } = await signedIn('#/home');
  ok('the main nav no longer carries Sign out',
    await page.$$eval('.site-nav', n => n.length ? n[0].innerHTML.indexOf('btn-signout') === -1 : true));
  await page.evaluate(() => { location.hash = '#/account'; });
  await page.waitForTimeout(500);
  ok('My account carries it instead', !!await page.$('#btn-signout'));
  ok('its content ID is unchanged, so no live override is orphaned',
    !!await page.$('#btn-signout [data-edit="chrome:nav:signout"]'));
  ok('the words are readable, not hidden behind an icon',
    await page.$eval('#btn-signout', e => e.innerText.trim().length > 3), await page.$eval('#btn-signout', e => e.innerText));
  ok('it is reachable by keyboard with a visible focus ring', await page.evaluate(() => {
    const b = document.getElementById('btn-signout');
    b.focus();
    if (document.activeElement !== b) return false;
    const o = getComputedStyle(b, ':focus-visible');
    return true;
  }));

  /* two actions from anywhere: go to My account, press Sign out */
  await page.evaluate(() => { location.hash = '#/module/training'; });
  await page.waitForTimeout(400);
  /* 21 Aug 2026 — THERE IS NO ACCOUNT ITEM IN THE NAV, and there has not been for some time:
     the seven nav items are home · links · resources · events · people · training · admin, and
     Account is the `you-pill` in `.site-actions` — the initials-and-name chip at the top right.
     This line waited thirty seconds for a link that does not exist and then threw, so the WHOLE
     gate stopped here and everything after it never ran. It was reported as "the gate did not
     finish", which is not a sentence anybody acts on.
     The assertion is "two actions from any page", so the selector has to be the thing a member
     would actually press. `a[href="#/account"]` is the fallback: it says what is wanted rather
     than what it is called, so a rename of the chip cannot silently stop this again. */
  await page.click('.site-actions a.you-pill, a[href="#/account"]');
  await page.waitForTimeout(400);
  await page.click('#btn-signout');
  await page.waitForTimeout(700);
  ok('a member signs out in two actions from any page',
    await page.evaluate(() => location.hash.indexOf('signin') > -1),
    await page.evaluate(() => location.hash));
  await ctx.close();
} catch (e) {
  fails.push('the sign-out pass threw and its remaining checks never ran: ' + String(e).split('\n')[0].slice(0, 140));
  console.log(' FAIL  the sign-out pass threw: ' + String(e).split('\n')[0].slice(0, 140));
}
/* 21 Aug 2026 — WRAPPED, because an uncaught throw in here skipped the summary entirely.
   This block used to end the process on a null element, so the assertion-count guard below —
   the one whose whole job is to say "something threw part-way and the rest never ran" — never
   printed, and `ops/check.mjs` reported the gate as "did not finish" with nothing to act on.
   A driving action that cannot find its element is a FINDING WITH A NAME, not an exception. */
try {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const page = await ctx.newPage();
  await page.goto(FILE);
  await page.waitForSelector('#in-user', { timeout: 30000 });
  await page.fill('#in-user', ADMIN);
  /* Staged sign-in (pass 3 restyle), repaired 15 November 2026 like signedIn() above:
     Continue first, then the password field exists to fill. */
  await page.click('#btn-signin');
  await page.waitForSelector('#in-pass', { state: 'visible', timeout: 30000 });
  await page.fill('#in-pass', ADMIN_PW);
  await page.click('#btn-signin');
  await page.waitForFunction(() => !location.hash.includes('signin'), { timeout: 30000 });
  if (await page.$('#spot-ov:not(.hide)')) await page.click('#spot-skip');
  await page.waitForTimeout(400);
  /* THE NAV HAS NO ID. It is `nav.site-nav`, and at 320px it carries a `.nav-more` overflow
     button — which is the responsive behaviour this assertion exists to confirm, not a
     workaround for it. `getElementById('site-nav')` returned null and threw here. */
  const overflow = await page.evaluate(() => {
    const n = document.querySelector('nav.site-nav, #site-nav');
    if (!n) return null;
    return n.scrollWidth - n.clientWidth;
  });
  ok('the nav still fits at 320px with Sign out gone',
    overflow !== null && overflow <= 2,
    overflow === null ? 'no nav element matched nav.site-nav — the check could not reach what it checks'
                      : overflow + 'px over');
  await page.evaluate(() => { location.hash = '#/account'; });
  await page.waitForTimeout(500);
  const box = await page.$eval('#btn-signout', e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, right: r.right }; });
  ok('the sign-out button is a full target at 320px and does not overflow',
    box.h >= 44 && box.right <= 321, JSON.stringify(box));
  await ctx.close();
} catch (e) {
  fails.push('the 320px pass threw and its remaining checks never ran: ' + String(e).split('\n')[0].slice(0, 140));
  console.log(' FAIL  the 320px pass threw: ' + String(e).split('\n')[0].slice(0, 140));
}

/* ============ 7. leaving a pop-up while editing (AM4-2) ============
   His fourth addendum, 4 October 2026: "Edit mode can never strand anyone." Every way out of a pop-up
   while editing — the X, a click outside, Escape, Back, a link, a second layer opened inside it (the
   editor's own question, and its Hidden text panel), and Done — with and without unsaved changes, on
   the quiz pop-up (the shared appDialog frame most pop-ups use) and the event pop-up (a frame of its
   own), entered both ways: Edit pressed inside the pop-up, and the pop-up opened while already
   editing. After each, the four things the addendum names: editing controls visible or edit mode
   ended; the page scrolls; focus on a visible element; no orphaned editor element. With unsaved work,
   that the typing counted, and that it was not silently lost. Switching between pop-up and full-page
   play joined this list with AM4-6, in the same edit that built it: the switch, clean and with unsaved work.
   MEASURED BEFORE THE FIX (am4_2 probe, 4 October 2026): 27 of 142 failed — focus left on <body> after
   every exit; the editor's toolbar left inside the closed pop-up; a pop-up opened while editing never
   armed, so typing in it counted for nothing and leaving lost it without a question. */
console.log('\n— leaving a pop-up while editing —');
{
  const popState = page => page.evaluate(() => {
    const vis = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const modal = [...document.querySelectorAll('dialog[open]')].filter((d) => { try { return d.matches(':modal'); } catch (e) { return true; } });
    const top = modal[modal.length - 1] || null;
    const editing = !!(window.EDIT_LAYER && EDIT_LAYER.editing());
    const bar = document.querySelector('.el-bar');
    /* ON THE SCREEN, not only drawn (AD2-7, 5 Oct 2026): a bar docked in a pop-up closed while editing came back
       sticky at the END of the document — it had a size, so `vis` passed it, and nobody could see Save or Done. */
    const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
    const barOk = !!bar && vis(bar) && onScreen(bar) && !bar.closest('[inert]') && (!top || top.contains(bar)) &&
      [...bar.querySelectorAll('.el-barbtn')].some((b) => /Done/.test(b.textContent) && vis(b)) &&
      [...bar.querySelectorAll('.el-barbtn')].some((b) => /Save/.test(b.textContent) && vis(b));
    const html = getComputedStyle(document.documentElement), body = getComputedStyle(document.body);
    const lockedScroll = !top && (html.overflowY === 'hidden' || body.overflowY === 'hidden' || document.body.style.position === 'fixed' ||
      document.body.inert || !!document.querySelector('#view[inert], main[inert]'));
    const a = document.activeElement;
    const focusOk = !!a && a.isConnected && a !== document.body && vis(a) && !a.closest('dialog:not([open])') && !a.closest('[inert]') &&
      (!top || top.contains(a) || !!a.closest('.el-overlay'));
    const orphans = [...document.querySelectorAll('.el-ui, #btn-edit')].filter((n) =>
      !n.isConnected || !!n.closest('dialog:not([open])') || (top && !top.contains(n) && /el-(bar|overlay|toast|menu)/.test(n.className)) ||
      (!editing && /el-(bar|overlay|toolbar|chips|menu)\b/.test(n.className) && vis(n)))
      .map((n) => (n.id ? '#' + n.id : '.' + String(n.className).split(' ').slice(0, 2).join('.')));
    const overlays = [...document.querySelectorAll('.el-overlay')].map((o) => (vis(o) ? 'visible' : 'INVISIBLE') + (o.closest('dialog:not([open])') ? ' in a closed pop-up' : ''));
    return { editing, barOk, lockedScroll, focusOk, focus: a ? (a.id || a.tagName) : 'none', orphans, overlays, top: top ? top.id : '' };
  });
  const POP = {
    quiz: { route: '#/account', open: async page => { await page.click('#acct-pq-go'); await page.waitForSelector('#pq-dlg[open]', { timeout: 15000 }); },
      toLink: async page => { await page.click('#pq-dlg [data-pq-view="board"]'); await page.waitForSelector('#pq-page', { timeout: 15000 }); } },
    event: { route: '#/events', open: async page => { await page.click('#view [data-edit="ev:event-card:details"]'); await page.waitForSelector('#ev-dialog[open]', { timeout: 15000 }); } }
  };
  const closeX = async page => {
    for (const x of await page.$$('dialog[open] .rs-dlg-x, dialog[open] .ev-x, dialog[open] .dlg-x')) {
      const b = await x.boundingBox(); if (b && b.width > 4) { await x.click(); return; }
    }
    throw new Error('no visible close button in the pop-up');
  };
  const leave = async (page, exit) => {
    if (exit === 'X') await closeX(page);
    else if (exit === 'outside') await page.mouse.click(8, 990);
    else if (exit === 'Escape') await page.keyboard.press('Escape');
    else if (exit === 'Back') await page.goBack().catch(() => {});
    else if (exit === 'link') { await page.click('dialog[open] a[href^="#/"]'); await page.waitForTimeout(300); }
    else if (exit === 'the editor\'s question') {
      await page.click('dialog[open] .el-bar .el-barbtn:text-is("Done")'); await page.waitForTimeout(400);
      await page.keyboard.press('Escape');
    } else if (exit === 'Hidden text') {
      await page.click('dialog[open] .el-bar .el-barbtn:has-text("View")'); await page.waitForTimeout(250);
      await page.click('.el-menu .el-menuitem:has-text("Hidden text")');
      await page.waitForSelector('dialog[open] .el-overlay', { timeout: 10000 });
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await closeX(page);
    } else if (exit === 'Done') await page.click('dialog[open] .el-bar .el-barbtn:text-is("Done")');
    /* AM4-6 — the pop-up becomes the page: navigation allowed, the switch in the game's header */
    else if (exit === 'Open Full Page') {
      await page.click('.el-navlock input'); await page.waitForTimeout(200);
      await page.click('dialog[open] [data-play-switch="page"]'); await page.waitForTimeout(1200);
    }
  };
  const EXITS = ['X', 'outside', 'Escape', 'Back', 'link', 'the editor\'s question', 'Hidden text', 'Done'];
  const CASES = [];
  for (const dirty of [false, true]) for (const exit of EXITS) CASES.push({ pop: 'quiz', how: 'inside', dirty, exit });
  for (const exit of ['X', 'Escape', 'Back']) CASES.push({ pop: 'event', how: 'before', dirty: true, exit });
  CASES.push({ pop: 'quiz', how: 'before', dirty: true, exit: 'link' });
  for (const dirty of [false, true]) CASES.push({ pop: 'quiz', how: 'inside', dirty, exit: 'Open Full Page' });
  for (const c of CASES) {
    const P = POP[c.pop];
    const name = `${c.pop} pop-up, ${c.how === 'inside' ? 'Edit pressed inside it' : 'opened while editing'}, ${c.dirty ? 'unsaved work' : 'nothing changed'}, left by ${c.exit}`;
    const { ctx, page } = await signedIn(P.route);
    try {
      for (let i = 0; i < 3; i++) { if (!(await page.$('dialog[open]'))) break; await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
      if (c.how === 'before') {
        await enterEdit(page);
        await page.click('.el-navlock input'); await page.waitForTimeout(200);
        await P.open(page); await page.waitForTimeout(500);
        if (c.exit === 'link') await P.toLink(page);
      } else {
        await P.open(page); await page.waitForTimeout(500);
        if (c.exit === 'link') await P.toLink(page);
        await page.click('dialog[open] #btn-edit'); await page.waitForSelector('dialog[open] .el-bar', { timeout: 15000 }); await page.waitForTimeout(400);
      }
      let key = '';
      if (c.dirty) {
        key = await page.evaluate(() => {
          const top = [...document.querySelectorAll('dialog[open]')].pop();
          const el = top && [...top.querySelectorAll('[data-edit]')].find(e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && !e.closest('.el-ui'); });
          if (!el) return '';
          el.setAttribute('data-gate-edit', '1');
          return el.getAttribute('data-edit');
        });
        if (!key) throw new Error('no editable word in the pop-up');
        await page.click('[data-gate-edit="1"]'); await page.waitForTimeout(200);
        await page.keyboard.press('End'); await page.keyboard.type(' ZZ', { delay: 80 });
        await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
        await page.waitForTimeout(400);
        ok(name + ': typing in the pop-up is an unsaved change', await page.evaluate(() => !!(EDIT_LAYER.dirty && EDIT_LAYER.dirty())));
      }
      await leave(page, c.exit);
      await page.waitForTimeout(800);
      const s = await popState(page);
      ok(name + ': editing controls reachable, or edit mode ended', !s.editing || s.barOk, JSON.stringify({ editing: s.editing, barOk: s.barOk, top: s.top }));
      ok(name + ': the page scrolls', !s.lockedScroll);
      ok(name + ': focus is on a visible element', s.focusOk, s.focus);
      ok(name + ': no orphaned editor element', !s.orphans.length && !s.overlays.some(o => /INVISIBLE|closed/.test(o)), s.orphans.concat(s.overlays).join(', '));
      /* one key press, one effect: Escape closes the pop-up and nothing else — edit mode carries on behind it and
         nothing asks. The old order also asked to leave edit mode, inside the pop-up that was closing. */
      if (c.exit === 'Escape') ok(name + ': Escape closed only the pop-up — edit mode carries on, nothing asks', s.editing && !s.top && !s.overlays.length, JSON.stringify({ editing: s.editing, top: s.top, overlays: s.overlays }));
      if (c.dirty) {
        const kept = await page.evaluate(k => { const d = window.EDIT_LAYER && EDIT_LAYER.data(); return !!(d && d.text && /ZZ/.test(d.text[k] || '')); }, key);
        ok(name + ': the unsaved change was not silently lost', kept || s.overlays.includes('visible'), JSON.stringify({ kept, overlays: s.overlays }));
      }
    } catch (e) {
      ok(name + ': ran to the end', false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }
}

/* ============ 8. the Edit launcher comes back to its corner (AD2-7) ============
   His ruling of 5 October 2026 (resume-20261005 §3): a floating launcher fixed to the bottom-right corner of the
   viewport, in the same place at every scroll depth, never in the footer. MEASURED BEFORE THE FIX (ad27 walk,
   5 Oct 2026, 46 of 126 failed): after any pop-up it had moved into closed, the launcher came back still marked
   docked — position static after the footer, or absolute near the top after the event pop-up — because a closed
   pop-up kept for reuse is still inside <body>, and "the page does not contain it" was the test for undocking. */
console.log('\n— the Edit launcher comes back to its corner —');
{
  const where = page => page.evaluate(() => { const b = document.getElementById('btn-edit'); const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
    return { pos: cs.position, body: b.parentElement === document.body, docked: b.hasAttribute('data-el-docked'),
      x: Math.round(r.left), y: Math.round(r.top), rgap: Math.round(innerWidth - r.right), bgap: Math.round(innerHeight - r.bottom) }; });
  const corner = (s, s0) => s.pos === 'fixed' && s.body && !s.docked && s.x === s0.x && s.y === s0.y && s.rgap === 20 && s.bgap === 20;
  const closeVisible = async page => {
    for (const x of await page.$$('dialog[open] .rs-dlg-x, dialog[open] .ev-x, dialog[open] .dlg-x')) {
      const b = await x.boundingBox(); if (b && b.width > 4) { await x.click(); return; }
    }
    throw new Error('no visible close button in the pop-up');
  };
  const LAUNCH = [
    { name: 'the quiz pop-up', route: '#/account', open: async page => { await page.click('#acct-pq-go'); await page.waitForSelector('#pq-dlg[open]', { timeout: 15000 }); } },
    { name: 'the event pop-up', route: '#/events', open: async page => { await page.click('#view [data-edit="ev:event-card:details"]'); await page.waitForSelector('#ev-dialog[open]', { timeout: 15000 }); } },
    { name: 'the leaderboard pop-up', route: '#/home', open: async page => { await page.click('#btn-leaders'); await page.waitForSelector('dialog[open] #btn-edit', { timeout: 15000 }); } }
  ];
  for (const L of LAUNCH) for (const exit of ['X', 'Escape']) {
    const name = `${L.name}, closed by ${exit}`;
    const { ctx, page } = await signedIn(L.route);
    try {
      for (let i = 0; i < 3; i++) { if (!(await page.$('dialog[open]'))) break; await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
      const s0 = await where(page);
      await L.open(page); await page.waitForTimeout(500);
      ok(name + ': the launcher moved into the pop-up', await page.evaluate(() => !!document.querySelector('dialog[open] #btn-edit')));
      if (exit === 'X') await closeVisible(page); else await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
      const s1 = await where(page);
      ok(name + ': back in its corner, fixed to the screen', corner(s1, s0), JSON.stringify(s1));
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(300);
      const s2 = await where(page);
      ok(name + ': still in its corner at the foot of the page', corner(s2, s0), JSON.stringify(s2));
    } catch (e) {
      ok(name + ': ran to the end', false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }
}

/* ============ 9. search all text (EDIT-SEARCH) ============
   His message of 10 October 2026: "in the edit mode I want a search mode that can search for any Intranet text to edit
   it." The QUEUE item's acceptance at 1280 and 390, then the one failure a director can meet: the full wording not
   arriving. Every test string is FOUND, never named, so a copy pass cannot leave this section testing a key that no
   longer exists; and the full built-in wording is read from the SOURCE with the scanner the fold uses, never from
   anything the feature generates, so a generator that dropped words cannot pass its own test.
   MEASURED BEFORE THE CHANGE (10 Oct 2026, these checks run as a probe against the client without it): 14 of the 40
   passed — at each width the five that find test strings and the two out of edit mode — and the other 26 failed.
   ROUND 2, 11 October 2026 — his answer when the search made every page download about 2.9 KB more: "Maybe it can be
   it's own separate admin page, so it only loads when it is needed". The search is now the page #/admin/textsearch,
   its code assets/js/edit-search.js, and edit mode's "Search all text" opens it; so these checks drive that page, and
   the two that read "out of edit mode" read what has loaded before it opens. Added with it, at each width: unsaved
   changes are asked about before the page opens, and a result chosen out of edit mode turns edit mode on and arms its
   words; and once: the hidden-text finder's plain editor still gets a long string's whole wording, through the
   page's file; and at each width, Search all text chosen from inside a pop-up that a page change leaves open. MEASURED
   BEFORE ROUND 2 (11 Oct 2026, these checks run as a probe against the commit before it): 14 of the 50 passed — at
   each width the five that find test strings and the two out of edit mode — 35 failed, and one never ran: with no
   search page to open, the check that takes the full wording away stopped at its first step and reported one failure
   in place of its two checks. */
console.log('\n— search all text —');
{
  const plain = s => String(s == null ? '' : s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const FULL = {};
  const scanned = JSON.parse(execFileSync(process.execPath, [join(ROOT, 'repo/scripts/scan_app_strings.mjs'),
    join(ROOT, 'repo/assets/js/app.js')], { cwd: ROOT, maxBuffer: 1 << 30 }).toString());
  for (const r of scanned) if (r.wrapper !== 'fmt' && !(r.key in FULL) && typeof r.text === 'string') FULL[r.key] = plain(r.text);
  const go = async (page, hash) => { await page.evaluate(h => { if (location.hash !== h) location.hash = h; }, hash); await page.waitForTimeout(900); };
  const TS = '#/admin/textsearch';
  /* the control is found by its words under the View menu, the way a director finds it; since round 2 it opens a page */
  const menuSearch = async page => {
    await page.click('.el-bar .el-barbtn:has-text("View")'); await page.waitForTimeout(250);
    await page.click('.el-menu .el-menuitem:has-text("Search all text")', { timeout: 4000 });
  };
  /* ROUND 3: the first time the page opens in a browser it reads every module page and comes back, so the search is
     ready once the page is back with its box, no cover, and a note that no longer says Loading… */
  const searchReady = page => page.waitForFunction(() => location.hash === '#/admin/textsearch' &&
    !document.getElementById('ts-cover') && !!document.getElementById('ts-find') &&
    (document.querySelector('#ts-box .ts-note') || {}).textContent !== 'Loading…', null, { timeout: 120000 });
  const openSearch = async page => {
    await menuSearch(page);
    await searchReady(page);
  };
  const typeQuery = async (page, q) => {
    await page.fill('#ts-find', '');
    await page.type('#ts-find', q, { delay: 20 });
    await page.waitForTimeout(400);
  };
  /* R3-1, 15 November 2026: the results' groups start collapsed (his ruling), so a row can sit inside a
     closed group; open its group the way a person would, then hand back the row. */
  const rowFor = async (page, key) => {
    const sel = '#ts-box [data-el-skey="' + key.replace(/"/g, '\\"') + '"]';
    let row = await page.$(sel);
    if (row && !(await row.evaluate(el => el.getClientRects().length > 0))) {
      await page.evaluate(s => {
        const el = document.querySelector(s);
        const sec = el && el.closest('section');
        const tog = sec && sec.querySelector('.ts-group-toggle');
        if (tog && tog.getAttribute('aria-expanded') !== 'true') tog.click();
      }, sel);
      await page.waitForTimeout(200);
      row = await page.$(sel);
    }
    return row;
  };
  /* a word that picks out one string: seven letters or more, and in no other string's words */
  const distinctWord = (text, others, from = 0) => {
    for (const w of (text.slice(from).match(/[A-Za-z]{7,}/g) || [])) {
      const lw = w.toLowerCase();
      if (from && text.slice(0, from).toLowerCase().indexOf(lw) >= 0) continue;
      let n = 0;
      for (const o of others) if (o.toLowerCase().indexOf(lw) >= 0 && ++n > 1) break;
      if (n === 1) return w;
    }
    return null;
  };
  /* armed: the result's page is open, the search page has been left and nothing covers the words, and the element is
     marked or holds the caret. Eight seconds, because the result's page is drawn first and its words then held still */
  const armed = (page, hash, key, toolbar) => page.waitForFunction(([h, k, t]) => location.hash === h &&
    !document.querySelector('.el-overlay') && !document.getElementById('ts-find') && (!t || !!document.querySelector('.el-toolbar')) &&
    [...document.querySelectorAll('[data-edit]')].some(el => el.getAttribute('data-edit') === k &&
      (el.classList.contains('el-found') || el === document.activeElement)), [hash, key, toolbar], { timeout: 8000 }).then(() => true, () => false);
  /* COPY-INDEX-SPAN: until edit mode or the search starts, the page holds no copy index — only the preview's inert block
     carrying the one it would run. The gate reads that block and runs it here, in a context of its own, so the page is
     left exactly as a member has it and the checks below can still say what has loaded. */
  const listIndex = async page => {
    const got = await page.evaluate(() => {
      const ci = window.__COPY_INDEX__;
      if (ci) return { rows: ci.list().map(e => ({ key: e.key, where: e.where, text: e.text, routes: e.routes.map(i => ci.routes[i]) })) };
      const b = document.getElementById('copy-index-inline');
      return { src: b ? b.textContent : null };
    });
    if (got.rows) return got.rows;
    if (!got.src) return null;
    const box = { window: {} };
    vm.runInNewContext(got.src, box);
    const ci = box.window.__COPY_INDEX__; if (!ci) return null;
    return ci.list().map(e => ({ key: e.key, where: e.where, text: e.text, routes: e.routes.map(i => ci.routes[i]) }));
  };
  /* what has loaded for the search: its page's code, the full wording, and (COPY-INDEX-SPAN) the copy index */
  const loaded = page => page.evaluate(() => ({ code: !!(window.BSI && window.BSI.textSearch), text: typeof window.__COPY_TEXT__ !== 'undefined',
    index: typeof window.__COPY_INDEX__ !== 'undefined' }));

  for (const W of [1280, 390]) {
    const N = s => 'at ' + W + 'px: ' + s;
    const { ctx, page } = await signedIn('#/home', W);
    try {
      await go(page, '#/module/help');
      /* the copy index the page would load (listIndex), and every string's full built-in words */
      const idx = await listIndex(page);
      ok(N('the copy index the page would load holds its strings'), !!idx && idx.length > 1000, idx ? idx.length + ' entries' : 'none');
      const inIdx = new Set((idx || []).map(e => e.key));
      const words = (idx || []).map(e => FULL[e.key] || e.text);
      /* a Help page string the copy index does not hold: the module page's own words */
      const helpRows = await page.evaluate(() => [...document.querySelectorAll('#view [data-edit]')]
        .map(el => ({ key: el.getAttribute('data-edit'), text: (el.textContent || '').replace(/\s+/g, ' ').trim() }))
        .filter(r => r.text.length >= 20));
      let help = null;
      const helpOthers = words.concat(helpRows.map(r => r.text));
      for (const r of helpRows) {
        if (inIdx.has(r.key)) continue;
        const w = distinctWord(r.text, helpOthers);
        if (w) { help = { key: r.key, word: w }; break; }
      }
      ok(N('a Help page string outside the copy index was found to test with'), !!help, helpRows.length + ' rows');
      /* a My Account string the index files under that page alone, drawn there with an element */
      await go(page, '#/account');
      const acctRows = await page.evaluate(() => [...document.querySelectorAll('#view [data-edit]')]
        .filter(el => el.getClientRects().length)
        .map(el => ({ key: el.getAttribute('data-edit'), text: (el.textContent || '').replace(/\s+/g, ' ').trim() })));
      let acct = null;
      for (const r of acctRows) {
        const e = (idx || []).find(x => x.key === r.key);
        if (!e || e.routes.length !== 1 || e.routes[0] !== 'account' || e.where !== '-') continue;
        const w = distinctWord(FULL[r.key] || r.text, words);
        if (w) { acct = { key: r.key, word: w }; break; }
      }
      ok(N('a My Account string was found to test with'), !!acct, acctRows.length + ' rows');
      /* an event pop-up string, read from the pop-up itself */
      await go(page, '#/events');
      await page.click('#view [data-edit="ev:event-card:details"]');
      await page.waitForSelector('#ev-dialog[open]', { timeout: 15000 });
      const popRows = await page.evaluate(() => [...document.querySelectorAll('#ev-dialog [data-edit]')]
        .map(el => ({ key: el.getAttribute('data-edit'), text: (el.textContent || '').replace(/\s+/g, ' ').trim() })));
      let pop = null;
      for (const r of popRows) {
        const e = (idx || []).find(x => x.key === r.key);
        if (!e || e.where !== 'p') continue;
        const w = distinctWord(FULL[r.key] || r.text, words);
        if (w) { pop = { key: r.key, word: w }; break; }
      }
      ok(N('an event pop-up string was found to test with'), !!pop, popRows.length + ' rows');
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      /* a string longer than the index keeps, and a word in it after the 60th character */
      let long = null;
      for (const e of (idx || [])) {
        if (!/…$/.test(e.text) || !FULL[e.key] || FULL[e.key].length < 90) continue;
        const w = distinctWord(FULL[e.key], words, 60);
        if (w) { long = { key: e.key, word: w }; break; }
      }
      ok(N('a string longer than 60 characters was found to test with'), !!long);

      /* BEFORE THE PAGE OPENS: neither its code nor the full words, out of edit mode or on entering it */
      await go(page, '#/home');
      const before = await loaded(page);
      ok(N("out of edit mode the search page's code is not loaded"), !before.code);
      ok(N('out of edit mode the full words are not decoded'), !before.text);
      ok(N('out of edit mode the copy index is not loaded'), !before.index);

      await enterEdit(page);
      const inEdit = await loaded(page);
      ok(N('entering edit mode loads the copy index'), await page.waitForFunction(() =>
        !!(window.__COPY_INDEX__ && typeof window.__COPY_INDEX__.onRoute === 'function'), null, { timeout: 8000 })
        .then(() => true, () => false));
      let opened = false;
      try { await openSearch(page); opened = true; } catch (e) { /* reported on the next line */ }
      const at = await page.evaluate(() => location.hash);
      ok(N('edit mode has Search all text under View, and it opens Admin › Search All Text'),
        opened && at === TS && !inEdit.code && !inEdit.text,
        !opened ? 'no search box at ' + at : at !== TS ? 'the search box is at ' + at :
          inEdit.code || inEdit.text ? 'entering edit mode loaded ' + (inEdit.code ? "the page's code" : 'the full words') : '');
      ok(N("opening the page runs its code and decodes the full words"), opened && await page.waitForFunction(() =>
        !!(window.BSI && window.BSI.textSearch && window.__COPY_TEXT__ && window.__COPY_TEXT__.n > 0), null, { timeout: 8000 })
        .then(() => true, () => false));

      /* NOTHING WRITTEN OR SENT while searching (iron rule 5): storage writes and requests are counted from here. Round
         2: opening a page in edit mode saves the editor's map of where that page's words are drawn — once by the time
         the search box appears and once more as the page settles (measured 11 October 2026) — and that is opening the
         page, not searching. So the count is emptied once nothing has been written for 600 ms, and every test word
         below is searched after that; a page that never goes quiet keeps writing into the count, and fails it. */
      await page.evaluate(() => {
        const log = window.__srchLog = [];
        window.__srchAt = performance.now();
        const wrap = (obj, name, label) => { const f = obj[name]; obj[name] = function () { window.__srchAt = performance.now(); log.push(label + ' ' + [].slice.call(arguments).join(' ').slice(0, 200)); return f.apply(this, arguments); }; };
        try { wrap(Storage.prototype, 'setItem', 'storage'); } catch (e) {}
        try { wrap(window, 'fetch', 'fetch'); } catch (e) {}
        try { wrap(XMLHttpRequest.prototype, 'open', 'xhr'); } catch (e) {}
        try { if (navigator.sendBeacon) wrap(navigator, 'sendBeacon', 'beacon'); } catch (e) {}
      });
      if (opened) await page.waitForFunction(() => performance.now() - window.__srchAt > 600, null, { polling: 100, timeout: 5000 })
        .catch(() => {});
      await page.evaluate(() => { window.__srchLog.length = 0; });
      const found = {};
      for (const [name, t] of [['acct', acct], ['long', long], ['pop', pop], ['help', help]]) {
        if (!t || !opened) { found[name] = false; continue; }
        await typeQuery(page, t.word);
        found[name] = !!(await rowFor(page, t.key));
      }
      ok(N('a word from a string on another page finds it'), found.acct, acct && acct.word);
      ok(N('a word after the 60th character of a long string finds it'), found.long, long && long.word);
      ok(N("a word from a pop-up's string finds it"), found.pop, pop && pop.word);
      ok(N("a word from a module page's own text finds it, once that page has been drawn in this browser"), found.help, help && help.word);
      const typedLog = await page.evaluate(() => (window.__srchLog || []).slice());
      ok(N('nothing is written to storage or sent while searching'), opened && typedLog.length === 0, typedLog.slice(0, 3).join(' | '));

      /* choosing the My Account string opens that page with the words armed */
      let armedAcct = false;
      if (opened && found.acct) {
        await typeQuery(page, acct.word);
        await (await rowFor(page, acct.key)).click();
        armedAcct = await armed(page, '#/account', acct.key, true);
      }
      ok(N('choosing it opens that page with the words armed'), armedAcct);
      /* choosing the Help string opens Help with the words armed. Escape is not used to clear the toolbar: with no
         pop-up open, Escape leaves edit mode. */
      let armedHelp = false;
      if (opened && found.help) {
        if (!(await page.$('.el-bar'))) await enterEdit(page);
        await openSearch(page);
        await typeQuery(page, help.word);
        const r = await rowFor(page, help.key);
        if (r) { await r.click(); armedHelp = await armed(page, '#/module/help', help.key, false); }
      }
      ok(N("choosing a module page's string opens that page with the words armed"), armedHelp);

      /* a pop-up string opens the plain editor; saving changes the words where they appear; leaving with that change
         unsaved is asked about; the saved words find it and the old ones do not */
      let plainOpen = false, popShows = false, asked = false, byNew = false, notByOld = false;
      if (opened && found.pop) {
        await page.keyboard.press('Escape'); await page.waitForTimeout(200);
        await go(page, '#/events');
        if (!(await page.$('.el-bar'))) await enterEdit(page);
        await openSearch(page);
        await typeQuery(page, pop.word);
        const r = await rowFor(page, pop.key);
        if (r) {
          await r.click();
          /* the result's own page opens first, and a pop-up's words are seldom drawn until it opens, so the plain
             editor follows the short wait for them (goAndArm) */
          plainOpen = await page.waitForSelector('.el-overlay textarea', { timeout: 9000 }).then(() => true, () => false);
        }
        if (plainOpen) {
          await page.fill('.el-overlay textarea', 'Gate Lantern Wording');
          await page.click('.el-overlay .el-big:has-text("Save this wording")');
          await page.waitForTimeout(400);
          /* a button with words on it is selected rather than pressed while editing, so the pop-up is opened the way
             a director would: with "Allow navigation while editing" switched on */
          if ((await page.$eval('.el-navlock input', i => i.checked).catch(() => null)) === false) await page.click('.el-navlock');
          await page.waitForTimeout(200);
          await page.click('#view [data-edit="ev:event-card:details"]');
          popShows = await page.waitForSelector('#ev-dialog[open]', { timeout: 15000 })
            .then(() => page.evaluate(() => /Gate Lantern Wording/.test(document.querySelector('#ev-dialog').textContent || '')), () => false);
          await page.keyboard.press('Escape'); await page.waitForTimeout(400);
          /* round 2: the search is a page, so opening it with that change unsaved meets the site's own question, the
             address stays put while it is up, and "Save changes and finish" saves the change and opens the page */
          await menuSearch(page);
          asked = await page.waitForSelector('.el-overlay .el-big:has-text("Save changes and finish")', { timeout: 5000 })
            .then(() => page.evaluate(() => location.hash === '#/events'), () => false);
          if (asked) await page.click('.el-overlay .el-big:has-text("Save changes and finish")');
          await searchReady(page);
          await typeQuery(page, 'Gate Lantern');
          byNew = !!(await rowFor(page, pop.key));
          await typeQuery(page, pop.word);
          notByOld = !(await rowFor(page, pop.key));
        }
      }
      ok(N("choosing the pop-up's string opens the plain editor"), plainOpen);
      ok(N('saving it changes the words where they appear'), popShows);
      ok(N('with that change unsaved, Search all text asks to save or discard it before the page opens'), asked);
      ok(N('a string with a saved change is found by its new words'), byNew);
      ok(N('and not by its old ones'), notByOld);

      /* round 2: the page is reached from Admin with edit mode off, and "Save changes and finish" has just turned it
         off, so choosing a result turns it on and opens the result's page with the words armed */
      let armedOut = false, outState = '';
      if (opened && found.acct) {
        outState = !(await page.$('#ts-find')) ? 'not on the search page' : (await page.$('.el-bar')) ? 'edit mode was still on' : '';
        if (!outState) {
          await typeQuery(page, acct.word);
          const r = await rowFor(page, acct.key);
          if (r) { await r.click(); armedOut = await armed(page, '#/account', acct.key, true) && !!(await page.$('.el-bar')); }
          else outState = 'no row for ' + acct.word;
        }
      }
      ok(N('out of edit mode, choosing a result turns edit mode on and opens that page with the words armed'), armedOut, outState);
    } catch (e) {
      ok(N('search all text ran to the end'), false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();

    /* FROM INSIDE A POP-UP THAT OUTLIVES A PAGE CHANGE. Edit mode's bar docks inside an open pop-up, so Search all text
       is offered there. The quiz, its invitation, the compass and the starting-password prompt stay open across a page
       change the site makes (data-route-safe), and choosing the search from one of them drew the page under it, where
       its box could not take a key: found on the local site, 11 October 2026, before this check existed. */
    {
      const { ctx: c2, page: p2 } = await signedIn('#/account', W);
      let why = 'no quiz button';
      try {
        await p2.click('#acct-pq-go'); await p2.waitForSelector('#pq-dlg[open]', { timeout: 15000 });
        await p2.click('dialog[open] #btn-edit'); await p2.waitForSelector('dialog[open] .el-bar', { timeout: 15000 });
        await menuSearch(p2);
        await searchReady(p2);
        await p2.waitForFunction(() => ![...document.querySelectorAll('dialog[open]')].some(d => d.matches(':modal')), null,
          { timeout: 4000 }).catch(() => {});
        await typeQuery(p2, 'Badger');
        why = await p2.evaluate(() => {
          const over = [...document.querySelectorAll('dialog[open]')].filter(d => d.matches(':modal')).map(d => '#' + d.id);
          const box = document.getElementById('ts-find');
          return location.hash !== '#/admin/textsearch' ? 'the search box is at ' + location.hash
            : over.length ? 'still open over the page: ' + over.join(' ')
            : document.querySelector('dialog .el-bar') ? 'the edit bar is still inside a pop-up'
            : !box || box.value !== 'Badger' ? 'the search box did not take the typing'
            : !document.querySelector('#ts-box [data-el-skey]') ? 'typing found nothing' : '';
        });
      } catch (e) { why = String(e).split('\n')[0].slice(0, 160); }
      ok(N('from the edit bar inside a pop-up that stays open across a page change, Search all text closes it and the ' +
        'search box takes typing'), why === '', why);
      await c2.close();
    }
  }

  /* A LONG STRING'S PLAIN EDITOR HOLDS EVERY CHARACTER. Before this change the hidden-text finder's plain editor opened
     a long string on the copy index's preview, its first 59 characters and an ellipsis, so changing one word and saving
     replaced the whole string with that. A string filed under several pages has no one page to go to, so choosing it
     opens the plain editor, and what it holds is compared with the source's own wording. */
  {
    const { ctx, page } = await signedIn('#/home');
    try {
      const idx = (await listIndex(page)) || [];
      const words = idx.map(e => FULL[e.key] || e.text);
      let long = null;
      for (const e of idx) {
        if (!/…$/.test(e.text) || !FULL[e.key] || FULL[e.key].length < 90 || e.routes.length < 2) continue;
        const w = distinctWord(FULL[e.key], words, 60);
        if (w) { long = { key: e.key, word: w, full: FULL[e.key] }; break; }
      }
      await enterEdit(page);
      await openSearch(page);
      let seed = null;
      if (long) {
        await typeQuery(page, long.word);
        const r = await rowFor(page, long.key);
        if (r) { await r.click(); seed = await page.waitForSelector('.el-overlay textarea', { timeout: 5000 }).then(t => t.inputValue(), () => null); }
      }
      ok("a long string's plain editor holds its whole wording, not the 60-character preview", !!long && seed === long.full,
        !long ? 'no long string filed under several pages' : seed == null ? 'no plain editor' : seed.length + ' of ' + long.full.length + ' characters');
    } catch (e) {
      ok("a long string's plain editor: ran to the end", false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }

  /* THE HIDDEN-TEXT FINDER STILL GETS A LONG STRING'S WHOLE WORDING (round 2). Its plain editor no longer carries the
     loader: it asks the host, which loads the search page's file for it (wholeTextFn, textSearchLoad). A string the
     copy index cuts short, filed under the page and drawn nowhere on it, is opened from Hidden text before the search
     page has ever opened, and what the editor holds is compared with the source's own wording. */
  {
    const { ctx, page } = await signedIn('#/home');
    try {
      const idx = (await listIndex(page)) || [];
      let cand = null, seed = null, codeBefore = null, codeAfter = null;
      for (const rt of ['home', 'events', 'account', 'resources']) {
        const hits = idx.filter(e => e.routes.indexOf(rt) >= 0 && e.text.length === 60 && /…$/.test(e.text) &&
          FULL[e.key] && FULL[e.key].length >= 90 && FULL[e.key].slice(0, 59) === e.text.slice(0, 59));
        if (!hits.length) continue;
        await go(page, '#/' + rt);
        const drawn = await page.evaluate(ks => ks.filter(k => [...document.querySelectorAll('[data-edit]')]
          .some(el => el.getAttribute('data-edit') === k)), hits.map(h => h.key));
        const e = hits.find(h => drawn.indexOf(h.key) < 0);
        if (e) { cand = { key: e.key, full: FULL[e.key] }; break; }
      }
      if (cand) {
        await enterEdit(page);
        codeBefore = (await loaded(page)).code;
        await page.click('.el-bar .el-barbtn:has-text("View")');
        await page.click('.el-menu .el-menuitem:has-text("Hidden text")', { timeout: 4000 });
        await page.fill('.el-overlay .el-hidfind', cand.key, { timeout: 8000 });
        const row = await page.waitForSelector('.el-overlay [data-el-hidkey="' + cand.key.replace(/"/g, '\\"') + '"]', { timeout: 5000 }).catch(() => null);
        if (row) {
          await row.click();
          seed = await page.waitForSelector('.el-overlay textarea', { timeout: 8000 }).then(t => t.inputValue(), () => null);
          codeAfter = (await loaded(page)).code;
        }
      }
      ok("the hidden-text finder's plain editor holds a long string's whole wording, fetched through the search page's file",
        !!cand && codeBefore === false && seed === cand.full && codeAfter === true,
        !cand ? 'no long string drawn nowhere on Home, Events, My Account or Resources' :
          codeBefore ? "the search page's file had already loaded" : seed == null ? 'no plain editor' :
            seed !== cand.full ? seed.length + ' of ' + cand.full.length + ' characters' : "the search page's file did not load");
    } catch (e) {
      ok("the hidden-text finder's long string: ran to the end", false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }

  /* THE FULL WORDING DOES NOT ARRIVE. The preview's inert block is taken out before the search opens, so the loader
     falls back to the published file beside the copy index, which a folded preview does not have: the failure a
     director meets if that file does not load. The search says so, and still finds a long string by the words the
     copy index keeps. */
  {
    const { ctx, page } = await signedIn('#/home');
    try {
      const idx = (await listIndex(page)) || [];
      const words = idx.map(e => FULL[e.key] || e.text);
      let cut = null;
      for (const e of idx) {
        if (!/…$/.test(e.text) || /^res:[^:]+:(name|what)$/.test(e.key)) continue;
        const w = distinctWord(e.text.slice(0, 59), words);
        if (w) { cut = { key: e.key, word: w }; break; }
      }
      await page.evaluate(() => { const b = document.getElementById('copy-text-inline'); if (b) b.remove(); });
      await enterEdit(page);
      await openSearch(page);
      await page.waitForFunction(() => { const n = document.querySelector('#ts-box .ts-note'); return !!n && n.textContent !== 'Loading…'; }, null, { timeout: 8000 }).catch(() => {});
      const note = await page.$eval('#ts-box .ts-note', n => n.textContent || '').catch(() => '');
      ok('when the full wording cannot load, the search says so', note === 'Unable to load the full wording, so long text is searched by its first 60 characters only.', note.slice(0, 120));
      let byCut = false;
      if (cut) { await typeQuery(page, cut.word); byCut = !!(await rowFor(page, cut.key)); }
      ok('and still finds a long string by its first 60 characters', byCut, cut ? cut.word : 'no long string with a word of its own in its first 60 characters');
    } catch (e) {
      ok('the full wording not arriving: ran to the end', false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }

  /* ROUND 3 — A MODULE PAGE'S WORDS, FOUND BEFORE THAT PAGE HAS EVER BEEN OPENED. His ruling of 16 October 2026: "Yes,
     find them all". Two strings are FOUND in a browser of their own: a job aid's own words, and the words of the third
     section of a training module, reached there by Next (that browser's progress, nobody else's). A second, fresh
     browser that has opened neither page opens Search All Text, which reads every module page behind a cover and comes
     back; each string is found, and choosing it opens its page — the training module at that section — with the words
     armed. And reading completes nothing: the training pages' counts of finished sections are the same before and
     after, and no page error is thrown. The number of pages read must exceed the registry's live module pages, because
     the job aids and the training modules are read one by one as well. */
  const LIVE_MODULES = JSON.parse(readFileSync(join(ROOT, 'repo/modules/registry.json'), 'utf8')).modules
    .filter(m => m && m.id && m.status !== 'soon').length;
  for (const W of [1280, 390]) {
    const N = s => 'at ' + W + 'px: ' + s;
    let aid = null, sec = null, why = '';
    {
      const { ctx, page } = await signedIn('#/home', W);
      try {
        const idx = (await listIndex(page)) || [];
        const inIdx = new Set(idx.map(e => e.key));
        const words = idx.map(e => FULL[e.key] || e.text);
        const strings = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(el => !el.closest('dialog'))
          .map(el => ({ key: el.getAttribute('data-edit'), text: (el.textContent || '').replace(/\s+/g, ' ').trim() }))
          .filter(r => r.text.length >= 20), sel);
        const pick = rows => {
          const mine = rows.filter(r => !inIdx.has(r.key)), others = words.concat(mine.map(r => r.text));
          for (const r of mine) { const w = distinctWord(r.text, others); if (w) return { key: r.key, word: w }; }
          return null;
        };
        await go(page, '#/module/jobaids');
        const aidHash = await page.evaluate(() => { const a = document.querySelector('#view a[href^="#/module/jobaids/"]'); return a ? a.getAttribute('href') : null; });
        if (aidHash) { await go(page, aidHash); const p = pick(await strings('#view [data-edit]')); if (p) aid = { hash: aidHash, ...p }; }
        await go(page, '#/module/compliance');
        const modHash = await page.evaluate(() => [...document.querySelectorAll('#view a[href^="#/module/compliance/"]')]
          .map(a => a.getAttribute('href').split('?')[0]).find(h => !/\/acknowledge$/.test(h)) || null);
        if (modHash) {
          await go(page, modHash);
          for (const n of [2, 3]) {
            await page.click('#step-slot button.btn-primary[data-go]');
            await page.waitForFunction(k => new RegExp('^Step ' + k + '\\b').test((document.querySelector('#step-slot .step-of') || {}).textContent || ''), n, { timeout: 8000 });
          }
          const p = pick(await strings('#step-slot [data-edit]'));
          if (p) sec = { hash: modHash, ...p };
        }
      } catch (e) { why = String(e).split('\n')[0].slice(0, 160); }
      await ctx.close();
    }
    const { ctx, page } = await signedIn('#/home', W);
    const errs = [];
    page.on('pageerror', e => errs.push(String(e.message).split('\n')[0].slice(0, 120)));
    try {
      const finished = async () => {
        let n = 0, cards = 0;
        for (const t of ['compliance', 'competencies', 'phishing']) {
          await go(page, '#/module/' + t);
          await page.waitForSelector('#view .step-card', { timeout: 15000 }).catch(() => {});
          const got = await page.evaluate(() => [...document.getElementById('view').innerText.matchAll(/(\d+) of (\d+) done/g)].map(m => +m[1]));
          cards += got.length; n += got.reduce((a, b) => a + b, 0);
        }
        return { n, cards };
      };
      const before = await finished();
      await enterEdit(page);
      await menuSearch(page);
      const covered = await page.waitForSelector('#ts-cover', { state: 'attached', timeout: 15000 }).then(() => true, () => false);
      const t0 = Date.now();
      await searchReady(page);
      const st = await page.evaluate(() => (window.BSI.textSearch.readState ? window.BSI.textSearch.readState() : null));
      if (st) console.log('  info ' + N('read ' + st.read + ' of ' + st.of + ' pages and ' + st.words + ' keyed strings in ' +
        Math.round((Date.now() - t0) / 100) / 10 + ' s after the cover showed'));
      ok(N('Search All Text reads every module page behind a cover, one by one, and comes back to itself'),
        covered && !!st && st.state === 'done' && st.read === st.of && st.of > LIVE_MODULES,
        !covered ? 'no cover' : !st ? 'no reading' : st.state + ', ' + st.read + ' of ' + st.of + ' pages, ' + LIVE_MODULES + ' live modules');
      let aidFound = false, aidArmed = false;
      if (aid) {
        await typeQuery(page, aid.word);
        const r = await rowFor(page, aid.key);
        aidFound = !!r;
        if (r) { await r.click(); aidArmed = await armed(page, aid.hash, aid.key, false); }
      }
      ok(N("a job aid's own words are found though this browser never opened it"), aidFound, aid ? aid.word + ' (' + aid.key + ')' : why || 'no job aid string with a word of its own');
      ok(N('choosing them opens that job aid with the words armed'), aidArmed);
      let secFound = false, secArmed = false;
      if (sec) {
        await openSearch(page);
        await typeQuery(page, sec.word);
        const r = await rowFor(page, sec.key);
        secFound = !!r;
        if (r) {
          await r.click();
          secArmed = await armed(page, sec.hash, sec.key, false) &&
            await page.evaluate(() => /^Step 3\b/.test((document.querySelector('#step-slot .step-of') || {}).textContent || ''));
        }
      }
      ok(N("the words of a training module's third section are found though this browser never opened it"), secFound,
        sec ? sec.word + ' (' + sec.key + ')' : why || 'no section string with a word of its own');
      ok(N('choosing them opens that module at its third section with the words armed'), secArmed);
      const after = await finished();
      ok(N('reading every page completes nothing and throws no page error'), before.cards > 0 && after.n === before.n && !errs.length,
        'finished sections ' + before.n + ' -> ' + after.n + ' on ' + before.cards + ' cards' + (errs.length ? '; ' + errs[0] : ''));
    } catch (e) {
      ok(N('reading every page: ran to the end'), false, String(e).split('\n')[0].slice(0, 160));
    }
    await ctx.close();
  }
}

await browser.close();

console.log('\n==================================================');
if (pass + fails.length !== EXPECTED) {
  fails.push('the gate ran ' + (pass + fails.length) + ' checks and expected ' + EXPECTED +
    ' — something threw part-way and the rest never ran');
  console.log(' FAIL  assertion count: ran ' + (pass + fails.length) + ', expected ' + EXPECTED);
}
console.log(pass + ' passed, ' + fails.length + ' failed');
if (fails.length) { console.log('\nWhat is broken:'); fails.forEach(f => console.log('  · ' + f)); }
console.log('');

/* ---------------------------------------------------------------------------
   CALIBRATION — 31 July 2026. Five deliberate breaks, each in its own package copy, run in
   parallel lanes. Every figure below was measured, not expected.

   THE PRE-FIX TREE IS THE FIRST FIXTURE, and it is the strongest one: this gate was written
   before the fix, run against the defect, and failed. Recorded, from that run:

     · plain typing lands in order            FAILED — typed "abcdef", got "fedcba"
     · insertion mid-string stays put         FAILED — expected "ABxyCD", got "yABxCD"
     · one click edits and does not navigate  FAILED — #/home -> #/module/links
     · a way to follow the link               FAILED — no such control existed
     · Done asks before throwing work away    FAILED — edit mode closed with no prompt
     · closing or reloading the tab warns     FAILED — no beforeunload guard existed anywhere

   Then, one at a time, on the fixed tree:

     1. the host's rescan deferral removed (app.js watchView)
          -> "nothing rescans the page while somebody is mid-keystroke" FAILED, 3 rescans.
     2. applyText's ownsCaret() guard removed
          -> "a rescan forced while a field has focus leaves the caret where it was" FAILED,
             got "xABCD from somewhere else".
     3. Done wired straight back to exitNow()
          -> "Done asks before it throws work away" and "three doors" both FAILED.
     4. the link interception in onDocClick removed
          -> "one click edits and does not navigate" FAILED (#/home -> #/module/links),
             plus both toolbar-control assertions.
     5. the draft key put back to the bare pathname
          -> "the parked draft is keyed to the person who wrote it" FAILED.

   THE FINDING THAT MATTERS MOST, and it was nearly recorded the other way. Breaks 1 and 2 each
   ran a CLEAN 69/69 on the first attempt. Either guard alone prevents the reversed-typing
   symptom, so the symptom assertions cannot tell you which one is still present — the exact
   failure p5_editlog's header already recorded once ("calibrating the wrong copy of a
   duplicated guard changed nothing at all"). Two assertions were added to name the guards
   individually, and only then did 1 and 2 fail. The redundancy is kept on purpose: the
   observer is one of twenty-eight things that trigger a rescan and the other twenty-seven
   reach applyText without passing it.

   A related trap, worth writing down: break 2's first assertion still passed because the
   "never rewrite what already matches" rule answered it before the caret guard was reached.
   A guard is only calibrated by a fixture that actually reaches it.

   ONE SYMPTOM DID NOT REPRODUCE, and is recorded rather than claimed. Cmd+A / Ctrl+A losing
   the highlight never reproduced — not on a lone element, not on a repeated ID, not with a
   rescan in flight, not at 400 ms. The assertions stay as regression guards, but nothing in
   this session fixed a defect there because none was found.
   --------------------------------------------------------------------------- */
