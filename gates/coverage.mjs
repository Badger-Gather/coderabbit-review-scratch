/* coverage.mjs — no phase leaves a string without a key.

   Nicholas edits the copy sheet AFTER Phase 16 and the phases queued behind it, not phase by
   phase. That makes one thing matter more than anything else in this file: the export at the
   end has to be complete. A string written in Phase 12 with no key is not a late row, it is a
   sentence that never reaches him and stays as a model wrote it for a year.

   Re-running the export every phase would not catch it either — the export can only offer what
   carries a key, so an unkeyed string is invisible to the very tool that would have surfaced
   it. The check has to be on the WRITING, not on the exporting.

   So: this gate fails a phase for adding build-written copy that no wrapper claims. Run it at
   the end of every phase, alongside verify_v8. When it is green, the final export is provably
   complete rather than hopefully complete.

     node gates/coverage.mjs            # BSI_ROOT overrides the package root
     COVERAGE_LIST=1 node gates/coverage.mjs     # print every uncovered string
     node gates/coverage.mjs --write-baseline    # re-cut the baseline to what is measured now
                                                 # (a deliberate act, with a reason — see the
                                                 # ratchet at the foot of this file)

   A gate's result is its stdout, not its exit code.

   WHAT COUNTS AS COVERED
   ----------------------
   app.js / editor.js   ed · edt · edb · edbh · edth · edf · edfb · fmt
   Code.gs              fmt
   index.html           a data-edit attribute on the element holding the words
   modules/*.json       everything — a JSON leaf is keyed by its path, so it cannot go missing

   WHAT IS EXCLUDED, AND WHY EACH ONE
   ----------------------------------
   Every exclusion below is a category, never a list of specific strings. A list of known-good
   names is the mistake this project has already paid for four times; it goes stale silently and
   the gate keeps passing.

     demo fixtures        seed() / seedEvents() / seedAreaContent() — test data, not site copy
     DOM + storage args   a selector handed to querySelector is not a sentence
     structural props     country / code / type / id and friends hold values, not words
     iCalendar fields     UID:, DTSTAMP:, SUMMARY: are protocol
     comments             prose, but nobody reads it on the site
*/
import { readFileSync, existsSync, writeFileSync } from 'fs';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const ROOT = process.env.BSI_ROOT || '.';
/* Kept as a literal for the same reason honest.mjs demands literal ROUTES lists: a list built
   by reading the directory drops to whatever happens to be on disk, so deleting a backend file
   would make the uncovered count go DOWN and read as an improvement. Adding a backend file
   means adding it here in the same edit. */
const BACKEND_FILES = [
  'netlify/functions/api.mjs',
  'netlify/actions/content.mjs',
  'netlify/actions/events.mjs',
  'netlify/actions/people.mjs',
  'netlify/actions/training.mjs',
  /* THE ORG CHART, 5 October 2026 (ORG-2) — added in the same edit as the file, by the rule above. */
  'netlify/actions/org.mjs',
  /* STAFF GOALS, 2 October 2026 — added in the SAME EDIT as the file, by the rule the comment
     above states. Seven actions and fourteen sentences; without this line every one of them
     would have been outside the corpus and the final copy export would have been missing the
     refusals a director meets most often.
     `netlify/actions/usage.mjs` IS STILL ABSENT FROM THIS LIST and that is a gap, not a
     decision — it arrived on 16 September and this list was not touched. It is left alone here
     rather than added quietly: adding it would raise the uncovered count, and this baseline may
     only ever go DOWN. Named so the next person to read this list sees it. */
  'netlify/actions/goals.mjs',
  /* WHO'S THAT BADGER? AND THE SHARED REWARDS, 3 October 2026 — added in the same edit as the
     files, by the rule above. */
  'netlify/actions/peoplequiz.mjs',
  'netlify/actions/rewards.mjs',
  'netlify/actions/recognition.mjs',
  /* AM4-1, his fourth addendum (4 October 2026): "the coverage gate reads every pop-up's strings,
     including those that appear only after an interaction". A server refusal is one of those — it is
     drawn into the pop-up only after somebody presses Check or Save. Badger Compass's action file
     arrived on 4 October with every message already keyed (0 new), usage.mjs closes the gap the note
     above names (0 new, measured), and newsletters.mjs's seven import refusals were keyed in the same
     edit that put it here. */
  'netlify/actions/compass.mjs',
  'netlify/actions/newsletters.mjs',
  'netlify/actions/usage.mjs',
  /* THE FILES SECTION, 24 November 2026 — added in the same edit as the file, by the rule
     above. The file carries no member-facing sentences of its own (0 new): filesList answers
     with data, and every word the section shows is keyed in the client. */
  'netlify/actions/files.mjs',
  /* ISSUE REPORTS, 7 October 2026 (REPORTS-7OCT) — added in the same edit as the file, by the rule above. */
  'netlify/actions/reports.mjs',
  /* RESOURCE SUGGESTIONS, 20 October 2026 (SUGGEST-20OCT) — added in the same edit as the file, by the rule above. Its
     refusals are keyed (srv:suggest:*) where they are written. */
  'netlify/actions/suggestions.mjs',
  /* WELCOME-EMAIL, 9 October 2026 — added in the same edit as the file, by the rule above. Its refusals are keyed
     (srv:mail:*) where they are written. */
  'netlify/actions/mail.mjs',
  /* EMAIL-OPENS, 16 October 2026 (addendum 14) — added in the same edit as the file, by the rule above. Its refusals
     are keyed (srv:opens:*) where they are written. */
  'netlify/actions/opens.mjs',
  /* ACCOUNT INVITATIONS, 21 October 2026 (INVITE-21OCT) — added in the same edit as the file, by the rule above. Its
     refusals are keyed (srv:inv:*) where they are written. */
  'netlify/actions/invites.mjs',
  /* THE EXIT SURVEY, 29 November 2026 — added in the same edit as the file, by the rule above. */
  'netlify/actions/exitsurvey.mjs'
];
/* THE PAGE AND UI SCRIPTS, AD4OCT-2 (his brief of 4 October 2026: "every authored word editable by
   key"). events.js draws the Events page, the event and weekly-meeting pop-ups, the event wizard and
   the five Events admin screens; ui/*.js draws the shell, the shared components and the wizard
   frame. None was scanned, so 561 strings could go unkeyed with this gate green — 492 in events.js
   alone, which INT-307 named. Listed literally for the reason BACKEND_FILES is. */
