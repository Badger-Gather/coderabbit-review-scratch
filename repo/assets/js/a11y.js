/* Badger Supports Connect — ACCESSIBILITY SETTINGS PANEL (30 November 2026).
 *
 * WHAT THIS FILE IS
 * The visitor's own display preferences for this site: text size, colour theme,
 * higher contrast, reduce motion, comfortable spacing, underlined links and a
 * stronger focus outline. Opened two ways — the footer's Accessibility button
 * (built by assets/js/ui/shell.js) and the floating button this file adds at the
 * bottom-left corner of every page. Both open the one dialog built here.
 *
 * THE RULES IT RUNS UNDER (research of record: A11Y-SETTINGS-PANEL-RESEARCH-2026-11-30 §2)
 *   · Apply at once. There is no Save button; a change takes effect as it is made.
 *   · Precedence: the site's accessible default, then the visitor's system
 *     preference (reduced motion, more contrast), then an explicit panel
 *     choice, which overrides only its own dimension. THE COLOUR THEME IS
 *     THE ONE EXCEPTION (Nicholas's ruling, 30 November 2026: on all the
 *     websites the default theme is always light): with no panel choice
 *     the theme is light, whatever the device prefers — the system dark
 *     scheme applies only when the person picks System in the panel,
 *     which is itself a choice.
 *   · Persistence is first-party localStorage on this origin only, under one
 *     versioned key, values validated against the allowed lists before they are
 *     applied, and applied BEFORE FIRST PAINT: index.html loads this file
 *     synchronously, directly after config.js, for the same reason config.js
 *     sits where it sits. The panel's own wording says what is true — the
 *     settings are "saved on this device"; they do not follow the person.
 *   · The values are never sent anywhere: no action call, no beacon, no
 *     analytics. A preference can reveal a disability; this file keeps it on
 *     the device that chose it.
 *   · Reset to defaults removes the stored values: the colour theme
 *     returns to light, and the other dimensions follow the system again.
 *
 * FOCUS OUTLINE — ONE CHOICE, TWO SWITCHES (wired 30 November 2026, with
 * the Connect focus-outline branch, migration 078): the panel's Stronger
 * focus outline switch and My Account's "Show a box around the item I am
 * on" are the same choice, never two stored fields that can disagree.
 *   · The account setting reads and writes THIS file's field through
 *     window.BSI_A11Y.get("focus") / window.BSI_A11Y.set("focus", bool) —
 *     the `focus` field of the record under A11Y_KEY below, applied as the
 *     `a11y-focus` class on the html element. A set() from the account side
 *     is the account speaking, so it does NOT fire the change hook below:
 *     the two directions can never chase each other in a loop.
 *   · A change made IN THE PANEL (the switch itself, or Reset clearing a
 *     set choice) fires the hook the account side registers through
 *     window.BSI_A11Y.onFocusChange(fn). The host (app.js) owns the session
 *     and the wire: while a member is signed in it saves the choice to the
 *     account (the me.focusOutline.set action) and the account's answer is
 *     what both switches then show; signed out, no save is made and the
 *     device value below is the whole of it.
 *   · While signed in the ACCOUNT is the authority: sign-in and every load
 *     push the account's value through set() over whatever this device
 *     last held, so a stale device value never outlives a sign-in.
 * This file still sends nothing itself — the focus choice reaches the
 * account only through the host's hook, and every other field stays on
 * this device exactly as the rules above say. ops/p27_a11ypanel.mjs
 * asserts the field, the API and the hook stay in place.
 *
 * THE PANEL'S OWN WORDING (editability fix, 3 December 2026). Every word the
 * panel and its floating button print stood in this file and nowhere else, so
 * the copy editor could not reach any of it — one of the gaps the editability
 * audit of 3 December 2026 counted. The strings below now go through edt()
 * under `a11y:` keys, with the words they have always printed as the built-ins.
 * The saved wordings are READ from the publicCopyText action (the standalone
 * pages' door — this panel is public too, and its built-ins ship in readable
 * script); reading wording sends nothing, and the rule above stands. When the
 * saved wordings arrive after the panel was built, the panel is rebuilt
 * closed, or at the next open if it is open, so an edit shows without a
 * reload and never disturbs a panel in use.
 */

