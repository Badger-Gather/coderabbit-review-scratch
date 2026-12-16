/* EDITABLE GATE — the editability, colour and button inventory.
   =============================================================================
   The question this answers is not "does the editor work" but "what, on each route, can a
   director actually change, and what looks changeable and is not." Three inventories in one
   run, because they are three views of the same surface.

   THE DESIGN RULE THAT MAKES IT USEFUL: everything is DECLARED, never inferred. Which
   nostamp regions have an owner, which are chrome, which structures ought to be stampable —
   all three are tables below, not heuristics. The first version of this gate inferred them
   and reported 602 "defects" that were mostly a person's name coming from the roster and a
   table header on an admin form. A gate that manufactures work gets ignored, and an ignored
   gate is worse than no gate. Anything absent from a table is reported as unowned, which is
   the honest answer and makes the table itself the thing under review.

     1. EDITABILITY — every visible run of words on every route, as
          editable            carries an edit key, or the observer auto-stamps it
          owned               in a nostamp region whose data has a named admin surface
          UNOWNED             in a nostamp region nothing can change          <- the defect
          chrome              navigation, layout, form furniture — correctly not editable
          computed            a count, a percentage, initials, a date        — likewise
        Fails only on UNOWNED, and only on member-facing routes. The admin panel is tooling;
        its own labels are inventoried and reported separately, not counted as defects.

     2. COLOUR — every colour the stylesheets declare, tokens against literals, and the
        literals split into meaning-carrying and decorative. Fails on a meaning-carrying
        literal, because the theme editor cannot reach it and it will drift out of step.
        Comments are stripped first: the first version read a `==========` banner comment
        as a selector and attributed six brand colours to it.

     3. BUTTONS — every control: label, size class, whether the label is editable, and
        rendered height against the floor its kind actually has (44px for a page or row
        action, 24px for a dense inline control — AA sets both, and holding an inline
        disclosure to 44 would report a defect that is not one).

     4. THE STANDALONE PAGES — the five pages that stand alone (application status,
        the invite, onboarding, the form attachment, the exit survey) are walked
        separately, below: they carry no edit layer, so their runs are measured
        against the copy index their wording now lives in. Added 3 December 2026
        with the fix that put their words there.

   THIS GATE IS IN THE STANDARD CHECK, AS A REPORT (3 December 2026, Nicholas's
   ruling the same day): ops/check.mjs runs it and prints what it finds, and the
   report never blocks a publish or a landing — what it reports goes to the next
   builder, with immediate effect. That is why it is not in the GATE_GROUPS loop
   above its own section there: a P0 here must not be able to fail the run.

   Run:  node gates/editable.mjs        Calibrated by gates/cal_editable.mjs.
   Prints findings and exits 0 — read stdout, not the exit code.
   EDITABLE_TABLE=1 also prints the full per-route inventory table.                       */

