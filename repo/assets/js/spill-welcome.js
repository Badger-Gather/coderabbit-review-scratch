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
    /* WF265-3 — the same 30-second timeout apiReal() carries: a hung request ends
       in this page's existing failure path instead of spinning for ever. */
    var ctl = null;
    try {
      if (typeof AbortController !== "undefined") {
        ctl = new AbortController();
        setTimeout(function () { try { ctl.abort(); } catch (e) { /* already gone */ } }, 30000);
      }
    } catch (e) { ctl = null; }
    var opts = {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body),
    };
    if (ctl) opts.signal = ctl.signal;
    return fetch("/api", opts).then(function (r) { return r.json(); });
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
  var accountEmail = "";
  if (window.SsoDoor) { SsoDoor.reveal($("spill-welcome-pass"), $("spill-welcome-pass-show")); SsoDoor.reveal($("spill-welcome-pass2"), $("spill-welcome-pass2-show")); }
  if (!token) {
    show("Incomplete Setup Link", "Please return to your Badger SPILL onboarding page and select Set Up My Account again.");
    return;
  }
  post({ action: "spillAccountSetup", token: token })
    .then(function (r) {
      if (!r || !r.ok) { show("Setup Link Unavailable", (r && r.error) || "Please return to your Badger SPILL onboarding page and select Set Up My Account again."); return; }
      portal = r.next || "";
      accountEmail = r.email || "";
      $("spill-welcome-email").textContent = r.email || "";
      var exp = $("spill-welcome-expiry");
      if (exp && r.expiresAt) {
        var when = new Date(r.expiresAt);
        if (!isNaN(when.getTime())) exp.textContent = "This set-up link works until " + when.toLocaleString(undefined, { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" }) + " Central Time.";
      }
      $("spill-welcome-user").value = r.email || "";
      show(r.name ? "Welcome, " + r.name + "!" : "Welcome!", "Please set a password for Badger Supports Connect and Badger SPILL.", { form: true });
      $("spill-welcome-pass").focus();
    })
    .catch(function () { show("Unable to Reach Badger Supports Connect", "Please check your connection, then return to your Badger SPILL onboarding page and select Set Up My Account again."); });

  $("spill-welcome-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("spill-welcome-error");
    var a = $("spill-welcome-pass").value, b = $("spill-welcome-pass2").value;
    err.hidden = true;
    if (a.length < 8) { err.textContent = "Password Must Be at Least 8 Characters. Please enter a longer password."; err.hidden = false; return; }
    if (a !== b) { err.textContent = "Passwords Do Not Match. Please enter matching passwords."; err.hidden = false; return; }
    var btn = ev.target.querySelector("button");
    btn.disabled = true;
    post({ action: "spillAccountSetup", token: token, password: a })
      .then(function (r) {
        $("spill-welcome-pass").value = ""; $("spill-welcome-pass2").value = "";
        btn.disabled = false;
        if (r && r.ok) {
          token = "";
          var next = r.next || portal;
          show("Password Set", next
            ? "Please sign in to Badger SPILL with " + (accountEmail || "this email address") + " and the password you just set."
            : "Please sign in to Badger Supports Connect with " + (accountEmail || "this email address") + " and the password you just set.",
            { next: next || "/", nextLabel: next ? "Continue to Badger SPILL" : "Open Badger Supports Connect" });
          $("spill-welcome-go").focus();
          return;
        }
        err.textContent = (r && r.error) || "Unable to Set Password. Please try again.";
        err.hidden = false;
      })
      .catch(function () { btn.disabled = false; err.textContent = "Unable to Reach Badger Supports Connect. Please try again."; err.hidden = false; });
  });
})();
