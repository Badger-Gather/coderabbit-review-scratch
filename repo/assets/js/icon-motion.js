/* Connect/SPILL icon parts. Classic, dependency-free, and deliberately independent of sign-in.
 * Only shipped, named artwork is adapted. Unknown/custom SVGs stay as drawn. Native events
 * are never prevented or delayed; post-dispatch lookup also handles password toggles which
 * replace their icon and image-editor buttons which stop propagation. */
(function (root) {
  "use strict";
  var BSI = root.BSI = root.BSI || {}, NS = "http://www.w3.org/2000/svg";
  var HINT = "bsi_explicit_motion", prepared = new WeakMap(), icons = new Set(), logos = new Map();
  var shapes = new Map(), catalogSource = new Map();
  var defaults = new Set(), logoHelloPlayed = false, provider = null, observer, intersection;
  /* ANIM-NARROW, 12 November 2026 (owner ruling). An icon animation may start only when
     (a) the icon first becomes visible this session — once per icon slot, however often
     the view re-renders — or (b) the pointer enters, or keyboard focus lands on, THAT icon
     itself. The old press handler, which played every icon inside whatever control was
     pressed, is gone: clicking around no longer sets anything off. STATIC_ICONS never
     animate at all — the artwork is a label (navigation, settings, link and card glyphs)
     and a label does not need to move. The per-icon inventory and reasons live in
     CONNECT-ANIM-NARROW-HANDOFF-2026-11-12.md; every entry is veto-able there. */
  var playedSlots = new Set(), sighted = new WeakSet(), sparkleFx = new Map(), sight = null, hoverIcon = null;
  var STATIC_ICONS = new Set([
    "sprite:home",
    "sprite:star",
    "sprite:mail",
    "sprite:mic",
    "sprite:instagram",
    "sprite:linkedin",
    "sprite:link",
    "sprite:book",
    "sprite:user",
    "sprite:users",
    "sprite:plus",
    "sprite:minus",
    "sprite:list",
    "sprite:tree",
    "sprite:fit",
    "sprite:shield",
    "sprite:search",
    "sprite:ext",
    "sprite:key",
    "sprite:chart",
    "sprite:logout",
    "sprite:pencil",
    "sprite:image",
    "sprite:close",
    "sprite:phone",
    "sprite:clock",
    "sprite:arrow",
    "sprite:arrow-up",
    "sprite:arrow-down",
    "sprite:grip",
    "sprite:calendar",
    "sprite:pin",
    "sprite:heart",
    "sprite:briefcase",
    "sprite:gear",
    "sprite:sliders",
    "sprite:quiz",
    "sprite:compass",
    "sprite:trophy",
    "sprite:bag",
    "sprite:help",
    "sprite:coin",
    "sprite:grid",
    "sprite:chev-l",
    "sprite:chev-r",
    "sprite:chev-d",
    "sprite:flag",
    "editor:arrow-right",
    "editor:arrow-left",
    "editor:arrow-up",
    "editor:arrow-down",
    "editor:close",
    "editor:plus",
    "editor:minus",
    "editor:search",
    "editor:mail",
    "editor:phone",
    "editor:map-pin",
    "editor:calendar",
    "editor:clock",
    "editor:user",
    "editor:users",
    "editor:heart",
    "editor:star",
    "editor:info",
    "editor:external",
    "editor:link",
    "editor:edit",
    "editor:settings",
    "editor:home",
    "editor:chat",
    "editor:doc",
    "editor:lightbulb",
    "skills:when",
    "skills:before",
    "skills:steps",
    "skills:tip",
    "skills:note",
    "skills:rule",
    "skills:notuse",
    "skills:why",
    "skills:try",
    "skills:work",
    "skills:target",
    "skills:clock",
    "skills:search",
    "skills:zoom",
    "skills:prev",
    "skills:next",
    "skills:starter",
    "skills:core",
    "skills:levelup",
    "skills:menu",
    "skills:close",
    "skills:camera",
    "skills:care",
    "skills:build",
    "skills:ship",
    "skills:detail",
    "skills:grid",
    "skills:back",
    "skills:home",
    "direct:image",
    "direct:calendar",
    "direct:pencil",
  ]);
  var query = root.matchMedia ? root.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var enabled = false, pending = false, started = false;
  function ms(name) { var s = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return (parseFloat(s) || 0) * (/ms$/.test(s) ? 1 : 1000); }
  function explicitHint() { try { var h = JSON.parse(localStorage.getItem(HINT)); return h && h.v === 1 && typeof h.motion === "boolean" && typeof h.calm === "boolean" ? h.motion && !h.calm : false; } catch (e) { return false; } }
  function allowed() { return !(query && query.matches) && (provider ? !!provider() : explicitHint()); }
  function invalidateHint() { try { localStorage.removeItem(HINT); } catch (e) {} sync(); }
  function remember(motion, calm) { try { localStorage.setItem(HINT, JSON.stringify({ v: 1, motion: !!motion, calm: !!calm })); } catch (e) {} sync(); schedule(); }
  function group() { return document.createElementNS(NS, "g"); }

  /* SVG subpaths retain absolute endpoints, including relative m after a closed path. Filled
   * compound paths are NEVER split: their winding/holes and original transforms stay intact. */
  function subpaths(d) {
    var t = String(d).match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) || [];
    var arity = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 }, i = 0, cmd, x = 0, y = 0, sx = 0, sy = 0, parts = [], p = "";
    function flush() { if (p) parts.push(p); p = ""; }
    while (i < t.length) {
      if (/^[a-z]$/i.test(t[i])) cmd = t[i++];
      if (!cmd) return [d];
      var c = cmd.toUpperCase(), rel = cmd !== c, n = arity[c];
      if (c === "Z") { p += "Z"; x = sx; y = sy; cmd = null; continue; }
      if (!n || i + n > t.length || /^[a-z]$/i.test(t[i])) return [d];
      var a = t.slice(i, i += n).map(Number), ox = x, oy = y;
      if (a.some(function (v) { return !isFinite(v); })) return [d];
      if (c === "H") { x = a[0] + (rel ? x : 0); a = [x]; }
      else if (c === "V") { y = a[0] + (rel ? y : 0); a = [y]; }
      else if (c === "A") { if (rel) { a[5] += x; a[6] += y; } x = a[5]; y = a[6]; }
      else { for (var j = 0; j < n; j += 2) if (rel) { a[j] += ox; a[j + 1] += oy; } x = a[n - 2]; y = a[n - 1]; }
      if (c === "M") { flush(); sx = x; sy = y; cmd = rel ? "l" : "L"; }
      p += c + a.join(" ");
    }
    flush(); return parts.length ? parts : [d];
  }

  function shapeSignature(node) {
    var tags = "path,rect,circle,ellipse,line,polyline,polygon,g,use";
    return Array.from(node.querySelectorAll(tags)).filter(function (n) { return !n.closest("[data-im-whole]"); }).map(function (n) {
      var attrs = ["d","points","x","y","width","height","rx","ry","cx","cy","r","x1","x2","y1","y2","transform","fill-rule","clip-rule","href"];
      return n.tagName.toLowerCase() + attrs.filter(function (a) { return n.hasAttribute(a); }).map(function (a) { return a + "=" + n.getAttribute(a); }).join("|");
    }).join(";");
  }
  function registerCatalog(family, catalog) {
    Object.keys(catalog).forEach(function (name) {
      var key = family + ":" + name.replace(/^i-/, ""), html = catalog[name];
      if (catalogSource.get(key) === html) return;
      catalogSource.set(key, html);
      var doc = new DOMParser().parseFromString(html.indexOf("<svg") >= 0 ? html : '<svg xmlns="http://www.w3.org/2000/svg">' + html + "</svg>", "image/svg+xml");
      if (!doc.querySelector("parsererror")) shapes.set(family + ":" + name.replace(/^i-/, ""), shapeSignature(doc.documentElement));
    });
    schedule();
  }
  /* Clean CURRENT semantic values for the existing editor's snapshots, duplicate and
   * export. No cached starting markup is substituted, so manual edits are retained. */
  function cleanClone(node) {
    var copy = node.cloneNode(true), sourceSvgs = node.matches && node.matches("svg") ? [node] : Array.from(node.querySelectorAll("svg"));
    var copySvgs = copy.matches && copy.matches("svg") ? [copy] : Array.from(copy.querySelectorAll("svg"));
    sourceSvgs.forEach(function (svg, i) {
      var s = prepared.get(svg), dest = copySvgs[i]; if (!s || !dest || !s.all) return;
      s.originals.forEach(function (original, j) {
        var n = dest.children[Array.from(svg.children).indexOf(original)]; if (!n) return;
        if (s.visibility[j][0]) n.style.setProperty("visibility", s.visibility[j][0], s.visibility[j][1]); else n.style.removeProperty("visibility");
        if (!s.visibility[j][2] && !n.getAttribute("style")) n.removeAttribute("style");
      });
      Array.from(dest.children).forEach(function (n) { if (n.hasAttribute("data-im-whole")) n.remove(); });
      ["data-im-ready","data-im-recipe","data-im-reference","data-im-played"].forEach(function (a) { dest.removeAttribute(a); });
    });
    copy.querySelectorAll(".im-logo-stage,.im-logo-play").forEach(function (n) { n.remove(); });
    var marked = Array.from(copy.querySelectorAll(".im-logo-parent,.im-logo-original,.im-logo-active"));
    if (copy.matches && copy.matches(".im-logo-parent,.im-logo-original,.im-logo-active")) marked.push(copy);
    marked.forEach(function (n) { n.classList.remove("im-logo-parent","im-logo-original","im-logo-active"); });
    return copy;
  }
  var aliases = {
    "arrow-right": "arrow", "arrow-left": "left", "map-pin": "pin", external: "ext", edit: "pencil", settings: "gear",
    when: "clock", before: "key", steps: "steps", tip: "lightbulb", note: "info", rule: "shield-check", notuse: "ban", why: "compass", try: "ext", work: "image", done: "check", prev: "left", next: "arrow", back: "left", care: "heart", detail: "rays", menu: "menu"
  };
  var spriteNames = "home star mail mic instagram linkedin link book user users plus minus list tree fit shield check search ext key chart copy logout download upload eye eye-off bell pencil image close phone clock arrow arrow-up arrow-down grip calendar pin heart briefcase gear sliders quiz compass trophy bag help coin grid chev-l chev-r chev-d flag".split(" ");
  var editorNames = "arrow-right arrow-left arrow-up arrow-down check close plus minus search mail phone map-pin calendar clock user users heart star info alert download upload external link edit settings home chat doc lightbulb".split(" ");
  var skillsNames = "when before steps tip note rule notuse why try work check done target clock search zoom prev next starter core levelup menu close camera care brand build ship detail grid back home".split(" ");
  function identity(el) {
    var k = el.getAttribute("data-im-key"), use = el.querySelector && el.querySelector("use");
    if (k && STATIC_ICONS.has(k)) return null;
    if (!k && use) { var href = use.getAttribute("href") || use.getAttribute("xlink:href") || ""; if (/^#i-/.test(href)) k = "sprite:" + href.slice(3); }
    if (!k) return null;
    var a = k.split(":"), name = a[1], family = a[0], valid = family === "sprite" ? spriteNames : family === "editor" ? editorNames : family === "skills" ? skillsNames : ["calendar", "pencil", "share", "image", "eye", "eye-off", "sparkle"];
    if (valid.indexOf(name) < 0) return null;
    if (family === "sprite") {
      if (!use || use.parentElement !== el || (use.getAttribute("href") || use.getAttribute("xlink:href")) !== "#i-" + name) return null;
      /* A custom use may reposition or repaint its symbol. Only the shipped href-only
         binding can be expanded without changing that artwork during a press. */
      if (Array.from(use.attributes).some(function (a) { return a.name !== "href" && a.name !== "xlink:href"; })) return null;
      if (Array.from(el.children).some(function (n) { return n !== use && !/^(title|desc)$/i.test(n.tagName); })) return null;
      if (el.hasAttribute("viewBox") && el.getAttribute("viewBox") !== "0 0 24 24") return null;
    } else if (name !== "sparkle" && (!shapes.has(k) || shapes.get(k) !== shapeSignature(el))) return null;
    var recipe = family === "skills" && name === "check" ? "clipboard" : (aliases[name] || name);
    return { key: k, recipe: recipe, family: family, name: name, use: use };
  }
  function prepare(el) {
    if (prepared.has(el)) return prepared.get(el);
    if (el.closest("symbol, defs, .im-logo-stage") || !el.isConnected) return null;
    var id = identity(el); if (!id) return null;
    var all = group(), source = group(), parts = [], originals = [];
    all.setAttribute("data-im-whole", ""); all.setAttribute("aria-hidden", "true"); all.style.visibility = "hidden"; source.setAttribute("data-im-source", ""); all.appendChild(source);
    if (id.use) {
      var sym = document.getElementById((id.use.getAttribute("href") || id.use.getAttribute("xlink:href")).slice(1));
      if (!sym || sym.tagName.toLowerCase() !== "symbol") return null;
      Array.from(sym.attributes).forEach(function (a) { if (a.name !== "id" && a.name !== "viewBox") source.setAttribute(a.name, a.value); });
      if (!el.hasAttribute("viewBox")) el.setAttribute("viewBox", sym.getAttribute("viewBox") || "0 0 24 24");
      Array.from(sym.childNodes).forEach(function (n) { source.appendChild(n.cloneNode(true)); });
      /* The original is the exact idle drawing and remains an event target. */
      originals.push(id.use); el.appendChild(all);
    } else {
      Array.from(el.children).forEach(function (n) { if (["title", "desc"].indexOf(n.tagName.toLowerCase()) < 0) { originals.push(n); source.appendChild(n.cloneNode(true)); } });
      el.appendChild(all);
    }
    source.querySelectorAll("[id]").forEach(function (n) { n.removeAttribute("id"); });
    Array.from(source.querySelectorAll("path")).forEach(function (node) {
      if (getComputedStyle(node).fill !== "none" || getComputedStyle(node).stroke === "none") return;
      var ds = subpaths(node.getAttribute("d")); if (ds.length < 2) return;
      var keep = group(); /* preserve inherited transform once, rather than on every subpath */
      if (node.hasAttribute("transform")) keep.setAttribute("transform", node.getAttribute("transform"));
      ds.forEach(function (d) { var n = node.cloneNode(false); n.removeAttribute("id"); n.removeAttribute("transform"); n.setAttribute("d", d); keep.appendChild(n); });
      node.replaceWith(keep);
    });
    Array.from(source.querySelectorAll("path,rect,circle,ellipse,line,polyline,polygon")).forEach(function (n, i) {
      var part = group(); part.setAttribute("data-im-part", String(i)); n.before(part); part.appendChild(n); parts.push(part);
    });
    var s = { el: el, id: id, all: all, parts: parts, originals: originals, visibility: originals.map(function (n) { return [n.style.getPropertyValue("visibility"), n.style.getPropertyPriority("visibility"), n.hasAttribute("style")]; }), effects: new Set(), generation: 0 };
    prepared.set(el, s); icons.add(s); el.setAttribute("data-im-ready", id.key); el.setAttribute("data-im-recipe", id.recipe);
    return s;
  }
  function rest(s) {
    if (!s.all) return;
    s.all.style.visibility = "hidden";
    s.originals.forEach(function (n, i) { if (s.visibility[i][0]) n.style.setProperty("visibility", s.visibility[i][0], s.visibility[i][1]); else n.style.removeProperty("visibility"); });
  }
  function cancel(s) { s.generation++; s.effects.forEach(function (a) { a.cancel(); }); s.effects.clear(); rest(s); }
  function effect(s, el, frames, scale, origin, token, delay, easing) {
    if (!el || !enabled || !s.el.isConnected || !el.animate) return;
    if (origin) el.style.transformOrigin = origin;
    frames = frames.map(function (frame) { return Object.assign({ easing: easing || "cubic-bezier(.2,.7,.3,1)" }, frame); });
    var a = el.animate(frames, { duration: ms(token || "--dur-icon") * (scale || 1), easing: "linear", delay: delay ? ms(delay) : 0, fill: "backwards" });
    s.effects.add(a); a.onfinish = a.oncancel = function () { s.effects.delete(a); if (!s.effects.size) rest(s); };
  }
  /* The matching SPILL families below retain the source's phases, opacity, easing and
   * whole/part distinction. Only the selectors adapt to Connect's existing geometry. */
  var refFrames = {
    talk: [[0,"none"],[.3,"scale(1.06,.94)"],[.6,"scale(.97,1.04)"],[1,"none"]],
    dot: [[0,"none"],[.3,"translateY(-3.5px)"],[.55,"translateY(.6px)"],[.75,"translateY(-1.2px)"],[1,"none"]],
    flap: [[0,"none"],[.35,"scaleY(-.9)"],[.6,"scaleY(-.9)"],[1,"none"]],
    buzz: [[0,"none"],[.1,"translateX(-1.5px) rotate(-6deg)"],[.2,"translateX(1.5px) rotate(6deg)"],[.3,"translateX(-1.5px) rotate(-6deg)"],[.4,"translateX(1.5px) rotate(6deg)"],[.5,"translateX(-1.5px) rotate(-6deg)"],[.6,"translateX(1.5px) rotate(6deg)"],[.7,"translateX(-1.5px) rotate(-6deg)"],[.8,"translateX(1.5px) rotate(6deg)"],[1,"none"]],
    beat: [[0,"none"],[.2,"scale(1.2)"],[.4,"scale(.95)"],[.6,"scale(1.12)"],[1,"none"]],
    star: [[0,"rotate(0deg) scale(1)"],[.5,"rotate(72deg) scale(1.3)"],[1,"rotate(144deg) scale(1)"]],
    page: [[0,"none"],[.45,"scaleX(.18)"],[1,"none"]],
    peek: [[0,"none"],[.4,"translateX(-2.5px)"],[.65,"translateX(.6px)"],[1,"none"]],
    jolt: [[0,"none"],[.15,"translateX(-2px)"],[.3,"translateX(2px)"],[.45,"translateX(-2px)"],[.6,"translateX(2px)"],[1,"none"]],
    flash: [[0,"none",1],[.2,"none",.15],[.4,"none",1],[.6,"none",.15],[.8,"none",1],[1,"none",1]],
    sweep: [[0,"rotate(0deg)"],[1,"rotate(360deg)"]],
    shut: [[0,"rotate(0deg) scale(1)"],[.5,"rotate(90deg) scale(.7)"],[1,"rotate(180deg) scale(1)"]],
    next: [[0,"none"],[.3,"translateX(4px)"],[.55,"none"],[.75,"translateX(2px)"],[1,"none"]],
    prev: [[0,"none"],[.3,"translateX(-4px)"],[.55,"none"],[.75,"translateX(-2px)"],[1,"none"]],
    fall: [[0,"none"],[.4,"translateY(4px)"],[.7,"translateY(-1px)"],[1,"none"]],
    rise: [[0,"none"],[.4,"translateY(-4px)"],[.7,"translateY(1px)"],[1,"none"]],
    jump: [[0,"none"],[.3,"translateY(-4px) scale(.94,1.06)"],[.6,"translateY(0) scale(1.12,.88)"],[.8,"scale(.97,1.03)"],[1,"none"]],
    unlock: [[0,"none"],[.35,"rotate(-50deg)"],[.6,"rotate(-50deg)"],[1,"none"]],
    out: [[0,"none",1],[.4,"translate(4px,-4px)",0],[.41,"translate(-4px,4px)",0],[.8,"none",1],[1,"none",1]],
    lift: [[0,"none"],[.35,"translateY(-4px)"],[.6,"translateY(.5px)"],[.8,"translateY(-1.5px)"],[1,"none"]],
    land: [[0,"translateY(-6px)",0],[.6,"translateY(1px)",1],[1,"none",1]],
    guard: [[0,"scale(1)",1,"none"],[.3,"scale(1.14)",1,"drop-shadow(0 0 3px currentColor)"],[.65,"scale(.97)",1,"none"],[1,"none",1,"none"]],
    go: [[0,"none",1],[.45,"translateX(5px)",.4],[.46,"translateX(-5px)",.410909],[1,"none",1]],
    back: [[0,"none",1],[.45,"translateX(-5px)",.4],[.46,"translateX(5px)",.410909],[1,"none",1]],
    tear: [[0,"none"],[.45,"rotateX(75deg)"],[1,"none"]],
    clip: [[0,"none"],[.4,"translateY(1.2px)"],[1,"none"]],
    scribble: [[0,"none"],[.2,"translate(2px,-1px)"],[.4,"translate(-1px,1px)"],[.6,"translate(2px,0)"],[.8,"translate(-1px,1px)"],[1,"none"]],
    blink: [[0,"none"],[.45,"scale(1,.1)"],[.55,"scale(1,.1)"],[1,"none"]],
    orbit: [[0,"none"],[.25,"translateX(2.5px)"],[.5,"translateY(2.5px)"],[.75,"translateX(-2.5px)"],[1,"none"]],
    ring: [[0,"none"],[.15,"rotate(16deg)"],[.35,"rotate(-12deg)"],[.55,"rotate(8deg)"],[.75,"rotate(-4deg)"],[1,"none"]],
    swell: [[0,"none"],[.45,"scale(1.18)"],[1,"none"]],
    rays: [[0,"rotate(0deg) scale(1)"],[.5,"rotate(22deg) scale(1.15)"],[1,"rotate(45deg) scale(1)"]],
    line: [[0,"none"],[.45,"scaleX(.45)"],[1,"none"]],
    tile: [[0,"none"],[.45,"scale(.55)"],[1,"none"]],
    turn: [[0,"rotate(0deg)"],[1,"rotate(360deg)"]],
    knobA: [[0,"none"],[.45,"translateX(-5px)"],[1,"none"]], knobB: [[0,"none"],[.45,"translateX(5px)"],[1,"none"]],
    leave: [[0,"none",1],[.45,"translateX(4px)",0],[.46,"translateX(-4px)",0],[.85,"none",1],[1,"none",1]],
    ponder: [[0,"none"],[.25,"rotate(-16deg) translateY(-1px)"],[.55,"rotate(10deg)"],[.8,"rotate(-3deg)"],[1,"none"]],
    wave: [[0,"none"],[.25,"skewY(-12deg) scaleX(.92)"],[.5,"skewY(8deg)"],[.75,"skewY(-4deg) scaleX(.97)"],[1,"none"]],
    linkA: [[0,"none"],[.35,"translate(1.8px,-1.8px)"],[1,"none"]], linkB: [[0,"none"],[.35,"translate(-1.8px,1.8px)"],[1,"none"]],
    no: [[0,"none"],[.2,"translateX(-2.5px)"],[.4,"translateX(2.5px)"],[.6,"translateX(-1.5px)"],[.8,"translateX(1px)"],[1,"none"]]
  };
  /* Individual properties preserve the source interpolation when one keyframe supplies
     only scale/opacity and another supplies rotation/translation. */
  var refRaw = {
    star: [{offset:0,rotate:"0deg",scale:"1"},{offset:.5,scale:"1.3"},{offset:1,rotate:"144deg",scale:"1"}],
    shut: [{offset:0,rotate:"0deg",scale:"1"},{offset:.5,scale:".7"},{offset:1,rotate:"180deg",scale:"1"}],
    jump: [{offset:0,translate:"0 0",scale:"1"},{offset:.3,translate:"0 -4px",scale:".94 1.06"},{offset:.6,translate:"0 0",scale:"1.12 .88"},{offset:.8,scale:".97 1.03"},{offset:1,translate:"0 0",scale:"1"}],
    guard: [{offset:0,scale:"1",filter:"none"},{offset:.3,scale:"1.14",filter:"drop-shadow(0 0 3px currentColor)"},{offset:.65,scale:".97"},{offset:1,scale:"1",filter:"none"}],
    go: [{offset:0,translate:"0 0",opacity:1},{offset:.45,translate:"5px 0",opacity:.4},{offset:.46,translate:"-5px 0"},{offset:1,translate:"0 0",opacity:1}],
    back: [{offset:0,translate:"0 0",opacity:1},{offset:.45,translate:"-5px 0",opacity:.4},{offset:.46,translate:"5px 0"},{offset:1,translate:"0 0",opacity:1}]
  };
  function referenceMotion(s) {
    var p = s.parts, r = s.id.recipe, used = true;
    function f(node, name, duration, origin, delay, easing, role) {
      if (!node) return;
      node.setAttribute("data-im-role", role || name);
      effect(s, node, refRaw[name] || refFrames[name].map(function (v) { var o = { offset: v[0], transform: v[1] }; if (v[2] != null) o.opacity = v[2]; if (v[3] != null) o.filter = v[3]; return o; }), 1, origin || "12px 12px", "--dur-icon-" + duration, delay, easing || "ease");
    }
    function w(name, duration, origin, easing) { f(s.all, name, duration, origin, null, easing, "whole:" + name); }
    function d(i, duration, delay) { var n = p[i] && p[i].firstElementChild; if (!n || !n.getTotalLength) return; var len = n.getTotalLength(); p[i].setAttribute("data-im-role", "draw"); effect(s, n, [{ strokeDasharray: len + " " + len, strokeDashoffset: len }, { strokeDasharray: len + " " + len, strokeDashoffset: 0 }], 1, null, "--dur-icon-" + duration, delay, "ease-out"); }
    switch (r) {
      case "chat": w("talk",500,"6px 20px"); break;
      case "info": f(p[2],"dot",600,null,null,"cubic-bezier(.3,1.4,.5,1)"); break;
      case "mail": f(p[p.length-1],"flap",600,"12px 7px"); break;
      case "phone": w("buzz",500,null,"linear"); break;
      case "heart": w("beat",600); break;
      case "star": w("star",700,null,"cubic-bezier(.3,1.2,.5,1)"); break;
      case "book": w("page",550,"4.32px 12px"); break;
      case "users": for(var i=2;i<p.length;i++) f(p[i],"peek",600); break;
      case "check": d(0,450); break;
      case "alert": w("jolt",500); for(var a=1;a<p.length;a++) f(p[a],"flash",500,null,null,"steps(1)"); break;
      case "clock": f(p[1],"sweep",750,"12px 12px",null,"ease-in-out"); break;
      case "close": w("shut",500); break;
      case "chev-r": w("next",450); break;
      case "chev-l": w("prev",450); break;
      case "chev-d": case "arrow-down": w("fall",450); break;
      case "arrow-up": w("rise",450); break;
      case "user": w("jump",600,"12px 24px"); break;
      case "key": w("unlock",700,"10.08px 10.08px"); break;
      case "ext": f(p[0],"out",500); f(p[1],"out",500); break;
      case "upload": case "download": case "share": for(var u=0;u<p.length-1;u++) f(p[u],r==="download"?"land":"lift",550,null,null,r==="download"?"cubic-bezier(.3,1.4,.5,1)":"ease"); break;
      case "shield": case "shield-check": w("guard",600); if(r==="shield-check")d(1,500,"--delay-icon-shield"); break;
      case "arrow": w("go",450); break;
      case "left": w("back",450); break;
      case "calendar": w("tear",600,"12px 4.8px"); break;
      case "clipboard": f(p[0],"clip",350); d(2,450,"--delay-icon-clipboard"); break;
      case "pencil": w("scribble",550,null,"linear"); break;
      case "eye": w("blink",400); break;
      case "search": w("orbit",600,null,"linear"); break;
      case "bell": w("ring",700,"12px 2.88px"); break;
      case "rays": f(p[0],"swell",600); for(var ray=1;ray<p.length;ray++)f(p[ray],"rays",600); break;
      case "menu": for(var line=0;line<p.length;line++)f(p[line],"line",400,"4px 0",line?"--delay-icon-menu-"+line:null); break;
      case "grid": p.forEach(function(n,i){var b=n.getBBox();f(n,"tile",350,(b.x+b.width/2)+"px "+(b.y+b.height/2)+"px",i?"--delay-icon-grid-"+i:null);}); break;
      case "gear": w("turn",650); break;
      case "sliders": f(p[4],"knobA",600); f(p[5],"knobB",600); break;
      case "logout": for(var l=1;l<p.length;l++)f(p[l],"leave",550); break;
      case "help": for(var h=1;h<p.length;h++)f(p[h],"ponder",650,"12px 17px"); break;
      case "flag": f(p[1],"wave",700,"5px 8.5px"); break;
      case "link": f(p[1],"linkB",550,null,null,"cubic-bezier(.3,1.5,.5,1)"); f(p[2],"linkA",550,null,null,"cubic-bezier(.3,1.5,.5,1)"); break;
      case "eye-off": w("no",500);d(0,450);break;
      default: used=false;
    }
    if(used)s.el.setAttribute("data-im-reference",r);
    return used;
  }
  function playIcon(el) {
    sync(); if (!enabled) return;
    var s = prepare(el); if (!s) return; cancel(s);
    s.originals.forEach(function (n) { n.style.visibility = "hidden"; }); s.all.style.visibility = "visible";
    if (referenceMotion(s)) { s.el.setAttribute("data-im-played", String(s.generation)); return; }
    var p = s.parts, r = s.id.recipe;
    function tr(node, frames, scale, origin) { effect(s, node, frames.map(function (v) { return { transform: v }; }), scale, origin || "12px 12px"); }
    function part(i, frames, scale, origin) { tr(p[i], frames, scale, origin); }
    function whole(frames, scale, origin) { tr(s.all, frames, scale, origin); }
    function draw(i, scale) { var node = p[i] && p[i].firstElementChild; if (!node || !node.getTotalLength) return; var len = node.getTotalLength(); effect(s, node, [{ strokeDasharray: len + " " + len, strokeDashoffset: len }, { strokeDasharray: len + " " + len, strokeDashoffset: 0 }], scale); }
    function rows(start) { for (var i = start || 0; i < p.length; i++) effect(s, p[i], [{ opacity: .25, transform: "translateX(-2px)" }, { opacity: 1, transform: "none" }], 1 + i * .12); }
    var turn = ["rotate(0deg)", "rotate(-12deg)", "rotate(8deg)", "rotate(0deg)"];
    var nod = ["translateY(0)", "translateY(-2px)", "translateY(0)"];
    switch (r) {










       case "quiz": for (var q = r === "quiz" ? 3 : 1; q < p.length; q++) part(q, turn); break;









        case "brand": part(0, ["scale(1)", "scale(1.08,.96)", "scale(1)"]); if (r === "shield-check") draw(1); if (r === "brand") for (var b = 1; b < p.length; b++) part(b, ["scale(1)", "scale(1.2)", "scale(1)"]); break;




      case "home": part(0, ["rotate(0deg)", "rotate(-6deg)", "rotate(0deg)"], 1, "12px 11px"); break;
      case "mic": part(0, nod); draw(1); break;
      case "instagram": part(1, ["scale(1)", "scale(.72)", "scale(1)"], 1); effect(s, p[2], [{ opacity: 1 }, { opacity: .2 }, { opacity: 1 }]); break;
      case "linkedin": for (var n = 1; n < p.length; n++) draw(n, 1 + n * .12); break;
      case "plus": whole(["rotate(0deg)", "rotate(90deg)"], 1); break;
      case "minus": whole(["scaleX(1)", "scaleX(.5)", "scaleX(1)"]); break;
      case "list": rows(0); break;
      case "steps": for (var st = 3; st < p.length; st++) draw(st, 1 + st * .12); break;

      case "tree": part(1, ["translateY(0)", "translateY(2px)", "translateY(0)"]); part(2, ["translateY(0)", "translateY(2px)", "translateY(0)"]); break;
      case "fit": p.forEach(function (node, i) { tr(node, ["translate(0,0)", "translate(" + (i === 0 || i === 3 ? -1.5 : 1.5) + "px," + (i < 2 ? -1.5 : 1.5) + "px)", "translate(0,0)"]); }); break;
      case "chart": for (var bar = 0; bar < p.length - 1; bar++) part(bar, ["scaleY(1)", "scaleY(.45)", "scaleY(1)"], 1 + bar * .15, "12px 20px"); break;
      case "copy": part(0, ["translate(0,0)", "translate(2px,2px)", "translate(0,0)"]); break;
      case "image": part(1, ["translateY(0)", "translateY(-1.5px)", "translateY(0)"]); draw(2); break;
      case "grip": p.forEach(function (node, i) { tr(node, ["scale(1)", "scale(1.35)", "scale(1)"], 1 + Math.floor(i / 2) * .18, (i % 2 ? "15" : "9") + "px " + (6 + Math.floor(i / 2) * 6) + "px"); }); break;
      case "pin": whole(["translateY(0)", "translateY(-3px)", "translateY(1px)", "translateY(0)"]); break;
      case "briefcase": part(1, nod); break;
      case "trophy": for (var cup = 0; cup < Math.min(3, p.length); cup++) part(cup, ["rotate(0deg)", "rotate(-5deg)", "rotate(5deg)", "rotate(0deg)"], 1.4, "12px 13px"); break;
      case "bag": part(1, ["scaleY(1)", "scaleY(.7)", "scaleY(1)"], 1, "12px 8px"); break;
      case "coin": part(1, ["scaleX(1)", "scaleX(.1)", "scaleX(1)"]); break;
      case "compass": part(1, ["rotate(0deg)", "rotate(35deg)", "rotate(-12deg)", "rotate(0deg)"], 1.5); break;


      case "zoom": part(0, ["scale(1)", "scale(1.12)", "scale(1)"], 1, "11px 11px"); for (var z = 2; z < p.length; z++) draw(z); break;




      case "doc": for (var line = 2; line < p.length; line++) draw(line, 1 + line * .15); part(1, ["scaleX(1)", "scaleX(.6)", "scaleX(1)"], 1, "14px 4px"); break;
      case "lightbulb": effect(s, p[s.id.family === "skills" ? p.length - 1 : 0], [{ opacity: 1 }, { opacity: .4 }, { opacity: 1 }]); break;
      case "ban": draw(1); break;

      case "target": part(1, ["scale(1)", "scale(1.2)", "scale(1)"]); part(2, ["scale(1)", "scale(1.5)", "scale(1)"]); break;
      case "starter": part(1, ["rotate(0deg)", "rotate(-12deg)", "rotate(0deg)"], 1, "12px 14px"); part(2, ["rotate(0deg)", "rotate(12deg)", "rotate(0deg)"], 1, "12px 14px"); break;
      case "core": part(0, ["translateY(0)", "translateY(-2px)", "translateY(0)"]); part(2, ["translateY(0)", "translateY(2px)", "translateY(0)"]); break;
      case "levelup": p.forEach(function (node, i) { tr(node, ["translateY(0)", "translateY(-2px)", "translateY(0)"], 1 + i * .2); }); break;
      case "camera": part(1, ["scale(1)", "scale(.65)", "scale(1)"], 1, "12px 12.5px"); break;
      case "build": draw(1); draw(2, 1.3); break;
      case "ship": for (var sh = 3; sh < p.length; sh++) part(sh, ["translateY(0)", "translateY(-2px)", "translateY(0)"]); break;

    }
    s.el.setAttribute("data-im-played", String(s.generation));
  }

  /* The approved 480×328 wide asset only. The editable image remains the direct child of
   * its slot; the two decorative cuts sit alongside it in its ACTUAL object-fit draw rect. */
  var moves = {
    hello: { tilt: [[0,0],[.16,4],[.3,3.4],[.42,4.2],[.56,3.6],[.72,-1.4],[.84,.6],[.93,-.2],[1,0]], milk: [[0,1,1],[.18,1.03,1.07],[.3,1.01,1.02],[.44,1.04,1.08],[.58,1.01,1.02],[.74,.99,.98],[1,1,1]], ripples: [.2,.46], drops: [] },
    glug: { tilt: [[0,0],[.3,3],[.62,-1],[.82,.4],[1,0]], milk: [[0,1,1],[.34,1.03,1.06],[.7,.995,.99],[1,1,1]], ripples: [.3], drops: [] },
    splash: { tilt: [[0,0],[.18,2.5],[.45,-.8],[.7,.3],[1,0]], milk: [[0,1,1],[.2,1.04,1.08],[.5,.99,.98],[1,1,1]], ripples: [.2], drops: [[.18,3]] },
    seesaw: { tilt: [[0,0],[.18,6],[.42,-3],[.62,2],[.8,-.8],[1,0]], milk: [[0,1,1],[.2,1.03,1.07],[.44,.99,.97],[.64,1.02,1.04],[1,1,1]], ripples: [.2], drops: [] },
    pour: { tilt: [[0,0],[.2,8],[.4,7.2],[.6,7.6],[.78,-1.6],[.9,.5],[1,0]], milk: [[0,1,1],[.22,1.05,1.1],[.36,1.02,1.03],[.5,1.06,1.12],[.64,1.01,1.02],[.8,.99,.98],[1,1,1]], ripples: [.25,.5], drops: [[.25,2],[.5,3]] }
  };
  function logoSource(img) { return defaults.has(img.getAttribute("src")) && !img.hasAttribute("srcset"); }
  function registerLogoSource(src) { if (src) defaults.add(String(src)); schedule(); }
  registerLogoSource("assets/img/spill-logo-wide.png");
  registerLogoSource(new URL("assets/img/spill-logo-wide.png", document.baseURI).href);
  function logoCancel(s) {
    s.generation++; s.busyUntil = 0;
    s.timers.forEach(clearTimeout); s.timers.clear();
    s.effects.forEach(function (a) { a.cancel(); }); s.effects.clear();
    s.stage.querySelectorAll(".im-logo-ripple,.im-logo-drop").forEach(function (n) { n.remove(); });
    s.el.classList.remove("im-logo-active"); s.stage.removeAttribute("data-im-active");
  }
  function unstage(img) {
    var s = logos.get(img); if (!s) return;
    logoCancel(s); if (s.resize) s.resize.disconnect(); if (intersection) intersection.unobserve(img);
    s.listeners.forEach(function (v) { v[0].removeEventListener(v[1], v[2]); });
    s.stage.remove(); if (s.button) s.button.remove(); img.classList.remove("im-logo-original", "im-logo-active");
    logos.delete(img);
    if (!s.parent.querySelector(".im-logo-stage")) s.parent.classList.remove("im-logo-parent");
  }
  function layoutLogo(s) {
    if (!s.el.isConnected || !s.el.naturalWidth || !s.el.naturalHeight) return;
    var r = s.el.getBoundingClientRect(), pr = s.parent.getBoundingClientRect(), cs = getComputedStyle(s.el), pc = getComputedStyle(s.parent);
    var scaleX = pr.width / s.parent.offsetWidth || 1, scaleY = pr.height / s.parent.offsetHeight || 1;
    var width = r.width / scaleX, height = r.height / scaleY, ratio = s.el.naturalWidth / s.el.naturalHeight;
    var fit = cs.objectFit, w = width, h = height;
    if (fit === "contain" || fit === "scale-down") { w = Math.min(width, height * ratio); h = w / ratio; }
    else if (fit === "cover") { w = Math.max(width, height * ratio); h = w / ratio; }
    /* Shipped bindings use centered contain. Respect explicit percentage/px positions too. */
    var pos = cs.objectPosition.split(/\s+/);
    function offset(value, spare) { if (/%$/.test(value)) return spare * parseFloat(value) / 100; if (/px$/.test(value)) return parseFloat(value); return spare / 2; }
    var left = (r.left - pr.left) / scaleX - (parseFloat(pc.borderLeftWidth) || 0) + s.parent.scrollLeft + offset(pos[0], width - w);
    var top = (r.top - pr.top) / scaleY - (parseFloat(pc.borderTopWidth) || 0) + s.parent.scrollTop + offset(pos[1] || pos[0], height - h);
    Object.assign(s.stage.style, { left: left + "px", top: top + "px", width: w + "px", height: h + "px", filter: cs.filter });
    if (s.button) Object.assign(s.button.style, { left: ((r.left - pr.left) / scaleX - (parseFloat(pc.borderLeftWidth) || 0)) + "px", top: ((r.top - pr.top) / scaleY - (parseFloat(pc.borderTopWidth) || 0)) + "px", width: width + "px", height: height + "px" });
  }
  function later(s, fn, delay) { var g = s.generation, timer = setTimeout(function () { s.timers.delete(timer); if (g === s.generation && allowed() && s.el.isConnected) fn(); }, delay); s.timers.add(timer); }
  function logoEffect(s, node, frames, duration, delay) {
    if (!enabled || !s.el.isConnected || !node.animate) return;
    frames = frames.map(function (frame) { return Object.assign({ easing: "ease-in-out" }, frame); });
    var a = node.animate(frames, { duration: duration, delay: delay || 0, easing: "linear", fill: "backwards" });
    s.effects.add(a); a.onfinish = a.oncancel = function () { s.effects.delete(a); if (!s.effects.size && !s.timers.size) { s.el.classList.remove("im-logo-active"); s.stage.removeAttribute("data-im-active"); } if (node.classList.contains("im-logo-ripple") || node.classList.contains("im-logo-drop")) node.remove(); };
  }
  function ripple(s) { var n = document.createElement("span"); n.className = "im-logo-ripple"; s.stage.appendChild(n); logoEffect(s, n, [{ transform: "scale(.25)", opacity: .9, easing: "cubic-bezier(.2,.7,.3,1)" }, { transform: "scale(1.15)", opacity: 0 }], ms("--dur-logo-ripple")); }
  function drops(s, count) {
    for (var i = 0; i < count; i++) {
      var n = document.createElement("span"), dx = (i - (count - 1) / 2) * 140 + Math.random() * 60 - 30, up = 260 + Math.random() * 140;
      n.className = "im-logo-drop"; n.style.left = (86 + i * 3 + Math.random() * 2) + "%"; s.stage.appendChild(n);
      logoEffect(s, n, [{ transform: "translate(0,0) scale(.4)", opacity: 0, easing: "cubic-bezier(.2,.7,.4,1)" }, { easing: "cubic-bezier(.5,0,.8,.5)", transform: "translate(" + dx * .55 + "%, -" + up + "%) scale(1)", opacity: 1, offset: .45 }, { transform: "translate(" + dx + "%,20%) scale(.6)", opacity: 0 }], ms("--dur-logo-drop") + i * ms("--dur-logo-drop-stagger"), i * ms("--dur-logo-drop-delay"));
    }
  }
  function playLogo(img, name) {
    sync(); var s = logos.get(img), m = moves[name]; if (!enabled || !s || !m) return;
    var nowBottle = getComputedStyle(s.bottle).transform, nowMilk = getComputedStyle(s.milk).transform;
    logoCancel(s); s.el.classList.add("im-logo-active"); s.stage.setAttribute("data-im-active", ""); var dur = ms("--dur-logo-" + name); s.busyUntil = performance.now() + dur;
    var bt = m.tilt.map(function (v) { return { offset: v[0], transform: "rotate(" + v[1] + "deg)" }; });
    var mk = m.milk.map(function (v) { return { offset: v[0], transform: "scale(" + v[1] + "," + v[2] + ")" }; });
    if (nowBottle !== "none") bt[0].transform = nowBottle; if (nowMilk !== "none") mk[0].transform = nowMilk;
    logoEffect(s, s.bottle, bt, dur); logoEffect(s, s.milk, mk, dur);
    m.ripples.forEach(function (at) { later(s, function () { ripple(s); }, at * dur); });
    m.drops.forEach(function (at) { later(s, function () { drops(s, at[1]); }, at[0] * dur); });
    s.stage.setAttribute("data-im-move", name);
  }
  function stageLogo(img) {
    if (!enabled || logos.has(img) || !logoSource(img) || img.closest(".im-logo-stage") || !img.animate || document.body.classList.contains("el-editing")) return;
    var parent = img.parentElement; if (!parent) return;
    var stage = document.createElement("span"); stage.className = "im-logo-stage"; stage.setAttribute("aria-hidden", "true");
    function layer(cls) { var n = document.createElement("img"); n.src = img.getAttribute("src"); n.alt = ""; n.className = "im-logo-layer " + cls; n.setAttribute("aria-hidden", "true"); n.draggable = false; stage.appendChild(n); return n; }
    var s = { el: img, parent: parent, stage: stage, bottle: layer("im-logo-bottle"), milk: layer("im-logo-milk"), effects: new Set(), timers: new Set(), listeners: [], generation: 0, turn: 0, busyUntil: 0 };
    logos.set(img, s); parent.classList.add("im-logo-parent"); parent.appendChild(stage); img.classList.add("im-logo-original");
    function on(el, type, fn) { el.addEventListener(type, fn); s.listeners.push([el, type, fn]); }
    var link = img.closest("a,button");
    if (link) {
      on(link, "pointerenter", function (e) { if (e.pointerType === "mouse" && performance.now() > s.busyUntil) playLogo(img, "glug"); });
      on(link, "focus", function () { if (link.matches(":focus-visible") && performance.now() > s.busyUntil) playLogo(img, "glug"); });
    } else {
      var button = document.createElement("button"); s.button = button; button.type = "button"; button.className = "im-logo-play"; button.setAttribute("aria-label", "Animate Badger SPILL logo"); parent.appendChild(button);
      on(button, "click", function () { playLogo(img, ["splash", "seesaw", "pour"][s.turn++ % 3]); });
    }
    on(img, "load", function () { layoutLogo(s); });
    if (root.ResizeObserver) { s.resize = new ResizeObserver(function () { layoutLogo(s); }); s.resize.observe(img); s.resize.observe(parent); }
    layoutLogo(s); if (intersection && !logoHelloPlayed) intersection.observe(img);
  }
  /* A slot names one icon in one place: its key, the nearest identified ancestor
     (an id, else a data-key/data-route/data-block, else the document), and its order
     among the same-key icons under that ancestor. A re-render that rebuilds the same
     view reproduces the same slots, so a first-sight play is not repeated. */
  function slotOf(el) {
    var k = el.getAttribute("data-im-key") || "", scope = el, tag = null, hops = 0;
    while (scope && scope.nodeType === 1 && hops < 8) {
      if (scope.id) { tag = "#" + scope.id; break; }
      var dk = scope.getAttribute && (scope.getAttribute("data-key") || scope.getAttribute("data-route") || scope.getAttribute("data-block"));
      if (dk) { tag = "[" + dk + "]"; break; }
      scope = scope.parentElement; hops++;
    }
    var rootEl = tag ? scope : document;
    if (!tag) tag = "doc";
    var peers = Array.from(rootEl.querySelectorAll("svg[data-im-key],[data-im-key='direct:sparkle']")).filter(function (n) { return n.getAttribute("data-im-key") === k; });
    return tag + "|" + k + "|" + Math.max(0, peers.indexOf(el));
  }
  function playSparkle(el) {
    if (!el.animate) return;
    var s = sparkleFx.get(el);
    if (!s) { s = { el: el, effects: new Set(), generation: 0 }; sparkleFx.set(el, s); icons.add(s); }
    cancel(s);
    effect(s, el, [{ transform: "rotate(0deg) scale(1)" }, { transform: "rotate(18deg) scale(1.25)" }, { transform: "rotate(0deg) scale(1)" }]);
  }
  function trySightPlay(el) {
    if (!enabled || !el.isConnected) return;
    var slot = slotOf(el);
    if (playedSlots.has(slot)) return;
    playedSlots.add(slot);
    if (el.getAttribute("data-im-key") === "direct:sparkle") playSparkle(el); else playIcon(el);
  }
  function sightIcon(el) { if (sight && el.isConnected && !sighted.has(el)) { sighted.add(el); sight.observe(el); } }
  function inView(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < root.innerHeight && r.left < root.innerWidth; }
  function sightRetry() {
    if (!enabled) return;
    icons.forEach(function (s) { if (s.id && s.el.isConnected && inView(s.el)) trySightPlay(s.el); });
    document.querySelectorAll("[data-im-key='direct:sparkle']").forEach(function (el) { if (inView(el)) trySightPlay(el); });
  }
  function scan(base) {
    if (!base || !base.querySelectorAll) return;
    if (base.matches && base.matches("svg")) { prepare(base); sightIcon(base); }
    base.querySelectorAll("svg").forEach(function (el) { prepare(el); sightIcon(el); });
    if (base.matches && base.matches && base.matches("[data-im-key='direct:sparkle']")) sightIcon(base);
    base.querySelectorAll("[data-im-key='direct:sparkle']").forEach(sightIcon);
    if (enabled) { if (base.matches && base.matches("img")) stageLogo(base); base.querySelectorAll("img").forEach(stageLogo); }
  }
  function prune() {
    icons.forEach(function (s) { if (!s.el.isConnected) { cancel(s); icons.delete(s); } });
    sparkleFx.forEach(function (s, el) { if (!el.isConnected) sparkleFx.delete(el); });
    logos.forEach(function (s, img) { if (!img.isConnected || !logoSource(img) || !enabled || document.body.classList.contains("el-editing")) unstage(img); });
  }
  function sync() {
    var next = allowed();
    if (enabled !== next) { enabled = next; if (!next) icons.forEach(cancel); }
    prune(); return enabled;
  }
  function schedule() { if (!started || pending) return; pending = true; queueMicrotask(function () { pending = false; sync(); scan(document); sightRetry(); logos.forEach(layoutLogo); }); }
  /* The ONLY replay: the pointer enters, or keyboard focus lands on, the icon itself.
     A press on a control, a click elsewhere, a re-render — none of them starts an icon. */
  function iconHost(node) { return node && node.closest ? node.closest("svg[data-im-key],[data-im-key='direct:sparkle']") : null; }
  function replayIcon(el) {
    sync(); if (!enabled || !el.isConnected) return;
    if (el.getAttribute("data-im-key") === "direct:sparkle") playSparkle(el); else playIcon(el);
  }
  function start() {
    if (root.IntersectionObserver) intersection = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (!e.isIntersecting) return; intersection.unobserve(e.target); if (!enabled || !logos.has(e.target)) return; var s = logos.get(e.target), img = e.target;
      Promise.resolve(img.decode ? img.decode().catch(function () {}) : null).then(function () {
        if (logos.get(img) !== s || !allowed() || logoHelloPlayed) return;
        later(s, function () { if (logoHelloPlayed) return; logoHelloPlayed = true; playLogo(img, "hello"); }, ms("--delay-logo-hello"));
      }); }); }, { threshold: .6 });
    observer = new MutationObserver(function (records) {
      /* Our part/stage mutations are deliberately outside the watch's attributes. */
      var relevant = records.some(function (r) { return r.type === "attributes" || Array.from(r.addedNodes).some(function (n) { return n.nodeType === 1 && !n.closest("[data-im-whole],.im-logo-stage") && !n.matches(".im-logo-stage,.im-logo-play"); }) || Array.from(r.removedNodes).some(function (n) { return n.nodeType === 1 && !n.matches("g,path,rect,circle,line,polyline,polygon,.im-logo-stage,.im-logo-play,.im-logo-ripple,.im-logo-drop"); }); });
      if (relevant) schedule(); else prune();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "srcset", "hidden"] });
    /* Editing mode is the only class we watch, separately from our own per-icon classes. */
    var editWatch = new MutationObserver(schedule); editWatch.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (root.IntersectionObserver) sight = new IntersectionObserver(function (entries) { entries.forEach(function (e) { if (!e.isIntersecting) return; sight.unobserve(e.target); trySightPlay(e.target); }); }, { threshold: .5 });
    document.addEventListener("pointerenter", function (e) {
      var host = iconHost(e.target);
      if (!host) { hoverIcon = null; return; }
      if (hoverIcon === host || (e.relatedTarget && host.contains(e.relatedTarget))) return;
      hoverIcon = host; replayIcon(host);
    }, true);
    document.addEventListener("pointerleave", function (e) {
      var host = iconHost(e.target);
      if (host && hoverIcon === host && !(e.relatedTarget && host.contains(e.relatedTarget))) hoverIcon = null;
    }, true);
    document.addEventListener("focusin", function (e) { var host = iconHost(e.target); if (host && host === e.target) replayIcon(host); }, true);
    if (query) { if (query.addEventListener) query.addEventListener("change", schedule); else if (query.addListener) query.addListener(schedule); }
    root.addEventListener("storage", function (e) { if (e.key === HINT || e.key === null) schedule(); });
    root.addEventListener("pagehide", function () { icons.forEach(cancel); Array.from(logos.keys()).forEach(unstage); });
    root.addEventListener("pageshow", schedule); started = true; schedule();
  }
  BSI.iconMotion = {
    scan: scan, cleanClone: cleanClone, registerCatalog: registerCatalog, sync: function () { sync(); schedule(); }, play: playIcon, playLogo: playLogo,
    invalidateHint: invalidateHint, useProvider: function (fn) { provider = fn; sync(); schedule(); }, remember: remember, registerLogoSource: registerLogoSource,
    inventory: function () { return Array.from(icons).filter(function (s) { return s.id; }).map(function (s) { return { key: s.id.key, recipe: s.id.recipe, parts: s.parts.length, active: s.effects.size }; }); },
    state: function () { return { enabled: enabled, pendingPresses: 0, icons: icons.size, logos: logos.size, iconEffects: Array.from(icons).reduce(function (n, s) { return n + s.effects.size; }, 0), logoEffects: Array.from(logos.values()).reduce(function (n, s) { return n + s.effects.size; }, 0), timers: Array.from(logos.values()).reduce(function (n, s) { return n + s.timers.size; }, 0) }; }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})(window);
