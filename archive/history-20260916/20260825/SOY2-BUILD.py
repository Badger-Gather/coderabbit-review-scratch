#!/usr/bin/env python3
"""
SOY2-BUILD.py — SOY-2: the screen, transcribed from SOY-PREVIEW-20260826.html.

Run from the package root:   python3 SOY2-BUILD.py [--check] [--revert]

RULED 26 AUGUST: "if the port isn't successful everything still works." So this slice, like
SOY-1, ADDS and never edits. After it:

  · repo/assets/css/tokens.css gains --soy-sheet-w and --soy-drop-h. Nothing existing moves.
  · repo/assets/css/pages.css gains one block, inside the legacy gate, every rule scoped by
    .soy-page so not one selector can reach a pixel of any other screen.
  · repo/assets/js/app.js: the SOY-1 stub becomes the real renderer, and routeNeeds() gains a
    branch that only ever fires on #/admin/yearsetup-new.

  Nothing that ships is edited. #/admin/yearsetup, adminYearSetup(), YEAR_SETUP, the Admin side
  card and every other pane are untouched, byte for byte.

WHAT WAS TRANSCRIBED, AND WHAT WAS DELIBERATELY NOT
---------------------------------------------------------------------------------------------
PREVIEW-STANDARD rule 3 — the file is the source, never a description of it. Markup, class
names, state machine and copy come from SOY-PREVIEW-20260826.html. Three departures, each
forced by a house rule the preview itself names:

  1. THE PREVIEW'S CSS IS NOT COPIED WHOLESALE. 33 of its rules are UNSCOPED restatements of
     rules that already ship — .btn, .btn-primary, .wiz-rail, .wiz-step, .wiz-q, .spark, .msg,
     .sr-only, .confirm-actions, the .ys-* block. The preview inlines them because it does not
     load intranet.css; pages.css loads AFTER components.css, so transcribing them literally
     would have silently restyled the Training wizard, every .spark on the site and every
     .msg-error. Only the .soy-* rules are carried, and each is scoped by .soy-page.
  2. ONE OF THOSE 33 IS A REAL DESIGN DECISION AND IT IS KEPT, SCOPED. The preview sets
     .wiz-step to 14px against components.css's var(--fs-grid), which resolves to --fs-2,
     12.5px — under this build's own 14px floor. Carried as `.soy-page .wiz-step`, so the SOY
     screen clears the floor and the Training wizard is not touched. THE SHIPPED WIZARD IS
     STILL AT 12.5px: that is a pre-existing defect on somebody else's screen and fixing it
     here would be exactly the edit the 26 August ruling forbids.
  3. pages.css declares no literal colour or size — its own header rule. Every preview literal
     is written as the token it duplicates (preview_check.py named all 44 of them). Two sizes
     have no exact token and take the nearest: 14.9px -> --fs-5 (15.4px) and the step heading's
     1.16rem -> --fs-h4 (17px).

Also not transcribed: the preview's <h1>, its year line and its pencil. adminHead() already
draws all three on every admin pane, and the pencil is the edit layer's own control.

THE SIX AREAS ARE DUPLICATED ON PURPOSE
---------------------------------------------------------------------------------------------
yearSheets() mirrors netlify/lib/yearsetup.mjs SHEETS for the same reason YEAR_SETUP mirrors
STEPS and EDIT_LOG mirrors editlog.mjs: a browser cannot read a Netlify function's module.
SOY2-VERIFY.mjs imports the real SHEETS, slices yearSheets() out of the shipped app.js, and
fails if the two ever drift — with a calibration that breaks one field on purpose.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor
has moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP    = os.path.join(ROOT, "repo/assets/js/app.js")
TOKENS = os.path.join(ROOT, "repo/assets/css/tokens.css")
PAGES  = os.path.join(ROOT, "repo/assets/css/pages.css")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ═════════════════════════════════════════════════ 1 · the two new tokens
# The queue promotes exactly two. --soy-grid-line is NOT promoted: it belongs to the preview's
# spreadsheet mock-up, which is SOY-3's business and is not on this screen.
TOK_OLD = "  --bp-xl:1280px;\n}\n"
TOK_NEW = (
    "  --bp-xl:1280px;\n"
    "\n"
    "  /* ===== START OF YEAR, 26 August 2026 (SOY-2) =====================================\n"
    "     Promoted from SOY-PREVIEW-20260826.html, which namespaced them --soy-* and listed\n"
    "     them for promotion at port time (PREVIEW-STANDARD rule 2). Two layout thresholds,\n"
    "     not design values, which is why they are px and not a scale step: the review row's\n"
    "     name column has to hold \"Resources\" without wrapping while the counts beside it\n"
    "     stay on one line, and the drop target has to be a target before it has content. */\n"
    "  --soy-sheet-w:132px;\n"
    "  --soy-drop-h:104px;\n"
    "}\n"
)
edit(TOKENS, "tokens.css — add --soy-sheet-w and --soy-drop-h", TOK_OLD, TOK_NEW)

# ═════════════════════════════════════════════════ 2 · the screen's CSS
GATE = "}   /* ------------------------------------------- end of the legacy gate --- */"
SOY_CSS = r"""
/* ==========================================================================
   START OF YEAR · the page                                    SOY-2, 26 Aug 2026
   Transcribed from SOY-PREVIEW-20260826.html. EVERY selector below is scoped by
   .soy-page, which nothing else on this site carries — this file loads after
   components.css, so an unscoped .wiz-step or .spark here would restyle the
   Training wizard. The preview's own copies of .btn*, .wiz-*, .spark, .msg*,
   .sr-only, .confirm-actions and .ys-* are NOT carried: they already ship.
   ========================================================================== */

