/* SEARCH ALL TEXT — Admin › Search All Text. EDIT-SEARCH, 10 October 2026; its own page since round 2, 11 October.

   His message of 10 October 2026: "in the edit mode I want a search mode that can search for any Intranet text to edit
   it". Round 1 put it in edit mode's View menu, inside assets/js/editor.js, which every page downloads, so every member
   paid about 2.9 KB compressed for a tool only an editor opens. His answer when the Batch 39 report said so: "Maybe it
   can be it's own separate admin page, so it only loads when it is needed". This file is that page's code, and nothing
   names it: index.html does not (ops/build_public.mjs refuses one that does), app.js loads it when #/admin/textsearch
   opens (textSearchLoad()), and the plain editor asks it for a long string's whole wording (EDIT_CONFIG.wholeTextFn). A
   folded preview has no sibling file to load, so it carries this one as an inert block (repo/scripts/fold_preview.py).
   Edit mode's "Search all text" opens the page. The hidden-text finder stays in editor.js: it answers "what is on THIS
   page"; this answers "where are these words", on every page.

   FOUR SOURCES, ONE ROW PER KEY.
     · THE COPY INDEX: every string app.js and the page scripts can draw, filed under the page it belongs to. It keeps
       60 characters of each, so the whole wording comes from copy-text.js, which nothing but this page and the plain
       editor ever loads (repo/scripts/fold_preview.py writes both files from one scan).
     · EVERY MODULE PAGE, READ WHEN THIS PAGE FIRST OPENS (round 3, below). A module page's own words are keyed only
       when the page draws them (help:hours:h, auto:…), so this page has the site draw each one and reads it.
     · THE PAGES DRAWN IN THIS BROWSER: the editor's state.ctx, which snapshotOriginals() already keeps for every
       element it has seen, and where.
     · THIS PAGE: whatever is stamped in front of us now.
     · THE SAVED WORDS THEMSELVES (EDITABILITY, 12 November 2026): every key holding a saved change is a row,
       whether or not any source above still vouches for it — see CHOOSING A ROW.
   A saved change is searched by its saved words, never by the built-in ones it replaced.

   IT NEVER WRITES OR SENDS. What is typed is not logged or posted anywhere (iron rule 5); since 15 November 2026
   (his ruling on the quality-of-life research, proposal 4) the typed words are also kept in session storage in the
   admin's own browser, so a reload does not lose them — session storage only, never sent, and gone with the tab. The requests it can
   cause are the one GET of this file, the one of copy-text.js, and the reads each module page makes when it is opened.

   CHOOSING A ROW. Choosing a result is asking to edit it, so out of edit mode edit mode comes on first, through the
   host's own door (startEdit(), which asks mayEditPage()). The element is the editor wherever there is one: on this
   page it is revealed and armed, as the finder does; on one other page, with nothing unsaved, that page opens and the
   words are armed once it has drawn them. Anywhere else the plain editor opens, writing through the same channel, but
   ONLY for a key the copy index vouches for or that is on this page now: a key remembered from an earlier visit may
   belong to a screen rebuilt since, and an override written to a dead key looks saved and changes nothing.
   That refusal stands for a key with nothing saved under it. A key that already HOLDS saved words is the opposite
   case (EDITABILITY, 12 November 2026): the words exist, so refusing to open them leaves them impossible to read,
   correct or clear. The live site held a saved "ASM Professional Staff " under a positional key the Business
   page's rebuild had left behind, and no tool on the site could reach it — not the search (its row dead-ended in
   a toast), not the page's hidden-text finder (a positional key is in neither of its two sources). So a row whose
   key holds saved words may always open the plain editor, on those saved words; where no element carries the key
   any more, the editor says so in terms (the row's unplaced flag) rather than letting a save look like a change
   to a page. Writing NEW words to a key that holds none and is vouched for by nothing still refuses, as above.
   RECORDS WITH EDITORS OF THEIR OWN STAY OUT: a resource's own name and description belong to Resources.

   THE PAGE'S OWN WORDS — the box, the status line, the three group headings — are edit mode's own, as they were in
   the View menu's panel, and like the rest of edit mode they carry no key. The page's title, menu label and note are
   app.js's, keyed like every Admin page's. The list sits inside [data-nostamp], so edit mode neither stamps nor arms
   it and a result stays a button while editing.
   NOTE: this file is inlined into the folded preview — never write a literal closing script tag, or an HTML comment
   opener, anywhere in it (comments included); the fold refuses one. */
