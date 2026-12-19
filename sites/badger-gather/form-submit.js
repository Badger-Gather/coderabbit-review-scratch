/* Register Interest wizard — the submit path. The wizard shell moves the
   steps; this script owns the finish button: it collects the answers,
   posts them to the register-interest function, and shows the recorded
   confirmation (or the try-again line). The REGISTRATION_LIVE flag
   (forms.registerInterest.live in site.config.json) governs the
   "not live yet" note only — the function itself enforces the route. */
(function () {
  var wizard = document.getElementById("register-wizard");
  if (!wizard) return;
  var finish = wizard.querySelector("[data-wizard-finish]");
  var sent = document.getElementById("register-sent");
  var failed = document.getElementById("register-error");
  fetch("site.config.json")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) {
      var live = cfg && cfg.forms && cfg.forms.registerInterest && cfg.forms.registerInterest.live === true;
      var note = document.getElementById("register-not-live");
      if (note) note.hidden = !!live;
    })
    .catch(function () { /* the note stays visible — the safe default */ });

  finish.addEventListener("click", function () {
    if (sent) sent.hidden = true;
    if (failed) failed.hidden = true;
    var payload = {
      organization: document.getElementById("r-org").value,
      name: document.getElementById("r-name").value,
      email: document.getElementById("r-email").value,
      product: document.getElementById("r-product").value,
      message: document.getElementById("r-message").value,
    };
    fetch("/.netlify/functions/register-interest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (r) {
        if (!r.ok) throw new Error("not recorded");
        finish.disabled = true;
        if (sent) { sent.hidden = false; sent.focus(); }
      })
      .catch(function () { if (failed) failed.hidden = false; });
  });
})();