/* THE THREE NUMBERED STEPS — the whole of the on-screen explanation.
   Ruled 19 Aug 2026: "No helper text, the design of the SOY should be intuitive
   and easy to understand and facilitate the workflow." The number, the lock and
   the tick carry what a sentence used to. */
.soy-page > .soy-steps { list-style: none; margin: 0; padding: 0; counter-reset: soy; }
.soy-page .soy-st {
  counter-increment: soy;
  padding: 0 0 var(--s5); margin: 0 0 var(--s5); border-bottom: var(--dot-line);
}
.soy-page .soy-st:last-child { border-bottom: 0; padding-bottom: 0; margin-bottom: 0; }
.soy-page .soy-st > h2 {
  font-size: var(--fs-h4); line-height: var(--lh-tight);
  display: flex; align-items: center; gap: var(--s3); margin: 0 0 var(--s3);
}
/* counter-increment sits on .soy-st and never on its ::before — a counter on a
   pseudo-element increments per PAINT, so a repaint renumbers the list. */
.soy-page .soy-st > h2::before {
  flex: 0 0 auto; content: counter(soy);
  width: var(--target-ink); height: var(--target-ink); border-radius: var(--radius-round);
  background: var(--charcoal); color: var(--ink-on-dark);
  font-family: var(--font-body); font-size: var(--fs-4); font-weight: var(--fw-heavy);
  display: grid; place-items: center;
}
.soy-page .soy-st.is-done > h2::before { background: var(--status-ok); content: "\2713"; }
.soy-page .soy-st-in { padding-left: var(--s7); }

/* Locked is a state, not a scold: dimmed, inert, and it says so to a reader. */
.soy-page .soy-st.is-locked { opacity: .42; }
.soy-page .soy-st.is-locked .soy-st-in { pointer-events: none; }
.soy-page .soy-st.is-locked > h2::before { background: var(--surface-sunken); color: var(--ink-muted); }

.soy-page .soy-acts {
  display: flex; gap: var(--s2); flex-wrap: wrap; align-items: center; margin-top: var(--s4);
}

