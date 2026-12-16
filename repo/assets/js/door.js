/* =============================================================================
   BADGER SUPPORTS CONNECT — THE DOOR (the sign-in shell)
   =============================================================================

   WHAT THIS FILE IS

   The only application script the published site serves to a visitor who is
   not signed in. It draws the sign-in screen — the same screen app.js draws,
   from the same code: every function that paints or runs that screen is
   carried here VERBATIM from app.js, and ops/check.mjs holds the two files'
   sign-in wording to the same answers, so the screen a visitor sees cannot
   drift from the one a member would be returned to. When a sign-in succeeds
   (or a stored session or remember token is already held), this file loads
   the application itself — the foundation scripts, app.js, the icon set, the
   skills register and the key aliases, in the order index.html used to print
   them — from addresses the server answers only to a request carrying a live
   session cookie (netlify/functions/app-scripts.mjs), and hands over to it.

   WHY IT EXISTS — EXPOSURE FIX 1, 30 November 2026

   Until today the whole portal — app.js and every module with it — was
   published as a static file anyone could fetch without signing in, so the
   site's entire feature map, its action names and its data shapes were
   readable by any passer-by or scanning agent. The walls were sound (the
   data never moved without a session); what stood outside them was the
   whole building's plan. Now the plan ships only to members: the build
   (ops/build_public.mjs) holds those files out of the published folder and
   writes them into netlify/lib/builtin-appscripts.mjs instead, the function
   serves them at their own addresses behind a session, and this door is
   all a stranger can read. The standalone doors (invite, status, the SSO
   doors and the rest) are separate small pages and stay public, as do the
   stylesheets: neither carries the portal's vocabulary.

   THE HAND-OVER

   app.js boots on DOMContentLoaded, and by the time this file has fetched
   it that event has already fired — so once the scripts are in, the door
   dispatches the event itself. That is safe on both paths. Published, this
   file is deferred, so it starts at once and its loads are network loads:
   they settle after the real event, and the application registers only
   then, so the dispatched event is the only one it ever hears. In the
   folded preview the door itself starts inside the real event's dispatch
   and the inline bodies run there too, so the dispatch is repeated there
   as well — a listener registered during a dispatch is not called for
   that event. Either way the application hears it exactly once.
   (icon-motion.js is the one other listener on the page; it is registered
   { once: true } and already answered the real event.)

   THE FOLDED PREVIEW AND A PLAIN REPO OPEN

   With window.__INLINE_DATA__ present (the folded preview) there is no
   network to fetch from and no session to prove: the fold carries the
   application as inert blocks beside this file, and the door runs them in
   order instead. The demo then boots and draws its own sign-in screen, as
   it always has. A plain repo/index.html opened from disk takes the same
   path's fallback — the sibling files load directly — because CONFIG
   carries no API address there either.
   ============================================================================= */