/* A11Y-CORE:START — pure settings logic, no DOM. ops/p27_a11ypanel.mjs lifts
   this block and runs it, the way p25/p26 run the code they guard. Nothing in
   the block may touch window, document or localStorage. */
var A11Y_KEY = "bsi_a11y_v1";
var A11Y_TEXT_SIZES = [100, 125, 150];
var A11Y_THEMES = ["system", "light", "dark"];
var A11Y_MOTIONS = ["system", "reduce"];
var A11Y_BOOL_FIELDS = ["contrast", "spacing", "links", "focus"];

/* Only the values on the allowed lists survive. Anything else in storage —
   an older build's shape, a hand edit, a corrupt record — is dropped field
   by field, never trusted and never fatal. The result is SPARSE: a field is
   present only when the person chose it in the panel, which is what lets a
   dimension they never touched keep following their system. */
function a11yValidate(raw) {
  var out = {};
  if (!raw || typeof raw !== "object") return out;
  if (A11Y_TEXT_SIZES.indexOf(raw.text) >= 0) out.text = raw.text;
  if (A11Y_THEMES.indexOf(raw.theme) >= 0) out.theme = raw.theme;
  if (A11Y_MOTIONS.indexOf(raw.motion) >= 0) out.motion = raw.motion;
  for (var i = 0; i < A11Y_BOOL_FIELDS.length; i++) {
    var k = A11Y_BOOL_FIELDS[i];
    if (typeof raw[k] === "boolean") out[k] = raw[k];
  }
  return out;
}

/* The effective settings: default, then system, then the panel choice —
   except the colour theme, whose default is light (see the header note):
   `sys.dark` decides only when the person has picked System in the panel.
   `sys` is { dark, reducedMotion, moreContrast } — booleans read from the
   person's own system preferences by the caller. */
function a11yEffective(saved, sys) {
  var s = saved || {}, y = sys || {};
  var themeChoice = s.theme || "light";
  var motionChoice = s.motion || "system";
  return {
    text: s.text || 100,
    themeChoice: themeChoice,
    theme: themeChoice !== "system" ? themeChoice : (y.dark ? "dark" : "light"),
    contrast: typeof s.contrast === "boolean" ? s.contrast : !!y.moreContrast,
    motionChoice: motionChoice,
    motionReduced: motionChoice === "reduce" ? true : !!y.reducedMotion,
    spacing: !!s.spacing,
    links: !!s.links,
    focus: !!s.focus
  };
}
/* A11Y-CORE:END */