/* ---------------------------------------------------- step 1 · the six areas --- */
.soy-page .soy-sheets {
  display: grid; gap: 0; margin: 0; padding: 0; list-style: none;
  border: var(--border); border-radius: var(--radius-sm); overflow: hidden;
  background: var(--surface-sunken);
}
.soy-page .soy-sheet {
  display: grid; grid-template-columns: minmax(0, 1fr) auto auto;
  gap: var(--s3); align-items: center;
  padding: var(--s2) var(--s3); border-bottom: var(--border);
}
.soy-page .soy-sheet:last-child { border-bottom: 0; }
.soy-page .soy-sheet.on { background: var(--surface-card); }
.soy-page .soy-tick {
  display: flex; gap: var(--s2); align-items: center; cursor: pointer; min-width: 0;
}
.soy-page .soy-tick input { accent-color: var(--charcoal); cursor: pointer; flex: 0 0 auto; }
.soy-page .soy-sheet .nm { font-weight: var(--fw-bold); font-size: var(--fs-5); }
.soy-page .soy-sheet:not(.on) .nm { font-weight: var(--fw-body); color: var(--ink-muted); }
.soy-page .soy-sheet .st {
  color: var(--ink-muted); font-size: var(--fs-4); white-space: nowrap;
}
.soy-page .soy-sheet .st.on { color: var(--status-ok); font-weight: var(--fw-medium); }
/* An importer SOY-4 has not built yet. The area still downloads; it just cannot
   be applied, and the row says which without a sentence. */
.soy-page .soy-sheet .st.dl { color: var(--status-warn-ink); }
@media (max-width: 560px) {
  .soy-page .soy-sheet { grid-template-columns: minmax(0, 1fr) auto; }
  .soy-page .soy-sheet .st { grid-column: 1 / -1; padding-left: var(--s6); }
}
@media (max-width: 440px) {
  .soy-page .soy-st-in { padding-left: 0; }
}

/* ------------------------------------------------------ step 2 · the tabs --- */
.soy-page .soy-tabs {
  display: flex; gap: var(--s1); flex-wrap: wrap; margin: 0; padding: 0; list-style: none;
}
.soy-page .soy-tabs li {
  border: var(--border); border-radius: var(--radius-btn);
  padding: var(--s1) var(--s2); font-size: var(--fs-4); background: var(--surface-card);
}
.soy-page .soy-tabs li.rm {
  background: var(--status-warn-bg); border-color: var(--status-warn-edge);
}

/* ---------------------------------------------------- step 3 · the review --- */
.soy-page .soy-rev {
  display: grid; gap: 0; margin: 0; padding: 0; list-style: none;
  border: var(--border); border-radius: var(--radius-sm); overflow: hidden;
  background: var(--surface-card);
}
.soy-page .soy-rev > li { border-bottom: var(--border); }
.soy-page .soy-rev > li:last-child { border-bottom: 0; }
.soy-page .soy-rev-hd {
  display: grid; grid-template-columns: auto var(--soy-sheet-w) minmax(0, 1fr);
  gap: var(--s3); align-items: start; padding: var(--s2) var(--s3);
}
.soy-page .soy-rev-hd label {
  display: flex; gap: var(--s2); align-items: center; cursor: pointer;
}
.soy-page .soy-rev-hd input { accent-color: var(--charcoal); cursor: pointer; }
.soy-page .soy-rev-nm { font-weight: var(--fw-bold); font-size: var(--fs-5); }
.soy-page .soy-rev-ct {
  display: flex; gap: var(--s1); flex-wrap: wrap; align-items: center; font-size: var(--fs-4);
}
.soy-page .soy-rev li.off { background: var(--surface-page); opacity: .62; }
.soy-page .soy-rev li.nochange .soy-rev-hd input { opacity: .4; }
@media (max-width: 560px) {
  .soy-page .soy-rev-hd { grid-template-columns: auto minmax(0, 1fr); }
  .soy-page .soy-rev-ct { grid-column: 2 / -1; }
}

/* The count chips. One shape, five tones — the same five the review uses. */
.soy-page .soy-cnt {
  border-radius: var(--radius-pill); padding: 2px var(--s2);
  font-size: var(--fs-4); white-space: nowrap;
}
.soy-page .soy-cnt.same { background: var(--surface-quiet); color: var(--ink-muted); }
.soy-page .soy-cnt.new  { background: var(--status-ok-bg);     color: var(--status-ok); }
.soy-page .soy-cnt.upd  { background: var(--status-info-bg);   color: var(--status-info); }
.soy-page .soy-cnt.warn { background: var(--status-warn-bg);   color: var(--status-warn-ink); }
.soy-page .soy-cnt.bad  { background: var(--status-danger-bg); color: var(--status-danger-ink); }

