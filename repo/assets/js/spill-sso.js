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
 *
 * SPILL-SSO-PAGE, 10 October 2026: the page wears Badger SPILL's look, with waiting dots under the status line.
 * show()'s `wait` is the one thing that decides whether they move: only while this page is waiting — on the code,
 * or on the trip back to Badger SPILL. Every other state, a reload's "This sign-in link is incomplete" among them,
 * leaves them hidden. Every request, every id and every message is as it was.
 *
 * SIGNIN-PARITY, 25 October 2026: what the two doors must not differ on — the eye in the password field, one request
 * per press, one account check at a time, the error put in front of the reader — is sso-door.js, loaded first.
 * Every request, id and message is again as it was; spill-sso-pass-show and spill-sso-back are new.
 *
 * Generic Connect requests delegate credential choice to this door. Explicit Google/password requests remain
 * compatible. Only a legacy Google request can carry an email hint; the logo deliberately switches to passwords.
 * Google callbacks restore the validated request in the fragment. SPILL sees no password or Google token.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* Read before the address is cleared below: the word Connect's Google callback left, if this is the way back. */
  var googleBack = SsoDoor.googleReturn();
  var params = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  var req = {
    client: params.get("client") || "",
    state: params.get("state") || "",
    challenge: params.get("challenge") || "",
    redirect: params.get("redirect") || "",
    nonce: params.get("nonce") || "",
  };
  /* Missing/unknown modes remain password-only. Generic mode collects its address on Connect. */
  var provider = ["connect", "google", "password"].indexOf(params.get("provider")) >= 0 ? params.get("provider") : "password";
  var hint = SsoDoor.googleEmail(params.get("hint") || "");
  /* The request stays in memory; it does not need to sit in the address bar or the history. */
  try { history.replaceState(null, "", location.pathname); } catch (e) { /* older browsers: harmless */ }

  /* "Back to Badger SPILL" goes to the real Badger SPILL, or to a copy running on this computer when that is where the
     request came from. Never anywhere else a link could name. The same rule as public-sso.js. */
  try {
    var from = new URL(req.redirect);
    if (from.protocol === "http:" && from.hostname === "localhost") $("spill-sso-back").href = from.origin + "/";
  } catch (e) { /* no request, or not an address: the link keeps the real Badger SPILL */ }

  function show(title, text, opts) {
    $("spill-sso-title").textContent = title;
    $("spill-sso-status").textContent = text;
    $("spill-sso-login").hidden = !(opts && opts.login);
    $("spill-sso-next").hidden = !(opts && opts.next);
    /* Guarded: a copy of the page from before the dots existed has no spill-sso-wait, and must still sign in. */
    var w = $("spill-sso-wait");
    if (w) w.hidden = !(opts && opts.wait);
    if (opts && opts.login) $("spill-sso-user").focus();
  }

  /* The must-change refusal names the door (the public door's remedy, Connect pass 2, 15 November 2026,
     applied here the same day): the words are written with textContent everywhere else on this page, so
     no link could appear in them — this is the one state drawn as nodes, with My Account as a real link
     to Connect's own account page (same origin, /#/account), where the form is headed
     "Create a New Password" while the flag stands. */
  function showDoor(title, opts) {
    $("spill-sso-title").textContent = title;
    var box = $("spill-sso-status");
    box.textContent = "";
    box.appendChild(document.createTextNode("Choose your own password first: in Connect, open "));
    var a = document.createElement("a");
    a.href = "/#/account";
    a.textContent = "My Account";
    box.appendChild(a);
    box.appendChild(document.createTextNode(" and choose Create a New Password, then come back and try again."));
    $("spill-sso-login").hidden = !(opts && opts.login);
    $("spill-sso-next").hidden = !(opts && opts.next);
    /* Guarded, as in show(): a copy of the page from before the dots existed has no spill-sso-wait. */
    var w = $("spill-sso-wait");
    if (w) w.hidden = !(opts && opts.wait);
  }

  function post(body) {
    return fetch("/api", {
      method: "POST", credentials: "same-origin",
      headers: { "content-type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(body),
    }).then(function (r) { return r.json(); });
  }

  function authorize() {
    show("Signing In to Badger SPILL…", "Verifying your Badger Supports Connect account.", { wait: true });
    return post({ action: "spillSsoAuthorize", client: req.client, state: req.state, challenge: req.challenge, redirect: req.redirect, nonce: req.nonce,
                  provider: provider })
      .then(function (r) {
        /* H-C3, rebuilt 28 November 2026: the code returns by form POST (SsoDoor.formPost
           checks the action is exactly the callback this page asked for before it submits
           anything), so it never sits in an address bar, history or a log. */
        if (r && r.ok && SsoDoor.formPost(r.formPost, req.redirect)) {
          show("Signed In", "Returning to Badger SPILL…", { wait: true });
          return true;
        }
        if (r && r.auth) {
          show("Sign In to Continue", "", { login: true });
          /* GOOGLE-SIGNIN — SPILL already asked for the address: with Google on here, go straight on, once. Not on the
             way back from Google (a refusal there is shown, not repeated) and not after a press of the logo. */
          if (hint && provider === "google" && !googleBack && !autoStarted) {
            autoStarted = true;
            door.ready.then(function () { if (door.google()) door.start(); });
          }
          return;
        }
        if (r && r.accept) {
          show("Agreement Required", "Please open Badger Supports Connect and agree to the current privacy notice and terms, then return and try again.", { next: true });
          return;
        }
        if (r && r.mustChange) {
          showDoor("Set Your Password First", { next: true });
          return;
        }
        show("Unable to Sign In", (r && r.error) || "Please try again.", { next: true });
      })
      .catch(function () { show("Unable to Reach Badger Supports Connect", "Please check your connection and try again.", { next: true }); });
  }

  /* One account check at a time (sso-door.js): Try again, the sign-in and the first load all go through it. */
  var check = SsoDoor.single(authorize);
  SsoDoor.reveal($("spill-sso-pass"), $("spill-sso-pass-show"));

  var autoStarted = false;
  /* The password sign-in, as it always was; SsoDoor.signin() calls it when the form is on the password route. */
  function passwordLogin() {
    var err = $("spill-sso-login-error");
    err.hidden = true;
    return post({ action: "login", username: $("spill-sso-user").value, password: $("spill-sso-pass").value, captchaToken: SsoDoor.captcha.take("spill-sso") })
      .then(function (r) {
        $("spill-sso-pass").value = "";
        SsoDoor.captcha.note("spill-sso", r);
        if (r && r.ok) {
          if (r.user && r.user.mustChange) {
            showDoor("Set Your Password First", { next: true });
            return;
          }
          check();
          return;
        }
        SsoDoor.fail(err, (r && r.error) || "Incorrect Email or Password. Please try again.");
      })
      .catch(function () { SsoDoor.fail(err, "Unable to Reach Badger Supports Connect. Please try again."); });
  }
  $("spill-sso-retry").addEventListener("click", function (ev) { ev.preventDefault(); check(); });

  if (!req.client || !req.state || !req.challenge || !req.redirect) {
    show("Incomplete Sign-In Link", "Please return to Badger SPILL and select Student Supporter Login again.", { next: true });
    return;
  }
  /* The sign-in form's controller asks Connect for the route and the quote, so it starts only for a whole request: a
     reload, which has none, asks nothing (ops/browser_check.mjs, the door's reload line). */
  var door = SsoDoor.signin({
    id: "spill-sso", door: "spill", post: post, waiting: "Signing In…", back: googleBack, hint: hint,
    resume: function () { return { client: req.client, state: req.state, challenge: req.challenge, redirect: req.redirect, nonce: req.nonce }; },
    provider: function () { return provider; },
    passwordLogin: passwordLogin,
    onMode: function (pw) { if (pw) provider = "password"; },
  });

  check();
})();
