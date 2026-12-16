/* sso-door.js — what the two sign-in doors share: the public website's (repo/public-sso.html, public-sso.js) and Badger
 * SPILL's (repo/spill-sso.html, spill-sso.js). SIGNIN-PARITY, 25 October 2026.
 *
 * Each door keeps its own steps, words and look; this file holds the four behaviours they must not differ on:
 *   reveal      the eye button inside the password field. Its name moves between Show Password and Hide Password
 *               with the field, aria-pressed with it, and the focus stays in the field — as Connect's own sign-in.
 *   onePerPress one sign-in request per press. Until the answer comes back — any answer, or none — the button is held,
 *               says what it is waiting on, and the form is marked busy; a second click or a second Enter sends
 *               nothing. Measured before this file existed: two quick presses sent two logins, on both doors.
 *   single      one account check at a time, and none at all once the page is on its way back to the other site.
 *   fail        an error beside the button, put in front of the reader: shown, focused, and announced by the
 *               paragraph's own role="alert".
 * Plain script, no framework, no dependency on app.js: each door must work on its own. Loaded before the door's own
 * script. Nothing here sends a request or reads a field the door did not hand it.
 *
 * GOOGLE-SIGNIN, 30 October 2026 (QUEUE.md GOOGLE-SIGNIN) adds the fifth, signin(): the credential-entry state both doors
 * share. With Google on for the door (Connect's signinConfig answers `google`), the form is one email field and Sign in,
 * and the press goes to Google through Connect's googleStart; the logo is the password door, for this visit only, held
 * in a variable and never stored. Google off, unconfigured, or a config read that failed: the password form exactly as
 * it was. The quote, from the one list Connect Settings holds, is picked once on arrival. Google return codes match
 * googleReturnWord() in app.js; these doors keep their display text in GOOGLE_WORDS because they cannot load app.js.
 *
 * SIGNIN-DOOR-SENTENCE-CASE, 10 November 2026: the website door's Google words and logo label are sentence case, as
 * the website's own sign-in is; SPILL's door keeps the reviewed title case. GOOGLE_WORDS remains SPILL's set,
 * unchanged; the website door's set is GOOGLE_WORDS_PUBLIC, and signin() picks by door.
 *
 * CAPTCHA-GATE, 13 November 2026 adds the sixth behaviour, captcha: both doors post passwords to the same
 * `login` action as Connect's own form, so the server's Turnstile gate (netlify/lib/captcha.mjs) covers
 * them, and a member challenged here needs the check drawn here — the machinery below, in the main form's
 * shape, so the two cannot drift on the thing that matters: drawn only when an answer requires it, one
 * token per attempt, a fresh token after every answer that still requires it.
 */