(function () {
  "use strict";
  var BSI = (window.BSI = window.BSI || {});

  /* THE EDITOR'S OWN PIECES, borrowed rather than copied: editor.js lends them on EDIT_LAYER.kit(), so the copy
     index's preview rule, the reveal, the arming and the plain editor each stay in one place. */
  function kit() {
    var L = window.EDIT_LAYER;
    return (L && typeof L.kit === "function") ? L.kit() : null;
  }
  function mk(tag, cls, text) { var el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function each(obj, fn) { for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k)) fn(k, obj[k]); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  var copyTextBusy = false, copyTextWait = [];
  function copyTextMap() { var t = window.__COPY_TEXT__; return (t && t.t) || null; }
  /* Fetched once, the first time it is needed. The published site has assets/js/copy-text.js, which index.html
     deliberately does not name; a folded preview carries the same JSON in an inert block. Either way
     a member who never opens the search downloads nothing more than before. A failed load is said out loud by the
     caller and tried again the next time. */
  function loadCopyText(cb) {
    if (copyTextMap()) { cb(true); return; }
    copyTextWait.push(cb);
    if (copyTextBusy) return;
    copyTextBusy = true;
    var done = function () {
      copyTextBusy = false;
      var w = copyTextWait; copyTextWait = [];
      w.forEach(function (f) { try { f(!!copyTextMap()); } catch (e) {} });
    };
    var inl = document.getElementById("copy-text-inline");
    if (inl) {
      try { window.__COPY_TEXT__ = JSON.parse(inl.textContent); } catch (e) {}
      setTimeout(done, 0);
      return;
    }
    /* At its plain address: no page names copy-index.js any more (COPY-INDEX-SPAN), so there is no tag to sit beside.
       The address is not a static file any more — netlify/functions/editor-copy.mjs answers it, and only for a
       signed-in director or super admin (source-exposure fixes, 15 November 2026). A refusal is a failed script
       load, which the caller already knows how to say out loud. */
    var stamp = (window.CONFIG && window.CONFIG.BUILD_STAMP) || String(Date.now());
    var s = document.createElement("script");
    s.src = "assets/js/copy-text.js?v=" + encodeURIComponent(stamp);
    s.onload = done; s.onerror = done;
    document.head.appendChild(s);
  }
  /* The whole built-in wording, or null while only the cut is known. A full text is trusted only where it begins
     exactly as the preview does, so a copy-text.js left over from another build cannot hand back someone else's
     words. */
  function fullWords(K, key, preview) {
    if (!K.isCut(preview)) return preview || "";
    var m = copyTextMap(), t = m && m[key];
    return (typeof t === "string" && t.slice(0, 59) === preview.slice(0, 59)) ? t : null;
  }
  /* The plain editor's question (EDIT_CONFIG.wholeTextFn): the whole wording of a string whose preview is cut. */
  function wholeText(key, preview, cb) {
    loadCopyText(function () { var K = kit(); cb(K ? fullWords(K, key, preview) : null); });
  }

  var SEARCH_NAV = { account: 1, announcements: 1, home: 1, resources: 1, events: 1, "module/skills-guide": 1 };
  var SEARCH_KINDS = { "*": "Site-wide", module: "Module pages", area: "Area pages", person: "Person pages", signin: "Sign-in page" };
  var SEARCH_WHERE = { p: "in a pop-up", m: "in a message", t: "in a tooltip or label", e: "in an empty state" };
  var SEARCH_CAP = 100;
  function recordKey(k) { return /^res:[^:]+:(name|what)$/.test(k); }
  var HOST = {};
  /* A page by the name the site already gives it (the host's pageName), never a list of names kept here. */
  function pageName(route) {
    if (SEARCH_KINDS[route]) return SEARCH_KINDS[route];
    var n = "";
    try { n = HOST.pageName ? HOST.pageName(route) : ""; } catch (e) { n = ""; }
    return n || route;
  }
  /* MATCHING IGNORES CASE, ACCENTS AND THE SHAPE OF QUOTES AND DASHES, one character for one, so a match found in the
     folded words is at the same place in the words shown and can be marked there. */
  var FOLD = {};
  function fold1(ch) {
    var c = FOLD[ch];
    if (c != null) return c;
    if (/[‘’‚‛′`]/.test(ch)) c = "'";
    else if (/[“”„‟″]/.test(ch)) c = '"';
    else if (/[‐-―−]/.test(ch)) c = "-";
    else if (/\s/.test(ch)) c = " ";
    else {
      c = ch;
      try { c = c.normalize("NFD").replace(/[̀-ͯ]/g, ""); } catch (e) {}
      c = c.toLowerCase();
      if (c.length !== 1) c = c.charAt(0) || ch;
    }
    FOLD[ch] = c;
    return c;
  }
  function foldStr(s) { var o = ""; for (var i = 0; i < s.length; i++) o += fold1(s.charAt(i)); return o; }
  /* Built-in wording can carry entities (&amp;, &rsquo;); a textarea decodes them as text and runs nothing. */
  var entBox = null;
  function decodeEnt(s) {
    if (s.indexOf("&") < 0) return s;
    if (!entBox) entBox = document.createElement("textarea");
    entBox.innerHTML = s;
    return entBox.value;
  }
  function searchRows(K) {
    var state = K.state, plainText = K.plainText;
    var ci = window.__COPY_INDEX__, rows = [], byKey = {}, ov = state.data.text;
    function saved(k) { return ov[k] != null ? plainText(ov[k]) : null; }
    function seenWords(k) {
      var c = state.ctx[k];
      return state.orig.text[k] != null ? plainText(state.orig.text[k]) : (c && c.orig ? plainText(c.orig) : "");
    }
    function add(r) {
      if (!r.words || byKey[r.key] || recordKey(r.key)) return;
      r.stored = ov[r.key] != null;
      r.disp = decodeEnt(r.words); r.fold = foldStr(r.disp);
      rows.push(r); byKey[r.key] = r;
    }
    if (ci && typeof ci.list === "function") {
      ci.list().forEach(function (e) {
        var c = state.ctx[e.key];
        var built = e.text ? fullWords(K, e.key, e.text) : null;
        var words = saved(e.key);
        if (words == null) words = built != null ? built : (seenWords(e.key) || e.text.slice(0, 59));
        add({ key: e.key, words: words, kind: e.kind, where: e.where, vouched: true,
              routes: e.routes.map(function (i) { return ci.routes[i]; }), seen: (c && c.route) || "",
              text: built != null ? built : (e.text || seenWords(e.key)) });
      });
    }
    /* Read in this load of the page, so as current as this page: the plain editor may write to one (vouched). */
    each(READ.words, function (k, rd) {
      if (byKey[k]) return;
      var w = saved(k);
      add({ key: k, words: w != null ? w : rd.words, kind: "?", where: "", vouched: true, routes: [], seen: rd.route,
            step: rd.step, text: seenWords(k) || rd.words });
    });
    each(state.ctx, function (k, c) {
      if (!c || byKey[k]) return;
      var w = saved(k);
      add({ key: k, words: w != null ? w : seenWords(k), kind: "?", where: "", vouched: false, routes: [],
            seen: c.route || "", text: seenWords(k) });
    });
    Array.prototype.forEach.call(document.querySelectorAll(K.TEXT_SEL), function (el) {
      var k = K.keyOf(el);
      if (!k || byKey[k]) return;
      var w = saved(k);
      add({ key: k, words: w != null ? w : plainText(el.innerHTML), kind: "?", where: "", vouched: false,
            routes: [], seen: K.routeNow(), text: state.orig.text[k] != null ? plainText(state.orig.text[k]) : plainText(el.innerHTML) });
    });
    /* THE SAVED WORDS THEMSELVES, 12 November 2026. Every key holding a saved change that no source above has
       rowed: a positional key names its page inside itself; a named key whose string has left the code has no
       page to name, so it files under its own group in the draw. Before this date the sweep took positional keys
       only, so a saved change under a retired named key had no row at all. text is the saved wording itself:
       the plain editor opens on it, and its whole-wording guard never applies to a key already holding words. */
    each(ov, function (k, v) {
      if (byKey[k]) return;
      var m = /^auto:([^:]*):/.exec(k);
      add({ key: k, words: plainText(v), kind: "?", where: "", vouched: false, routes: [],
            seen: m ? m[1] : "", text: plainText(v) });
    });
    return rows;
  }
  /* The element to take somebody to: one they can see, if the key is drawn more than once. */
  function bestEl(K, key) {
    var els = K.findAllText(key);
    for (var i = 0; i < els.length; i++) if (!K.whyHidden(els[i])) return els[i];
    return els[0] || null;
  }
  /* Drawn, but behind a closed pop-up or on a switched-off control: nothing to click, so the plain editor, which
     repaints the words where they stand. Otherwise revealed and armed. Asked wherever an element is found: on this
     page, and on the page a result opened (round 2, where every other page's string arrives that way). */
  function armOrEdit(K, el, editor) {
    if (el.closest("dialog:not([open])") || K.whyHidden(el) === "disabled") editor();
    else K.revealAndArm(el);
  }
  /* A closed pop-up on THIS page is another page's, left in the document after that page was shown (the event pop-up
     stays in it once opened): this page's own frame has none. So its words are not "On this page" and are not opened
     here; choosing one opens its own page and finds it there, as round 1 found it from that page. */
  function leftOver(el) { return !!el.closest("dialog:not([open])"); }
  function searchGroup(r, ctx) {
    var one = r.routes.length === 1 && !SEARCH_KINDS[r.routes[0]] ? r.routes[0] : "";
    if (ctx.dom[r.key]) return "here";
    if (one) return ctx.ids.indexOf(one) >= 0 ? "here" : "other";
    if (!r.routes.length && r.seen) return r.seen === ctx.route ? "here" : "other";
    if (r.stored && !r.routes.length && !r.seen) return "saved";
    return "many";
  }
  function searchTarget(r) {
    if (r.routes.length === 1 && SEARCH_NAV[r.routes[0]]) return r.routes[0];
    if (r.seen && !/^(signin|notice)\b/.test(r.seen)) return r.seen;
    return "";
  }
  function searchWhere(r) {
    var pages = r.routes.length ? r.routes.map(pageName) : (r.seen ? [pageName(r.seen)] : []);
    var s = pages.slice(0, 3).join(", ") + (pages.length > 3 ? " and " + (pages.length - 3) + " more" : "");
    var w = SEARCH_WHERE[r.where];
    return s && w ? s + " · " + w : (s || w || "");
  }
  /* THE LINE THE MATCH SITS IN (QOL proposal 3, 15 November 2026). A row used to show a 160-character window
     cut round the first match, mid-word and mid-sentence at both ends, so a row for a long string showed a
     fragment the reader still had to open the row to place. The words reach this page with their whitespace
     already folded to single spaces (the editor's plainText), so the line a match sits in is its sentence:
     the run between the sentence ends either side of the first match. A string that is itself one short
     line — a label, a heading — is its own sentence and shows whole, as it did. A sentence longer than
     LINE_MAX is windowed round the match as before, but the cut is snapped to word boundaries. */
  var SNIP_MAX = 160, LINE_MAX = 220;
  var SNIP_ABBREV = { "e.g": 1, "i.e": 1, "etc": 1, "vs": 1, "mr": 1, "mrs": 1, "ms": 1, "dr": 1, "st": 1,
                      "u.s": 1, "u.s.a": 1, "a.m": 1, "p.m": 1, "no": 1 };
  /* Is the . ! ? or … at i a sentence end? A decimal point, an initial and a known abbreviation are not;
     an end is only an end where the next sentence can begin — the string ends, or a space and then a capital,
     a digit or an opening quote follows (closing quotes and brackets belong to the sentence that is ending). */
  function sentenceEndAt(disp, i) {
    var ch = disp.charAt(i);
    if (ch === ".") {
      var before = disp.slice(Math.max(0, i - 12), i);
      var word = (before.match(/[A-Za-z]+(?:\.[A-Za-z]+)*$/) || [""])[0].toLowerCase();
      if (SNIP_ABBREV[word] || word.length === 1) return false;
      if (/\d$/.test(before) && /^\d/.test(disp.slice(i + 1))) return false;
    }
    var j = i + 1;
    while (j < disp.length && /["”’'\)\]]/.test(disp.charAt(j))) j++;
    if (j >= disp.length) return true;
    if (disp.charAt(j) !== " ") return false;
    return /[A-Z0-9"“‘\(]/.test(disp.charAt(j + 1));
  }
  /* The sentence holding [from, to): back to just after the previous end, forward to just past the next one. */
  function lineSpan(disp, from, to) {
    var start = 0, end = disp.length, i;
    for (i = from - 1; i >= 0; i--) {
      if (".!?…".indexOf(disp.charAt(i)) >= 0 && sentenceEndAt(disp, i)) {
        start = i + 1;
        while (start < from && disp.charAt(start) === " ") start++;
        break;
      }
    }
    for (i = to; i < disp.length; i++) {
      if (".!?…".indexOf(disp.charAt(i)) >= 0 && sentenceEndAt(disp, i)) {
        end = i + 1;
        while (end < disp.length && /["”’'\)\]]/.test(disp.charAt(end))) end++;
        break;
      }
    }
    return [start, end];
  }
  /* The line the first match sits in, every match in it marked. */
  function markSnippet(disp, fold, words) {
    var marks = [], MAX = SNIP_MAX;
    words.forEach(function (w) {
      for (var i = fold.indexOf(w); i >= 0 && marks.length < 40; i = fold.indexOf(w, i + w.length)) marks.push([i, i + w.length]);
    });
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var start = 0, end = disp.length;
    if (marks.length && end > MAX) {
      var line = lineSpan(disp, marks[0][0], marks[0][1]);
      start = line[0]; end = line[1];
      if (end - start > LINE_MAX) {
        start = Math.max(start, Math.min(marks[0][0] - 50, end - MAX));
        end = Math.min(end, start + MAX);
        if (end - start < MAX) start = Math.max(line[0], end - MAX);
        /* snap the cut to word boundaries, so the row neither begins nor ends mid-word */
        if (start > line[0]) { var sp = disp.indexOf(" ", start); if (sp >= 0 && sp < marks[0][0]) start = sp + 1; }
        if (end < line[1]) { var bk = disp.lastIndexOf(" ", end); if (bk > marks[0][1]) end = bk; }
      }
    }
    var out = start > 0 ? "…" : "", pos = start;
    marks.forEach(function (m) {
      var a = Math.max(m[0], pos), z = Math.min(m[1], end);
      if (z <= a) return;
      out += esc(disp.slice(pos, a)) + "<mark>" + esc(disp.slice(a, z)) + "</mark>";
      pos = z;
    });
    return out + esc(disp.slice(pos, end)) + (end < disp.length ? "…" : "");
  }
  /* THE CLOSEST WORD (QOL proposal 6, 15 November 2026). An empty result used to be the end of the road:
     "trainning", one letter out on a site whose text says "training" hundreds of times, got "No text matches
     that." and nothing else. When exactly one word of the query appears nowhere in the scanned text, the
     nearest word the scan did index is offered, one press to run it. The vocabulary is the scan's own words,
     counted by the rows holding them, so the suggestion is always a word that will match. The site's shared
     matcher (BSI.components.match) answers yes or no for one dropped or swapped letter but keeps no distance,
     so it cannot say which of several near words is nearest; this page measures the distance itself, over its
     own folded words only. Nothing close — a nonsense word, say — leaves the empty state exactly as it was. */
  var vocabRows = null, vocabMap = null, vocabMemo = {};
  function buildVocab(rows) {
    var map = {};
    rows.forEach(function (r) {
      var seen = {}, toks = r.disp.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+(?:['’\-][A-Za-zÀ-ÖØ-öø-ÿ0-9]+)*/g) || [];
      toks.forEach(function (t) {
        var f = foldStr(t);
        if (f.length < 3 || seen[f]) return;
        seen[f] = 1;
        var v = map[f] || (map[f] = { n: 0, forms: {} });
        v.n++;
        v.forms[t] = (v.forms[t] || 0) + 1;
      });
    });
    each(map, function (f, v) {
      var best = "", bn = -1;
      each(v.forms, function (t, n) { if (n > bn) { bn = n; best = t; } });
      v.disp = best;
    });
    return map;
  }
  function levDist(a, b) {
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur[0] = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[b.length];
  }
  /* The indexed word nearest w, or null where none is near: at most one letter out for a short word, two for
     a longer one. Equally near words are settled by the number of rows holding them — the word the site
     uses most is the likeliest intent — then by the alphabet, so the answer is stable. */
  function closestWord(rows, w) {
    if (vocabRows !== rows) { vocabRows = rows; vocabMap = buildVocab(rows); vocabMemo = {}; }
    if (w in vocabMemo) return vocabMemo[w];
    var maxD = w.length <= 4 ? 1 : 2, best = null, bestD = maxD + 1, bestN = -1;
    each(vocabMap, function (f, v) {
      if (f === w || Math.abs(f.length - w.length) > maxD) return;
      var d = levDist(w, f);
      if (d < bestD || (d === bestD && (v.n > bestN || (v.n === bestN && best && f < best)))) { best = f; bestD = d; bestN = v.n; }
    });
    return (vocabMemo[w] = best ? vocabMap[best].disp : null);
  }
  function searchChoose(r) {
    var K = kit();
    if (!K) return;
    if (!K.state.editing && !(HOST.edit && HOST.edit())) return;
    var editor = function () { K.keyEditor({ key: r.key, kind: r.kind, text: r.text }, K.refreshHiddenText); };
    /* The same editor, told the key has no element anywhere any more: it opens on the saved words and says so,
       rather than promising the words appear where they are used. Only for a key holding saved words. */
    var unplaced = function () { K.keyEditor({ key: r.key, kind: r.kind, text: r.text, unplaced: true }, K.refreshHiddenText); };
    var el = bestEl(K, r.key);
    if (el && !leftOver(el)) { armOrEdit(K, el, editor); return; }
    var to = searchTarget(r);
    if (to && to !== K.routeNow()) {
      if (!K.state.dirty) { goAndArm(K, to, r, editor, unplaced); return; }
      if (r.vouched) editor();
      else if (r.stored) unplaced();
      else K.toast("Unable to open that page with unsaved changes. Save or discard them first.");
      return;
    }
    if (r.vouched) editor();
    else if (r.stored) unplaced();
    else K.toast("Unable to open that text. It is not showing on this page right now.");
  }
  /* Open the page, wait until the words have drawn and held still for one look, then arm them. A page that redraws
     once more after that is armed again; edit mode ending on the way stops the wait. Words the copy index files in a
     pop-up, a message, a tooltip or an empty state are seldom drawn until something opens them, so for those the
     wait is a second, not the five a page's own words get to arrive, before the plain editor opens. */
  function goAndArm(K, to, r, editor, unplaced) {
    var tries = 0, last = null, most = SEARCH_WHERE[r.where] ? 7 : 33, stepped = false;
    location.hash = "#/" + to;
    (function poll() {
      if (!K.state.editing) return;
      var el = bestEl(K, r.key);
      /* A training section other than the one the module opens on: shown the way it was read (round 3). */
      if (!el && !stepped && r.step && HOST.trackStep && K.routeNow() === to) {
        try { stepped = HOST.trackStep(r.step.id, r.step.mid, r.step.i) > 0; } catch (e) { stepped = true; }
        if (stepped) el = bestEl(K, r.key);
      }
      if (el && el === last && el.isConnected && K.routeNow() === to) {
        armOrEdit(K, el, editor);
        setTimeout(function () {
          if (K.state.editing && !el.isConnected) { var again = bestEl(K, r.key); if (again) armOrEdit(K, again, editor); }
        }, 700);
        return;
      }
      last = el;
      if (++tries > most) {
        if (r.vouched) editor();
        else if (r.stored && unplaced) unplaced();
        else K.toast("Unable to find that text on " + pageName(to) + " right now.");
        return;
      }
      setTimeout(poll, 150);
    })();
  }

  /* ROUND 3 — EVERY MODULE PAGE, READ BEFORE IT IS OPENED. His ruling of 16 October 2026 on the Batch 39 question:
     "Yes, find them all". The first time this page opens, it has the site's own router open every module page behind a
     cover, reads the keyed words as each one settles, and comes back here. Drawing the pages out of sight instead was
     ruled out: a renderer writes into #view and wires listeners to document and window (module-skills.js), so a second
     copy drawn elsewhere would be a second live page.
     WHAT IT OPENS: the pages the host says this person can open (app.js, tsModulePages) — every module page and,
     since 12 November 2026, every area page — every job aid, every training module, and each section of each
     training module. A section is shown through the host's tsTrackStep,
     which moves the cursor the way Next does without marking the section read. It presses nothing, so nothing is
     completed, agreed or recorded: opening a page writes nothing (iron rule 5).
     ONCE PER LOAD OF THIS FILE, in memory only, so the words are the site's own as of this load and a reload reads them
     again. With unsaved changes it does not start, because it would have to leave this page. Stop, or Escape, keeps
     what was read and comes back. */
  var READ = { state: "", words: {}, read: 0, of: 0, stop: false };
  /* The typed words, kept for the tab in session storage (15 November 2026, his ruling on
     the quality-of-life research, proposal 4), so a reload — or any fresh load of this
     file — brings them back; held in memory alone they were lost with the page. Session
     storage only: never sent, never logged, gone when the tab closes, and an emptied box
     removes the kept copy. */
  var TS_KEEP = "bsi_ts_q";
  function tsKeepRead() { try { return sessionStorage.getItem(TS_KEEP) || ""; } catch (e) { return ""; } }
  function tsKeepWrite() {
    try {
      if (LAST_Q) sessionStorage.setItem(TS_KEEP, LAST_Q);
      else sessionStorage.removeItem(TS_KEEP);
    } catch (e) {}
  }
  var LAST_Q = tsKeepRead();
  var SETTLE_LOST = 1500, SETTLE_MAX = 10000;
  function coverOpen(stop) {
    var c = mk("div", "ts-cover"), inner = mk("div", "ts-cover-in");
    c.id = "ts-cover";
    c.setAttribute("role", "dialog");
    c.setAttribute("aria-modal", "true");
    c.setAttribute("aria-labelledby", "ts-cover-h");
    var h = mk("h2", "", "Reading Every Page");
    h.id = "ts-cover-h";
    var n = mk("p", "ts-cover-n");
    n.setAttribute("role", "status");
    var b = mk("button", "btn", "Stop");
    b.type = "button";
    b.addEventListener("click", stop);
    inner.appendChild(h); inner.appendChild(n); inner.appendChild(b); c.appendChild(inner);
    /* everything behind it is out of reach while the pages change under it */
    var made = [];
    Array.prototype.forEach.call(document.body.children, function (el) { if (!el.inert) { el.inert = true; made.push(el); } });
    document.body.appendChild(c);
    function key(e) { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); stop(); } }
    window.addEventListener("keydown", key, true);
    b.focus();
    return {
      count: function (i, of) { n.textContent = i + " of " + of; },
      close: function () {
        window.removeEventListener("keydown", key, true);
        made.forEach(function (el) { el.inert = false; });
        c.remove();
      }
    };
  }
  /* Drawn and still: the address is the page's, the site says the page has settled (view-ready, set once its last
     request has answered, and no skeleton), and the count of keyed words held for two looks in a row. A page that
     moved the address elsewhere (one that redirects) is passed over; one that never settles is read as it stands. */
  function settle(K, to, cb) {
    var t0 = Date.now(), last = -1;
    (function poll() {
      if (READ.stop) { cb(false); return; }
      var view = document.getElementById("view"), here = location.hash === "#/" + to;
      var n = here && view ? view.querySelectorAll(K.TEXT_SEL).length : 0;
      var ready = here && n > 0 && document.body.classList.contains("view-ready") && view.getAttribute("aria-busy") !== "true";
      if (ready && n === last) { cb(true); return; }
      last = ready ? n : -1;
      if (!here && Date.now() - t0 > SETTLE_LOST) { cb(false); return; }
      if (Date.now() - t0 > SETTLE_MAX) { cb(n > 0); return; }
      setTimeout(poll, 120);
    })();
  }
  function harvest(K, route, step) {
    var view = document.getElementById("view");
    if (!view) return;
    Array.prototype.forEach.call(view.querySelectorAll(K.TEXT_SEL), function (el) {
      var k = K.keyOf(el);
      if (!k || READ.words[k] || recordKey(k) || el.closest("dialog,.el-ui")) return;
      var w = K.plainText(el.innerHTML);
      if (w) READ.words[k] = { route: route, words: w, step: step };
    });
  }
  /* The pages a training module or the job aids link to under their own address: one per module, one per aid. */
  function subPages(p) {
    var view = document.getElementById("view"), out = [], pre = "#/" + p.route + "/";
    if (!view) return out;
    Array.prototype.forEach.call(view.querySelectorAll('a[href^="' + pre + '"]'), function (a) {
      var sub = a.getAttribute("href").slice(pre.length).split("?")[0].split("/")[0];
      if (!sub || sub === "tour") return;
      out.push({ route: p.route + "/" + sub, subs: false,
                 step: p.track && sub !== "acknowledge" ? { id: p.route.split("/")[1], mid: sub } : null });
    });
    return out;
  }
  /* Every section of one training module, in place: no address changes, so each is read as soon as it is drawn. */
  function sections(K, p, cb) {
    var n = 0, j = 0;
    try { n = HOST.trackStep(p.step.id, p.step.mid) || 0; } catch (e) { n = 0; }
    if (!n) { harvest(K, p.route, null); cb(); return; }
    (function one() {
      if (READ.stop || j >= n) { cb(); return; }
      var at = j++;
      try { HOST.trackStep(p.step.id, p.step.mid, at); } catch (e) { cb(); return; }
      harvest(K, p.route, { id: p.step.id, mid: p.step.mid, i: at });
      setTimeout(one, 0);
    })();
  }
  function readAll(K, again) {
    var pages = [], queued = {}, back = location.hash, i = 0;
    try { pages = (HOST.modulePages() || []).slice(); } catch (e) { pages = []; }
    pages.forEach(function (p) { queued[p.route] = 1; });
    READ.state = "reading"; READ.stop = false; READ.read = 0; READ.of = pages.length;
    var cover = coverOpen(function () { READ.stop = true; });
    function finish() {
      READ.state = READ.stop ? "stopped" : "done";
      cover.close();
      if (location.hash !== back) location.replace(back);
      else again();
    }
    function next() {
      cover.count(READ.read, READ.of);
      if (READ.stop || i >= pages.length) { finish(); return; }
      var p = pages[i++];
      location.replace("#/" + p.route);
      setTimeout(function () {
        settle(K, p.route, function (ok) {
          var done = function () { READ.read++; next(); };
          if (!ok) { done(); return; }
          if (p.step) { sections(K, p, done); return; }
          harvest(K, p.route, null);
          if (p.subs) subPages(p).forEach(function (q) { if (!queued[q.route]) { queued[q.route] = 1; pages.push(q); READ.of++; } });
          done();
        });
      }, 150);
    }
    next();
  }

  /* Nothing under 14px, a match marked by weight and the paper's own deep cream, never a team's colour. The rest of
     the page is Admin's shared layout (intranet.css, ADMIN LAYOUT — ONE SYSTEM); these rules are the result row,
     which is a button that reads as a line of text, the group toggle (which wears the fold's own chevron,
     intranet.css details.adm-fold, drawn here because this page carries its own styles), and the closest-word
     offer under the status line. */
  function css() {
    if (document.getElementById("ts-css")) return;
    var s = document.createElement("style");
    s.id = "ts-css";
    s.textContent =
      ".ts-list .ts-row{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:var(--adm-gap-pair);" +
        "width:100%;min-height:var(--target-min);margin:0;padding:0;border:0;background:none;text-align:left;font:inherit;" +
        "color:inherit;cursor:pointer}" +
      ".ts-list .ts-words{overflow-wrap:anywhere}" +
      ".ts-list .ts-row:hover .ts-words{text-decoration:underline}" +
      ".ts-list .ts-words mark{background:var(--cream-deep);color:inherit;font-weight:var(--fw-bold);border-radius:2px;padding:0 1px}" +
      ".ts-list .ts-group-toggle{display:flex;align-items:center;gap:var(--adm-gap-pair);width:100%;" +
        "margin:0;padding:0;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer}" +
      ".ts-list .ts-group-toggle::before{content:\"\";flex:0 0 auto;width:7px;height:7px;" +
        "border-right:2px solid currentColor;border-bottom:2px solid currentColor;" +
        "transform:rotate(-45deg);transition:transform var(--dur-1) var(--ease)}" +
      ".ts-list .ts-group-toggle[aria-expanded=\"true\"]::before{transform:rotate(45deg)}" +
      ".ts-list .ts-group-body[hidden]{display:none}" +
      "@media (prefers-reduced-motion:reduce){.ts-list .ts-group-toggle::before{transition:none}}" +
      /* the closest-word offer: a button that reads as a link, underlined because it acts */
      ".ts-sug .ts-sug-btn{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;" +
        "text-decoration:underline;cursor:pointer;min-height:var(--target-min)}" +
      /* the reading cover: the page's own paper over everything, edit mode's bar included, while the pages change */
      ".ts-cover{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;" +
        "padding:var(--s4);background:var(--cream);color:var(--ink)}" +
      ".ts-cover-in{text-align:center;max-width:28rem}" +
      ".ts-cover-n{margin:0 0 var(--s4);font-variant-numeric:tabular-nums}";
    document.head.appendChild(s);
  }

  /* THE PAGE. app.js draws the Admin frame and calls this with the card's box and two things only it knows: what the
     site calls a page (pageName) and how edit mode is turned on (edit). */
  function mount(box, host) {
    HOST = host || {};
    var K = kit();
    box.innerHTML = "";
    if (!K) { box.appendChild(mk("p", "adm-empty", "Unable to load the editor. Reload the page and try again.")); return; }
    css();
    var bar = mk("div", "adm-bar");
    var lab = mk("label", "sr-only", "Search all text");
    lab.htmlFor = "ts-find";
    var input = mk("input", "adm-find");
    input.id = "ts-find";
    input.type = "search";
    input.placeholder = "Find words on any page…";
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");
    bar.appendChild(lab); bar.appendChild(input);
    box.appendChild(bar);
    var note = mk("p", "adm-item-note ts-note");
    note.setAttribute("role", "status");
    note.setAttribute("aria-live", "polite");
    box.appendChild(note);
    /* the closest-word offer (proposal 6): its own line under the status, drawn only on an empty result
       where one query word appears nowhere in the scanned text and a near word is indexed */
    var sug = mk("p", "adm-item-note ts-sug");
    sug.hidden = true;
    box.appendChild(sug);
    var list = mk("div", "ts-list");
    box.appendChild(list);
    var rows = null, failed = false, unread = false, ctx = { dom: {}, ids: K.routeIdsNow(), route: K.routeNow() };
    /* which result groups stand open, by group id: a group a person opened stays open while they narrow the words */
    var openGroups = {};
    var FAILED = "Unable to load the full wording, so long text is searched by its first 60 characters only.";
    var UNREAD = "Unable to read every page with unsaved changes. Save or discard them first.";
    var again = mk("button", "btn", "Read Every Page");
    again.type = "button";
    again.hidden = true;
    again.addEventListener("click", function () { READ.state = ""; mount(box, host); });
    box.insertBefore(again, list);
    function status() {
      if (failed) return FAILED;
      if (unread) return UNREAD;
      return READ.state === "stopped" ? "Stopped after " + READ.read + " of " + READ.of + " pages." : "";
    }
    function draw() {
      list.innerHTML = "";
      sug.hidden = true;
      sug.innerHTML = "";
      var qv = input.value.trim();
      again.hidden = !rows || READ.state !== "stopped";
      if (!rows) { note.textContent = "Loading…"; return; }
      if (qv.length < 2) { note.textContent = qv.length === 1 ? "Type at least two letters to search." : status(); return; }
      var words = foldStr(qv).split(" ").filter(Boolean), phrase = words.join(" ");
      var hits = rows.filter(function (r) {
        var hay = r.fold + " " + foldStr(r.key);
        for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
        return true;
      });
      if (!hits.length) {
        /* one word of the query appears nowhere in the scanned text: offer the nearest indexed word in
           its place, the whole corrected query on the button so what runs is what is shown */
        var absent = [];
        words.forEach(function (w) {
          if (absent.indexOf(w) < 0 && !rows.some(function (r) { return r.fold.indexOf(w) >= 0; })) absent.push(w);
        });
        if (absent.length === 1) {
          var near = closestWord(rows, absent[0]);
          if (near) {
            var raw = qv.split(/\s+/);
            var corrected = raw.map(function (t, i) { return words[i] === absent[0] ? near : t; }).join(" ");
            sug.appendChild(document.createTextNode("Did you mean: "));
            var sb = mk("button", "ts-sug-btn", corrected);
            sb.type = "button";
            sb.addEventListener("click", function () {
              input.value = corrected;
              LAST_Q = corrected;
              tsKeepWrite();
              draw();
              input.focus();
            });
            sug.appendChild(sb);
            sug.hidden = false;
          }
        }
      }
      /* the whole phrase first, then the shortest wording: the likeliest string sits at the top */
      hits.sort(function (a, b) {
        var pa = a.fold.indexOf(phrase) >= 0 ? 0 : 1, pb = b.fold.indexOf(phrase) >= 0 ? 0 : 1;
        return pa - pb || a.disp.length - b.disp.length;
      });
      note.textContent = (status() ? status() + " " : "") +
        (hits.length ? hits.length + (hits.length === 1 ? " match" : " matches") : "No text matches that.");
      var groups = { here: [], other: [], many: [], saved: [] };
      hits.forEach(function (r) { groups[searchGroup(r, ctx)].push(r); });
      /* COLLAPSED GROUPS, 15 November 2026 (refresh round 3, R3-1; his ruling the same day). A common word's
         matches stood as one unbroken list — 217 matches, some 18,000px of it. The groups the draw already
         files by stand shut, each heading carrying its name and its count as it always did; the heading is
         now the group's own toggle and opens its matches in place. The scan, the matches and what choosing
         one does are untouched, and an opened group stays open across a redraw. */
      if (openGroups.here == null && groups.here.length > 0 && groups.here.length <= 25) openGroups.here = true;
      [["here", "On this page"], ["other", "On other pages"], ["many", "In more than one place"], ["saved", "Saved words only"]].forEach(function (g) {
        var mine = groups[g[0]];
        if (!mine.length) return;
        var sec = mk("section", "adm-sec");
        var tog = mk("button", "ts-group-toggle", g[1] + " · " + mine.length);
        tog.type = "button";
        tog.setAttribute("aria-expanded", openGroups[g[0]] ? "true" : "false");
        var head = mk("h2", "adm-sec-h");
        head.appendChild(tog);
        sec.appendChild(head);
        var body = mk("div", "ts-group-body");
        body.hidden = !openGroups[g[0]];
        var ul = mk("ul", "adm-list");
        mine.slice(0, SEARCH_CAP).forEach(function (r) {
          var li = mk("li", "adm-item");
          var b = mk("button", "ts-row"); b.type = "button";
          b.setAttribute("data-el-skey", r.key);
          b.innerHTML = '<span class="ts-words">' + markSnippet(r.disp, r.fold, words) + '</span>' +
            '<span class="adm-item-meta">' + esc(searchWhere(r)) + '</span>';
          b.addEventListener("click", function () { searchChoose(r); });
          li.appendChild(b);
          ul.appendChild(li);
        });
        body.appendChild(ul);
        if (mine.length > SEARCH_CAP) {
          body.appendChild(mk("p", "adm-item-note", "…and " + (mine.length - SEARCH_CAP) + " more here. Add another word to narrow the list."));
        }
        sec.appendChild(body);
        tog.addEventListener("click", function () {
          openGroups[g[0]] = !openGroups[g[0]];
          tog.setAttribute("aria-expanded", openGroups[g[0]] ? "true" : "false");
          body.hidden = !openGroups[g[0]];
        });
        list.appendChild(sec);
      });
    }
    /* what was typed survives the reading's round trip, and a reload besides — see TS_KEEP above */
    input.value = LAST_Q;
    input.addEventListener("input", function () { LAST_Q = input.value; tsKeepWrite(); });
    input.addEventListener("input", debounce(draw, 90));
    draw();
    input.focus();
    loadCopyText(function (ok) {
      if (!box.isConnected) return;
      failed = !ok;
      if (READ.state === "" && typeof HOST.modulePages === "function" && typeof HOST.trackStep === "function") {
        if (!K.state.dirty) { readAll(K, function () { if (box.isConnected) mount(box, host); }); return; }
        unread = true;
      }
      Array.prototype.forEach.call(document.querySelectorAll(K.TEXT_SEL), function (el) { var k = K.keyOf(el); if (k && !leftOver(el)) ctx.dom[k] = 1; });
      rows = searchRows(K);
      draw();
    });
  }

  /* readState: how far the reading got, for the editing gate's round-3 checks; it holds no words. */
  BSI.textSearch = { mount: mount, wholeText: wholeText,
    readState: function () { return { state: READ.state, read: READ.read, of: READ.of, words: Object.keys(READ.words).length }; } };
})();
