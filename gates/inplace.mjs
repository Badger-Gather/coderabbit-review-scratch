/* INPLACE GATE — editing a record where it lives is the SAME editor, not a lighter one.
 *
 * Owed since Phase 5 and never built. The only trace of it anywhere was a comment at
 * gates/parity.mjs:26 saying it should exist. Q23 is what finally needs it, because Q23 is the
 * first change that puts one editor on two surfaces — and the failure mode of that change is
 * not a broken button, it is a SECOND, WEAKER editor: a form on the page that skips a
 * validation rule the panel applies, or posts a different action, or posts the same action with
 * a payload the panel would have refused.
 *
 * That failure is invisible to every other check here. `parity.mjs` compares the Mock against
 * the backend, so two client surfaces that agree with each other pass it whatever they do.
 * `ux3` walks routes and would see two forms and be happy. A screenshot diff shows two forms
 * that look alike. **The thing to assert is that there is only ONE definition** — and then that
 * both surfaces reach it.
 *
 * Structural, not behavioural, on purpose: this runs in the fast set, costs milliseconds, and a
 * structural assertion is the only kind that cannot be satisfied by a second copy that happens
 * to behave the same today.
 *
 *   node gates/inplace.mjs          BSI_ROOT overrides the package root
 *
 * A gate's result is its stdout, never its exit code.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve, join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = process.env.BSI_ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'repo/assets/js/app.js');
/* WAVE F, 11 August 2026 — THE FORM MOVED AND THIS GATE MOVED WITH IT, in the same edit.
   The events form used to be eventFormHtml()/wireEventForm() inside app.js, mounted twice —
   once inline in the card and once in the admin pane, both sharing id="ev-name", which is why
   only one could be open at a time. Editing is a pop-up now: openEdit() in
   repo/assets/js/pages/events.js, opened by the round pencil, by the page's Add Event button
   and by the admin pane's Edit action.
   THE RULE THIS GATE ENFORCES HAS NOT CHANGED and is not weakened: one definition of the form,
   one place that posts the save, and at least two surfaces reaching the same one. What changed
   is which file to read and what the two surfaces are called. The `validator` check is the one
   real relaxation and it is a fix rather than a loosening — validateEvent() was the CLIENT'S
   THIRD COPY of "what a valid event is", and the strictest of the three: it refused an empty
   sign-up box, so `No Sign-Up Required` could not be created by the only UI that creates
   events. The rule now lives in netlify/lib/evvalid.mjs with a mirror in the Mock, so the check
   below asserts the save renders the SERVER'S refusal instead. */
const PAGE = join(ROOT, 'repo/assets/js/pages/events.js');

const findings = [];
const P1 = (tag, msg, detail) => findings.push({ sev: 'P1', tag, msg, detail });
const P2 = (tag, msg, detail) => findings.push({ sev: 'P2', tag, msg, detail });
let checks = 0;
const say = (msg) => { checks++; console.log('  ok   ' + msg); };

if (!existsSync(APP)) {
  console.log('SCAN TARGET MISSING: ' + APP);
  console.log('\n1 findings (1 P1, 0 P2)');
  process.exit(0);
}
const app = readFileSync(APP, 'utf8');
const page = existsSync(PAGE) ? readFileSync(PAGE, 'utf8') : '';

/* ---------------------------------------------------------------- the records under this rule
   Derived from the code, not listed by hand: a record type is in scope here the moment it has
   BOTH a shared form builder and a save action. Adding a sixth record type with an in-place
   editor puts it under this gate with no edit to this file — which is the property a
   hand-maintained list cannot have, and the one this repo has been bitten by four times for
   not having. */
