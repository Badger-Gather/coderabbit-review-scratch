/* public-sso.js — Connect's half of the public website's staff sign-in (repo/public-sso.html). 20 October 2026.
 *
 * Reads the request the website put in this page's FRAGMENT (#client=…&state=…&challenge=…&redirect=…&nonce=…) —
 * a fragment never reaches a server log — then asks Connect, with the director's own session, for a one-time code
 * (`publicSsoAuthorize`, netlify/actions/publicsite.mjs). On success the browser carries the code back to the
 * website's callback in a form POST (H-C3, 30 November 2026 — never in the address); the website's server
 * trades it for a signed note over a separate, signed
 * server-to-server call. No password ever reaches the website. When nobody is signed in here, this page shows
 * Connect's own sign-in form (the existing `login` action, with its lockouts and checks) and then carries on.
 *
 * The same steps as spill-sso.js, kept apart so either can change without the other. Plain script, no framework,
 * no dependency on app.js — the page must work on its own.
 *
 * SIGNIN-PARITY, 25 October 2026: what the two doors must not differ on — the eye in the password field, one request
 * per press, one account check at a time, the error put in front of the reader — is sso-door.js, loaded first.
 * Every request, every id and every message is as it was.
 *
 * GOOGLE-SIGNIN, 30 October 2026: the credential-entry state is SsoDoor.signin() — with Google on in Connect, one email
 * field and Sign in, continued through Google, the logo revealing the password field for this visit. Connect's callback
 * brings the browser back here with the request in the fragment and a word in the address (?google=…); "done" carries
 * on to the code exactly as a password sign-in does. After a press of the logo this door asks Connect for a password
 * session (`provider: "password"`), so a session Connect opened through Google is not reused for it. Still no password
 * reaches the website, and the website still holds no Google client.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* Read before the address is cleared below: the word Connect's Google callback left, if this is the way back. */
  var googleBack = SsoDoor.googleReturn();
  var passwordOnly = false;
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

  /* "Back to the website" goes to the real website, or to a copy running on this computer when that is where the
     request came from. Never anywhere else a link could name. */
  try {
    var from = new URL(req.redirect);
    if (from.protocol === "http:" && from.hostname === "localhost") $("public-sso-back").href = from.origin + "/";
  } catch (e) { /* no request, or not an address: the link keeps the real website */ }

  /* The must-change refusal names the door (PUBLIC-QOL-FORMS-SIGNIN section B, built in the
     second Connect pass, 15 November 2026): the words are written with textContent everywhere
     else on this page, so no link could appear in them — this is the one state drawn as nodes,
     with My Account as a real link to Connect's own account page (same origin, /#/account),
     where the form is headed "Create a New Password" while the flag stands. */
  function showDoor(title, opts) {
    $("public-sso-title").textContent = title;
    var box = $("public-sso-status");
    box.textContent = "";
    box.appendChild(document.createTextNode("Choose your own password first: in Connect, open "));
    var a = document.createElement("a");
    a.href = "/#/account";
    a.textContent = "My Account";
    box.appendChild(a);
    box.appendChild(document.createTextNode(" and choose Create a New Password, then come back and try again."));
    $("public-sso-login").hidden = !(opts && opts.login);
    $("public-sso-next").hidden = !(opts && opts.next);
    $("public-sso-wait").hidden = !(opts && opts.wait);
  }

  function show(title, text, opts) {
    $("public-sso-title").textContent = title;
    $("public-sso-status").textContent = text;
    $("public-sso-login").hidden = !(opts && opts.login);
    $("public-sso-next").hidden = !(opts && opts.next);
    $("public-sso-wait").hidden = !(opts && opts.wait);
    if (opts && opts.login) $("public-sso-user").focus();
  }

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

  function authorize() {
    show("Signing you in to the website…", "One moment while Connect confirms your account.", { wait: true });
    return post({ action: "publicSsoAuthorize", client: req.client, state: req.state, challenge: req.challenge, redirect: req.redirect, nonce: req.nonce,
                  provider: passwordOnly ? "password" : "" })
      .then(function (r) {
        /* H-C3, 30 November 2026: the code returns by form POST (SsoDoor.formPost checks the
           action is exactly the callback this page asked for before it submits anything), so
           it never sits in an address bar, history or a log. */
        if (r && r.ok && SsoDoor.formPost(r.formPost, req.redirect)) {
          show("Signed in", "Taking you back to the website…", { wait: true });
          return true;
        }
        if (r && r.auth) { show("Sign in to continue", "", { login: true }); return; }
        if (r && r.accept) {
          show("One step on Connect first", "Please open Connect and agree to the current privacy notice and terms, then come back and try again.", { next: true });
          return;
        }
        if (r && r.mustChange) {
          showDoor("Set your password first", { next: true });
          return;
        }
        if (r && r.notStaff) {
          show("This part of the website is for directors", (r.error || "Your Connect account is not a director's."), { next: true });
          return;
        }
        show("We couldn’t sign you in", (r && r.error) || "Unable to sign in. Try again.", { next: true });
      })
      .catch(function () { show("We couldn’t reach Connect", "Check your connection and try again.", { next: true }); });
  }

  /* One account check at a time (sso-door.js): Try again, the sign-in and the first load all go through it. */
  var check = SsoDoor.single(authorize);
  SsoDoor.reveal($("public-sso-pass"), $("public-sso-pass-show"));

  /* The password sign-in, as it always was; SsoDoor.signin() calls it when the form is on the password route. */
  function passwordLogin() {
    var err = $("public-sso-login-error");
    err.hidden = true;
    return post({ action: "login", username: $("public-sso-user").value, password: $("public-sso-pass").value, captchaToken: SsoDoor.captcha.take("public-sso") })
      .then(function (r) {
        $("public-sso-pass").value = "";
        SsoDoor.captcha.note("public-sso", r);
        if (r && r.ok) {
          if (r.user && r.user.mustChange) {
            showDoor("Set your password first", { next: true });
            return;
          }
          check();
          return;
        }
        SsoDoor.fail(err, (r && r.error) || "Incorrect email or password.");
      })
      .catch(function () { SsoDoor.fail(err, "We couldn’t reach Connect. Try again."); });
  }
  $("public-sso-retry").addEventListener("click", function (ev) { ev.preventDefault(); check(); });

  if (!req.client || !req.state || !req.challenge || !req.redirect) {
    show("This sign-in link is incomplete", "Go back to the Badger Supports website and press Staff sign-in again.", { next: true });
    return;
  }
  /* The sign-in form's controller asks Connect for the route and the quote, so it starts only for a whole request: a
     reload, which has none, asks nothing (ops/browser_check.mjs, the door's reload line). */
  SsoDoor.signin({
    id: "public-sso", door: "public", post: post, waiting: "Signing in…", back: googleBack,
    resume: function () { return { client: req.client, state: req.state, challenge: req.challenge, redirect: req.redirect, nonce: req.nonce }; },
    provider: function () { return passwordOnly ? "password" : ""; },
    passwordLogin: passwordLogin,
    onMode: function (pw) { passwordOnly = !!pw; },
  });

  check();
})();
