/* ============================================================================
   SHELL — header, primary nav, sub-nav, footer, watermark, skeleton slots and
   the Instagram observer. Badger Supports Intranet, REBUILD wave 1 (IMP. B).

   ==========================================================================
   HOW THE SIGNED-IN NAVIGATION FLASH IS KILLED. Read this before changing
   anything below; all three fixes are structural and one edit undoes them.
   ==========================================================================

   Three flashes survive on the live site today (02-FRONTEND-OLD.md §1):

   FLASH 1 — HELD AT THE NOTICE. config.js computes window.BSI_SHELL and
   returns "notice" for a person who has not agreed to the current privacy
   notice, and then LEAVES body.signin-only on. So the header, nav, sub-nav and
   edit button are absent until paintShell() runs — i.e. until app.js has
   downloaded and parsed, which on a slow connection is the whole download.
   THE FIX: there is no signed-out shell and a signed-in shell. There is ONE
   shell with three states — out · notice · in — and every one of them paints
   the same header at the same height on the first frame. "notice" is a first-
   class state here, not the absence of one. The three differ in WHICH NAV
   ITEMS ARE PRESENT, never in whether the chrome exists.

   FLASH 2 — THE STALE SHELL RECORD. config.js replays localStorage's bsi_shell
   ({v:1, admin, search}) as body.shell-admin, which un-hides the Admin link;
   route() then drops the class and re-hides it. A director who was demoted
   sees the Admin link once, on every load, until the server answers.
   THE FIX: A CACHED HINT MAY RESERVE SPACE. IT MAY NOT SHOW A LINK. An item
   whose permission is not yet known is rendered as an inert placeholder —
   visibility:hidden, aria-hidden, tabindex=-1, not in the tab order, not in
   the accessibility tree — occupying exactly the width the real link will
   occupy. When the authoritative tier lands, the placeholder either becomes
   the link (no reflow, nothing moved) or is removed (no reflow, nothing
   moved). Nobody is ever shown a control they may not have. The failure mode
   of a stale hint is now a little unused width for one paint, which is
   invisible, instead of a permission that was never granted.

   FLASH 3 — THE SIGN-IN WIDTH JUMP. Arriving at #/signin from inside the app
   toggles body.signin-only, which applies `body.signin-only #view{max-width:
   34rem; padding-top:6vh}` — so the whole column re-lays.
   THE FIX: the view container's width is not a property of the SESSION. #view
   is always the same box; a narrow page is narrow because ITS OWN CARD has a
   max-width, which arrives with the page's own markup in the same frame as the
   page. There is no body class here that changes layout, and adding one puts
   the flash back.

   The fourth thing, which is not a flash but is the same class of fault: THE
   FOOTER LIVES OUTSIDE THE VIEW CONTAINER and is rendered once, so it is in
   the same place on every page (WCAG 3.2.6 Consistent Help) and a route change
   cannot take it away for a frame.

   ==========================================================================
   HOW THE HEADER FITS. Read this before adding a nav item or a header action.
   ==========================================================================

   THE BAR IS 1072px WIDE AT EVERY DESKTOP WIDTH, not 1280 and not 1440:
   `.page` is `max-width: var(--maxw)` (1120px) with a 24px gutter each side, so
   1280 and 1440 have exactly the same room. Measured, a signed-in director's
   ten items came to 1222.2px of content plus 56px of gaps = 1278.2 in 1072 —
   over by 206 at the commonest desktop width, and over at every other width
   too. At 320 the wordmark and the search button alone left the nav a 23px
   window onto an 891px list. This was not a breakpoint miss; ten items never
   fitted anywhere.

   THE SYSTEM IS ONE MEASURED LADDER, NOT A SET OF WIDTHS. The header gives up
   decoration before words, and words before destinations, in this order, and
   each step is taken only if the one before it was not enough:

     [RUNG 0 IS GONE, 20 August 2026.] It used to hide the word "Search" and
        keep its icon. There is no longer a word to hide: he asked for the
        search button to be its icon at every width, so the ~70px this rung used
        to find is now permanently free and the ladder starts one rung lower.
        A rung that can never fire is not a safety margin, it is a lie about
        where the header's next 70px comes from.
     [THE ICON RUNG IS GONE, 5 October 2026 (AM11-11).] It used to take every nav
        icon off the row before anything else, and measured that day it fired at
        every width below 1110px — a director never saw a nav icon on a laptop or
        a phone. He asked for them back: the icon now stays beside its word at
        every width, in the row and in the menu.
     1  THE PROFILE PILL KEEPS ITS FACE AND GIVES UP THE FIRST NAME. Since
        8 October 2026 (HEADER-NAME) it goes first, because it is the one thing
        in the row he never asked for: the name beside the mark, the nav icons
        and the spacing between the links are each his. The first name stays
        the start of the pill's accessible name, as it always has on a phone.
     2  DESTINATIONS MOVE INTO ONE "MORE" MENU, lowest priority first, and
        NOTHING IS EVER HIDDEN WITHOUT A WAY TO REACH IT. The ruling this
        honours is intranet.css's own, written when the phone nav was a
        hidden-scrollbar strip: it "put Training, My account and Admin
        off-screen WITH NOTHING TO SAY THEY WERE THERE — the primary nav is the
        one row that must never hide a destination." A menu says they are
        there. A sideways scroller does not, which is what the row was doing.
        THE WORDMARK GIVES UP ITS WORDS IN ITS TURN AMONG THEM, after Links and
        People and before Resources (NAME_RANK, beside fit()). Until 8 October
        2026 the words went first, at every desktop width a director had: "Okay
        the Badger Supports title here disapepared". The name is still in the
        document title, the footer and the page, and the mark still links home.
     3  WHAT WENT FOR THE NAME COMES BACK WHEN THE NAME GOES ANYWAY: Links and
        People return to the row while they fit, then the first name.

   WHY NOT WRAP TO TWO ROWS, which is what the old nav did below 700px: the
   header's height would then depend on how many items a person may see, so
   signed out (no items), a member (seven) and a director (eight) would paint
   three different heights — the exact thing the three states above exist to
   prevent. The height is 67px in every state at every width and the More
   button is a nav-link-shaped control, so it cannot change it.

   THE COLLAPSE ORDER is declared on NAV as `rank` and read lowest-first:
   Links · People · [the wordmark's words] · Resources · Admin · Events · Training · Home.
   (Account led this list until 20 August 2026, when it left the row for the
   profile pill in the actions slot. Seven items collapse now, not eight.)
   Two rules override it, both stated rather than tuned:
     · THE PAGE YOU ARE ON NEVER COLLAPSES.
     · AN ITEM SHOWING A COUNT COLLAPSES ONLY AFTER EVERY ITEM THAT IS NOT.
       What is waiting for you is not put behind a control you have to open.
   Home is ranked below a count on purpose: the wordmark is also a link home,
   so Home is the one item in the row with a second door.

   THE "MORE" BUTTON CARRIES NO COUNT BADGE, and that is a rule rather than an
   omission. A badge on it could only be the number of items inside — a count
   of what EXISTS, which the badge contract forbids — or the sum of two
   different waits ("3 still to do" plus "2 posted since you last looked")
   rendered as one digit that means neither. Each item keeps its own badge and
   carries it into the menu.

   THE ADMIN PLACEHOLDER SURVIVES ALL OF THIS. An unknown permission is still
   an inert width-reserving span and never a link. If the ladder reaches the
   point where Admin's slot would be in the menu, the placeholder is DROPPED
   rather than moved: the menu is a popup of its own width, so there is nothing
   left to reserve, and a placeholder must never appear in a list of links.
   ============================================================================ */

