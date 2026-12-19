/* Document center behaviour: signs the customer in against the
   backend (documents-access), renders the one customer's documents,
   invoices, and policies, and points every download at
   documents-download with the access token — the page itself holds no
   document and no list. Sign-in is the mock verification (customer ID
   + billing email) until production sign-in is wired; the DOCS_LIVE
   flag (forms.documents.live in site.config.json) governs the
   not-live line, and while it is false the backend serves the mock
   registry. The words used inside the rendered lists live in the
   page's hidden word bank (#docs-words) so every visible text stays
   edit-keyed. */
(function () {
  var form = document.getElementById("docs-signin-form");
  if (!form) return;
  var home = document.getElementById("docs-home");
  var notfound = document.getElementById("docs-notfound");
  var error = document.getElementById("docs-error");
  var TOKEN_KEY = "bg-docs-token";
  var token = null;
  try { token = sessionStorage.getItem(TOKEN_KEY); } catch (e) { /* storage unavailable */ }

  function word(id) {
    var el = document.querySelector('[data-edit-key="gather-docs-page-' + id + '"]');
    return el ? el.textContent : id;
  }
  function money(amount, currency) {
    return (currency === "USD" ? "$" : "") + Number(amount).toFixed(2);
  }
  function showOnly(which) {
    form.hidden = which !== "form";
    notfound.hidden = which !== "notfound";
    error.hidden = which !== "error";
    home.hidden = which !== "home";
    if (which === "notfound") notfound.focus();
  }
  function post(payload) {
    return fetch("/.netlify/functions/documents-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function (r) {
      return r.json().then(function (body) { return { status: r.status, body: body }; });
    });
  }
  function downloadHref(id) {
    return "/.netlify/functions/documents-download?token=" + encodeURIComponent(token) +
      "&doc=" + encodeURIComponent(id);
  }
  function downloadLink(id) {
    var a = document.createElement("a");
    a.href = downloadHref(id);
    a.textContent = word("download");
    a.setAttribute("data-doc-download", id);
    return a;
  }
  function line(parts) {
    var li = document.createElement("li");
    parts.forEach(function (part) {
      if (typeof part === "string") li.appendChild(document.createTextNode(part));
      else li.appendChild(part);
    });
    return li;
  }
  function render(data) {
    document.querySelector("[data-docs-customer]").textContent = data.customer.name;
    var docs = document.querySelector("[data-docs-documents]");
    docs.textContent = "";
    data.documents.forEach(function (doc) {
      var meta = [doc.detail, doc.date, doc.version].filter(Boolean).join(" · ");
      docs.appendChild(line([doc.title + (meta ? " — " + meta : "") + " ", downloadLink(doc.id)]));
    });
    var invoices = document.querySelector("[data-docs-invoices]");
    invoices.textContent = "";
    data.invoices.forEach(function (inv) {
      var parts = [inv.number + " · " + (inv.period || "") + " · " + money(inv.total, inv.currency) +
        " · " + word(inv.status === "paid" ? "status-paid" : "status-open") + " ", downloadLink(inv.id)];
      if (inv.status !== "paid") {
        parts.push(document.createTextNode(" · "));
        var pay = document.createElement("a");
        pay.href = "billing.html";
        pay.textContent = word("pay");
        parts.push(pay);
      }
      invoices.appendChild(line(parts));
    });
    var policies = document.querySelector("[data-docs-policies]");
    policies.textContent = "";
    data.policies.forEach(function (policy) {
      policies.appendChild(line([policy.title + " ", downloadLink(policy.id)]));
    });
    showOnly("home");
  }
  function loadList() {
    return post({ action: "list", token: token }).then(function (res) {
      if (res.status === 200 && res.body.status === "ok") { render(res.body); return true; }
      if (res.status === 401) {
        token = null;
        try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
      }
      return false;
    });
  }

  fetch("site.config.json")
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) {
      var live = cfg && cfg.forms && cfg.forms.documents && cfg.forms.documents.live === true;
      var note = document.getElementById("docs-not-live");
      if (note) note.hidden = !!live;
    })
    .catch(function () { /* the note stays visible — the safe default */ });

  if (token) loadList().then(function (ok) { if (!ok) showOnly("form"); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var customer = document.getElementById("d-customer").value;
    var email = document.getElementById("d-email").value;
    post({ action: "signin", customer: customer, email: email })
      .then(function (res) {
        if (res.status === 200 && res.body.status === "ok") {
          token = res.body.token;
          try { sessionStorage.setItem(TOKEN_KEY, token); } catch (err) { /* ignore */ }
          return loadList().then(function (ok) { if (!ok) showOnly("error"); });
        }
        if (res.status === 404) { showOnly("notfound"); return; }
        showOnly("error");
      })
      .catch(function () { showOnly("error"); });
  });

  document.getElementById("docs-signout").addEventListener("click", function () {
    token = null;
    try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
    showOnly("form");
  });
})();
