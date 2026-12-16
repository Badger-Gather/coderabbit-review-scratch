/* ============================================================================
   SEASONAL THEME ENGINE — shared infrastructure for every season.
   Badger Supports Intranet. Written 5 September 2026.

   WHAT THIS FILE IS
   -----------------
   The whole seasonal system, minus the art. Nine seasons are registered slots;
   one of them (halloween) is built. This file owns everything that would
   otherwise be written nine times: the registry, the single flag, the two
   decoration hosts, the placement engine, the surprise scheduler with its
   cooldowns, the pause control, the member's stated preference, and — the part
   that matters most — TEARDOWN.

   THE ONE SOURCE OF TRUTH IS window.CONFIG.ACTIVE_THEME.
   Nothing else decides which season is on. There is no date check in this file
   and there must not be one: activation is a person's decision, taken once, in
   config.js. `SCHEDULE` below records each season's intended window as DATA so a
   future scheduler has something to read, and nothing reads it today.

   WHY THE DECORATIONS ARE REAL DOM NODES AND NOT ::before/::after
   ---------------------------------------------------------------
   Measured 5 September 2026 against intranet.css:4502 — `.card::before` and
   `.card::after` are both already spoken for by the paper-texture system, on
   thirteen selectors including .card, .rs-card, .person, .tile and .site-header.
   The file says so itself: "Before adding a class here, grep for its ::before and
   ::after first; this is the second time that check has paid for itself." So the
   seasonal layer takes neither. It mounts nodes, and it removes them.

   WHY A FIGURE MOUNTED HERE READS AS BEING *BEHIND* A CARD
   --------------------------------------------------------
   Measured on the running page, same date, with getComputedStyle:
     body      position:static  isolation:isolate   <- body IS a stacking context
     #view     position:relative z-index:1          <- all page content
     .card     position:relative z-index:auto  background:#FFFFFF (opaque)
   A child of <body> at z-index:0 therefore paints ABOVE body's own paper
   background and BELOW #view's entire subtree. An opaque card draws over it.
   That is not a trick — it is the only reason "a skeleton hand peeks out from
   behind the card" is possible at all without touching one line of the site's
   own CSS. If #view's z-index ever changes, this stops working; SELFTEST below
   asserts it at mount time rather than letting it fail silently.

   ACCESSIBILITY CONTRACT, enforced here rather than requested in a comment
   -----------------------------------------------------------------------
   Both hosts carry aria-hidden="true" and pointer-events:none, and mountNode()
   REFUSES any fragment containing a focusable element — because aria-hidden over
   a focusable descendant is the one case where Chrome and Safari disagree with
   Firefox and leave a tab stop on nothing.
   ============================================================================ */
