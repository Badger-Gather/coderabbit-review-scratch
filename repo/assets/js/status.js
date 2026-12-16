/* status.js — the public Status page (repo/status.html).
 *
 * One read, publicStatus (netlify/actions/health.mjs): the overall state, each broad part's state and when they were
 * read. A state this page does not know, a part the answer leaves out, an answer that is not ok and a request that fails
 * are all shown as Unknown — the page never shows a state the server did not send. It reads again only when somebody
 * presses Check Again, and it stores nothing: no cookie, no local storage, no record of the visit.
 *
 * Plain script, no framework, no dependency on app.js — the page must work when the rest of Connect does not. Every
 * word is written with textContent, never as HTML.
 *
 * Saved wording (Status Edit, 3 December 2026): a super admin may save some of this page's words from
 * Admin › Maintenance › Health (adminSaveStatusWording, netlify/actions/health.mjs). The answer then carries
 * `words`, and each word it names replaces the built-in one below; a word the answer does not name keeps its
 * built-in text. The could-not-reach text is never replaced — it is what the page says when no answer came.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  var PARTS = [
    { id: "website", name: "Connect Website", help: "The website and the server behind it." },
    { id: "email", name: "Email", help: "Welcome emails, announcements and volunteer emails." }
  ];
  var STATES = {
    operational: { word: "Working", mark: "✓" },
    paused: { word: "Paused", mark: "‖" },
    degraded: { word: "Problem", mark: "!" },
    unknown: { word: "Unknown", mark: "?" }
  };
  var OVERALL = {
    operational: { title: "Everything is working", help: "No part of Connect listed below has a problem." },
    degraded: { title: "Some parts have a problem", help: "The list below says which." },
    unknown: { title: "Status unknown", help: "This page could not confirm every part just now. Unknown does not mean down. A recent email check-in alone does not verify delivery." }
  };
  var FAILED = { title: "Status unknown", help: "This page could not reach Connect just now. That does not mean Connect is down." };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var known = function (s) { return Object.prototype.hasOwnProperty.call(STATES, s) ? s : "unknown"; };

  function draw(answer) {
    var got = {};
    if (answer) answer.parts.forEach(function (p) { if (p && typeof p.id === "string") got[p.id] = known(p.state); });
    var overall = answer ? known(answer.overall) : "unknown";
    if (overall === "paused") overall = "operational";
    var W = (answer && answer.words) || {};
    var word = function (k, dflt) { return typeof W[k] === "string" && W[k] ? W[k] : dflt; };
    var o = answer ? { title: word("overall." + overall + ".title", OVERALL[overall].title),
                       help: word("overall." + overall + ".help", OVERALL[overall].help) } : FAILED;
    $("st-banner").className = "st-banner is-" + overall;
    $("st-mark").textContent = STATES[overall].mark;
    $("st-overall").textContent = o.title;
    var pausedCount = PARTS.filter(function (part) { return got[part.id] === "paused"; }).length;
    $("st-help").textContent = answer && overall === "operational" && pausedCount
      ? (pausedCount === 1 ? "One part of Connect is paused on purpose. The list below says which." : "Some parts of Connect are paused on purpose. The list below says which.")
      : o.help;
    var t = answer ? new Date(answer.checkedAt) : null;
    $("st-checked").textContent = t && !isNaN(t.getTime())
      ? "Checked " + t.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "."
      : "";
    var list = $("st-parts");
    while (list.firstChild) list.removeChild(list.firstChild);
    PARTS.forEach(function (part) {
      var state = got[part.id] || "unknown";
      var li = el("li", "st-part is-" + state);
      li.setAttribute("data-part", part.id);
      li.setAttribute("data-state", state);
      var words = el("div", "st-words");
      words.appendChild(el("h3", null, word("part." + part.id + ".name", part.name)));
      var pausedHelp = word("part." + part.id + ".paused", part.paused);
      words.appendChild(el("p", null, state === "paused" && pausedHelp ? pausedHelp : word("part." + part.id + ".help", part.help)));
      var pill = el("span", "st-pill");
      pill.appendChild(el("span", "st-pill-mark", STATES[state].mark)).setAttribute("aria-hidden", "true");
      pill.appendChild(document.createTextNode(word("state." + state, STATES[state].word)));
      li.appendChild(words);
      li.appendChild(pill);
      list.appendChild(li);
    });
  }

  var busy = false;
  function check() {
    if (busy) return;
    busy = true;
    var btn = $("st-again");
    btn.disabled = true;
    /* WF265-3 — the same 30-second timeout apiReal() carries; the catch below
       already draws the failure state. */
    var ctl = null;
    try {
      if (typeof AbortController !== "undefined") {
        ctl = new AbortController();
        setTimeout(function () { try { ctl.abort(); } catch (e) { /* already gone */ } }, 30000);
      }
    } catch (e) { ctl = null; }
    fetch("/api", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ action: "publicStatus" }),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) { return r.json(); })
      .then(function (a) { draw(a && a.ok === true && Array.isArray(a.parts) ? a : null); })
      .catch(function () { draw(null); })
      .then(function () { busy = false; btn.disabled = false; });
  }

  $("st-again").addEventListener("click", check);
  check();
})();
