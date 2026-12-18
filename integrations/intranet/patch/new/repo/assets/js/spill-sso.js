/* spill-sso.js — the intranet half of Badger SPILL sign-in (repo/spill-sso.html). 7 October 2026.
 *
 * Reads the request Badger SPILL put in this page's FRAGMENT (#client=…&state=…&challenge=…&
 * redirect=…&nonce=…) — a fragment never reaches a server log — then asks the intranet, with the
 * member's own session, for a one-time code (`spillSsoAuthorize`, netlify/actions/spill.mjs). On
 * success the browser goes back to Badger SPILL's callback with the code; SPILL's server trades it
 * for a signed assertion over a separate, signed server-to-server call. No password ever reaches
 * SPILL. When the member is not signed in here, this page shows the intranet's own sign-in form
 * (the existing `login` action, with its lockouts and checks) and then carries on.
 *
 * Plain script, no framework, no dependency on app.js — the page must work on its own.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  var req = {
    client: params.get("client") || "",
    state: params.get("state") || "",
    challenge: params.get("challenge") || "",
    redirect: params.get("redirect") || "",
    nonce: params.get("nonce") || "",
  };
  /* The request stays in memory; it does not need to sit in the address bar or the history. */
  try { history.replaceState(null, "", location.pathname); } catch (e) { /* older browsers: harmless */ }

  function show(title, text, opts) {
    $("spill-sso-title").textContent = title;
    $("spill-sso-status").textContent = text;
    $("spill-sso-login").hidden = !(opts && opts.login);
    $("spill-sso-next").hidden = !(opts && opts.next);
    if (opts && opts.login) $("spill-sso-user").focus();
  }

  function post(body) {
    return fetch("/api", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); });
  }

  function authorize() {
    show("Signing you in to Badger SPILL…", "One moment while the intranet confirms your account.");
    post({ action: "spillSsoAuthorize", client: req.client, state: req.state, challenge: req.challenge, redirect: req.redirect, nonce: req.nonce })
      .then(function (r) {
        if (r && r.ok && typeof r.redirect === "string" && r.redirect.indexOf(req.redirect + "?") === 0) {
          show("Signed in", "Taking you back to Badger SPILL…");
          location.replace(r.redirect);
          return;
        }
        if (r && r.auth) { show("Sign in to continue", "", { login: true }); return; }
        if (r && r.accept) {
          show("One step on the intranet first", "Please open the intranet and agree to the current privacy notice and terms, then come back and try again.", { next: true });
          return;
        }
        if (r && r.mustChange) {
          show("Set your password first", (r.error || "Set your own intranet password first, then come back to Badger SPILL."), { next: true });
          return;
        }
        show("We couldn’t sign you in", (r && r.error) || "Something went wrong. Try again.", { next: true });
      })
      .catch(function () { show("We couldn’t reach the intranet", "Check your connection and try again.", { next: true }); });
  }

  $("spill-sso-login").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("spill-sso-login-error");
    err.hidden = true;
    post({ action: "login", username: $("spill-sso-user").value, password: $("spill-sso-pass").value })
      .then(function (r) {
        $("spill-sso-pass").value = "";
        if (r && r.ok) {
          if (r.user && r.user.mustChange) {
            show("Set your password first", "Set your own intranet password first, then come back to Badger SPILL.", { next: true });
            return;
          }
          authorize();
          return;
        }
        err.textContent = (r && r.error) || "Incorrect email or password.";
        err.hidden = false;
      })
      .catch(function () { err.textContent = "We couldn’t reach the intranet. Try again."; err.hidden = false; });
  });

  $("spill-sso-retry").addEventListener("click", function (ev) { ev.preventDefault(); authorize(); });

  if (!req.client || !req.state || !req.challenge || !req.redirect) {
    show("This sign-in link is incomplete", "Go back to Badger SPILL and press Student Supporter Login again.");
    return;
  }
  authorize();
})();