(function () {
  "use strict";
  var ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">';
  var EYE = ICON.replace('<svg ', '<svg data-im-key="direct:eye" ') + '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = ICON.replace('<svg ', '<svg data-im-key="direct:eye-off" ') + '<path d="M3 3l18 18M10.6 5.3A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17.8 17.8 0 0 1-3.2 4M6.2 6.2A16.9 16.9 0 0 0 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

  if (window.BSI && window.BSI.iconMotion) window.BSI.iconMotion.registerCatalog("direct", { eye: EYE, "eye-off": EYE_OFF });

  function reveal(input, button) {
    if (!input || !button) return;
    var set = function (shown) {
      input.type = shown ? "text" : "password";
      button.setAttribute("aria-pressed", shown ? "true" : "false");
      button.setAttribute("aria-label", shown ? "Hide Password" : "Show Password");
      button.innerHTML = shown ? EYE_OFF : EYE;
    };
    set(false);
    button.addEventListener("click", function () {
      set(input.type === "password");
      input.focus();
    });
  }

  /* start() sends the request and returns its promise. Whatever that promise does, the controls come back. Returns the
     function that brings them back, for a page the back-forward cache restores while it was on its way out. */
  function onePerPress(form, button, waiting, start) {
    var resting = button.textContent, busy = false;
    var done = function () {
      busy = false;
      button.disabled = false;
      button.textContent = resting;
      form.removeAttribute("aria-busy");
    };
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (busy) return;
      busy = true;
      button.disabled = true;
      button.textContent = waiting;
      form.setAttribute("aria-busy", "true");
      var p;
      try { p = Promise.resolve(start()); } catch (e) { p = Promise.reject(e); }
      p.then(done, done);
    });
    return done;
  }

  /* run() returns a promise; it resolves true when the page has left for the other site, and then nothing runs again. */
  function single(run) {
    var out = false;
    return function () {
      if (out) return;
      out = true;
      var p;
      try { p = Promise.resolve(run()); } catch (e) { p = Promise.reject(e); }
      p.then(function (left) { out = left === true; }, function () { out = false; });
    };
  }

  function fail(el, text) {
    el.textContent = text;
    el.hidden = false;
    el.setAttribute("tabindex", "-1");
    el.focus();
  }

  /* ---------------- GOOGLE-SIGNIN ---------------- */
  var GOOGLE_WORDS = {
    cancelled: "Google Sign-In Cancelled. Please select Sign In to try again.",
    expired: "The sign-in expired or started in another window. Please select Sign In to try again.",
    off: "Google Sign-In Disabled. Please sign in with your Badger Supports password.",
    unavailable: "Unable to Reach Google. Please try again in a moment.",
    nomatch: "Google Account Does Not Match. Please choose the Google account for the email entered, or contact a director.",
    taken: "Google Account Linked to Another Connect Account. Please contact a director.",
    inactive: "Account Inactive. Please contact a director.",
    geo: "Sign-in is available only within the United States. If you’re traveling, please contact a director.",
    locked: "Too Many Sign-In Attempts. Please wait 15 minutes and try again.",
    failed: "Google Sign-In Not Completed. Please select Sign In to try again."
  };
  /* The website door's set: the same words in sentence case (SIGNIN-DOOR-SENTENCE-CASE). geo is already sentence
     case, so it is the one entry the two sets share word for word. */
  var GOOGLE_WORDS_PUBLIC = {
    cancelled: "Google sign-in cancelled. Please select Sign in to try again.",
    expired: "The sign-in expired or started in another window. Please select Sign in to try again.",
    off: "Google sign-in disabled. Please sign in with your Badger Supports password.",
    unavailable: "Unable to reach Google. Please try again in a moment.",
    nomatch: "Google account does not match. Please choose the Google account for the email entered, or contact a director.",
    taken: "Google account linked to another Connect account. Please contact a director.",
    inactive: "Account inactive. Please contact a director.",
    geo: "Sign-in is available only within the United States. If you’re traveling, please contact a director.",
    locked: "Too many sign-in attempts. Please wait 15 minutes and try again.",
    failed: "Google sign-in not completed. Please select Sign in to try again."
  };
  /* The logo button's name on each door: the password door, in that door's own case. */
  var LOGO_WORDS = { public: "Use password sign-in", spill: "Use Password Sign-In" };
  /* The word Connect's callback left in this page's address (?google=…), or "". The door clears the address itself. */
  function googleReturn() {
    var w = "";
    try { w = new URLSearchParams(location.search).get("google") || ""; } catch (e) { w = ""; }
    if (!w) return "";
    return w === "done" || Object.prototype.hasOwnProperty.call(GOOGLE_WORDS, w) ? w : "failed";
  }
  /* The two exact domains (allowedGoogleEmail in netlify/lib/google-auth.mjs). The server checks again. */
  function googleEmail(raw) {
    var e = String(raw || "").trim().toLowerCase();
    if (e.length > 254 || !/^[^\s@<>"'`,;:()\\[\]]{1,64}@[a-z0-9.-]+$/.test(e)) return "";
    var d = e.slice(e.indexOf("@") + 1);
    return d === "wisc.edu" || d === "badgersupports.org" ? e : "";
  }
  var GOOGLE_AT = /^https:\/\/accounts\.google\.com\//;
  var LOCAL_AT = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/;

  /* signin(o) wires the door's form. o: id (the element prefix), door ("public" or "spill"), post(body) → promise,
     resume() → the request to carry through Google, provider() → what this door is asking Connect for ("google" or
     "password"; the door's own rule), passwordLogin() → the door's existing password sign-in (returns its promise),
     onMode(password) → told when the logo is pressed, waiting (the button's word while out), back (a Google return
     word), hint (an address to start with). Returns { ready, start }: ready resolves with the config once it is in;
     start() presses Sign in on the person's behalf (Badger SPILL's door, handed an address SPILL collected). */
  function signin(o) {
    var $ = function (s) { return document.getElementById(o.id + "-" + s); };
    var form = $("login"), user = $("user"), pass = $("pass"), row = $("pass-row"), err = $("login-error");
    var slot = $("logo-slot"), quoteEl = $("quote"), button = form.querySelector('button[type="submit"]');
    var state = { cfg: null, password: false };
    var words = o.door === "public" ? GOOGLE_WORDS_PUBLIC : GOOGLE_WORDS;
    var logoWords = LOGO_WORDS[o.door] || LOGO_WORDS.spill;
    var reachWords = o.door === "public" ? "Unable to reach Badger Supports Connect. Please try again." : "Unable to Reach Badger Supports Connect. Please try again.";
    var KEY = "bsi_gs_email:" + o.door;
    /* Cache the semantic original only: the motion adapter may already have staged a
       decorative sibling by the time configuration arrives. Never clone its play button. */
    var logoOriginal = slot && slot.querySelector("img:not(.im-logo-layer)");
    var logoCopy = logoOriginal && logoOriginal.cloneNode(false);
    if (logoCopy) logoCopy.classList.remove("im-logo-original", "im-logo-active");
    var logoImg = logoCopy ? logoCopy.outerHTML : "";
    function apply() {
      var google = !!(state.cfg && state.cfg.google) && !state.password;
      if (row) row.hidden = google;
      Array.prototype.forEach.call(form.querySelectorAll("[data-pw-only]"), function (el) { el.hidden = google; });
      if (pass) { pass.disabled = google; pass.required = !google; if (google) pass.value = ""; }
      form.setAttribute("data-mode", google ? "google" : "password");
      if (slot) {
        if (google) {
          slot.innerHTML = '<button type="button" class="logo-btn" id="' + o.id + "-logo-btn\" aria-label=\"" + logoWords + "\" title=\"" + logoWords + "\">" +
            logoImg.replace(/\salt="[^"]*"/, ' alt=""') + "</button>";
          slot.querySelector("button").addEventListener("click", usePassword);
        } else slot.innerHTML = logoImg;
      }
    }
    function usePassword() {
      state.password = true;
      if (err) { err.hidden = true; err.textContent = ""; }
      apply();
      if (o.onMode) o.onMode(true);
      (user && !user.value ? user : pass || user).focus();
    }
    function startGoogle() {
      var email = googleEmail(user.value);
      if (err) err.hidden = true;
      if (!email) { fail(err, "Please use your wisc.edu or badgersupports.org email address."); return Promise.resolve(); }
      return o.post({ action: "googleStart", door: o.door, email: email, provider: o.provider(), resume: o.resume() }).then(function (r) {
        var url = r && r.ok && typeof r.url === "string" ? r.url : "";
        var local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
        if (!url || !(GOOGLE_AT.test(url) || (local && LOCAL_AT.test(url)))) {
          if (r && r.google === false && state.cfg) { state.cfg.google = false; apply(); }
          fail(err, (r && r.error) || words.failed);
          return;
        }
        try { sessionStorage.setItem(KEY, email); } catch (e) { /* private mode: the address is not put back */ }
        button.textContent = "Authenticating…";
        location.assign(url);
        return new Promise(function () { /* the page is leaving; the controls stay held */ });
      }, function () { fail(err, reachWords); });
    }
    var reset = onePerPress(form, button, o.waiting || "Signing In…", function () {
      if (state.cfg && state.cfg.google && !state.password) return startGoogle();
      return o.passwordLogin();
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) reset(); });
    if (o.back && o.back !== "done") {
      var typed = "";
      try { typed = sessionStorage.getItem(KEY) || ""; } catch (e) { typed = ""; }
      if (typed && user) user.value = typed;
    }
    if (o.hint && user && !user.value) user.value = o.hint;
    if (row) row.hidden = true;
    var ready = o.post({ action: "signinConfig", door: o.door, provider: o.provider() }).then(function (r) {
      return r && r.ok ? r : { google: false, quotes: [] };
    }, function () { return { google: false, quotes: [] }; }).then(function (cfg) {
      state.cfg = cfg;
      captcha.configure(o.id, cfg.captchaSiteKey);
      var list = Array.isArray(cfg.quotes) ? cfg.quotes.filter(function (q) { return typeof q === "string" && q; }) : [];
      if (quoteEl) {
        quoteEl.textContent = list.length ? list[Math.floor(Math.random() * list.length)] : "";
        quoteEl.hidden = !list.length;
      }
      apply();
      if (o.back && o.back !== "done") fail(err, words[o.back] || words.failed);
      return cfg;
    });
    return {
      ready: ready,
      start: function () { if (typeof form.requestSubmit === "function") form.requestSubmit(); else button.click(); },
      google: function () { return !!(state.cfg && state.cfg.google) && !state.password; }
    };
  }

  /* ---------------- CAPTCHA GATE (Cloudflare Turnstile), 13 November 2026 ----------------
     The shape is the main sign-in form's (repo/assets/js/app.js, CAPTCHA GATE): the widget is
     drawn only when a sign-in answer carries `captchaRequired`, a token is TAKEN by the one
     attempt that sends it, and the widget is reset for a fresh token after every answer that
     still requires the check. The site key arrives in the signinConfig answer signin() already
     reads — public by design; the secret it pairs with never leaves the server. Nothing here is
     a guard: the server refuses a challenged attempt without a verified token whatever a door
     does. State is per door, keyed by the door's element prefix. */
  var captchaDoors = {};
  function captchaState(id) {
    return captchaDoors[id] || (captchaDoors[id] = { key: "", token: "", widget: null, loading: false });
  }
  function captchaRender(id) {
    var st = captchaState(id);
    var box = document.getElementById(id + "-captcha");
    if (!box || st.widget !== null || !window.turnstile || !st.key) return;
    try {
      st.widget = window.turnstile.render(box, {
        sitekey: st.key, action: "login",
        callback: function (t) { st.token = String(t || ""); },
        "expired-callback": function () { st.token = ""; },
        "error-callback": function () { st.token = ""; }
      });
    } catch (e) { st.widget = null; }
  }
  function captchaShow(id) {
    var st = captchaState(id);
    var box = document.getElementById(id + "-captcha");
    if (box) box.hidden = false;
    if (window.turnstile) { captchaRender(id); return; }
    if (st.loading) return;
    st.loading = true;
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = function () { st.loading = false; captchaRender(id); };
    s.onerror = function () { st.loading = false; };
    document.head.appendChild(s);
  }
  var captcha = {
    /* signin() hands over the site key its config answer carried. */
    configure: function (id, key) { captchaState(id).key = String(key || ""); },
    /* The token for the attempt being sent, taken so no second attempt can reuse it. */
    take: function (id) { var st = captchaState(id); var t = st.token; st.token = ""; return t; },
    /* An answer that still requires the check: draw it, and reset it for a fresh token. */
    note: function (id, res) {
      if (!res || !res.captchaRequired) return;
      captchaShow(id);
      var st = captchaState(id);
      if (window.turnstile && st.widget !== null) {
        st.token = "";
        try { window.turnstile.reset(st.widget); } catch (e) { /* a widget still rendering resets itself */ }
      }
    }
  };

  /* H-C3 (the Connect half of SPILL's H-S2), rebuilt 28 November 2026 — the sign-in code
     goes back to the portal by POST, never in an address. The authorize answer carries
     { formPost: { action, fields: { code, state } } }; this builds a hidden form and
     submits it, but only when the action is exactly the redirect the door asked for —
     anything else is refused and nothing is submitted. The portal-side transaction
     cookie is the PORTAL's own cookie on its own origin, so the cross-site POST carries
     it under the portal's own SameSite rules; Connect sets no cookie this leg needs. */
  function formPost(fp, expectedAction) {
    if (!fp || fp.action !== expectedAction || !fp.fields ||
        typeof fp.fields.code !== "string" || !fp.fields.code ||
        typeof fp.fields.state !== "string" || !fp.fields.state) return false;
    var form = document.createElement("form");
    form.method = "POST";
    form.action = fp.action;
    form.style.display = "none";
    Object.keys(fp.fields).forEach(function (k) {
      var input = document.createElement("input");
      input.type = "hidden";
      input.name = k;
      input.value = String(fp.fields[k]);
      form.appendChild(input);
    });
    document.body.appendChild(form);
    form.submit();
    return true;
  }

  window.SsoDoor = { reveal: reveal, onePerPress: onePerPress, single: single, fail: fail, formPost: formPost,
                     signin: signin, googleReturn: googleReturn, googleEmail: googleEmail, GOOGLE_WORDS: GOOGLE_WORDS,
                     GOOGLE_WORDS_PUBLIC: GOOGLE_WORDS_PUBLIC, captcha: captcha };
})();
