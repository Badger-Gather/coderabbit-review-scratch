/* accessibility.js — the public Accessibility Statement page (repo/accessibility.html).
 *
 * One read: modules/legal.json, the published legal document — the same file, and so the same
 * words, the application's own legal page (#/module/legal) draws for a signed-in member. This
 * page prints only the statement part of that document (its `accessTitle` and `access`
 * sections), because the statement is the part a signed-out visitor is promised: the sign-in
 * screen links to it, and the application's files are served to members only, so the
 * application cannot be the one to show it before sign-in.
 *
 * The section headings are written with textContent; each section's body is the document's own
 * HTML, set as the application sets it — the published file is the cleaned, served body of a
 * document a director edits, and this page adds no words of its own to it. An answer that is
 * not the document, a statement the answer leaves out, and a request that fails are all shown
 * as a failure with the address the statement itself names: this page never shows a statement
 * the file did not send. It stores nothing: no cookie, no local storage, no record of the visit.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function draw(doc) {
    if (doc && typeof doc.accessTitle === "string" && doc.accessTitle) $("a11y-title").textContent = doc.accessTitle;
    var host = $("a11y-doc");
    while (host.firstChild) host.removeChild(host.firstChild);
    doc.access.forEach(function (section) {
      var s = el("section", "a11y-section");
      if (section && typeof section.h === "string" && section.h) s.appendChild(el("h2", null, section.h));
      var body = el("div", "a11y-html");
      body.innerHTML = section && typeof section.html === "string" ? section.html : "";
      s.appendChild(body);
      host.appendChild(s);
    });
  }

  function failed() {
    var host = $("a11y-doc");
    while (host.firstChild) host.removeChild(host.firstChild);
    $("a11y-failed").hidden = false;
  }

  fetch("modules/legal.json", { credentials: "same-origin", cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("the statement file answered " + r.status); return r.json(); })
    .then(function (doc) {
      if (!doc || !Array.isArray(doc.access) || !doc.access.length) { failed(); return; }
      draw(doc);
    })
    .catch(function () { failed(); });
})();
