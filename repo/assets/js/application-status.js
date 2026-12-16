/* Applicant access is separate from staff sign-in. A one-time fragment is consumed once;
   subsequent reads use only the restricted HttpOnly cookie. Nothing is stored in localStorage. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); }, pending = false;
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
    document.title = edt("appstatus:doc-title", "My Application · Badger Supports");
    document.querySelector("h1").textContent = edt("appstatus:heading", "My Application");
    $("app-status-message").textContent = edt("appstatus:checking", "Checking your access…");
    $("app-status-refresh").textContent = edt("appstatus:check-again", "Check Again");
    $("app-status-connect").textContent = edt("appstatus:open-connect", "Open Connect");
    $("app-status-signout").textContent = edt("appstatus:sign-out", "Sign Out");
    document.querySelector("#app-status-access h2").textContent = edt("appstatus:request-head", "Request a Private Link");
    document.querySelector('label[for="app-status-ref"]').textContent = edt("appstatus:ref-label", "Application Reference");
    document.querySelector('label[for="app-status-email"]').textContent = edt("appstatus:email-label", "Application Email");
    $("app-status-request").textContent = edt("appstatus:request-link", "Request Link");
    var foot = document.querySelector("p.small");
    foot.childNodes[0].textContent = edt("appstatus:contact-before", "Questions about your application? ");
    foot.querySelector("a").textContent = edt("appstatus:contact-link", "Contact Badger Supports");
    foot.childNodes[foot.childNodes.length - 1].textContent = edt("appstatus:contact-end", ".");
  }
  stampShell();
  var fragment = new URLSearchParams(location.hash.slice(1)), token = fragment.get("t") || "";
  try { history.replaceState(null, "", location.pathname); } catch (_) { /* No token in later navigation/referrers. */ }
  function text(tag, words, className) { var node = document.createElement(tag); node.textContent = words; if (className) node.className = className; return node; }
  async function post(action, body) {
    /* WF265-3 — the same 30-second timeout apiReal() carries. */
    var ctl = null;
    try {
      if (typeof AbortController !== "undefined") {
        ctl = new AbortController();
        setTimeout(function () { try { ctl.abort(); } catch (e) { /* already gone */ } }, 30000);
      }
    } catch (e) { ctl = null; }
    var response = await fetch("/api", { method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "content-type": "text/plain;charset=UTF-8" }, body: JSON.stringify(Object.assign({ action: action }, body || {})), signal: ctl ? ctl.signal : undefined });
    return response.json();
  }
  function denied(message) {
    $("app-status-record").textContent = ""; $("app-status-record").hidden = true; $("app-status-actions").hidden = true;
    $("app-status-access").hidden = false; $("app-status-message").textContent = message || edt("appstatus:denied-default", "Request a new private link using the email and reference from your application.");
  }
  function day(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return String(date || "");
    return new Date(date + "T12:00:00Z").toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  }
  function clock(time) { var m = /^(\d{1,2}):(\d{2})/.exec(String(time || "")); if (!m) return String(time || ""); var hour = Number(m[1]); return (hour % 12 || 12) + ":" + m[2] + (hour < 12 ? " AM" : " PM"); }
  function paint(application) {
    var box = $("app-status-record"), checklist = application.checklist || {}, decision = application.decision;
    box.textContent = ""; box.hidden = false; $("app-status-access").hidden = true; $("app-status-actions").hidden = false;
    $("app-status-message").textContent = "";
    /* One outlined box per job (Nicholas's ruling, 23 November 2026: the status page was one
       long list). The next step sits in the highlighted box, with the session's date in it
       when the next step is the session. */
    function section(heading, className) {
      var sec = document.createElement("section"); sec.className = "app-status-box" + (className ? " " + className : "");
      if (heading) sec.appendChild(text("h2", heading));
      box.appendChild(sec); return sec;
    }
    var status = section(application.formTitle || edt("appstatus:application", "Application"));
    status.appendChild(text("p", decision === "accepted" ? edt("appstatus:accepted", "Your application has been accepted.") : decision === "volunteer" ? edt("appstatus:volunteer-offer", "You have been offered a volunteer place.") : decision === "rejected" ? edt("appstatus:rejected", "Your application was not selected for this cycle.") : edt("appstatus:awaiting", "Your application is awaiting review."), "app-status-summary"));
    var meta = document.createElement("dl");
    if (application.cycleLabel) { meta.appendChild(text("dt", edt("appstatus:cycle-label", "Application Cycle"))); meta.appendChild(text("dd", String(application.cycleLabel))); }
    if (decision === "volunteer" && application.awardLevel) { meta.appendChild(text("dt", edt("appstatus:volunteer-level", "Volunteer Level"))); meta.appendChild(text("dd", String(application.awardLevel))); }
    meta.appendChild(text("dt", edt("appstatus:ref-label", "Application Reference"))); meta.appendChild(text("dd", String(application.ref || "")));
    if (application.submittedAt) { meta.appendChild(text("dt", edt("appstatus:submitted-label", "Submitted"))); meta.appendChild(text("dd", new Date(application.submittedAt).toLocaleString(undefined, { timeZone: "America/Chicago" }))); }
    status.appendChild(meta);
    /* Next Steps (Nicholas's rulings, 23 November 2026 — Treatment A with
       separation S2, then on his word later the same day the heading shortened
       to "Next Steps" and the stage line removed altogether): the box holds
       only the heading, the next step as its big line, and the session's date
       directly under it when the next step is the session. The next-step lines
       are completed sentences — as built they were fragments, written to
       follow a "What happens next:" lead-in the rework moved into the heading.
       At the dated stages the line is "Attend your training session." because
       the date now sits inside the box, not below it. The rejected stage has
       no line, as before.
       THE ONBOARDING FORM (the onboarding port, 23 November 2026): where the cycle
       requires the Leadership Onboarding form and it is not in, the form is the
       next step whatever the stage line would otherwise say — it is the one
       outstanding job the applicant can finish from this page — and the
       training date line steps aside for it. */
    var nextWords = {
      applied: edt("appstatus:next-applied", "The hiring team reviews your application and emails you its decision."),
      review: edt("appstatus:next-review", "The hiring team is reviewing your application and will email you its decision."),
      decided: edt("appstatus:next-decided", "The hiring team will email you an invitation to set up your Connect account."),
      invited: edt("appstatus:next-invited", "Open the invitation email and finish setting up your Connect account."),
      account: edt("appstatus:next-session", "Attend your training session."),
      training: edt("appstatus:next-session", "Attend your training session."),
      onboarded: edt("appstatus:next-onboarded", "Nothing. Your training is complete and your account is ready to sign in.")
    };
    var formDue = decision === "accepted" && !!application.accountReady && !!checklist.onboardingRequired && !checklist.onboardingComplete;
    if (application.stage && (nextWords[application.stage] || formDue)) {
      var nextBox = section(edt("appstatus:next-head", "Next Steps"), "app-status-next-box");
      if (formDue) nextBox.appendChild(text("p", edt("appstatus:next-form", "Fill out the onboarding form."), "app-status-next"));
      else if (nextWords[application.stage]) nextBox.appendChild(text("p", nextWords[application.stage], "app-status-next"));
      var upcoming = decision === "accepted" && Array.isArray(application.training) && application.training.length ? application.training[0] : null;
      if (upcoming && upcoming.date && !checklist.trainingComplete && !formDue && (application.stage === "account" || application.stage === "training")) {
        var range = [clock(upcoming.start), clock(upcoming.end)].filter(Boolean).join("\u2013");
        var when = upcoming.start ? edf("appstatus:time-range", "{range} Central Time", { range: range }) : range;
        nextBox.appendChild(text("p", [day(upcoming.date), when].filter(Boolean).join(" \u00b7 "), "app-status-next-date"));
      }
    }
    var checksBox = section(edt("appstatus:checklist-head", "Checklist"));
    var checks = document.createElement("ul"); checks.className = "app-status-list";
    /* The checklist items carry Connect's own sprite icons (the symbols below are
       copied verbatim from the app sprite in repo/index.html), coloured by status
       (Nicholas's ruling, 23 November 2026): a finished item gains a filled done
       disc with the sprite's check, and an outstanding item's icon sits in a disc
       tinted with the app's still-to-come state colours (the --state-todo-*
       channel, carried in this page's own sheet at the same values). Two states
       only — done and not done — because those are the states this page has. */
    if (!document.getElementById("app-status-sprite")) {
      var sprite = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      sprite.id = "app-status-sprite"; sprite.setAttribute("width", "0"); sprite.setAttribute("height", "0");
      sprite.setAttribute("aria-hidden", "true"); sprite.style.position = "absolute";
      sprite.innerHTML = '<symbol id="i-copy" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" fill="none" stroke="currentColor" stroke-width="2"/></symbol>'
        + '<symbol id="i-mail" viewBox="0 0 24 24"><path d="M3 6.5h18v11H3zM3 7l9 6.5L21 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></symbol>'
        + '<symbol id="i-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>'
        + '<symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21a8 8 0 0 1 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></symbol>'
        + '<symbol id="i-check" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></symbol>'
        + '<symbol id="i-list" viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></symbol>';
      document.body.appendChild(sprite);
    }
    function iconUse(name) { var s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); s.innerHTML = '<use href="#' + name + '"></use>'; return s; }
    var item = function (title, state, iconName, done) {
      var li = document.createElement("li");
      var chip = document.createElement("span"); chip.className = "app-status-check-ic" + (done ? "" : " app-status-todo"); chip.appendChild(iconUse(iconName)); li.appendChild(chip);
      var bodyText = document.createElement("span"); bodyText.className = "app-status-check-text";
      bodyText.appendChild(text("strong", title)); bodyText.appendChild(text("span", state)); li.appendChild(bodyText);
      if (done) { var mark = document.createElement("span"); mark.className = "app-status-done"; mark.appendChild(iconUse("i-check")); li.appendChild(mark); }
      checks.appendChild(li);
    };
    item(edt("appstatus:item-files", "Application Files"), checklist.filesComplete ? edt("appstatus:state-received", "Received") : edt("appstatus:state-arriving", "Still arriving"), "i-copy", checklist.filesComplete);
    item(edt("appstatus:item-recommendation", "Recommendation Letter"), checklist.recommendationReceived ? edt("appstatus:state-matched", "Received and matched") : edt("appstatus:state-no-recommendation", "No recommendation has been matched yet"), "i-mail", checklist.recommendationReceived);
    if (decision === "accepted" || decision === "volunteer") {
      item(edt("appstatus:item-training", "Required Training"), checklist.trainingComplete ? edt("appstatus:state-attendance-confirmed", "Attendance confirmed") : checklist.trainingConfigured ? edt("appstatus:state-attendance-pending", "Attendance pending") : (Array.isArray(application.training) && application.training.length ? edt("appstatus:state-session-unconfirmed", "Session not confirmed yet") : edt("appstatus:state-session-unselected", "Session not selected yet")), "i-calendar", checklist.trainingComplete);
      item(edt("appstatus:item-account", "Connect Account"), application.accountReady ? edt("appstatus:state-ready", "Ready to sign in") : edt("appstatus:state-account-note", "Use your existing Connect account, or complete the separate invitation to create one"), "i-user", application.accountReady);
      /* The fourth item (the onboarding port, 23 November 2026): the Leadership
         Onboarding form, shown only where the cycle requires it. */
      if (checklist.onboardingRequired) item(edt("appstatus:item-onboarding", "Onboarding Form"), checklist.onboardingComplete ? edt("appstatus:state-received", "Received") : edt("appstatus:state-not-received", "Not yet received"), "i-list", checklist.onboardingComplete);
    }
    checksBox.appendChild(checks);
    if (formDue) {
      var formPara = document.createElement("p");
      var formAnchor = document.createElement("a"); formAnchor.href = "/onboarding.html"; formAnchor.textContent = edt("appstatus:open-form", "Open the onboarding form");
      formPara.appendChild(formAnchor); checksBox.appendChild(formPara);
    }
    if ((decision === "accepted" || decision === "volunteer") && Array.isArray(application.training) && application.training.length) {
      var training = application.training[0];
      if (!training.name && !training.date) training = null;
      if (training) {
      var trainBox = section(edt("appstatus:training-head", "Your Required Training Session"));
      var details = document.createElement("dl");
      var trainRange = [clock(training.start), clock(training.end)].filter(Boolean).join("\u2013");
      var trainWhen = training.start ? edf("appstatus:time-range", "{range} Central Time", { range: trainRange }) : trainRange;
      [[edt("appstatus:detail-session", "Session"), training.name], [edt("appstatus:detail-date", "Date"), day(training.date)], [edt("appstatus:detail-time", "Time"), trainWhen], [edt("appstatus:detail-location", "Location"), training.where]].forEach(function (pair) {
        if (pair[1]) { details.appendChild(text("dt", pair[0])); details.appendChild(text("dd", String(pair[1]))); }
      }); trainBox.appendChild(details);
      }
    }
    $("app-status-connect").hidden = decision !== "accepted" && decision !== "volunteer" && !application.accountReady;
  }
  async function read() {
    if (pending) return; pending = true; $("app-status-refresh").disabled = true;
    try {
      var response = await post("applicantHiringProgress");
      if (!response || !response.ok || !response.application) { denied(response && response.error); return; }
      paint(response.application);
    } catch (_) { denied(edt("appstatus:load-failed", "Unable to Load Your Application. Check your connection and try again.")); }
    finally { pending = false; $("app-status-refresh").disabled = false; }
  }
  $("app-status-refresh").addEventListener("click", read);
  $("app-status-signout").addEventListener("click", async function () {
    $("app-status-signout").disabled = true;
    try { var result = await post("applicantHiringEndSession"); if (result && result.ok) denied(edt("appstatus:signed-out", "Signed out. Request a new private link to return to your application.")); else $("app-status-message").textContent = result && result.error || edt("appstatus:signout-failed", "Unable to Sign Out. Try again."); }
    catch (_) { $("app-status-message").textContent = edt("appstatus:signout-unreachable", "Unable to Sign Out. Check your connection and try again."); }
    finally { $("app-status-signout").disabled = false; }
  });
  $("app-status-access").addEventListener("submit", async function (event) {
    event.preventDefault(); var button = $("app-status-request"); if (button.disabled) return; button.disabled = true;
    try {
      var result = await post("applicantHiringRequestAccess", { ref: $("app-status-ref").value.trim(), email: $("app-status-email").value.trim() });
      $("app-status-request-message").textContent = result && result.ok ? edt("appstatus:request-sent", "If these details match an application, a private link will be queued for that email. Check your inbox.") : (result && result.error || edt("appstatus:request-failed", "Unable to Request a Link. Try again."));
    } catch (_) { $("app-status-request-message").textContent = edt("appstatus:request-unreachable", "Unable to Request a Link. Check your connection and try again."); }
    finally { button.disabled = false; }
  });
  textReady.then(function () {
    stampShell();
    (async function () {
      if (token) {
        if (!/^[A-Za-z0-9_-]{43}$/.test(token) || fragment.getAll("t").length !== 1) { token = ""; denied(edt("appstatus:link-incomplete", "That private link is incomplete. Request a new link.")); return; }
        try { var result = await post("applicantHiringRedeem", { token: token }); token = ""; if (!result || !result.ok) { denied(result && result.error); return; } }
        catch (_) { token = ""; denied(edt("appstatus:open-failed", "Unable to Open Your Application. Request a new private link.")); return; }
      }
      await read();
    })();
  });
})();
