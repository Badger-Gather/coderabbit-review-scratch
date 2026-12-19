/* form-runtime — the kit builder's form behaviour for generated sites.
   Copied (not vendored) into a site that has a form or sign-in page.
   Two jobs, both from the kit's own patterns:
   - schema-form: validate in the browser, tie each error to its field
     (aria-describedby + the field's own error line), announce a summary
     that links to the fields, and never clear what the person typed.
     A form with a real action posts there once valid; a form without
     one is a scaffold — it validates, then says plainly nothing was
     sent. Either way a refusal carries the client-only form of the
     error reference: the E-number alone (error-reference pattern —
     no incident code exists for an error that never reached a server).
   - sign-in demonstration: the kit's sign-in page is a demonstration
     surface; submitting it shows the sign-in error with its reference.
     The incident half is minted here because the demonstration has no
     server — a live site mints it where the error is logged. */
(function () {
  function referenceLine(number, incident) {
    var p = document.createElement("p");
    p.className = "k-error-reference";
    p.textContent = "Reference: " + number + (incident ? " · " + incident : "");
    return p;
  }

  document.querySelectorAll("[data-kit-form]").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      var summary = form.parentElement.querySelector("[data-form-summary]");
      form.querySelectorAll(".k-field__error").forEach(function (e) { e.remove(); });
      form.querySelectorAll(".k-field").forEach(function (f) { f.removeAttribute("data-invalid"); });
      var problems = [];
      form.querySelectorAll("[required]").forEach(function (input) {
        var bad = input.type === "checkbox" ? !input.checked : !input.value.trim();
        if (!bad && input.type === "email") bad = !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.value);
        if (!bad) return;
        var field = input.closest(".k-field");
        var label = field.querySelector("label").textContent.replace(/\s*\(optional\)\s*/, "").trim();
        field.setAttribute("data-invalid", "true");
        input.setAttribute("aria-invalid", "true");
        var err = document.createElement("p");
        err.className = "k-field__error";
        err.id = input.id + "-error";
        err.textContent = input.type === "email" && input.value.trim()
          ? "Enter an email address in the form name@example.org."
          : "Fill in " + label.charAt(0).toLowerCase() + label.slice(1) + ".";
        input.setAttribute("aria-describedby", (input.getAttribute("aria-describedby") ? input.getAttribute("aria-describedby") + " " : "") + err.id);
        field.appendChild(err);
        problems.push({ id: input.id, label: label });
      });
      if (problems.length) {
        ev.preventDefault();
        if (summary) {
          summary.innerHTML = "";
          var h = document.createElement("h2");
          h.textContent = problems.length === 1 ? "There is a problem" : "There are " + problems.length + " problems";
          summary.appendChild(h);
          var ul = document.createElement("ul");
          problems.forEach(function (pr) {
            var li = document.createElement("li");
            var a = document.createElement("a");
            a.className = "k-link"; a.href = "#" + pr.id; a.textContent = pr.label;
            li.appendChild(a); ul.appendChild(li);
          });
          summary.appendChild(ul);
          summary.appendChild(referenceLine("E401", null));
          summary.hidden = false;
          summary.setAttribute("tabindex", "-1");
          summary.focus && summary.focus();
        }
        return;
      }
      if (form.getAttribute("action") === "#") {
        ev.preventDefault();
        if (summary) {
          summary.innerHTML = "";
          var p = document.createElement("p");
          p.textContent = "This form is not connected yet, so nothing was sent. Your entries are still here.";
          summary.appendChild(p);
          summary.hidden = false;
        }
      }
    });
  });

  var signin = document.querySelector("[data-kit-signin]");
  if (signin) {
    signin.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var box = signin.querySelector("[data-signin-error]");
      if (!box) return;
      box.innerHTML = "";
      var msg = document.createElement("p");
      msg.textContent = "That sign-in did not work. Check the email address and try again. (Demonstration — no real sign-in stands behind this page.)";
      box.appendChild(msg);
      var incident = window.KitErrorReference ? window.KitErrorReference.mint() : null;
      box.appendChild(referenceLine("E101", incident));
      box.hidden = false;
    });
  }
})();