const PAGE_FILES = [
  'repo/assets/js/pages/events.js',
  'repo/assets/js/ui/components.js',
  'repo/assets/js/ui/shell.js',
  'repo/assets/js/ui/router.js',
  'repo/assets/js/ui/dom.js',
  /* AD4OCT-2b, closed by AM4-1 (4 October 2026): the Skills Guide module keys its words through its own
     map (KEY MAPS, in scanJs), and its last loose words — the quick check's verdicts, the announcements,
     the overview sentence — joined that map in the same edit that put the file here. */
  'repo/assets/js/module-skills.js'
];
const LIST = !!process.env.COVERAGE_LIST;
const findings = [];

/* ------------------------------------------------------------------- shared classification */
const CODEY = [
  /^[a-z][a-zA-Z0-9]*$/, /^[a-z0-9-]+(\s+[a-z0-9-]+)*$/, /^[#.[]/,
  /^(https?:|mailto:|tel:|data:|\/|\.\/)/,
  /^[A-Za-z0-9_.-]+\.(png|jpg|jpeg|svg|gif|webp|json|js|css|html|ics|csv)$/,
  /^[\d\s%:+.,#·—-]*$/, /^[a-z]+([A-Z][a-z]*)+$/, /^[a-z]+(_[a-z]+)+$/,
  /^[a-z-]+:[a-z0-9 :-]*$/,
  /* Widened 1 Aug 2026 with the campus map, which is keyboard-operable: SC 2.1.1 wants arrows
     and Home/End bound, and a KeyboardEvent.key name is an identifier the browser defines, not
     copy anybody translates. Widening the category is what this file's own advice asks for —
     the alternative is a growing list of exceptions, which is the thing it warns against. */
  /* HEAD joined GET and POST on 16 Oct 2026 (EMAIL-OPENS): the open-count picture answers both, and an HTTP method is
     protocol, not copy. */
  /^(true|false|null|undefined|GET|HEAD|POST|utf-8|UTF-8|Escape|Enter|Tab|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Home|End|PageUp|PageDown)$/i,
  /* A CSS media-query string and a CSS transform fragment. Both are code the browser parses. A breakpoint may carry a
     decimal — `(max-width: 599.98px)`, the stylesheet's own phone breakpoint, read by the org chart (ORG-3). */
  /* `pointer` and `hover` joined 20 Oct 2026 (SHARE): a phone is told apart by `(pointer: coarse)`. */
  /^\((prefers-|min-|max-|orientation|pointer|hover|any-pointer|any-hover)[a-z-]*:\s*[a-z0-9.-]+\)$/i,
  /* A DOMException's name — `AbortError` is what the share sheet answers when somebody closes it (SHARE, 20 Oct 2026).
     The browser defines these names; nobody translates them. */
  /^[A-Z][a-zA-Z]*Error$/,
  /^[a-z%]*\)?\s*(scale|translate|rotate|matrix|translate3d)\($/i,
  /^\d{4}-\d{2}-\d{2}/, /^[A-Z][a-z]+\/[A-Z]/,
  /^(UID|DTSTAMP|DTSTART|DTEND|SUMMARY|LOCATION|DESCRIPTION|BEGIN|END|VERSION|PRODID|CALSCALE|METHOD):/,
  /* A run of CSS lengths — an IntersectionObserver rootMargin, a margin shorthand. "100% 0px" is two
     "words" to the test below and is code the browser parses (INT-362, 3 Oct 2026). */
  /^-?[\d.]+(px|rem|em|%|vh|vw)?(\s+-?[\d.]+(px|rem|em|%|vh|vw)?)+$/,
  /* Two kinds of protocol data, 16 Oct 2026 (EMAIL-OPENS): a base64 run with no spaces (the open-count picture's bytes),
     and an HTTP header value that is a comma list of lower-case directives ("no-store, no-cache, must-revalidate"). */
  /^[A-Za-z0-9+/]{24,}={0,2}$/,
  /^[a-z-]+(=\d+)?(,\s*[a-z-]+(=\d+)?)+$/,
  /* An identifier's prefix, 24 Oct 2026 (EMAIL-LOG): the Email ID is "CM-" and twelve hex digits, matched by people
     typing it back, so a key on the prefix would let an edit break every ID already sent. */
  /^[A-Z]{2,4}-$/,
  /* An environment variable's name: Health names each setting a connection needs, with whether it is
     present, and the name is Netlify's identifier, not copy anybody translates. */
  /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)+$/
];
const isCopy = t => {
  const s = String(t).trim();
  t = String(t);
  if (s.length < 2 || s.length > 400) return false;
  if (/[<>]/.test(s) && /<\/?[a-z]/i.test(s)) return false;      // a markup blob, not a sentence
  /* A piece of an attribute, not a sentence. `'" data-edit-img="'` is how this codebase
     assembles markup, and without this the gate reports 200 of them and buries the eight
     real findings underneath. Anchored on quote-and-equals, which prose does not do. */
  if (/=["']/.test(t) || /["']\s*$/.test(t) || /^\s*["']/.test(t)) return false;
  if (/\b(data-[a-z-]+|aria-[a-z-]+|class|id|href|src|role|type)=/.test(t)) return false;
  if (CODEY.some(re => re.test(s))) return false;
  if (!/[A-Za-z]{2}/.test(s)) return false;
  const w = s.split(/\s+/);
  return w.length >= 2 || (/^[A-Z]/.test(s) && s.length > 2);
};

const API_CALLS = new Set([
  'querySelector', 'querySelectorAll', 'getElementById', 'getElementsByClassName',
  'getElementsByTagName', 'closest', 'matches', 'createElement', 'createElementNS',
  'setAttribute', 'getAttribute', 'removeAttribute', 'hasAttribute',
  'addEventListener', 'removeEventListener', 'dispatchEvent',
  'getItem', 'setItem', 'removeItem', 'add', 'remove', 'toggle', 'contains',
  'getPropertyValue', 'setProperty', 'execCommand', 'open', 'getRange', 'getSheetByName',
  /* A Unicode form name handed to String.prototype.normalize ("NFD") is protocol, not a sentence. Joined 9 October
     2026 with the name-matched upload (SOCIAL-LINKS), whose name fold strips accents in both halves. */
  'normalize',
  /* A literal looked for in a list is the value the list holds, not a sentence: the website sends the chosen option
     "Other" under its own spelling, and the answer view finds it by that spelling (wfaAnswerOf). Joined 24 October
     2026 with the application forms. */
  'indexOf'
]);
/* `style` and `day` joined 4 October 2026 with the page scripts: a style string is CSS the browser
   parses ("padding:var(--s2) var(--s3)" read as copy), and `day` holds a stored weekday value —
   events.js's weekly-meeting record saves "Monday", and a key on it would let an edit change data. */
const STRUCT_PROPS = new Set(['country', 'region', 'city', 'tz', 'locale', 'code', 'mime',
  'type', 'method', 'charset', 'id', 'cls', 'sel', 'tag', 'icon', 'src', 'href', 'style', 'day']);
/* edbh/edth added 1 August 2026 with the Title Case pass. They are edb/edt for the case where
   the label IS a heading — same stamp, same key, tcHead() applied on the way out. A new seam
   that this gate does not know about reads as 38 newly-uncovered strings, which is what
   happened the first time this ran. */
/* fmtSrv and fmtSrvM joined the wrappers with the WF265 assembly (3 December 2026).
   fmtSrv is fmt's server half (netlify/lib/srvtext.mjs): backend modules alias it
   (const fmt = fmtSrv) or, in kbAlertDraw, call it by its own name, and fmtSrvM is
   the Mail Center Mock's twin of it in app.js. Both take an srv: key and a built-in
   template, exactly as fmt does - a seam this gate did not know about read every new
   srv: sentence as unkeyed, the edbh/edth case above again. */
const WRAPPERS = ['ed', 'edt', 'edb', 'edbh', 'edth', 'edf', 'edfb', 'fmt', 'fmtSrv', 'fmtSrvM'];
const FIXTURES = ['seed', 'seedEvents', 'seedAreaContent',
  /* FORM SYNC, 30 November 2026 — fsyMStore seeds the Form Sync Mock's demo store: three
     fictional form events and the answers they carried. Test data, exactly as seedEvents()'
     event names are; none of it is a string anybody reviews. */
  'fsyMStore',
  /* STAFF GOALS, 2 October 2026 — the fourth seed, added in the same edit as the function.
     It writes the demo's own goals against the demo's own fictional roster; the titles, the
     Information sentences and the update notes are test data, exactly as seedEvents()' event
     names are, and none of them is a string anybody reviews. */
  'seedGoals',
  /* ANNOUNCEMENTS & NEWSLETTERS, 3 October 2026 — the demo's one fictional email, added in the
     same edit as the function. Its subject, summary and highlights are test data standing in
     for what the leaders mailing list sends; the real ones are the email's own words. */
  'seedNewsletters',
  /* THE PEOPLE QUIZ, 3 October 2026 — the demo's drawn faces and its seeded leaderboard, added in
     the same edit as the functions. mockFace() writes SVG markup, not words; seedPeopleQuiz()
     writes fictional answer rows. Neither is a string anybody reviews. */
  'mockFace', 'seedPeopleQuiz', 'seedQuizProfiles',
  /* WEBSITE FORMS, 20 October 2026, and APPLICATION FORMS, 24 October 2026 — the demo's fictional answers to the
     public website's forms. mockWsSeeds() writes the made-up workshop request, feedback, email-list sign-up, staff
     and volunteer applications and recommendation letter that the Mock's Website Forms page lists; their column
     labels copy the website's own questions and their answers are invented people. Test data, as seedEvents' are. */
  'mockWsSeeds',
  /* PROJECT-DASHBOARD, 12 November 2026 — the demo board's seed, added in the same edit as the
     function. mpjState writes the five fictional deliverables the preview board opens with;
     their names and descriptions are test data, as seedEvents' are. */
  'mpjState'];
/* GENERATED DATA IS NOT BUILD-WRITTEN COPY. FIELD_REGISTRY is a mirror of the backend's field
   registry, emitted by a generator so demo mode can answer the same question the server does.
   Its labels and help text are real words a person reads — but they are OWNED by the backend,
   and wrapping them in an editor key here would let somebody change a column heading in the
   browser while the parser kept reading the old one. The gate's own advice for a case like
   this is to widen a category rather than keep a list of excused strings, so that is what
   this is: a named span whose contents belong to another file. */
/* MIRRORED is the same category arriving a second time, and that is why this is a category
   rather than a list of two: it holds the values app.js must produce IDENTICALLY to
   netlify/lib/fields.mjs — the canonical graduation terms that get WRITTEN into a profile,
   and the prefixes the backend emits verbatim in an upload's tidy list. Added 31 July 2026
   with the demo roster import. */
/* GRANT_CATALOGUE is the third arrival of the same category, mirrored from
   netlify/lib/grants.mjs. A permission's label and note are words a person reads AND they are
   owned by the server: an editor key here would let somebody rename "Post and edit events" in
   the browser while the backend went on honouring the id underneath. Added 31 July 2026 with
   Q24. */
/* AREA_TITLES is the fourth arrival of the same category, mirrored from `AREAS` in
   netlify/lib/store.mjs, and it is the clearest case of the four. From 12 August 2026 the
   roster upload assigns a directorate when the Directorate cell matches one of these five
   strings EXACTLY (Nicholas's ruling; REBUILD/00-ARCHITECTURE.md §7.3). An editor key here
   would let a director retitle "Wellness & Support" in the browser and, by doing so, silently
   stop every spreadsheet that spells it the old way from assigning anything — copy editing a
   value that is really a matching rule. The five titles are edited where they are owned:
   repo/modules/registry.json, from which gates/drift.mjs checks this array on every run.
   AREA_TITLE_LIST is the line below it — the same five titles joined into "…, or …" for the
   one sentence that has to name them. Its joiner is a COMPUTED VALUE substituted into a keyed
   sentence (`srv:import:area-not-set`), which is the half that IS editable; a computed value
   is never overridable, by the standing ruling on editable copy.
   AREA_IDS is not listed because ids are not words anybody reads. */
/* EDIT_LABELS is the FIFTH arrival of the same category, and it is the one case in the set where
   an editor key is not merely wrong but IMPOSSIBLE. It is app.js's mirror of the LABEL map in
   netlify/lib/editlog.mjs — the words the change log prints for each action — and three things
   about it are settled elsewhere: ops/p5_editlog.mjs requires the two maps to be identical "word
   for word", it parses this block with `/var EDIT_LABELS = (\{[\s\S]*?\n  \});/` and reads it as
   STRICT JSON (app.js's own comment above it says so), and the canonical copy lives in a file
   this gate's BACKEND_FILES does not scan. So an edt() call here would break the suite that keeps
   the two halves in step, and the strings have never been reachable from the copy review by any
   route: counting them as uncovered said "these cannot be reached", which was true and is not a
   finding anybody can close. Named as server-owned instead, which is what the other four are.
   MEASURED on this tree, 2 October 2026, as the four STAFF GOALS labels were added:
   `BSI_ROOT=$PWD node gates/coverage.mjs` went 531 to 455, 72 below the 16 September baseline of
   527. The baseline is re-cut to the measured number in the same edit, so the ratchet stays live
   rather than carrying 72 of slack — which is the exact state the 16 September re-cut existed to
   end. */
/* OWN_LABEL is the SIXTH arrival (4 October 2026, with the ui scripts): components.js's map from a
   team id to its owner's name — the five directorate titles AREA_TITLES holds, plus the two team
   names events keep in `team`. Retitling one in the browser would rename an owner without renaming
   the id every stored event carries, the same reason AREA_TITLES is not keyed here. */
/* THE SEVENTH ARRIVAL (WELCOME-EMAIL, 9 October 2026) is the email template: the block between
   `/* MAILTPL:START *\/` and `/* MAILTPL:END *\/` in app.js is a byte copy of netlify/lib/mailtpl.mjs, and
   ops/suite_mail.mjs fails the check when the two differ. The server draws every email from that file; the copy here
   only previews it and runs the demo. Its editable words — subject, heading, opening, steps, the sign-off — are edited
   in Admin › Email and stored as email settings, so an editor key here would be a second and powerless way to edit
   them: the preview would change and the email would not. Its fixed words (the greeting, the sign-in box, the crisis
   lines) are fixed on purpose. These are the names in that block that hold words or markup. mailRule draws a
   heading's rule and was missed until the email's colours were declared by name (MAIL_COLOR): that split its one
   markup string, and the piece after the colour, `;padding:26px 0 0 0;">`, read here as a sentence. */
/* THE EIGHTH ARRIVAL (SPILL-ADMIN, 10 October 2026) is the SPILL labels: SPILL_SUPPORTER, SPILL_RESPONSE and SPILL_ROLES,
   app.js's twins of SPILL_ROLES in netlify/lib/store.mjs, and SPILL_ADMIN, the seventh label beside them. Each is a value
   before it is a word: stored profiles carry them, a roster cell is matched against the six exactly
   (spillRolesFromWord), and Badger SPILL receives them verbatim as `spillRoles`, SPILL Admin included. An editor key
   would let somebody retitle one in the browser while every stored profile and the feed kept the old spelling, which
   is the AREA_TITLES case again. The six were counted as uncovered until this edit: true, and not a finding anybody
   could close, the state the EDIT_LABELS paragraph above describes. The baseline is re-cut in the same edit. */
/* THE NINTH ARRIVAL (VOLUNTEER SIGN-UPS, 19 October 2026) is the volunteer core: the block between
   `/* VOLCORE:START *\/` and `/* VOLCORE:END *\/` in app.js is a byte copy of netlify/lib/volcore.mjs, and
   ops/suite_volunteer.mjs fails when the two differ — the MAILTPL case again. Its words are of three kinds, and none
   wants an editor key here. VOL_PRESETS are the five starting points as first seeded: from then on they live in the
   database and are edited in Admin › Signup Presets, so a key here would be a second and powerless editor.
   VOL_WORDS, VOL_FROM_NAME and volMailRender are the volunteer emails, drawn by the server from volcore.mjs; the copy
   here previews them, so a key would change the preview and not the email. VOL_CSV_COLS and volCsvRows are the
   volunteer file's column names, which the backup workbook (tools/apps-script/volunteer-backup.gs) finds its
   columns by. MEASURED 20 October 2026: the 131 strings these six names hold were the whole of the ratchet's breach
   (393 at the last commit, 524 with the feature); three loose messages beside them were wrapped instead.
   volSample (20 October 2026) is the made-up sign-up a test of those emails is drawn from, on the server as in the
   word editor's preview: the same case as VOL_WORDS, and its nine strings were the whole of that day's addition. */
/* THE TENTH ARRIVAL (ACCOUNT INVITATIONS, 21 October 2026) is the invitation core: the block between
   `/* INVITECORE:START *\/` and `/* INVITECORE:END *\/` in app.js is a byte copy of netlify/lib/invitecore.mjs, and
   ops/suite_invite.mjs fails when the two differ. INV_WORDS and invMailRender are the two invitation emails, drawn by
   the server from invitecore.mjs and edited by a super admin in the invitation word editor (kv `invite_mail_words`),
   so a key here would change the preview and not the email: the VOL_WORDS case. MEASURED 21 October 2026: their 29
   strings were the whole of the twin's addition.
   INV_SEND_WORDS (23 October 2026) are the two sentences that tell a director who lets an invitation email go: the
   server answers with them (sendRule and adminInviteSettings in netlify/actions/invites.mjs) and the client shows what
   it was sent, so a key here would be the same powerless second editor. Their 2 strings were that day's addition. */
/* THE ELEVENTH ARRIVAL (APPLICATION FORMS, 24 October 2026) is three tables of values. INV_APP_AS ("Staff",
   "Volunteer") and INV_APP_DIRECTORATES (the four directorates) sit inside the INVITECORE block with the two
   functions that use them, invAppAs and invFromApplication, so the server reads the same bytes: an application's
   answers are matched against them to fill the account it becomes, and "Staff" or "Volunteer" is the value stored as
   the member type. A key would let somebody respell one in the browser while the
   server kept matching the old spelling, the SPILL_ROLES case. MOCK_WS_CAPS is the Mock's twin of PUBLIC_SITE_CAPS in
   netlify/actions/publicsite.mjs: the server sends its labels in adminPublicSitePermissions and the grid shows what it
   was sent, the GRANT_CATALOGUE case. MEASURED 24 October 2026: with these, mockWsSeeds above and the two shapes
   (indexOf, compared values), 427 at the last commit became 388 and not one string was added. The 27 Website Forms
   strings among the 39 had been counted since 20 October. The baseline is re-cut to 388 in the same edit. */
const GENERATED = ['FIELD_REGISTRY', 'MIRRORED', 'GRANT_CATALOGUE', 'AREA_TITLES', 'AREA_TITLE_LIST',
  'EDIT_LABELS', 'OWN_LABEL', 'SPILL_SUPPORTER', 'SPILL_RESPONSE', 'SPILL_ROLES', 'SPILL_ADMIN',
  'MAIL_ROLES', 'MAIL_PICTURES', 'MAIL_FIXED', 'MAIL_DEFAULTS', 'MAIL_FONT', 'mailRule', 'mailPicRow', 'mailRender',
  'VOL_PRESETS', 'VOL_WORDS', 'VOL_FROM_NAME', 'volMailRender', 'VOL_CSV_COLS', 'volCsvRows', 'volSample',
  'INV_WORDS', 'invMailRender', 'INV_SEND_WORDS',
  'INV_APP_AS', 'invAppAs', 'INV_APP_DIRECTORATES', 'invFromApplication', 'MOCK_WS_CAPS',
  /* THE TWELFTH ARRIVAL (PROJECT-DASHBOARD, 12 November 2026) is the Project Dashboard's
     vocabulary: MPJ_STATUSES, MPJ_FORMATS, MPJ_CATEGORIES and MPJ_DIRECTORATES are app.js's
     twins of the registries in netlify/lib/projcore.mjs, and mpjPeriodFor, mpjNextAction,
     mpjFriendlyLabel and mpjBrief are its twins of projcore's period and next-action rules,
     projects.mjs's link labels and its request brief. The words are values before they are
     copy: a status label is what a board's settings store and what a spreadsheet status is
     matched against on import (projcsv.mjs reads the same spellings), and an admin renames
     them in the board's own settings, which is where they are edited. An editor key here
     would be the AREA_TITLES case — a second, powerless way to respell a value the other
     half goes on matching. They are named here instead, as the other eleven are. */
  'MPJ_STATUSES', 'MPJ_FORMATS', 'MPJ_CATEGORIES', 'MPJ_DIRECTORATES',
  'mpjPeriodFor', 'mpjNextAction', 'mpjFriendlyLabel', 'mpjBrief',
  /* THE THIRTEENTH ARRIVAL (FORM SYNC, 30 November 2026) is the Form Sync Mock's vocabulary:
     FSYM_SYNCED, FSYM_KEYS, FSYM_LABELS and FSYM_LADDER in app.js are the Mock planner's twins
     of SYNCED_FIELDS and ONBOARDING_KEYS in netlify/lib/formsync.mjs, of the field labels in
     netlify/lib/fields.mjs and of that file's LADDER, and the fsyM* functions are its planner
     twin. The words are values before they are copy: a header spelling is what the workbook's
     columns are matched against and a role level is what the sync compares, so a key here
     would be the AREA_TITLES case — a second, powerless way to respell a value the server
     goes on matching. They are named here instead, as the other twelve are. */
  'FSYM_SYNCED', 'FSYM_KEYS', 'FSYM_LABELS', 'FSYM_LADDER',
  'fsyMValue', 'fsyMWrite', 'fsyMBaseline', 'fsyMConnectAt', 'fsyMOffer', 'fsyMPlan',
  'fsyMPlanForClient', 'fsyMStatus',
  /* THE FOURTEENTH ARRIVAL (THE EXIT SURVEY, 29 November 2026; categorised with the
     WF265 assembly, 3 December 2026) is the exit core: the block between the
     EXITCORE:START and EXITCORE:END markers in app.js is a byte copy of
     netlify/lib/exitcore.mjs, and ops/suite_exitsurvey.mjs fails when the two differ
     - the MAILTPL case again, missed when the block arrived. Its words are edited by
     a super admin in the exit-survey word editor (kv exit_survey_words, keyed by
     EXIT_WORDS' own property names), so an edt key inside the block would be a second
     and powerless editor AND would break the byte copy. The block's names are named
     here instead, as the other thirteen are. */
  'EXIT_KINDS', 'EXIT_STATES', 'EXIT_MAIL_KINDS', 'EXIT_PAGE', 'EXIT_TOKEN_RE',
  'EXIT_SECTIONS', 'EXIT_QUESTIONS', 'EXIT_WORDS', 'EXIT_VARS', 'EXIT_TEXT',
  'exitSurveyLink', 'exitKindWord', 'exitRetreatTerm', 'exitQuestion',
  'exitQuestionsFor', 'exitSectionsFor', 'exitFill', 'exitOwn', 'exitWordVars',
  'exitCleanWord', 'exitCleanWords', 'exitMergeWords', 'exitWordsLog',
  'exitEffectiveWords', 'exitSurveyShape', 'exitOptionsFor', 'exitCleanAnswers',
  'exitAnswerText', 'exitSample', 'exitMailRender'];

function scanJs(path, label) {
  /* A missing scan target used to return silently, and the report then printed the label
     with 0 findings — i.e. "covered". repo/apps-script/Code.gs was deleted with the Apps
     Script backend on 30 July 2026 and this gate went on reporting it as covered ever
     since. A target that cannot be read is a hole in the corpus, never a clean result. */
  if (!existsSync(path)) {
    findings.push({ label, line: 0, text: 'SCAN TARGET MISSING: ' + path });
    return;
  }
  const src = readFileSync(path, 'utf8');
  /* app.js is a classic script; the Netlify backend is ESM. Script mode is tried first
     because module mode implies strict mode and would reject legacy constructs in app.js. */
  let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 2022, locations: true }); }
  catch (e1) {
    try { ast = acorn.parse(src, { ecmaVersion: 2022, locations: true, sourceType: 'module' }); }
    catch (e2) { findings.push({ label, line: 0, text: 'DOES NOT PARSE: ' + e2.message }); return; }
  }

  const spans = [];
  walk.full(ast, n => {
    if (n.type === 'FunctionDeclaration' && n.id) spans.push({ name: n.id.name, s: n.start, e: n.end });
    if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' && n.init &&
        (n.init.type === 'FunctionExpression' || n.init.type === 'ArrowFunctionExpression'))
      spans.push({ name: n.id.name, s: n.start, e: n.end });
    if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' &&
        GENERATED.includes(n.id.name))
      spans.push({ name: n.id.name, s: n.start, e: n.end });
  });
  const fixture = FIXTURES.concat(GENERATED).map(f => spans.find(s => s.name === f)).filter(Boolean);
  const inFixture = p => fixture.some(sp => p >= sp.s && p < sp.e);
  /* KEY MAPS, AM4-1 (his fourth addendum, 4 October 2026) — a shape, like the three below: an object
     literal assigned to a name whose entries the SAME file renders under `data-edit="<name in lower
     case>.<entry>"`. module-skills.js keys every one of its labels that way (var UI → ui.mark, ui.next):
     a key map is a wrapper, the same as ed(), keyed by a key this static reader can only see as a
     prefix. Proved from the file itself — the stamp has to be there — so a map nobody stamps from
     is still read as loose words. */
  const keyMaps = [];
  walk.full(ast, n => {
    if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' && n.init && n.init.type === 'ObjectExpression' &&
        src.includes('data-edit="' + n.id.name.toLowerCase() + '.'))
      keyMaps.push({ s: n.init.start, e: n.init.end });
  });
  const inKeyMap = (lit, parent) => parent && parent.type === 'Property' && parent.value === lit &&
    keyMaps.some(m => parent.start >= m.s && parent.end <= m.e);

  const claimed = new Set();
  const arg = new Set();
  walk.simple(ast, {
    CallExpression(n) {
      const c = n.callee;
      const direct = c.type === 'Identifier' ? c.name : null;
      const member = c.type === 'MemberExpression' && c.property.type === 'Identifier' ? c.property.name : null;
      /* A wrapper reached through the host bridge — `H().ed("events:title", "Events", "h1")` in a page
         script — is the same wrapper; its callee is a member, not a bare name (4 October 2026). */
      if ((direct && WRAPPERS.includes(direct)) || (member && WRAPPERS.includes(member)))
        for (const a of n.arguments) if (a.type === 'Literal' && typeof a.value === 'string') claimed.add(a.start);
      const name = direct || member;
      if (name && API_CALLS.has(name))
        for (const a of n.arguments) if (a.type === 'Literal' && typeof a.value === 'string') arg.add(a.start);
      /* Web Crypto's digest algorithm is protocol; making it editable would break the operation. */
      if (member === 'digest' && c.object.type === 'MemberExpression' && c.object.property.name === 'subtle' &&
          c.object.object.type === 'Identifier' && c.object.object.name === 'crypto' &&
          n.arguments[0]?.type === 'Literal' && typeof n.arguments[0].value === 'string') arg.add(n.arguments[0].start);
    },
    Property(n) {
      const k = n.key.type === 'Identifier' ? n.key.name : n.key.type === 'Literal' ? String(n.key.value) : '';
      if (STRUCT_PROPS.has(k) && n.value.type === 'Literal' && typeof n.value.value === 'string')
        arg.add(n.value.start);
    }
  });

  /* THREE CATEGORIES THAT NEED A LITERAL'S ANCESTORS, added 4 October 2026 with the page scripts.
     Each is a shape, never a list of strings:
       CALENDAR WORDS  an array of seven or more literals that are all weekday or month names. They
                       are values: a weekly meeting stores "Monday", and the month grid indexes the
                       names by number. A key on them would let an edit change data.
       DIAGNOSTICS     a literal inside a `console.*()` call, or inside a `new Error(...)` whose message
                       OPENS WITH ITS SOURCE — `dom.h:`, `components.seg:`, `router:` — is written for a
                       developer. A thrown message without that prefix is not assumed to be one:
                       "That file has no \"date\" column." is thrown by netlify/actions/events.mjs and
                       shown to a director, which the first cut of this rule (anything thrown) hid.
       NAV RECORDS     a `label` in an object that also carries `key` and `href` is a navigation
                       record; the shell stamps it at draw time as chrome:nav:<key> (ui/shell.js,
                       paintNav), so it is keyed — by a key this static reader cannot see. */
  const DAYS = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*$/, MONTHS = /^(January|February|March|April|May|June|July|August|September|October|November|December)$/;
  walk.fullAncestor(ast, (n, anc) => {
    if (n.type !== 'Literal' || typeof n.value !== 'string') return;
    if (claimed.has(n.start) || arg.has(n.start)) return;
    if (inFixture(n.start)) return;
    if (!isCopy(n.value)) return;
    const parent = anc[anc.length - 2];
    if (inKeyMap(n, parent) && anc[anc.length - 3] && keyMaps.some(m => anc[anc.length - 3].start === m.s)) return;
    if (parent && parent.type === 'ArrayExpression') {
      const lits = parent.elements.filter(e => e && e.type === 'Literal' && typeof e.value === 'string');
      if (lits.length >= 7 && lits.every(e => DAYS.test(e.value) || MONTHS.test(e.value))) return;
    }
    const firstLit = x => { let f = null; walk.full(x, y => { if (!f && y.type === 'Literal' && typeof y.value === 'string') f = y; }); return f; };
    /* LOOKUP KEYS (WELCOME-EMAIL, 9 October 2026), a shape: a literal joined onto a name to build the key of a
       computed lookup — `eff[kind + "Timing"]` reads the setting welcomeTiming or announceTiming. It names a field;
       nobody reads it. */
    const grand = anc[anc.length - 3];
    if (parent && parent.type === 'BinaryExpression' && parent.operator === '+' && grand &&
        grand.type === 'MemberExpression' && grand.computed && grand.property === parent) return;
    const dev = anc.slice(0, -1).some(a =>
      (a.type === 'NewExpression' && a.callee.type === 'Identifier' && a.callee.name === 'Error' && a.arguments[0] &&
        /^[A-Za-z_$][\w$]*(\.[\w$]+)*: /.test(String((firstLit(a.arguments[0]) || {}).value || ''))) ||
      (a.type === 'CallExpression' && a.callee.type === 'MemberExpression' && a.callee.object.type === 'Identifier' && a.callee.object.name === 'console'));
    if (dev) return;
    /* COMPARED VALUES (APPLICATION FORMS, 24 October 2026), a shape: a literal on one side of ===, !==, == or != is
       the value being tested for, and nobody reads it there. `mt === "Staff"`, `status === "Pending"`,
       `el.tagName === "SELECT"`. A word that is also shown is shown from somewhere else, and that literal is still
       counted. MEASURED 24 October 2026: 14 strings, every one a stored role, status or tag name. */
    if (parent && parent.type === 'BinaryExpression' && /^[!=]==?$/.test(parent.operator)) return;
    if (parent && parent.type === 'Property' && parent.value === n) {
      const k = parent.key.type === 'Identifier' ? parent.key.name : String(parent.key.value);
      const obj = anc[anc.length - 3];
      if (k === 'label' && obj && obj.type === 'ObjectExpression') {
        const names = obj.properties.map(q => q.key && (q.key.name || q.key.value));
        if (names.includes('key') && names.includes('href')) return;
      }
    }
    findings.push({ label, line: n.loc.start.line, text: n.value });
  });
}

