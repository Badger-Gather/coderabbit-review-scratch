/* exit-survey.js — a member who has left answers the exit survey (repo/exit-survey.html). 29 November 2026.
 *
 * An admin marked the person graduated or fired and sent them this link (adminExitSurveySend,
 * netlify/actions/exitsurvey.mjs). The token is in the FRAGMENT, which never reaches a server log; it
 * leaves the address bar at once. There is no sign-in and no name to type to say who is answering:
 * the link is the person's own, and exitSurveyOpen answers whose it is, their name (filled into the
 * name question for them), and the survey itself — its sections and questions, with the graduating-only
 * sections present only on a graduated person's link. Opening it writes nothing. exitSurveySubmit
 * stores the answers against the member and closes the link: opened again, it shows the
 * already-submitted words and accepts nothing more.
 *
 * Every word the page shows comes from the server's reply — the survey's words, whose defaults are
 * the form's own and which a super admin can change in Admin › Exit Surveys. Plain script, no
 * framework, no dependency on app.js — the page must work on its own. Everything the server sends is
 * written with textContent, never as HTML.
 *
 * ONE SECTION AT A TIME (29 November 2026, later — his word on the preview: the page "just feels
 * like one long stroll"). The intranet's own wizard (components.js) is the approved pattern for a
 * long form — one step at a time, a progress bar and a step line over it, Back and Next under it,
 * a step that will not advance while its required questions are unanswered and says why on that
 * step, the final action on the last step — but the wizard itself cannot come here: it is drawn by
 * the signed-in app's framework and keeps its drafts against an account, and this page has neither.
 * So the page draws the wizard's shape in its own plain script: each section is a step, every step
 * stays in the page (hidden but filled), so moving back and forth never loses an answer, and Send
 * sits on the last step. The step words are the survey's own named words, from the same reply.
 *
 * THE OTHER LINE (same direction): a question's Other line stays hidden until its Other is the
 * answer picked, and hides again — its text cleared, so nothing from it is sent — when a different
 * answer is picked. An Other picked with its line left empty is still an unanswered required
 * question, on the step check below exactly as on the server.
 *
 * THE LONG BLOCKS, BROKEN UP (29 November 2026, later still — his word: "there are still giant
 * blocks of paragraphs"). The introduction is drawn once, at the head of the first step, inside a
 * panel wearing the cream box with the red edge the survey's own email draws, and split into the
 * paragraphs its words carry — a blank line in the words is a new paragraph here. Later steps open
 * on their own heading; neither the introduction nor the required note repeats. A question whose
 * words carry paragraphs — the training question is the one — sets its first paragraph as the
 * question's line, in bold, and the rest under it in ordinary text, the dress the Leadership
 * Onboarding form gives a statement. The words themselves are unchanged; only their dress is.
 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* The page's own wording (assets/js/page-text.js, loaded before this script): a wording
     saved in the copy editor wins; the words at each call site are the built-ins it falls
     back to — the same words this page has always printed, moved into the copy system by
     the editability fix of 3 December 2026, never rewritten. Everything else the page
     shows still comes from the server's reply, as the header above says. The fallback
     here is the same rule with no store behind it, so the page still paints its own
     words if that script ever fails to load. */
  var edt = window.edt || function (key, text) { return text == null ? "" : String(text); };
  var textReady = window.PAGE_TEXT && window.PAGE_TEXT.ready || Promise.resolve();
  function stampShell() {
    document.title = edt("exit:heading", "Badger Supports Exit Survey");
    $("exit-title").textContent = edt("exit:heading", "Badger Supports Exit Survey");
    $("exit-status").textContent = edt("exit:loading", "One moment…");
    $("exit-back").textContent = edt("exit:back", "Back");
    $("exit-next").textContent = edt("exit:next", "Next");
    $("exit-go").textContent = edt("exit:submit", "Submit");
    $("exit-bar").setAttribute("aria-label", edt("exit:progress", "Progress"));
  }
  stampShell();
  var m = /[#&]t=([A-Za-z0-9_-]{43})/.exec(String(location.hash || ""));
  var token = m ? m[1] : "";
  try { history.replaceState(null, "", location.pathname); } catch (e) { /* older browsers: harmless */ }

  var shape = null, words = null, controls = {}, steps = [], stepNow = 0;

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

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  function show(title, text, form) {
    $("exit-title").textContent = title;
    var st = $("exit-status");
    st.textContent = text || "";
    st.hidden = !text;
    $("exit-form").hidden = !form;
  }

  function labelWithReq(text, required) {
    var span = el("span", {}, text);
    if (required) span.appendChild(el("span", { "class": "req", "aria-hidden": "true" }, " *"));
    return span;
  }

  function otherBoxOf(q) { return document.getElementById("exit-f-" + q.key + "-other"); }

  function otherPicked(q) {
    var picked = false;
    controls[q.key].querySelectorAll("input").forEach(function (inp) {
      if ((inp.type === "radio" || inp.type === "checkbox") && inp.value === "Other" && inp.checked) picked = true;
    });
    return picked;
  }

  /* The Other line follows its answer: shown while Other is picked, hidden — and emptied — when
     it is not, so what a hidden line held is never sent. */
  function syncOther(q) {
    var box = otherBoxOf(q);
    if (!box) return;
    if (otherPicked(q)) box.hidden = false;
    else { box.hidden = true; box.value = ""; }
  }

  /* One control per question, by its kind: a line of text, a box, one oval, or check-all-that-apply.
     A question with an Other carries the form's own Other oval and its line, which travels as
     `<key>Other` and is stored with the answer. */
  function fieldFor(q, nameAnswer) {
    var wrap = el("div", { "class": "field" });
    var id = "exit-f-" + q.key;
    if (q.type === "one" || q.type === "many") {
      var fs = el("fieldset", { "class": "field" });
      var legend = el("legend", {});
      var lp = paras(q.label);
      legend.appendChild(labelWithReq(lp.length ? lp[0] : q.label, q.required && lp.length <= 1));
      fs.appendChild(legend);
      /* Words that carry paragraphs — the training question's — set the rest under the question's
         line in ordinary text; the required mark closes the last paragraph, where it closed the
         whole block before. */
      for (var pi = 1; pi < lp.length; pi++) {
        var pp = el("p", { "class": "q-text" });
        pp.appendChild(labelWithReq(lp[pi], q.required && pi === lp.length - 1));
        fs.appendChild(pp);
      }
      if (q.help) fs.appendChild(el("p", { "class": "help" }, q.help));
      var opts = (q.options || []).slice();
      if (q.other) opts.push("Other");
      opts.forEach(function (opt) {
        var lab = el("label", { "class": "opt" });
        var inp = el("input", { type: q.type === "one" ? "radio" : "checkbox", name: "exit-q-" + q.key, value: opt });
        if (q.required && q.type === "one") inp.setAttribute("required", "");
        lab.appendChild(inp);
        lab.appendChild(el("span", {}, opt));
        fs.appendChild(lab);
        if (q.other && opt === "Other") {
          var box = el("input", { type: "text", "class": "opt-other", id: id + "-other",
            "aria-label": "Other", maxlength: "400", autocomplete: "off" });
          box.hidden = true;
          box.addEventListener("input", function () {
            if (box.value.trim()) { box.removeAttribute("aria-invalid"); fs.removeAttribute("aria-invalid"); }
          });
          fs.appendChild(box);
        }
      });
      fs.addEventListener("change", function () {
        if (q.other) syncOther(q);
        if (questionAnswered(q)) fs.removeAttribute("aria-invalid");
      });
      controls[q.key] = fs;
      return fs;
    }
    var lab = el("label", { "for": id });
    lab.appendChild(labelWithReq(q.label, q.required));
    wrap.appendChild(lab);
    if (q.help) wrap.appendChild(el("p", { "class": "help" }, q.help));
    var c;
    if (q.type === "long") {
      c = el("textarea", { id: id, name: q.key, rows: "5", maxlength: String(q.max || 10000) });
    } else {
      c = el("input", { id: id, name: q.key, type: q.key === "email" ? "email" : "text",
        maxlength: String(q.max || 400), autocomplete: q.key === "email" ? "email" : "off" });
      if (q.key === "name" && nameAnswer) c.value = nameAnswer;
    }
    if (q.required) c.setAttribute("required", "");
    c.addEventListener("input", function () { if (c.value.trim()) c.removeAttribute("aria-invalid"); });
    wrap.appendChild(c);
    controls[q.key] = c;
    return wrap;
  }

  /* A block of words as its paragraphs: a blank line in the words is a new paragraph on the page. */
  function paras(text) {
    return String(text || "").split(/\n\s*\n/).map(function (p) { return p.trim(); })
      .filter(function (p) { return !!p; });
  }

  function build(r) {
    shape = r.survey;
    var box = $("exit-sections");
    steps = [];
    shape.sections.forEach(function (sec, i) {
      var step = el("div", { "class": "exit-step" });
      if (i === 0) {
        /* The introduction stands at the head of the first step only, in its panel, in the
           paragraphs its words carry, with the required note closing the panel. Neither repeats
           on a later step: each later step opens on its own heading. */
        var ip = paras(shape.intro);
        if (ip.length) {
          var panel = el("div", { "class": "intro-panel" });
          ip.forEach(function (p) { panel.appendChild(el("p", { "class": "intro" }, p)); });
          panel.appendChild(el("p", { "class": "required-note" }, shape.requiredNote));
          step.appendChild(panel);
        } else {
          step.appendChild(el("p", { "class": "required-note" }, shape.requiredNote));
        }
      }
      step.appendChild(el("h2", { tabindex: "-1" }, sec.head));
      if (sec.intro) paras(sec.intro).forEach(function (p) { step.appendChild(el("p", {}, p)); });
      sec.questions.forEach(function (q) { step.appendChild(fieldFor(q, r.nameAnswer)); });
      if (i === shape.sections.length - 1) step.appendChild(el("p", { "class": "closing" }, shape.closing));
      step.hidden = i !== 0;
      box.appendChild(step);
      steps.push(step);
    });
    $("exit-go").textContent = shape.submitButton;
    $("exit-back").textContent = shape.backButton;
    $("exit-next").textContent = shape.nextButton;
    stepNow = 0;
    drawStep();
    show(shape.title, "", true);
  }

  /* The step on screen: its section alone, the step line and the bar over it, Back from the second
     step on, Next until the last step, Send there. The line is announced (aria-live in the page),
     as the wizard announces its own. */
  function drawStep() {
    steps.forEach(function (s, i) { s.hidden = i !== stepNow; });
    var total = shape.sections.length;
    $("exit-progress").hidden = false;
    $("exit-step-line").textContent =
      shape.stepOf.replace("{step}", String(stepNow + 1)).replace("{total}", String(total)) +
      " — " + shape.sections[stepNow].head;
    var bar = $("exit-bar");
    bar.setAttribute("aria-valuemax", String(total));
    bar.setAttribute("aria-valuenow", String(stepNow + 1));
    $("exit-bar-fill").style.width = String(Math.round(((stepNow + 1) / total) * 100)) + "%";
    $("exit-back").hidden = stepNow === 0;
    $("exit-next").hidden = stepNow === total - 1;
    $("exit-go").hidden = stepNow !== total - 1;
    $("exit-error").hidden = true;
  }

  function goTo(n) {
    stepNow = n;
    drawStep();
    $("exit-form").scrollIntoView({ block: "start" });
    var h = steps[n] && steps[n].querySelector("h2");
    if (h) h.focus({ preventScroll: true });
  }

  /* A question answered, by the server's own rules (exitCleanAnswers): a required line or box
     holds something; a required choice has a pick, and a picked Other has its line filled. */
  function questionAnswered(q) {
    var c = controls[q.key];
    if (q.type === "one" || q.type === "many") {
      var picked = [];
      c.querySelectorAll("input").forEach(function (inp) {
        if ((inp.type === "radio" || inp.type === "checkbox") && inp.checked) picked.push(inp.value);
      });
      if (!picked.length) return !q.required;
      if (q.other && picked.indexOf("Other") !== -1) {
        var box = otherBoxOf(q);
        if (!box || !box.value.trim()) return false;
      }
      return true;
    }
    if (!q.required) return true;
    return !!c.value.trim();
  }

  function stepAnswered(i) {
    return shape.sections[i].questions.every(function (q) { return questionAnswered(q); });
  }

  function firstUnanswered(i) {
    var qs = shape.sections[i].questions;
    for (var j = 0; j < qs.length; j++) if (!questionAnswered(qs[j])) return qs[j];
    return null;
  }

  function sayStepUnanswered() {
    var err = $("exit-error");
    var q = firstUnanswered(stepNow);
    err.textContent = q ? shape.stepUnanswered + " " + (paras(q.label)[0] || q.label) : shape.stepUnanswered;
    err.hidden = false;
    err.scrollIntoView({ block: "nearest" });
    if (!q) return;
    var c = controls[q.key], target = c;
    if (q.type === "one" || q.type === "many") {
      c.setAttribute("aria-invalid", "true");
      var other = otherBoxOf(q);
      if (q.other && otherPicked(q) && other) { other.setAttribute("aria-invalid", "true"); target = other; }
      else target = c.querySelector("input") || c;
    } else {
      c.setAttribute("aria-invalid", "true");
    }
    if (target && target.focus) target.focus({ preventScroll: true });
  }

  function stepNext() {
    if (!stepAnswered(stepNow)) { sayStepUnanswered(); return; }
    goTo(stepNow + 1);
  }

  function collect() {
    var answers = {};
    shape.sections.forEach(function (sec) {
      sec.questions.forEach(function (q) {
        var c = controls[q.key];
        if (q.type === "one" || q.type === "many") {
          var picked = [];
          c.querySelectorAll("input").forEach(function (inp) {
            if ((inp.type === "radio" || inp.type === "checkbox") && inp.checked) picked.push(inp.value);
          });
          answers[q.key] = q.type === "one" ? (picked[0] || "") : picked;
          if (q.other) {
            var other = otherBoxOf(q);
            answers[q.key + "Other"] = other && !other.hidden ? other.value : "";
          }
        } else {
          answers[q.key] = c.value;
        }
      });
    });
    return answers;
  }

  $("exit-next").addEventListener("click", stepNext);
  $("exit-back").addEventListener("click", function () { goTo(stepNow - 1); });

  $("exit-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    /* Enter in a field on an earlier step is a Next, never an early send. */
    if (stepNow < steps.length - 1) { stepNext(); return; }
    /* Before sending, walk to the first step that still owes an answer and say so there. */
    for (var i = 0; i < shape.sections.length; i++) {
      if (!stepAnswered(i)) { goTo(i); sayStepUnanswered(); return; }
    }
    var err = $("exit-error");
    err.hidden = true;
    var go = $("exit-go");
    go.disabled = true;
    post({ action: "exitSurveySubmit", token: token, answers: collect() }).then(function (r) {
      go.disabled = false;
      if (!r || !r.ok) {
        err.textContent = (r && r.error) || edt("exit:submit-failed", "Unable to Submit. Try Again.");
        err.hidden = false;
        err.scrollIntoView({ block: "nearest" });
        return;
      }
      show(words.submittedHead, words.submittedText, false);
    }, function () {
      go.disabled = false;
      err.textContent = edt("exit:submit-failed", "Unable to Submit. Try Again.");
      err.hidden = false;
    });
  });

  textReady.then(function () {
    stampShell();
    post({ action: "exitSurveyOpen", token: token }).then(function (r) {
      words = (r && r.page) || null;
      if (!r || !r.ok) {
        if (!token && words) { show(words.incompleteHead, words.incompleteText, false); return; }
        show(words ? words.badLinkHead : edt("exit:bad-link-head", "This link is not working"),
          (r && r.error) || (words ? words.badLinkText : ""), false);
        return;
      }
      if (r.state === "submitted") { show(words.alreadyHead, words.alreadyText, false); return; }
      build(r);
    }, function () {
      show(edt("exit:bad-link-head", "This link is not working"), edt("exit:bad-link-text", "Try again in a moment, or ask a Badger Supports director."), false);
    });
  });
})();