import { dirname, resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';
import { chromium } from 'playwright';

/* Chromium lives at a fixed path in the cloud sandbox and somewhere else on a laptop, so
   resolve it instead of hardcoding it: BSI_CHROMIUM wins, then the sandbox path if it is
   really there, otherwise `undefined` — which tells Playwright to use the browser it
   installed itself. Without this every gate throws on a machine that is not the sandbox. */
import { existsSync as __ex } from 'fs';

/* THE ADMIN ADDRESSES COME FROM gates/routes.json. Repointed 2026-08-14.

   This list used to carry them by hand, and so did five other gates and two ops scripts: one
   pane meant eight edits, and none of the six ran when somebody forgot. The member routes
   below stay literal — each gate drives a deliberately different set of those and collapsing
   them would be a coverage change wearing a refactor's clothes. Only the admin half moves,
   because the admin half is the half that goes stale.

   The immediate reason: the Admin port stops #/admin being a destination and deletes the
   Permissions pane. A hand list holding either address goes green against a page it is not
   measuring. gates/route_manifest.mjs asserts the manifest is complete against ADMIN_PANES,
   which is what makes reading it safe rather than merely shorter. */
import { adminRoutes } from './routelist.mjs';

const CHROMIUM = process.env.BSI_CHROMIUM
  || (__ex('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);


const ROOT = process.env.BSI_ROOT
  ? resolve(process.env.BSI_ROOT)
  : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = join(ROOT, 'repo');
const PREVIEW = join(ROOT, 'preview', 'Badger_Supports_Intranet_PREVIEW.html');

const F = [];
const find = (sev, code, what, detail) => F.push({ sev, code, what, detail: detail || '' });

/* V40, 10 December 2026 (Connect audit set F3) — THE AUTO-STAMP BRANCH, CORRECTED.
   This gate used to count every visible leaf outside a data-nostamp region as editable on
   the stated ground that "the observer auto-stamps it". The observer (autoStampRun in
   app.js) stamps only elements matching AUTO_SEL whose own text is a contiguous run it can
   own, so the gate's LEAF list and AUTO_SEL disagreed: td, dt, dd, blockquote, .ev-name,
   .ev-desc, .link-item and .qz-opt were counted editable and are never stamped. The gate
   now reads AUTO_SEL out of app.js's own text — the parity idiom, not a second hand copy,
   so the two cannot drift apart silently — and judges an unkeyed, unstamped element
   against it, under the observer's own text conditions. An element that matches no
   AUTO_SEL kind, or whose own text the observer would not own, is UNOWNED. */
const AUTO_SEL = (() => {
  const src = readFileSync(join(REPO, 'assets/js/app.js'), 'utf8');
  const m = src.match(/var AUTO_SEL\s*=\s*([\s\S]*?);/);
  if (!m) { find('P0', 'harness', 'AUTO_SEL not found in app.js', 'the editable gate cannot judge the auto-stamp branch without it'); return ''; }
  return [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('');
})();

/* Member-facing routes. The five area pages and the skills guide are here because
   integrity.mjs reported them as being in no gate's list. `#/module/legal#lg-a11y` is
   deliberately absent: it is a defect, not a route — Phase 3 gives legal a real sub-route
   or retires the link. */
  /* #/admin/eventtags was retired into the Events pane in Phase 7 — the taxonomies are a
     super-admin section of #/admin/events now, and the old address redirects there. A
     ROUTES list that keeps it measures the same page twice under two names. */
const ROUTES = [
  '#/home', '#/events', '#/events/past', '#/events/weekly', '#/announcements', '#/announcements/nl-demo1', '#/account',
  /* every id in registry.json — the links tab is #/module/links, NOT #/links. The first
     version of this list used #/links, which is not a route: it fell through route()'s
     else-chain to Home and reported Home's numbers twice under two names. */
  '#/module/style-guide', '#/module/skills-guide', '#/module/links', '#/module/people',
  '#/module/training',
  /* FOUR ADDRESSES REMOVED, 10 December 2026 (V40, Connect audit set F3). #/module/wellness-practice,
     #/module/programs-playbook, #/module/bizdev and #/module/governance stood here as V36's residue:
     no module answers to any of them, so each walk measured the fall-through page under a dead
     name — the same fault this list's own note above records for the first version's #/links. */
  /* SMALL-B, 8 August 2026. Missing from all seven route-walking gates since the page was
     built — an undocumented miss, not a decision (route-exemptions.json's gapsOwned never
     named it either). Matters more now than it did: SMALL-A made it reachable from the
     Business Development area page, so it is a page members actually land on. */
  '#/module/ai-policy', /* Q12 — the finder replaced the module. The old address still resolves (it forwards), but
     the routes a gate should DRIVE are the tab and its two states: a need category and a
     search. A route that lands in the build and in no gate's list is a whole screen nobody
     audits, and this one is now the largest screen on the site. */
  '#/resources', '#/resources/c/mental_emotional_health', '#/resources/s/food', '#/module/compliance',
  '#/module/report', '#/module/jobaids', '#/module/shoutouts', '#/module/legal', '#/module/design-system',
  /* Initiatives, added 27 July 2026 in the same edit as the module. A route that lands in
     the build and in no gate's list is a whole screen nobody audits. */
  '#/module/initiatives',
  /* The article's own view, added 15 November 2026 in the same edit as the view itself —
     the richest of the six, so the gate walks the full article shape. */
  '#/module/initiatives/housing-hub',
  /* ADDED 28 July 2026, and this was a real blind spot rather than an omission. The compliance
     TRACK page was on the list; the step player underneath it — where all 68 sections and both
     quizzes actually live — was not. So the entire training sat outside this gate's view, which
     is why a blanket `data-nostamp` over `.step` survived here unreported for weeks: a gate
     covers its ROUTES list and nothing else, and a route nobody added is a screen nobody audits.
     Two modules rather than one, because they are different STATES: payroll carries the
     author's table and the most steps, communications carries the longest single section. */
  '#/module/compliance/payroll', '#/module/compliance/communications',
  '#/module/changelog',
  '#/area/engagement', '#/area/programs', '#/area/wellness', '#/area/business', '#/area/executive',
  /* L2-B · the notice gate, added in the same edit as the route. Reached after sign-in until
     the account has agreed to the current privacy notice and terms, and it stays a real page
     afterwards (it shows the notice and when they agreed) rather than bouncing to Home — a
     bounce would have this gate measure Home under this address's name. The demo store seeds an
     acceptance for every demo account, so what this gate walks is the agreed state; the
     blocking state (a pop-up since NOTICE-POPUP, 10 October 2026) is walked by no gate:
     gates/route-exemptions.json owns that gap under #/notice. */
  '#/notice',
  /* Phase 12's Help page, added in the same edit as the page itself. It is reachable from
     the footer of EVERY route, so a gate list that missed it would be missing the one
     destination every other route links to. */
  '#/module/help',
];
const ADMIN_ROUTES = [
    /* The per-route notes that stood here recorded one discipline — "added to EVERY
       route-walking gate in the same edit as the pane". gates/route_manifest.mjs asserts that
       now, against ADMIN_PANES, so the discipline is enforced instead of remembered. */
  ...adminRoutes(),
];

/* A nostamp region whose content HAS somewhere to be changed. `pane` names it. */
const OWNED = [
  { sel: '#ev-list',        pane: 'Admin → Events' },
  { sel: '#ev-one',         pane: 'Admin → Events' },
  /* THE AREA PAGES' COMING UP LIST, 11 November 2026. #dp-when is drawn twice — on the
     Programs page and on the SPILL page — and both times it prints diary records: a name,
     a day and a place off the same events #ev-list and #ev-one own above, with the
     day-and-time line computed from the record. The record is the thing changed, and it is
     changed in Admin → Events. The two sentences the box prints instead — the diary empty,
     the diary not loaded — are edt() copy and carry their own keys (area:*:when:*). The
     region stood unowned for as long as it has been drawn — the list and its
     data-nostamp are older than this row by months, and the table was simply never told. */
  { sel: '#dp-when',        pane: 'Admin → Events' },
  { sel: '#ann-all',        pane: 'Admin → Announcements' },
  { sel: '.ann-item',       pane: 'Admin → Announcements' },
  { sel: '.log-row',        pane: 'modules/changelog.json' },
  /* A release entry is data in changelog.json, and it always was — it just used to be counted
     under the generic `.card` bucket. Phase 7 gave each release an id for the new jump list,
     which split one line into six and made the misattribution visible. Same text, same owner,
     named properly now. */
  { sel: '.cl-rel',         pane: 'modules/changelog.json' },
  { sel: '.person',         pane: 'the EXEC workbook roster' },
  /* `.grp-n` STOOD HERE AND IS GONE, 15 September 2026, with the count it exempted. OWNED is an
     EXEMPTION list, so a row whose selector matches nothing exempts nothing and quietly stops
     being the answer to "where is this changed?" — the same reason the `#my-training` row was
     re-anchored below rather than left. The People group tabs now carry their label and nothing
     else, and the label is copy, which is what the rest of this gate is for. */
  { sel: '.req-due',        pane: 'Admin → Training plan' },
  /* RE-ANCHORED 14 August 2026 — THE HOME PORT. This row named `#my-training`, the Your
     Training card on Home, and 00-DECISIONS.md D3 deleted that card: "There is no 'Your
     Training' card on Home". A row whose selector matches nothing is not a harmless leftover
     here — OWNED is an EXEMPTION list, so a dead row exempts nothing and quietly stops being
     the answer to "where is this changed?" for whatever replaced it.
     WHAT REPLACED IT is `#home-strip`, the one-line training mantel that D3 puts under the
     hero. It is the same kind of region for the same reason: `data-nostamp`, because what it
     prints is the count of what is LEFT and the next open requirement's title — training-plan
     data, not copy — and the owner is unchanged, which is why the pane below is unchanged.
     08-CONFORMANCE.md's parity checklist item 3 requires exactly this: every data region
     carries data-nostamp AND appears in this table naming who changes it. */
  { sel: '#home-strip',     pane: 'Admin → Training plan' },
  /* STAFF GOALS, 2 October 2026. A goal's NAME, its deadline line and the last update written
     against it are member RECORDS, not site copy: they are set in Admin › Add Goals and changed
     there, and an override here would let a director retype somebody's goal in the page while
     the row behind it said something else. Same footing as `.req-due` and `#home-strip` above.
     THESE FOUR MATCH NOTHING TODAY AND THAT IS THE POINT. The feature ships HIDDEN — nothing
     below renders until a super admin flips Goals for Members to Shown — so a dead row here is
     not the stale-exemption case the two notes above describe. It is the opposite: without them,
     the day he unveils the feature this gate turns red on four regions, under a name nobody
     would connect to a switch pressed in the admin panel. Written on the day the regions were,
     which is the only day anybody knows what they are for. */
  { sel: '.goal-title',    pane: 'Admin → Add Goals' },
  { sel: '.goal-meta',     pane: 'Admin → Add Goals — the deadline; the days left are computed' },
  { sel: '.goal-last',     pane: "the goal's own pop-up — whoever wrote the update" },
  { sel: '.goal-tlist',    pane: 'Admin → Add Goals' },
  /* THE NEXT-STEP CARD, 3 December 2026. The Training page's next-step card prints the
     same goal record as the four rows above — the goal's name in .goal-next-h, its
     deadline line in .goal-next-meta — under classes of its own, so it stood outside
     those rows and was reported unowned on every run while its siblings were owned.
     Same record, same owner; named here the day the editability report began
     printing in the standard check, which is what made the omission visible. */
  { sel: '.goal-next-h',   pane: 'Admin → Add Goals' },
  { sel: '.goal-next-meta', pane: 'Admin → Add Goals — the deadline; the days left are computed' },
  /* CORRECTED 11 August 2026. This row used to name "Admin → Training plan", and that was
     false: the plan editor sets a requirement's title, who it applies to and when it is due —
     it has never held the congratulation the block prints when everything is finished. Those
     words lived only in app.js as raw literals, so the honest answer to "where is this
     changed?" was nowhere, and the OWNED row is what stopped the gate saying so. The headline
     is now edb("app:paintMyTraining:all-done-head") and the div's data-nostamp is gone; the
     module links inside stay unstamped because a module's title is data. */
  /* RETIRED 14 August 2026. The .all-done finish card was cut by name — 00-DECISIONS.md D15,
     ruled twice: the headline "All Training Complete!", the three authored links and the
     records-note all went with it, and the word "complete" went with them. Nothing emits the
     selector now, so an OWNED row for it would be a rule about a state that cannot occur.
     The finished state it used to describe is asserted in ops/_probe_alldone.mjs instead, which
     was repointed the same day: the ring's tick and the Caveat line "You did it!".
  { sel: '.all-done', pane: '…' }, */
  /* TRANSCRIBED CONTENT IS OWNED — by the source it was transcribed from. The six
     initiatives are the public site's own words, and an override here would let the
     intranet and badgersupports.org tell a student two different things about the same
     initiative. So the answer to "where is this changed?" is a real place: the public page,
     after which modules/initiatives.json is re-transcribed and its provenance date moves.
     That is an owner, not an absence of one — and naming it here is what stops this gate
     reporting 46 defects nobody should fix. */
  { sel: '.init-card',      pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-links',     pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-lede',      pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-chips',     pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-where',     pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-sec',       pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-held',      pane: 'the public page, then re-transcribe modules/initiatives.json' },
  { sel: '.init-prov',      pane: 'modules/initiatives.json — the provenance line moves with the transcription' },
  /* L2-B · THE NOTICE PANEL IS OWNED BY THE FILE IT IS TRANSCRIBED FROM, and it is the one
     region in this table that must never become editable in the page: ops/build_public.mjs
     derives a SHA-256 of these exact bytes into the function bundle and netlify/lib/notice.mjs
     stores that digest against every acceptance, so an override here would let somebody agree
     to words the record does not name. Same words and same owner as #/module/legal, which
     still counts them under the generic `.card` bucket above — that bucket spans compliance
     and report as well and is not this task's to re-attribute. */
  { sel: '#notice-doc',     pane: "the document itself — edit it on #/module/legal in edit mode; the save is a new notice version, never a page override, because these bytes are hashed into every acceptance record" },
  /* UNLOCK, 10 August 2026 · THE LEGAL DOCUMENTS ARE EDITABLE AND STILL NOT OVERRIDABLE.
     `.legal-doc` is the card that draws the privacy notice, the Terms, the Accessibility
     Statement and the AI Use Policy on #/module/legal and #/module/ai-policy. It keeps its
     nostamp — a page override on these words would let a member agree to text the acceptance
     record does not name by digest — and it now has a REAL editor rather than an absence of
     one: in edit mode app.js's noticeInlineArm() turns each section into the notice editor's
     own fields and saves through adminSaveNotice, which merges three ways, mints a version and
     hands it to the existing publish flow. The owner named here is a control a Director can
     reach on the page they are reading. */
  { sel: '.legal-doc',      pane: 'the page itself → Edit this page (the save mints a notice version; publish it in Admin → Privacy notice and terms)' },
  /* A FACT ABOUT THIS ACCOUNT, not copy: which version they agreed to and when, read back from
     the acceptances table. Nothing can change it, and that is the guarantee rather than a gap —
     migration 008_acceptance makes the table append-only with a database trigger. The SENTENCE
     around it is editable: it is an edf() template carrying {version} and {date}, and
     gates/placeholders.mjs is what stops a rewrite dropping one. */
  { sel: '.notice-agreed',  pane: 'the acceptances table, which is append-only — the wording is the edf() template app:notice:agreed-on' },
  /* L3-B · Admin → Privacy notice and terms. Five regions, five real owners, and not one of
     them is "nothing can change it":
       · the headline is a COMPUTED PAIR OF NUMBERS in an edf() template — the sentence is
         editable copy under its own key, the numbers are read off the roster and the
         acceptances table. Exactly the arrangement .notice-agreed above records;
       · the two people lists are the roster's own names, changed on the roster;
       · a version's own line — its number, when it was minted, by whom, its fingerprint — is a
         fact about a stored revision, and the append-only store is the guarantee, not the gap;
       · a prior version's TEXT is owned by the revision it was saved as. Overriding it in the
         page would let somebody change words an acceptance record already names by digest,
         which is the same reason #notice-doc above must never become editable. */
  { sel: '.anot-head',      pane: 'computed from the roster and the acceptances table — the wording is the edf() template app:adminNotice:headline' },
  { sel: '.anot-out',       pane: 'Admin → People (the roster)' },
  { sel: '.anot-acc',       pane: 'the acceptances table, which is append-only' },
  { sel: '.anot-vers',      pane: 'the notice version store — append-only; a version is changed by saving a new one' },
  { sel: '.anot-doc',       pane: 'the stored revision itself — hashed into every acceptance record, so it may never be overridden in the page; the CURRENT wording is edited on #/module/legal or in the editor above, and saved as a new version' },
  /* An area's own cards are that directorate's data, edited on the area page itself under
     the placement rule. The owner is a real control on a real page, which is what this table
     is asking for — not "nothing can change it". */
  { sel: '.acard',          pane: 'the area page → Edit this page' },
  { sel: '.area-ed',        pane: 'the area page → Edit this page (this IS the editor)' },
  /* A resource IS a record — its name, description, hours, where and phone are facts about
     somebody else's service, kept in Wellness & Support's workbook. A page-level text
     override would be a second, weaker editor for the same fact, and the two would disagree
     the first time the workbook was re-imported. The owner is a real control on a real page:
     the resources pane, and the CSV round-trip beside it. Same reasoning as an event's
     record and the transcribed initiatives above. */
  { sel: '.rs-card',        pane: 'Admin → Resources (or the CSV round-trip)' },
  { sel: '#res-urgent',     pane: 'Admin → Resources — tick "pin it above the filter"' },
  /* The org's own three contacts. They are data in the same file as the resources and are
     edited in the same pane; they are nostamped for the same reason an event's record is. */
  { sel: '.rs-ours-list',   pane: 'Admin → Resources' },
  /* UNLOCK, 10 August 2026 — the fold that WRAPS that same list. Its summary is the list's own
     name and a count of it, so it is the resources pane's to change, exactly as the list is.
     It was being reported unowned only because the region the runs sit in is the <li>, not the
     <ul> named above it; same owner, named where the gate actually looks. */
  { sel: '.rs-fold-li',     pane: 'Admin → Resources' },
  /* A LINK TILE'S ADDRESS LINE, 11 November 2026. The tile's title is ed() copy and stamps
     as itself; the line under it (.lk-tile-s, and .lk-kid-s on the folded rows) is not copy
     — it is the entry's own `short` field, printed as the entry carries it. It is changed
     where the entry is changed: Admin → Links edits label, url, short and owner on the one
     row. A page-level override here would let the board show an address the entry behind
     it does not hold, which is the .rs-card reasoning again. The region stood unowned
     for as long as the board has drawn it — Session 12's DEF-2 record already names these
     runs as a standing finding — and the table was simply never told. */
  { sel: '.lk-tile',        pane: 'Admin → Links' },
  /* A ROSTER FACT IN A SENTENCE ABOUT THE READER. "You are signed in as Engagement Director,
     Engagement" is their own post, off the roster; the half of the line that is copy is the
     edt() template track:<id>:appliesTo and is editable there. Named here rather than left to
     the generic bucket because the answer to "where is this changed?" is a real place. */
  { sel: '.who-you-are',    pane: 'the EXEC workbook roster — the wording is the edt() template track:<track>:appliesTo' },
  /* THE BIOGRAPHY CARD'S MARGIN FACTS, 11 November 2026. The card (.person-bio — on a
     person's page, and again on My Account) is data-nostamp because its margin prints
     roster fields, not copy: Class of, Studying and Pronouns read expectedGrad, majors and
     pronouns off the person's record, and the biography in the body is the person's own
     words, written in the card itself. The facts are changed where the record is changed —
     Admin → People, or by the member in My Account. The labels are edt() copy
     (app:person:bio-*), named here as .who-you-are names its template. Same footing as
     `.person` above; the region stood unowned for as long as the card has been drawn, and
     the table was simply never told. On the gate's routes the card is exercised through
     My Account. */
  { sel: '.person-bio',     pane: 'the EXEC workbook roster — the margin facts; the biography is the person’s own, written in the card' },
  /* The initiatives' accessibility line is transcribed with everything else on that page —
     same owner as the six cards above, and it moves when the transcription does. */
  { sel: '.init-access',    pane: 'the public page, then re-transcribe modules/initiatives.json' },
  /* AN INITIATIVE ARTICLE'S OWN TITLE, 3 December 2026. The article view prints the
     initiative's name as a bare <h1 data-nostamp> — the only nostamp h1 the source
     emits — so the region had no class or id for this table to name and was reported
     as a region called ".". The title is the transcription's, like the cards and
     sections above: same owner, named by the element itself. */
  { sel: 'h1[data-nostamp]', pane: 'the public page, then re-transcribe modules/initiatives.json — an initiative article’s own title' },
  /* A DESIGN-SYSTEM ARCHETYPE SPECIMEN IS ILLUSTRATION, NOT CONTENT — ruled 2 August 2026,
     Q31-2 round 2. The style page renders one inert instance per archetype (a sticky, the
     pills, a tile, a confirm row) inside .ds-specimen — aria-hidden, disabled, wired to
     nothing — to SHOW the pattern beside its spec. Block ops (duplicate, reorder, hide)
     belong to the REAL instances a specimen depicts, never to the depiction: a duplicated
     illustration teaches nothing and a hidden one is a hole in the style page. The owner is
     a real place: archSpecimen() in app.js, which mirrors the real component and moves with
     it in the same session. `specimen: true` is the part the block-stamp count reads — the
     rows above are consulted for text runs only, so a bare entry here could not carry the
     exemption it exists to record. */
  { sel: '.ds-specimen',    pane: 'app.js archSpecimen() — a specimen mirrors the real component; change the component, then its specimen in the same session', specimen: true },
  /* V40 ADJUDICATION, 10 December 2026 (Connect audit set F3). The corrected auto-stamp
     branch reported these regions unowned; each is a record's own field or keyed copy
     drawn in a child span, with the named place to change it. They stand outside any
     data-nostamp region, so the gate consults this table for them only after the
     AUTO_SEL stamp test fails (see the leaf walk). */
  { sel: '.evr-title',      pane: 'Admin → Events — the event’s own name, on its record' },
  { sel: '.evr-kind',       pane: 'Admin → Events — the event’s type, on its record' },
  { sel: '.ev-hero-kicker', pane: 'keyed copy drawn in its span — edt ev:weekly-section:your-weekly-meeting, or the edf template ev:weekly-section:meets-weekly' },
  { sel: '.ev-hero-facts',  pane: 'Admin → Events — the weekly meeting’s place, on its record; the when-line is the edf template ev:wk:when' },
  { sel: 'details.ev-month', pane: 'Admin → Events — the month and its count are read off the event records it groups' },
  { sel: '.rw-close-h',     pane: 'Admin → Rewards — the badge’s name, in its definition; the frame is the edf templates app:rw:close-for and app:rw:close-count' },
  { sel: '#dp-head-meta',   pane: 'computed counts off the roster and the area’s own records; the shared label is the edt key area:wellness:meta:people' },
  { sel: '.dp-list',        pane: 'Admin → Links — the entry’s label, on the registry row (the .lk-tile reasoning)' },
  { sel: '.cites',          pane: 'the module’s own data — a citation’s label and address are changed with the module in Admin → Training' }
];

/* Navigation, layout and form furniture. Correctly not editable — recorded, never failed. */
const CHROME = [
  /* .area-tabs is a NAVIGATION control whose labels come from the area editor, not from the
     build — a director types them. It was being reported as two more hardcoded button labels
     the editor cannot reach, which is the opposite of true. */
  '.area-tabs',
  '.jump-list', '.filter-row', '.hdr-key', '.scope-note',
  '.grid', '.acct-grid', '.progress-line', '.avatar', '.seg', '.sub-nav', '.crumbs',
  '.pager', '.tbl-head', '.empty',
  /* UNLOCK, 10 August 2026 — `.sort-pick` and `.ord-pick` LEFT THIS TABLE. They were declared
     chrome when their labels were hardcoded strings nobody could reach; the label on a sorting
     button is the AUTHOR'S OWN bucket heading ("Approved Core Programs") and now carries the
     section's own edit key, so declaring it furniture would be the "opposite of true" this
     table's own .area-tabs entry warns about. */
  /* The tag buttons on a resource card, same reasoning as .area-tabs above: they are FILTER
     controls whose labels come from the workbook's own Config vocabulary, not from the build.
     Reporting them as hardcoded labels the editor cannot reach is the opposite of true — the
     place to change one is the workbook, and then a re-import. */
  '.rs-tags',
  /* A computed number. Rule 12's nostamp covers counts and positions precisely so that a
     number nobody typed is not offered to an editor as if it were copy. */
  '#res-count',
  /* The training's step rail. Every button's label is its POSITION in the module — "3" is not
     copy, and offering it to an editor would let somebody rename step 3 to "Step three" and
     leave the rail lying about where they are. Added 28 July 2026 with the compliance module
     routes: the rail only became visible to this gate when those routes did. */
  '.steps-rail',
  /* ---- UNLOCK, 10 August 2026 · THE COMPUTED RUNS THE EXERCISES AND THE JOB AIDS WRITE ----
     Every one of these is a sentence a MEMBER's own working produces — how many they placed,
     what the check said about the option they pressed, the description the builder assembled
     from three fields they filled in. The nostamp on them is new: it went on in the same edit
     that took the blanket nostamp OFF the prose around them, which is Rule 12 read the way it
     is written (counts, positions and progress numbers only). The WORDING of each of these
     sentences is editable where it is authored — `app:sort:right`, `app:sort:wrong`, the quiz
     and mail feedback spans, each under its own key — so what is refused here is pinning a
     result, never changing the words. */
  '.sort-count', '.sort-verdict', '.ord-verdict', '.ord-done', '.qz-n',
  '#ab-out', '#bl-out', '#hc-out', '#chk-count',
  '[data-mailsay]', '[data-maillinkout]', '[data-qzsay]',
  /* The forged envelope on a phishing exercise — folder, date, address, reply-to, to and cc.
     It is the ANSWER to the question printed under it, not copy: the address has to stay
     consistent with the `answer` index in the module's file, so it is changed there. */
  '.mail-meta', '.mail-det dl',
  /* Steps, minutes and "4 of 9 done" on a module card; the version-token values on the style
     page, which are read out of the live stylesheet. */
  '.mod-meta', '.ds-swatch-val', '.ds-swatch-name', '.ds-tier-tag', '.ds-arch-classes',
  /* "Showing 12 of 304 Resources" — the finder's own count, the same role as #res-count. */
  '#find-count', '#find-fon'
];

/* Repeating structures that ought to carry a block stamp, so they can be duplicated,
   reordered or hidden. A selector here that matches nothing ANYWHERE is itself reported —
   a check that cannot run must never read as a pass. */
const STAMPABLE = [
  /* THREE ENTRIES RETIRED, 11 November 2026 (DEF-2) - each had printed its own P2
     deadcheck on every run, the gate doing its job and nobody reading it, because the
     structure it named no longer renders anywhere:
       .sec, "a module section" - a module's sections are authored content blocks,
         rendered from the module's own sections by renderTrackModule; no element has
         carried the class since the module renderer was rebuilt.
       .card-dated.ev, "an event card" - re-anchored from .ev-card in Wave G (11 August
         2026) when eventCard() was deleted; the dated card is now components.js's
         dateCard, which emits .card-dated with no .ev, and nothing in the shipped
         source calls dateCard, so no route renders one. Re-add as '.card-dated' when
         dateCard renders again.
       .res-list li, "a job-aid row" - job aids render as cards (renderJobAids); the
         surviving .res-list is an area page's module list, whose rows are tiles -
         neither li elements nor job aids.
     Retired rather than re-anchored, because there is no current selector any of the
     three could honestly name. Calibration case 6 proves a future dead entry is still
     reported, so retiring one is a visible act, not a silencing. */
  /* RE-ANCHORED, 11 November 2026 (DEF-2) — the link row became the .lk-tile when the
     Links board was rebuilt, and this entry went on naming .link-item, so the stamp
     check matched nothing on any route and a tile that lost its stamp passed unseen;
     the gate said so itself, as a P2 deadcheck, on every run. Same repair Wave G made
     for .ev-card below. */
  { sel: '.lk-tile',      what: 'a link row' },
  { sel: '.card.dash',    what: 'a Home card' },
  { sel: '.area-card',    what: 'an area card' },
  { sel: '.contact-card', what: 'a contact card' },
  { sel: '.ann-item',     what: 'an announcement' },
  { sel: '.sticky',       what: 'a campus-resource note' }
];

/* Text that is a computed value is correctly not editable. */
const COMPUTED = [
  /^\d+(\.\d+)?%$/, /^\d+$/, /^\d+\s*(of|\/)\s*\d+$/i, /^[A-Z]{1,3}$/,
  /^\d{1,2}\s+\w+\s+\d{4}$/, /^\w{3}\s+\d{1,2}(,\s*\d{4})?$/,
  /^\d{1,2}:\d{2}\s*(am|pm)?$/i, /^[\d.]+\s*(kb|mb|hrs?|hours?|min)$/i,
  /^v?\d+\.\d+(\.\d+)?$/,                                           /* a version number */
  /* TWO MORE COUNTS, 3 December 2026 — both stood reported as unowned on every run
     because the patterns above are anchored and these carry their unit as a word:
     the People directory's count of itself ("48 of 48 people", #dir-count), and the
     shoutout form's live character counters ("80 characters left", #sh-who-left and
     #sh-text-left). A count nobody typed is not copy, whichever unit it wears. */
  /^\d+ of \d+ people$/, /^\d+ characters left$/
];

/* Dense inline controls: AA's floor is 24px, not 44. Holding these to 44 would report a
   defect that is not one, which is the same failure as missing a real one. */
const INLINE_CONTROL = /sticky-more|sub-arrow|popup-x|ann-x|btn-icon|link-btn|step-dot|qz-opt|who-drop|ct-edit|pw-toggle/;

/* ------------------------------------------------------------ COLOUR (static, no browser) */
function colourInventory() {
  const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ');   /* a banner is not a selector */
  const css = [
    ['intranet.css', strip(readFileSync(join(REPO, 'assets/css/intranet.css'), 'utf8'))],
    ['skills-guide.css', strip(readFileSync(join(REPO, 'assets/css/skills-guide.css'), 'utf8'))]
  ];
  const appJs = readFileSync(join(REPO, 'assets/js/app.js'), 'utf8');

  /* A selector carries meaning when its NAME says what the colour is for. Those are the
     ones that must be tokens: change what "done" looks like and every surface has to move
     together, which a literal cannot do. Kept deliberately tight — a loose pattern here is
     how the first version attributed the brand red to a comment banner. */
  const MEANS = /(^|[.#:\[-])(done|overdue|todo|danger|destructive|error|warn|success|urgent|locked|full|past|st-[a-z]|row-[a-z]|tone-[a-z]|tile-[a-z]|area-[a-z]|dir-[a-z]|evt-[a-z]|rank-[a-z]|level-[a-z]|status-[a-z])/i;

  const tokens = new Set();
  const lit6 = new Map(), lit3 = new Map();
  const meaningful = [];

  for (const [name, src] of css) {
    let m; const propRe = /(--[a-z0-9-]+)\s*:\s*(#[0-9a-f]{3,8}|rgba?\()/gi;
    while ((m = propRe.exec(src))) tokens.add(m[1]);

    const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
    let r;
    while ((r = ruleRe.exec(src))) {
      const sel = r[1].trim().replace(/\s+/g, ' ');
      if (!sel || /^@/.test(sel) || sel === ':root') continue;
      const hx = r[2].match(/#[0-9A-Fa-f]{3,6}\b/g) || [];
      hx.forEach(h => {
        const k = h.toUpperCase();
        (k.length === 7 ? lit6 : lit3).set(k, ((k.length === 7 ? lit6 : lit3).get(k) || 0) + 1);
        if (MEANS.test(sel)) meaningful.push({ file: name, sel: sel.slice(0, 52), hex: k });
      });
    }
  }
  const appHex = (appJs.match(/#[0-9A-Fa-f]{6}\b/g) || []).map(h => h.toUpperCase());
  return { tokens: [...tokens], lit6, lit3, appHex, meaningful };
}

/* ---------------------------------------------------------------------- run the browser */
const browser = await chromium.launch({ executablePath: CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const TABLE = [];
const BUTTONS = [];
const stampSeen = {};

try {
  await page.goto('file://' + PREVIEW);
  await page.waitForSelector('#in-user', { timeout: 15000 });
  await page.fill('#in-user', 'director@wisc.edu');
  /* Staged sign-in (pass 3 restyle): Continue advances the email stage, and only then is
     the password field visible to fill. Repair made 15 November 2026 with the editability
     audit, matching gates/render.mjs. */
  await page.click('#btn-signin');
  await page.waitForSelector('#in-pass', { state: 'visible', timeout: 15000 });
  await page.fill('#in-pass', '654321');
  await page.click('#btn-signin');
  await page.waitForSelector('#view', { timeout: 15000 });
  await page.waitForTimeout(900);

  for (const route of [...ROUTES, ...ADMIN_ROUTES]) {
    const isAdmin = ADMIN_ROUTES.includes(route);
    await page.evaluate(h => { location.hash = h; }, route);
    await page.waitForTimeout(1100);

    const got = await page.evaluate(({ owned, chrome, stampable, computed, inlineRe, autoSel }) => {
      const view = document.getElementById('view');
      if (!view) return null;
      const CRE = computed.map(s => new RegExp(s, 'i'));
      const INLINE = new RegExp(inlineRe);
      const rows = { editable: 0, owned: 0, unowned: 0, chrome: 0, computed: 0 };
      const unowned = [];

      const visible = el => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden';
      };
      const LEAF = 'h1,h2,h3,h4,p,li,td,th,summary,label,figcaption,dt,dd,blockquote,.ev-name,.ev-desc,.link-item,.qz-opt';
      view.querySelectorAll(LEAF).forEach(el => {
        if (!visible(el) || el.closest('.el-ui')) return;
        const text = (el.innerText || '').trim();
        if (!text || text.length < 2) return;
        if (el.querySelector(LEAF)) return;              /* its words live in a child we visit */

        if (el.hasAttribute('data-edit') || el.closest('[data-edit]') ||
            el.querySelector('[data-edit],[data-edit-img],[data-edit-icon]')) { rows.editable++; return; }
        /* V40 — data-cms is a second stamp kind, the style guide's own: a glossary term
           carries data-cms="glossary-dt-N" and is edited through that section's editor.
           dt and dd match no AUTO_SEL kind, so before this line the gate called every
           glossary run unowned although each carries its key on the element itself. */
        if (el.hasAttribute('data-cms')) { rows.editable++; return; }
        if (CRE.some(re => re.test(text))) { rows.computed++; return; }
        if (chrome.some(c => el.closest(c))) { rows.chrome++; return; }

        const ns = el.closest('[data-nostamp]');
        if (!ns) {
          /* V40 — the observer auto-stamps it ONLY if autoStampRun would: the element
             matches AUTO_SEL (read from app.js, above) and its own text is a run the
             observer can own — a contiguous run of at least two characters, or, where a
             child element carries its own words, a loose text node of its own to wrap.
             Anything else was never stamped, so it is unowned, not editable. */
          let ownText = '';
          let loose = false, childText = false;
          for (const n of el.childNodes) if (n.nodeType === 3) { ownText += n.nodeValue; if (n.nodeValue.trim()) loose = true; }
          for (const c of el.children) {
            if (c.tagName === 'svg' || c.tagName === 'BR') continue;
            if ((c.textContent || '').trim()) { childText = true; break; }
          }
          const stampable = !el.hasAttribute('data-noedit') && el.matches(autoSel) &&
            (childText ? loose : ownText.trim().length >= 2);
          if (stampable) { rows.editable++; return; }
          /* V40 — an unstampable run can still be OWNED: a record's own field (an event's
             name, a badge's name) is data with a named admin surface, exactly as a nostamp
             region's runs are. The OWNED table is consulted here too, after the stamp
             test, so this changes only rows the corrected branch newly reports. */
          const own2 = owned.find(o => el.closest(o.sel));
          if (own2) { rows.owned++; return; }
          rows.unowned++;
          const id = (typeof el.className === 'string' && el.className.trim())
            ? '.' + el.className.trim().split(/\s+/)[0]
            : el.tagName.toLowerCase();
          unowned.push({ region: id, text: text.slice(0, 46), auto: true });
          return;
        }

        const own = owned.find(o => el.closest(o.sel));
        if (own) { rows.owned++; return; }
        rows.unowned++;
        const id = ns.id ? '#' + ns.id
          : '.' + (typeof ns.className === 'string' ? ns.className.trim().split(/\s+/)[0] : 'svg');
        unowned.push({ region: id, text: text.slice(0, 46) });
      });

      /* block stamps, against the declared list. A declared specimen (OWNED, specimen: true)
         is an illustration of a pattern, not an instance of it — the block ops it "lacks"
         belong to the real instances only, so it is not counted as one. */
      const stamps = stampable.map(s => {
        const els = Array.from(view.querySelectorAll(s.sel)).filter(visible)
          .filter(e => !owned.some(o => o.specimen && e.closest(o.sel)));
        const stamped = els.filter(e => e.hasAttribute('data-block') || e.closest('[data-block-list]')).length;
        return { sel: s.sel, what: s.what, n: els.length, stamped };
      });

      /* buttons */
      const btns = [];
      view.querySelectorAll('button, a.btn, .btn, [role="button"], input[type="submit"]').forEach(el => {
        if (!visible(el) || el.closest('.el-ui')) return;
        /* CHROME APPLIES HERE TOO, and until 28 July 2026 it did not. The table's own
           .area-tabs entry says in terms that its labels "come from the area editor, not from
           the build" and that reporting them as hardcoded was "the opposite of true" — but
           the declaration was only consulted for TEXT RUNS, so the buttons it named went on
           being counted anyway. A declared exception that half the gate ignores is worse than
           no exception: it reads as settled and is not. Same rule, both places now. */
        if (chrome.some(c => el.closest(c))) return;
        const r = el.getBoundingClientRect();
        const cls = (typeof el.className === 'string' ? el.className : '').toString();
        btns.push({
          label: (el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 34),
          cls: cls.slice(0, 46),
          /* WAVE G — the size classes are the component library's now. btn-tiny (34px),
             btn-small (40px) and btn-big were renamed to btn-compact and btn-large and their
             intranet.css rules deleted; keying on the old spellings would have made this
             check report "only default" for ever without saying why. */
          size: /btn-compact/.test(cls) ? 'compact' : /btn-large/.test(cls) ? 'large' : 'default',
          inline: INLINE.test(cls),
          h: Math.round(r.height),
          labelEditable: !!(el.querySelector('[data-edit]') || el.hasAttribute('data-edit'))
        });
      });
      return { rows, unowned, stamps, btns };
    }, {
      owned: OWNED, chrome: CHROME, stampable: STAMPABLE,
      computed: COMPUTED.map(r => r.source), inlineRe: INLINE_CONTROL.source, autoSel: AUTO_SEL
    });

    if (!got) { find('P0', 'harness', 'no #view on ' + route, 'the route rendered nothing'); continue; }
    TABLE.push({ route, isAdmin, ...got.rows, unownedList: got.unowned });
    got.btns.forEach(b => BUTTONS.push({ route, ...b }));
    got.stamps.forEach(s => {
      const e = stampSeen[s.sel] = stampSeen[s.sel] || { what: s.what, n: 0, stamped: 0, routes: [] };
      e.n += s.n; e.stamped += s.stamped;
      if (s.n) e.routes.push(route);
    });
  }
} catch (e) {
  find('P0', 'harness', 'editable.mjs did not finish', String(e).split('\n')[0].slice(0, 160));
} finally {
  await browser.close();
}

/* ------------------------------------------------------- THE STANDALONE PAGES
   Added 3 December 2026 (the editability fix). Five pages stand alone — application
   status, the account-setup invite, leadership onboarding, the form attachment and
   the exit survey. They are not routes in the preview and carry no edit layer: their
   words reach the copy editor through the copy index itself (repo/assets/js/
   page-text.js is their door), so this walk measures them against the index rather
   than against stamps. Each page is opened on its own; its /api calls fail on a
   file:// address, so what paints is the shell and the page's own fallback states —
   precisely the wording that stood outside the copy system. A visible run counts as
   editable when it IS a keyed wording for that page (filed under its own route id
   in the index, or site-wide), or when the element declares itself a composite —
   data-copy-composite naming the keys its parts are stamped from, with nothing
   between the parts but data the page computed (an address, a count). Anything
   else is UNOWNED and counted with the member-facing findings below: these pages
   face applicants and members exactly as the routes do. The pages' server-driven
   states (an application's record, a survey's questions) are data and the form
   words behind them, owned where the routes' data is owned; they cannot paint
   here and are not what this walk claims to measure. */
const STANDALONE = [
  { file: 'application-status.html', route: 'application-status' },
  { file: 'invite.html', route: 'invite' },
  { file: 'onboarding.html', route: 'onboarding' },
  { file: 'form-file.html', route: 'form-file' },
  { file: 'exit-survey.html', route: 'exit-survey' },
];
const SA_TABLE = [];
try {
  const idxJs = readFileSync(join(REPO, 'assets/js/copy-index.js'), 'utf8');
  const txtJs = readFileSync(join(REPO, 'assets/js/copy-text.js'), 'utf8');
  const b2 = await chromium.launch({ executablePath: CHROMIUM });
  const p2 = await b2.newPage({ viewport: { width: 1280, height: 900 } });
  for (const sa of STANDALONE) {
    await p2.goto('file://' + join(REPO, sa.file));
    await p2.addScriptTag({ content: idxJs });
    await p2.addScriptTag({ content: txtJs });
    /* page-text's own wait is 1200ms at most, and the pages paint their fallback
       states as soon as their /api calls fail; 1800ms covers both with room. */
    await p2.waitForTimeout(1800);
    const got = await p2.evaluate(({ route, page, computed }) => {
      const CRE = computed.map(s => new RegExp(s, 'i'));
      const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
      const full = {};
      const entries = window.__COPY_INDEX__ ? window.__COPY_INDEX__.onRoute([route]) : [];
      const long = (window.__COPY_TEXT__ && window.__COPY_TEXT__.t) || {};
      entries.forEach(e => { full[e.key] = long[e.key] || e.text; });
      const keyed = new Set(Object.values(full).map(norm));
      const visible = el => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden';
      };
      const LEAF = 'h1,h2,h3,h4,p,li,td,th,summary,label,figcaption,dt,dd,blockquote';
      const rows = { editable: 0, unowned: 0, computed: 0 };
      const unowned = [];
      document.querySelectorAll(LEAF).forEach(el => {
        if (!visible(el)) return;
        const text = norm(el.innerText);
        if (!text || text.length < 2) return;
        if (el.querySelector(LEAF)) return;
        if (CRE.some(re => re.test(text))) { rows.computed++; return; }
        const comp = el.getAttribute('data-copy-composite');
        if (comp) {
          let rest = text, okAll = true;
          for (const k of comp.split(/\s+/).filter(Boolean)) {
            const part = norm(full[k]);
            if (!part) { okAll = false; break; }
            const i = rest.indexOf(part);
            if (i < 0) { okAll = false; break; }
            rest = (rest.slice(0, i) + ' ' + rest.slice(i + part.length)).trim();
          }
          if (okAll && (!rest || CRE.some(re => re.test(rest)))) { rows.editable++; return; }
          rows.unowned++; unowned.push({ region: page, text: text.slice(0, 46) }); return;
        }
        if (keyed.has(text)) { rows.editable++; return; }
        rows.unowned++; unowned.push({ region: page, text: text.slice(0, 46) });
      });
      const btns = [];
      document.querySelectorAll('button, a.btn, input[type="submit"]').forEach(el => {
        if (!visible(el)) return;
        const label = norm(el.innerText || el.value);
        if (!label) return;
        btns.push({ label, labelEditable: keyed.has(label) });
      });
      return { rows, unowned, btns };
    }, { route: sa.route, page: sa.file, computed: COMPUTED.map(r => r.source) });
    SA_TABLE.push({ route: sa.file, isAdmin: false, owned: 0, chrome: 0, ...got.rows, unownedList: got.unowned });
    got.btns.forEach(b => BUTTONS.push({ route: sa.file, cls: '', size: 'default', inline: false, h: 0, ...b }));
  }
  await b2.close();
} catch (e) {
  find('P0', 'harness', 'the standalone pages were not walked', String(e).split('\n')[0].slice(0, 160));
}

/* -------------------------------------------------------------------------- verdicts */

/* 1. member-facing content nothing can change */
const byRegion = new Map();
TABLE.filter(t => !t.isAdmin).forEach(t => t.unownedList.forEach(d => {
  const key = (d.auto ? 'auto:' : '') + d.region;
  const e = byRegion.get(key) || { n: 0, sample: d.text, routes: new Set(), auto: !!d.auto, region: d.region };
  e.n++; e.routes.add(t.route); byRegion.set(key, e);
}));
[...byRegion.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([key, v]) => {
  /* V40 — two sentences for two different defects: a run inside a nostamp region nothing
     owns, and a run outside one that the observer's AUTO_SEL never stamps. The second
     sentence is new with the corrected auto-stamp branch; the first is unchanged, and
     gates/cal_editable.mjs's link-row case reads it. */
  if (v.auto) {
    find('P1', 'unowned', v.n + ' run(s) of member-facing text in ' + v.region + ' match no kind the observer stamps, so no editor reaches them',
      [...v.routes].slice(0, 3).join(' ') + ' · e.g. "' + v.sample + '"');
  } else {
    find('P1', 'unowned', v.n + ' run(s) of member-facing text in ' + v.region + ' sit in a nostamp region with no editor',
      [...v.routes].slice(0, 3).join(' ') + ' · e.g. "' + v.sample + '"');
  }
});
/* The standalone pages, on their own line for the same reason: their unowned runs are
   not in a nostamp region — they are words the copy index does not hold at all. */
const saByPage = new Map();
SA_TABLE.forEach(t => t.unownedList.forEach(d => {
  const e = saByPage.get(d.region) || { n: 0, sample: d.text };
  e.n++; saByPage.set(d.region, e);
}));
[...saByPage.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([page, v]) => {
  find('P1', 'unowned', v.n + ' run(s) of text on the standalone page ' + page + ' are not in the copy system',
    'e.g. "' + v.sample + '"');
});
const adminUnowned = TABLE.filter(t => t.isAdmin).reduce((n, t) => n + t.unownedList.length, 0);
if (adminUnowned) {
  find('P2', 'unowned-admin', adminUnowned + ' run(s) of admin-panel text are not editable',
    'recorded, not failed — the panel is tooling, not content');
}

/* 2. block stamps */
Object.entries(stampSeen).forEach(([sel, v]) => {
  if (!v.n) { find('P2', 'deadcheck', 'the block-stamp check for ' + v.what + ' matched nothing on any route', 'selector "' + sel + '"'); return; }
  if (v.stamped < v.n) {
    find('P1', 'noblock', v.what + ' carries no block stamp — ' + (v.n - v.stamped) + ' of ' + v.n + ' instances cannot be duplicated, reordered or hidden',
      sel + ' · ' + v.routes.slice(0, 3).join(' '));
  }
});

/* 3. colour */
const col = colourInventory();
const n6 = [...col.lit6.values()].reduce((a, b) => a + b, 0);
const n3 = [...col.lit3.values()].reduce((a, b) => a + b, 0);
find('P2', 'colour', n6 + ' six-digit colour literal(s) across ' + col.lit6.size + ' distinct values (plus ' + n3 + ' short-form and ' + col.appHex.length + ' in app.js) sit against ' + col.tokens.length + ' custom properties',
  'most used: ' + [...col.lit6.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, n]) => h + '×' + n).join(' · '));
if (col.meaningful.length) {
  const byHex = new Map();
  col.meaningful.forEach(m => { const e = byHex.get(m.hex) || new Set(); e.add(m.sel); byHex.set(m.hex, e); });
  find('P1', 'colourmeaning', col.meaningful.length + ' colour literal(s) across ' + byHex.size + ' values carry meaning and are not tokens, so the theme editor cannot reach them',
    [...byHex.entries()].slice(0, 6).map(([h, s]) => h + ' in ' + [...s][0]).join(' · '));
}

/* 4. buttons */
const noLabel = BUTTONS.filter(b => !b.labelEditable && b.label);
const short = BUTTONS.filter(b => b.h > 0 && (b.inline ? b.h < 24 : b.size === 'default' && b.h < 44));
if (noLabel.length) {
  const uniq = [...new Set(noLabel.map(b => b.label))];
  /* SAY WHAT WAS NOT LISTED. This printed the first 8 of `uniq` and stopped, with nothing to
     say there were more — so a phase that added three new unkeyed labels showed a number going
     up and a list that had not changed, and the only way to find the new ones was to guess.
     A bounded report that does not name its bound reads as a complete one. Fixed 31 July 2026.
     Set EDITABLE_ALL=1 to print every label. */
  const shown = process.env.EDITABLE_ALL ? uniq : uniq.slice(0, 8);
  find('P1', 'btnlabel', noLabel.length + ' control(s) across ' + uniq.length + ' distinct labels have a hardcoded label the editor cannot reach',
    shown.join(' · ') + (uniq.length > shown.length ? '  (+' + (uniq.length - shown.length) + ' more — EDITABLE_ALL=1 to list them)' : ''));
}
if (short.length) {
  const uniq = [...new Set(short.map(b => '"' + b.label + '" ' + b.h + 'px'))];
  find('P2', 'btnsize', short.length + ' control(s) render under the target-size floor for their kind',
    uniq.slice(0, 6).join(' · '));
}
const sizes = [...new Set(BUTTONS.map(b => b.size))];
if (sizes.length < 3) {
  find('P2', 'btnscale', 'only ' + sizes.length + ' button size class(es) are actually rendered: ' + sizes.join(', '),
    'the stylesheet declares more — Phase 2 explains why, and Phase 4 sets the scale');
}

/* ---------------------------------------------------------------------------- output */
if (process.env.EDITABLE_TABLE) {
  const line = t => t.route.padEnd(28) + String(t.editable).padStart(6) + String(t.owned).padStart(7) +
    String(t.unowned).padStart(9) + String(t.chrome).padStart(8) + String(t.computed).padStart(6);
  console.log('\nROUTE                        edit  owned  UNOWNED  chrome  comp');
  TABLE.filter(t => !t.isAdmin).forEach(t => console.log(line(t)));
  console.log('  -- standalone pages (measured against the copy index) --');
  SA_TABLE.forEach(t => console.log(line(t)));
  console.log('  -- admin (tooling, not counted as defects) --');
  TABLE.filter(t => t.isAdmin).forEach(t => console.log(line(t)));
  const sum = (k, f) => [...TABLE, ...SA_TABLE].filter(f).reduce((n, t) => n + t[k], 0);
  const mem = t => !t.isAdmin;
  console.log('MEMBER-FACING TOTAL'.padEnd(28) + String(sum('editable', mem)).padStart(6) + String(sum('owned', mem)).padStart(7) +
    String(sum('unowned', mem)).padStart(9) + String(sum('chrome', mem)).padStart(8) + String(sum('computed', mem)).padStart(6));
  console.log('\nBUTTONS: ' + BUTTONS.length + ' controls · sizes in use: ' + sizes.join(', ') +
    ' · ' + BUTTONS.filter(b => b.labelEditable).length + ' with an editable label\n');
  /* V40 — EDITABLE_ALL=1 also prints every unowned run, route by route. The grouped
     findings name a region and one sample; adjudicating a row (key it, declare it owned,
     or exempt it) needs the row itself, and a bounded report that does not name its rows
     reads as a complete one — the same fault the btnlabel list was fixed for above. */
  if (process.env.EDITABLE_ALL) {
    console.log('UNOWNED ROWS (member-facing):');
    TABLE.filter(t => !t.isAdmin).forEach(t => t.unownedList.forEach(d =>
      console.log('  ' + t.route + ' · ' + d.region + (d.auto ? ' [no-stamp-kind]' : ' [nostamp]') + ' · "' + d.text + '"')));
    console.log('UNOWNED ROWS (standalone pages):');
    SA_TABLE.forEach(t => t.unownedList.forEach(d =>
      console.log('  ' + t.route + ' · ' + d.region + ' · "' + d.text + '"')));
  }
}

if (!F.length) console.log('no findings');
const order = { P0: 0, P1: 1, P2: 2 };
F.sort((a, b) => order[a.sev] - order[b.sev]);
F.forEach(f => console.log(f.sev + ' [' + f.code + '] ' + f.what + (f.detail ? '  — ' + f.detail : '')));
console.log('\n' + F.length + ' findings (' + F.filter(f => f.sev === 'P0').length + ' P0, ' +
  F.filter(f => f.sev === 'P1').length + ' P1, ' + F.filter(f => f.sev === 'P2').length + ' P2)');
console.log((TABLE.length + SA_TABLE.length) + ' routes inventoried, ' + BUTTONS.length + ' controls');