/* global window, document, localStorage */
(function (root) {
  "use strict";

  var BSI = (root.BSI = root.BSI || {});
  function D() { return BSI.dom; }
  function C() { return BSI.components; }

  /* THE EDIT LAYER, REACHED FROM A SHARED SCRIPT (AD4OCT-2, 4 October 2026) — the same two functions
     pages/events.js has, for the same reason: this file cannot import from app.js, and the host
     publishes its edt/edf on BSI.host. Named `edt` and `edf` deliberately, because the copy index and
     the coverage gate find a key by the callee's NAME. Read at call time, so a string drawn after
     boot shows a director's saved wording; with no host (the standalone harness) the built-in
     words come back unchanged. A saved override comes back as the editor wrote it, innerHTML, and
     every sink here is textContent or an attribute — so its entities are decoded first ("&nbsp;",
     "&amp;"), the fix pages/events.js carries for the same reason. */
  var ENT_BOX = null;
  function asText(s) {
    s = String(s == null ? "" : s);
    if (s.indexOf("&") < 0) return s;
    ENT_BOX = ENT_BOX || document.createElement("textarea");
    ENT_BOX.innerHTML = s;
    return ENT_BOX.value;
  }
  function edt(key, text) {
    var t = BSI.host && BSI.host.text;
    return typeof t === "function" ? asText(t(key, text)) : text;
  }
  function edf(key, tpl, vars) {
    var f = BSI.host && BSI.host.fmt;
    if (typeof f === "function") return asText(f(key, tpl, vars));
    return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
      return (vars && vars[k] != null) ? String(vars[k]) : m;
    });
  }

  /* ==========================================================================
     THE FOUR STATES. out · signin · notice · in.

     "signin" WAS ADDED 12 August 2026 on his ruling, and it is the one state in
     which the chrome is not drawn: the sign-in card carries the big lockup, so
     the slim header strip above it printed the logo twice. The header, the
     primary nav, the sub-nav and the footer are all absent on that one screen.

     THAT IS NOT A RETURN OF `body.signin-only`, and the difference is the whole
     reason it is written here. The old class did two jobs — it hid a header this
     file now builds, and it applied `body.signin-only #view{max-width:34rem}`,
     which re-laid the whole column every time somebody arrived at #/signin from
     inside the app (FLASH 3, at the top of this file). THE VIEW'S WIDTH IS STILL
     NOT A PROPERTY OF THE SESSION and nothing here touches it: a narrow page is
     narrow because its own card has a max-width. What this state changes is
     WHETHER THE CHROME EXISTS, which is the question this file already answers
     for the other three, through the one door — setState().

     FLASH 1 IS NOT REOPENED BY IT EITHER. The flash was a member being held at
     the notice with no chrome until app.js had parsed. That case is "notice",
     which still paints the same header at the same height on the first frame.
     The sign-in screen has nothing to flash INTO: there is no signed-in shell
     underneath it, and create() below picks this state up synchronously from the
     address, so a cold load at #/signin never paints a header at all.
     ========================================================================== */
  var STATES = { out: 1, signin: 1, notice: 1, "in": 1 };

  /* Empty, "#", "#/" and "#/signin" are all the sign-in screen for a visitor
     with no session: routeGate() in app.js redirects every non-public address to
     it before anything is drawn. Read once, at create(), so the FIRST frame of a
     cold load is already right — app.js does not call setState() until it has
     read the session, and on a cold load that is behind the registry fetch. */
  function isSigninAddress(h) {
    var s = String(h || "");
    return s === "" || s === "#" || s === "#/" || /^#\/signin(?:[/?#]|$)/.test(s);
  }

  /* ==========================================================================
     NAV — one declaration, used for the primary nav and for the shell's
     "which page am I on" answer.
       key      matches the route family, for aria-current
       href     the address
       label    the word. Title Case, per tc().
       when     "always"  every state, including signed out
                "in"      signed in only (and at the notice: NO — see below)
                "admin"   directors only. Permission-gated; see FLASH 2.
       count    a function returning what is WAITING, for the count badge.
                A NUMBER, NEVER A WORD, and never a count of what exists.
       rank     the collapse order when the row is too narrow. LOWEST GOES
                FIRST. See the header block at the top of this file; the two
                overrides (the current page, and an item showing a count) are
                applied in weigh() rather than baked into these numbers.
       icon     drawn in the OVERFLOW MENU only. The row is words.

     AT THE NOTICE, the member-only items are absent rather than present-and-
     refused: the notice gate redirects every address to #/notice, so a nav
     full of links that all bounce is a nav that lies. The chrome is still
     there, at the same height, which is the part that was flashing.
     ========================================================================== */
  var NAV = [
    { key: "home", href: "#/home", label: "Home", when: "in", icon: "home", rank: 50 },
    { key: "links", href: "#/module/links", label: "Links", when: "in", icon: "link", rank: 20 },
    { key: "resources", href: "#/resources", label: "Resources", when: "in", icon: "book", rank: 40 },
    { key: "events", href: "#/events", label: "Events", when: "in", icon: "calendar", rank: 46 },
    { key: "people", href: "#/module/people", label: "People", when: "in", icon: "users", rank: 30 },
    /* "Training" IN THE ROW, "Training & Challenges" ON THE PAGE — his ruling of 3 October 2026,
       23:10. The 21:08 rename lengthened this one label by 13 characters, and the ladder below
       gives up every icon in the row before it gives up a word, so the longer label cost the row
       its icons. The page heading, the module title and every link keep the full name; the
       address is unchanged. */
    { key: "training", href: "#/module/training", label: "Training", when: "in", icon: "check", rank: 47 },
    /* ACCOUNT IS NOT IN THIS ROW ANY MORE, from 20 August 2026 on his instruction:
       "the navigation is missing the profile photo icon pill that is supposed to
       replace account." It is a header ACTION now — the pill with your picture on
       it, built by app.js's youPill() and handed over through setActions(). That is
       the right side of the line this list already draws: a nav item answers "where
       am I" and belongs to the organisation; your own account answers "who am I"
       and belongs to you. The pill still links to #/account and still marks itself
       aria-current there, so nothing became unreachable — it moved seats.
       The row is one item shorter as a result, which is where an Areas item would
       fit if he ever takes Option D. */
    { key: "admin", href: "#/admin", label: "Admin", when: "admin", icon: "shield", rank: 45 }
  ];

  /* The collapse weight. Highest stays in the row longest.
       + 1000  the page you are on — never collapses
       +  100  an item showing a count — collapses only after every item that
               is not showing one
     Nothing else adjusts it, so the order is readable off NAV. */
  function weigh(item, count, current) {
    return (item.rank || 0) + (count ? 100 : 0) + (item.key === current ? 1000 : 0);
  }

  /* The width a placeholder reserves, per item, so the reservation is honest.
     Measured from the rendered link the first time it is real, then remembered.
     A hint that has never been measured reserves the label's ch-width, which is
     within a few pixels and cannot be wrong in the direction that matters. */
  var HINT_KEY = "bsi_shell_hint";

  function readHint() {
    try { return JSON.parse(localStorage.getItem(HINT_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  function writeHint(hint) {
    try { localStorage.setItem(HINT_KEY, JSON.stringify(hint)); } catch (e) { /* private mode */ }
  }

  function create(opts) {
    var o = opts || {}, d = D(), c = C();
    var host = o.host || document.body;

    /* The state is read SYNCHRONOUSLY, from what config.js published before
       app.js was even fetched. Nothing here waits for a network answer to
       decide what to paint. */
    var state = o.state || root.BSI_SHELL || "out";
    if (!STATES[state]) state = "out";
    /* Only "out" is downgraded, and only by the address. "in" and "notice" come
       from this device's own record of a session and are never second-guessed
       here — a signed-in person who somehow asks for #/signin is redirected to
       Home by routeGate(), and painting no chrome on the way would be a flash. */
    if (state === "out" && isSigninAddress(o.hash !== undefined ? o.hash
        : (root.location && root.location.hash))) state = "signin";
    var tierKnown = !!o.tierKnown;          /* has the server answered yet? */
    var isAdmin = !!o.isAdmin;
    var hint = readHint();

    var navList = d.h("ul", { class: "site-nav-list" });

    /* THE OVERFLOW MENU. Built once, [hidden] whenever nothing is inside it, so
       a nav that fits carries no trace of it. A real <button aria-expanded
       aria-controls> and a real list of links: Escape closes it and puts focus
       back on the button, a click outside closes it, and every target is the
       house 44px.

       THE PANEL IS POSITION:FIXED AND A SIBLING OF THE HEADER, placed from the
       button's own rectangle when it opens. Both halves of that are about the
       two clips it has to get out of: `.site-nav-list` is overflow:hidden —
       that is the one question fit() asks — and `.site-header` is
       overflow-x:clip. Measured against a deliberately broken build: a panel
       parented in the row and positioned against the row is cut off at the
       row's edge on every narrow width; `position:fixed` escapes both clips on
       its own, and being outside the header as well means it survives a later
       rule that gives the row a positioned ancestor. The header is sticky to
       the top, so the placement cannot go stale on scroll, and fit() closes the
       panel on resize. */
    var moreId = "nav-more-menu";
    var moreList = d.h("ul", { class: "nav-menu-list" });
    var moreMenu = d.h("div", { class: "nav-menu", id: moreId, hidden: true }, moreList);
    var moreBtn = d.h("button", {
      type: "button", class: "site-nav-link nav-more", "data-nav-more": "",
      aria: { expanded: "false", controls: moreId, haspopup: "true" }
    },
      /* "More" — the conventional overflow label, Title Case, no terminal stop, and it
         carries an edit key like every other word in this row: a string a director cannot
         reach is a string that goes stale. */
      d.h("span", { class: "lbl", text: edt("chrome:nav:more", "More"),
        ref: function (el) { d.edit(el, "chrome:nav:more"); } }),
      /* i-arrow, turned a quarter turn by .nav-more-chev. There is no chevron
         in the sprite and inventing one would put a red dashed [data-missing]
         box in the header — d.icon() draws that on purpose. */
      d.icon("arrow", { class: "nav-more-chev" }));
    var moreItem = d.h("li", { class: "site-nav-item site-nav-more-item", hidden: true }, moreBtn);

    var nav = d.h("nav", { class: "site-nav", aria: { label: edt("ui:create:main", "Main") } }, navList);

    var wordmark = d.h("a", { class: "wordmark", href: "#/home" },
      o.markFile ? d.h("img", { class: "wordmark-mark", src: d.imgSrc(o.markFile), alt: "" }) : null,
      d.h("span", { class: "wordmark-txt", text: o.orgName || edt("ui:create:badger-supports", "Badger Supports") }));

    var headerActions = d.h("div", { class: "site-actions" });

    var header = d.h("header", { class: "site-header", data: { state: state } },
      d.h("div", { class: "site-header-in page" }, wordmark, nav, headerActions));

    /* SUB-NAV — always in the DOM, hidden by [hidden] when a route has none, so
       it never changes the header's height by appearing. The two scroll arrows
       are armed once and are not re-wired per route. */
    /* THE ROW SAYS WHAT IT IS, from 20 August 2026 on his ruling. The bar carries
       FOUR different lists depending on the page — the directorates on Home (the
       count is `registry.json`'s `/areas`, and this line said five while that
       list held six from 12 August until 16 September 2026, CONT-16), an
       area's own pages inside an area, a track's parts inside a track, and
       nothing at all in Admin and Training — in identical styling, with nothing
       on screen saying which one you were looking at. His words: the navigation
       "seems too confusing, and the sub-bar isn't really clear that it's a
       sub-bar."

       So the row now names itself. The label is the ROUTER'S to write, because
       only app.js knows which of the four lists it just handed over; the shell
       owns the element and hides it when no label was given, which is what an
       old caller passing one argument produces. Nothing breaks by not knowing
       about this. */
    var subLabel = d.h("span", { class: "sub-lab", hidden: true });
    var subInner = d.h("div", { class: "sub-inner" });
    var subPrev = c.button({ kind: "icon", icon: "arrow", ariaLabel: edt("ui:create:scroll-sections-left", "Scroll Sections Left"), class: "sub-arrow sub-prev", onClick: function () { scrollSub(-1); } });
    var subNext = c.button({ kind: "icon", icon: "arrow", ariaLabel: edt("ui:create:scroll-sections-right", "Scroll Sections Right"), class: "sub-arrow sub-next", onClick: function () { scrollSub(1); } });
    var subNav = d.h("nav", { class: "sub-nav", id: "sub-nav", hidden: true, aria: { label: edt("ui:create:sections", "Sections") } },
      d.h("div", { class: "sub-nav-in page" }, subLabel, subPrev, subInner, subNext));

    /* WF265-264: one connection-lost line for the whole shell. Shown only while
       the browser reports offline; nothing about either event is recorded. */
    var connLost = d.h("div", { class: "conn-lost", id: "conn-lost", hidden: true, role: "status" },
      d.h("span", { text: edt("chrome:conn-lost", "You are offline. Connect cannot save or load until your connection returns.") }));
    if (typeof root !== "undefined" && root && root.addEventListener) {
      var paintConn = function () { connLost.hidden = !(root.navigator && root.navigator.onLine === false); };
      root.addEventListener("offline", paintConn);
      root.addEventListener("online", paintConn);
      paintConn();
    }

    var view = o.view || d.h("main", { id: "view", class: "page", tabindex: "-1" });

    /* THE FOOTER IS OUTSIDE THE VIEW CONTAINER. It is built once and the router
       never touches it. Its four strings keep their existing chrome:* edit keys
       so a director's saved wording survives the rebuild. */
    var footer = buildFooter(o.footer || {});

    var live = c.ensureLive();

    var skipLink = d.edit(d.h("a", { class: "skip-link", href: "#view", text: edt("chrome:skip", "Skip To Content") }), "chrome:skip");

    var chrome = d.frag(
      /* THE ONE STRING ON EVERY PAGE THAT NOBODY COULD CHANGE. 26 August 2026.
         "Skip To Content" was a bare literal here — the first thing a keyboard user hears on
         all 71 routes, and the only piece of chrome with no key at all. It sits OUTSIDE #view,
         so autoStampRun() was never going to reach it; a key has to be written at the source,
         which is what the four footer strings a few lines down already do.
         `chrome:` is the shell's own namespace and `d.edit()` is how the footer and every nav
         label are stamped — editor.js applies a stored override to `[data-edit]` on load, so
         stamping is the whole fix. One key, 71 routes, and it is the same sentence on each. */
      skipLink,
      header, connLost, moreMenu, subNav, view, footer, live
    );

    var api = {
      el: { header: header, nav: nav, navList: navList, subNav: subNav, subInner: subInner, view: view, footer: footer, actions: headerActions },
      state: function () { return state; },

      /* THE ONE DOOR for everything the chrome knows. Called once from the
         synchronous boot state, then again when the server's answer lands.
         Both calls run the same code, so the second one cannot produce a shape
         the first could not. */
      setState: function (next) {
        var n = next || {};
        if (n.state && STATES[n.state]) state = n.state;
        if (n.tierKnown !== undefined) tierKnown = !!n.tierKnown;
        if (n.isAdmin !== undefined) isAdmin = !!n.isAdmin;
        header.setAttribute("data-state", state);
        paintChrome();
        paintNav();
        return api;
      },

      /* The current page decides the collapse order as well as the marker, so
         this re-fits rather than only painting an attribute. */
      setCurrent: function (key) {
        current = key || null;
        d.qsa("a[data-nav]", header).forEach(function (a) {
          if (a.getAttribute("data-nav") === key) a.setAttribute("aria-current", "page");
          else a.removeAttribute("aria-current");
        });
        fit();
      },

      /* setSubNav(items, opts)
           items[].accent  { ink, tint, dot } from the OWNING AREA'S own record.
                           PER ITEM, not per row — revised the day after it
                           shipped, because a row-level accent had nothing to
                           say on Home (Home belongs to no directorate) and every
                           area came out grey there. Colour is ownership on this
                           site, so the colour belongs to the item.
           opts.label      what this row IS on this page — "Areas", "In
                           Engagement". Omitted or blank and the label is
                           hidden, which is what every caller written before
                           20 August 2026 produces. */
      setSubNav: function (items, opts) {
        /* The sign-in screen has no chrome, and that includes a section row. It
           is asserted here as well as in paintChrome() because setSubNav() is
           called by the router AFTER setState() on every navigation, so a route
           that handed the shell items would otherwise put the row back up. */
        if (state === "signin" || !items || !items.length) { subNav.hidden = true; d.clear(subInner); return; }
        subNav.hidden = false;
        var o2 = opts || {};
        var lab = String(o2.label || "").trim();
        subLabel.textContent = lab;
        subLabel.hidden = !lab;
        d.mount(subInner, items.map(function (it) {
          /* `data.edit` — the stamp that makes this label clickable in edit mode. The row has
             always READ an override (app.js resolves every label through edt() before handing
             it over); it had no way to WRITE one, because nothing carried the key this far.
             d.h()'s `data` map sets data-edit, and editor.js selects on exactly that. */
          var a = d.h("a", {
            class: "sub-link", href: it.href, text: it.label,
            data: { edit: it.editKey || null },
            aria: { current: it.current ? "page" : null }
          });
          /* The colour is set on the LINK, so the row never holds a hue and a
             route with no owner cannot inherit the last one's — the whole class
             of stale-state bug is gone rather than cleared. An item with no
             accent simply sets nothing and the stylesheet's own fallbacks take
             over. */
          var acc = it.accent;
          if (acc) {
            if (acc.ink) a.style.setProperty("--sub-acc-ink", acc.ink);
            if (acc.tint) a.style.setProperty("--sub-acc-tint", acc.tint);
            a.style.setProperty("--sub-acc-dot", acc.dot || acc.ink || "");
          }
          return a;
        }));
        edges();
      },

      mountInto: function (target) {
        var hostEl = target || host;
        hostEl.appendChild(chrome);
        /* WCAG 2.4.1 (28 November 2026 follow-up): the shell is APPENDED to a body that
           already carries the static sign-in markup (the printed Safety Exit, the icon
           sprite, the banners and #view's own first paint), so the skip link — first
           inside this fragment — was the 7th Tab stop on the signed-out sign-in page
           while being first on every signed-in page. The SAME element is moved, not
           copied: it becomes the body's first child, so it is the first focusable
           element on every page, sign-in included, and there is still exactly one
           skip link in the accessibility tree. It carries its visually-hidden-until-
           focus styling with it, so nothing on screen changes. */
        if (hostEl === document.body && skipLink.parentNode === hostEl) {
          hostEl.insertBefore(skipLink, hostEl.firstChild);
        }
        paintChrome(); paintNav(); edges(); return api;
      },

      /* THE HEADER'S OWN CONTROLS — search today, and whatever a later wave puts
         beside it. They are actions, not destinations, so they are not in NAV:
         a nav item answers "where am I", a header action answers "do this here".
         Passing null clears the row rather than leaving a stale control up.
         An action changes the room the nav has, so the row is re-fitted. */
      setActions: function (nodes) { d.mount(headerActions, nodes || []); fit(); return api; },

      /* The ladder, exposed so a gate can read what step the header settled on
         without inferring it from widths. Not used by the site itself. */
      fit: function () { fit(); return api; },
      headerFit: function () {
        return {
          wordOnly: header.classList.contains("is-word-only"),
          markOnly: header.classList.contains("is-mark-only"),
          faceOnly: header.classList.contains("is-face-only"),
          inMenu: d.qsa("a[data-nav]", moreList).map(function (a) { return a.getAttribute("data-nav"); }),
          inRow: d.qsa(".site-nav-list > li > a[data-nav]", navList).map(function (a) { return a.getAttribute("data-nav"); })
        };
      },

      /* SOCIAL-LINKS — THE FOOTER'S LINKS OUT, each { url, icon, ariaLabel }: an icon link with its own spoken name that
         opens in a new tab, as a person's own Instagram and LinkedIn buttons do beside their Email. One without an https
         address is left out, and a list with none hides the slot again. Called again with the same list it redraws the
         same two links, which is how a director's saved wording for either name reaches it. */
      setFooterLinks: function (links) {
        var slot = footer.querySelector(".foot-social");
        if (!slot) return api;
        var kids = (links || []).filter(function (l) { return l && /^https:\/\/[^\s"'<>]+$/.test(l.url || ""); }).map(function (l) {
          return d.h("a", { class: "foot-icon", href: l.url, target: "_blank", rel: "noopener", aria: { label: l.ariaLabel } }, d.icon(l.icon));
        });
        d.mount(slot, kids);
        slot.hidden = !kids.length;
        return api;
      },

      /* Redraw the nav in place. What a badge counts can change without the
         session changing — a requirement gets ticked off, an event is read —
         and repainting the whole shell for a digit would rebuild the header. */
      repaintNav: function () { paintNav(); return api; },

      /* ------------------------------------------------- skeleton slots ---
         Contract 4 of the eleven: every async region has a skelSlot AND a CSS
         height reservation. arm() puts the shimmer in and RESERVES the height;
         done() replaces it and announces the end of the wait ONCE, through the
         page's single live region. Nothing on this site ever shows the word
         "Loading". */
      skelArm: function (name, o2) {
        var slot = d.qs('[data-slot="' + name + '"]');
        if (!slot) return null;
        slot.setAttribute("aria-busy", "true");
        d.mount(slot, C().skeleton(o2 || {}));
        return slot;
      },
      skelDone: function (name, node, said) {
        var slot = d.qs('[data-slot="' + name + '"]');
        if (!slot) return null;
        slot.removeAttribute("aria-busy");
        d.mount(slot, node);
        if (said) live.textContent = said;
        return slot;
      },

      watchInstagram: watchInstagram,
      NAV: NAV
    };

    /* ------------------------------------------------------ nav painting ---
       SLOTS is the row as painted: one entry per item that is present in ANY
       form, with the <li> that carries it and the weight that decides whether
       it stays. fit() moves <li>s between navList and moreList; it never
       rebuilds them, so a link keeps its listeners, its edit key and its
       aria-current wherever it ends up. */
    var SLOTS = [];
    var current = null;

    /* ---------------------------------------------------- the chrome itself ---
       WHETHER THE CHROME EXISTS, asked once, from the state. Three of the four
       states answer yes and paint the same header at the same height on the
       first frame — that is FLASH 1's fix and it is untouched. The fourth,
       "signin", is the screen he ruled has no chrome on it at all.

       `hidden` and not a class: base.css carries `[hidden]{display:none
       !important}`, so the header is out of the layout AND out of the
       accessibility tree — a nav that is only invisible is still a nav a screen
       reader reads out, on the one screen where none of its destinations are
       reachable yet. It is the same instrument the sub-nav and the overflow menu
       already use here.

       THE FOOTER GOES WITH IT. SPEC §6 cuts the sign-in page's footer to the
       copyright and one link, and renderSignin() draws those two lines itself
       inside the card's own column; leaving this one up as well would print the
       copyright twice on the same screen. Every other route — including the
       public legal page a signed-out stranger can read, which is state "out" —
       keeps the full row exactly where it was (WCAG 3.2.6). */
    function paintChrome() {
      var bare = state === "signin";
      header.hidden = bare;
      footer.hidden = bare;
      /* REPORTS-7OCT — Report a Bug sends with the member's name, so it is there only for somebody signed in: not on
         the public legal page a stranger can read ("out"), nor on the notice a member has yet to accept. */
      var bug = footer.querySelector(".foot-bug");
      if (bug) bug.hidden = state !== "in";
      if (bare) { subNav.hidden = true; closeMore(); }
    }

    function paintNav() {
      var frag = document.createDocumentFragment();
      SLOTS = [];
      NAV.forEach(function (item) {
        var verdict = permit(item);
        if (verdict === "no") return;
        var li = d.h("li", { class: "site-nav-item" });
        var count = null;
        if (verdict === "unknown") {
          /* THE RESERVATION. Inert in every sense: no tab stop, not in the
             accessibility tree, no pointer events, and it cannot be clicked
             into existence. It only holds width. */
          li.appendChild(d.h("span", {
            class: "nav-hold", "aria-hidden": "true", tabindex: "-1",
            style: { width: (hint[item.key] || (item.label.length * 9 + 26)) + "px" }
          }));
          li.classList.add("is-held");
        } else {
          count = typeof item.count === "function" ? item.count() : null;
          /* THE LABEL KEEPS ITS EXISTING chrome:nav:* EDIT KEY. Re-keying is
             silent data loss, not a rename: a director who renamed "Resources"
             would find their word gone the day the shell changed hands. Same
             rule the footer's four strings already follow.

             THE ICON IS DRAWN IN THE ROW AND IN THE MENU, and since 5 October
             2026 no rung of the ladder takes it away: when the row is short of
             room the mark gives up its words, then whole destinations move into
             the menu with their icons — see the header block at the top of
             this file. */
          var a = d.h("a", {
            class: "site-nav-link", href: item.href, data: { nav: item.key }
          },
            item.icon ? d.icon(item.icon) : null,
            d.h("span", { class: "lbl", text: item.label,
              /* `editKey` IS AN OVERRIDE, NOT A RENAME. The default is still the item's own
                 chrome:nav:<key>, so a director who renamed "Resources" keeps their word; the
                 field exists because ONE item changes what it says — Training reads "Goals"
                 once a member's training is done and goals are shown — and two different words
                 on one key would mean editing either one edits both. Sub-nav items have carried
                 `editKey` for the same reason since 20 August 2026 (see setSubNav below), so
                 this is that field, not a new idea. */
              ref: function (el) { d.edit(el, item.editKey || ("chrome:nav:" + item.key)); } }));
          /* THE BADGE SAYS WHAT IT COUNTS, IN THAT ITEM'S OWN WORDS. It used to
             say `label + " still to do"` for every item, so the Events badge —
             which counts events POSTED SINCE YOU LAST LOOKED, and clears when
             you open the tab — announced itself as "3 Events still to do". A
             number that is read out as the wrong noun is worse than no number:
             it turns news into a demand. Each item declares its own `countOf`
             beside its `count`, and an item that declares a count without one
             is refused rather than given a default that could be wrong again. */
          if (count && !item.countOf) {
            throw new Error("shell: nav item \"" + item.key + "\" has a count and no countOf — " +
              "a badge that does not say what it counts is a number nobody can read.");
          }
          var badge = count ? C().countBadge({ n: count, of: item.countOf(count) }) : null;
          if (badge) a.appendChild(badge);
          if (item.key === current) a.setAttribute("aria-current", "page");
          li.appendChild(a);
          /* Remember the real width, so the NEXT load's reservation is exact. */
          root.requestAnimationFrame(function () {
            var w = Math.round(a.getBoundingClientRect().width);
            if (w && hint[item.key] !== w) { hint[item.key] = w; writeHint(hint); }
          });
        }
        SLOTS.push({ item: item, li: li, held: verdict === "unknown", count: count });
        frag.appendChild(li);
      });
      d.clear(navList);
      navList.appendChild(frag);
      navList.appendChild(moreItem);
      fit();
    }

    /* ------------------------------------------------------------- fit ---
       THE LADDER, taken in one synchronous block so the browser paints once.
       Every step is a real measurement of the real row: no width table, no
       breakpoint, and nothing that has to be re-tuned when a label is edited
       or a badge grows a digit.

       overflows() is the only question asked, and it is asked of the LIST,
       which is the element that clips. `.site-nav` is flex:1 1 auto with
       min-width:0, so the list's clientWidth is exactly the room left after
       the wordmark and the actions have taken theirs. */
    var fitting = false;
    function overflows() { return navList.scrollWidth > navList.clientWidth + 1; }

    /* THE NAME'S TURN (HEADER-NAME, 8 October 2026). His message, with a screenshot of the
       mark and then Home and Links: "Okay the Badger Supports title here disapepared".
       Measured that day on the 1072px bar: a director's seven destinations with their icons
       need 698.8px, and beside the full wordmark the row has 664.9 — 33.9 short with a
       four-letter first name in the pill, 52.2 with "Nicholas" — so the old first rung took
       the words at every desktop width a director had. They now go after Links (20) and
       People (30) and before Resources (40): moving one destination frees nothing, because
       the More button costs what Links gives back, and moving the two frees 91.6px. */
    var NAME_RANK = 35;

    function fit() {
      if (fitting || !navList.isConnected) return;
      fitting = true;
      try {
        closeMore();
        /* RESET — everything back in the row, in NAV order, full wordmark, full
                   actions. Every rung below is measured from here. */
        header.classList.remove("is-word-only", "is-mark-only", "is-face-only");
        d.clear(moreList);
        moreItem.hidden = true;
        SLOTS.forEach(function (s) { navList.insertBefore(s.li, moreItem); });
        if (!SLOTS.length || !overflows()) return;

        /* 1 — the profile pill keeps its face and gives up the first name. It
               hands back what a longer name took — 66px with "Demo", 84.6 with
               "Nicholas" — so a director's whole row fits beside the full
               wordmark at 1280 whatever the name, with 32px to spare.

               THE NAV ICONS NO LONGER GO (AM11-11, his amendment of 5 Oct 2026: "restore missing top-navigation
               icons"). Until then the first rung was `.is-word-only`, which took every icon off the row the moment
               it did not fit — measured 5 Oct 2026, a director's row carried no icon at all from 1110px down, and
               on a phone the one link left in the row had none either. The icon now stays with its word at every
               width: destinations move into the menu, where they carry the same icon. `.is-word-only` is kept in
               the stylesheet and in headerFit() for anything that reads it, and nothing sets it. */
        header.classList.add("is-face-only");
        if (!overflows()) return;

        /* 2 — destinations move into the menu, lowest weight first, and the
               wordmark gives up its words when NAME_RANK's turn comes. A HELD
               SLOT IS DROPPED RATHER THAN MOVED: it is a width reservation and
               there is no width left to reserve, and a placeholder has no
               business in a list of links. */
        moreItem.hidden = false;
        var order = SLOTS.slice().sort(function (a, b) {
          return weigh(a.item, a.count, current) - weigh(b.item, b.count, current);
        });
        var named = true, ahead = [], behind = 0;
        for (var i = 0; i < order.length && overflows(); i++) {
          var s = order[i];
          if (named && weigh(s.item, s.count, current) > NAME_RANK) {
            header.classList.add("is-mark-only"); named = false;
            if (!overflows()) break;
          }
          if (s.li.parentNode) s.li.parentNode.removeChild(s.li);
          if (!s.held) moreList.appendChild(s.li);
          if (named) ahead.push(s); else behind++;
        }
        if (named && overflows()) { header.classList.add("is-mark-only"); named = false; }
        moreItem.hidden = !moreList.children.length;

        /* 3 — WHAT WENT FOR THE NAME COMES BACK WHEN THE NAME WENT ANYWAY. Links
               and People move only so the words can stay; when the words had to
               go as well, and nothing ranked above them followed, each is put
               back in its place in the row while it fits, most wanted first,
               stopping at the first that does not — so a lower item never sits
               in the row while a higher one waits in the menu. Then the first
               name, on the same terms. */
        if (!named && !behind) {
          for (var j = ahead.length - 1; j >= 0; j--) {
            var back = ahead[j], after = back.li.nextSibling, next = moreItem;
            if (back.held) continue;
            for (var k = SLOTS.indexOf(back) + 1; k < SLOTS.length; k++) {
              if (SLOTS[k].li.parentNode === navList) { next = SLOTS[k].li; break; }
            }
            navList.insertBefore(back.li, next);
            moreItem.hidden = !moreList.children.length;
            if (overflows()) { moreList.insertBefore(back.li, after); moreItem.hidden = false; break; }
          }
          if (j < 0) {
            header.classList.remove("is-face-only");
            if (overflows()) header.classList.add("is-face-only");
          }
        }
        /* Nothing left to move and it still does not fit: the row is as small
           as this header goes. Nothing is unreachable — everything that came
           out is in the menu. */
        if (!moreList.children.length) moreItem.hidden = true;
      } finally { fitting = false; }
    }

    /* ------------------------------------------------------- the menu ---
       A disclosure, not a dialog: it does not trap focus and it does not lock
       the page. It closes on Escape (focus back on the button), on a click
       outside it, and on following any link inside it. */
    function openMore() {
      if (moreItem.hidden) return;
      if (moreMenu._kExit) { clearTimeout(moreMenu._kExit); moreMenu._kExit = null; }
      moreMenu.classList.remove("k-motion-out");
      var r = moreBtn.getBoundingClientRect();
      moreMenu.style.top = Math.round(r.bottom + 6) + "px";
      moreMenu.style.right = Math.max(4, Math.round((root.innerWidth || 0) - r.right)) + "px";
      moreMenu.hidden = false;
      moreBtn.setAttribute("aria-expanded", "true");
      var first = moreList.querySelector("a");
      if (first) first.focus();
    }
    function closeMore(focusBack) {
      if (moreMenu.hidden) return;
      moreBtn.setAttribute("aria-expanded", "false");
      if (focusBack) moreBtn.focus();
      /* Q-1257 EXIT (kit primitive): the menu leaves toward the More button
         over one dropdown-exit run before it hides. Reduced motion — and a
         shell being torn down (bare sign-in) — hides at once. */
      var calm = false;
      try { calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
      if (calm) { moreMenu.hidden = true; return; }
      moreMenu.classList.add("k-motion-out");
      moreMenu._kExit = setTimeout(function () {
        moreMenu.hidden = true;
        moreMenu.classList.remove("k-motion-out");
        moreMenu._kExit = null;
      }, 150);
    }
    d.on(moreBtn, "click", function () {
      if (moreMenu.hidden) openMore(); else closeMore(true);
    });
    d.on(moreList, "click", "a", function () { closeMore(); });
    d.on(document, "keydown", function (ev) {
      if (ev.key === "Escape" && !moreMenu.hidden) { closeMore(true); }
    });
    d.on(document, "pointerdown", function (ev) {
      if (moreMenu.hidden) return;
      if (moreItem.contains(ev.target) || moreMenu.contains(ev.target)) return;
      closeMore();
    });

    /* The row is re-fitted on resize, and once more when the webfont lands —
       a nav measured in the fallback face and never measured again is a nav
       that decided its overflow from the wrong widths. */
    var fitPending = false;
    d.on(root, "resize", function () {
      if (fitPending) return;
      fitPending = true;
      root.requestAnimationFrame(function () { fitPending = false; fit(); });
    }, { passive: true });
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      document.fonts.ready.then(function () { fit(); });
    }

    /* "yes" render it · "no" do not · "unknown" reserve the space and show
       nothing. THE THIRD ANSWER IS THE WHOLE FIX FOR FLASH 2. */
    function permit(item) {
      if (item.when === "always") return "yes";
      if (state !== "in") return "no";
      if (item.when === "in") return "yes";
      if (item.when === "admin") {
        if (!tierKnown) return hint[item.key] ? "unknown" : "no";
        return isAdmin ? "yes" : "no";
      }
      return "no";
    }

    /* --------------------------------------------------- sub-nav edges --- */
    function scrollSub(dir) {
      /* Reduced motion means instant, as the app's other scroll paths do
         (workflow review 200, item 92). */
      var calm = false;
      try { calm = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
      subInner.scrollBy({ left: dir * Math.round(subInner.clientWidth * 0.7), behavior: calm ? "auto" : "smooth" });
    }
    function edges() {
      var over = subInner.scrollWidth - subInner.clientWidth > 2;
      subPrev.hidden = !over; subNext.hidden = !over;
      subInner.classList.toggle("more-l", over && subInner.scrollLeft > 2);
      subInner.classList.toggle("more-r", over && subInner.scrollLeft < subInner.scrollWidth - subInner.clientWidth - 2);
    }
    d.on(subInner, "scroll", edges, { passive: true });
    d.on(root, "resize", edges, { passive: true });

    return api;
  }

  /* ==========================================================================
     FOOTER — outside the view, built once, never re-rendered.
     WCAG 3.2.6 Consistent Help: the help route is in the same relative place on
     every page, which it cannot be if the router owns it.
     The four strings keep their existing chrome:* keys so a director's saved
     wording survives the rebuild — re-keying is silent data loss, not a rename.
     ========================================================================== */
  function buildFooter(f) {
    var d = D();
    var line = function (key, txt) {
      var p = d.h("p", { class: "foot-line t-sentence", text: txt || "" });
      return d.edit(p, key);
    };
    return d.h("footer", { class: "site-footer" },
      d.h("div", { class: "site-footer-in page" },
        /* The mark the header already carries — no new asset. The footer ground is
           --surface-card, white, so the red file is the right one. Decorative: it
           says nothing the copyright beside it does not already say. */
        d.h("img", { class: "foot-mark", src: d.imgSrc("bss-mark.png"), alt: "", "aria-hidden": "true", width: "46", height: "60" }),
        f.line1 ? line("chrome:footer1", f.line1) : null,
        f.help ? d.h("p", { class: "foot-line t-sentence" },
          d.h("a", { href: f.helpHref || "#/module/help", text: f.help, ref: function (el) { d.edit(el, "chrome:footerHelp"); } })) : null,
        f.line2 ? line("chrome:footer2", f.line2) : null,
        f.line3 ? line("chrome:footer3", f.line3) : null,
        f.legal ? d.h("p", { class: "foot-line t-sentence" },
          d.h("a", { href: f.legalHref || "#/module/legal", text: f.legal, ref: function (el) { d.edit(el, "chrome:footerLegal"); } })) : null,
        /* ACCESSIBILITY SETTINGS, 30 November 2026 — the panel's second door, beside the floating
           button a11y.js adds at the bottom-left: a button, because it opens the settings dialog
           rather than going anywhere, and it keeps a chrome:* key like the four strings around it
           so a director renames it in place. In edit mode a press edits the words, the same
           stand-down the bug button beside it keeps. a11y.js owns the panel; this only calls its
           door, and a page where that file has not run simply does nothing on a press. */
        d.h("p", { class: "foot-line t-sentence foot-a11y" },
          d.h("button", { type: "button", class: "foot-btn", id: "foot-a11y-btn", on: { click: function (e) {
              if (document.body.classList.contains("el-editing")) return;
              if (window.BSI_A11Y && window.BSI_A11Y.open) window.BSI_A11Y.open(e.currentTarget);
            } } },
            d.h("span", { text: edt("chrome:footerA11y", "Accessibility"), ref: function (el) { d.edit(el, "chrome:footerA11y"); } }))),
        /* REPORT A BUG — added 19 August 2026 on his instruction, as a link to his Google Form. FROM 7 OCTOBER 2026
           (REPORTS-7OCT) IT OPENS THE SITE'S OWN FORM, Report an Issue, so a report lands in Admin › Issue Reports
           with the rest; his answer that day was "Both places". So it is a button, and it carries the flag the form's
           own button carries under every quiz question. Still built here with the other four — WCAG 3.2.6 wants a
           help mechanism in the same relative place on every page — and still after the legal link, with only the
           organisation's own two links (SOCIAL-LINKS) after it. It keeps chrome:footerBug, so a
           director renames it in place: in edit mode a press edits the words rather than opening the form. Shown
           only to somebody signed in (paintChrome above), because a report is sent with the member's name. */
        f.bug ? d.h("p", { class: "foot-line t-sentence foot-bug" },
          d.h("button", { type: "button", class: "foot-btn", on: { click: function (e) {
              if (document.body.classList.contains("el-editing")) return;
              if (f.bugOpen) f.bugOpen(e.currentTarget);
            } } },
            d.icon("flag"),
            d.h("span", { text: f.bug, ref: function (el) { d.edit(el, "chrome:footerBug"); } }))) : null,
        d.h("p", { class: "foot-line foot-status" },
          d.h("a", { href: "status.html", class: "foot-status-link", "aria-label": edt("chrome:footerStatus", "Status") },
            d.icon("check"),
            d.h("span", { text: edt("chrome:footerStatus", "Status"), ref: function (el) { d.edit(el, "chrome:footerStatus"); } }))),
        /* SOCIAL-LINKS — his answer of 9 October 2026, "Both": Badger Supports' own Instagram and LinkedIn, last on the
           row. Empty and hidden until setFooterLinks() fills it, because the addresses live in modules/registry.json and
           boot() asks for that after the shell is drawn; a footer with no address to give shows no slot at all. */
        d.h("p", { class: "foot-line foot-social", hidden: true })
      ));
  }

  /* ==========================================================================
     THE INSTAGRAM OBSERVER — contract 11 of the eleven, carried across
     unchanged in behaviour.

     "Loading Home makes ZERO requests to instagram.com until the slot is near
     the viewport." First paint went 13,180 ms → 484 ms when this was added, and
     it is the single largest performance fact about the home page. The embed is
     not built, not fetched and not iframed until the slot is within one
     viewport height of being seen; then it is built once and the observer is
     disconnected.

     The slot reserves 560px so nothing below it moves when the embed lands.
     A browser with no IntersectionObserver loads on first scroll instead, which
     is worse than the observer and much better than at boot.
     ========================================================================== */
  function watchInstagram(slot, load, opts) {
    var o = opts || {};
    if (!slot || typeof load !== "function") return function () {};
    var fired = false;
    function fire() {
      if (fired) return;
      fired = true;
      stop();
      load(slot);
    }
    var io = null, offScroll = null;
    function stop() {
      if (io) { io.disconnect(); io = null; }
      if (offScroll) { offScroll(); offScroll = null; }
    }
    if (root.IntersectionObserver) {
      io = new root.IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) if (entries[i].isIntersecting) { fire(); return; }
      }, { rootMargin: o.rootMargin || "100% 0px" });
      io.observe(slot);
    } else {
      offScroll = D().on(root, "scroll", function () {
        var r = slot.getBoundingClientRect();
        if (r.top < (root.innerHeight || 0) * 2) fire();
      }, { passive: true });
    }
    return stop;
  }

  BSI.shell = { create: create, NAV: NAV, watchInstagram: watchInstagram, buildFooter: buildFooter };
})(typeof window !== "undefined" ? window : globalThis);