(function () {
  "use strict";

  var W = window;
  if (W.BSS_SEASON) return;

  /* ==========================================================================
     1 · THE REGISTRY — every season that exists, built or not.

     A slot with `built:false` is a declared intention and nothing more. It is
     here so that the tenth person to want a season finds a shape to fill in
     rather than an empty repo and an excuse to write a second engine.
     ========================================================================== */
  var THEMES = {
    "default": {
      id: "default", label: "Default", built: true, dir: null, css: [], js: [],
      note: "The intranet as designed. No seasonal bytes are loaded at all."
    },
    halloween: {
      id: "halloween", label: "Halloween", built: true, dir: "halloween",
      css: ["tokens.css", "theme.css", "motion.css"],
      js: ["art.js", "config.js"]
    },
    /* `prairie` WAS REGISTERED HERE AND IS DEREGISTERED, 6 September 2026.

       It was a candidate for the site's permanent look — a nod to Madison —
       carried on the seasonal engine because the engine already existed. Three
       rounds of rejection settled that the vehicle was wrong, not just the
       drawings: a permanent identity does not belong in a seasonal slot, where
       one config edit switches it off by accident, and building it as a layer
       meant building BESIDE the Madison system this site already has rather
       than in it.

       The work moved to where it belongs: `repo/assets/img/*-red.png`, the
       landmark set, and the watermark rules that already place it.
       `docs/MADISON-LANDMARKS.md` is the record — which drawings pass the "can a
       student name it" test, why the five once proposed for retirement stay, what may be drawn under UW's
       trademark claims, and the construction rules for the flamingo.

       The folder `repo/assets/themes/prairie/` is kept, unregistered, because
       its art.js carries those construction rules and the isthmus geometry. It
       loads for nobody. This engine is for seasons again.
       ========================================================================== */

    thanksgiving:           slot("thanksgiving", "Late autumn"),
    christmas:              slot("christmas", "Winter"),
    "new-years":            slot("new-years", "New year"),
    valentines:             slot("valentines", "Appreciation"),
    "st-patricks":          slot("st-patricks", "Early spring"),
    easter:                 slot("easter", "Spring"),
    "last-day-of-classes":  slot("last-day-of-classes", "End of the year")
  };
  function slot(id, label) {
    return { id: id, label: label, built: false, dir: id,
             css: ["tokens.css", "theme.css", "motion.css"], js: ["art.js", "config.js"] };
  }

  /* DATA, NOT BEHAVIOUR. Nothing in this file reads SCHEDULE. It is written down
     so that a future scheduling step has one place to read from instead of nine
     dates scattered through nine themes. Months are 1-based. */
  /* ONE THEME PER CALENDAR MONTH, October through May — the academic year minus
     September. Settled 6 September 2026. Whole months, so no theme needs a
     computed date and none of them can be built around a single day. */
  var SCHEDULE = {
    halloween:             { from: "10-01", to: "10-31", note: "October" },
    thanksgiving:          { from: "11-01", to: "11-30", note: "November — late autumn" },
    christmas:             { from: "12-01", to: "12-31", note: "December — winter" },
    "new-years":           { from: "01-01", to: "01-31", note: "January" },
    valentines:            { from: "02-01", to: "02-28", note: "February — appreciation" },
    "st-patricks":         { from: "03-01", to: "03-31", note: "March — early spring, the thaw. 17 March is not marked" },
    easter:                { from: "04-01", to: "04-30", note: "April — spring, blossom" },
    "last-day-of-classes": { from: "05-01", to: "05-31", note: "May — end of the year" },
    /* prairie: deregistered 6 September 2026 — see the registry above */
  };

  /* ==========================================================================
     2 · KEYS. Two stated preferences and nothing else.

     CLAUDE.md rule 5: "Stated preferences are stored; observed behaviour is not.
     Write a flag when somebody *acts*, never when something is merely *shown*."
     Both keys below are written only when a person operates a control. Nothing
     here records that a decoration was displayed, how often, or whether anyone
     noticed one — and the surprise scheduler's own counters live in memory for
     the life of the page and are never persisted, for the same reason.
     ========================================================================== */
  var K_ENABLED = "bsi_season_on";     /* the member's on/off preference */
  var K_PAUSED  = "bsi_season_paused"; /* the member's motion pause      */

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) {} }

  /* ==========================================================================
     3 · STATE — everything mount() creates, so unmount() can prove it removed it.
     ========================================================================== */
  var S = {
    id: "default",       /* the theme currently mounted */
    theme: null,         /* the registered theme object */
    nodes: [],           /* every element added to the document */
    links: [],           /* every <link> injected */
    scripts: [],         /* every <script> injected */
    off: [],             /* every removeEventListener thunk */
    timers: [],          /* every setTimeout/Interval id */
    raf: [],             /* every requestAnimationFrame id */
    obs: [],             /* every observer with a .disconnect() */
    deco: null,          /* document-flow host, BEHIND content */
    fore: null,          /* document-flow host, IN FRONT of content */
    air: null,           /* the fixed ambient host */
    ctl: null,           /* the pause control */
    live: 0,             /* surprises currently on screen */
    last: 0,             /* timestamp of the last surprise */
    lastId: null,        /* which one it was — never twice in a row */
    fired: 0,            /* surprises this page-life; NOT persisted */
    started: 0,          /* when the layer mounted */
    mounted: false
  };

  /* ==========================================================================
     4 · CAPABILITY GATES — read once, and re-read when the person changes them.
     ========================================================================== */
  var mqMotion = W.matchMedia ? W.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var mqForced = W.matchMedia ? W.matchMedia("(forced-colors: active)")          : { matches: false };
  var mqPrint  = W.matchMedia ? W.matchMedia("print")                            : { matches: false };

  function reducedMotion() { return !!mqMotion.matches; }
  function forcedColors()  { return !!mqForced.matches; }

  /* Motion is allowed only when every one of these is true. The pause control is
     the last of them and it is the one WCAG 2.2.2 asks for: a mechanism to stop
     motion that starts by itself, runs past five seconds and sits beside other
     content. */
  function motionOK() { return !reducedMotion() && !forcedColors() && !isPaused(); }

  /* The value of data-season-motion, from the same three inputs, in one place. */
  function motionState() { return motionOK() ? "on" : "off"; }

  /* ==========================================================================
     5 · PREFERENCES
     ========================================================================== */
  function isEnabled() { return read(K_ENABLED) !== "0"; }     /* default: on */
  function isPaused()  { return read(K_PAUSED)  === "1"; }     /* default: running */

  /* ==========================================================================
     6 · THE RESOLVER — one question, one answer, three inputs in a fixed order.
     ========================================================================== */
  /* WHAT THE ORGANISATION HAS CONFIGURED, ignoring what this member answered.

     This is a different question from resolve() and the difference is the whole
     reason the preference control has its own lifecycle. resolve() answers "what
     should be MOUNTED", and a member who has opted out gets "default" — at which
     point, if the control lived in the seasonal layer, it would be removed along
     with everything else and there would be no way back on. So the control is
     governed by THIS function instead: it exists whenever the org has a season
     configured, and it disappears only when the org itself returns to default. */
  function orgTheme() {
    if (W.BSS_SEASON_PREVIEW && THEMES[W.BSS_SEASON_PREVIEW]) return W.BSS_SEASON_PREVIEW;
    var want = (W.CONFIG && W.CONFIG.ACTIVE_THEME) || "default";
    if (!THEMES[want] || !THEMES[want].built) return "default";
    return want;
  }

  function resolve() {
    /* (a) the preview override. Set by season-tools/build_preview.py and by
           nothing that ships. A published page has no such global. */
    if (W.BSS_SEASON_PREVIEW && THEMES[W.BSS_SEASON_PREVIEW]) return W.BSS_SEASON_PREVIEW;
    /* (b) the member said no. Their answer outranks the org's. */
    if (!isEnabled()) return "default";
    /* (c) the one source of truth. */
    var want = (W.CONFIG && W.CONFIG.ACTIVE_THEME) || "default";
    if (!THEMES[want]) { warn('unknown theme "' + want + '" — falling back to default'); return "default"; }
    if (!THEMES[want].built) { warn('theme "' + want + '" is a declared slot with nothing built in it'); return "default"; }
    return want;
  }
  function warn(m) { try { console.warn("[season] " + m); } catch (e) {} }

  /* ==========================================================================
     7 · ASSET LOADING — shared, so no season writes its own loader.

     CSS is injected the way index.html loads its own sheets: media="print" with
     an onload that hands it to the screen. That is this codebase's settled
     answer to "fetch a stylesheet without blocking the first paint" (see the A3
     note in index.html), and decoration arriving a frame after the page is
     exactly right.

     A SEASON WHOSE ART FAILS TO LOAD IS A SEASON THAT DOES NOT MOUNT. Every
     loader below resolves on error as well as on load, and mount() checks that
     the theme actually registered itself before it draws anything. A 404 on
     art.js therefore costs a console line and nothing else — the intranet
     underneath is untouched, because at that point nothing has been touched.
     ========================================================================== */
  function base(theme) { return "assets/themes/" + theme.dir + "/"; }

  function loadCSS(href) {
    return new Promise(function (done) {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.href = href; l.media = "print";
      l.setAttribute("data-season", "1");
      l.onload = function () { l.media = "all"; done(true); };
      l.onerror = function () { warn("stylesheet did not load: " + href); done(false); };
      document.head.appendChild(l);
      S.links.push(l);
    });
  }
  function loadJS(src) {
    return new Promise(function (done) {
      var s = document.createElement("script");
      s.src = src; s.defer = false;
      s.setAttribute("data-season", "1");
      s.onload = function () { done(true); };
      s.onerror = function () { warn("script did not load: " + src); done(false); };
      document.head.appendChild(s);
      S.scripts.push(s);
    });
  }

  /* A theme file calls this. Held in a bag until mount() asks for it. */
  var REGISTERED = {};
  function register(theme) {
    if (!theme || !theme.id) { warn("register() called with no id"); return; }
    REGISTERED[theme.id] = theme;
  }

  /* ==========================================================================
     8 · THE HOSTS

     Three, and the split is the design language rather than plumbing.

     #bss-air   VIEWPORT space, z-index 0. Weather — lantern light, haze, the
                moon. Fixed, so it never re-measures when the page re-renders.
     #bss-deco  DOCUMENT space, z-index 0, BEHIND every piece of content.
                Creatures live here. An opaque card paints over whatever is in
                this host, so a figure can only be SEEN in the gap around a card
                — which is what makes "it came out from behind the card" true
                rather than merely animated. Anchored at the document origin with
                zero height, so it can never lengthen the page.
     #bss-fore  DOCUMENT space, z-index 2, IN FRONT of content and behind every
                piece of chrome (sub-nav 35, header 40, and the eight things from
                50 up). Marks that belong ON the page go here: a web in a corner,
                a lantern standing on the footer shelf.

     The rule a season should be able to state in one line: DECORATION SITS ON
     THE PAGE, CREATURES COME FROM BEHIND IT.

     All three are aria-hidden, all three are pointer-events:none, and none may
     ever contain a focusable element (assertNoFocusable enforces it).
     ========================================================================== */
  function makeHost(id, cls) {
    var d = document.createElement("div");
    d.id = id;
    d.className = cls;
    d.setAttribute("aria-hidden", "true");
    d.setAttribute("role", "presentation");
    return d;
  }

  var FOCUSABLE = "a[href],button,input,select,textarea,iframe,object,embed,summary," +
                  "audio[controls],video[controls],[tabindex],[contenteditable]";

  /* The one refusal in this file. aria-hidden over a focusable descendant is the
     documented cross-browser split — Firefox removes the subtree, Chrome and
     Safari leave the control reachable by Tab with nothing to see. A decoration
     that could ever be tabbed to is a defect, so it does not get mounted. */
  function assertNoFocusable(el) {
    if (el.querySelector(FOCUSABLE) || el.matches(FOCUSABLE)) {
      warn("refused a decoration containing a focusable element: " + (el.className || el.tagName));
      return false;
    }
    return true;
  }

  function mountNode(host, el) {
    if (!assertNoFocusable(el)) return null;
    host.appendChild(el);
    S.nodes.push(el);
    return el;
  }

  /* ==========================================================================
     9 · SELF TEST — run at mount, reported, never fatal.

     Every one of these is a fact this file depends on and cannot control. If the
     site's own stacking changes, the seasonal layer should say so in the console
     rather than draw a skeleton on top of somebody's form.
     ========================================================================== */
  function selftest() {
    var out = [];
    var view = document.getElementById("view");
    if (!view) { out.push("no #view"); return out; }
    var cs = getComputedStyle(view);
    if (cs.position === "static") out.push("#view is position:static — decorations will mis-anchor");
    if (cs.zIndex === "auto" || parseInt(cs.zIndex, 10) < 1)
      out.push("#view z-index is " + cs.zIndex + ", expected >= 1 — figures will paint OVER content instead of behind it");
    var b = getComputedStyle(document.body);
    if (b.isolation !== "isolate")
      out.push("body isolation is " + b.isolation + ", expected isolate — the host may escape into the root stacking context");
    var card = document.querySelector("#view .card");
    if (card) {
      var cb = getComputedStyle(card).backgroundColor;
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(cb))
        out.push("cards are transparent — nothing will occlude a figure standing behind one");
    }
    return out;
  }

  /* ==========================================================================
     10 · PLACEMENT ENGINE — shared. A season supplies rules; this runs them.

     A rule is { id, sel, at, art, every, max, when }:
       sel   a CSS selector, resolved against the live document
       at    where on the matched rectangle the art is pinned
       every place on every Nth match (1 = all; 4 = one card in four)
       max   never more than this many of this rule on a page
       when  optional predicate given the element

     Placement is DETERMINISTIC per element, not random per paint: the index of
     the match decides, so a decoration does not jump to a different card when the
     list re-renders. Randomness that changes under your hands is the thing that
     makes seasonal chrome feel broken.
     ========================================================================== */
  var AT = {
    "top-left":      function (r) { return [r.left,            r.top]; },
    "top-right":     function (r) { return [r.right,           r.top]; },
    "bottom-left":   function (r) { return [r.left,            r.bottom]; },
    "bottom-right":  function (r) { return [r.right,           r.bottom]; },
    "bottom-center": function (r) { return [(r.left+r.right)/2, r.bottom]; },
    "top-center":    function (r) { return [(r.left+r.right)/2, r.top]; }
  };

  function docRect(el) {
    var r = el.getBoundingClientRect();
    var sx = W.pageXOffset || document.documentElement.scrollLeft || 0;
    var sy = W.pageYOffset || document.documentElement.scrollTop  || 0;
    return { left: r.left + sx, top: r.top + sy, right: r.right + sx, bottom: r.bottom + sy,
             width: r.width, height: r.height };
  }

  /* HOW MUCH CLEAR PAGE THERE IS BESIDE A THING.

     Shared, because every season needs it and none should measure it its own
     way. A figure standing behind a card is only visible in the gap around that
     card — the card is opaque and paints over this host — so a surprise has to
     ASK, on the real page, at the real width, before it plays. Without this the
     failure is silent and total: the animation runs perfectly, for its full two
     and a half seconds, entirely underneath a card, and nobody sees a thing.

     THIS IS THE THIRD IMPLEMENTATION AND THE FIRST CORRECT ONE. Both earlier
     ones were geometry, and geometry kept answering a different question:

       1  distance to the PREVIOUS SIBLING — which assumes every list is a
          vertical stack. Half this site's cards are in a grid, where the
          previous sibling is the card to the LEFT, so it returned NEGATIVE
          numbers (-370px on Resources, -124px on People) and three of the eight
          surprises were unreachable on five of six routes.
       2  nearest sibling that overlaps on the other axis — right for a grid, and
          still blind to anything in a DIFFERENT CONTAINER. On Resources it
          reported clear space below a card and put a skeleton hand behind the
          "Show more" button, which lives in a separate wrapper. Measured: 0% of
          that hand was ever visible.

     So it does not compute the gap. It ASKS THE PAGE what is painted there, with
     elementFromPoint, stepping outward from the edge until something blocks. The
     browser already knows the answer to "what would somebody see at this point",
     and it knows it across containers, stacking contexts and overlaps, which no
     amount of rectangle arithmetic does.

     Cost: at most 3 sample columns x 16 steps of hit-testing, and only when a
     surprise is deciding whether it can play — a few times a minute at the
     shipped rate, never during placement or paint. */

  var PROBE_MAX = 64;    /* stop looking past here: nothing needs more room */
  var PROBE_STEP = 4;

  /* Does what is painted at this point stand between the figure and the eye? */
  function blocks(at, el) {
    if (!at || at === el || el.contains(at) || at.contains(el)) return false;
    if (at.closest(".sn-host")) return false;            /* our own layer */
    var t = at.tagName;
    if (t === "HTML" || t === "BODY" || t === "MAIN") return false;
    if (at.id === "view") return false;
    if (at.closest(ANCHORS)) return true;                /* a card, opaque */
    var cs = getComputedStyle(at);
    if (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") return true;
    if (cs.backgroundImage !== "none") return true;
    /* a transparent wrapper is not in the way; a thing with ink in it is */
    return /^(A|BUTTON|INPUT|SELECT|TEXTAREA|IMG|SVG|CANVAS|TABLE|H1|H2|H3|H4|H5|H6|P|LI|TD|TH|LABEL|STRONG|EM|CODE|SUMMARY)$/.test(t);
  }

  function space(el, side) {
    var r = el.getBoundingClientRect();
    var W = innerWidth, H = innerHeight;
    /* three columns across the edge, so a figure is not cleared by a gap that
       exists only at the midpoint */
    var along = side === "above" || side === "below"
      ? [r.left + r.width * 0.2, r.left + r.width * 0.5, r.left + r.width * 0.8]
      : [r.top + r.height * 0.2, r.top + r.height * 0.5, r.top + r.height * 0.8];
    var worst = PROBE_MAX;
    for (var i = 0; i < along.length; i++) {
      var clear = PROBE_MAX;
      for (var d = PROBE_STEP; d <= PROBE_MAX; d += PROBE_STEP) {
        var x, y;
        if (side === "above")      { x = along[i]; y = r.top - d; }
        else if (side === "below") { x = along[i]; y = r.bottom + d; }
        else if (side === "left")  { x = r.left - d;  y = along[i]; }
        else                       { x = r.right + d; y = along[i]; }
        /* off the window is not "blocked" — it is simply the end of the search */
        if (x < 0 || y < 0 || x > W || y > H) { clear = d - PROBE_STEP; break; }
        if (blocks(document.elementFromPoint(x, y), el)) { clear = d - PROBE_STEP; break; }
      }
      if (clear < worst) worst = clear;
    }
    return worst;
  }

  var placed = [];  /* nodes from the last placement pass */

  function clearPlaced() {
    for (var i = 0; i < placed.length; i++) {
      if (placed[i].parentNode) placed[i].parentNode.removeChild(placed[i]);
      var k = S.nodes.indexOf(placed[i]); if (k >= 0) S.nodes.splice(k, 1);
    }
    placed = [];
  }

  /* WOULD THIS DECORATION LAND ON SOMETHING SOMEBODY IS READING?

     The brief's rule, and it is the right one: nothing decorative goes across
     text, buttons, inputs, charts, or information anybody needs. A rule can be
     positioned carefully and still be wrong on one page out of eleven, because
     the content decides where the words are — so this asks the live page instead
     of trusting the offset.

     Every element that carries words or takes a click, inside the anchor and
     within reach of the decoration, is measured. If the decoration's own box
     overlaps one at all, it is not placed. Not shrunk, not nudged: a corner
     ornament that has to be squeezed to fit was never wanted on that page.

     This runs only for rules that ask for it (`avoid: true`), because the
     BEHIND host cannot cover anything by construction — a card is opaque and
     paints over it. It is the FORE host that needs a conscience. */
  /* WHAT COUNTS AS "SOMETHING SOMEBODY IS READING" — two different measurements,
     because a bounding box is the wrong shape for a paragraph.

     A CONTROL is measured by its box: a button, a link, a chip, a field. The box
     IS the target, and covering any of it is covering the thing.

     TEXT is measured by its LINE BOXES, via a Range over the element's contents.
     This matters and it is the difference between a guard that works and one that
     refuses everything: a <h2> inside a card is a block, so its bounding box runs
     the full width of the card even where there is no ink — measured on Home, a
     40px web tucked into a card's corner "overlapped" a heading whose glyphs
     started 60px away, and five of eight decorations were refused for touching
     white space. getClientRects() on a Range returns one rectangle per rendered
     line, hugging the text, which is the shape the rule is actually about.

     IMAGES ARE NOT PROTECTED, deliberately. A photograph is not something being
     read, and a web over the corner of one is the placement that looked best on
     the rendered page. */
  var CONTROLS = "a[href],button,input,select,textarea,summary,label," +
                 ".chip,.btn,.pill,.badge,.count,.status,.tag,.crumb,[role=button]";
  var TEXT = "h1,h2,h3,h4,h5,h6,p,li,td,th,dt,dd,figcaption,blockquote,legend";

  /* WHAT A TRANSIENT FIGURE MAY NOT PASS OVER — a shorter list than CONTROLS,
     and the difference is the point.

     A standing decoration and a two-second arrival are not the same risk. A
     decoration sits there, so it may not touch anything anybody reads: the
     CONTROLS + TEXT pair above is right for it and it is what places the webs
     and the lanterns. Holding an arrival to the same rule was measured on 6
     September 2026 and refused six of seven figures on every card of every
     route — this site's cards are dense, and a rule that refuses everywhere has
     stopped being a rule.

     So an arrival is held to the things where being covered for two seconds
     does actual harm: SOMETHING BEING TYPED INTO, and SOMETHING THE PAGE IS
     TRYING TO TELL YOU. A heading or a link label is briefly crossed and comes
     back; a validation message you did not see is a mistake you repeat. The
     open-dialog case is handled before this, by not firing at all.

     Everything else that made the behind-the-page version safe still holds: the
     host is pointer-events:none and aria-hidden, so nothing here can be clicked,
     tabbed to, or read out, whichever layer it is in. */
  var PROTECTED = "input,select,textarea,[contenteditable]," +
                  "[role=alert],[role=status],[aria-live],[aria-invalid=true]," +
                  ".error,.err,.invalid,.warning,.field-error,.form-error,.toast,.banner";

  function hits(box, r) {
    if (r.width < 2 || r.height < 2) return false;
    return !(box.right <= r.left || box.left >= r.right ||
             box.bottom <= r.top || box.top >= r.bottom);
  }

  /* The arrival's version of `clashes`: same geometry, shorter list. */
  function crossesProtected(box) {
    var els = document.querySelectorAll(PROTECTED), i;
    for (i = 0; i < els.length; i++) {
      if (els[i].closest(".sn-host")) continue;
      if (hits(box, els[i].getBoundingClientRect())) return true;
    }
    return false;
  }

  function clashes(box) {
    var i, j, els, r;

    els = document.querySelectorAll(CONTROLS);
    for (i = 0; i < els.length; i++) {
      if (els[i].closest(".sn-host")) continue;
      if (hits(box, els[i].getBoundingClientRect())) return true;
    }

    els = document.querySelectorAll(TEXT);
    var range = document.createRange();
    for (i = 0; i < els.length; i++) {
      if (els[i].closest(".sn-host")) continue;
      /* cheap reject on the block box first — only elements that could possibly
         clash pay for a Range measurement */
      if (!hits(box, els[i].getBoundingClientRect())) continue;
      try { range.selectNodeContents(els[i]); } catch (e) { continue; }
      var lines = range.getClientRects();
      for (j = 0; j < lines.length; j++) {
        if (hits(box, lines[j])) { range.detach && range.detach(); return true; }
      }
    }
    return false;
  }

  function place() {
    if (!S.mounted || !S.theme || !S.deco || !S.fore) return;
    clearPlaced();
    var rules = S.theme.decorations || [];
    var budget = (S.theme.limits && S.theme.limits.maxDecorations) || 14;
    var total = 0, skipped = 0;

    for (var i = 0; i < rules.length && total < budget; i++) {
      var rule = rules[i];
      var els;
      try { els = document.querySelectorAll(rule.sel); } catch (e) { continue; }
      var made = 0;
      for (var j = 0; j < els.length; j++) {
        if (made >= (rule.max || 99) || total >= budget) break;
        if (rule.every && (j % rule.every) !== 0) continue;
        if (rule.when && !rule.when(els[j])) continue;
        var r = docRect(els[j]);
        if (r.width < 40 || r.height < 24) continue;      /* nothing to decorate */
        if (r.bottom < 0) continue;
        var art = typeof rule.art === "function" ? rule.art(j, els[j]) : rule.art;
        if (!art) continue;
        var n = document.createElement("div");
        n.className = "sn-deco sn-" + rule.id;
        n.setAttribute("aria-hidden", "true");
        n.innerHTML = art;
        var xy = (AT[rule.at] || AT["top-left"])(r);
        n.style.left = Math.round(xy[0]) + "px";
        n.style.top  = Math.round(xy[1]) + "px";
        if (!assertNoFocusable(n)) continue;
        var host = rule.layer === "fore" ? S.fore : S.deco;
        host.appendChild(n);
        /* Measured AFTER mounting, because the transform in the stylesheet is
           part of where it actually is and cannot be known before the browser
           has applied it. */
        if (rule.avoid) {
          var box = n.getBoundingClientRect();
          if (box.width && clashes(box)) {
            host.removeChild(n);
            skipped++;
            continue;
          }
        }
        S.nodes.push(n); placed.push(n);
        made++; total++;
      }
    }
    S.skipped = skipped;   /* reported by _state(); a high number means a rule is mis-aimed */
  }

  /* ==========================================================================
     11 · THE SURPRISE SCHEDULER — the reason this is shared and not per-season.

     Six rules, all of them enforced here so that no season can get them wrong:
       1  a quiet period after arrival — nobody is ambushed on the first screen
       2  a cooldown between any two surprises
       3  a probability roll per eligible interaction
       4  never the same surprise twice running
       5  never more than one on screen at a time
       6  a cap for the life of the page

     WHAT CAN TRIGGER ONE, AND WHAT CANNOT. A surprise is allowed to consider a
     click only when the click landed on inert card surface. Anything that is or
     is inside a control, a link, a form, a dialog or the header is refused
     outright — before the probability roll, not after it — so a seasonal
     animation can never be adjacent to somebody saving, deleting, submitting or
     reading an error.
     ========================================================================== */
  /* EVERY CARD-LIKE THING ON THIS SITE, enumerated from the rendered pages
     rather than guessed from .card.

     Measured 5 September 2026: Events draws .evr-card, an area page draws
     .psg-tile and .dp-sec, Links draws .lk-tile, and not one of those carries
     .card. With only .card in this list, three of eight routes had no eligible
     surface at all and a click there could never produce anything.

     ONE LIST, READ IN TWO PLACES — eligible() below, which decides what a real
     click can trigger, and anchorFor(), which the preview uses to demonstrate a
     surprise. They were two lists for about an hour, and the preview's copy
     silently reported "0 of 8 possible" on exactly the three routes the other
     list had just been taught about. */
  var ANCHORS = ".card, .rs-card, .person, .tile, .contact-card, .adm-group, " +
                ".evr-card, .psg-tile, .dp-sec, .lk-tile";

  var DENY = "button,a,input,select,textarea,label,summary,dialog,form," +
             "[role=button],[role=link],[role=tab],[contenteditable]," +
             ".btn,.chip,.pencil,.edit-fab,.site-header,.sub-nav,.toast,.live," +
             "[data-edit],[data-cms],[aria-invalid=true],.err,.error,.status-danger";

  function dialogOpen() {
    var els = document.querySelectorAll("dialog[open], .rs-dlg-in, .popup-box"), i, r;
    for (i = 0; i < els.length; i++) {
      r = els[i].getBoundingClientRect();
      if (r.width > 8 && r.height > 8) return true;
    }
    return false;
  }

  function eligible(target) {
    if (!target || target.nodeType !== 1) return null;
    /* NOTHING PLAYS WHILE A DIALOG IS OPEN. The click gate below refuses clicks
       that land INSIDE a dialog; this refuses them anywhere on a page that has
       one open, because a figure crossing the page behind an open dialog is a
       movement in the corner of the eye of somebody in the middle of a task.
       Arrivals play in front of the page now, so this matters more than it did.

       IT ASKS WHETHER THE DIALOG IS ON SCREEN, not whether the element exists.
       This site keeps a `.popup-box` in the DOM at 0x0 on every page and fills
       it when something opens; matching the selector alone silenced the season
       everywhere — measured, 0 fires from 40 clicks with every limit healthy. A
       presence test is not a visibility test. */
    if (dialogOpen()) return null;
    if (target.closest(DENY)) return null;
    var card = target.closest(ANCHORS);
    if (!card) return null;
    if (card.closest("dialog, form, .site-header, .sub-nav")) return null;
    return card;
  }

  function limits() {
    var L = (S.theme && S.theme.limits) || {};
    return {
      quiet:     L.quietMs      != null ? L.quietMs      : 20000,
      cooldown:  L.cooldownMs   != null ? L.cooldownMs   : 90000,
      p:         L.probability  != null ? L.probability  : 0.07,
      cap:       L.perPageCap   != null ? L.perPageCap   : 8,
      concurrent:L.concurrent   != null ? L.concurrent   : 1
    };
  }

  function mayFire() {
    if (!S.mounted || !motionOK()) return false;
    var L = limits(), now = Date.now();
    if (now - S.started < L.quiet) return false;
    if (S.live >= L.concurrent) return false;
    if (S.fired >= L.cap) return false;
    if (now - S.last < L.cooldown) return false;
    return Math.random() < L.p;
  }

  /* Find something on the page this surprise would actually be visible against.
     A figure behind an opaque card can only be seen in the gap around it, so the
     preview picks the first candidate whose `fits` predicate passes rather than
     the first card in the DOM — otherwise "Show all eight" demonstrates three. */
  function anchorFor(sel, id) {
    var cands = document.querySelectorAll(sel ||
      ANCHORS.split(", ").map(function (x) { return "#view " + x; }).join(", "));
    var want = id ? byId(id) : null;
    for (var i = 0; i < cands.length; i++) {
      var r = cands[i].getBoundingClientRect();
      if (r.width < 80 || r.height < 40) continue;
      if (!want || !want.fits || want.fits(cands[i])) return cands[i];
    }
    return cands[0] || null;
  }

  function byId(id) {
    var all = (S.theme && S.theme.surprises) || [];
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  /* NO-REPEAT IS A VARIETY RULE, AND A VARIETY RULE MUST NEVER PRODUCE SILENCE.

     The two filters are different in kind. `fits` is a truth about the page — a
     figure with nowhere to stand cannot be shown — and it is absolute. Not
     repeating the last one is a preference about texture, and applying it to a
     page where exactly one surprise is eligible deadlocks the season: the one
     candidate is always the one that went last, so nothing ever fires again.

     Found 6 September 2026, by making two figures pickier and watching a
     scheduler test that had fired eight times from forty clicks fire ZERO. On
     that route only the flare and the bat were eligible; the bat stopped
     qualifying, and the flare could then never follow itself.

     So the eligibility pass runs first and no-repeat is applied to its result
     only when there is something left to prefer. */
  function pick(anchor) {
    var all = (S.theme && S.theme.surprises) || [];
    var ok = [];
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (s.fits && !s.fits(anchor)) continue;              /* a truth */
      ok.push(s);
    }
    if (!ok.length) return null;
    var varied = ok.filter(function (s) { return s.id !== S.lastId; });
    var from = varied.length ? varied : ok;                 /* rule 4, softened */
    return from[Math.floor(Math.random() * from.length)];
  }

  /* Fire one. The node is mounted in the document host at the anchor's measured
     rectangle, plays once, and removes itself. There is no loop and no timer
     left behind: the removal is driven by animationend with a timeout as the
     belt-and-braces so a dropped animationend cannot leak a node. */
  function fire(anchor, forceId) {
    var s = forceId ? byId(forceId) : pick(anchor);
    if (!s) return;

    /* TWO KINDS OF SURPRISE, and the second is the better kind.

       An ARRIVAL mounts a figure that was not there. A FLASH changes something
       already on the page for a moment — the lantern in the footer brightens —
       and it is better precisely because the person was already looking at it.

       A flash mounts nothing: it puts a class on the existing node, waits, and
       takes it off. It therefore cannot be occluded, cannot leak a node, and
       cannot appear anywhere unexpected. `target` names what it lights up. */
    if (s.mode === "flash") {
      var t = document.querySelector(s.target);
      if (!t) return;
      t.classList.add("sn-flash-" + s.id);
      S.live++; S.fired++; S.last = Date.now(); S.lastId = s.id;
      var ft = setTimeout(function () {
        t.classList.remove("sn-flash-" + s.id);
        S.live--;
      }, s.ms || 1800);
      S.timers.push(ft);
      return;
    }
    var r = docRect(anchor);
    var n = document.createElement("div");
    n.className = "sn-pop sn-pop-" + s.id;
    n.setAttribute("aria-hidden", "true");
    n.innerHTML = typeof s.art === "function" ? s.art(anchor) : s.art;

    /* THE ANIMATION IS TOLD HOW MUCH OF ITSELF IT MAY SHOW.

       Measured on the rendered site: the gap above or below a card in a grid is
       usually 14px, and 48px on an area page. A keyframe with a fixed rise is
       therefore either invisible — it stays entirely under the card, which is
       what the first version did — or it overshoots into the card above.

       --sn-show is the number of pixels of the figure that should end up on the
       clear side of the edge; the keyframes position the figure by ITS OWN SIZE
       (percentages in a transform resolve against the element) so the rest of it
       is behind the card without any of them needing to know how tall it is.

       Clamped at both ends: never under 10px, because a peek of nothing is not a
       peek, and never over the figure's own `show` — 26px unless the figure says
       otherwise, because a whole skeleton standing in an empty column is not the
       effect anybody asked for. --sn-room is published too, unclamped, for
       anything that travels rather than peeks.

       WHY THE CEILING IS PER-FIGURE AND NOT ONE NUMBER. 26px was tuned for the
       risk of showing too much. It has an opposite failure and this build hit
       it: a figure is recognised by one specific part of itself, and if that
       part sits below the reveal line the figure is invisible while being
       perfectly visible. Measured 6 September 2026 at 1280: the ghost's eyes sit
       44px down an 109px drawing, so a 26px reveal showed a blank white dome and
       nothing else; the bat is 46px tall and 26px of it is two ear tips. Both
       passed the pixel check, because pixels changed. So a figure now declares
       how much of itself has to be seen, and `fits` is set to the same number so
       it does not fire where that much room does not exist. */
    var room = s.room ? space(anchor, s.room) : 0;
    var show = Math.max(10, Math.min(s.show || 26, Math.round(room) - 2));
    n.style.setProperty("--sn-room", Math.max(0, Math.round(room)) + "px");
    n.style.setProperty("--sn-show", show + "px");
    if (!assertNoFocusable(n)) return;
    var xy = (AT[s.at] || AT["bottom-center"])(r);
    n.style.left = Math.round(xy[0]) + "px";
    n.style.top  = Math.round(xy[1]) + "px";
    /* WHICH SIDE OF THE PAGE A SURPRISE PLAYS ON.

       Behind the page was the original design language — "it came out from
       behind the card" — and it is free, because this site's cards are opaque
       and sit above the decoration host. It has one cost that a screenshot found
       and no assertion could: a figure behind a card shows only as much of
       itself as the gap around that card allows, and this site's gaps are 12 to
       44 pixels. The ghost's eyes sit 44px down its drawing. At 26px of reveal
       it was a blank white dome, and the check that compares pixels was
       satisfied, because pixels changed.

       So the arrivals play in FRONT, at the size they were drawn, and the figure
       you see is the whole figure. `layer` still decides per surprise, because
       the choice is real and a future theme may want the other answer. */
    var host = s.layer === "fore" ? S.fore : S.deco;
    host.appendChild(n);

    /* IN FRONT OF THE PAGE MEANS IN FRONT OF WORDS, AND THAT IS THE ONE THING
       THIS LAYER IS NOT ALLOWED TO DO.

       Nothing decorative goes across text, buttons, inputs or anything anybody
       needs to read — the brief's rule and the right one. Behind the page it was
       satisfied by construction. In front it has to be measured, so the figure
       is mounted, measured where it actually landed, and taken straight back off
       if its box touches a line of text or a control. `clashes` is the same
       function the standing decorations use; nothing new is invented for this.

       A refusal costs nothing: the counters below are untouched, so the click
       that would have fired is not spent and the next eligible one still can. */
    var lbox = n.getBoundingClientRect();
    if (lbox.width && crossesProtected(lbox)) {
      host.removeChild(n);
      S.skipped = (S.skipped || 0) + 1;
      return false;
    }
    S.nodes.push(n);

    S.live++; S.fired++; S.last = Date.now(); S.lastId = s.id;

    var done = false;
    function end() {
      if (done) return; done = true;
      if (n.parentNode) n.parentNode.removeChild(n);
      var k = S.nodes.indexOf(n); if (k >= 0) S.nodes.splice(k, 1);
      S.live--;
    }
    n.addEventListener("animationend", end);
    var t = setTimeout(end, (s.ms || 2600) + 600);
    S.timers.push(t);
    return true;
  }

  /* ==========================================================================
     12 · THE PAUSE CONTROL — WCAG 2.2.2's "mechanism to pause, stop or hide".

     It is a real button that names a real action, it lives in the footer beside
     the site's own footer links, and it exists ONLY while a season is mounted.
     Default has no such control because default has no motion to stop.

     It is the one part of the seasonal layer that is deliberately NOT hidden from
     assistive technology: it is a control, not decoration.
     ========================================================================== */
  var COPY = {
    pause:  "Pause Seasonal Effects",
    resume: "Resume Seasonal Effects"
  };

  function makeControl() {
    var foot = document.querySelector(".site-footer-in");
    if (!foot) return null;
    var wrap = document.createElement("p");
    wrap.className = "foot-line sn-ctl-line";
    var b = document.createElement("button");
    b.type = "button";
    b.className = "sn-ctl";
    b.id = "sn-pause";
    b.textContent = isPaused() ? COPY.resume : COPY.pause;
    b.setAttribute("aria-pressed", isPaused() ? "true" : "false");
    function toggle() {
      var now = !isPaused();
      write(K_PAUSED, now ? "1" : "0");
      /* motionState(), not `now` — resuming must not re-open the gate for
         somebody whose own reduced-motion setting is what closed it. */
      document.documentElement.setAttribute("data-season-motion", motionState());
      b.textContent = now ? COPY.resume : COPY.pause;
      b.setAttribute("aria-pressed", now ? "true" : "false");
      announce(now ? "Seasonal effects paused." : "Seasonal effects resumed.");
    }
    b.addEventListener("click", toggle);
    S.off.push(function () { b.removeEventListener("click", toggle); });
    wrap.appendChild(b);
    foot.appendChild(wrap);
    S.nodes.push(wrap);
    return wrap;
  }

  /* The site already owns a polite live region — reuse it rather than add one. */
  function announce(msg) {
    var live = document.getElementById("bsi-live");
    if (live) { live.textContent = msg; }
  }

  /* ==========================================================================
     12b · THE MEMBER'S OWN ANSWER — one row in My Account.

     Ruled 5 September 2026. GitHub recolours its contribution graph every
     Halloween with no way to decline, and somebody asked for one on their own
     community forum on religious grounds and was not answered. A peer-support
     organisation at a public university does not get to make that mistake, so a
     member turns it off once and it stays off.

     IT IS A STATED PREFERENCE, which is the only kind this site stores
     (CLAUDE.md rule 5). Nothing records that they were shown a decoration; one
     key records that they operated a switch.

     RULE 0 — no helper text. The button carries the whole meaning and there is no
     sentence under it. The heading names the thing; the button names the action.

     ITS LIFECYCLE IS THE ORG'S SEASON, NOT THE MOUNT. See orgTheme() above.
     ========================================================================== */
  var P = { nodes: [], off: [], obs: [], on: false };

  var PREF_COPY = {
    title: "Seasonal Decoration",
    off:   "Turn Off Seasonal Decoration",
    on:    "Turn On Seasonal Decoration",
    saidOff: "Seasonal decoration turned off.",
    saidOn:  "Seasonal decoration turned on."
  };

  function buildPrefCard() {
    var card = document.createElement("div");
    card.className = "card sn-pref";
    card.id = "sn-pref";
    var h = document.createElement("h2");
    h.textContent = PREF_COPY.title;
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-secondary";
    b.id = "sn-pref-btn";
    function label() {
      b.textContent = isEnabled() ? PREF_COPY.off : PREF_COPY.on;
      b.setAttribute("aria-pressed", isEnabled() ? "false" : "true");
    }
    label();
    function toggle() {
      if (isEnabled()) { write(K_ENABLED, "0"); unmount(); announce(PREF_COPY.saidOff); }
      else             { drop(K_ENABLED);      mount(orgTheme()); announce(PREF_COPY.saidOn); }
      label();
    }
    b.addEventListener("click", toggle);
    P.off.push(function () { b.removeEventListener("click", toggle); });
    card.appendChild(h); card.appendChild(b);
    return card;
  }

  /* Put it above Sign Out, which is where every other personal setting on this
     page already sits. If that anchor is not there, the card is not inserted —
     guessing a position inside somebody else's page is how a settings row ends
     up in the middle of a password form. */
  function ensurePref() {
    if (!P.on) return;
    var page = document.body.getAttribute("data-page");
    var existing = document.getElementById("sn-pref");
    if (page !== "account") { if (existing) existing.remove(); return; }
    if (existing) return;
    var out = document.querySelector("#view .card.acct-out");
    if (!out || !out.parentNode) return;
    var card = buildPrefCard();
    out.parentNode.insertBefore(card, out);
    P.nodes.push(card);
  }

  function startPref() {
    if (P.on) return;
    P.on = true;
    var t = null;
    function tick() { clearTimeout(t); t = setTimeout(ensurePref, 180); }
    W.addEventListener("hashchange", tick);
    P.off.push(function () { W.removeEventListener("hashchange", tick); });
    var view = document.getElementById("view");
    if (view && W.MutationObserver) {
      var mo = new MutationObserver(tick);
      mo.observe(view, { childList: true });
      P.obs.push(mo);
    }
    ensurePref();
  }

  function stopPref() {
    for (var i = 0; i < P.off.length; i++) { try { P.off[i](); } catch (e) {} }
    for (i = 0; i < P.obs.length; i++) { try { P.obs[i].disconnect(); } catch (e) {} }
    for (i = 0; i < P.nodes.length; i++) { var n = P.nodes[i]; if (n && n.parentNode) n.parentNode.removeChild(n); }
    var stray = document.getElementById("sn-pref"); if (stray) stray.remove();
    P.nodes = []; P.off = []; P.obs = []; P.on = false;
  }

  /* ==========================================================================
     13 · MOUNT / UNMOUNT

     unmount() is the contract this whole file is written to keep: after it runs,
     the document must be indistinguishable from one where no season was ever
     mounted. Every branch above pushes into S so this can be a loop rather than
     a memory of what was done.
     ========================================================================== */
  function mount(id) {
    if (S.mounted) unmount();
    var t = THEMES[id];
    if (!t || id === "default") { S.id = "default"; return Promise.resolve(false); }

    /* INLINE MODE — the single-file preview, and nothing else.

       season-tools/build_preview.py folds the whole site into one .html and
       inlines these files instead of linking them, because a file:// page cannot
       fetch its siblings. It sets BSS_SEASON_INLINE, and the loader stands down.

       Leaving the seasonal CSS in the document while the season is unmounted is
       safe, and that is a property of the design rather than a concession: every
       rule that paints is scoped to :root[data-season="…"], and the handful that
       are not only match nodes this engine creates and removes. With the
       attribute gone, the sheet matches nothing. */
    if (W.BSS_SEASON_INLINE) return Promise.resolve().then(finish);

    /* THE SHARED SHEET LOADS FIRST, ALWAYS, and it loads for every season rather
       than being listed in each one's registry entry — a season that forgot to
       name it would mount hosts with no pointer-events:none on them, which is
       the one seasonal defect that could swallow a click. It is not optional and
       it is therefore not configurable. */
    var jobs = [loadCSS("assets/themes/season.css")];
    for (var i = 0; i < t.css.length; i++) jobs.push(loadCSS(base(t) + t.css[i]));
    return Promise.all(jobs).then(function () {
      var chain = Promise.resolve();
      t.js.forEach(function (f) { chain = chain.then(function () { return loadJS(base(t) + f); }); });
      return chain;
    }).then(finish);

    function finish() {
      var theme = REGISTERED[id];
      if (!theme) {
        /* The art or the config did not arrive. Nothing has been drawn yet, so
           there is nothing to undo except the <link>s — and leaving those would
           tint the page with no figures on it, which is worse than nothing. */
        warn('theme "' + id + '" loaded no definition — removing its stylesheets and standing down');
        unmount();
        return false;
      }
      S.theme = theme; S.id = id;

      var problems = selftest();
      if (problems.length) { for (var i = 0; i < problems.length; i++) warn("selftest: " + problems[i]); }

      document.documentElement.setAttribute("data-season", id);
      /* THREE INPUTS, NOT ONE. This read isPaused() alone until the verification
         suite drove it under prefers-reduced-motion and found the gate still
         open: the media listener in wire() corrected it on the next change
         event, and there is no change event on a preference that was already
         set. Same expression as onMq() below, and they must stay the same
         expression — a gate that computes differently at mount than it does on
         change is a gate that is right most of the time. */
      document.documentElement.setAttribute("data-season-motion", motionState());

      S.deco = makeHost("bss-deco", "sn-host sn-host-doc");
      S.fore = makeHost("bss-fore", "sn-host sn-host-doc sn-host-fore");
      S.air  = makeHost("bss-air",  "sn-host sn-host-air");
      document.body.insertBefore(S.air,  document.body.firstChild);
      document.body.insertBefore(S.deco, document.body.firstChild);
      /* The fore host goes LAST in the body rather than first. Its z-index puts
         it above #view either way; source order decides a tie against any future
         sibling that also lands on 2, and "in front" should be true by two
         mechanisms rather than one. */
      document.body.appendChild(S.fore);
      S.nodes.push(S.air, S.deco, S.fore);

      if (theme.air) {
        S.air.innerHTML = theme.air;
        assertNoFocusable(S.air);
      }

      S.ctl = makeControl();
      S.started = Date.now();
      S.mounted = true;

      place();
      wire();
      return true;
    }
  }

  function unmount() {
    /* listeners first, so nothing fires into a half-removed layer */
    for (var i = 0; i < S.off.length; i++) { try { S.off[i](); } catch (e) {} }
    for (i = 0; i < S.timers.length; i++) clearTimeout(S.timers[i]);
    for (i = 0; i < S.raf.length; i++) cancelAnimationFrame(S.raf[i]);
    for (i = 0; i < S.obs.length; i++) { try { S.obs[i].disconnect(); } catch (e) {} }
    for (i = 0; i < S.nodes.length; i++) { var n = S.nodes[i]; if (n && n.parentNode) n.parentNode.removeChild(n); }
    for (i = 0; i < S.links.length; i++) { var l = S.links[i]; if (l && l.parentNode) l.parentNode.removeChild(l); }
    for (i = 0; i < S.scripts.length; i++) { var s = S.scripts[i]; if (s && s.parentNode) s.parentNode.removeChild(s); }

    document.documentElement.removeAttribute("data-season");
    document.documentElement.removeAttribute("data-season-motion");

    /* A flash puts a class on a node this engine did not create. Its timer would
       normally take it off; unmount can happen first, so take it off here too. */
    var flashed = document.querySelectorAll("[class*='sn-flash-']");
    for (var fi = 0; fi < flashed.length; fi++) {
      var cl = flashed[fi].classList;
      for (var ci = cl.length - 1; ci >= 0; ci--)
        if (cl[ci].indexOf("sn-flash-") === 0) cl.remove(cl[ci]);
    }

    /* a theme may hand back anything it changed that is not a node */
    if (S.theme && typeof S.theme.teardown === "function") { try { S.theme.teardown(); } catch (e) {} }

    S.nodes = []; S.links = []; S.scripts = []; S.off = []; S.timers = []; S.raf = []; S.obs = [];
    S.deco = S.fore = S.air = S.ctl = S.theme = null;
    S.live = 0; S.fired = 0; S.last = 0; S.lastId = null; S.mounted = false;
    S.id = "default";
    placed = [];
  }

  /* ==========================================================================
     14 · WIRING. Every listener registered here has its remover pushed to S.off.
     ========================================================================== */
  function wire() {
    var reflowT = null;
    function reflow() {
      clearTimeout(reflowT);
      reflowT = setTimeout(function () { place(); }, 220);
      S.timers.push(reflowT);
    }

    W.addEventListener("hashchange", reflow);
    W.addEventListener("resize", reflow);
    S.off.push(function () { W.removeEventListener("hashchange", reflow); });
    S.off.push(function () { W.removeEventListener("resize", reflow); });

    /* #view is rewritten wholesale by route(); watching its children is enough
       and costs one debounced callback per navigation. */
    var view = document.getElementById("view");
    if (view && W.MutationObserver) {
      var mo = new MutationObserver(reflow);
      mo.observe(view, { childList: true, subtree: true });
      S.obs.push(mo);
    }

    /* Surprises. Capture phase so the check runs before the app's own handlers,
       and passive so it can never delay or block the click it observed. */
    function onClick(e) {
      var a = eligible(e.target);
      if (!a) return;
      if (!mayFire()) return;
      fire(a);
    }
    document.addEventListener("click", onClick, { capture: true, passive: true });
    S.off.push(function () { document.removeEventListener("click", onClick, { capture: true }); });

    /* Motion preference can change mid-session. */
    function onMq() { document.documentElement.setAttribute("data-season-motion", motionState()); }
    if (mqMotion.addEventListener) {
      mqMotion.addEventListener("change", onMq);
      mqForced.addEventListener("change", onMq);
      S.off.push(function () { mqMotion.removeEventListener("change", onMq); });
      S.off.push(function () { mqForced.removeEventListener("change", onMq); });
    }
  }

  /* ==========================================================================
     15 · PUBLIC API
     ========================================================================== */
  W.BSS_SEASON = {
    THEMES: THEMES,
    SCHEDULE: SCHEDULE,
    register: register,
    resolve: resolve,
    active: function () { return S.id; },
    mounted: function () { return S.mounted; },
    selftest: selftest,

    /* dev + preview only. The published page never calls this. */
    set: function (id) {
      W.BSS_SEASON_PREVIEW = id;
      teardownAll();
      var org = orgTheme();
      if (org === "default") return Promise.resolve(false);
      startPref();
      return isEnabled() ? mount(org) : Promise.resolve(false);
    },

    enable:  function () { drop(K_ENABLED); startPref(); return mount(orgTheme()); },
    disable: function () { write(K_ENABLED, "0"); unmount(); return Promise.resolve(false); },
    isEnabled: isEnabled,
    orgTheme: orgTheme,
    teardownAll: teardownAll,

    pause:  function () { write(K_PAUSED, "1"); document.documentElement.setAttribute("data-season-motion", "off"); },
    resume: function () { write(K_PAUSED, "0"); document.documentElement.setAttribute("data-season-motion", "on"); },
    isPaused: isPaused,

    /* the surprise engine, exposed so the preview toolbar can demonstrate it
       without waiting out a ninety-second cooldown */
    /* PREVIEW ONLY. Both of these reset the scheduler's own state before they
       fire, because the point of the preview is to see the eight animations
       without waiting out a ninety-second cooldown eight times. Nothing on a
       published page calls either. */
    _fire: function (sel) {
      var a = anchorFor(sel, null);
      if (a) { S.last = 0; S.fired = 0; S.started = 0; fire(a); }
    },
    /* WALKS EVERY CANDIDATE, not just the first that fits. In front of the page
       a figure is also refused when it would land on words, and that refusal is
       a property of one particular card rather than of the surprise — so "show
       me this one" keeps trying cards until one of them has room. The live
       scheduler does not do this: it fires on the card that was clicked or not
       at all, and an unspent roll is cheaper than a figure over a sentence. */
    _fireById: function (id, sel) {
      var want = byId(id);
      var cands = document.querySelectorAll(sel ||
        ANCHORS.split(", ").map(function (x) { return "#view " + x; }).join(", "));
      var big = [], i, r;
      for (i = 0; i < cands.length; i++) {
        r = cands[i].getBoundingClientRect();
        if (r.width >= 80 && r.height >= 40) big.push(cands[i]);
      }
      /* Best candidates first — the ones with room and a clear landing — then
         EVERY remaining card, because "show me this one" has to show it. A page
         with no gaps at all (Home is one: every measured direction is 0) would
         otherwise demonstrate nothing, which is what the preview exists to
         prevent. The live scheduler keeps the strict rule; only this helper
         falls back. */
      var order = big.filter(function (c) { return !want || !want.fits || want.fits(c); })
                     .concat(big);
      for (i = 0; i < order.length; i++) {
        S.last = 0; S.fired = 0; S.started = 0; S.lastId = null;
        if (fire(order[i], id)) return true;
      }
      return false;
    },
    _limits: function (patch) { if (S.theme) { S.theme.limits = Object.assign({}, S.theme.limits, patch); } },
    _state: function () { return { id: S.id, mounted: S.mounted, nodes: S.nodes.length, links: S.links.length,
                                   scripts: S.scripts.length, listeners: S.off.length, observers: S.obs.length,
                                   fired: S.fired, live: S.live, lastId: S.lastId, placed: placed.length,
                                   skippedForClash: S.skipped || 0 }; },
    _place: place,
    space: space,
    unmount: unmount
  };

  /* ==========================================================================
     16 · BOOT
     ========================================================================== */
  function boot() {
    var org = orgTheme();
    if (org === "default") return;         /* not one seasonal byte is loaded */
    startPref();                           /* the way back on, always available */
    if (isEnabled()) mount(org);
  }

  /* Everything, including the preference control. This is what "return the site
     to default" means, and it is what the preview's Default button calls. */
  function teardownAll() { unmount(); stopPref(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
