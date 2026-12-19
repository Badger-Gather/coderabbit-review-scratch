/* Stand-in hosted payment page (mock mode only). Reads the invoice from
   the mock-pay function, and its button runs a simulated payment through
   the real webhook pipeline — after which the pay page's lookup reports
   the invoice as paid. No card fields exist here either, by design: on
   the provider's real hosted page, the provider collects the card. */
(function () {
  var params = new URLSearchParams(location.search);
  var invoice = params.get("invoice") || "";
  var token = params.get("token") || "";
  var summary = document.getElementById("mock-pay-summary");
  var button = document.getElementById("mock-pay-simulate");
  var done = document.getElementById("mock-pay-done");
  var missing = document.getElementById("mock-pay-missing");
  var qs = "?invoice=" + encodeURIComponent(invoice) + "&token=" + encodeURIComponent(token);
  fetch("/.netlify/functions/mock-pay" + qs)
    .then(function (r) { if (!r.ok) throw new Error("not found"); return r.json(); })
    .then(function (res) {
      document.querySelector("[data-mock-number]").textContent = res.invoice.number;
      document.querySelector("[data-mock-customer]").textContent = res.invoice.customer;
      document.querySelector("[data-mock-total]").textContent = "$" + Number(res.invoice.total).toFixed(2);
      if (res.status === "paid") {
        button.disabled = true;
        if (done) done.hidden = false;
      }
    })
    .catch(function () { if (missing) missing.hidden = false; if (button) button.disabled = true; });

  button.addEventListener("click", function () {
    fetch("/.netlify/functions/mock-pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invoice: invoice, token: token }),
    })
      .then(function (r) { if (!r.ok) throw new Error("failed"); return r.json(); })
      .then(function () {
        button.disabled = true;
        if (done) { done.hidden = false; done.focus(); }
      })
      .catch(function () { if (missing) missing.hidden = false; });
  });
})();