/* --------------------------------------------------- the bottom toolbar --- */
.soy-page .soy-foot {
  display: flex; align-items: center; justify-content: space-between;
  gap: var(--s2); flex-wrap: wrap; margin-top: var(--s5);
}

/* -------------------------------------------------------- the wizard --- */
/* THE ONE DELIBERATE OVERRIDE, AND IT IS SCOPED. components.css sets .wiz-step to
   var(--fs-grid) -> var(--fs-2) -> 12.5px, under this build's 14px floor. The
   preview raised it and this carries that, on this screen only. */
.soy-page .wiz-step,
.soy-dlg .wiz-step { font-size: var(--fs-4); }
"""

edit(PAGES, "pages.css — add the SOY block inside the legacy gate", GATE, SOY_CSS + "\n" + GATE)

# ═════════════════════════════════════════════════ 3 · routeNeeds
# Purely additive: a branch whose predicate can only be true on the new address.
RN_OLD = ('    if (page === "admin" && parts[1] === "resources") {\n'
          '      if (!DATA.modules.resources) want("resources");\n'
          '      if (!DATA.searchVocab) want("search-vocabulary");\n'
          '    }\n')
RN_NEW = RN_OLD + (
    '    /* START OF YEAR, SOY-2, 26 August 2026. The screen shows how many rows each area\n'
    '       holds before you tick it, so it names the three files it counts from. Named because\n'
    '       the page reads them, which is the rule this function runs on — and only ever for\n'
    '       #/admin/yearsetup-new, so no other address fetches one byte more than it did.\n'
    '       People and Events are NOT here: neither roster nor event list is a static file, and\n'
    '       an area whose count the client cannot know shows no count rather than a wrong one. */\n'
    '    if (page === "admin" && parts[1] === "yearsetup-new") {\n'
    '      if (!DATA.linkRegistry) want("link-registry");\n'
    '      if (!DATA.contacts) want("contacts");\n'
    '      if (!DATA.modules.resources) want("resources");\n'
    '    }\n')
edit(APP, "routeNeeds — the new address names the three files it counts", RN_OLD, RN_NEW)

# ═════════════════════════════════════════════════ 4 · the renderer
STUB = ('  /* SOY-2 replaces this stub with the transcription from SOY-PREVIEW-20260826.html. */\n'
        '  function adminYearSheets(p) {\n'
        '    $view.innerHTML = adminHead(p) + \'<div id="soy-body" aria-live="polite"></div>\';\n'
        '  }\n')

RENDERER = r'''  /* ===== SOY-2, 26 August 2026 — THE START OF YEAR SCREEN =====================================
     Transcribed from SOY-PREVIEW-20260826.html (PREVIEW-STANDARD rule 3 — the approved file is
     the source, never a description of it). The class names, the three-step state machine, the
     lock order and every string are that file's.

     THE RULING THIS IS BUILT TO, 26 August 2026: "the goal of this is to build the SOY and not
     have it affect the functions of other parts of the site, so if the port isn't successful
     everything still works." Nothing in this block is reachable from any other screen. The pane
     it draws is `hidden: true`, so today only a hand-typed #/admin/yearsetup-new reaches it and
     #/admin/yearsetup answers exactly what it answered yesterday.

     WHAT IS HERE AND WHAT IS NOT. This slice is the SCREEN. Downloading the spreadsheet is
     SOY-3, the three missing importers are SOY-4 and the restore point is SOY-5, so the two
     buttons that would reach them are drawn and disabled, and the row says why. That is not an
     unfinished screen shipped to somebody — nobody can reach it until SOY-6 swaps the panes,
     which is the commit that needs Nicholas rather than a green check. */

  /* THE SIX AREAS, DUPLICATED ON PURPOSE from netlify/lib/yearsetup.mjs SHEETS — the same
     duplication, for the same reason, as YEAR_SETUP against STEPS and the edit-log kinds
     against netlify/lib/editlog.mjs: a browser cannot import a Netlify function's module.
     SOY2-VERIFY.mjs imports the real SHEETS, slices this function out of the shipped file and
     fails on any drift in id, order, action or exists, with a calibration that breaks a field
     on purpose. `tab` and `extraTabs` are NOT in SHEETS and are not checked against it: they
     name sheets inside the spreadsheet, which is a fact about the file (SOY-3), not about the
     server's list. A function, not a literal, because edt() cannot answer before adminText
     lands — the same reason adminPanesBuild() and adminGroups() are functions. */
  function yearSheets() { return [
    { id: "people",    action: "adminImportPeople",       exists: true,
      title: edt("admin:soy:sheet-people", "People"),       tab: "People" },
    { id: "training",  action: "adminImportTrainingPlan",  exists: false,
      title: edt("admin:soy:sheet-training", "Training"),   tab: "Training" },
    { id: "links",     action: "adminImportLinks",         exists: false,
      title: edt("admin:soy:sheet-links", "Links"),         tab: "Links" },
    { id: "contacts",  action: "adminImportContacts",      exists: false,
      title: edt("admin:soy:sheet-contacts", "Contacts"),   tab: "Contacts" },
    { id: "resources", action: "adminImportResources",     exists: true,
      title: edt("admin:soy:sheet-resources", "Resources"), tab: "Resources" },
    /* Ticking Events brings its five companion sheets. They are named in step 2 and are not
       separately choosable — the tabs are the events spreadsheet's own, unchanged. */
    { id: "events",    action: "adminImportEvents",        exists: true,
      title: edt("admin:soy:sheet-events", "Events"),       tab: edt("app:evfile:tab-data", "Live Events"),
      extraTabs: [edt("app:evfile:tab-archived", "Archived Events"),
                  edt("app:evfile:tab-weekly", "Weekly Meetings"),
                  edt("app:evfile:tab-psg", "Peer Support Groups"),
                  edt("app:evfile:tab-types", "Event Types"),
                  edt("app:evfile:tab-roles", "Event Roles")] }
  ]; }

  /* HOW MANY ROWS THAT AREA HOLDS, or null when this browser cannot know. Three of the six are
     static files the client already has; the roster and the event list are not, so those two
     show no count rather than a number nobody checked. SOY-3 fills them in when it builds the
     file, which is the first moment the real number is in hand. */
  function soyRows(id) {
    if (id === "links")     return ((DATA.linkRegistry || {}).entries || []).length;
    if (id === "contacts")  return (((DATA.contacts || {}).contacts) || []).length;
    if (id === "resources") return (((DATA.modules || {}).resources || {}).items || []).length;
    if (id === "training")  return reqDefs().length;
    return null;
  }

  /* THE ONE WORD SOY-3 FLIPS. Building the spreadsheet is SOY-3's slice, so step 1's control is
     drawn and disabled rather than drawn and lying: a Download button that downloads nothing is
     the "reads as unfinished" this build's eighth rule forbids, and half an .xlsx writer smeared
     across two commits is how a port stops being revertible. Steps 2 and 3 are therefore locked,
     which is not a stub — it is this screen's own opening state, the one a director sees before
     they have downloaded anything, and it is what the lock was designed to say. Every fragment
     below the lock is live code exercised by SOY2-VERIFY.mjs against the shipped source. */
  var SOY_DOWNLOAD_READY = false;

  /* THE SCREEN'S OWN STATE, under its own key and never yearsetup's — so the fourteen-step
     screen's ticks are not read, let alone written. Nothing is persisted by this slice: an
     applied mark is written by the apply, which is SOY-5. */
  var SOY = null;
  function soyReset() {
    SOY = { pick: {}, downloaded: null, file: false, apply: {}, applied: {} };
    yearSheets().forEach(function (s) { SOY.pick[s.id] = !SOY.applied[s.id]; });
  }
  function soyPicked()  { return yearSheets().filter(function (s) { return SOY.pick[s.id]; }); }
  function soyInFile()  {
    return yearSheets().filter(function (s) { return (SOY.downloaded || []).indexOf(s.id) > -1; });
  }
  function soyNApply()  {
    var n = 0; soyInFile().forEach(function (s) { if (SOY.apply[s.id]) n++; }); return n;
  }
  function soySheetWord(n) {
    return n === 1 ? edf("admin:soy:one-sheet", "{n} Sheet", { n: n })
                   : edf("admin:soy:n-sheets", "{n} Sheets", { n: n });
  }

  /* ---- the three fragments the page and the wizard SHARE. One set, never two. ---- */
  function soyFragPicker() {
    return yearSheets().map(function (s) {
      var a = SOY.applied[s.id];
      var rows = soyRows(s.id);
      return '<li class="soy-sheet' + (SOY.pick[s.id] ? " on" : "") + '">' +
        '<label class="soy-tick"><input type="checkbox" data-soy-pick="' + esc(s.id) + '"' +
          (SOY.pick[s.id] ? " checked" : "") + '>' +
        '<span class="nm">' + esc(s.title) + "</span></label>" +
        (rows === null ? "<span></span>"
                       : '<span class="soy-cnt same">' +
                         esc(edf("admin:soy:rows", "{n} rows", { n: rows })) + "</span>") +
        '<span class="st' + (a ? " on" : (s.exists ? "" : " dl")) + '">' +
          esc(a ? edf("admin:soy:applied", "Applied {when}", { when: a })
                : (s.exists ? edt("admin:soy:not-yet", "Not Yet")
                            : edt("admin:soy:download-only", "Download Only"))) +
        "</span></li>";
    }).join("");
  }

  function soyFileTabs() {
    var t = [edt("app:evfile:tab-help", "How to Fill This In")];
    soyInFile().forEach(function (s) {
      t.push(s.tab);
      (s.extraTabs || []).forEach(function (x) { t.push(x); });
    });
    return t;
  }
  function soyFragTabs() {
    if (!soyInFile().length) return "";
    return soyFileTabs().map(function (n, i) {
      return "<li" + (i === 0 ? ' class="rm"' : "") + "><b>" + esc(n) + "</b></li>";
    }).join("");
  }

  function soyFragReview() {
    var f = soyInFile();
    if (!f.length || !SOY.file) return "";
    return f.map(function (s) {
      var r = (SOY.result || {})[s.id] || null;
      var none = !r || !r.counts || !r.counts.length;
      return '<li class="' + (none ? "nochange off" : (SOY.apply[s.id] ? "" : "off")) +
        '" data-soy-s="' + esc(s.id) + '">' +
        '<div class="soy-rev-hd">' +
        '<label><input type="checkbox" data-soy-ap="' + esc(s.id) + '"' +
          (SOY.apply[s.id] ? " checked" : "") + (none ? " disabled" : "") + '>' +
          '<span class="sr-only">' +
          esc(edf("admin:soy:apply-area", "Apply {area}", { area: s.title })) + "</span></label>" +
        '<span class="soy-rev-nm">' + esc(s.title) + "</span>" +
        '<span class="soy-rev-ct">' + (none
          ? '<span class="soy-cnt same">' + esc(edt("admin:soy:no-changes", "No Changes Detected")) + "</span>"
          : r.counts.map(function (c) {
              return '<span class="soy-cnt ' + esc(c[0]) + '">' + esc(c[1]) + "</span>";
            }).join("")) + "</span>" +
        (r && r.err ? '<p class="msg msg-error" role="alert">' + esc(r.err) + "</p>" : "") +
        "</div></li>";
    }).join("");
  }

  /* ---- the page ---- */
  function adminYearSheets(p) {
    soyReset();
    $view.innerHTML = adminHead(p) +
      '<div class="soy-page" id="soy-body">' +
        '<ol class="soy-steps">' +
          '<li class="soy-st" id="soy-st1">' +
            "<h2>" + edb("admin:soy:step1", "Choose what to download") + "</h2>" +
            '<div class="soy-st-in">' +
              '<ul class="soy-sheets" id="soy-sheets" data-nostamp></ul>' +
              '<div class="soy-acts">' +
                '<button type="button" class="btn btn-primary btn-compact" id="soy-dl"></button>' +
              "</div>" +
            "</div>" +
          "</li>" +
          '<li class="soy-st is-locked" id="soy-st2" aria-disabled="true">' +
            "<h2>" + edb("admin:soy:step2", "Fill it in") + "</h2>" +
            '<div class="soy-st-in">' +
              '<ul class="soy-tabs" id="soy-tabs" data-nostamp></ul>' +
              '<div class="soy-acts">' +
                '<button type="button" class="btn btn-secondary btn-compact" id="soy-pick" disabled>' +
                  edb("admin:soy:choose-file", "Choose Completed File") + "</button>" +
              "</div>" +
            "</div>" +
          "</li>" +
          '<li class="soy-st is-locked" id="soy-st3" aria-disabled="true">' +
            "<h2>" + edb("admin:soy:step3", "Upload and apply") + "</h2>" +
            '<div class="soy-st-in"><ul class="soy-rev" id="soy-rev" data-nostamp></ul></div>' +
          "</li>" +
        "</ol>" +
        '<div class="soy-foot">' +
          '<button type="button" class="btn btn-quiet" id="soy-apply" disabled>' +
            edb("admin:soy:apply", "Apply Changes") + "</button>" +
        "</div>" +
      "</div>";

    /* THE SPARKLE, in the bottom toolbar beside Apply Changes. components.sparkleButton() writes
       the character; the section card's own spark is a different door and this screen has no
       card while the pane is hidden, so this is the only way into the wizard today. */
    document.querySelector("#soy-body .soy-foot").appendChild(
      BSI.components.sparkleButton({
        label: edt("admin:soy:wiz-open", "Start of Year Wizard"),
        onClick: function (e) { soyOpenWizard(e && e.currentTarget); }
      }));

    document.getElementById("soy-body").addEventListener("change", soyOnChange);
    soyPaint();
    autoStamp(); rescanEditor();
  }

  function soyPaint() {
    var n = soyPicked().length;
    document.getElementById("soy-sheets").innerHTML = soyFragPicker();

    var dl = document.getElementById("soy-dl");
    dl.textContent = SOY.downloaded ? edt("admin:soy:download-again", "Download Again")
                                    : edf("admin:soy:download-n", "Download {what}",
                                          { what: soySheetWord(n) });
    dl.disabled = n === 0 || !SOY_DOWNLOAD_READY;
    dl.className = "btn btn-compact " + (SOY.downloaded ? "btn-secondary" : "btn-primary");

    document.getElementById("soy-tabs").innerHTML = soyFragTabs();
    var pick = document.getElementById("soy-pick");
    pick.disabled = !SOY.downloaded;
    pick.className = "btn btn-compact " + (SOY.downloaded && !SOY.file ? "btn-primary" : "btn-secondary");

    document.getElementById("soy-rev").innerHTML = soyFragReview();

    soyLock(document.getElementById("soy-st2"), !SOY.downloaded);
    soyLock(document.getElementById("soy-st3"), !SOY.file);

    var ap = document.getElementById("soy-apply");
    ap.disabled = !SOY.file || soyNApply() === 0;
    ap.className = "btn " + (SOY.file && soyNApply() ? "btn-primary" : "btn-quiet");
  }

  function soyLock(li, locked) {
    li.classList.toggle("is-locked", !!locked);
    li.setAttribute("aria-disabled", String(!!locked));
  }

  /* ONE handler, delegated, and both views use it — the page binds it to #soy-body and each
     wizard step binds it to its own node. A tick made in the wizard and a tick made on the page
     are therefore the same write to the same object, which is what makes "the same three steps"
     true rather than merely intended. */
  function soyOnChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var pick = t.getAttribute("data-soy-pick");
    if (pick) { SOY.pick[pick] = t.checked; soyPaint(); return; }
    var ap = t.getAttribute("data-soy-ap");
    if (ap) { SOY.apply[ap] = t.checked; soyPaint(); }
  }

  /* ===== THE WIZARD — the SAME three steps, the same fragments, the same writes ==============
     On BSI.components.wizard(), which lives in repo/assets/js/ui/components.js — one wizard
     component for the whole site, per bss-intranet-wizards. This is not a second wizard and it
     is not a second set of fragments: each step renders soyFragPicker/Tabs/Review, the very
     functions the page renders, so the two can never say different things.

     NO `startNodes`, and the reason is in the component rather than in taste: wizard() reads
     `var full = o.startNodes ? null : button({ label: "Use The Full Form", ... })`, so passing
     startNodes DELETES the button back to the page. onFullForm is what that button calls, and
     the component only closes the dialog — returning to the page is this caller's job, which is
     why the callback below repaints the pane rather than assuming anything happens on its own.

     The state object is the caller's BY REFERENCE, so the wizard and the page drive one SOY. */
  function soyWizNode(inner) {
    /* dom.h refuses an `html` property — "this front end does not write innerHTML" — so the
       node is made first and the page's own fragment is put inside it. The fragment is not
       re-authored for the wizard; it is the same string the page just used. */
    var el = document.createElement("div");
    el.className = "soy-page";
    el.innerHTML = inner;
    el.addEventListener("change", soyOnChange);
    return el;
  }

  function soyWizSteps() {
    return [
      { tab: edt("admin:soy:wiz-tab-download", "Download"),
        q: edt("admin:soy:wiz-q-download", "Which areas are you changing this year?"),
        render: function () { return soyWizNode('<ul class="soy-sheets">' + soyFragPicker() + "</ul>"); },
        /* The lead makes the whole sentence: "Unable to Continue. Select at least one area." */
        validate: function () {
          return soyPicked().length ? null
            : edt("admin:soy:need-an-area", "Select at least one area.");
        } },
      { tab: edt("admin:soy:wiz-tab-fill", "Fill it in"),
        q: edt("admin:soy:wiz-q-fill", "Which file have you filled in?"),
        render: function () { return soyWizNode('<ul class="soy-tabs">' + soyFragTabs() + "</ul>"); },
        validate: function () {
          return SOY.file ? null : edt("admin:soy:need-a-file",
            "A completed spreadsheet is needed before changes can be applied.");
        } },
      { tab: edt("admin:soy:wiz-tab-apply", "Apply"),
        q: edt("admin:soy:wiz-q-apply", "What should be applied?"),
        render: function () { return soyWizNode('<ul class="soy-rev">' + soyFragReview() + "</ul>"); },
        validate: function () {
          return soyNApply() ? null : edt("admin:soy:need-a-sheet", "Select at least one sheet.");
        } }
    ];
  }

  function soyOpenWizard(from) {
    var C = BSI.components;
    var wiz = C.wizard({
      title: edt("admin:soy:wiz-title", "Start of Year Wizard"),
      class: "soy-wiz", state: SOY, steps: soyWizSteps(),
      leads: { next: edt("admin:soy:lead-next", "Unable to Continue. "),
               apply: edt("admin:soy:lead-apply", "Unable to Save Changes. ") },
      /* Back to the page, with everything already ticked still ticked — SOY is one object and
         both views read it, so repainting is the whole of "returns to the page". */
      onFullForm: function () { soyPaint(); },
      apply: { label: edt("admin:soy:apply", "Apply Changes"),
               onApply: function () { soyPaint(); } }
    });
    wiz.open(from);
  }

'''

edit(APP, "the stub renderer becomes the screen", STUB, RENDERER)


def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        a, b = (new, old) if REVERT else (old, new)
        n = files[path].count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = files[path].replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either SOY-2 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-2 %s." % ("reverted" if REVERT else "applied"))
    print("  Next:  node ops/build_public.mjs   (the new edt() keys are inside the ADMIN-TEXT\n"
          "         region, so netlify/lib/builtin-admintext.mjs is stale until this is run)\n"
          "         node SOY2-VERIFY.mjs\n")

run()