(function () {
  var root = document.documentElement;

  /* ---- storage: localStorage, and a memory copy when storage is refused
     (private browsing, a blocked origin). The settings still apply for the
     page; they simply do not persist, and nothing here pretends otherwise. */
  var memory = null;
  function readSaved() {
    try {
      var raw = window.localStorage.getItem(A11Y_KEY);
      return a11yValidate(raw ? JSON.parse(raw) : null);
    } catch (e) { return a11yValidate(memory); }
  }
  function writeSaved(saved) {
    memory = saved;
    try {
      if (Object.keys(saved).length) window.localStorage.setItem(A11Y_KEY, JSON.stringify(saved));
      else window.localStorage.removeItem(A11Y_KEY);
    } catch (e) { /* the memory copy above is the persistence this page gets */ }
  }
  var saved = readSaved();

  /* ---- the panel's wording: the saved copy-editor wordings for the `a11y:`
     keys, read once from the public door. Until they arrive — and if the read
     fails — edt() answers with the built-in words at each call site, exactly
     as this panel has always printed them. plainOnly is the portal's own
     cleaning for a saved wording (app.js, door.js): plain text, never markup. */
  var savedText = {};
  function plainOnly(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
  }
  function edt(key, fallback) {
    var v = typeof savedText[key] === "string" ? savedText[key] : null;
    return v == null ? String(fallback == null ? "" : fallback) : plainOnly(v);
  }
  var fabEl = null, textStale = false;
  function teardown() {
    if (fabEl && fabEl.parentNode) fabEl.parentNode.removeChild(fabEl);
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    fabEl = null; dlg = null; controls = null; statusEl = null;
  }
  try {
    fetch("/api", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ action: "publicCopyText" }),
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (r && r.ok && r.text && typeof r.text === "object") {
        for (var k in r.text) if (typeof r.text[k] === "string" && k.indexOf("a11y:") === 0) savedText[k] = r.text[k];
        /* Rebuilt closed, or left for the next open if it is open — see the
           header note. buildUI() is declared below and hoisted. */
        if (dlg && !dlg.open) { teardown(); buildUI(); }
        else if (dlg) textStale = true;
      }
    }, function () { /* the built-in words carry the panel */ });
  } catch (e) { /* the built-in words carry the panel */ }

  function sysPrefs() {
    var mq = function (q) {
      try { return !!window.matchMedia(q).matches; } catch (e) { return false; }
    };
    return {
      dark: mq("(prefers-color-scheme: dark)"),
      reducedMotion: mq("(prefers-reduced-motion: reduce)"),
      moreContrast: mq("(prefers-contrast: more)")
    };
  }

  var current = null;
  var themeSwitchT = null;
  function apply() {
    /* Q-1257 INSTANT THEME SWITCH (kit switchTheme pattern): hold the
       suppression class for the switch frame so the new values paint at
       once; it is always removed — next frames, with a timer backstop for
       a hidden tab — so transitions can never be left off. */
    root.classList.add("k-theme-switching");
    if (themeSwitchT) clearTimeout(themeSwitchT);
    themeSwitchT = setTimeout(function () { root.classList.remove("k-theme-switching"); }, 120);
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { root.classList.remove("k-theme-switching"); });
    });
    current = a11yEffective(saved, sysPrefs());
    if (current.text !== 100) root.setAttribute("data-a11y-text", String(current.text));
    else root.removeAttribute("data-a11y-text");
    if (current.theme === "dark") root.setAttribute("data-a11y-theme", "dark");
    else root.removeAttribute("data-a11y-theme");
    root.classList.toggle("a11y-contrast", current.contrast);
    /* System reduced motion is already honoured by the sheets' own media
       queries; the class is only for the panel's explicit Reduce choice. */
    root.classList.toggle("a11y-motion", current.motionChoice === "reduce");
    root.classList.toggle("a11y-spacing", current.spacing);
    root.classList.toggle("a11y-links", current.links);
    root.classList.toggle("a11y-focus", current.focus);
    return current;
  }
  apply();

  /* The system moved under a dimension the person never set: follow it. */
  ["(prefers-color-scheme: dark)", "(prefers-reduced-motion: reduce)", "(prefers-contrast: more)"].forEach(function (q) {
    try {
      var m = window.matchMedia(q);
      if (m && m.addEventListener) m.addEventListener("change", function () { apply(); syncControls(); });
    } catch (e) { /* an engine without matchMedia listeners simply does not follow live changes */ }
  });

  /* ---- the public door. The footer button calls open(); the focus-outline
     account setting calls get()/set("focus", …) and registers its save on
     onFocusChange — see the note at the top of this file. */
  var dlg = null, lastOpener = null, statusEl = null, controls = null;
  /* The one-choice seam (see the header note): the host registers ONE focus
     change hook, and focusFromAccount marks a set() that came FROM the
     account side so it is never reported back as a panel change. */
  var focusHook = null, focusFromAccount = false;
  function notifyFocusChange() {
    if (!focusHook) return;
    try { focusHook(current.focus); } catch (e) { /* the host's save must never break the panel */ }
  }
  window.BSI_A11Y = {
    KEY: A11Y_KEY,
    open: function (opener) { openPanel(opener); },
    get: function (name) {
      if (name === "focus") return current.focus;
      if (name === "text") return current.text;
      if (name === "theme") return current.themeChoice;
      if (name === "motion") return current.motionChoice;
      if (name === "contrast") return current.contrast;
      if (name === "spacing") return current.spacing;
      if (name === "links") return current.links;
      return undefined;
    },
    set: function (name, value) {
      /* A set() is the account side speaking: it moves the device record
         to the account's value and must not fire the change hook, or the
         host would save the account's own answer back to the account. */
      focusFromAccount = true;
      try { setField(name, value); } finally { focusFromAccount = false; }
    },
    onFocusChange: function (fn) { focusHook = (typeof fn === "function") ? fn : null; },
    reset: function () { resetAll(); },
    effective: function () { return current; }
  };

  function setField(name, value) {
    var probe = {};
    probe[name] = value;
    var clean = a11yValidate(probe);
    if (!(name in clean)) return;
    saved[name] = clean[name];
    writeSaved(saved);
    apply();
    syncControls();
    if (name === "focus" && !focusFromAccount) notifyFocusChange();
  }
  function resetAll() {
    var focusWas = current ? current.focus : false;
    saved = {};
    writeSaved(saved);
    apply();
    syncControls();
    if (statusEl) statusEl.textContent = edt("a11y:reset-done", "Settings reset to defaults.");
    if (current && current.focus !== focusWas) notifyFocusChange();
  }

  /* ---- the panel itself, built once when the document is ready. Plain DOM:
     this file loads before the shell's dom helpers, on purpose (it has to run
     before first paint), so it depends on nothing but the document. */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function radio(name, value, label) {
    var wrap = el("label", "a11y-row");
    var inp = el("input");
    inp.type = "radio"; inp.name = name; inp.value = String(value);
    inp.addEventListener("change", function () {
      if (!inp.checked) return;
      if (name === "a11y-text") setField("text", Number(value));
      if (name === "a11y-theme") setField("theme", value);
      if (name === "a11y-motion") setField("motion", value);
    });
    wrap.appendChild(inp);
    wrap.appendChild(el("span", null, label));
    return { wrap: wrap, inp: inp };
  }
  function toggle(field, label) {
    var wrap = el("label", "a11y-row a11y-row-switch");
    var inp = el("input", "a11y-switch");
    inp.type = "checkbox";
    inp.setAttribute("role", "switch");
    inp.addEventListener("change", function () { setField(field, inp.checked); });
    wrap.appendChild(inp);
    wrap.appendChild(el("span", null, label));
    return { wrap: wrap, inp: inp };
  }
  function group(legendText) {
    var fs = el("fieldset", "a11y-group");
    fs.appendChild(el("legend", null, legendText));
    return fs;
  }

  function buildUI() {
    if (dlg) return;

    /* The floating button — bottom-LEFT. The corner's other tenants are all
       on the right (the Safety Exit, the edit launcher) or centred (toasts,
       lifted clear of this button by a11y.css at phone widths), and
       --fab-lift raises it over the Skills Guide's lesson bar exactly the
       way it raises the edit launcher. Inline SVG: the standard
       person-in-circle accessibility symbol. */
    var fab = el("button", "a11y-fab");
    fabEl = fab;
    fab.type = "button";
    fab.id = "a11y-fab";
    fab.setAttribute("aria-label", edt("a11y:fab-label", "Accessibility settings"));
    fab.innerHTML = '<svg viewBox="0 0 48 48" width="30" height="30" aria-hidden="true" focusable="false">'
      + '<circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="3"/>'
      + '<circle cx="24" cy="13.5" r="3.4" fill="currentColor"/>'
      + '<path d="M13.5 20.5c4 .9 7.4 1.3 10.5 1.3s6.5-.4 10.5-1.3l-.7 3.4c-3.2.7-6 .9-8.6 1v8.2l3.4 6.4h-3.9l-3-5.7-3 5.7h-3.9l3.4-6.4v-8.2c-2.6-.1-5.4-.3-8.6-1z" fill="currentColor"/>'
      + "</svg>";
    fab.addEventListener("click", function () { openPanel(fab); });
    document.body.appendChild(fab);

    dlg = el("dialog", "a11y-dlg");
    dlg.id = "a11y-dlg";
    dlg.setAttribute("aria-labelledby", "a11y-title");
    var box = el("div", "a11y-box");

    var head = el("div", "a11y-head");
    var title = el("h2", null, edt("a11y:title", "Accessibility Settings"));
    title.id = "a11y-title";
    var closeBtn = el("button", "a11y-x", "×");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", edt("a11y:close", "Close"));
    closeBtn.addEventListener("click", function () { dlg.close(); });
    head.appendChild(title);
    head.appendChild(closeBtn);
    box.appendChild(head);

    box.appendChild(el("p", "a11y-note", edt("a11y:note", "Settings apply at once and are saved on this device.")));

    controls = { text: [], theme: [], motion: [] };
    var gText = group(edt("a11y:text-size", "Text size"));
    [["100", edt("a11y:text-standard", "Standard (100%)")], ["125", edt("a11y:text-large", "Large (125%)")], ["150", edt("a11y:text-xlarge", "Extra large (150%)")]].forEach(function (pair) {
      var r = radio("a11y-text", pair[0], pair[1]);
      controls.text.push({ value: pair[0], inp: r.inp });
      gText.appendChild(r.wrap);
    });
    box.appendChild(gText);

    var gTheme = group(edt("a11y:color-theme", "Color theme"));
    [["system", edt("a11y:theme-system", "System")], ["light", edt("a11y:theme-light", "Light")], ["dark", edt("a11y:theme-dark", "Dark")]].forEach(function (pair) {
      var r = radio("a11y-theme", pair[0], pair[1]);
      controls.theme.push({ value: pair[0], inp: r.inp });
      gTheme.appendChild(r.wrap);
    });
    box.appendChild(gTheme);

    var gDisplay = group(edt("a11y:display", "Display"));
    controls.contrast = toggle("contrast", edt("a11y:contrast", "Higher contrast"));
    gDisplay.appendChild(controls.contrast.wrap);
    controls.spacing = toggle("spacing", edt("a11y:spacing", "Comfortable spacing"));
    gDisplay.appendChild(controls.spacing.wrap);
    controls.links = toggle("links", edt("a11y:links", "Underline all links"));
    gDisplay.appendChild(controls.links.wrap);
    controls.focus = toggle("focus", edt("a11y:focus", "Stronger focus outline"));
    gDisplay.appendChild(controls.focus.wrap);
    box.appendChild(gDisplay);

    var gMotion = group(edt("a11y:motion", "Motion"));
    [["system", edt("a11y:motion-system", "Follow system")], ["reduce", edt("a11y:motion-reduce", "Reduce motion")]].forEach(function (pair) {
      var r = radio("a11y-motion", pair[0], pair[1]);
      controls.motion.push({ value: pair[0], inp: r.inp });
      gMotion.appendChild(r.wrap);
    });
    box.appendChild(gMotion);

    var foot = el("div", "a11y-foot");
    var resetBtn = el("button", "btn btn-secondary a11y-reset", edt("a11y:reset", "Reset to defaults"));
    resetBtn.type = "button";
    resetBtn.addEventListener("click", function () { resetAll(); });
    foot.appendChild(resetBtn);
    box.appendChild(foot);

    statusEl = el("p", "a11y-status", "");
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
    box.appendChild(statusEl);

    var links = el("p", "a11y-links-row");
    var stmt = el("a", null, edt("a11y:statement", "Accessibility Statement"));
    stmt.href = "#/module/legal";
    stmt.addEventListener("click", function () { if (dlg.open) dlg.close(); });
    var report = el("a", null, edt("a11y:report", "Report an accessibility problem"));
    /* The address the Accessibility Statement itself names for accessibility
       requests (modules/legal.json, Accessibility Statement §3). */
    report.href = "mailto:accessibility@badgersupports.org";
    links.appendChild(stmt);
    links.appendChild(el("span", "a11y-sep", " · "));
    links.appendChild(report);
    box.appendChild(links);

    dlg.appendChild(box);
    document.body.appendChild(dlg);
    /* Native dialog close returns focus to the element that held it before
       showModal() in current browsers; where it does not, hand it back. */
    dlg.addEventListener("close", function () {
      if (lastOpener && document.contains(lastOpener)) lastOpener.focus();
    });
    syncControls();
  }

  function syncControls() {
    if (!controls || !current) return;
    controls.text.forEach(function (c) { c.inp.checked = Number(c.value) === current.text; });
    controls.theme.forEach(function (c) { c.inp.checked = c.value === current.themeChoice; });
    controls.motion.forEach(function (c) { c.inp.checked = c.value === current.motionChoice; });
    controls.contrast.inp.checked = current.contrast;
    controls.spacing.inp.checked = current.spacing;
    controls.links.inp.checked = current.links;
    controls.focus.inp.checked = current.focus;
  }

  function openPanel(opener) {
    if (textStale) { teardown(); textStale = false; }
    buildUI();
    lastOpener = opener || document.getElementById("a11y-fab");
    syncControls();
    if (statusEl) statusEl.textContent = "";
    if (!dlg.open) dlg.showModal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", buildUI);
  else buildUI();
})();
