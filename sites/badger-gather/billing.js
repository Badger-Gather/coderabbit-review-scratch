/* Pay-an-invoice page behaviour: submits the lookup to the backend
   function and renders the designed states — found, already paid, not
   found, and try-again. The amount always comes from the invoice the
   backend returns; this script never computes or carries a card field.
   The "payments are not live yet" line is governed by the PAYMENTS_LIVE
   flag (forms.payments.live in site.config.json): while it is false the
   line stays, and the lookup runs against demonstration data. */
(function () {
  var form = document.getElementById("pay-lookup-form");
  if (!form) return;
  var blocks = {
    found: document.getElementById("pay-found"),
    paid: document.getElementById("pay-paid"),
    notfound: document.getElementById("pay-notfound"),
    error: document.getElementById("pay-error"),
  };
  function show(name) {
    Object.keys(blocks).forEach(function (k) { if (blocks[k]) blocks[k].hidden = k !== name; });
    if (name && blocks[name]) blocks[name].focus();
  }
  function money(amount, currency) {
    return (currency === "USD" ? "$" : "") + Number(amount).toFixed(2);
  }
  fetch("site.config.json")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) {
      var live = cfg && cfg.forms && cfg.forms.payments && cfg.forms.payments.live === true;
      var note = document.getElementById("pay-not-live");
      if (note) note.hidden = !!live;
    })
    .catch(function () { /* the note stays visible — the safe default */ });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    show(null);
    var invoice = document.getElementById("p-invoice").value;
    var email = document.getElementById("p-email").value;
    fetch("/.netlify/functions/invoice-lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invoice: invoice, email: email }),
    })
      .then(function (r) { return r.json().then(function (body) { return { ok: r.ok, status: r.status, body: body }; }); })
      .then(function (res) {
        if (res.body.status === "open") {
          var inv = res.body.invoice;
          document.querySelector("[data-pay-customer]").textContent = inv.customer;
          document.querySelector("[data-pay-number]").textContent = inv.number;
          document.querySelector("[data-pay-due]").textContent = inv.due || "";
          var list = document.querySelector("[data-pay-lines]");
          list.textContent = "";
          inv.lines.concat(inv.oneTime || []).forEach(function (line) {
            var li = document.createElement("li");
            li.textContent = line.description + " — " + money(line.amount, inv.currency);
            list.appendChild(li);
          });
          document.querySelector("[data-pay-total]").textContent = money(inv.total, inv.currency);
          document.querySelector("[data-pay-continue]").setAttribute("href", res.body.payUrl);
          show("found");
        } else if (res.body.status === "paid") {
          show("paid");
        } else if (res.status === 404) {
          show("notfound");
        } else {
          show("error");
        }
      })
      .catch(function () { show("error"); });
  });
})();
