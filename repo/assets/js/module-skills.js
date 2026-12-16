/* Badger Supports Intranet — Skills Guide module renderer.
   Sign-in and progress persistence belong to the framework. This file renders and
   calls back; it never stores anything itself.

   Mount:  SkillsGuide.mount(rootEl, data, api)
     data — modules/skills-guide.json
     api  — { moduleId, completed:Set|Array of itemId, setCompleted(itemId, done), refHTML(itemId, text) }
            refHTML is optional: the question-ID line and its flag, drawn under each quick check when given
            (REPORTS-7OCT, 7 October 2026).
            setCompleted may return a Promise; the UI updates optimistically.
   Completion keys are written by the framework as `${moduleId}:${itemId}`.        */
(function (global) {
  "use strict";

  /* ---------- icons: 24x24, stroke 2, round caps, to match the campus line art ---------- */
  var ICONS = {
    "i-when":    '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    "i-before":  '<circle cx="8.5" cy="15.5" r="3.5"/><path d="M11 13 20 4M17.5 6.5 20 9M15 9l2 2"/>',
    "i-steps":   '<path d="M4 6h1M4 12h1M4 18h1M9 6h11M9 12h11M9 18h11"/>',
    "i-tip":     '<path d="M9.5 17h5M10 20h4M12 3a6 6 0 0 0-3.6 10.8c.5.4.8 1 .9 1.6h5.4c.1-.6.4-1.2.9-1.6A6 6 0 0 0 12 3Z"/>',
    "i-note":    '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    "i-rule":    '<path d="M12 3 4.5 6v5.4c0 4.4 3.1 8.5 7.5 9.6 4.4-1.1 7.5-5.2 7.5-9.6V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
    "i-notuse":  '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
    "i-why":     '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    "i-try":     '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    "i-work":    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m3 16 4.5-4.5 4 4L15 12l6 5.5"/>',
    "i-check":   '<path d="M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1Z"/><path d="M16 5h2a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h2"/><path d="m9 13 2 2 4-4"/>',
    "i-done":    '<path d="m4 12 5.5 5.5L20 7"/>',
    "i-target":  '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    "i-clock":   '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/>',
    "i-search":  '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    "i-zoom":    '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M11 8.5v5M8.5 11h5"/>',
    "i-prev":    '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    "i-next":    '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    "i-starter": '<path d="M12 21v-7"/><path d="M12 14c0-3.3-2.7-6-6-6 0 3.3 2.7 6 6 6Z"/><path d="M12 14c0-3.9 3.1-7 7-7 0 3.9-3.1 7-7 7Z"/>',
    "i-core":    '<path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z"/><path d="m3.5 12 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
    "i-levelup": '<path d="m6 15 6-6 6 6"/><path d="m6 9 6-6 6 6"/>',
    "i-menu":    '<path d="M4 7h16M4 12h16M4 17h16"/>',
    "i-close":   '<path d="M6 6 18 18M18 6 6 18"/>',
    "i-camera":  '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.2-2h8.2l1.2 2h2.2A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5v-9Z"/><circle cx="12" cy="12.5" r="3.2"/>',
    "i-care":    '<path d="M12 20s-7-4.4-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/>',
    "i-brand":   '<path d="M12 3 4 7v5.6C4 17 7.4 20.6 12 21.5c4.6-.9 8-4.5 8-8.9V7l-8-4Z"/><path d="M9.5 12h5M12 9.5v5"/>',
    "i-build":   '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/>',
    "i-ship":    '<path d="M4 13h16"/><path d="m6 13 1.5-6h9L18 13"/><path d="M4 13v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/><path d="M12 3v4M10 5l2-2 2 2"/>',
    "i-detail":  '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7"/>',
    "i-grid":    '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    "i-back":    '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
    "i-home":    '<path d="m4 11 8-7 8 7"/><path d="M6.5 9.5V20h11V9.5"/>'
  };
  if (global.BSI && global.BSI.iconMotion) global.BSI.iconMotion.registerCatalog("skills", ICONS);
  var UI = {
    outcome: "By the end:", when: "When to use it", before: "Before you start",
    steps: "How to do it", tip: "Tip", note: "Worth knowing", required: "Required",
    notuse: "When not to use this", why: "Why it works", work: "See it in our work",
    worksub: "Badger Supports pieces that use this. Select one to enlarge.",
    check: "Quick check", progress: "Your progress", jump: "Jump to a skill",
    search: "Search skills", mark: "Mark done", marked: "Done",
    prev: "Previous", next: "Next",
    emptyLevel: "No skills at that level.",
    empty: "Nothing matches that yet. Search covers every word in a lesson, so try a tool name, a menu name, or what you are trying to make.",
    /* AM4-1 (AD4OCT-2b), 4 October 2026 — the module's last loose words, each under its own ui.* key so the
       Hidden text finder lists them and the coverage gate counts them. {values} stay computed. */
    total: "{mods} modules · {skills} skills · about {mins} minutes in total, in sittings of 15 to 20",
    matchOne: "{n} skill matches", matchMany: "{n} skills match", showingAll: "Showing all {n} skills",
    workCap: "Badger Supports design", enlarge: "Enlarge: {cap}", enlarged: "Enlarged image", close: "Close",
    verdictYes: "That's it", verdictNo: "Not the answer", tryAgain: "Try again.",
    skillsCompleted: "Skills completed", allSkills: "All skills",
    ofSkillsDone: "{n} of {total} skills done", moduleProgress: "{title} progress",
    markedDone: "Marked done: {title}. {n} of {of} complete.",
    markedNotDone: "Marked not done: {title}. {n} of {of} complete."
  };
  /* A word as it stands now: a saved edit from the editor's store (the one a stamped ui.* word is painted
     from) over the shipped default, with {values} filled. For words that go where no stamp can reach — an
     announcement, an aria-label, a verdict drawn after an answer. Plain text only, as edt() returns it. */
  function uiSay(k, vars) {
    var v = null;
    try { var d = global.EDIT_LAYER && global.EDIT_LAYER.data && global.EDIT_LAYER.data(); v = d && d.text ? d.text["ui." + k] : null; } catch (e) {}
    var s = v != null ? String(v).replace(/<[^>]*>?/g, "").trim() : String(UI[k] == null ? "" : UI[k]);
    return s.replace(/\{(\w+)\}/g, function (m, n) { return vars && vars[n] != null ? String(vars[n]) : m; });
  }
  /* one shared key per label — edit it on any lesson and all 35 follow */
  function lab(k) { return '<span class="bt" data-edit="ui.' + k + '">' + esc(UI[k]) + "</span>"; }
  function uiText(k, cls) {
    return "<span" + (cls ? ' class="' + cls + '"' : "") + ' data-edit="ui.' + k + '">' + esc(UI[k]) + "</span>";
  }
  var LEVEL_ICON = { "Starter": "i-starter", "Core": "i-core", "Level-up": "i-levelup" };
  var LEVEL_KEY  = { "Starter": "starter", "Core": "core", "Level-up": "levelup" };

  /* icons are decorative: the adjacent word always carries the meaning */
  function icon(name, cls) {
    return '<svg data-im-key="skills:' + esc(name.replace(/^i-/, "")) + '" class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      (ICONS[name] || "") + "</svg>";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  /* only **bold** is honoured, so UI labels in steps match Canva's own naming */
  function md(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); }
  function md2(s) { return md(s); }
  function slug(s) { return String(s).replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase(); }
  /* Reserve the box before the bytes land. Without intrinsic dimensions every image is
     zero-height until it decodes and then shoves the copy below it down the page — the
     single largest source of layout shift on a page like this. */
  var DIMS = {};
  function dim(name) {
    var d = DIMS[String(name).split("/").pop()];
    return d ? ' width="' + d[0] + '" height="' + d[1] + '"' : "";
  }

  /* Everything a person might type: steps, callouts, rules, captions and quiz text
     all get indexed, because look-up queries are almost never the lesson title. */
  function haystack(s) {
    var bits = [s.id.replace(/-/g, " "), s.title, s.level, s.time, s.outcome, s.when,
                s.before, s.notUse, s.principle, (s.also || []).join(" "),
                s._modTitle || "", s._modBlurb || "", s._modNum ? "module " + s._modNum : ""];
    (s.steps || []).forEach(function (t) { bits.push(t); });
    if (s.note) bits.push(s.note.body);
    if (s.rule) bits.push(s.rule.title, s.rule.body);
    if (s.example) bits.push(s.example.cap);
    if (s.try) bits.push(s.try.label);
    (s.work || []).forEach(function (w) { bits.push(w.cap); });
    if (s.mcq) bits.push(s.mcq.q, s.mcq.why, s.mcq.whyWrong, (s.mcq.options || []).join(" "));
    return bits.join(" ").toLowerCase().replace(/[*_`]/g, "").replace(/\s+/g, " ");
  }
  /* light stemming so "templates", "frames", "shadows", "colours" all hit */
  function stem(w) {
    w = w.replace(/colour/g, "color");
    return w.replace(/(ies|es|s)$/, function (m) { return m === "ies" ? "y" : ""; });
  }

  function mount(root, data, api) {
    var items = data.items || [];
    /* Which lesson OWNS the legacy `sg.try.<url slug>` edit key for each Try destination: the
       first one in items order. Computed once, here, rather than as lessonHtml() runs, so the
       answer cannot depend on which lessons happened to render or in what order. See the Try
       block in lessonHtml() for why the first one keeps the old key. */
    var firstTry = {};
    items.forEach(function (s) {
      if (s.try && s.try.url) {
        var k = slug(s.try.url);
        if (!(k in firstTry)) firstTry[k] = s.id;
      }
    });
    if (data.ui) Object.keys(data.ui).forEach(function (k) { UI[k] = data.ui[k]; });
    DIMS = data.imgDims || {};
    /* levels may be plain strings or {name, tag}; normalise once */
    var levels = (data.levels || []).map(function (l) {
      return typeof l === "string" ? { name: l, tag: "" } : l;
    });
    var moduleId = (api && api.moduleId) || data.id || "skills-guide";
    var done = {};
    ((api && api.completed) ? Array.from(api.completed) : []).forEach(function (k) {
      done[String(k).indexOf(":") > -1 ? String(k).split(":").pop() : k] = true;
    });
    var idx = 0, imgBase = (api && api.imgBase) || "assets/img/skills/";
    /* matches the framework's fold_preview.py convention: folded previews expose
       window.__IMG__ = {filename: dataURL}; served pages fall back to the path. */
    function src(name) {
      var m = global.__IMG__;
      return (m && m[name]) ? m[name] : imgBase + name;
    }

    /* stamp the module onto each item so the search index can reach it */
    (data.modules || []).forEach(function (m) {
      items.forEach(function (s) {
        if (s.module === m.id) { s._modTitle = m.title; s._modBlurb = m.blurb; s._modNum = m.n; }
      });
    });
    var byModule = {};
    (data.modules || []).forEach(function (m) {
      byModule[m.id] = items.map(function (s, i) { return { s: s, i: i }; })
                            .filter(function (x) { return x.s.module === m.id; });
    });
    function modOf(i) { return (data.modules || []).filter(function (m) { return m.id === items[i].module; })[0] || {}; }
    function modMins(m) {
      return byModule[m.id].reduce(function (a, x) { return a + (parseInt(x.s.time, 10) || 0); }, 0);
    }
    function modDone(m) { return byModule[m.id].filter(function (x) { return done[x.s.id]; }).length; }

    root.innerHTML =
      '<div class="views">' +
        '<section id="sgOverview" class="view" tabindex="-1"></section>' +
        '<section id="sgAll" class="view hide" tabindex="-1"></section>' +
      "</div>" +
      '<div class="app hide" id="sgApp">' +
        '<aside class="side collapsed" id="sgSide">' +
          '<button class="btn ghost sm sideback" id="sgBackTop">' + icon("i-back", "s") + uiText("backToOverview") + "</button>" +
          '<p class="sidemod" id="sgSideMod"></p>' +
          '<button class="toggle" id="sgToggle" aria-expanded="false" aria-controls="sgNav">' +
            icon("i-menu") + uiText("jump") + "<span class=\"cnt\" id=\"sgCnt\"></span></button>" +
          '<div class="ptop"><div class="lab"><span id="sgPLab">' + uiText("progress") + "</span>" +
            '<span class="pct" id="sgPct"></span></div>' +
            '<div class="bar" id="sgBarWrap" role="progressbar" aria-valuemin="0" aria-valuemax="100"' +
            ' aria-valuenow="0" aria-label="' + esc(uiSay("skillsCompleted")) + '"><i id="sgBar"></i></div></div>' +
          '<div class="srch">' + icon("i-search", "s") +
            '<input id="sSearch" class="sg-search" type="search" placeholder="' + esc(UI.search) + '" aria-label="' + esc(UI.search) + '"></div>' +
          '<nav id="sgNav" aria-label="' + esc(uiSay("allSkills")) + '"></nav>' +
        "</aside>" +
        '<main id="sgMain"><div id="sgLessons"></div></main>' +
        '<p class="vh" id="sgLive" role="status" aria-live="polite"></p>' +
      "</div>" +
      '<div class="lbar hide" id="sgBar2"><div class="wrap">' +
        '<button class="markbtn" id="sgMark"><span class="box">' + icon("i-done") + "</span>" +
        '<span class="lab"><span data-edit="ui.mark">' + esc(UI.mark) + "</span>" +
        '<span class="hide" data-edit="ui.marked">' + esc(UI.marked) + "</span></span></button>" +
        '<span class="pos" id="sgPos"></span>' +
        '<div class="nav">' +
          '<button class="btn ghost" id="sgPrev">' + icon("i-prev", "s") + uiText("prev", "btxt") + "</button>" +
          '<button class="btn" id="sgNext">' + uiText("next", "btxt") + icon("i-next", "s") + "</button>" +
        "</div></div></div>";

    /* Ported into the intranet shell: the SPA can replace the root while one of this
       module's handlers is still queued, so a missing node is a no-op, not a crash. */
    var NOOP_EL = null;
    var $ = function (id) {
      var el = document.getElementById(id);
      if (el) return el;
      if (!NOOP_EL) {
        NOOP_EL = document.createElement("div");
        NOOP_EL.setAttribute("data-nostamp", "");
      }
      return NOOP_EL;
    };
    var liveT = null;
    function announce(msg) {
      var el = $("sgLive"); if (!el) return;
      clearTimeout(liveT); liveT = setTimeout(function () { el.textContent = msg; }, 450);
    }

    /* ---------- overview: seven module cards ----------
       Modules are the architecture; Starter/Core/Level-up became a badge and a filter.
       Nothing is locked — an open catalogue with one recommended default costs nothing
       and gating measurably annoys returning people (expertise reversal). */
    function segBar(m) {
      var t = byModule[m.id].length, dn = modDone(m);
      var seg = byModule[m.id].map(function (x, k) {
        return '<i class="' + (done[x.s.id] ? "on" : "") + '"' +
               (k ? "" : "") + "></i>";
      }).join("");
      return '<div class="seg" role="progressbar" aria-valuemin="0" aria-valuemax="' + t +
             '" aria-valuenow="' + dn + '" aria-valuetext="' + uiSay("ofSkillsDone", { n: dn, total: t }) +
             '" aria-label="' + esc(uiSay("moduleProgress", { title: m.title })) + '">' + seg + "</div>";
    }
    function idOf(id) { for (var k = 0; k < items.length; k++) if (items[k].id === id) return k; return -1; }
    function nextUp() {
      for (var k = 0; k < items.length; k++) if (!done[items[k].id]) return k;
      return 0;
    }
    /* The catalogue landing view. Everything above the grid is a tax on the one thing
       people came for, and attention decays steeply down a page (NN/g: 42% of viewing
       time falls in the top 20%, and a pixel just above the fold is read about twice as
       often as one just below it). So: one control row, then the grid. The recommended
       next step is the first cell rather than its own band, the task routes are chips
       rather than a second competing card system, and everything explanatory sits under
       the grid where it costs nothing. */
    function buildOverview() {
      var mods = data.modules || [], total = items.length;
      var dn = items.filter(function (s) { return done[s.id]; }).length;
      var ni = nextUp(), nm = modOf(ni);
      var totMin = mods.reduce(function (a, m) { return a + modMins(m); }, 0);
      var nPos = byModule[nm.id].map(function (x) { return x.i; }).indexOf(ni) + 1;
      var kk = dn === 0 ? "startHere" : (dn === total ? "review" : "continue");

      var h = '<div class="ov">' +
        '<div class="ovbar">' +
          '<div class="ov-search">' + icon("i-search", "s") +
            '<input id="ovSearch" class="sg-ovsearch" type="search" placeholder="' + esc(UI.search) +
            '" aria-label="' + esc(UI.search) + '"></div>' +
          /* Verb-phrase chips need no heading and no paragraph: the labels say what they
             are. Modules answer "teach me this tool"; a route answers "I have a flyer due". */
          ((data.paths || []).length
            ? '<ul class="chiprow" role="list" data-block-list="paths">' +
              data.paths.map(function (pt) {
                var ii = pt.items.map(idOf).filter(function (x) { return x >= 0; });
                var go = ii.filter(function (x) { return !done[items[x].id]; })[0];
                if (go == null) go = ii[0];
                var pdn = ii.filter(function (x) { return done[items[x].id]; }).length;
                return '<li data-block="path-' + esc(pt.id) + '"><button class="rchip" data-go="' + go +
                  '" title="' + esc(pt.blurb) + '">' + icon("i-next", "s") +
                  '<span data-edit="path.' + esc(pt.id) + '.label">' + esc(pt.label) + "</span>" +
                  '<b>' + (pdn ? pdn + "/" + ii.length : esc(pt.time)) + "</b></button></li>";
              }).join("") + "</ul>"
            : "") +
        "</div>" +
        '<ul class="mgrid" role="list" data-block-list="modules">' +
        /* The recommended next step is cell one: same footprint as a module, told apart by
           treatment rather than by size, so it costs no vertical space of its own. */
        '<li class="mcard next"><div class="mtop">' + icon("i-target") +
          '<span class="mnum"><span data-edit="ui.' + kk + '">' + esc(UI[kk]) + "</span></span></div>" +
          '<h3><a class="mlink" href="#' + esc(items[ni].id) + '" data-go="' + ni + '">' +
            "<span" + ek(items[ni], "title") + ">" + esc(items[ni].title) + "</span></a></h3>" +
          '<p class="mkick"><span data-edit="ui.module">' + esc(UI.module) + "</span> " + nm.n + " · " +
            '<span data-edit="mod.' + esc(nm.id) + '.title">' + esc(nm.title) + "</span></p>" +
          '<p class="mblurb"' + (dn === total ? ' data-edit="ui.allDone"' : "") + ">" +
            (dn === total ? esc(UI.allDone) : esc(items[ni].outcome || "")) + "</p>" +
          '<p class="mmeta">skill ' + nPos + " of " + byModule[nm.id].length + " · " +
            esc(items[ni].time) + "</p>" + segBar(nm) + "</li>";
      mods.forEach(function (m) {
        var t = byModule[m.id].length, mdn = modDone(m);
        var nxt = (byModule[m.id].filter(function (x) { return !done[x.s.id]; })[0] || byModule[m.id][0]).i;
        h += '<li class="mcard' + (mdn === t ? " done" : "") + '" data-block="mod-' + esc(m.id) + '">' +
          '<div class="mtop">' + icon(m.art || "i-core") +
            '<span class="mnum"><span data-edit="ui.module">' + esc(UI.module) + "</span> " + m.n + "</span>" +
            (mdn === t ? '<span class="mdone">' + icon("i-done", "s") + '<span data-edit="ui.done">' + esc(UI.done) + "</span></span>" : "") +
          "</div>" +
          '<h3><a class="mlink" href="#m/' + esc(m.id) + '" data-mod="' + esc(m.id) + '" data-go="' + nxt + '">' +
            '<span data-edit="mod.' + esc(m.id) + '.title">' + esc(m.title) + "</span></a></h3>" +
          '<p class="mkick" data-edit="mod.' + esc(m.id) + '.kicker">' + esc(m.kicker || "") + "</p>" +
          '<p class="mblurb" data-edit="mod.' + esc(m.id) + '.blurb">' + esc(m.blurb) + "</p>" +
          /* "min" WAS THE ONLY WORD ON THIS LINE NOBODY COULD REACH. The count, the tilde and the
             bullets are a computed run and stay one; the unit is copy, and it now carries a key
             of this module's own — ui.minutes, which is a row on the Skills Guide's tab in the
             sheet as well as a stamp on the page. One string, both routes, no new machinery. */
          '<p class="mmeta">' + t + ' <span data-edit="ui.skills">' + esc(UI.skills) + "</span> · ~" + modMins(m) +
            ' <span data-edit="ui.minutes">' + esc(UI.minutes || "min") + '</span> · <b>' + mdn + " / " + t +
            ' <span data-edit="ui.done">' + esc(UI.done) + "</span></b></p>" +
          segBar(m) + "</li>";
      });
      h += "</ul>" +
        '<div class="ov-foot">' +
          '<button class="btn ghost" id="sgSeeAll">' + icon("i-grid", "s") +
            '<span data-edit="ui.browse">' + esc(UI.browse) + "</span> (" + total + ")</button>" +
          /* A WHOLE SENTENCE ASSEMBLED FROM THREE COUNTS, and it existed nowhere as a string.
             data-edit-tpl and data-edit-vars are what editor.js already reads for this shape
             (isTpl/fillTpl): in edit mode a director sees the TEMPLATE with its placeholders and
             edits the words; on the way out it renders filled, so the counts stay computed and
             cannot be baked into a stored override. Same contract as app.js's edfb(). */
          (function () {
            var vars = { mods: mods.length, skills: total, mins: Math.round(totMin / 5) * 5 };
            var tpl = UI.total;
            var out = String(tpl).replace(/\{(\w+)\}/g, function (mm, k) {
              return vars[k] != null ? String(vars[k]) : mm;
            });
            return '<span class="ov-tot" data-edit="ui.total" data-edit-tpl="' + esc(tpl) +
              '" data-edit-vars="' + esc(JSON.stringify(vars)) + '">' + esc(out) + "</span>";
          })() +
        "</div>" +
        '<p class="ov-note" data-edit="ui.recommend">' + esc(UI.recommend) + "</p>" +
        (UI.access ? '<p class="access-note">' + icon("i-before") + '<span data-edit="ui.access">' +
          esc(UI.access) + "</span></p>" : "") +
        "</div>";
      $("sgOverview").innerHTML = h;
    }

    /* ---------- all skills: one card per skill, grouped by module ---------- */
    function buildAll() {
      var h = '<div class="ov"><div class="ov-head"><button class="btn ghost sm" id="sgBackOv">' +
        icon("i-back", "s") + uiText("backToOverview") + "</button>" +
        "<h2>" + (function () {
          /* CON-3 — the count in this heading is COMPUTED, filled from the template the
             same way the overview total line fills ui.total: data-edit-tpl carries the
             words a director edits, data-edit-vars the live count, so a stored override
             can never bake a stale number in. The frozen "40" went wrong silently the
             day a skill was added or retired. */
          var vars = { n: (data.items || []).length };
          var tpl = UI.allskills;
          var out = String(tpl).replace(/\{(\w+)\}/g, function (mm, k) {
            return vars[k] != null ? String(vars[k]) : mm;
          });
          return '<span data-edit="ui.allskills" data-edit-tpl="' + esc(tpl) +
            '" data-edit-vars="' + esc(JSON.stringify(vars)) + '">' + esc(out) + "</span>";
        })() + "</h2></div>";
      (data.modules || []).forEach(function (m) {
        h += '<section class="agroup" data-mod="' + esc(m.id) + '">' +
          '<h3 class="ah">' + icon(m.art || "i-core") + esc(m.n + ". ") +
          '<span data-edit="mod.' + esc(m.id) + '.title">' + esc(m.title) + "</span>" +
          ' <span class="ac">' + modDone(m) + "/" + byModule[m.id].length + "</span></h3>" +
          '<ul class="sgrid" role="list">' +
          byModule[m.id].map(function (x) {
            var lk = LEVEL_KEY[x.s.level] || "core";
            return '<li class="scard' + (done[x.s.id] ? " done" : "") + '" data-lvl="' + lk + '" data-i="' + x.i + '">' +
              '<h4><a class="slink" href="#' + esc(x.s.id) + '" data-go="' + x.i + '">' +
                "<span" + ek(x.s, "title") + ">" + esc(x.s.title) + "</span></a></h4>" +
              '<p class="sw"' + ek(x.s, "when") + ">" + esc(x.s.when || "") + "</p>" +
              '<p class="smeta"><span class="pill ' + lk + '">' +
                '<span data-edit="sg.level.' + lk + '.name">' + esc(x.s.level) + "</span></span>" +
              '<span class="chip">' + icon("i-clock") + esc(x.s.time) + "</span>" +
              (done[x.s.id] ? '<span class="sdone">' + icon("i-done", "s") + '<span data-edit="ui.done">' + esc(UI.done) + "</span></span>" : "") +
              "</p></li>";
          }).join("") + "</ul></section>";
      });
      h += "</div>";
      $("sgAll").innerHTML = h;
    }

    /* ---------- view switching ---------- */
    var view = "overview", lastCard = null, ovScroll = 0, cameFrom = "overview";
    function rerendered() {
      /* the editor applies overrides and stamps contenteditable once, at load. Any
         re-render silently reverts its work and leaves dead fields, so announce it. */
      /* Standalone preview: the bundled edit layer listens for this event.
         Intranet: the framework's forked editor exposes EDIT_LAYER.rescan() and does not
         listen, so call it directly when it is there. Both are safe to fire. */
      try {
        if (global.EDIT_LAYER && typeof global.EDIT_LAYER.rescan === "function") global.EDIT_LAYER.rescan();
      } catch (e) {}
      try { document.dispatchEvent(new CustomEvent("page:rerender")); } catch (e) {}
    }
    /* #sgMain lives inside the lesson container, so the overview and the catalogue shipped
       with no main landmark at all. Move the role to whichever view is actually showing. */
    function landmark(v) {
      ["sgOverview", "sgAll"].forEach(function (id) {
        var el = $(id); if (!el) return;
        if (v === id.replace("sg", "").toLowerCase() || (v === "overview" && id === "sgOverview") || (v === "all" && id === "sgAll")) {
          el.setAttribute("role", "main"); el.setAttribute("tabindex", "-1");
        } else el.removeAttribute("role");
      });
      var m = $("sgMain"); if (m) m.setAttribute("role", v === "lesson" ? "main" : "presentation");
    }
    function setView(v, opts) {
      opts = opts || {};
      if (view !== v && view !== "lesson") ovScroll = global.scrollY || 0;
      view = v;
      $("sgOverview").classList.toggle("hide", v !== "overview");
      $("sgAll").classList.toggle("hide", v !== "all");
      $("sgApp").classList.toggle("hide", v !== "lesson");
      $("sgBar2").classList.toggle("hide", v !== "lesson");
      document.body.classList.toggle("in-lesson", v === "lesson");
      landmark(v);
      if (v !== "lesson") {
        buildOverview(); if (v === "all") buildAll();
        wireCatalog(); rerendered();
        /* coming back from a lesson: put the page and the keyboard where they were */
        if (opts.restore) {
          global.scrollTo(0, ovScroll);
          if (lastCard && document.contains(lastCard)) lastCard.focus({ preventScroll: true });
          else $(v === "all" ? "sgAll" : "sgOverview").focus({ preventScroll: true });
        } else global.scrollTo(0, 0);
        announce(v === "all" ? uiSay("allskills", { n: (data.items || []).length }) : UI.overview);
      }
    }
    function wireCatalog() {
      Array.prototype.forEach.call(root.querySelectorAll("[data-go]"), function (b) {
        b.addEventListener("click", function (e) {
          e.preventDefault();
          lastCard = b;
          setView("lesson"); show(+b.getAttribute("data-go"));
        });
      });
      var ov = $("ovSearch");
      if (ov) {
        var run = function () {
          var q = ov.value.toLowerCase().trim();
          if (!q) return;
          var words = q.split(/\s+/).filter(Boolean).map(stem).filter(function (w) { return w.length > 1; });
          var best = -1, bs = -1;
          items.forEach(function (it, i) {
            if (!words.every(function (w) { return atWordStart(haystack(it), w); })) return;
            var sc = scoreOf(it, words);
            if (sc > bs) { bs = sc; best = i; }
          });
          if (best >= 0) { setView("lesson"); show(best); var f = $("sSearch"); if (f) f.value = ov.value; filter(q); }
          else announce(UI.empty);
        };
        ov.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); run(); } });
        ov.addEventListener("search", run);
      }
      var sa = $("sgSeeAll"); if (sa) sa.onclick = function () { cameFrom = "all"; setView("all"); location.hash = "all"; };
      var bo = $("sgBackOv"); if (bo) bo.onclick = function () { cameFrom = "overview"; setView("overview"); location.hash = "overview"; };
    }

    /* ---------- sidebar ---------- */
    function buildNav() {
      var html = "";
      (data.modules || []).forEach(function (m) {
        html += '<div class="grp mod" data-m="' + esc(m.id) + '">' + icon(m.art || "i-core") +
                "<span>" + esc(m.n + ". ") + '<span data-edit="mod.' + esc(m.id) + '.title">' + esc(m.title) + "</span></span>" +
                ' <span class="c" data-mc="' + esc(m.id) + '"></span></div>';
        byModule[m.id].forEach(function (x) {
          var k = LEVEL_KEY[x.s.level] || "core";
          html += '<button class="item" data-i="' + x.i + '" data-m="' + esc(m.id) + '" data-lvl="' + k +
            '" data-q="' + esc(haystack(x.s)) + '">' +
            '<span class="dot">' + icon("i-done") + "</span>" +
            '<span class="t"' + ek(x.s, "title") + ">" + esc(x.s.title) + "</span></button>";
        });
      });
      html += '<p class="noresult hide" id="sgNone" data-edit="ui.empty">' + esc(UI.empty) + "</p>";
      $("sgNav").innerHTML = html;
      Array.prototype.forEach.call($("sgNav").querySelectorAll(".item"), function (b) {
        b.onclick = function () {
          /* collapse first: closing the drawer changes the page height, so scrolling
             before it closes lands the lesson off-screen on a phone. */
          if (window.innerWidth <= 900) { $("sgSide").classList.add("collapsed"); $("sgToggle").setAttribute("aria-expanded", "false"); }
          show(+b.getAttribute("data-i"));
        };
      });
    }
    function scoreOf(s, words) {
      var t = (s.title || "").toLowerCase(), w = (s.when || "").toLowerCase();
      var sc = 0;
      var also = (s.also || []).join(" ").toLowerCase(), id = s.id.replace(/-/g, " ");
      words.forEach(function (x) {
        if (atWordStart(t, x) || atWordStart(id, x)) sc += 100;
        else if (atWordStart(also, x)) sc += 60;
        else if (atWordStart(w, x)) sc += 40;
        else if (atWordStart((s.steps || []).join(" ").toLowerCase(), x)) sc += 20;
        else if (s.rule && atWordStart((s.rule.body + " " + s.rule.title).toLowerCase(), x)) sc += 20;
        else if (s.notUse && atWordStart(s.notUse.toLowerCase(), x)) sc += 20;
        else sc += 1;
      });
      return sc;
    }
    function atWordStart(hay, w) {
      var i = hay.indexOf(w);
      while (i >= 0) {
        if (i === 0 || !/[a-z0-9]/.test(hay.charAt(i - 1))) return true;
        i = hay.indexOf(w, i + 1);
      }
      return false;
    }
    function filter(q) {
      var any = false;
      var words = q.split(/\s+/).filter(Boolean).map(stem).filter(function (w) { return w.length > 1; });
      Array.prototype.forEach.call($("sgNav").querySelectorAll(".item"), function (b) {
        var hay = b.getAttribute("data-q");
        var hit = !words.length || words.every(function (w) { return atWordStart(hay, w); });
        b.style.display = hit ? "" : "none"; if (hit) any = true;
      });
      Array.prototype.forEach.call($("sgNav").querySelectorAll(".grp"), function (g) {
        var mid = g.getAttribute("data-m");
        var vis = Array.prototype.some.call($("sgNav").querySelectorAll('.item[data-m="' + mid + '"]'),
          function (b) { return b.style.display !== "none"; });
        g.style.display = vis ? "" : "none";
      });
      /* Strongest match first — but only ever reordered *within* its own level group.
         Appending to the nav moves an item out from under its heading with no cheap way
         back, so every move is anchored to the group the lesson belongs to. */
      var nav = $("sgNav");
      (data.modules || []).forEach(function (m) {
        var group = Array.prototype.slice.call(nav.querySelectorAll('.item[data-m="' + m.id + '"]'));
        if (!group.length) return;
        var anchor = group[0].previousSibling;
        group.sort(words.length
          ? function (a, b) {
              var dd = scoreOf(items[+b.getAttribute("data-i")], words) - scoreOf(items[+a.getAttribute("data-i")], words);
              return dd || (+a.getAttribute("data-i") - +b.getAttribute("data-i"));
            }
          : function (a, b) { return +a.getAttribute("data-i") - +b.getAttribute("data-i"); });
        group.forEach(function (b) { anchor.parentNode.insertBefore(b, anchor.nextSibling); anchor = b; });
      });
      $("sgNone").classList.toggle("hide", any);
      var shown = Array.prototype.filter.call($("sgNav").querySelectorAll(".item"),
        function (b) { return b.style.display !== "none"; }).length;
      announce(q ? uiSay(shown === 1 ? "matchOne" : "matchMany", { n: shown }) : uiSay("showingAll", { n: items.length }));
    }
    function markNav() {
      var mid = modOf(idx).id;
      Array.prototype.forEach.call($("sgNav").querySelectorAll(".grp.mod"), function (g) {
        g.classList.toggle("here", g.getAttribute("data-m") === mid);
      });
      Array.prototype.forEach.call($("sgNav").querySelectorAll(".item"), function (b) {
        var i = +b.getAttribute("data-i");
        b.classList.toggle("on", i === idx);
        b.classList.toggle("done", !!done[items[i].id]);
        if (i === idx) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
      });
      centreNav();
    }
    /* Scroll the sidebar itself rather than calling scrollIntoView, which also scrolls
       the window and fights the lesson scroll. Deferred a frame because show() marks the
       nav before #sgApp comes out of display:none, and a hidden element has no offsets. */
    function centreNav() {
      var run = function () {
        var nav = $("sgNav"), cur = nav && nav.querySelector('.item[data-i="' + idx + '"]');
        if (!nav || !cur || !cur.offsetParent) return;
        var want = cur.offsetTop - nav.offsetTop - nav.clientHeight / 2 + cur.offsetHeight / 2;
        nav.scrollTop = Math.max(0, want);
      };
      run();
      if (global.requestAnimationFrame) global.requestAnimationFrame(run);
    }
    function progress() {
      var total = items.length, n = items.filter(function (s) { return done[s.id]; }).length;
      $("sgPct").textContent = n + " of " + total;
      var pct = total ? Math.round(n / total * 100) : 0;
      $("sgBar").style.width = pct + "%";
      var bw = $("sgBarWrap");
      bw.setAttribute("aria-valuenow", pct);
      bw.setAttribute("aria-valuetext", uiSay("ofSkillsDone", { n: n, total: total }));
      $("sgCnt").textContent = n + " of " + total + " done";
      (data.modules || []).forEach(function (m) {
        var el = $("sgNav").querySelector('.c[data-mc="' + m.id + '"]');
        if (el) el.textContent = modDone(m) + "/" + byModule[m.id].length;
      });
      var ev = new CustomEvent("skillsguide:progress", { detail: { moduleId: moduleId, done: n, total: total } });
      document.dispatchEvent(ev);
    }

    /* ---------- lessons ----------
       Every lesson is rendered once, up front, and navigation only toggles which one
       is shown. Three things depend on that: the edit layer applies its overrides at
       load (it has no re-render hook) and #anchor deep links resolve natively.
       Find-in-page still only reaches the open lesson, because display:none is not
       searchable — the in-page search box is what crosses the deck.
       Section order is fixed and identical in all 40 — that predictability is the
       look-up mechanism, so steps sit high and the screenshot sits below them.       */
    function ek(item, field) { return ' data-edit="sg.' + item.id + '.' + field + '"'; }

    function ruleHtml(s) {
      return '<div class="rule">' + icon("i-rule") + "<div>" +
        '<div class="rt"><span class="rlab" data-edit="ui.required">' + esc(UI.required) + "</span>" +
        '<h2 class="rtitle"' + ek(s, "rule.title") + ">" + esc(s.rule.title) + "</h2></div>" +
        "<p" + ek(s, "rule.body") + ">" + md(s.rule.body) + "</p></div></div>";
    }
    function lessonHtml(s, i) {
      var lk = LEVEL_KEY[s.level] || "core", h = "";
      /* Position is stated relative to the module, not to the deck of forty. Inside a
         module "3 of 5" is the number that answers "how much is left of this"; the
         running total lives in one place only, on the bottom bar, and says so. */
      var lm = modOf(i), lpos = byModule[lm.id].map(function (x) { return x.i; }).indexOf(i) + 1;
      h += '<div class="lhead">' +
           '<span class="pill ' + lk + '">' + icon(LEVEL_ICON[s.level]) +
           '<span data-edit="sg.level.' + lk + '.name">' + esc(s.level) + "</span></span>" +
           (s.time ? '<span class="chip">' + icon("i-clock") + esc(s.time) + "</span>" : "") +
           '<span class="of"><span data-edit="ui.module">' + esc(UI.module) + "</span> " + lm.n +
             " · " + lpos + " of " + byModule[lm.id].length + "</span></div>";

      h += '<article class="lesson" id="sk-' + esc(s.id) + '" tabindex="-1" data-block="lesson-' + esc(s.id) + '"' +
           ' aria-labelledby="sk-h-' + esc(s.id) + '">';
      /* WAVE1 item 8, 8 August 2026. All 40 lessons are built into #sgLessons at once (see the
         .map() above this function's call site) and only the current one is un-hidden by
         show() — so every lesson carried its own <h1>, all forty landing in the DOM together
         and on the one screen the outline is read from. Standing P2, DEFECTS.md.
         h2, not h1: this title's own subsections (Steps/Work/Check, ruleHtml()'s h2 above) are
         already h2, so a lesson title has nothing below it to outrank at h1, and nothing above
         it on this route renders a real h1 for it to nest under either. Visual size and weight
         come from .ltitle by class (skills-guide.css), not from the tag, so this changes
         nothing on screen — measured in ops/_probe_wave1.mjs. */
      h += '<h2 class="ltitle" id="sk-h-' + esc(s.id) + '"' + ek(s, "title") + ">" + esc(s.title) + "</h2>";
      if (s.outcome) h += '<p class="outcome"><b data-edit="ui.outcome">' + esc(UI.outcome) + "</b> " +
        "<span" + ek(s, "outcome") + ">" + esc(s.outcome) + "</span></p>";
      if (s.when) h += '<p class="block when">' + icon("i-when") +
        "<span>" + lab("when") + "<span" + ek(s, "when") + ">" + esc(s.when) + "</span></span></p>";
      if (s.before) h += '<p class="block before">' + icon("i-before") +
        "<span>" + lab("before") + "<span" + ek(s, "before") + ">" + esc(s.before) + "</span></span></p>";

      if (s.rule && s.rulePosition === "before") h += ruleHtml(s);
      h += '<h2 class="lh">' + icon("i-steps") + uiText("steps") + "</h2>";
      h += '<ol class="steps">' + (s.steps || []).map(function (t, n) {
        return "<li" + ek(s, "step" + (n + 1)) + ">" + md(t) + "</li>";
      }).join("") + "</ol>";

      if (s.rule && s.rulePosition !== "before") h += ruleHtml(s);

      if (s.notUse) h += '<p class="block notuse">' + icon("i-notuse") +
        "<span>" + lab("notuse") + "<span" + ek(s, "notUse") + ">" + esc(s.notUse) + "</span></span></p>";

      if (s.note) {
        var k = { note: "note", care: "care" }[s.note.kind] || "tip";
        var ico = { note: "i-note", care: "i-care", tip: "i-tip" }[k];
        h += '<p class="callout ' + k + '">' + icon(ico) + "<span>" +
             (s.note.title
               ? '<span class="bt"' + ek(s, "note.title") + ">" + esc(s.note.title) + "</span>"
               : lab(k === "note" ? "note" : "tip")) +
             "<span" + ek(s, "note") + ">" + esc(s.note.body) + "</span></span></p>";
      }

      if (s.example) h += '<figure class="shot" tabindex="0" role="button" aria-label="' + esc(uiSay("enlarge", { cap: s.example.cap || s.title })) + '" data-zoom="' +
        esc(s.example.img) + '" data-cap="' + esc(s.example.cap || "") + '">' +
        '<img src="' + esc(src(s.example.img)) + '" alt="" role="presentation"' + dim(s.example.img) +
        ' data-edit-img="sg.' + esc(s.id) + '.shot" loading="lazy" decoding="async">' +
        "<figcaption>" + icon("i-zoom") + "<span" + ek(s, "example.cap") + ">" + esc(s.example.cap || "") + "</span></figcaption></figure>";

      if (s.principle) {
        var p = (data.principles || []).filter(function (x) { return x.key === s.principle; })[0];
        if (p) h += '<p class="why">' + icon("i-why") + "<span><b>" +
          '<span data-edit="ui.why">' + esc(UI.why) + "</span> — " +
          '<span data-edit="sg.principle.' + esc(p.key) + '.name">' + esc(p.name) + "</span>:</b> " +
          '<span data-edit="sg.principle.' + esc(p.key) + '.bss">' + esc(p.bss) + "</span></span></p>";
      }
      /* The Try link's LABEL was keyed by the link's own URL — `sg.try.<url slug>` — so every
         lesson pointing at the same destination shared one edit key. Six lessons point at
         canva.badgersupports.org and two different labels sit under that one key ("Open the Team
         Canva" on five of them, "Open the Badger Supports Canva Team" on brand-kit), so a
         director editing either one silently rewrote the other: overrides are one flat global map.
         Found by gates/render.mjs's R5 check, 14 August 2026.

         The FIRST lesson in render order to use a URL keeps the old key, because an override a
         director has already saved is stored under it and re-keying it would orphan that edit.
         Every later lesson gets a per-lesson key in this file's own shape — ek() is
         `sg.<lesson id>.<field>` and the sibling attributes on this very anchor are
         `sg.<id>.try` (the link) and `sg.<id>.shot` (the image), so the label is
         `sg.<id>.try.label`. This is the label only; the href stays keyed as it was. */
      if (s.try) {
        var tslug = slug(s.try.url);
        var tkey = firstTry[tslug] === s.id ? "sg.try." + tslug : "sg." + s.id + ".try.label";
        h += '<div class="l-media"><a class="try" href="' + esc(s.try.url) + '" target="_blank" rel="noopener"' +
          ' data-edit-link="sg.' + esc(s.id) + '.try">' + icon("i-try", "s") +
          '<span data-edit="' + esc(tkey) + '">' + esc(s.try.label) + "</span></a></div>";
      }

      if (s.work && s.work.length) {
        h += '<section class="work"><h2 class="lh">' + icon("i-work") + uiText("work") + "</h2>" +
          '<p class="sub" data-edit="ui.worksub">' + esc(UI.worksub) + "</p>" +
          '<div class="row" data-block-list="work-' + esc(s.id) + '">' +
          s.work.map(function (w, n) {
            return '<figure class="' + (w.wide ? "wide" : "") + '" tabindex="0" role="button" aria-label="' +
              esc(uiSay("enlarge", { cap: w.cap || uiSay("workCap") })) + '" data-block="work-' +
              esc(s.id) + "-" + n + '" data-zoom="' + esc(w.img) + '" data-cap="' + esc(w.cap || "") + '">' +
              '<img src="' + esc(src(w.img)) + '" alt="" role="presentation"' + dim(w.img) +
              ' data-edit-img="sg.' + esc(s.id) + ".work" + n + '" loading="lazy" decoding="async">' +
              '<figcaption data-edit="sg.work.' + esc(slug(w.img)) + '.cap">' + esc(w.cap || "") + "</figcaption></figure>";
          }).join("") + "</div></section>";
      }
      if (s.mcq) h += '<div class="checkslot" data-i="' + i + '"></div>';
      return h + "</article>";
    }

    function buildLessons() {
      $("sgLessons").innerHTML = items.map(function (s, i) {
        return '<section class="lwrap hide" data-l="' + i + '">' + lessonHtml(s, i) + "</section>";
      }).join("");
      items.forEach(function (s, i) {
        if (s.mcq) renderCheck(s, $("sgLessons").querySelector('.checkslot[data-i="' + i + '"]'));
      });
      bindZoom($("sgLessons"));
    }

    var firstPaint = true, priming = false;
    function show(i, fromHistory) {
      idx = Math.max(0, Math.min(items.length - 1, i));
      Array.prototype.forEach.call($("sgLessons").querySelectorAll(".lwrap"), function (el, n) {
        el.classList.toggle("hide", n !== idx);
      });
      var wrap = $("sgLessons").querySelector('.lwrap[data-l="' + idx + '"]');
      var art = wrap.querySelector(".lesson");
      art.classList.toggle("done", !!done[items[idx].id]);
      $("sgPrev").disabled = idx === 0;
      $("sgNext").disabled = idx === items.length - 1;
      $("sgPos").innerHTML = (idx + 1) + " of " + items.length +
        ' <span data-edit="ui.overall">' + esc(UI.overall) + "</span>";
      var mm = modOf(idx);
      var sm = $("sgSideMod");
      if (sm) sm.innerHTML = '<b><span data-edit="ui.module">' + esc(UI.module) + "</span> " + mm.n + "</b> " +
        '<span data-edit="mod.' + esc(mm.id) + '.title">' + esc(mm.title) + "</span>" +
        ' <span class="c">' + modDone(mm) + "/" + byModule[mm.id].length + "</span>";
      var cm = document.getElementById("crumbMod");
      if (cm) cm.innerHTML = '<span class="sep" aria-hidden="true">\u203a</span>' +
        '<span data-edit="ui.module">' + esc(UI.module) + "</span> " + mm.n + " · " +
        '<span data-edit="mod.' + esc(mm.id) + '.title">' + esc(mm.title) + "</span>";
      updateMark(); markNav(); rerendered();
      /* On first paint leave the reader at the top: the hero says how to use the guide.
         After that, land on the lesson — that is the look-up path. */
      if (!firstPaint) {
        /* the catalogue collapses out of flow on the way in, so settle the layout first */
        var calm = global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var go = function () {
          if (wrap.scrollIntoView) wrap.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
        };
        go();
        if (global.requestAnimationFrame) global.requestAnimationFrame(function () { global.requestAnimationFrame(go); });
        setTimeout(go, 120);
        art.focus({ preventScroll: true });
        announce(items[idx].title + ", " + UI.module + " " + mm.n + ", " +
          (byModule[mm.id].map(function (x) { return x.i; }).indexOf(idx) + 1) +
          " of " + byModule[mm.id].length);
      }
      /* any route into a lesson puts the page in lesson mode, however it was reached */
      if (view !== "lesson") { if (view !== "lesson") ovScroll = global.scrollY || 0; view = "lesson"; }
      $("sgApp").classList.remove("hide");
      $("sgBar2").classList.remove("hide");
      $("sgOverview").classList.add("hide");
      $("sgAll").classList.add("hide");
      document.body.classList.add("in-lesson");
      landmark("lesson");
      centreNav();
      /* never write history while priming — it clobbers the hash the visitor arrived on */
      if (history.pushState && !fromHistory && !priming) {
        history[firstPaint ? "replaceState" : "pushState"](null, "", "#" + items[idx].id);
      }
      firstPaint = false;
    }

    /* quick check: both states teach, neither scores */
    function renderCheck(s, c) {
      c.innerHTML = '<div class="check"><h2 class="qh">' + icon("i-check") + uiText("check") + "</h2>" +
        '<p class="q"' + ek(s, "mcq.q") + ">" + esc(s.mcq.q) + "</p>" +
        s.mcq.options.map(function (o, i) {
          return '<button class="opt" data-o="' + i + '">' +
            icon("i-done", "s mark-right") + icon("i-close", "s mark-wrong") +
            "<span" + ek(s, "mcq.opt" + i) + ">" + esc(o) + "</span></button>";
        }).join("") +
        '<div class="explain hide"></div>' +
        '<div class="msrc"><span' + ek(s, "mcq.why") + ">" + esc(s.mcq.why) + "</span>" +
        "<span" + ek(s, "mcq.whyWrong") + ">" + esc(s.mcq.whyWrong || s.mcq.why) + "</span></div>" +
        (api && api.refHTML ? api.refHTML(s.id, s.mcq.q) : "") + "</div>";
      var opts = c.querySelectorAll(".opt"), ex = c.querySelector(".explain");
      Array.prototype.forEach.call(opts, function (b) {
        b.onclick = function () {
          var ok = +b.getAttribute("data-o") === s.mcq.answer;
          /* A wrong pick marks the wrong pick and nothing else. Revealing the correct
             option here handed the answer to anyone who guessed once, which made every
             later attempt a reading exercise. `whyWrong` carries the reasoning instead,
             and the other options stay live so the next try is a real one. */
          b.classList.add(ok ? "right" : "wrong");
          b.disabled = true;
          /* read the answer copy back out of the DOM so an edit to it shows immediately */
          var srcs = c.querySelectorAll(".msrc > span");
          ex.innerHTML = '<span class="verdict ' + (ok ? "yes" : "no") + '">' +
            icon(ok ? "i-done" : "i-close", "s") + '<span data-edit="ui.' + (ok ? "verdictYes" : "verdictNo") + '">' + esc(uiSay(ok ? "verdictYes" : "verdictNo")) + "</span></span>" +
            "<span>" + md2(srcs[ok ? 0 : 1].textContent) + "</span>";
          ex.classList.remove("hide");
          /* Compose from the parts rather than from ex.textContent: the rendered verdict
             badge and the explanation sit in adjacent spans with no whitespace between
             them, so reading the container back gave "Not the answerMy Drive and…". */
          announce(uiSay(ok ? "verdictYes" : "verdictNo") + ". " + srcs[ok ? 0 : 1].textContent.trim() +
            (ok ? "" : " " + uiSay("tryAgain")));
          if (ok) {
            Array.prototype.forEach.call(opts, function (o) { o.disabled = true; });
            ex.setAttribute("tabindex", "-1"); ex.focus({ preventScroll: true });
          } else {
            var rest = c.querySelectorAll(".opt:not([disabled])");
            if (rest.length) rest[0].focus({ preventScroll: true });
          }
        };
      });
    }

    /* ---------- lightbox ---------- */
    function bindZoom(scope) {
      Array.prototype.forEach.call(scope.querySelectorAll("[data-zoom]"), function (el) {
        var open = function () {
          if (document.body.classList.contains("el-editing")) return;   // the editor owns clicks
          /* read the live <img>, not the build-time filename, so a replaced image
             zooms to the new picture rather than the one it replaced */
          var im = el.tagName.toLowerCase() === "img" ? el : el.querySelector("img");
          openLb((im && (im.currentSrc || im.getAttribute("src"))) || src(el.getAttribute("data-zoom")),
                 el.getAttribute("data-cap"), true);
        };
        el.onclick = open;
        el.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } };
      });
    }
    var lastFocus = null;
    function openLb(name, cap, isUrl) {
      closeLb(); lastFocus = document.activeElement;
      var d = document.createElement("div");
      d.className = "lb sg-lb"; d.id = "sgLb"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true");
      d.setAttribute("aria-label", cap || uiSay("enlarged"));
      d.innerHTML = '<button class="x" aria-label="' + esc(uiSay("close")) + '">' + icon("i-close") + '</button><img src="' + esc(isUrl ? name : src(name)) +
        '" alt="' + esc(cap || "") + '">' + (cap ? '<p class="cap">' + esc(cap) + "</p>" : "");
      d.onclick = closeLb;
      document.body.appendChild(d);
      var xb = d.querySelector(".x");
      xb.focus();
      d.addEventListener("keydown", function (e) { if (e.key === "Tab") { e.preventDefault(); xb.focus(); } });
    }
    function closeLb() {
      var d = $("sgLb");
      if (d) { d.remove(); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
    }

    /* ---------- completion ---------- */
    function updateMark() {
      var s = items[idx], on = !!done[s.id], b = $("sgMark");
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var labs = b.querySelectorAll(".lab > span");
      labs[0].classList.toggle("hide", on); labs[1].classList.toggle("hide", !on);
      var art = $("sgLessons").querySelector('.lwrap[data-l="' + idx + '"] .lesson');
      if (art) art.classList.toggle("done", on);
    }
    function toggle() {
      var s = items[idx], next = !done[s.id];
      if (next) done[s.id] = true; else delete done[s.id];
      updateMark(); markNav(); progress();
      var ndone = items.filter(function (x) { return done[x.id]; }).length;
      announce(uiSay(next ? "markedDone" : "markedNotDone", { title: s.title, n: ndone, of: items.length }));
      if (api && api.setCompleted) {
        try {
          var r = api.setCompleted(s.id, next);
          if (r && r.catch) r.catch(function () {});
        } catch (e) {}
      }
    }

    /* ---------- wiring ---------- */
    buildNav();
    buildLessons();
    /* If an editor retitles or rewords a lesson, the search index has to follow.
       Cheap and correct: recompute from the rendered lesson on the next search. */
    document.addEventListener("input", function (e) {
      if (!e.target || !e.target.getAttribute || !e.target.getAttribute("data-edit")) return;
      var wrap = e.target.closest && e.target.closest(".lwrap");
      if (!wrap) return;
      var i = +wrap.getAttribute("data-l");
      var btn = $("sgNav").querySelector('.item[data-i="' + i + '"]');
      if (btn) btn.setAttribute("data-q", (wrap.textContent || "").toLowerCase().replace(/\s+/g, " "));
    });
    $("sgPrev").onclick = function () { show(idx - 1); };
    $("sgNext").onclick = function () { show(idx + 1); };
    $("sgMark").onclick = toggle;
    $("sgToggle").onclick = function () {
      var c = $("sgSide").classList.toggle("collapsed");
      $("sgToggle").setAttribute("aria-expanded", c ? "false" : "true");
    };
    $("sSearch").oninput = function () { filter(this.value.toLowerCase().trim()); };
    document.addEventListener("keydown", function (e) {
      if (e.target && e.target.closest && e.target.closest("dialog[open]")) return;   // a pop-up over the guide owns its keys
      if (e.key === "Escape") return closeLb();
      if ($("sgLb")) return;                                        // lightbox owns the keyboard
      if (/input|select|textarea/i.test(e.target.tagName || "")) return;
      if (e.target.isContentEditable || (e.target.closest && e.target.closest("[contenteditable=true]"))) return;
      if (e.key === "ArrowRight") show(idx + 1);
      if (e.key === "ArrowLeft") show(idx - 1);
    });

    function toHash(forced) {
      var h = forced != null ? forced : (global.location.hash || "").slice(1);
      if (!h) return setView("overview", { restore: true });
      if (h === "all") return setView("all", { restore: true });
      if (h.indexOf("m/") === 0) {
        var m = (data.modules || []).filter(function (x) { return x.id === h.slice(2); })[0];
        if (m) { setView("lesson"); show(byModule[m.id][0].i, true);
                 if (history.replaceState) history.replaceState(null, "", "#m/" + m.id);
                 return; }
      }
      var hit = -1;
      items.forEach(function (s, i) { if (s.id === h) hit = i; });
      if (hit >= 0) { setView("lesson"); if (hit !== idx) show(hit, true); return; }
      /* An id we do not recognise: a renamed skill, a typo, a bookmark from an older
         build. Land on the overview and say so, rather than on whatever lesson the
         deck happened to be primed to, which looks like the link worked. */
      setView("overview", { restore: true });
      if (UI.badLink) announce(UI.badLink);
    }
    /* the listener passes an Event; toHash takes an optional string, so wrap it */
    var onRoute = function () { toHash(); };
    global.addEventListener("hashchange", onRoute);
    global.addEventListener("popstate", onRoute);
    buildOverview();
    var hash = (global.location && global.location.hash || "").slice(1);
    priming = true;
    show(0); progress();            // prime the lesson view without showing it
    priming = false; firstPaint = true;
    /* priming leaves the deck in lesson view; reset before routing so a hash that
       resolves to nothing cannot inherit it */
    setView("overview");
    if (hash) toHash(hash);
    /* firstPaint means "this is the landing render": it suppresses the scroll, the focus
       move and the announcement, and writes history with replaceState. Leaving it armed
       past init meant the visitor's FIRST click was treated as the landing render, so
       clicking a module card silently opened a lesson with focus still on <body>. */
    firstPaint = false;
    $("sgBackTop").onclick = function () {
      setView(cameFrom, { restore: true });
      location.hash = cameFrom === "all" ? "all" : "overview";
    };
    return { show: show, goTo: function (id) { items.forEach(function (s, i) { if (s.id === id) show(i); }); } };
  }

  global.SkillsGuide = { mount: mount, icon: icon, ICONS: ICONS };
})(window);
