/* ============================================================================
   ROUTER — one router, and it cannot loop.
   Badger Supports Intranet, REBUILD wave 1 (IMPLEMENTER B).

   WHAT IT REPLACES. route() in app.js is 25 KB of if/else-if over `page`, and
   IT CALLS ITSELF: when a route needs data it is not holding, it arms a
   skeleton, awaits the fetch, and re-enters route(). Three separate guards keep
   that from spinning — GATE_WAIT (one wait per address), GATE_FAILED/GATE_HASH
   (a 404 remembered for as long as the address does not move), and a bare
   `if (location.hash !== h) return`. Three guards on one function is the shape
   of a function that should not be re-entrant.

   THIS ONE IS NOT RE-ENTRANT, so it needs none of them. One navigation is one
   pass through one async pipeline:

        resolve  →  before (awaited, may redirect ONCE per hop, max 3 hops,
                    and a target already seen in this navigation is REFUSED)
                 →  render (awaited)
                 →  settle (focus, title, scroll, sub-nav)

   Everything that used to re-enter is now something the pipeline AWAITS. And
   every await is followed by a token check: if the address moved while we were
   waiting, this navigation is stale and it stops. That single rule replaces
   all three guards, and it is one line rather than three pieces of state.

   THE URL GRAMMAR IS UNCHANGED, deliberately. Existing links, bookmarks and
   every gate's ROUTES list keep working:
       #/                    #/home                 #/signin
       #/area/<id>           #/module/<id>          #/module/<id>/<sub>
       #/events              #/events/<id>          #/events/past
       #/events/weekly
       #/admin               #/admin/<pane>         #/admin/person/<email>
       #/resources           #/account   #/notice   #/people/<email>
   ============================================================================ */

