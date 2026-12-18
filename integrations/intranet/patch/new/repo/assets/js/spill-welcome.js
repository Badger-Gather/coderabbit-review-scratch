/* spill-welcome.js — a new member chooses their first password (repo/spill-welcome.html). 8 October 2026.
 *
 * Badger SPILL made this account when the person finished their onboarding forms (spillApplicantAccount,
 * netlify/actions/spill.mjs) and, when they pressed "Set up my account" on their onboarding page,
 * asked for a one-time link to here (spillAccountSetupLink). The token is in the FRAGMENT, which never
 * reaches a server log; it leaves the address bar at once. This page asks who the link is for, takes
 * the password twice, and sends it with the token (spillAccountSetup). Then it points the person at
 * Badger SPILL's portal, where they sign in through the intranet as every supporter does.
 *
 * Plain script, no framework, no dependency on app.js — the page must work on its own.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var m = /[#&]t=([A-Za-z0-9_-]{43,64})/.exec(String(location.hash || ""));
  var token = m ? m[1] : "";
  try { history.replaceState(null, "", location.pathname); } catch (e) { /* older browsers: harmless */ }

  function post(body) {
    return fetch("/api", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); });
  }

  function show(title, text, opts) {
    $("spill-welcome-title").textContent = title;
    $("spill-welcome-status").textContent = text;
    $("spill-welcome-form").hidden = !(opts && opts.form);
    var go = $("spill-welcome-go");
    if (opts && opts.next) {
      go.href = opts.next;
      go.textContent = opts.nextLabel || "Continue";
      $("spill-welcome-next").hidden = false;
    } else {
      $("spill-welcome-next").hidden = true;
    }
  }

  var portal = "";
  if (!token) {
    show("This link is incomplete", "Go back to your Badger SPILL onboarding page and press Set up my account again.");
    return;
  }
  post({ action: "spillAccountSetup", token: token })
    .then(function (r) {
      if (!r || !r.ok) { show("This link has stopped working", (r && r.error) || "Go back to your Badger SPILL onboarding page and press Set up my account again."); return; }
      portal = r.next || "";
      $("spill-welcome-email").textContent = r.email || "";
      $("spill-welcome-user").value = r.email || "";
      show(r.name ? "Welcome, " + r.name + "!" : "Welcome!", "Set up your Badger Supports Connect account.", { form: true });
      $("spill-welcome-pass").focus();
    })
    .catch(function () { show("We couldn’t reach the intranet", "Check your connection and reload this page."); });

  $("spill-welcome-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("spill-welcome-error");
    var a = $("spill-welcome-pass").value, b = $("spill-welcome-pass2").value;
    err.hidden = true;
    if (a.length < 8) { err.textContent = "Passwords must be at least 8 characters."; err.hidden = false; return; }
    if (a !== b) { err.textContent = "The two passwords don’t match."; err.hidden = false; return; }
    var btn = ev.target.querySelector("button");
    btn.disabled = true;
    post({ action: "spillAccountSetup", token: token, password: a })
      .then(function (r) {
        $("spill-welcome-pass").value = ""; $("spill-welcome-pass2").value = "";
        btn.disabled = false;
        if (r && r.ok) {
          token = "";
          var next = r.next || portal;
          show("Your account is ready", next
            ? "Next, sign in to Badger SPILL with this address and password to start your practice SPILL."
            : "You can now sign in to the intranet with this address and password.",
            { next: next || "/", nextLabel: next ? "Continue to Badger SPILL" : "Open the intranet" });
          $("spill-welcome-go").focus();
          return;
        }
        err.textContent = (r && r.error) || "That didn’t work. Try again.";
        err.hidden = false;
      })
      .catch(function () { btn.disabled = false; err.textContent = "We couldn’t reach the intranet. Try again."; err.hidden = false; });
  });
})();
