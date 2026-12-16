/* The in-page classifier. Pure DOM, no imports — injected into the running page and also
 * runnable under jsdom for calibration.
 *
 * ONE question: can a director click this text and change it?
 * The answer is ONE thing: does the element carry data-edit (or legacy data-cms)?
 * repo/assets/js/editor.js reads nothing else. `data-nostamp` is NOT a runtime lock —
 * grepping editor.js for it returns zero. It is an input to the auto-stamp pass only.
 */
(function (root) {
  // Kept in step with app.js. If AUTO_SEL there changes, this is wrong until it is updated —
  // the driver verifies the two match before it trusts a single finding.
  var AUTO_SEL =
    "h1,h2,h3,h4,p,li,button,label,summary,th,figcaption,a.btn,.area-card-title,.res-title," +
    ".step-of,.mod-meta,.aid-src,.contact-need,.contact-role,.chk span,.lbl,.who-h,.route-what," +
    ".progress-num,.req-due,.card-badge";

  /* Regions whose entries are keyed by position and REORDER when a new one is added. Declared
     here beside AUTO_SEL because it is the same kind of fact: a list this file has to know by
     name. `.cl-rel` is a release card on the Changes page; the version jump-list above them
     is rebuilt newest-first from the same array. */
  var REORDERING_RECORD = '.cl-rel, nav.jump-list[aria-label="Jump to a version"]';

  /* The notice document — the bytes a member's acceptance record is a hash OF. Declared here for
     the same reason as REORDERING_RECORD: a list this file has to know by name. `.legal-doc` is a
     card on #/module/legal, `.notice-doc` the panel on #/notice and inside the admin pane, and the
     section jump-list is built from the document's own headings. */
  /* THE MERGE TOKEN A TRAINING SENTENCE POINTS AT, and it is a SIXTH legitimate reason to be
     locked rather than a sixth excuse. app.js says so at the render site, in the code rather
     than in a report: "The id is shown, never typed. A training sentence points at it, so a
     director has to be able to see which one they are editing — and must not be able to change
     it and silently break a sentence three modules away."

     So {c1} through {c16} on #/admin/contacts are read by a person who must not change them.
     That is the same shape as the notice document and the reordering record: correct to lock,
     for a reason the code states. Scoped to the <code> element ALONE and never to its <p>, whose
     label "Appears in Training As" is ordinary copy, carries a key and is in the sheet. */
  var CONTACT_TOKEN = '.ct-id code';

  var NOTICE_DOCUMENT = '.legal-doc, .notice-doc, .notice-dlg-doc, .legal-s, .anot-sec, ' +
    'nav.jump-list[aria-label="Jump to a section"]';
  /* WIDENED 27 August 2026, by measurement rather than by guess. A random sample of 40 open
     findings put 5 of them on #/admin/notice — notice text this file was still calling
     unreachable because the first three selectors named PAGE containers and missed the two
     places the same document also draws:
       .legal-s        every section `noticeDocHTML()` emits, on #/notice and inside the read
                       dialog — one container per section, so it does not matter which page.
       .anot-sec       the admin editor's own fold, where each section is an <input class="anot-h">
                       for the heading and a <div class="rt-editor" contenteditable> for the words.
                       That is two routes to editing it, not none.
       .notice-dlg-doc the read dialog's body.
     Naming pages was the mistake; these name the DOCUMENT, wherever it is drawn. */

  // The nine ways a visible string ends up unclickable, in the order autoStampRun() applies them.
  // Order matters: the FIRST one that matches is the cause, and the cause decides the fix.
  function whyNotStamped(el, doc) {
    /* EDITOR CHROME IS TESTED FIRST, AND IT WAS NOT. 26 August 2026.
       This test used to sit sixth, below outside-view. editor.js builds its save bar with
       `mk("div", "el-ui el-bar")` and appends it to document.body, not into #view — so for
       every one of its own labels, "Editing", "No changes yet", Theme, Hidden…, Advanced,
       Export, "Save for everyone" and Done, the outside-view branch answered first and booked
       the editor's own interface as unreachable member-facing text. That is the same ten
       findings on every route walked with --edit, which is roughly 710 phantom defects across
       71 routes, and it made the edit-mode run useless for the thing it exists to measure.
       Where a node LIVES cannot decide this, because chrome is deliberately outside the view.
       What it IS decides it, and .el-ui is what it is — the same class finishExit() sweeps. */
    if (el.closest(".el-ui")) {
      return { why: "editor-chrome", fix: "Part of the editor's own interface. Correct to skip." };
    }
    var view = doc.getElementById("view");
    if (!view || !view.contains(el)) {
      return { why: "outside-view",
               fix: "It lives in repo/index.html, not in a rendered route. autoStampRun() only walks #view — header, nav, search and footer are never visited. Wrap it with ed()/edb() at its source." };
    }
    /* A POSITIONAL RECORD THAT REORDERS. 26 August 2026, and it is a FOURTH legitimate reason
       to be locked, beside a computed number, a message the server composes, and a name that
       comes from the roster.

       The release cards on #/module/changelog are keyed by POSITION, and releases are added
       newest-first, so every card shifts down by one the next time anything ships. A stored
       override on "For members" under v1.0.0 would silently re-point onto v1.1.0's list at the
       next publish — the director would have edited one release and changed a different one,
       with nothing on screen to say so. The version jump-list reorders for the same reason.
       That is not a lock to remove; it is the only correct behaviour until these entries are
       keyed by their version rather than their place, which is a rebuild and not a repair.

       236 correct locks were booked as defects for this, which is most of what the Changes page
       contributes to the total and enough to make the page look like the worst on the site. */
    if (el.closest(REORDERING_RECORD)) {
      return { why: "reordering-record",
               fix: "A record keyed by POSITION whose entries reorder — new releases are added newest-first, so a stored override would re-point onto a different entry at the next publish. Correct to lock. It becomes editable only by keying the entries on their version instead of their place." };
    }
    /* A NOTICE DOCUMENT, AND IT IS A FIFTH LEGITIMATE REASON TO BE LOCKED. 27 August 2026.

       This pass asks one question — does the element carry data-edit — and for the notice it was
       the WRONG question, so it answered no about 1,400 times. The privacy notice, the terms and
       the AI policy carry no key ON PURPOSE. app.js says why, at the render site: "these bytes are
       hashed into every acceptance record, so they must never pick up a page override." A member
       agrees to a version and a sha256; a free-text override would let them have agreed to words
       the acceptance record does not name.

       They are NOT unreachable. `noticeInlineArmable()` is `isAdmin() && editing()`, and in edit
       mode `noticeInlineFields()` repaints every section as a contenteditable heading and body,
       matched by the stable id `#lg-<id>` and never by position, saved as a VERSION. So a director
       can click these words and change them — through the notice editor, which is the only path
       that also moves the hash and the acceptance record together.

       Booking them as text "a person can read and cannot change" was false, and it was 1,400-odd
       of a 3,481 total: the four notice routes were the four worst pages on the site for no
       reason. Counted as expected, like reordering-record, and for the same kind of reason. */
    if (el.closest(NOTICE_DOCUMENT)) {
      return { why: "notice-document",
               fix: "The notice document. It carries no key deliberately — its bytes are hashed into every acceptance record, so a page override would let a member have agreed to words the record does not name. A director edits it in place in edit mode, where noticeInlineFields() repaints each section as a contenteditable field saved as a new VERSION. Correct to lock, and reachable by the only path that moves the text and the hash together." };
    }
    if (el.matches(CONTACT_TOKEN)) {
      return { why: "contact-token",
               fix: "The merge token a training sentence points at, shown so a director can see which contact a row belongs to. app.js says at the render site that it must not be editable: changing it would silently break a sentence in another module. Correct to lock." };
    }
    if (el.closest("[data-nostamp]")) {
      var owner = el.closest("[data-nostamp]");
      return { why: "nostamp",
               fix: "A data-nostamp ancestor. CLAUDE.md rule 7 allows nostamp on counts, positions and progress numbers ONLY — a blanket nostamp over content is a defect with a citation, not a decision. Check whether this region is content." ,
               region: owner.getAttribute("data-nostamp") || "(empty)" };
    }
    if (el.hasAttribute("data-noedit")) {
      return { why: "data-noedit", fix: "Explicitly opted out. Confirm that is still intended." };
    }
    if (el.closest("[data-edit],[data-cms]")) {
      return { why: "stamped-ancestor",
               fix: "An ancestor carries the key, so this text is editable AS PART OF that ancestor's value. Usually fine. It is a defect only if the two need editing separately." };
    }
    if (el.querySelector("[data-edit],[data-edit-img],[data-edit-icon],[data-cms]")) {
      return { why: "stamped-descendant",
               fix: "It contains a stamped child, so the pass skips the parent. The parent's own loose text is unreachable." };
    }
    if (!el.matches(AUTO_SEL)) {
      return { why: "not-in-AUTO_SEL",
               fix: "The commonest silent lock after nostamp. AUTO_SEL never visits a,span,div,td,dt,dd,strong,h5,h6,small,option,legend. Either wrap it at source with ed()/edb(), or give it a class AUTO_SEL already lists." };
    }
    var own = ownText(el);
    if (own.replace(/\s/g, "").length < 2) {
      return { why: "too-short", fix: "Under two characters of own loose text. Correct to skip." };
    }
    return { why: "should-have-been-stamped",
             fix: "It matches AUTO_SEL, has no nostamp and no stamped relative, yet carries no key. autoStampRun() did not run on this route, or ran before this element existed. Re-check after a full render." };
  }

  /* THE COPY REVIEW SHEET IS A FOURTH ROUTE TO CHANGING A WORD, and this file did not know it.
     27 August 2026, found by sampling 40 open findings: 5 of them are exact entries in
     `window.__COPY_INDEX__`, which is what fold_preview.py builds and what the copy-review CSV
     round trip reads. A director cannot CLICK those words, but they can change them — so
     reporting them as "text a person can read and cannot change" is false.

     It is a FLAG, not a cause, and that distinction is the whole design. The cause says why the
     string is not clickable and decides the fix; this says whether it is reachable anyway. Made a
     cause it would have to be tested somewhere in the order, and wherever it went it would either
     mask the real cause or never fire at all.

     Matched WHOLE, never as a substring. The first version of this test used indexOf and called
     "DD" — somebody's initials — reachable, along with "Email" and every string containing the
     words "Badger Supports". */
  var COPY = null;
  function copySet(win) {
    if (COPY) return COPY;
    COPY = {};
    try {
      var ix = win.__COPY_INDEX__;
      var blob = (ix && ix.blob) || "";
      var lines = blob.split("\n");
      for (var i = 0; i < lines.length; i++) {
        var bar = lines[i].indexOf("|");
        if (bar > 0) COPY[lines[i].slice(bar + 1).trim()] = 1;
      }
    } catch (e) { /* no index on the page: every finding simply carries the flag false */ }
    return COPY;
  }

  function ownText(el) {
    var s = "";
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3) s += el.childNodes[i].nodeValue;
    }
    return s.trim();
  }

  function visible(el, win) {
    if (!el.getClientRects || el.getClientRects().length === 0) return false;
    var cs = win.getComputedStyle ? win.getComputedStyle(el) : null;
    if (!cs) return true;
    return cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0";
  }

  /* Returns every element carrying visible loose text, each with its key or the reason it has none. */
  function scan(doc, win, opts) {
    opts = opts || {};
    var out = [], seen = 0;
    var all = doc.querySelectorAll("body *");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var t = ownText(el);
      /* STAMPED AND EMPTY IS NOT A PASS, and this pass used to record it as one. 26 August 2026.
         The check below drops anything with under two characters of loose text BEFORE it asks
         whether a key is present, so an element carrying data-edit and showing NOTHING was never
         seen at all — it counted as neither a finding nor a string. A director looking at the
         screen sees a blank button; the report says the screen is fine.
         Found by causing it: `app:row:remove` was added to the ADMIN-TEXT region of app.js, and
         the published bundle rewrites a built-in default in that region to `A("<key>")`, which
         returns "" until the admin text arrives from the server. The local rig had imported
         netlify/lib/builtin-admintext.mjs before it was regenerated, so all 75 Remove buttons
         painted 44x44 and empty — and this pass reported 75 strings NEWLY REACHABLE.
         app.js:25887 says that split is proved by `ops/_probe_admintext.mjs`, "registered in
         gates/registry.mjs". Neither is true today: no such file exists and the registry does
         not mention it. Nothing else on this site can see an empty stamped element, so it is
         reported here.
         An element with element children is excluded — an icon-only control is a stamped span
         holding an <svg> and no words, which is correct and common. */
      var keyed = el.getAttribute("data-edit") || el.getAttribute("data-cms");
      if (keyed && !el.children.length &&
          String(el.textContent || "").replace(/\s|\u00a0/g, "").length === 0 &&
          (!opts.includeHidden ? visible(el, win) : true)) {
        seen++;
        out.push({
          text: "(nothing — the key resolves to an empty string)",
          tag: el.tagName.toLowerCase(),
          cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || "",
          why: "stamped-empty",
          fix: "The element carries a key and paints nothing. A director sees a blank control. Commonest cause on this site: a built-in default inside app.js's ADMIN-TEXT region, which the published bundle rewrites to A(\"key\") — that returns \"\" until the admin text arrives, so a rig holding a stale netlify/lib/builtin-admintext.mjs blanks every new admin string. Restart the rig after regenerating it; if it survives a restart, the key is missing from the generated table.",
          region: keyed
        });
        continue;
      }
      if (t.replace(/\s/g, "").length < 2) continue;
      if (el.closest("script,style,noscript,template")) continue;
      if (!opts.includeHidden && !visible(el, win)) continue;
      seen++;
      var key = el.getAttribute("data-edit") || el.getAttribute("data-cms");
      if (key) continue;                       // clickable — nothing to report
      var r = whyNotStamped(el, doc);
      out.push({
        /* TRUNCATED FOR THE REPORT, WHOLE FOR THE TESTS. `text` is cut at 90 characters so a
           finding fits on a line, and every reachability test in editability.mjs was then run
           against the CUT string — so a long string whose head matched nothing was reported even
           when its whole self was a join of strings the sheet carries. Two of the last eight
           open findings were that and nothing else: the design system's token index and a
           resource's address-and-hours line. The cap on `full` is generous rather than absent,
           because a <pre> could otherwise carry the whole page into the JSON. */
        text: t.slice(0, 90),
        full: t.slice(0, 4000),
        tag: el.tagName.toLowerCase(),
        cls: (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || "",
        why: r.why, fix: r.fix, region: r.region || "",
        /* Not clickable — but is it reachable at all? See copySet() above. */
        viaCopyIndex: !!copySet(win)[t]
      });
    }
    return { scanned: seen, unreachable: out, autoSel: AUTO_SEL };
  }

  root.EDITABILITY = { scan: scan, whyNotStamped: whyNotStamped, AUTO_SEL: AUTO_SEL, ownText: ownText };
})(typeof window !== "undefined" ? window : globalThis);
