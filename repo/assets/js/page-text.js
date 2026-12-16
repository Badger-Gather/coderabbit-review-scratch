/* page-text.js — THE STANDALONE PAGES' WORDING (editability fix, 3 December 2026).
 *
 * The five pages that stand alone — application status, the account-setup invite,
 * leadership onboarding, the form attachment and the exit survey — load no editor
 * and no app.js, so their words stood outside the copy system: a director could
 * change none of them, which the editability audit of 3 December 2026 counted as
 * the largest of Connect's three gaps. This file is their door into it. It defines
 * the same edt/edf the portal uses, under the same rule: a wording saved in the
 * copy editor wins, and until one is saved the page prints its built-in words —
 * byte for byte the words it has always printed, because the built-ins below each
 * call site are those words, moved, never rewritten.
 *
 * The saved wordings come from the publicCopyText action (netlify/actions/
 * content.mjs), which answers ONLY these pages' keys and the accessibility
 * panel's out of the overrides document. Those pages are public and their
 * built-in words already ship in readable script, so nothing member-only rides
 * along; the prefixes it answers are the ones named here.
 *
 * PAGE_TEXT.ready settles when the saved wordings have arrived OR after a short
 * wait, whichever comes first. A wording store that hiccups must never hold a
 * page hostage: each page waits for it before its first paint, stamps its shell's
 * words through edt() at once (the built-ins, so nothing flickers) and again when
 * it settles (the saved wordings, if any). Overrides are cleaned the way the
 * portal's own edt cleans them (plainOnly in app.js and door.js): a saved wording
 * is plain text, never markup. Built-ins are returned exactly as written.
 */
(function () {
  "use strict";

  var PREFIXES = ["appstatus:", "invite:", "onb:", "formfile:", "exit:", "a11y:"];
  var saved = {};

  function plainOnly(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, "").replace(/[<>]/g, "");
  }
  function ovText(key) { return typeof saved[key] === "string" ? saved[key] : null; }

  function edt(key, fallback) {
    var v = ovText(key);
    return v == null ? String(fallback == null ? "" : fallback) : plainOnly(v);
  }
  function edf(key, tpl, vars) {
    return edt(key, tpl).replace(/\{(\w+)\}/g, function (m, k) {
      return vars && vars[k] != null ? String(vars[k]) : m;
    });
  }

  var ready = new Promise(function (resolve) {
    var done = false;
    var finish = function () { if (!done) { done = true; resolve(); } };
    setTimeout(finish, 1200);
    try {
      fetch("/api", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({ action: "publicCopyText" }),
      }).then(function (r) { return r.json(); }).then(function (r) {
        if (r && r.ok && r.text && typeof r.text === "object") {
          for (var k in r.text) {
            if (typeof r.text[k] === "string" && PREFIXES.some(function (p) { return k.indexOf(p) === 0; })) saved[k] = r.text[k];
          }
        }
        finish();
      }, finish);
    } catch (e) { finish(); }
  });

  window.PAGE_TEXT = { ready: ready, prefixes: PREFIXES, edt: edt, edf: edf };
  window.edt = edt;
  window.edf = edf;
})();