/* index.html: words in an element that carries no data-edit */
function scanHtml(path, label) {
  if (!existsSync(path)) return;
  const html = readFileSync(path, 'utf8')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const re = /(<([a-z][\w-]*)\b[^>]*>)([^<>]{2,})</gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, openTag, , words] = m;
    if (/data-edit|data-cms/.test(openTag)) continue;
    if (!isCopy(words.trim())) continue;
    findings.push({ label, line: html.slice(0, m.index).split('\n').length, text: words.trim() });
  }
}

scanJs(ROOT + '/repo/assets/js/app.js', 'app.js');
/* The server half is the Netlify function and its actions, not Code.gs — same migration
   portready.mjs already tracks. Copy that reaches a member from the backend is exactly as
   uncovered as copy in app.js, so it is scanned under one label. */
for (const rel of BACKEND_FILES) scanJs(ROOT + '/' + rel, 'backend');
for (const rel of PAGE_FILES) scanJs(ROOT + '/' + rel, 'pages + ui');
scanHtml(ROOT + '/repo/index.html', 'index.html');

/* ------------------------------------------------------------------------------- report */
const by = {};
for (const f of findings) (by[f.label] = by[f.label] || []).push(f);
console.log('coverage — build-written copy with no key\n');
for (const label of ['app.js', 'backend', 'pages + ui', 'index.html']) {
  const n = (by[label] || []).length;
  console.log('  ' + label.padEnd(12) + String(n).padStart(4) + (n ? '  uncovered' : '  covered'));
}
if (LIST) {
  console.log();
  for (const f of findings) console.log('  ' + f.label + ':' + f.line + '  ' + JSON.stringify(f.text.slice(0, 110)));
} else if (findings.length) {
  console.log('\n  first few (COVERAGE_LIST=1 for all):');
  for (const f of findings.slice(0, 12)) console.log('    ' + f.label + ':' + f.line + '  ' + JSON.stringify(f.text.slice(0, 90)));
}
/* -------------------------------------------------------------------------- the ratchet
   This gate arrives on a codebase that already has gaps, so a bare pass/fail would be red on
   day one and ignored by day two. It compares against a recorded baseline instead: a phase
   that ADDS an uncovered string fails, a phase that removes some is told to ratchet the
   baseline down. The number only ever goes one way.

   The baseline is a COUNT, deliberately, not a list of allowed strings. A list would let a new
   gap slip in under an old one's name, which is the failure mode this project has hit four
   times with hardcoded lists.

   THE RECORDED SET, 13 November 2026 (proposal C-40, absorbing C-19). The baseline now also
   carries the strings themselves, exactly as they stood when it was cut — not as an allowlist.
   Nothing recorded there is permitted: every one of them is counted above, the count may still
   only ever fall, and keying one is still the only way to close it. The set exists so that an
   addition can be NAMED. A count cannot tell a swap from a standstill — one string keyed and
   one added reads "level" — so the gate now compares sets as well as counts: a string that is
   not in the recorded set is an addition and is reported under its own text, even when the
   count stands level or falls. A baseline cut before this date carries no set; until it is
   re-cut with --write-baseline, the count alone decides, as it did before. */