/* global window, document, history, location */
(function (root) {
  "use strict";

  var BSI = (root.BSI = root.BSI || {});

  /* ==========================================================================
     ROUTES — THE LITERAL ARRAY, and it must stay literal.

     gates/honest.mjs H6 matches /\b(ROUTES|ADMIN_ROUTES)\s*=\s*\[([\s\S]*?)\]/
     and FAILS a gate that replaces its literal with a function call, so this
     list may never become ROUTES = buildRoutes(). gates/integrity.mjs check 7c
     cross-references it against every a[href^="#/"] in the live DOM and reports
     P2 for anything unlisted. gates/{ux3,spacing,rules,editable,editing,states,
     titlecase,coverage}.mjs each carry their own copy — adding an address here
     is not adding it there.

     A ROUTE THAT LANDS IN THE BUILD AND IN NO GATE'S LIST IS A WHOLE SCREEN
     NOBODY AUDITS. The addresses below are the walkable set: one per route
     family, plus the states that render differently enough to be their own
     screen. Parameters carry a seeded id so the list can be driven as-is.
     ========================================================================== */
  var ROUTES = [
    '#/home',
    '#/signin',
    '#/notice',
    '#/account',
    '#/records',
    '#/resources',
    '#/events',
    '#/events/past',
    '#/events/weekly',
    '#/events/evseed1',
    '#/area/wellness',
    '#/module/training',
    '#/module/links',
    '#/module/people',
    '#/module/legal',
    '#/module/changelog',
    '#/module/design-system',
    '#/module/jobaids',
    '#/module/shoutouts',
    '#/module/initiatives',
    '#/module/initiatives/housing-hub',
    '#/module/report',
    '#/module/skills-guide',
    '#/module/compliance',
    '#/module/compliance/payroll',
    '#/admin',
    '#/admin/people',
    '#/admin/training',
    '#/admin/events',
    '#/admin/notice',
    '#/admin/yearsetup',
    '#/404'
  ];

  /* ==========================================================================
     THE ROUTE TABLE — declarative. Not an if/else-if chain.

     Each entry:
       name      the route family. One per renderer.
       path      the pattern. ":id" is a named param; ":rest*" swallows what
                 is left (an email address contains no slash, but a module sub
                 path can).
       render    (ctx) => Node | Promise<Node>. ctx = {params, hash, query,
                 route, signal}.
       before    (ctx) => null | {redirect: "#/…", replace: true} |
                 Promise<same>. THE DATA GATE LIVES HERE. It may await; it may
                 redirect; it may not call the router.
       title     (ctx) => string, for document.title.
       subNav    (ctx) => [{href, label, current}] | null.
       needs     (ctx) => [ids] — data the route cannot render without. The
                 router awaits ctx.ensure(ids) BEFORE render, so a renderer
                 never has to ask "is it here yet".

     Order matters only for equal specificity: the table is matched most
     specific first (more literal segments wins), so #/events/past is found
     before #/events/:id however they are written.
     ========================================================================== */

  function compile(path) {
    var parts = path.replace(/^#\//, "").split("/").filter(Boolean);
    var names = [], literals = 0;
    var re = parts.map(function (p) {
      if (p.charAt(0) === ":") {
        var nm = p.slice(1);
        if (nm.slice(-1) === "*") { names.push(nm.slice(0, -1)); return "(.+)"; }
        names.push(nm); return "([^/]+)";
      }
      literals++;
      return p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("/");
    return { re: new RegExp("^" + (re || "") + "$"), names: names, literals: literals, segs: parts.length, path: path };
  }

  function makeRouter(config) {
    var cfg = config || {};
    var table = (cfg.routes || []).map(function (r) {
      var c = compile(r.path);
      return Object.assign({}, r, { _m: c });
    }).sort(function (a, b) {
      /* most literal segments first, then most segments — so a fixed address
         always beats a pattern that would also match it. */
      return (b._m.literals - a._m.literals) || (b._m.segs - a._m.segs);
    });

    var outlet = cfg.outlet || null;                /* the element routes render into */
    var notFound = cfg.notFound || null;            /* a route entry, matched when nothing does */
    var maxHops = cfg.maxRedirects === undefined ? 3 : cfg.maxRedirects;

    var current = null;           /* the resolved route of the last settled navigation */
    var navId = 0;                /* the token. Every await is followed by a check. */
    var seq = 0;                  /* history entry counter */
    var seen = Object.create(null);   /* nav key -> true, so a revisit is knowable */
    var positions = Object.create(null);  /* nav key -> scrollY */
    var stopped = false;
    /* R-15. The FIRST settle after start() must not take focus — see settle(). */
    var booted = false;
    var offs = [];

    /* --------------------------------------------------------- parsing --- */
    function parse(hash) {
      var h = hash || location.hash || "#/home";
      if (h === "#/" || h === "#" || h === "") h = "#/home";
      var qi = h.indexOf("?");
      var query = {};
      if (qi >= 0) {
        h.slice(qi + 1).split("&").forEach(function (kv) {
          if (!kv) return;
          var i = kv.indexOf("=");
          var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
          query[k] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
        });
        h = h.slice(0, qi);
      }
      return { hash: h, query: query };
    }

    function match(hash) {
      var body = hash.replace(/^#\//, "");
      for (var i = 0; i < table.length; i++) {
        var m = body.match(table[i]._m.re);
        if (m) {
          var params = {};
          table[i]._m.names.forEach(function (n, j) { params[n] = decodeURIComponent(m[j + 1]); });
          return { route: table[i], params: params };
        }
      }
      return notFound ? { route: Object.assign({}, notFound, { _m: compile(notFound.path || "#/404") }), params: {} } : null;
    }

    /* ------------------------------------------------- history + scroll ---
       history.scrollRestoration is manual, so the browser never fights us.

       THREE BEHAVIOURS, EACH EXPLICIT, none of them a side effect:
         forward-is-top   a NEW address always starts at the top of the page.
         revisit-is-top   arriving at an address you have been to before, by
                          any means other than Back/Forward, ALSO starts at the
                          top. Someone who clicks "Events" in the nav is asking
                          for Events, not for the middle of Events where they
                          left off.
         back-restores    Back and Forward return you to the pixel you left.
                          That is the only case that restores, and it is keyed
                          on the HISTORY ENTRY, not on the address — the same
                          address visited twice has two positions.

       The key lives in history.state.bsiNav. An entry the browser created for
       us (a hash change we did not stamp) has no key: that is exactly the
       "new" case, and it is how new is told from pop without a flag. */
    function stamp() {
      var st = history.state || {};
      if (st.bsiNav) return st.bsiNav;
      var key = "n" + (++seq);
      try { history.replaceState(Object.assign({}, st, { bsiNav: key }), ""); } catch (e) { /* file:// */ }
      return key;
    }
    function navKind(key) {
      if (!seen[key]) { seen[key] = 1; return "new"; }
      return "pop";
    }
    function recordScroll(key) {
      positions[key] = root.scrollY || root.pageYOffset || 0;
    }
    function applyScroll(kind, key) {
      if (kind === "pop" && positions[key] !== undefined) {
        var y = positions[key];
        /* Three frames plus one late check: the layout that decides the page's
           height is not finished on the frame the render returns, and a single
           scrollTo lands short on any page with an image in it. */
        var tries = 0;
        (function again() {
          root.scrollTo(0, y);
          if (++tries < 3) root.requestAnimationFrame(again);
        })();
        setTimeout(function () { if (Math.abs((root.scrollY || 0) - y) > 2) root.scrollTo(0, y); }, 120);
      } else {
        root.scrollTo(0, 0);
      }
    }

    /* -------------------------------------------------- the one pipeline ---
       navigate() is the ONLY thing that renders. Nothing calls it recursively;
       a redirect is a LOOP INSIDE THIS FUNCTION with a visited set, so a cycle
       is impossible by construction rather than by three guards. */
    function navigate(hash, opts) {
      if (stopped) return Promise.resolve(null);
      var o = opts || {};
      var id = ++navId;
      var stale = function () { return id !== navId; };

      var key = stamp();
      var kind = o.kind || navKind(key);

      var parsed = parse(hash);
      var visited = Object.create(null);
      var hops = 0;

      function step(h) {
        var p = parse(h);
        var hit = match(p.hash);
        if (!hit) return Promise.resolve({ error: new Error("router: no route and no notFound for " + p.hash) });

        var ctx = {
          hash: p.hash, query: p.query, params: hit.params, route: hit.route,
          kind: kind, key: key, from: current, ensure: cfg.ensure || noEnsure,
          isStale: stale
        };

        return Promise.resolve()
          .then(function () { return hit.route.before ? hit.route.before(ctx) : null; })
          .then(function (verdict) {
            if (stale()) return { stale: true };
            if (verdict && verdict.redirect) {
              var to = verdict.redirect;
              /* THE ANTI-LOOP RULE, and it is the whole of it: an address this
                 navigation has already tried is refused. A gate that answers
                 "go to #/signin" while sitting on #/signin gets one refusal and
                 a console error, not a spin. */
              if (visited[to] || to === p.hash) {
                return { error: new Error("router: route gate refused: " + p.hash + " -> " + to + " is a cycle.") };
              }
              if (++hops > maxHops) {
                return { error: new Error("router: route gate exceeded " + maxHops + " redirects from " + parsed.hash) };
              }
              visited[p.hash] = 1;
              if (verdict.replace !== false) {
                /* replace(), so the refused address never becomes a history
                   entry a person can press Back into and be refused again. */
                try { history.replaceState(history.state, "", locationBase() + to); } catch (e) { location.replace(locationBase() + to); }
              }
              return step(to);
            }
            return { ctx: ctx };
          })
          .then(function (res) {
            if (res.ctx && res.ctx.route.needs) {
              var ids = res.ctx.route.needs(res.ctx) || [];
              if (ids.length) {
                showSkeleton(res.ctx);
                return Promise.resolve(res.ctx.ensure(ids, res.ctx)).then(function () {
                  return stale() ? { stale: true } : res;
                }, function (err) { return stale() ? { stale: true } : { ctx: res.ctx, dataError: err }; });
              }
            }
            return res;
          });
      }

      return step(parsed.hash).then(function (res) {
        if (!res || res.stale || stale()) return null;
        if (res.error) { report(res.error); return null; }
        var ctx = res.ctx;
        ctx.dataError = res.dataError || null;
        return Promise.resolve(ctx.route.render(ctx)).then(function (node) {
          if (stale()) return null;
          if (outlet && node) BSI.dom.mount(outlet, node);
          settle(ctx, kind, key);
          current = ctx;
          if (cfg.onRoute) cfg.onRoute(ctx);
          return ctx;
        }, function (err) {
          if (stale()) return null;
          report(err);
          if (outlet && cfg.renderError) BSI.dom.mount(outlet, cfg.renderError(err, ctx));
          settle(ctx, kind, key);
          current = ctx;
          return null;
        });
      });
    }

    function showSkeleton(ctx) {
      if (!outlet || !cfg.renderSkeleton) return;
      BSI.dom.mount(outlet, cfg.renderSkeleton(ctx));
    }

    function settle(ctx, kind, key) {
      if (cfg.setTitle !== false) {
        var t = ctx.route.title ? ctx.route.title(ctx) : null;
        if (t) document.title = t;
      }
      if (cfg.onSubNav) cfg.onSubNav(ctx.route.subNav ? ctx.route.subNav(ctx) : null, ctx);
      /* Focus moves to the view so a keyboard user is inside the new page and
         not still on the link they pressed. preventScroll, because focusing an
         element scrolls it into view and that fights scroll restoration.

         NOT ON THE FIRST SETTLE — R-15, 3 September 2026. On a fresh load there is
         no link anybody pressed, and parking focus on #view puts the caret PAST the
         skip link: the first Tab a keyboard user presses then lands on the first
         control inside the page, and .skip-link — which shell.js draws as the first
         focusable thing in the document — can never be reached going forward. The
         link had been unreachable since the router started focusing the outlet.
         Measured on #/home signed in: activeElement after load was MAIN#view and one
         Tab gave A.btn-primary "People".
         Every navigation AFTER the first still moves focus, which is the case the
         rule above was written for. */
      if (!booted) booted = true;
      else if (outlet && outlet.focus) { try { outlet.focus({ preventScroll: true }); } catch (e) { outlet.focus(); } }
      applyScroll(kind, key);
    }

    function noEnsure() { return Promise.resolve(); }
    /* THE ROUTER DOES NOT WRITE TO THE CONSOLE, and that is a shipping rule rather
       than a preference. ops/publish.mjs's auditOutput() raises P0 on the word
       `console.` appearing anywhere in shipped JS — not on a minifier flag, because
       `var log = console.log` survives every one of those — so a diagnostic here
       would refuse the build. app.js keeps its one console.warn INSIDE the
       BUILD:DEMO-ONLY sentinels for the same reason; the published bundle carries
       none.

       So the error goes two places that cost nothing and hide nothing:
       `router.lastError`, for a probe that wants to read it back, and a
       `bsi:route-error` event on window, for whoever mounts the router. Neither is
       swallowed silence: `cfg.onError` is still the first call and is what the
       foundation harness reads to prove the anti-loop rule fires exactly once. */
    function report(err) {
      api.lastError = err;
      if (cfg.onError) { cfg.onError(err); return; }
      try {
        root.dispatchEvent(new CustomEvent("bsi:route-error", { detail: err }));
      } catch (e) { /* a browser without CustomEvent has bigger problems */ }
    }
    function locationBase() {
      return location.pathname + location.search;
    }

    /* ----------------------------------------------------------- public --- */
    var api = {
      ROUTES: ROUTES,
      table: table,
      get current() { return current; },

      start: function () {
        stopped = false;
        booted = false;
        offs.push(BSI.dom.on(root, "hashchange", function () { navigate(location.hash); }));
        /* A rAF-throttled passive scroll recorder. It writes the position of
           the entry we are ON, so leaving it saves where we were. */
        var pending = false;
        offs.push(BSI.dom.on(root, "scroll", function () {
          if (pending) return;
          pending = true;
          root.requestAnimationFrame(function () {
            pending = false;
            var st = history.state;
            if (st && st.bsiNav) recordScroll(st.bsiNav);
          });
        }, { passive: true }));
        try { history.scrollRestoration = "manual"; } catch (e) { /* not supported */ }
        return navigate(location.hash);
      },

      /* go() is how code navigates. It never touches location.href and never
         reloads: THE FOLDED PREVIEW IS ~8 MB ON file:// AND RELOADS BLANK. */
      go: function (hash, opts) {
        var o = opts || {};
        var target = hash.charAt(0) === "#" ? hash : "#" + hash;
        if (o.replace) {
          try { history.replaceState(history.state, "", locationBase() + target); } catch (e) { location.replace(locationBase() + target); }
          return navigate(target, { kind: "new" });
        }
        if (target === (location.hash || "#/home")) {
          /* REVISIT-IS-TOP. Clicking the address you are already on is a
             request for the top of it, not a no-op. */
          return navigate(target, { kind: "new" });
        }
        var st = history.state;
        if (st && st.bsiNav) recordScroll(st.bsiNav);
        location.hash = target;        /* the hashchange listener does the rest */
        return Promise.resolve(null);
      },

      /* Re-render the address we are on, in place, with no history entry and no
         scroll change — what leaving edit mode calls instead of reload(). */
      refresh: function () {
        if (!current) return Promise.resolve(null);
        return navigate(current.hash, { kind: "refresh" });
      },

      stop: function () {
        stopped = true;
        offs.forEach(function (off) { off(); });
        offs = [];
      },

      /* Exposed for tests and for the shell's "is this link the page we are
         on" question, so nothing has to re-implement the matcher. */
      match: match, parse: parse
    };
    return api;
  }

  BSI.router = { create: makeRouter, ROUTES: ROUTES, compile: compile };
})(typeof window !== "undefined" ? window : globalThis);