(function () {
  "use strict";

  var CONFIG = window.CONFIG || {};
  var SESSION = null;
  /* Stated preferences, per person — the same cached read app.js keeps, so a
     restored session paints the first frame the way the person left it. */
  var PREFS = {};
  var REMEMBER = false;
  var LAST_REQUEST_ID = "";
  var DEMO = !CONFIG.API_URL;
  var $view = null;

  /* TITLE CASE, and it is a SITE-WIDE rule, not a Resources one. His instruction, 1 August
     2026: "any title or heading or name needs to have capitalization for every single letter
     like Prayer and Reflection Room vs Prayer and reflection room or Sign In vs Sign in."

     Small words stay lowercase unless first or last, which is what his own example shows —
     "Prayer and Reflection Rooms", not "Prayer And Reflection Rooms".

     It runs at RENDER time rather than being baked into the data, for two reasons: the resource
     library is regenerated from a spreadsheet Wellness & Support owns, and a name that already
     carries an interior capital (WUD, SAC, UHS, McBurney, LGBTQ+) must not be mangled. */
  var TC_SMALL = { a:1, an:1, and:1, the:1, but:1, or:1, nor:1, "for":1, on:1, at:1, to:1, from:1,
    by:1, of:1, "in":1, "with":1, as:1, per:1, vs:1, via:1, into:1, over:1, "if":1 };

  function tc(str) {
    var s0 = String(str == null ? "" : str);
    if (!s0) return s0;
    var parts = s0.split(/(\s+|[\/\u2013\u2014])/);
    var wordIdx = [], i;
    for (i = 0; i < parts.length; i++) if (/[A-Za-z]/.test(parts[i])) wordIdx.push(i);
    if (!wordIdx.length) return s0;
    var first = wordIdx[0], last = wordIdx[wordIdx.length - 1];
    for (var w = 0; w < wordIdx.length; w++) {
      i = wordIdx[w];
      var t = parts[i];
      if (/[A-Z]/.test(t.slice(1))) continue;      /* an acronym or a real name — leave it */
      var bare = t.replace(/^[^A-Za-z]+/, "").replace(/[^A-Za-z]+$/, "").toLowerCase();
      if (TC_SMALL[bare] && i !== first && i !== last) { parts[i] = t.toLowerCase(); continue; }
      parts[i] = t.replace(/[A-Za-z]/, function (c) { return c.toUpperCase(); });
    }
    return parts.join("");
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ==========================================================================
     plainOnly / hasMarkup — WHAT "PLAIN TEXT" MEANS ON THIS SITE, ONE COPY OF IT
     SEC1, 31 August 2026. THIS HALF MIRRORS netlify/actions/content.mjs and
     ops/p17_storedtext.mjs runs both over one corpus and requires the same bytes.

     WHOLE TAGS FIRST, THEN ANY ANGLE BRACKET LEFT STANDING, and the second half
     is the one that was missing everywhere this pattern is written. `/<[^>]*>/`
     needs a closing `>` to match, and a value dropped into the middle of a page
     finds one in the markup that follows it:
         '<span>' + 'Pantry<img src=x onerror=alert(1) ' + '</span>'
     is a browser-legal <img> whose handler fires, and there is no `>` anywhere
     in the stored value for a whole-tags rule to see.

     WHAT IT COSTS, stated rather than discovered later: a `<` or a `>` typed
     into a name or a label disappears instead of showing. Every other character
     survives — an ampersand in "Food & Shelter" reads as it was typed, at an
     escaped sink and a raw one alike, which is why this REMOVES rather than
     escaping. 131 call sites already write esc(edt(…)); a helper that returned
     entities would print "&amp;lt;" on every one of them.

     hasMarkup() IS DEFINED OFF plainOnly() ON PURPOSE — the save rule refuses
     exactly what the render rule would have had to remove, so the two cannot
     drift into disagreeing about what a tag is. One fact, one place.
     ========================================================================== */
  function plainOnly(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
  }

  function hasMarkup(v) {
    var s = String(v == null ? "" : v);
    return plainOnly(s) !== s;
  }

  /* A <use> whose target does not exist renders an empty box and reports nothing, which
     is how i-mail vanished from two call sites and survived to a build. Check the sprite
     and say so — loudly in the console, and visibly nowhere, because a member should not
     be shown our missing asset. integrity.mjs asserts the same thing statically. */
  var SPRITE_IDS = null;

  /* B1 — the same cache, reached through a name, because icon() is no longer the only thing
     that needs to know what is in the sprite: reqIconId() validates a director's stored icon
     against it. One reader of the document, one answer. */
  function spriteIds() {
    if (SPRITE_IDS === null) {
      try {
        SPRITE_IDS = {};
        document.querySelectorAll("svg symbol[id]").forEach(function (s) { SPRITE_IDS[s.id] = true; });
      } catch (e) { SPRITE_IDS = {}; }
    }
    return SPRITE_IDS;
  }

  function icon(name, cls) {
    SPRITE_IDS = spriteIds();
    if (name && !SPRITE_IDS[name] && Object.keys(SPRITE_IDS).length) {
      devWarn("no sprite symbol for " + name);
      return '<svg class="ic' + (cls ? " " + cls : "") + '" aria-hidden="true" data-missing="' + esc(name) + '"></svg>';
    }
    return '<svg data-im-key="sprite:' + esc(String(name).replace(/^i-/, "")) + '" class="ic' + (cls ? " " + cls : "") + '" aria-hidden="true"><use href="#' + name + '"/></svg>';
  }

  var IMG = window.__IMG__ || {};

  /* N1, 8 August 2026 — DEFECT: imgSrc() used to be IMG[file] || IMG["photos/"+file] ||
     ("assets/img/photos/"+file), and that third branch is a GUESS that every module photo
     lives in assets/img/photos/. On the folded preview the first branch always wins (window.
     __IMG__ inlines every file as base64, keyed by its path AND aliased by its bare name — see
     fold_preview.py), so the guess is never reached and a preview that is all green proves
     nothing about it. On the PUBLISHED site and on a plain repo/index.html there is no
     window.__IMG__ at all, so the guess was the only thing left — and it is wrong for any
     picture that is not physically inside assets/img/photos/. Eight competencies cards and
     three phishing cards live at assets/img/<name>.png (they are the campus-building icons the
     campus map also uses) and 404'd. Measured in ops/_probe_n1.mjs's before/after tables.

     THE FIX is a build-time path manifest, the same shape as the resource manifest
     (ops/build_resources.mjs -> ops/resource-addresses.json) and the contacts manifest
     (gates/portready.mjs's contactAddresses(), derived straight from contacts.json): a lookup
     is DERIVED from what is actually on disk instead of guessed. repo/scripts/fold_preview.py
     already walks assets/img/ to build window.__IMG__'s aliases; it now ALSO writes
     repo/assets/js/img-manifest.js — window.__IMG_PATHS__, every image's bare filename mapped
     to its real path relative to assets/img/ — every time a refold runs. index.html loads that
     file with a plain <script> tag, before this one, so IMG_PATHS below is populated
     synchronously, exactly like IMG already is.

     imgSrc()'s shape is otherwise UNCHANGED: __IMG__ still wins first (the preview keeps
     working exactly as before, with no image network request at all), and the old guess is
     still the FINAL fallback for a filename that is in no manifest — a missing picture stays a
     small, visible defect rather than a thrown exception in a function every card calls. */
  var IMG_PATHS = window.__IMG_PATHS__ || {};

  function imgSrc(file) {
    /* AN ADDRESS IS ALREADY A PICTURE, and without this line it is treated as a filename and
       pasted onto "assets/img/photos/", which 404s. Every lookup below is a FILENAME lookup:
       IMG is keyed by shipped filename, IMG_PATHS maps a filename to a path, and the last
       branch builds a path. A person's roster photograph is neither — since 17 August 2026 it
       is a Drive address, and before that it was a base64 data URL, so the leadership cards
       (dpLeadership, the only caller that passes a person's own photograph into photo()) have
       never once drawn one. Found by loading 38 real photographs and looking at the page. */
    var s = String(file == null ? "" : file);
    if (/^(?:https?:|data:)/i.test(s)) return s;
    return IMG[file] || IMG["photos/" + file] ||
      (IMG_PATHS[file] ? "assets/img/" + IMG_PATHS[file] : ("assets/img/photos/" + file));
  }

  function markSrc() { return IMG["bss-mark.png"] || "assets/img/bss-mark.png"; }

  /* LH-PASS, 13 November 2026 — the lockup ships as a WebP beside the PNG: the same
     drawing at the same 500 x 295, about a third of the bytes, which is the whole of
     the 13 November Lighthouse run's next-gen-formats finding. The PNG stays published
     and stays named: the standalone doors (invite, form-file, status and the rest)
     reference it directly and are not this function's callers. */
  function logoSrc() { return IMG["bss-lockup-red.webp"] || "assets/img/bss-lockup-red.webp"; }

  /* ---------------------------------------------------------------- PHASE E, 1 August 2026
     TITLE CASE AT THE ONE SEAM EVERY HEADING PASSES THROUGH, rather than at three hundred call
     sites. His rule: "any title or heading or name needs to have capitalization for every
     single letter like Prayer and Reflection Room vs Prayer and reflection room".

     Why here and not at each site: `ed()` is the only way a heading reaches the page with an
     edit key, so one branch covers every h1, h2 and h3 on every screen — and a heading written
     next year is Title Case on the day it ships instead of the day somebody remembers. It is
     applied at RENDER time and never baked into the data, for the reason the Resources
     rollout gave: the library and the area pages are regenerated from sources the organisation
     owns, so a rewrite of the stored strings is undone by the next import.

     WHAT IS DELIBERATELY NOT TOUCHED: a heading containing a sentence-ending mark. "Something
     wrong on this page?" and "Nothing matched that." are sentences that happen to be styled as
     headings, and Title Case makes a sentence look like a shop sign. The test is punctuation,
     not length — it is the one signal that separates the two, and it is cheap to read.

     tc() itself already leaves a word with an interior capital alone (WUD, SAC, McBurney,
     LGBTQ+, 24/7), which is what makes it safe to apply to text nobody has re-read. */
  var TC_TAGS = { h1: 1, h2: 1, h3: 1, h4: 1 };

  /* The same test ed() applies, exposed for the two renderers that build a heading element by
     hand. A sentence-ending mark means it is a sentence styled as a heading and Title Case
     would make it look like a shop sign. */
  function tcHead(t) {
    var v = String(t == null ? "" : t);
    return (!v || /[.?!:]\s*$/.test(v) || v.indexOf("<") >= 0) ? v : tc(v);
  }

  /* A1-d, 20 August 2026 — THE BODY IS ESCAPED HERE, AND A CALL SITE THAT WANTS MARKUP SAYS SO.
     This used to interpolate `text` raw, and the convention written beside edfb() — "the values
     are escaped by the caller, same as everywhere else in this file" — was true of ten call
     sites out of a hundred and five. Ninety-five passed a title, a note, an intro or a blurb
     straight through, and every one of those fields is director-editable through the admin pane
     or the in-page editor. Escaping at ninety-five call sites is a list somebody has to keep in
     step with a growing file; escaping here is one place, and the default is the safe one, which
     is the only arrangement that survives the next renderer somebody writes.
     `raw` is the opt-out and there are three call sites: two on the sign-in help panel and one
     on the notice, all three build-time English with a <strong> or a mailto link in it. None of
     the module JSON reaches ed() carrying markup — measured across every file in repo/modules/,
     over the forty-odd field names these call sites read: zero.
     ORDER MATTERS. tc() is applied to the RAW body, before escaping, because its own test is
     `body.indexOf("<") < 0` and escaping introduces `&`, not `<` — so the test still sees what
     it was written to see, and a Title Case decision is not changed by this edit. */
  function ed(key, text, tag, cls, raw) {
    tag = tag || "p";
    var body = text;
    if (TC_TAGS[tag] && typeof body === "string" && body && !/[.?!:]\s*$/.test(body) && body.indexOf("<") < 0) {
      body = tc(body);
    }
    if (!raw) body = esc(body);
    return "<" + tag + (cls ? ' class="' + cls + '"' : "") + ' data-edit="' + esc(key) + '">' + body + "</" + tag + ">";
  }

  function ovText(key) {
    try { var d = window.EDIT_LAYER && EDIT_LAYER.data(); return d && d.text ? d.text[key] : null; } catch (e) { return null; }
  }

  /* SEC1, 31 August 2026 — PLAIN ON BOTH BRANCHES, WHICH IS WHAT THE COMMENT ALWAYS CLAIMED.
     This cleaned an OVERRIDE and returned its DEFAULT untouched, and the default is not a safe
     value: `edt("res:" + r.id + ":name", r.name)` hands it a resource name, `adminSaveResources`
     is tier `admin` so any director can write one, and nothing filtered it on the way in. The
     answer goes straight into innerHTML at four renderers, so a name saved as
     `Food Pantry<img src=x onerror="…">` ran in every signed-in member's browser. Same class as
     SEC-007 (ops/p14_cardhref.mjs), a different store, open until today.
     `plainOnly()` above carries the reasoning for what it removes and what it costs.

     `markup` IS THE OPT-OUT, the same shape and the same reason as ed()'s `raw`. Seventeen call
     sites use it and every one is build-time English or a build-time element — seven copies of
     `<div id="area-own"></div>`, a <select>'s options, the two linkify templates — where the
     default IS markup rather than a sentence. ops/p17_storedtext.mjs reads every literal default
     out of this file and requires each one that contains a tag to say so here, so the next one
     cannot be added silently. It does NOT relax the override branch: a stored value is cleaned
     whatever the call site asks for, because a copy key is not a place to put an element. */
  function edt(key, text, markup) {      /* plain text, for attributes and labels the editor can't reach */
    var v = ovText(key);
    if (v != null) { var o = plainOnly(v).trim(); if (!markup && typeof keyTrace === "function") keyTrace(o, key, text); return o; }
    /* A non-string default is passed through as it always was — `m.desc` is undefined on a
       module that has none, and turning that into "" is a rendering change on pages nobody
       looked at as part of a security fix. */
    var out = (markup || typeof text !== "string") ? text : plainOnly(text);
    /* typeof: ops/p17_storedtext.mjs and p18 lift edt() and edf() out of this file and run them alone */
    if (!markup && typeof keyTrace === "function") keyTrace(out, key, text);
    return out;
  }

  /* Same rule as ed(), same reason: 533 call sites, none of which passes markup on purpose, and
     eight that were passing an admin-editable field raw. `raw` exists for symmetry with ed() and
     has no call site today — a span that needs markup inside it is a sign the sentence wants
     edfb(), not a second raw hole. */
  function edb(key, text, raw) { return '<span data-edit="' + esc(key) + '">' + (raw ? text : esc(text)) + "</span>"; }

  /* A sentence assembled at render time exists nowhere as a string, so nobody can be handed
     it to rewrite. edf() makes the whole sentence one editable template with named
     placeholders:  edf("due:soon", "Due in {days} days \u00b7 {date}", { days: n, date: txt })
     A placeholder the values do not supply is left visible as {name} rather than blanked,
     because "{days}" on screen is a bug somebody reports and "Due in  days" is one nobody
     notices. A rewrite that drops or renames a placeholder is caught by gates/placeholders.mjs
     before it can ship.

     31 August 2026 \u2014 PLAIN ON THE OVERRIDE BRANCH AND ON EVERY VALUE IT INJECTS, which is the
     treatment edt() got the day before (sec1/REPORT.md \u00a712, finding F1). Two gaps, one class:

       \u00b7 the override branch removed WHOLE TAGS ONLY. `/<[^>]*>/` needs a closing `>`, so a
         saved edit reading `Saved by <img src=x onerror=alert(1) ` came through untouched and
         found its bracket in the markup that follows it. plainOnly() is the one definition of
         plain text on this side and it removes the stray bracket too.
       \u00b7 the {name} VALUES were substituted AFTER that strip and were never cleaned at all. So
         edf's safety rested entirely on each of its ~195 call sites escaping the answer \u2014 the
         exact assumption edt() was found violating. They hold today: 75 are esc(edf(\u2026))
         outright and the 25 that concatenate into an HTML string inject a count, a version or
         a fingerprint, except four \u2014 the dialog title, the map pin label, the quiz option and
         the notice-version author \u2014 and all four are esc()-wrapped or go through the component
         library. Safe by call-site discipline is not safe by design; this makes it the latter.

     `markup` IS THE OPT-OUT, the same shape and the same reason as ed()'s `raw` and edt()'s
     third argument. IT HAS NO CALL SITE TODAY \u2014 no edf template and no edf value is markup on
     purpose, measured over the whole file \u2014 and it exists so that the first one has to say so:
     ops/p18_templatetext.mjs reads every literal template out of this file and fails if one
     containing a tag is added without it. It does NOT relax the override branch: a stored value
     is cleaned whatever the call site asks for, because a copy key is not a place to put an
     element. edfb() below is the block twin and HAD both gaps; they were closed the same way on
     3 September 2026 (R-13), with the same `markup` opt-out declared at the two call sites that
     inject `<b>` on purpose. */
  function edf(key, tpl, vars, markup) {
    var v = ovText(key);
    var s = (v != null) ? plainOnly(v).trim() : tpl;
    var out = String(s).replace(/\{(\w+)\}/g, function (m, name) {
      if (!vars || vars[name] == null) return m;
      return markup ? String(vars[name]) : plainOnly(vars[name]);
    });
    if (typeof keyTrace !== "function") return out;
    if (!markup && /\{\w+\}/.test(String(s))) {
      var plain = {};
      for (var n in (vars || {})) if (Object.prototype.hasOwnProperty.call(vars, n) && vars[n] != null) plain[n] = plainOnly(vars[n]);
      keyTrace(out, key, tpl, String(s), plain);
    } else if (!markup) keyTrace(out, key, tpl);
    return out;
  }

  function saveSession() {
    /* Where the session is kept is the person's choice. Ticking "keep me signed in"
       moves it to localStorage and issues a rotating remember token; leaving it off
       keeps the old behaviour, which ends when the tab does. */
    var store = REMEMBER ? localStorage : sessionStorage;
    var other = REMEMBER ? sessionStorage : localStorage;
    try { other.removeItem("bsi_session"); } catch (e) {}
    if (SESSION) store.setItem("bsi_session", JSON.stringify(SESSION));
    else { try { localStorage.removeItem("bsi_session"); } catch (e) {} sessionStorage.removeItem("bsi_session"); }
  }

  function loadSession() {
    try {
      SESSION = JSON.parse(sessionStorage.getItem("bsi_session") || localStorage.getItem("bsi_session")) || null;
      /* A restored session never runs the sign-in handler, so PREFS has to come back with
         it — otherwise a stated preference silently resets on every reload, which is worse
         than not offering one. The server copy is still canonical; this is the cached read
         so the first paint is already correct rather than flickering to the default. */
      PREFS = (SESSION && SESSION.prefs) || {}; syncSpillWebsiteMotion();
      REMEMBER = !!localStorage.getItem("bsi_session");
    } catch (e) { SESSION = null; }
  }

  function rememberToken() { try { return localStorage.getItem("bsi_remember") || ""; } catch (e) { return ""; } }

  function setRememberToken(t) {
    try { if (t) localStorage.setItem("bsi_remember", t); else localStorage.removeItem("bsi_remember"); } catch (e) {}
  }

  function stashDest(h) { try { sessionStorage.setItem("bsi_dest", h); } catch (e) {} }

  function popDest() {
    var d = sessionStorage.getItem("bsi_dest");
    sessionStorage.removeItem("bsi_dest");
    return d;
  }

  var PQ_TYPES = ["name", "dir", "role", "spill", "bio", "year"];

  /* ---------- settings ---------- */
  function pqSet() {
    var off = String(PREFS.pqTypes || "").split(",").filter(Boolean);
    var types = PQ_TYPES.filter(function (t) { return off.indexOf(t) === -1; });
    var calm = PREFS.pqCalm === "1";
    var reduce = false;
    try { reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
    return {
      auto: PREFS.pqAuto !== "off", out: PREFS.pqOut === "1", types: types.length ? types : PQ_TYPES.slice(),
      format: ["f2t", "t2f"].indexOf(PREFS.pqFormat) !== -1 ? PREFS.pqFormat : "mixed",
      level: ["easy", "medium", "hard"].indexOf(PREFS.pqLevel) !== -1 ? PREFS.pqLevel : "adaptive",
      sound: PREFS.pqSound === "1", motion: PREFS.pqMotion !== "off" && !calm && !reduce, calm: calm,
      sab: PREFS.pqSab !== "off"
    };
  }

  function syncSpillWebsiteMotion() {
    var motion = window.BSI && window.BSI.iconMotion;
    if (motion) {
      /* A known account-side request for stillness invalidates an older public hint.
         OS reduction remains a separate gate and never rewrites a stated choice. */
      if (SESSION && (PREFS.pqMotion === "off" || PREFS.pqCalm === "1")) motion.invalidateHint();
      motion.registerLogoSource(imgSrc("spill-logo-wide.png"));
      motion.useProvider(function () { return !!SESSION && pqSet().motion; });
    }
    var still = !pqSet().motion;
    document.querySelectorAll(".spill-site-link").forEach(function (el) { el.classList.toggle("spill-site-still", still); });
  }

  /* ================= SAFETY EXIT — LEAVE THIS SITE IN ONE PRESS =================
     CONNECT-SAFETY-EXIT, 12 November 2026. His ruling of the same day put the same exit on
     all three sites, each in its own skin; this is Connect's. The button is an ordinary
     link — a small pill floating beside the Edit launcher while you are signed in (his
     placement ruling, later on 12 November: not a header action — it looked terrible
     there, and too big), and the one printed in repo/index.html while you are not, or
     when no script runs at all — and a plain press on it opens the destination in a
     new tab and replaces this tab with the destination too, so the Back button does
     not bring Connect back. Pressing Escape
     three times inside a second does the same. There is no confirmation and no
     unsaved-changes warning: a warning is the thing the button exists to outrun.

     THE EXIT IS NEVER RECORDED. Pressing it calls nothing: no action, no beacon, no
     analytics event; the server module (netlify/actions/safetyexit.mjs) holds only the
     destination and the Admin pane's save. The privacy notice's list of what Connect
     records does not name it because there is nothing to name.

     THE DESTINATION IS A SETTING, NOT A CONSTANT. A super admin sets it under Admin ›
     Safety Exit; boot carries it to a signed-in page and safetyExitConfig answers the
     signed-out one. What is stored is validated on every read on both halves — the
     mirror below, seValidUrl — and anything that is not a full https address falls back
     to the default, Google. The words on the button carry an edit key like every
     other word in the chrome.

     ONE NODE, SEATED BY THE SHELL RENDERS. safetyExitPill() returns the same node every
     time, and safetyExitSeat() — called by the three shell renders with the session they
     are drawing for — hangs it on <body> while there is a session and takes it down when
     there is not, so a page never carries it twice and the sign-in page never carries it
     at all. There the printed one in index.html is the button, and it stands down
     (the .se-off class on the printed pill itself, in components.css) whenever the
     floating one is seated. safetyExitPlace() keeps the floating pill beside the Edit
     launcher: the launcher's own measured place, one gap to its left, on its baseline;
     while the launcher is hidden, docked inside a pop-up, or unmeasurable, the pill
     keeps the launcher's corner seat from the stylesheet instead. ops/p26_safetyexit.mjs
     runs this whole section against a fake DOM. */
  /* SAFETYEXIT-START */
  var SE_DEFAULT = "https://www.google.com/";
  var SE_DEST = SE_DEFAULT;
  var SE_PILL = null;
  var SE_ESC = { n: 0, at: 0 };
  var SE_WATCHED = false;
  /* The mirror of seValidDestination (netlify/actions/safetyexit.mjs): a full https
     address, with a host and no credentials in it, or null. Written out here rather than
     shared because the two halves ship separately; the suites hold the two to the same
     answers (ops/p26_safetyexit.mjs, ops/suite_safetyexit.mjs). */
  function seValidUrl(v) {
    if (typeof v !== "string") return null;
    var s = v.trim();
    if (!s || s.length > 2048) return null;
    var u;
    try { u = new URL(s); } catch (e) { return null; }
    if (u.protocol !== "https:") return null;
    if (!u.hostname) return null;
    if (u.username || u.password) return null;
    return u.href;
  }
  function safetyExitDestination() { return SE_DEST; }
  /* Point every Safety Exit on the page at the address in force. `v` is whatever a read
     answered; anything that is not an address becomes the default, here as on the server. */
  function safetyExitApply(v) {
    SE_DEST = seValidUrl(v) || SE_DEFAULT;
    var els = document.querySelectorAll(".safety-exit");
    for (var i = 0; i < els.length; i++) els[i].setAttribute("href", SE_DEST);
    return SE_DEST;
  }
  /* The leave itself, on the pattern UHS's quick exit uses (his ruling, later on
     12 November 2026): the destination opens in a new tab, and this tab is replaced
     by the destination too — replace, not assign, so this tab's Connect entry in
     history is overwritten and Back cannot return to it — and the tab then tries
     to close itself. A browser lets a page close only a tab it opened, so the
     close is an attempt; the replace is what guarantees the effect. */
  function safetyExitGo() {
    window.open(SE_DEST, "_blank");
    window.location.replace(SE_DEST);
    try { window.close(); } catch (e) {}
  }
  function safetyExitPill() {
    if (!SE_PILL) {
      SE_PILL = document.createElement("a");
      SE_PILL.className = "safety-exit safety-exit-fab";
      SE_PILL.id = "safety-exit";
    }
    SE_PILL.setAttribute("href", SE_DEST);
    SE_PILL.innerHTML = icon("i-logout", "se-ic") + "<span>" + esc(edt("app:se:label", "Safety Exit")) + "</span>";
    return SE_PILL;
  }
  /* Seat the floating pill for a session, or take it down without one. The shell renders
     call this with the session they are drawing for, so the pill exists on every
     signed-in view and on no other: it hangs on <body> itself, beside the Edit launcher,
     and never rides the header actions row again. */
  function safetyExitSeat(on) {
    var pill = safetyExitPill();
    if (on) {
      if (document.body && pill.parentNode !== document.body) document.body.appendChild(pill);
    } else if (pill.parentNode && typeof pill.parentNode.removeChild === "function") {
      pill.parentNode.removeChild(pill);
    }
    safetyExitStaticWatch();
    return pill;
  }
  /* Keep the pill beside the Edit launcher (#btn-edit): measured from the launcher
     itself, so the pair moves together through its lift and the phone's safe areas —
     one gap to its left, on its baseline. Anything that makes the launcher the wrong
     neighbour — hidden for a page the member cannot edit, docked inside a pop-up,
     unmeasurable — clears back to the stylesheet's corner seat, which is the launcher's
     own corner, so the pill still floats where the pair belongs. */
  function safetyExitPlace() {
    var pill = SE_PILL;
    if (!pill || !document.body || pill.parentNode !== document.body) return;
    var clear = function () {
      if (!pill.style) return;
      if (pill.style.right) pill.style.right = "";
      if (pill.style.bottom) pill.style.bottom = "";
    };
    var fab = typeof document.querySelector === "function" ? document.querySelector("#btn-edit") : null;
    if (!fab || typeof fab.getBoundingClientRect !== "function") { clear(); return; }
    if (fab.classList && fab.classList.contains("hide")) { clear(); return; }
    if (typeof window === "undefined" || typeof window.innerWidth !== "number" || typeof window.innerHeight !== "number") return;
    var pos = "";
    if (typeof getComputedStyle === "function") { try { pos = getComputedStyle(fab).position; } catch (e) { pos = ""; } }
    if (pos && pos !== "fixed") { clear(); return; }
    var r = fab.getBoundingClientRect();
    if (!r || !r.width || !r.height) { clear(); return; }
    var right = Math.max(0, Math.round(window.innerWidth - r.left + 8)) + "px";
    var bottom = Math.max(0, Math.round(window.innerHeight - r.bottom)) + "px";
    if (!pill.style) return;
    if (pill.style.right !== right) pill.style.right = right;
    if (pill.style.bottom !== bottom) pill.style.bottom = bottom;
  }
  /* A plain press leaves. A modified or middle press is the member's own business — it
     opens the destination the ordinary way, which is where they were going anyway. Edit
     mode does NOT stand aside, as the mailto handler does: an editor who presses the
     exit wants out, and the editor's own save warnings are exactly what this outruns. */
  function safetyExitPress(e) {
    if (!e) return false;
    var t = e.target;
    var a = t && t.closest ? t.closest(".safety-exit") : null;
    if (!a) return false;
    if (e.button != null && e.button !== 0) return false;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
    if (e.preventDefault) e.preventDefault();
    safetyExitGo();
    return true;
  }
  /* Escape three times inside a second. Any other key starts the count over. */
  function safetyExitKeys(e) {
    if (!e) return false;
    var isEsc = e.key === "Escape" || e.keyCode === 27;
    if (!isEsc) { SE_ESC.n = 0; return false; }
    var now = Date.now();
    SE_ESC.n = now - SE_ESC.at <= 1000 ? SE_ESC.n + 1 : 1;
    SE_ESC.at = now;
    if (SE_ESC.n >= 3) { SE_ESC.n = 0; safetyExitGo(); return true; }
    return false;
  }
  /* While the floating pill is seated the printed one in index.html stands down, so a
     page never shows two. The watch follows child changes and class changes — the Edit
     launcher's hide class is one — because seating, signing out and the launcher coming
     and going are what move the pair; typing in a field is none of those. */
  function safetyExitStaticWatch() {
    var sync = function () {
      /* Seated is read off the page, not off this copy's own SE_PILL. Since
         the door (exposure fix 1, 30 November 2026) this section runs twice
         in one page - the door's copy, which never seats a pill, and the
         application's, which seats its own at sign-in - over the one
         printed pill. Read from the copy's own variable the two disagreed
         the moment the application seated its pill: each watch's sync undid
         the other's se-off toggle, and every undo is a class change, which
         is what the watches follow, so the pair re-queued each other as
         microtasks until the page stopped answering - the folded preview's
         sign-in hang, and the published page's too. The floating pill is
         the page's only .safety-exit-fab and it hangs on <body> exactly
         while it is seated, so the page gives both copies one reading and
         their toggles settle on it. */
      var seated = false;
      var els = document.querySelectorAll(".safety-exit");
      for (var i = 0; i < els.length; i++) {
        if (els[i].classList && els[i].classList.contains("safety-exit-fab") &&
            document.body && els[i].parentNode === document.body) { seated = true; break; }
      }
      var st = document.querySelector(".safety-exit-static");
      if (st) st.classList.toggle("se-off", seated);
      safetyExitPlace();
    };
    sync();
    if (!SE_WATCHED && typeof MutationObserver !== "undefined" && document.body) {
      SE_WATCHED = true;
      new MutationObserver(sync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  }
  function safetyExitInit() {
    document.addEventListener("click", safetyExitPress);
    document.addEventListener("keydown", safetyExitKeys);
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") window.addEventListener("resize", safetyExitPlace);
    safetyExitStaticWatch();
  }
  /* SAFETYEXIT-END */

  function apiReal(action, payload) {
    var body = Object.assign({ action: action }, payload || {});
    if (SESSION) body.token = SESSION.token;
    /* WF265-3'S TWIN, 4 December 2026 — A HUNG REQUEST ENDS. app.js's apiReal has carried a
       30-second abort since WF265; the door's thin call never got it, and the sign-in screen's
       own asks ride this call — a function that hung left the FIRST screen a member sees blank
       for ever, with the wait state below waiting on a promise that could never settle. The
       abort rejects, and every caller of the door's api() already answers a rejection: the
       config ask falls back to the standard page, the resume ask falls back to the form. */
    var ctl = null, timer = 0;
    try {
      if (typeof AbortController !== "undefined") {
        ctl = new AbortController();
        timer = setTimeout(function () { try { ctl.abort(); } catch (e) { /* already gone */ } }, 30000);
      }
    } catch (e) { ctl = null; }
    var opts = {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    };
    if (ctl) opts.signal = ctl.signal;
    return fetch(CONFIG.API_URL, opts).then(function (r) {
      if (timer) clearTimeout(timer);
      var rid = "";
      try { rid = (r.headers && r.headers.get("x-request-id")) || ""; } catch (e) { /* no headers to read */ }
      if (rid) LAST_REQUEST_ID = rid;
      return r.json().then(function (res) {
        /* SWP-13 (API-10), 6 Oct 2026 — A FAILURE THE MEMBER CANNOT FIX CARRIES ITS REFERENCE. The server marks it
           (`failed`, netlify/functions/api.mjs) and logs the same id; every place that shows res.error now shows the
           reference with it, so "it did not save" can be found. A refusal that tells the member what to change is
           left as it is: a reference under "That is not an Instagram handle" is noise for the person who can fix it. */
        if (res && res.ok === false && res.failed === true && rid) res.error = String(res.error || "") + " " + edf("app:crash:reference", "Reference: {id}", { id: rid });
        return res;
      });
    }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  /* The door's own thin call: app.js's api() also settles the footer, hydrates
     requirement records and watches for a view-as ending, none of which
     exists before the application loads. The wire shape is apiReal()'s own. */
  function api(action, payload) { return apiReal(action, payload); }

  /* The live browser says nothing about where it is: the region gate reads
     the edge's country from the request itself, and an answer nobody can
     place is allowed. (app.js carries a second branch that reads the demo's
     region selector; the door never draws that selector, because in the
     preview the application draws the sign-in screen itself.) */
  function resolveGeo(cb) { return cb({}); }

  /* ------------------------------------------------ IDENTIFIER-FIRST SIGN-IN \u2014 AUTOMATIC, 12 November 2026
     The owner's design, in two corrections the same evening (QUEUE.md PASSKEYS). First the
     ladder replaced the standalone passkey button; then, on the ladder's proof pictures:
     "Don't have those buttons, it should try and do those things automatically and
     seamlessly." So there are no method buttons and no step-down links anywhere on this
     form. It opens on ONE email field and a Continue button. Continue asks the server
     which way that address signs in (signinLookup) and the form MOVES ON ITS OWN:
       · the account holds a passkey and Google sign-in is switched off — the press
         becomes the passkey prompt at once: the browser's own WebAuthn ceremony,
         run in this page on this domain (13 November 2026: built natively in
         Connect, replacing the Auth0 trip this form used to take). A cancelled
         or failed attempt lands on the standard step. While Google is switched
         on, the account lands on the standard step first instead — GOOGLE
         FIRST, the owner's ruling of 6 December 2026.
       \u00b7 any other address \u2014 unlinked, inactive, or one nobody holds \u2014 the form lands
         on the standard step: the sign-in this page has always had (Google as the
         route, or the password field), with the address carried over and nothing
         marking why it landed there.
     A browser just back from a trip with a word in the address is never sent straight
     out again: it lands on the standard step with its sentence, whatever the lookup
     says (signinAdvance's noAuto). Editing the address after a lookup drops the form
     back to the email step: the answer belonged to the address it was asked for.
     THE SERVER DECIDES EVERY PART OF THIS; nothing here is a guard. Each route
     completes its own full verification on the server before a session exists, exactly
     as it did when it stood alone, and the lookup answers in one constant shape in
     which an address nobody holds is answered like a password-only account \u2014 the form
     cannot tell, and does not try to tell, an unknown address from an unlinked one.
     WHAT WENT AWAY, ACROSS THE EVENING. The standalone "Sign in with a Passkey" button
     (the build's first shape), then the ladder's rung screens and step-down links
     (the second). The logo is a picture again \u2014 except on the standard step in Google
     mode, where it is what it was on main: the password door. The two SSO doors in
     sso-door.js keep their own email-and-logo form, which is theirs and unchanged.
     THE QUOTE replaces the old security line and the "More About Signing In" panel (both
     removed, 30 October 2026). One is picked from the shared list ONCE per page load and kept
     while somebody types; off, empty or unreadable draws nothing at all. The list and its
     switch are Admin \u203a Sign-In Settings. */
  var SIGNIN = { cfg: null, p: null, quote: null, stage: "email", ladder: null, email: "", stdPw: false, back: "", backFrom: "" };

  var GOOGLE_RETURN_CODES = ["done", "cancelled", "expired", "off", "unavailable", "nomatch", "taken", "inactive", "geo", "locked", "failed"];

  function signinConfigLoad() {
    if (!SIGNIN.p) {
      SIGNIN.p = api("signinConfig", { door: "main" }).then(function (r) {
        SIGNIN.cfg = r && r.ok ? r : { ok: false, google: false, quotes: [], split: false };
        return SIGNIN.cfg;
      }, function () { SIGNIN.cfg = { ok: false, google: false, quotes: [], split: false }; return SIGNIN.cfg; }).then(function (cfg) {
        if (SIGNIN.quote === null) {
          var list = (cfg && Array.isArray(cfg.quotes)) ? cfg.quotes.filter(function (q) { return typeof q === "string" && q; }) : [];
          SIGNIN.quote = list.length ? list[Math.floor(Math.random() * list.length)] : "";
        }
        return cfg;
      });
    }
    return SIGNIN.p;
  }

  /* The two exact domains, the twin of allowedGoogleEmail() in netlify/lib/google-auth.mjs. A convenience for the
     person typing: the server refuses anything else whatever this says. */
  function googleEmailOk(raw) {
    var e = String(raw || "").trim().toLowerCase();
    if (e.length > 254 || !/^[^\s@<>"'`,;:()\\[\]]{1,64}@[a-z0-9.-]+$/.test(e)) return "";
    var d = e.slice(e.indexOf("@") + 1);
    return d === "wisc.edu" || d === "badgersupports.org" ? e : "";
  }

  /* What the callback's one word means (GOOGLE_RETURN_CODES in netlify/actions/signin.mjs). Each a literal key, so the
     copy index finds all of them. */
  function googleReturnWord(code) {
    if (code === "cancelled") return edt("app:signin:g-cancelled", "Google sign-in was cancelled. Press Sign In to try again.");
    if (code === "expired") return edt("app:signin:g-expired", "That sign-in took too long or began in another window. Press Sign In to try again.");
    if (code === "off") return edt("app:signin:g-off", "Google sign-in is switched off. Sign in with your Badger Supports password.");
    if (code === "unavailable") return edt("app:signin:g-unavailable", "Google could not be reached. Try again in a moment.");
    if (code === "nomatch") return edt("app:signin:g-nomatch", "No Matching Connect Account Found. Please verify spelling or contact a Director.");
    if (code === "taken") return edt("app:signin:g-taken", "That Google account is linked to a different Connect account. Ask a director.");
    if (code === "inactive") return edt("app:signin:g-inactive", "This account is inactive. Contact a director.");
    if (code === "geo") return edt("app:signin:g-geo", "Sign-in is available only from within the United States. If you're traveling, contact a director.");
    if (code === "locked") return edt("app:signin:g-locked", "Too many sign-in attempts. Wait 15 minutes and try again.");
    return edt("app:signin:g-failed", "Google sign-in did not finish. Press Sign In to try again.");
  }

  /* The word the callback left in the address, taken off it at once so a reload does not repeat it. */
  function googleReturnTake() {
    var w = "";
    try { w = new URLSearchParams(location.search).get("google") || ""; } catch (e) { w = ""; }
    if (!w) return "";
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* older browsers: harmless */ }
    return GOOGLE_RETURN_CODES.indexOf(w) === -1 ? "failed" : w;
  }

  /* The logo, and while the standard step is in Google mode, the button it becomes \u2014 the
     password door the form has had since GOOGLE-SIGNIN (30 October 2026), restored with
     the standard step it belongs to. Its accessible name says what it does; the image
     inside it is then decoration. 44px and more in both directions, and the focus ring
     is the site's. Everywhere else \u2014 the email step, password mode \u2014 it is a picture. */
  function signinLogoHTML(asButton) {
    var img = asButton ? '<img src="' + esc(logoSrc()) + '" alt="" class="signin-mark" width="500" height="295">'
      : '<img src="' + esc(logoSrc()) + '" alt="Badger Supports" class="signin-mark" width="500" height="295">';
    if (!asButton) return img;
    var name = esc(edt("app:signin:use-password", "Use password sign-in"));
    return '<button type="button" class="signin-logo-btn" id="signin-logo-btn" aria-label="' + name + '" title="' + name + '">' + img + "</button>";
  }

  /* The button's label follows the step: Continue at the email step, Sign In on the
     standard step. Written to the SPAN, never the button — see the note on the span in
     renderSignin: writing to the button's textContent would delete the cream hand. */
  function signinCtaLabel() {
    var btn = document.getElementById("btn-signin");
    if (!btn) return;
    var lbl = btn.querySelector(".signin-cta") || btn;
    lbl.textContent = SIGNIN.stage === "email" ? edt("app:signin:continue", "Continue")
      : edt("app:signin:sign-in", "Sign In");
  }

      /* A held() for a caller that does not hold the button itself \u2014 the automatic trip
     after Continue is fired from signinAdvance, not from the submit handler. The same
     contract the handler's presses keep: the label swaps on the span (never the button,
     whose textContent would take the cream hand with it), the hand swaps colourway
     with the button (the disabled style turns the button cream, where the cream hand
     is invisible; bss-mark.png is the same drawing in red), and signinCtaLabel() puts
     the resting label back. */
  function signinHold() {
    var btn = document.getElementById("btn-signin");
    if (!btn) return function () {};
    var lbl = btn.querySelector(".signin-cta") || btn;
    var hand = btn.querySelector(".signin-hand");
    return function (on, word) {
      btn.disabled = on;
      if (on) lbl.textContent = word;
      else signinCtaLabel();
      if (hand) hand.src = imgSrc(on ? "bss-mark.png" : "bss-hand-cream.png");
    };
  }

  /* Which shape the standard step opens in — signinApplyMode's rule on main, kept:
     Google as the route while Google sign-in is switched on for the site (the
     signinConfig answer, SIGNIN.cfg), whatever address was typed, and the password
     field only when Google is off or the logo door has been pressed (SIGNIN.stdPw).
     The owner's ruling of 22:31 on 12 November 2026 settled that this — and not the
     lookup's per-address Google bit — is what the standard step follows: Google is
     the normal door; the password stays as the quiet fallback behind the logo.
     signinAdvance has the config in hand before it lands anybody here, so this
     reads an answer that is already in. */
  function signinGoogleMode() {
    return SIGNIN.stage === "standard" && !!(SIGNIN.cfg && SIGNIN.cfg.google) && !SIGNIN.stdPw;
  }

  /* Puts the form on the step SIGNIN.stage names. Two steps, and neither offers a
     choice of method:
       "email"    — the password row hidden and disabled, the button says Continue,
                    the logo a picture.
       "standard" — the sign-in form as it stood before passkeys, drawn as
                    signinApplyMode drew it on main: Google as the route (password row
                    hidden, the logo the password door) until the logo is pressed,
                    then the password field. Which of the two it opens in is MAIN'S
                    OWN RULE, and the owner's ruling of 22:31 on 12 November 2026 —
                    "Google is the normal door; password stays as a quiet fallback":
                    Google while Google is switched on for the site, for every
                    address alike (signinGoogleMode, the config's answer), the
                    password shape only when Google is off or the logo door has been
                    pressed. It is NOT the lookup's Google bit. That bit says whether
                    THIS address could complete a Google trip (the two domains), and
                    spending it on the shape put the password field in front of every
                    other address as the presented door — the fallback standing in
                    the door's place. The bit stays in the lookup's constant answer,
                    where the suite's §8 keeps it; the form no longer reads it to
                    decide what to draw. SIGNIN.stdPw is the logo press, lasting
                    until the address changes or the visit ends. In password shape
                    the row shows and the logo is a picture again. */
  function signinPaint() {
    var form = document.getElementById("f-signin");
    if (!form) return;
    var stage = SIGNIN.stage;
    var googleMode = signinGoogleMode();
    var row = document.getElementById("signin-pw-row"), pass = document.getElementById("in-pass");
    var showPw = stage === "standard" && !googleMode;
    if (row) row.hidden = !showPw;
    if (pass) { pass.disabled = !showPw; pass.required = showPw; if (!showPw) pass.value = ""; }
    form.setAttribute("data-mode", stage === "email" ? "email" : googleMode ? "google" : "password");
    form.removeAttribute("aria-busy");
    var slot = document.getElementById("signin-logo-slot");
    if (slot) {
      slot.innerHTML = signinLogoHTML(googleMode);
      var b = document.getElementById("signin-logo-btn");
      if (b) b.addEventListener("click", function () { if (document.body.classList.contains("el-editing")) return; signinUsePassword(); });
    }
    signinCtaLabel();
    var q = document.getElementById("signin-quote-slot");
    if (q && !q.firstChild) q.innerHTML = signinQuoteHTML();
  }

  /* The standard step, landed on: the error the flow arrived with is kept when the
     caller says so (a trip's refusal reads above the form it fell back to), and focus
     goes where the step's press will happen \u2014 the password field, or the button in
     Google mode. */
  function signinGoStandard(opts) {
    opts = opts || {};
    SIGNIN.stage = "standard";
    var err = document.getElementById("signin-err");
    if (err && !opts.keepErr) err.textContent = "";
    signinPaint();
    var googleMode = signinGoogleMode();
    var to = googleMode ? document.getElementById("btn-signin") : document.getElementById("in-pass");
    if (to) to.focus();
  }

  /* The logo press on the standard step: the password door, as it has always been on
     this form. Clears the return word, so a sentence from a trip does not outlive
     the door it arrived on. */
  function signinUsePassword() {
    SIGNIN.stdPw = true;
    SIGNIN.back = "";
    var err = document.getElementById("signin-err");
    if (err) err.textContent = "";
    signinPaint();
    var user = document.getElementById("in-user"), pass = document.getElementById("in-pass");
    var to = user && !user.value ? user : (pass || user);
    if (to) to.focus();
  }

  /* Continue's question, and the same question again when a trip returns: which way
     does this address sign in? The lookup answers as it always has (signinLookup, one
     constant shape), and then the flow MOVES ON ITS OWN \u2014 the owner's correction of
     22:09, the same evening: "Don't have those buttons, it should try and do those
     things automatically and seamlessly."
       · An address holding a passkey, while Google sign-in is switched off: the
         press becomes the passkey prompt at once, with no screen between
         (signinWithPasskey below; the browser's own ceremony runs in this page).
         A cancelled or failed attempt lands on the standard step with the
         sentence kept, and costs nothing — no row counts it, no lockout moves.
         While Google is switched on, the same address lands on the standard
         step first — GOOGLE FIRST, the owner's ruling of 6 December 2026.
       \u00b7 Any other address \u2014 unlinked, inactive, or one nobody holds: the standard
         step, the sign-in the page would have shown today, the address carried
         over, nothing marking why.
     A refusal from the lookup itself (the lockout sentence, the network ceiling) is
     shown as it stands and the form stays on the email step, as before \u2014 no route is
     offered to a caller the server has refused. A trip that refuses on the way out
     (the route switched off mid-press, the country rule) lands on the standard step
     with its sentence kept: the standard form is the fallback for everything, and
     every route on it verifies again on the server.
     opts.noAuto is the return path's word: a browser just back from Google is never
     sent straight out again — it lands on the standard step with its sentence,
     whatever the lookup says now.
     Resolves "gone" (the person is signed in, or the browser is on its way to
     Google), "moved" (the standard step is showing), or "stayed" (still on the
     email step) — a caller holding the button keeps it held for exactly the first
     of those. */
  function signinAdvance(email, opts) {
    opts = opts || {};
    var typed = String(email || "").trim().toLowerCase();
    var err = document.getElementById("signin-err");
    if (!typed) {
      if (err && !opts.keepErr) err.textContent = edt("app:signin:email-first", "Enter your email address first.");
      var u0 = document.getElementById("in-user"); if (u0) u0.focus();
      return Promise.resolve("stayed");
    }
    SIGNIN.email = typed;
    var fail = function (res) {
      if (!document.getElementById("f-signin")) return "gone";
      if (err && !(opts.keepErr && err.textContent)) {
        err.textContent = (res && res.error) || edt("app:signin:lookup-failed", "That could not be checked. Try again in a moment.");
      }
      SIGNIN.stage = "email"; SIGNIN.ladder = null; signinPaint();
      return "stayed";
    };
    return api("signinLookup", { email: typed }).then(function (res) {
      if (!document.getElementById("f-signin")) return "gone";
      if (!res || !res.ok) return fail(res);
      SIGNIN.ladder = { passkey: !!res.passkey, google: !!res.google, password: true };
      SIGNIN.stdPw = false;
      /* The config is in hand before anybody is landed anywhere: the standard
         step's shape is the config's answer (signinGoogleMode: Google the door
         while it is switched on), so a landing painted before it arrived would
         open on the password field and repaint, a flash of the fallback
         standing in the door's place — and since 6 December 2026 the same
         answer decides where a passkey holder lands first (below). */
      return signinConfigLoad().then(function () {
        if (!document.getElementById("f-signin")) return "gone";
        /* GOOGLE FIRST, 6 December 2026 — the owner's ruling: while Google
           sign-in is switched on for the site, a passkey holder lands on the
           standard step first, in Google mode like everybody else. The
           automatic passkey trip is kept only for when Google is not
           available: switched off, or the config unreadable (signinConfigLoad
           answers google:false then, and the prompt is the surer door). The
           lookup's answer does not change, and every route still completes
           its own full verification on the server. */
        if (SIGNIN.ladder.passkey && !opts.noAuto && !(SIGNIN.cfg && SIGNIN.cfg.google)) {
          return signinWithPasskey(opts.held, err).then(function (gone) {
            if (gone) return "gone";
            if (!document.getElementById("f-signin")) return "gone";
            signinGoStandard({ keepErr: true });
            return "moved";
          });
        }
        signinGoStandard(opts);
        return "moved";
      });
    }, fail);
  }

  /* ------------------------------------------------ CAPTCHA GATE, 13 November 2026
     QUEUE.md CAPTCHA-GATE. After two failed password attempts the server answers with the
     same sentence as any other failure plus `captchaRequired`, and from then on an attempt
     must carry a Cloudflare Turnstile token, which the server verifies before it checks the
     password (netlify/lib/captcha.mjs; `login` in netlify/functions/api.mjs). This half only
     ever draws the widget when that flag arrives — a member who signs in cleanly loads
     nothing from Cloudflare. Tokens are single-use and live five minutes, so the token is
     TAKEN by the attempt that sends it and the widget is reset for a fresh one after every
     answered attempt still requiring the check. The site key arrives in signinConfig beside
     the Google route; it is public by design, and the secret it pairs with never leaves the
     server. No key (the demo's Mock answers none) — no widget. Nothing here is a guard: the
     server refuses a challenged attempt without a verified token whatever this code does. */
  var CAPTCHA = { token: "", widget: null, loading: false };

  function captchaRender() {
    var box = document.getElementById("signin-captcha");
    if (!box || CAPTCHA.widget !== null || !window.turnstile) return;
    var key = (SIGNIN.cfg && SIGNIN.cfg.captchaSiteKey) || "";
    if (!key) return;
    try {
      CAPTCHA.widget = window.turnstile.render(box, {
        sitekey: key, action: "login",
        callback: function (t) { CAPTCHA.token = String(t || ""); },
        "expired-callback": function () { CAPTCHA.token = ""; },
        "error-callback": function () { CAPTCHA.token = ""; }
      });
    } catch (e) { CAPTCHA.widget = null; }
  }

  function captchaShow() {
    var row = document.getElementById("signin-captcha-row");
    if (row) row.hidden = false;
    /* CON-04, 4 December 2026 — the row's appearance is ANNOUNCED, not just shown. The
       instruction line above the widget is a polite live region; clearing and restoring
       its words once the row is visible is what makes a screen reader speak them (the
       dlg-toast-live pattern: empty first, the words a beat later). Focus is NOT moved —
       the person is mid-sign-in and stays where they are (the PUB-03 lesson). */
    var lbl = document.getElementById("signin-captcha-label");
    if (lbl) {
      var words = lbl.innerHTML;
      lbl.innerHTML = "";
      setTimeout(function () { lbl.innerHTML = words; }, 30);
    }
    if (window.turnstile) { captchaRender(); return; }
    if (CAPTCHA.loading) return;
    CAPTCHA.loading = true;
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = function () { CAPTCHA.loading = false; captchaRender(); };
    s.onerror = function () { CAPTCHA.loading = false; };
    document.head.appendChild(s);
  }

  /* The token for the attempt being sent, and its last use: whichever attempt carries it,
     it is cleared here, so no second attempt can reuse what the first one spent. */
  function captchaTake() {
    var t = CAPTCHA.token;
    CAPTCHA.token = "";
    return t;
  }

  /* What a sign-in answer does to the check: still required — draw it the first time, and
     reset it for a fresh token every time after. Anything else leaves it hidden and alone. */
  function captchaNote(res) {
    if (!res || !res.captchaRequired) return;
    captchaShow();
    if (window.turnstile && CAPTCHA.widget !== null) {
      CAPTCHA.token = "";
      try { window.turnstile.reset(CAPTCHA.widget); } catch (e) { /* a widget still rendering resets itself */ }
    }
  }

  function pwField(id, label, ac) {
    return '<label for="' + id + '">' + label + "</label>" +
      '<div class="pw-wrap"><input id="' + id + '" type="password" autocomplete="' + ac + '" required>' +
      '<button type="button" class="pw-toggle" data-pw="' + id + '" aria-label="' + edt("app:pwField:show-password", "Show password") + '" aria-pressed="false">' + icon("i-eye") + "</button></div>";
  }

  function wirePw(root) {
    root.querySelectorAll(".pw-toggle").forEach(function (b) {
      b.addEventListener("click", function () {
        var inp = document.getElementById(b.getAttribute("data-pw"));
        var show = inp.type === "password";
        inp.type = show ? "text" : "password";
        b.setAttribute("aria-pressed", String(show));
        b.setAttribute("aria-label", show ? edt("app:wirePw:hide-password", "Hide Password") : edt("app:wirePw:show-password", "Show Password"));
        b.innerHTML = icon(show ? "i-eye-off" : "i-eye");
        inp.focus();
      });
    });
  }

  /* THE GREETING. Read from the clock, nothing recorded, so rule 11 is untouched. Three
     separate strings and three separate keys, per SPEC §7 — not one string with a variable in
     it, because "Good {part}." is a sentence no director can rewrite into another language's
     word order. Both words capitalised: his instruction, 11 August. */
  function signinGreeting(hour) {
    if (hour < 12) return ed("app:signin:greet-morning", "Good Morning.", "p", "signin-kick");
    if (hour < 17) return ed("app:signin:greet-afternoon", "Good Afternoon.", "p", "signin-kick");
    return ed("app:signin:greet-evening", "Good Evening.", "p", "signin-kick");
  }

  /* THE ELEVEN LANDMARKS. One is chosen at random on every arrival, drawn at 10% on the bottom
     edge of the form column and cropped by it, and THE BUILDING NAMES ITSELF underneath — which
     is how the icon set teaches itself. The drawing is decorative (alt="", aria-hidden) and the
     name is not: it is a caption a director may reword. */
  function signinLandmarks() {
    return [
      { file: "carillon-red.png",    name: ed("app:signin:landmark-carillon", "Carillon", "span", "wm-name") },
      { file: "sciencehall-red.png", name: ed("app:signin:landmark-sciencehall", "Science Hall", "span", "wm-name") },
      { file: "union-red.png",       name: ed("app:signin:landmark-union", "Memorial Union", "span", "wm-name") },
      { file: "redgym-red.png",      name: ed("app:signin:landmark-redgym", "Red Gym", "span", "wm-name") },
      { file: "capitol-red.png",     name: ed("app:signin:landmark-capitol", "Capitol", "span", "wm-name") },
      { file: "bascom-red.png",      name: ed("app:signin:landmark-bascom", "Bascom Hall", "span", "wm-name") },
      { file: "observatory-red.png", name: ed("app:signin:landmark-observatory", "Observatory", "span", "wm-name") },
      { file: "lady-red.png",        name: ed("app:signin:landmark-lady", "Wisconsin", "span", "wm-name") },
      { file: "musichall-red.png",   name: ed("app:signin:landmark-musichall", "Music Hall", "span", "wm-name") },
      { file: "arch-red.png",        name: ed("app:signin:landmark-arch", "The Arch", "span", "wm-name") },
      { file: "animals-red.png",     name: ed("app:signin:landmark-animals", "Animals", "span", "wm-name") }
    ];
  }

  /* THE CORNER BOOKMARK. components.js's bookmark() shape, written here as a string because
     this renderer builds a string. IT IS DECORATION AND IT STAYS DECORATION — no click handler,
     because no browser lets a page add itself to somebody's bookmarks and a control that
     promises that is a control that lies. aria-hidden, no year, no word. */
  function signinBookmark() {
    return '<div class="bm bm-wave" aria-hidden="true">' +
      '<svg viewBox="0 0 56 74" aria-hidden="true">' +
      '<path class="bm-face" d="M0 0h56v74L28 60 0 74z"/>' +
      '<path class="bm-notch" d="M0 74l28-14 28 14-28-6z"/></svg>' +
      '<img src="' + esc(imgSrc("bss-hand-cream.png")) + '" alt="" width="60" height="88"></div>';
  }

  function renderSignin() {
    /* ------------------------------------------------------ THE SIGN-IN SCREEN, 1 Aug 2026
       His instruction, and it is a list of things to REMOVE plus one to add: the two helper
       paragraphs go, the footer's four lines go, "For members. Sign-in required." goes, the
       ASM funding line goes, and "Forgot your password?" now names an address instead of
       telling somebody to find a director.

       HOW THE CHROME GOES AWAY, and it matters: the header and footer are HIDDEN ON THIS ROUTE
       ONLY, by a class on <body>, not deleted from index.html. Two reasons and both are load
       bearing. WCAG 3.2.6 wants the help mechanism in the same place on every page and
       gates/ux3.mjs checks it, so deleting the footer would fail a real accessibility rule for
       every signed-in page. And the ASM funding line is a condition of GSSF funding — it is
       not ours to remove from the site, only to keep off a screen it does not belong on.
       Nicholas should rule on whether it must appear on the sign-in page specifically; until
       he does, it is on every other page and off this one. RULED 3 Aug 2026: it shows here
       too now — see the narrowed selector where this class is defined, not a second footer. */
    /* ------------------------------------------------------ SLIMMED, 3 Aug 2026 — ROUND 2
       Round 1 of this pass over-removed. Two corrections:

       THE CHECKBOX IS RESTORED, byte-for-byte — same key, same checked-by-default state, same
       position between the password field and the button. Round 1 read "everything not listed
       between the heading and the button" as covering it; that was wrong. Removing it made the
       30-day remember-me token permanent with no opt-out while modules/legal.json's security
       section still describes it as something a member chooses — a privacy notice made false
       by a UI change. It is a control, not prose, and controls are not in scope for a text cut.

       TITLE CASE IS BACK: "Sign In", "Email Address", "Badger Supports Password", "Sign-In
       Help & Site Information" — his site-wide rule (see tc(), above), confirmed twice. Round
       1's lowercase table was the error. The heading stays a bare, non-edited <h1>, same as it
       always was; that choice no longer depends on ed()'s Title Case seam since the literal now
       matches what that seam would produce anyway. The button and the other two "sign in" keys
       (app:signin:sign-in, app:setDocTitle:sign-in) are UNCHANGED — left lowercase on
       instruction, so the button still reads "Sign in" beside an "Sign In" heading. Known,
       not a bug to fix here.

       THE PANEL IS A NATIVE <details>, closed by default, not a JS accordion: it works before
       any script runs and is keyboard-operable for free. Its three paragraphs carry the trust
       statement the removed strings used to — who runs this, that the password is scoped to
       this site alone and is never a NetID or Duo/MFA credential, and how to get a reset. The
       security-critical sentences are wrapped <strong> — no colour rule added, because nothing
       in this stylesheet sets a colour on a bare <strong>, so it inherits the paragraph's
       var(--muted) for free. */
    /* ------------------------------------------------------ THE APPROVED REBUILD, 12 Aug 2026
       docs/signin-rebuild/SPEC.md, built from docs/signin-rebuild/approved-preview.html. The
       shape is a two-column card on the cream page: brand and reassurance on the left, the form
       on the right, a perforated seam between them, and below 800px one column with THE FORM
       FIRST.

       THE HEADER, THE NAV, THE SUB-NAV AND THE SITE FOOTER ARE NOT DRAWN ON THIS ROUTE. His
       ruling, 12 August: the card carries the big lockup, and the slim header strip above it
       made the logo appear twice. It is done through the SHELL'S OWN STATE — a fourth state,
       "signin", beside out · notice · in — and not through a body class. `body.signin-only` was
       deleted on 11 August because it re-laid #view's width on every arrival (FLASH 3) and it is
       not coming back; see the comment where it used to live in index.html. The shell is the one
       thing that decides what chrome exists, so the decision belongs in it.
       THE FOOTER GOES WITH THEM, and the card grows its own two lines instead: SPEC §6 cuts this
       page's footer to the copyright and one link, SCOPED TO THIS PAGE — every other route keeps
       the full row. Two footers on one screen would print the copyright twice. gates/ux3.mjs's
       3.2.6 Consistent Help walks its ROUTES list signed IN, so the rule it protects — the help
       mechanism in the same place on every page somebody can reach — is untouched.

       WHAT THE APPROVED FILE IS AND IS NOT. It is a standalone review harness with its own
       :root, its own fonts and its own width toolbar. None of that is ported: the tokens here
       are the repo's (three of the file's collide at different values — --wm-size is 100px here
       and is read by the sitewide item watermark, --wm-filter is grayscale(1) for the same
       reason, and --dot-line-strong already names --rule-strong), the two layout breakpoints are
       @media rather than @container (the file's only container-type was on the review scaffold,
       so a straight port would have died silently and left the card two-column at 320px), and
       the review furniture is gone. The patterns themselves are already in the design system —
       .card-torn, .bm, .wm-page, .wm-col, .wm-name, .ruled, .edge-dot — so this markup wears
       them rather than re-declaring them. */
    var now = new Date();
    var pool = signinLandmarks();
    var lm = pool[Math.floor(Math.random() * pool.length)] || pool[0];
    /* ------------------------------------------------------ THE SECOND PAGE, 15 November 2026
       SIGN-IN LAYOUT — WHICH OF THE TWO PAGES THIS IS. The split page is a setting (Admin ›
       Sign-In Settings › Sign-In Layout; the signinConfig answer's `split`, Round 7b,
       approved 15 November 2026), and the setting decides BEFORE the form paints: boot()
       asks for the config beside the Safety Exit's destination, so the answer is almost
       always in hand, and in the rare case it is not this screen waits for it rather than
       paint one page and repaint it as the other. A config that cannot be read answers
       without `split`, which is OFF — the current page, exactly as it stands, is the
       failure shape as well as the default. The pieces below are assembled once and
       framed two ways, so the two pages differ in layout and in nothing else: the
       seamless door, the lookup, the password fallback and the quotes all run from the
       one set of controls, under the one set of ids signinPaint drives. */
    if (!SIGNIN.cfg) {
      /* THE WAIT PAINTS THE CARD, 4 December 2026. This was a bare empty div — no CSS rules at
         all — so the whole wait for the config was a blank cream page, and a hung config (the
         door's call carried no timeout until the same day's fix) made it a blank page for ever.
         app.js's copy of this same screen already paints the card's frame with a skeleton and a
         spoken "Loading Sign In…"; the door's copy had fallen behind it. The two are the same
         screen, so they carry the same wait — the strings are app.js's own keys, which the door
         check (ops/p27_door.mjs) holds the two files to. */
      $view.innerHTML = '<div class="signin-screen signin-screen-wait"><div class="card card-lift signin-card">' +
        '<div class="pane signin-formcol"><p class="sr-only" role="status">' +
        esc(edf("app:route:loading-page", "Loading {page}…", { page: edt("app:signin:heading", "Sign In") })) + "</p>" +
        '<div aria-hidden="true"><div class="sk-b sk-h"></div><div class="sk-lines">' +
        '<div class="sk-b sk-l"></div><div class="sk-b sk-l"></div><div class="sk-b sk-l"></div><div class="sk-b sk-l"></div>' +
        "</div></div></div></div></div>";
      signinConfigLoad().then(function () { if (document.querySelector(".signin-screen-wait")) renderSignin(); });
      return;
    }
    var split = !!SIGNIN.cfg.split;
    /* THE PIECES BOTH PAGES ARE BUILT FROM — the watermark and its name, the heading and
       the form, the panel's stack, and the footer lines. */
    var wmCore =
      /* LH-1 — the largest thing on this page, so it is asked for first among the images (every landmark is 480 × 240) */
      '<img class="wm-page" src="' + esc(imgSrc(lm.file)) + '" alt="" aria-hidden="true" decoding="async" width="480" height="240" fetchpriority="high">' +
      lm.name;
    var formCore =
      /* The heading is an h1 and it is Title Case: his site-wide rule, and gates/titlecase.mjs
         sweeps this route. It carries an edit key now — SPEC §7 wants every string on this page
         reachable, and "the heading is the one word nobody may reword" was never a ruling. */
      ed("app:signin:heading", "Sign In", "h1", "signin-h") +
      '<form id="f-signin" aria-busy="true">' +
      '<div class="signin-row">' +
      ("<label for=\"in-user\">" + edb("app:signin:email", "Email Address") + "</label>") +
      '<input id="in-user" class="ctl ctl-strong" type="text" inputmode="email" placeholder="' + edt("app:ph:email", "you@wisc.edu") + '" autocomplete="username" autocapitalize="none" required>' +
      "</div>" +
      /* GOOGLE-SIGNIN — the password row has an id so the mode can hide it; drawn hidden until the server says which
         route is open, so the password field never flashes on and off for somebody Google is about to take. */
      '<div class="signin-row" id="signin-pw-row" hidden>' +
      /* edb(), not edt(): the label goes through pwField() as a string, and edt() returns bare
         words with nothing stamped on them — so the edit layer fell back to an AUTO KEY derived
         from this label's position in the DOM (`auto:signin:div>div>div3>form>div2>label`). A
         positional key is one of the unstable derivations the queue exists to kill: it moves the
         moment the markup around it moves, which this rebuild is exactly the kind of change to
         do. Same key as before, now carried by the element instead of by its coordinates. */
      pwField("in-pass", edb("app:signin:password", "Badger Supports Password"), "current-password") +
      /* GOOGLE-SIGNIN, his ruling of 30 October 2026: the help's reset sentence comes back, on the password route only.
         It sits inside the password row, so Google mode hides it with the field it is about. */
      ed("app:signin:forgot", "Forgot your password? Ask a <a href=\"mailto:directors@badgersupports.org\">Student Director</a> to reset it.", "p", "signin-forgot", true) +
      "</div>" +
      ("<label class=\"ck ck-row signin-ck\"><input type=\"checkbox\" id=\"in-remember\" checked> " + edb("app:signin:keep-me-signed-in-on", "Keep me signed in on this device") + "</label>") +
      '<p class="form-error" id="signin-err" aria-live="polite"></p>' +
      /* CAPTCHA-GATE — the check's home: drawn empty and hidden, filled by captchaShow()
         only when the server says a challenge is required (after two failed attempts).
         The token travels in the request body, never as a form field of its own.
         CON-04, 4 December 2026 — the row now opens with its instruction line: visible,
         editable like its neighbours (app:signin:captcha-label), a polite live region so
         captchaShow() can announce the row's appearance, and named by the widget box
         through aria-describedby, so the check's purpose is read in context. */
      '<div class="signin-row" id="signin-captcha-row" hidden>' +
      '<p class="signin-forgot" id="signin-captcha-label" aria-live="polite">' + edb("app:signin:captcha-label", "Complete the verification check, then press Sign In again.") + '</p>' +
      '<div id="signin-captcha" aria-describedby="signin-captcha-label"></div></div>' +
      /* THE LABEL IS IN A SPAN, and that is the one thing about this button that is not
         cosmetic. The handler below swaps the button's label while a sign-in is in flight, and
         it used to do it with `btn.textContent = …` — which on a button that now carries the
         cream hand would DELETE THE IMAGE, permanently, the first time anybody mistyped a
         password. The swap still reads the same from outside (the button's textContent is still
         the label) and the hand survives it. */
      '<button class="btn btn-primary btn-wide btn-large signin-btn" type="submit" id="btn-signin">' +
      '<img class="signin-hand" src="' + esc(imgSrc("bss-hand-cream.png")) + '" alt="" width="60" height="88">' +
      '<span class="signin-cta" data-edit="app:signin:cta">' + edt("app:signin:cta", "Sign In") + "</span></button></form>";
    var panelCore =
      /* LH-1 — every image on this page carries its own size, so its box is held before it lands; the CSS still decides
         how large each is drawn (height:auto keeps the file's own shape) */
      '<span id="signin-logo-slot" class="signin-logo-slot">' + signinLogoHTML(false) + "</span>" +
      signinGreeting(now.getHours()) +
      /* GOOGLE-SIGNIN, 30 October 2026 — THE SECURITY LINE AND "MORE ABOUT SIGNING IN" ARE GONE (his revision; the 11
         August decision #3 is struck in docs/signin-rebuild/DECISIONS.md). Their keys — app:signin:security,
         app:signin:help-summary, app:signin:help-p2, app:signin:help-p3 — are no longer drawn. In their place, and only
         when the shared list is switched on and holds something, one quote; otherwise nothing at all. */
      '<div id="signin-quote-slot" class="signin-quote-slot">' + signinQuoteHTML() + "</div>";
    var footCore =
      /* OUTSIDE THE FRAME — his instruction, 11 August: "move this … to be outside the frame". */
      ed("app:signin:outside", "Badger Supports Connect is for student leaders and staff only.", "p", "signin-outside") +
      /* THIS PAGE'S FOOTER, and only this page's. `· home.badgersupports.org` is dropped and the
         row is cut to one link — his ruling, scoped here. The full stop sits OUTSIDE the anchor
         so the link's accessible name is the four words and not a sentence. */
      '<div class="signin-foot">' +
      ed("app:signin:foot-copyright", "© Friends of Badger Supports 2026", "p") +
      '<p><a href="#/module/legal">' + edb("app:signin:foot-legal", "Privacy, Terms & Accessibility") + "</a>.</p>" +
      "</div>";
    if (split) {
      /* THE SPLIT PAGE (Round 7b). The screen is a flex column at full height: the
         container centres in the space above the footer, and the footer — the same two
         pieces, at their own measure — sits at the very bottom of the viewport. The
         form side comes FIRST in source, as on the current page (LH-7), and the grid
         puts the panel back in the left column; the form sits in its own framed card
         on the white side, and the panel's stack gains Bascom on its halo at the foot.
         The bookmark hangs at the container's top right, over the form side, at the
         current page's own size — see the .signin-split rules in intranet.css. */
      $view.innerHTML =
        '<div class="signin-screen signin-split">' +
        '<div class="signin-split-main">' +
        '<div class="signin-split-card">' +
        signinBookmark() +
        '<div class="signin-split-formside">' +
        '<div class="signin-inner-card wm-col">' +
        wmCore +
        '<div class="signin-split-formin">' +
        formCore +
        "</div>" +
        "</div>" +
        "</div>" +
        '<div class="pane signin-pane signin-split-pane">' +
        panelCore +
        '<div class="signin-split-foot" aria-hidden="true">' +
        '<img class="signin-split-bascom" src="' + esc(imgSrc("bascom-red.png")) + '" alt="" width="480" height="240">' +
        '<div class="signin-split-baseline"></div>' +
        "</div>" +
        "</div>" +
        "</div>" +
        "</div>" +
        '<div class="signin-split-footer">' +
        footCore +
        "</div>" +
        (DEMO ? '<div class="signin-demo">' + demoRegionField() + demoAccountsHint() + "</div>" : "") +
        "</div>";
    } else {
    $view.innerHTML =
      '<div class="signin-screen">' +
      '<div class="card card-lift card-torn signin-card">' +
      signinBookmark() +
      /* LH-7, 5 October 2026 — THE FORM COMES FIRST IN SOURCE, the panel second. On a phone the card is one column with
         the form on top (`order`, "one column, form first"), and with the panel first in source the keyboard went to the
         panel's "More About Signing In" at the BOTTOM of the screen before the email field at the top. The source is now
         the phone's reading order; on a wide screen the grid puts the panel back in the left column, so neither layout
         changed by a pixel (compared before and after at 1280, 800, 768 and 390; QUEUE.md LH-7). */
      /* RIGHT — the form. .wm-col isolates the watermark's stacking context and is what
         :focus-within brightens; overflow:hidden is what crops the drawing at the bottom edge. */
      '<div class="pane signin-formcol wm-col">' +
      wmCore +
      formCore +
      "</div>" +
      /* LEFT — brand and reassurance. Ruled paper on the deep cream, centred content. */
      '<div class="pane signin-pane ruled">' +
      panelCore +
      "</div>" +
      '<div class="seam" aria-hidden="true"></div>' +
      "</div>" +
      footCore +
      /* DEMO ONLY, AND BELOW THE CARD. These two controls never exist on the live site — CONFIG.
         API_URL is set there and DEMO is false — but gates/verify_v8.mjs and ops/_rev/r2_signin.
         mjs drive #demo-region and #btn-demo-reset in the preview to set their own tests up, so
         they stay. Out of the card so they cannot intrude on the approved design, and out of the
         <form> so a stray Enter cannot submit through them; resolveGeo() reads #demo-region by
         id and does not care where it sits. */
      (DEMO ? '<div class="signin-demo">' + demoRegionField() + demoAccountsHint() + "</div>" : "") +
      "</div>";
    }
    wirePw($view);
    if (DEMO) document.getElementById("btn-demo-reset").addEventListener("click", function () {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf("bsi_") === 0) localStorage.removeItem(k); });
      sessionStorage.clear();
      var rErr = document.getElementById("signin-err");
      if (rErr) rErr.textContent = edt("app:signin:demo-data-reset", "Demo Data Reset.");
    });
    /* GOOGLE-SIGNIN — what the server says decides the mode; until it answers the password row stays hidden and the
       form says it is busy. A word the Google callback left (SIGNIN.back) is shown, with the address typed before the
       trip put back in the field. It stays until the person presses Sign In or the logo, not until the first draw:
       measured 30 Oct 2026 (ops/browser_google_signin.mjs), the boot draws this screen twice on a return from Google —
       the router's first pass lands after the return word's — and a word cleared on the first draw was gone by the
       time anybody could read it, with the address gone too. A reload never repeats it: the word lives in memory. */
    var back = SIGNIN.back;
    if (back) {
      var bErr = document.getElementById("signin-err"), bUser = document.getElementById("in-user"), bEmail = "";
      try { bEmail = sessionStorage.getItem("bsi_gs_email") || ""; } catch (e) { bEmail = ""; }
      if (bUser && bEmail) bUser.value = bEmail;
      if (bErr) bErr.textContent = googleReturnWord(back);
      /* The lookup is asked again for the address that was typed before the trip, and
         the form lands on the standard step with the sentence still showing — never
         sent straight out on another trip (noAuto), because a browser that just came
         back with a refusal word would loop. Without an address to ask for, the
         email step. */
      if (bEmail) signinAdvance(bEmail, { keepErr: true, noAuto: true });
      else signinPaint();
    } else signinPaint();
    /* (The config is always in hand here — the guard at the top of this function waits
       for it — so there is no second paint when it lands, as there was before the layout
       switch made the wait necessary.) */
    /* The lookup's answer belongs to the address it was asked for: editing the
       address after a lookup drops the form back to the email step. */
    var userField = document.getElementById("in-user");
    if (userField) userField.addEventListener("input", function () {
      if (SIGNIN.stage !== "email" && userField.value.trim().toLowerCase() !== SIGNIN.email) {
        SIGNIN.stage = "email"; SIGNIN.ladder = null; SIGNIN.stdPw = false; signinPaint();
      }
    });
    /* Back from Google with the browser's own Back button: a page restored from the back-forward cache still says
       "Opening Google…" with the button held. Put it back the way it rests. */
    if (!SIGNIN.pageshow) {
      SIGNIN.pageshow = true;
      window.addEventListener("pageshow", function (e) {
        if (!e.persisted) return;
        var b = document.getElementById("btn-signin"), l = b && b.querySelector(".signin-cta"), h = b && b.querySelector(".signin-hand");
        if (!b) return;
        b.disabled = false;
        signinCtaLabel();
        if (h) h.src = imgSrc("bss-hand-cream.png");
      });
    }
    document.getElementById("f-signin").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var btn = document.getElementById("btn-signin");
      /* ONE REQUEST PER PRESS: a second press or a second Enter while the first is out sends nothing. */
      if (btn.disabled) return;
      SIGNIN.back = "";
      /* The label, and only the label. See the note on the span in the markup above: writing to
         the BUTTON's textContent takes the cream hand out with it and never puts it back. The
         fallback to the button itself is there so a caller that has replaced this markup still
         gets a label swap rather than a thrown error. */
      var held = signinHold();
      var err = document.getElementById("signin-err");
      var un = document.getElementById("in-user").value;
      var keep = document.getElementById("in-remember");
      REMEMBER = !keep || keep.checked;
      /* THE AUTOMATIC FLOW: one button, and what its press does is the step the form
         is on. On the email step it asks the lookup and the flow moves on its own —
         into the passkey prompt for an address holding one, onto the standard step
         for any other — and the button stays held only when the press ends the form:
         the person signed in, or the browser on its way to Google. On the
         standard step in Google mode the press is Google's trip, as it has always
         been on this form; in password shape it falls through to the password check
         below. */
      if (SIGNIN.stage === "email") {
        held(true, edt("app:signin:checking", "Checking…"));
        signinAdvance(un, { held: held, err: err }).then(function (how) { if (how !== "gone") held(false); });
        return;
      }
      /* The standard step's press, decided as main decides it — and the owner's
         ruling of 22:31: Google is the normal door, the password the quiet
         fallback. Google's trip while Google is switched on for the site and the
         logo door is unpressed (the config's answer, in hand since the landing);
         the password check below is what the logo door leads to, not a second
         door standing beside this one. */
      if (!SIGNIN.stdPw && !!(SIGNIN.cfg && SIGNIN.cfg.google)) {
        held(true, edt("app:signin:signing-in", "Signing In…"));
        signinWithGoogle(un, held, err);
        return;
      }
      held(true, edt("app:signin:signing-in", "Signing In…"));
      var pw = document.getElementById("in-pass").value;
      resolveGeo(function (geo) {
        api("login", { username: un, password: pw, geo: geo, remember: REMEMBER, captchaToken: captchaTake() }).then(function (res) {
          if (!res.ok) { held(false); captchaNote(res); err.textContent = res.error || edt("app:signin:sign-in-failed", "Invalid username/email and password"); return; }
          /* A success keeps the hold: the screen is being replaced, and handing the
             button back for the length of the load paints an idle form over a
             sign-in that has already happened (sign-in audit J5). */
          finishSignin(res);
        });
      });
    });
  }

  /* GOOGLE-SIGNIN — the press with Google as the route. The address must be in one of the two domains (the server
     checks again); the server answers with Google's address and a short cookie binding the attempt to this browser,
     and the browser goes there. A refusal leaves the address where it was. The server saying Google is off now (a
     super admin switched it off since this page loaded) puts the form in password mode, with that sentence. */
  function signinWithGoogle(typed, held, err) {
    var email = googleEmailOk(typed);
    err.textContent = "";
    if (!email) {
      held(false);
      err.textContent = edt("app:signin:google-domain", "Use your wisc.edu or badgersupports.org email address.");
      var f = document.getElementById("in-user"); if (f) f.focus();
      return;
    }
    resolveGeo(function (geo) {
      api("googleStart", { door: "main", email: email, remember: REMEMBER, geo: geo, resume: {} }).then(function (res) {
        var url = res && res.ok && typeof res.url === "string" ? res.url : "";
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
        if (!url || !(/^https:\/\/accounts\.google\.com\//.test(url) || (local && /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)))) {
          held(false);
          if (res && res.google === false && SIGNIN.cfg) { SIGNIN.cfg.google = false; signinPaint(); }
          err.textContent = (res && res.error) || googleReturnWord("failed");
          return;
        }
        try {
          sessionStorage.setItem("bsi_gs_email", email);
          sessionStorage.setItem("bsi_gs_remember", REMEMBER ? "1" : "");
        } catch (e) { /* private mode: the address is simply not put back on return */ }
        held(true, edt("app:signin:opening-google", "Authenticating…"));
        location.assign(url);
      });
    });
  }

  /* WebAuthn's binary fields travel as base64url, in both directions. */
  function pkB64(buf) {
    var bytes = new Uint8Array(buf), s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function pkUnb64(str) {
    var s = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function pkSupported() {
    return !!(window.PublicKeyCredential && navigator.credentials &&
              typeof navigator.credentials.get === "function" &&
              typeof navigator.credentials.create === "function");
  }

  /* The automatic prompt itself, fired by signinAdvance the moment the lookup offers it —
     no press and no screen between Continue and the browser's own prompt. Resolves true
     when the person is signed in (the caller keeps the button held; the screen is being
     replaced) and false when they land on the standard step. A browser with no WebAuthn
     lands there silently — the fallback is a door, not an error. */
  function signinWithPasskey(held, err) {
    var hold = held || signinHold();
    if (!pkSupported()) return Promise.resolve(false);
    hold(true, edt("app:signin:signing-in", "Signing In…"));
    return api("passkeyAuthOptions", { email: SIGNIN.email, remember: REMEMBER }).then(function (res) {
      if (!res || !res.ok || !res.publicKey) {
        /* SEC-20 — the attempt is speculative: the lookup offered it without knowing
           whether this address holds a passkey, so its refusal is not a sentence for
           the member. The form lands on the standard step with the error line as it
           was, exactly as a cancelled prompt lands; the server's answer is the one
           generic sentence whatever the address's state. */
        return false;
      }
      var pk = res.publicKey;
      var creds = (pk.allowCredentials || []).map(function (c) {
        return { type: "public-key", id: pkUnb64(c.id), transports: c.transports || [] };
      });
      return navigator.credentials.get({ publicKey: {
        challenge: pkUnb64(pk.challenge), rpId: pk.rpId, timeout: pk.timeout,
        userVerification: pk.userVerification || "preferred", allowCredentials: creds
      } }).then(function (cred) {
        if (!cred) return false;
        return api("passkeyAuthFinish", {
          id: cred.id,
          response: {
            authenticatorData: pkB64(cred.response.authenticatorData),
            clientDataJSON: pkB64(cred.response.clientDataJSON),
            signature: pkB64(cred.response.signature),
            userHandle: cred.response.userHandle ? pkB64(cred.response.userHandle) : ""
          }
        }).then(function (fin) {
          if (!fin || !fin.ok) {
            if (err) err.textContent = (fin && fin.error) || edt("app:signin:p-failed", "Passkey sign-in did not finish.");
            return false;
          }
          /* The payload is signinFinish's, as a Google return takes it — unless the answer
             already carries it (the demo's twin answers the payload itself, as its login does). */
          if (fin.user) { finishSignin(fin); return true; }
          return api("signinFinish", {}).then(function (pay) {
            if (!pay || !pay.ok || !pay.user) {
              if (err) err.textContent = edt("app:signin:p-failed", "Passkey sign-in did not finish.");
              return false;
            }
            finishSignin(pay);
            return true;
          });
        });
      }, function () { return false; /* the prompt was cancelled or timed out: no finish call, no penalty */ });
    }, function () { return false; });
  }

  function signinQuoteHTML() {
    return SIGNIN.quote ? '<p class="signin-quote" data-nostamp>' + esc(SIGNIN.quote) + "</p>" : "";
  }

  /* BUILD:DEMO-ONLY-START — everything between this sentinel and BUILD:DEMO-ONLY-END is cut
     out of the published copy by ops/publish.mjs and replaced with stubs, exactly as in
     app.js. The fragments below name the demo accounts, and a fictional password that
     ships reads, to anyone who opens the file, as a members' site with its passwords
     written down. The door's renderSignin splices them in only when DEMO is true, which
     the published build never is. */

  /* A diagnostic for whoever is building the site, not for a member's console. */
  function devWarn(msg) {
    if (window.console && console.warn) console.warn("[intranet] " + msg);
  }

  /* The three demo-only fragments the sign-in and People screens splice in. They live here,
     behind the sentinel, so the published bundle carries no account-and-password pair at all —
     a `DEMO ? "…" : ""` ternary still SENDS both sides of itself. */
  function demoRegionField() {
    return ("<label for=\"demo-region\">" + edb("app:signin:simulate-region-demo", "Simulate Region (Demo)") + "</label><select id=\"demo-region\">") +
      edt("app:signin:option-value-us-united-states", '<option value="US">United States (allowed)</option><option value="CA">Canada (blocked)</option><option value="DE">Germany (blocked)</option></select>', true);
  }

  function demoAccountsHint() {
    return ("<p class=\"muted\">Demo accounts: <strong>" + edb("app:signin:director-wisc-edu-654321", "director@wisc.edu / 654321") + "</strong> (admin), <strong>" + edb("app:signin:demo-wisc-edu-123456", "demo@wisc.edu / 123456") + "</strong>, <strong>" + edb("app:signin:volunteer-wisc-edu-111111", "volunteer@wisc.edu / 111111") + "</strong>. Fictional people. ") +
      ("<button type=\"button\" class=\"btn btn-quiet btn-compact\" id=\"btn-demo-reset\">" + edb("app:signin:reset-demo-data", "Reset Demo Data") + "</button></p>");
  }
  /* BUILD:DEMO-ONLY-END */

  /* ================= THE HAND-OVER =================
     app.js's finishSignin() saves the session and then runs the signed-in
     sequence itself (loadServerData, the overrides, the arrival, the
     password prompt). The door does the saving — the same lines, in the
     same order — and then loads the application, whose own boot reads the
     session back and runs that sequence, so a step present in the
     application is present for a door sign-in too, by construction. */
  function finishSignin(res) {
    setRememberToken(REMEMBER ? (res.remember || "") : "");
    PREFS = res.prefs || (res.user && res.user.prefs) || {}; syncSpillWebsiteMotion();
    SESSION = { token: res.token, user: res.user, prefs: PREFS }; syncSpillWebsiteMotion(); saveSession();
    loadApp(function (ok) {
      if (ok) return;
      /* The sign-in succeeded and the session is saved; only the
         application's own files would not come. Draw the sign-in screen
         again rather than a dead page — pressing Sign in re-enters here,
         and a reload takes the stored-session path — and try once more
         shortly, in case the refusal was a cold start. */
      renderSignin();
      setTimeout(function () { if (SESSION) loadApp(function () {}); }, 1500);
    });
  }

  /* The application's files, in the order index.html used to print them.
     The version stamp is the build's own, so a new build is a new address
     and the function's immutable answer can never serve a stale mix. */
  var APP_FILES = ["assets/js/ui/dom.js", "assets/js/ui/components.js",
    "assets/js/ui/router.js", "assets/js/ui/shell.js",
    "assets/js/track-index.js", "assets/js/app.js", "assets/js/icons.js",
    "assets/js/module-skills.js", "assets/js/key-aliases.js"];
  /* WHICH OF THE APPLICATION'S FILES HAVE ALREADY RUN in this document, and
     the callers waiting on the load in flight. A file that has run must
     never be inserted again: app.js registers its boot listener as it runs,
     so a second run leaves a second listener behind, and the next dispatch
     boots both copies — each mounting its own shell, the stacked
     header-and-footer bands of 6 December 2026. The first version of this
     loader re-inserted all nine files on any retry, which is exactly what
     its own failure path does (finishSignin's retry, above, after one file
     refuses on a cold start). So a load asks only for the files that have
     not run yet, a call made while a load is in flight joins that load
     instead of starting a second one, and a call made once every file has
     run is answered at once — the boot event is not fired again. The retry
     stays genuine: a file that refused is asked for again, by name, until
     it comes. */
  var appRan = {}, appRanCount = 0, appLoading = false, appWaiting = [];
  function loadApp(cb) {
    if (window.__INLINE_DATA__) { runInlineApp(cb); return; }
    if (appRanCount === APP_FILES.length) { cb(true); return; }
    appWaiting.push(cb);
    if (appLoading) return;
    appLoading = true;
    var stamp = encodeURIComponent(CONFIG.BUILD_STAMP || String(Date.now()));
    var pending = APP_FILES.filter(function (name) { return !appRan[name]; });
    var left = pending.length, failed = false, doneOnce = false;
    function settle(name, ok) {
      if (doneOnce) return;
      if (ok) { appRan[name] = true; appRanCount++; }
      else failed = true;
      if (--left > 0) return;
      doneOnce = true;
      appLoading = false;
      var cbs = appWaiting; appWaiting = [];
      if (failed) { cbs.forEach(function (f) { f(false); }); return; }
      document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
      cbs.forEach(function (f) { f(true); });
    }
    pending.forEach(function (name) {
      var s = document.createElement("script");
      s.src = name + "?v=" + stamp;
      s.async = false;
      s.onload = function () { settle(name, true); };
      s.onerror = function () { settle(name, false); };
      document.head.appendChild(s);
    });
  }

  /* The folded preview's arrangement (repo/scripts/fold_preview.py): the
     same files ride as one JSON block the browser does not run, and the
     door runs each body in the same order — the arrangement app.js's own
     lazy loaders use for the page modules and the edit layer. JSON, not
     raw text blocks: app.js holds literal "<script" and "<!--" strings,
     which would tangle a raw block's own closing tag. */
  function runInlineApp(cb) {
    /* The same ledger as the network path: a body that has run is not run
       again, so a retry after a missing body asks only for what is missing,
       and a call after a complete run is answered without firing the boot
       event a second time. */
    if (appRanCount === APP_FILES.length) { cb(true); return; }
    try {
      var block = document.getElementById("appjs-inline");
      if (!block) { cb(false); return; }
      var bodies = JSON.parse(block.textContent);
      for (var i = 0; i < APP_FILES.length; i++) {
        var name = APP_FILES[i];
        if (appRan[name]) continue;
        var body = bodies[name];
        if (typeof body !== "string") { cb(false); return; }
        var s = document.createElement("script");
        s.textContent = body;
        document.head.appendChild(s);
        appRan[name] = true; appRanCount++;
      }
    } catch (e) { cb(false); return; }
    /* The application's boot listener was registered while these bodies ran —
       in the fold that is inside the real event's own dispatch, and a listener
       registered during a dispatch is not called for that event. Fire it again,
       as the network path does once its loads settle. */
    document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
    cb(true);
  }

  /* ================= THE DOOR'S OWN BOOT =================
     The same order app.js's boot() takes, as far as the door goes: the
     Safety Exit's destination is asked before any sign-in, a Google return
     is taken before anything else, a stored session or a remember token
     goes straight to the application, and everyone else gets the sign-in
     screen. */
  var doorBooted = false;
  function bootDoor() {
    /* Once only: the door itself dispatches DOMContentLoaded again after the
       application's files land (the hand-over above), and this listener is
       still registered when it does. The application hears that dispatch;
       the door must not start over — in the folded preview, where the demo
       branch hands straight to loadApp, starting over loops until the
       browser stops it. */
    if (doorBooted) return;
    doorBooted = true;
    $view = document.getElementById("view");
    safetyExitInit();
    /* Demo first: with no API address there is no sign-in for the door to
       run — the application answers for itself, demo accounts and all —
       so hand straight over. (The folded preview takes the same branch;
       its application rides as inert blocks.) On the published site
       CONFIG always carries the API address, so this branch never runs
       there. */
    if (DEMO) {
      loadApp(function (ok) { if (!ok) renderSignin(); });
      return;
    }

    /* The legal route, for a visitor with no session (accessibility fixes, 6 December 2026).
       The sign-in screen's legal links point at #/module/legal, a route only the application
       can draw — and the application's files are served to a signed-in member only
       (netlify/functions/app-scripts.mjs), so a signed-out visitor who followed the link used
       to be handed the sign-in screen again, and the Accessibility Statement the link names
       stayed behind sign-in. The statement itself is public: the same published
       modules/legal.json carries it, and accessibility.html (a public page, like status.html)
       prints it. While the door is in charge — the application not yet handed over, tested by
       its scripts being absent from the document — a legal address is answered with that
       page. Once the application is loaded it owns the route and draws the whole legal page
       itself, statement included, so nothing here fires for a member. */
    var legalRoute = function () {
      var h = location.hash || "";
      return h === "#/module/legal" || h.indexOf("#/module/legal/") === 0 || h.indexOf("#/module/legal#") === 0;
    };
    var appPresent = function () { return !!document.querySelector('script[src*="assets/js/app.js"]'); };
    if (legalRoute() && !appPresent()) { location.replace("accessibility.html"); return; }
    window.addEventListener("hashchange", function () {
      if (legalRoute() && !appPresent()) location.replace("accessibility.html");
    });
    api("safetyExitConfig", {}).then(function (r) {
      if (r && r.ok) safetyExitApply(r.destination);
    }, function () {});

    var word = googleReturnTake();
    if (word) {
      if (word === "done") {
        api("signinFinish", {}).then(function (res) {
          /* The choice made on the form before the trip was stored for this return
             (signinWithGoogle) and is read back here, the same read app.js's own
             boot makes: without it REMEMBER is still the door's default false, so
             finishSignin stores the session in sessionStorage and throws away the
             remember token the server just minted, and a member who ticked "keep
             me signed in" is signed out at the next browser restart (audit J1). */
          var wantsRemember = false;
          try { wantsRemember = sessionStorage.getItem("bsi_gs_remember") === "1"; sessionStorage.removeItem("bsi_gs_remember"); } catch (e) { wantsRemember = false; }
          if (res && res.ok && res.user) {
            try { sessionStorage.removeItem("bsi_gs_email"); } catch (e) { /* nothing to clear */ }
            REMEMBER = wantsRemember;
            finishSignin(res);
            return;
          }
          storedOrSignin();
        }, function () { storedOrSignin(); });
        return;
      }
      SIGNIN.back = word;
      renderSignin();
      return;
    }
    storedOrSignin();
  }

  function storedOrSignin() {
    loadSession();
    if (SESSION || rememberToken()) {
      loadApp(function (ok) {
        if (ok) return;
        /* The application would not load, which with a stored session
           almost always means the session has ended. A remember token is
           still worth one ask — that is the resume app.js's own boot
           makes — and after that, the sign-in screen. */
        var rt = rememberToken();
        if (!rt) { SESSION = null; saveSession(); renderSignin(); return; }
        api("resume", { remember: rt }).then(function (res) {
          if (res && res.ok && res.user) { finishSignin(res); return; }
          setRememberToken("");
          SESSION = null; saveSession();
          renderSignin();
        }, function () { renderSignin(); });
      });
      return;
    }
    renderSignin();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootDoor);
  else bootDoor();
})();
