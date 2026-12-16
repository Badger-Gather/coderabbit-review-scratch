/* invite.js — a person a director invited makes their own account (repo/invite.html). INVITE-21OCT, 23 October 2026.
 *
 * The director chose the role and sent a link (adminInviteCreate, netlify/actions/invites.mjs). The token is in the
 * FRAGMENT, which never reaches a server log; it leaves the address bar at once. inviteOpen answers what the invitation
 * holds: the masked address, the role the director set (shown, not editable), the person's own fields with any fixed
 * choices, the expiry words and the password minimum. Opening it writes nothing — the standing rule writes a flag when
 * somebody acts, never when something is merely shown. inviteFinish makes the account, signs the person in and records
 * the acceptance at the current notice version; then this page points them at Connect.
 *
 * THE PHOTO is made small here, as the main site makes it (loadImage and encodeFit in repo/assets/js/app.js): the same
 * two formats, the same 12 MB refusal, the same HEIC sentence, and the same steps down in width and quality until it
 * fits the server's limit (photoMax, from PHOTO_MAX_CHARS in netlify/lib/store.mjs). Centred and square, 200 wide, as
 * the account page's profile photo is. If those change there, they change here.
 *
 * Plain script, no framework, no dependency on app.js — the page must work on its own. Everything the server sends is
 * written with textContent, never as HTML.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var m = /[#&]t=([A-Za-z0-9_-]{43})/.exec(String(location.hash || ""));
  var token = m ? m[1] : "";
  try { history.replaceState(null, "", location.pathname); } catch (e) { /* older browsers: harmless */ }

  /* The page's wording (assets/js/page-text.js, loaded before this script): a wording
     saved in the copy editor wins; the words at each call site are the built-ins it
     falls back to — the same words this page has always printed, moved into the copy
     system by the editability fix of 3 December 2026, never rewritten. The fallback
     here is the same rule with no store behind it, so the page still paints its own
     words if that script ever fails to load. */
  var edt = window.edt || function (key, text) { return text == null ? "" : String(text); };
  var edf = window.edf || function (key, tpl, vars) {
    return edt(key, tpl).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? String(vars[k]) : m; });
  };
  var textReady = window.PAGE_TEXT && window.PAGE_TEXT.ready || Promise.resolve();
  function stampShell() {
    document.title = edt("invite:doc-title", "Set up your account · Badger Supports Connect");
    $("invite-title").textContent = edt("invite:setup-head", "Set up your Badger Supports Connect account");
    $("invite-status").textContent = edt("invite:loading", "One moment…");
    var who = document.querySelector("p.who");
    who.childNodes[0].textContent = edt("invite:account-will-be", "This account will be ");
    who.childNodes[who.childNodes.length - 1].textContent = edt("invite:account-end", ".");
    $("invite-not-you").textContent = edt("invite:not-you", "Not you? Close this page. Nothing is made until you finish.");
    $("invite-h-role").textContent = edt("invite:your-role", "Your role");
    $("invite-h-about").textContent = edt("invite:about-you", "About you");
    $("invite-optional-note").textContent = edt("invite:optional-note", "Each of these is optional.");
    $("invite-h-photo").textContent = edt("invite:photo-head", "Photo");
    document.querySelector('label[for="invite-photo"]').textContent = edt("invite:photo-label", "Profile photo (optional)");
    $("invite-photo-img").setAttribute("alt", edt("invite:photo-alt", "Your photo as others will see it"));
    $("invite-photo-remove").textContent = edt("invite:photo-remove", "Remove Photo");
    $("invite-h-password").textContent = edt("invite:password-head", "Password");
    var passLabel = document.querySelector('label[for="invite-pass"]');
    passLabel.childNodes[0].textContent = edt("invite:password-before", "Password (at least ");
    passLabel.childNodes[passLabel.childNodes.length - 1].textContent = edt("invite:password-after", " characters)");
    document.querySelector('label[for="invite-pass2"]').textContent = edt("invite:password-again", "Password again");
    var agree = document.querySelector("p.agree");
    agree.childNodes[0].textContent = edt("invite:agree-before", "By pressing the button you agree to Connect’s ");
    agree.querySelector("a").textContent = edt("invite:agree-link", "Privacy and Terms");
    agree.childNodes[agree.childNodes.length - 1].textContent = edt("invite:agree-end", ".");
    $("invite-go").textContent = edt("invite:go", "Agree and Create My Account");
    $("invite-open").textContent = edt("invite:open-connect", "Open Connect");
  }
  stampShell();

  var PHOTO_MAX_MB = 12;
  var photo = "", portrait = "", photoMax = 24000, portraitMax = 800000, passwordMin = 8, keys = [];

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
    $("invite-title").textContent = title;
    $("invite-status").textContent = text;
    $("invite-form").hidden = !(opts && opts.form);
    $("invite-next").hidden = !(opts && opts.next);
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  /* One control per field the person fills in: a list where the field has fixed choices, a box for the bio, a
     telephone field for the phone, and a line of text for the rest. A value the server sends (the pronouns and phone
     an approved application carried) is filled in for the person to keep or change. */
  function fieldFor(f) {
    var id = "invite-f-" + f.key, wrap = el("div", { "class": "field" });
    wrap.appendChild(el("label", { "for": id }, f.label));
    var c;
    if (f.choices && f.choices.length) {
      c = el("select", { id: id, name: f.key });
      c.appendChild(el("option", { value: "" }, "—"));
      f.choices.forEach(function (label) { c.appendChild(el("option", { value: label }, label)); });
    } else if (f.key === "bio") {
      c = el("textarea", { id: id, name: f.key, rows: "4", maxlength: String(f.max || 4000) });
    } else {
      c = el("input", { id: id, name: f.key, type: f.key === "phone" ? "tel" : "text", maxlength: String(f.max || 400),
        autocomplete: f.key === "phone" ? "tel" : "off" });
    }
    if (typeof f.value === "string" && f.value) c.value = f.value;
    wrap.appendChild(c);
    return wrap;
  }

  function boot() {
    stampShell();
    if (!token) {
      show(edt("invite:incomplete-head", "This link is incomplete"), edt("invite:incomplete-text", "Open the newest invitation email or link you were sent, or ask the director who invited you."));
      return;
    }

    post({ action: "inviteOpen", token: token })
    .then(function (r) {
      if (!r || !r.ok) {
        var title = { completed: edt("invite:used", "This invitation has been used"), cancelled: edt("invite:cancelled", "This invitation was cancelled"),
          expired: edt("invite:expired", "This invitation has expired"), held: edt("invite:held", "This invitation is waiting") }[r && r.state] || edt("invite:stopped", "This link has stopped working");
        show(title, (r && r.error) || edt("invite:ask-new", "Ask the director who invited you to send a new one."), r && r.state === "completed" ? { next: true } : undefined);
        return;
      }
      passwordMin = Number(r.passwordMin) || 8;
      photoMax = Number(r.photoMax) || 24000;
      portraitMax = Number(r.portraitMax) || 800000;
      $("invite-address").textContent = r.address || "";
      $("invite-min").textContent = String(passwordMin);
      ["invite-pass", "invite-pass2"].forEach(function (id) { $(id).setAttribute("minlength", String(passwordMin)); });

      var role = $("invite-role");
      role.appendChild(el("dt", {}, edt("invite:permission", "Permission")));
      role.appendChild(el("dd", {}, r.tier === "director" ? edt("invite:director", "Director") : edt("invite:member", "Member")));
      (r.director || []).forEach(function (d) {
        role.appendChild(el("dt", {}, d.label));
        role.appendChild(el("dd", {}, String(d.value)));
      });

      var box = $("invite-fields");
      (r.person || []).forEach(function (f) { keys.push(f.key); box.appendChild(fieldFor(f)); });

      var first = String(r.name || "").trim().split(/\s+/)[0];
      show(first ? edf("invite:welcome-name", "Welcome, {name}!", { name: first }) : edt("invite:welcome", "Welcome!"),
        r.until ? edf("invite:until", "Set up your Badger Supports Connect account. This link works until {until}.", { until: r.until })
                : edt("invite:setup", "Set up your Badger Supports Connect account."), { form: true });
      var f0 = box.querySelector("input, select, textarea");
      if (f0) f0.focus();
    })
    .catch(function () { show(edt("invite:unreachable-head", "We couldn’t reach Connect"), edt("invite:unreachable-text", "Check your connection, then open the newest invitation email or link you were sent, or ask the director who invited you.")); });
  }
  textReady.then(boot);

  /* ---------- the photo ---------- */

  function photoError(text) {
    var e = $("invite-photo-error");
    e.textContent = text || "";
    e.hidden = !text;
  }
  function clearPhoto() {
    photo = "";
    portrait = "";
    $("invite-photo").value = "";
    $("invite-photo-img").removeAttribute("src");
    $("invite-photo-show").hidden = true;
  }

  function loadImage(file, cb) {
    if (/heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name || "")) {
      cb(null, edt("invite:photo-heic", "HEIC Photos Are Not Supported. Export the photo as a JPEG and try again."));
      return;
    }
    if (file.type && file.type.indexOf("image/") !== 0) { cb(null, edt("invite:photo-type", "Unsupported File. Select a JPG or PNG.")); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () { cb(img, null, url); };
    img.onerror = function () { URL.revokeObjectURL(url); cb(null, edt("invite:photo-open", "Unable to Open Image. Save it as a JPG and try again.")); };
    img.src = url;
  }

  function encodeFit(img, sx, sy, sw, sh, outW, outH, budget) {
    var widths = [outW, Math.round(outW * 0.8), Math.round(outW * 0.62), Math.round(outW * 0.48), Math.round(outW * 0.36)];
    var qs = [0.78, 0.68, 0.58, 0.48, 0.38, 0.3];
    for (var i = 0; i < widths.length; i++) {
      var w = Math.max(48, widths[i]), h = Math.max(32, Math.round(w * (outH / outW)));
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      for (var j = 0; j < qs.length; j++) {
        var d = c.toDataURL("image/jpeg", qs[j]);
        if (d.length <= budget) return d;
      }
    }
    return null;
  }

  function encodePortrait(img, sx, sy, side) {
    var w = Math.max(1, Math.floor(Math.min(1024, side)));
    var c = document.createElement("canvas"); c.width = w; c.height = w;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, w, w);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, sx, sy, side, side, 0, 0, w, w);
    var qs = [0.9, 0.86, 0.82];
    for (var i = 0; i < qs.length; i++) {
      var d = c.toDataURL("image/jpeg", qs[i]);
      if (d.length <= portraitMax) return d;
    }
    return null;
  }

  $("invite-photo").addEventListener("change", function (ev) {
    var file = ev.target.files && ev.target.files[0];
    photoError("");
    if (!file) { clearPhoto(); return; }
    if (file.size > PHOTO_MAX_MB * 1024 * 1024) {
      clearPhoto();
      photoError(edf("invite:photo-size", "That photo is {size} MB. The limit is {limit} MB. On a phone, share it at a smaller size, or screenshot it and use that.",
        { size: (file.size / 1048576).toFixed(1), limit: PHOTO_MAX_MB }));
      return;
    }
    loadImage(file, function (img, err, url) {
      if (!img) { clearPhoto(); photoError(err); return; }
      var side = Math.min(img.naturalWidth, img.naturalHeight);
      var d = encodeFit(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 200, 200, photoMax);
      var large = encodePortrait(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side);
      URL.revokeObjectURL(url);
      if (!d || !large) { clearPhoto(); photoError(edt("invite:photo-open", "Unable to Open Image. Save it as a JPG and try again.")); return; }
      photo = d;
      portrait = large;
      $("invite-photo-img").src = d;
      $("invite-photo-show").hidden = false;
    });
  });
  $("invite-photo-remove").addEventListener("click", function () { clearPhoto(); photoError(""); $("invite-photo").focus(); });

  /* ---------- finishing ---------- */

  $("invite-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var err = $("invite-error");
    var a = $("invite-pass").value, b = $("invite-pass2").value;
    err.hidden = true;
    if (a.length < passwordMin) { err.textContent = edf("invite:password-short", "Passwords must be at least {n} characters.", { n: passwordMin }); err.hidden = false; $("invite-pass").focus(); return; }
    if (a !== b) { err.textContent = edt("invite:password-mismatch", "The two passwords don’t match."); err.hidden = false; $("invite-pass2").focus(); return; }
    var fields = {};
    keys.forEach(function (k) {
      var c = $("invite-f-" + k);
      var v = c ? String(c.value || "").trim() : "";
      if (v) fields[k] = v;
    });
    var btn = $("invite-go");
    btn.disabled = true;
    post({ action: "inviteFinish", token: token, password: a, fields: fields, photo: photo || undefined, portrait: portrait || undefined })
      .then(function (r) {
        btn.disabled = false;
        if (r && r.ok) {
          $("invite-pass").value = ""; $("invite-pass2").value = "";
          token = ""; photo = "";
          show(edt("invite:ready-head", "Your account is ready"), edt("invite:ready-text", "You’re signed in. Next time, sign in with this address and the password you just chose."), { next: true });
          $("invite-open").focus();
          return;
        }
        err.textContent = (r && r.error) || edt("invite:failed", "That didn’t work. Try again.");
        err.hidden = false;
      })
      .catch(function () { btn.disabled = false; err.textContent = edt("invite:unreachable", "We couldn’t reach Connect. Try again."); err.hidden = false; });
  });
})();