const BASE_FILE = ROOT + '/gates/coverage-baseline.json';
let base = null;
try { base = JSON.parse(readFileSync(BASE_FILE, 'utf8')); } catch (e) {}
const now = findings.length;
/* A string's identity for the set comparison: the file it was found in and what it says. A
   line number is not identity — an edit above a string moves it without changing it. The same
   words twice in one file are two strings, so both sets are counted, not flat. */
const keyOf = (f) => f.label + '\u0000' + f.text;
const currentSet = new Map();
for (const f of findings) currentSet.set(keyOf(f), (currentSet.get(keyOf(f)) || 0) + 1);
const recordedSet = base && base.strings && typeof base.strings === 'object'
  ? new Map(Object.entries(base.strings)) : null;
let added = null, removed = null;
if (recordedSet) {
  added = []; removed = [];
  for (const [k, n] of currentSet) for (let i = recordedSet.get(k) || 0; i < n; i++) added.push(k);
  for (const [k, n] of recordedSet) for (let i = currentSet.get(k) || 0; i < n; i++) removed.push(k);
}
const showSet = (list) => {
  for (const k of list.slice(0, 12)) {
    const at = k.indexOf('\u0000');
    console.log('    ' + k.slice(0, at) + '  ' + JSON.stringify(k.slice(at + 1).slice(0, 90)));
  }
  if (list.length > 12) console.log('    …and ' + (list.length - 12) + ' more');
};
console.log('\n' + now + ' uncovered');
if (base && typeof base.count === 'number') {
  console.log('baseline ' + base.count + ' (recorded ' + base.recorded + ')');
  if (added && added.length) {
    console.log('\n' + added.length + ' P1 — THIS PHASE ADDED UNCOVERED COPY.');
    console.log('Every added string is a sentence that would be missing from the final export.');
    console.log('Added since the baseline was recorded (' + base.recorded + '):');
    showSet(added);
    if (removed.length) console.log(removed.length + ' recorded string(s) are no longer uncovered — keyed, removed, or re-categorised. The additions still fail this gate.');
    if (now <= base.count) console.log('The count did not rise (' + now + ' against ' + base.count + '), which is why a count alone could not see this: a swap is an addition.');
  } else if (now > base.count) {
    /* No recorded set to diff against (a baseline cut before 13 November 2026): the count decides, as it did. */
    console.log('\n' + (now - base.count) + ' P1 — THIS PHASE ADDED UNCOVERED COPY.');
    console.log('Every added string is a sentence that would be missing from the final export.');
  } else if (now < base.count) {
    console.log('\n0 P1 — ' + (base.count - now) + ' fewer than the baseline. Ratchet it down:');
    console.log('  node gates/coverage.mjs --write-baseline');
  } else {
    console.log('\n0 P1 — level with the baseline. No new copy went unkeyed.');
  }
} else {
  console.log('\nno baseline recorded — write gates/coverage-baseline.json to start the ratchet');
}
if (process.argv.includes('--write-baseline')) {
  /* A re-cut is a deliberate act with a reason, never a reflex: this writes what is measured
     now, keeps the previous cut nested under `previous` and any recorded ruling standing, and
     replaces the note with one that describes this cut. Whoever runs it owes the reason in
     the commit that carries the file. */
  const d = new Date();
  const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const split = {};
  for (const label of ['app.js', 'backend', 'pages + ui', 'index.html']) split[label] = (by[label] || []).length;
  const next = {
    count: now,
    recorded: today,
    machine: (base && base.machine) || 'laptop (darwin)',
    split,
    ...(base && typeof base.count === 'number' ? { previous: { count: base.count, recorded: base.recorded, split: base.split } } : {}),
    ...(base && base.ruling ? { ruling: base.ruling } : {}),
    note: 'Re-cut with --write-baseline on ' + today + ': ' + now + ' uncovered' +
      (base && typeof base.count === 'number' ? ', against ' + base.count + ' recorded ' + base.recorded : '') +
      '. The rule is unchanged and it must never go up: ratchet down as strings are keyed. The strings as they stood are recorded under `strings`, so an addition can be named; that set is not an allowlist — every string in it is counted, and any string not in it is an addition.',
    strings: Object.fromEntries([...currentSet.entries()].sort()),
  };
  writeFileSync(BASE_FILE, JSON.stringify(next, null, 2) + '\n');
  console.log('\nbaseline re-cut: ' + now + ' uncovered, recorded ' + today +
    ' — the ' + currentSet.size + ' distinct strings standing are recorded with it.');
}
if (findings.length)
  console.log('\nHow to close one:\n' +
    'Wrap it — ed/edt/edb for a plain string, edf/edfb for a sentence with values, fmt for a\n' +
    'message the server returns — or, if it is not copy, widen a CATEGORY in this file rather\n' +
    'than adding the string to a list of exceptions.');