const RECORDS = [
  /* REPOINTED 3 September 2026 (TEST-002), and every one of the six anchors had gone stale in a
     different way. The gate had already been moved to repo/assets/js/pages/events.js on
     11 August; what it was told to look for there never existed in that file:

       `openEdit`   is the module's EXPORT (`openEdit: openWizard`), not a function. The builder
                    is openWizard(), the drawer is drawWizard().
       one post     `adminSaveEvent` is posted TWICE and both are correct: one save for a single
                    event, one per date for a repeating one. Counting posts was the wrong
                    derivation of the right rule — what the rule forbids is a SURFACE posting the
                    action itself, and this module already has the answer: `var WRITE = {…}`,
                    "THE ONE ADAPTER … this object, and only this object". So the assertion is
                    that every post sits inside it, which a second surface's `api(...)` call
                    cannot satisfy however many there are.
       `showError`  is not in the file. The saving path renders the server's answer through
                    said(), which is the helper that shows a refusal.
       surfaces     both regexes named call shapes that no longer exist. The two surfaces are
                    both inside this module now — the card's Edit and the admin pane's Edit —
                    because app.js hands the whole pane over (`BSI.pages.events.admin(card)`).
       `adminEvents` in app.js is gone with it; app.js:27204 is adminEventsScreen(), six lines
                    that mount the module's own admin(). The bulk controls it must keep are in
                    this module, so that is where they are counted. */
  { name: 'event', src: 'page', formHtml: 'openWizard', wire: 'drawWizard', action: 'adminSaveEvent',
    refusal: 'said', adapter: 'WRITE',
    /* THE TWO SURFACES, counted as CALL SITES of the one editor rather than as two literal
       call shapes. A third surface is fine; fewer than two means the in-place editor went away
       again and nobody noticed, which is the whole point of the rule. */
    surfaceCall: /openWizard\s*\(/g,
    /* What only the pane may do. Named actions, not a pane function: the pane is a node this
       module returns now, so there is no `function adminEvents(` to slice. */
    bulk: ['adminSetEventFull', 'adminDuplicateEvent', 'adminWithdrawEvent'] },
];

for (const r of RECORDS) {
  console.log(`— ${r.name} —`);

  const SRC = r.src === 'page' ? page : app;
  /* 1. ONE definition of the markup. */
  const htmlDefs = [...SRC.matchAll(new RegExp(`function\\s+${r.formHtml}\\s*\\(`, 'g'))].length;
  if (htmlDefs !== 1) P1('one-form', `${r.name}: the form markup is defined ${htmlDefs} times, not once`,
    'a second definition is a second editor, whatever it looks like today');
  else say(`${r.name}: the form markup is defined exactly once`);

  /* 2. ONE definition of the wiring — the readers, the validation call and the save. */
  const wireDefs = [...SRC.matchAll(new RegExp(`function\\s+${r.wire}\\s*\\(`, 'g'))].length;
  if (wireDefs !== 1) P1('one-wire', `${r.name}: the form's behaviour is defined ${wireDefs} times, not once`, '');
  else say(`${r.name}: the form's behaviour is defined exactly once`);

  /* 3. EVERY POST OF THE SAVE ACTION IS INSIDE THE ONE WRITE ADAPTER. THIS IS THE LOAD-BEARING
        ONE. A second surface that builds its own payload and posts the same action is precisely
        the "second, weaker editor" the rule forbids, and it is the shape this defect actually
        takes — nobody writes a whole second form, they write one more `api(...)` call.
        COUNTING POSTS WAS THE WRONG DERIVATION OF THE RIGHT RULE (3 September 2026): a repeating
        event is one save per date, so the module legitimately posts twice, and the old check
        reported that as a second editor on every run. The adapter is a declared object — "this
        object, and only this object, is what differs between the approved preview and the live
        site" — so its extent can be read, and a post outside it is the defect with no ambiguity
        about how many posts inside it are allowed. */
  const postRe = new RegExp(`api\\(\\s*["']${r.action}["']`, 'g');
  const posts = [...(app + page).matchAll(postRe)].length;
  const adapterStart = SRC.indexOf(`var ${r.adapter} = {`);
  const adapterEnd = adapterStart === -1 ? -1 : SRC.indexOf('\n};', adapterStart);
  const inAdapter = adapterStart === -1 ? 0
    : [...SRC.slice(adapterStart, adapterEnd === -1 ? SRC.length : adapterEnd).matchAll(postRe)].length;
  if (posts === 0) P1('no-post', `${r.name}: nothing posts ${r.action} — the form cannot save`, '');
  else if (adapterStart === -1) P1('one-post', `${r.name}: there is no ${r.adapter} write adapter to hold the saves`,
    'every surface must go through one adapter, or one of them will drift');
  else if (inAdapter !== posts) P1('one-post', `${r.name}: ${posts - inAdapter} of ${posts} ${r.action} posts are outside ${r.adapter}`,
    'every surface must go through the shared adapter, or one of them will drift');
  else say(`${r.name}: all ${posts} ${r.action} post(s) are inside the one ${r.adapter} adapter`);

  /* 4. Validation is called, and called on the shared path — not skipped by a surface in a
        hurry. Checked by proximity to the single post rather than by counting, because a
        validator called twice is fine and a validator called ZERO times is the defect. */
  /* EVERY POST, NOT THE FIRST ONE (3 September 2026). This read a 1400-character window after
     the FIRST post, and the module posts twice within a few lines of each other — so dropping
     said() from one of them left the other's inside the window and the break went uncaught.
     Per post, and a short window: the answer is handled on the .then() that follows the call,
     which is a line or two, never 1400 characters away. */
  const unhandled = [];
  for (const m of SRC.matchAll(new RegExp(`api\\(\\s*["']${r.action}["']`, 'g'))) {
    if (!new RegExp(`${r.refusal}\\s*\\(`).test(SRC.slice(m.index, m.index + 320))) unhandled.push(m.index);
  }
  if (posts === 0 || unhandled.length)
    P1('refusal-path', `${r.name}: ${unhandled.length || 'every'} of ${posts} save(s) do not render what the server refused`,
      'a client that keeps its own copy of the rules is a third copy, and it was the strictest');
  else say(`${r.name}: all ${posts} saving path(s) render the server's refusal, and keep no rule of their own`);

  /* 5. Both surfaces open the shared editor. Two callers is the POINT of the extraction — one
        caller means the in-place editor is gone again and nobody noticed. The DEFINITION is not
        a call site, so it is discounted rather than assumed away. */
  const mounts = [...(app + page).matchAll(r.surfaceCall)].length
    - [...(app + page).matchAll(new RegExp(`function\\s+${r.formHtml}\\s*\\(`, 'g'))].length;
  if (mounts < 2) P1('two-surfaces', `${r.name}: the shared editor is opened from ${mounts} place(s), expected at least 2`,
    'edit-in-place and the panel are the two; if one is missing the feature is not there');
  else say(`${r.name}: the shared editor is opened from ${mounts} surfaces`);

  /* 6. The panel keeps what only the panel can do. His rule, verbatim: "Admin should only have
        unique functionality like bulk-changes, or like setting changes." A bulk control that
        LEAVES the panel has nowhere sensible to go, so its absence is worth reporting. */
  const missing = r.bulk.filter((bk) => !SRC.includes(bk));
  if (missing.length) P2('panel-bulk', `${r.name}: the panel no longer carries ${missing.join(', ')}`,
    'bulk and settings jobs belong in Admin — moving one out leaves it with no home');
  else say(`${r.name}: the panel still carries the bulk controls that belong to it`);
}

/* ------------------------------------------------------------------ a signpost, not a vanish
   His standing rule: "every moved control leaves a signpost in Admin saying where it went."
   The reverse is what Q23 needs — the event page must still point AT the panel, so somebody who
   came for the pencil can find the list, the taxonomies and take-down. */
console.log('— finding the way back —');
/* WAVE F — `href[:=]` rather than `href=`. The new front end builds DOM rather than writing
   HTML strings, so the same link is `href: "#/admin/events"` in a props object. Re-anchored on
   the construction, not relaxed: the assertion is still "this page links to the panel". */
if (!/href[:=]\s*"#\/admin\/events"/.test(app + page))
  P1('signpost', 'nothing links to the events panel any more', 'the pencil replaced the way in rather than adding one');
else say('the event page still points at the panel for everything the panel owns');

console.log('');
const p1 = findings.filter((f) => f.sev === 'P1');
for (const f of findings) console.log(`${f.sev} [${f.tag}] ${f.msg}${f.detail ? '  — ' + f.detail : ''}`);
console.log(`\n${findings.length} findings (${p1.length} P1, ${findings.length - p1.length} P2) · ${checks} checks passed`);
