/* error-reference — the two-part error reference, as working code.
   The scheme is language/patterns/error.reference.md; the registry of
   E-numbers is language/error-reference-registry.json (append-only).
   The E-number names the TYPE of error; the incident code finds that
   one occurrence. The incident code is generated data — never typed
   into copy, never stored in the registry, never editable.

   Incident code: 8 Crockford Base32 characters, grouped 4-4. The
   alphabet excludes I, L, O, U. Characters 1–7 are cryptographically
   random; character 8 is a check character — the first seven read as
   a base-32 number, mod 37. Crockford's check set gives values 32–36
   to the symbols * ~ $ = U; this mint redraws the random part instead,
   so every printed character is in the clean alphabet.

   Where each half comes from:
   - A server (or a site's own backend) mints the incident code and
     supplies it — in a page, as the data-error-incident attribute.
   - A client-only error (refused in the browser before any request)
     shows the E-number ALONE: there is no log line for an incident
     code to find, and a reference that finds nothing teaches people
     references are decorative (pattern, "Common mistakes").
   - mint() is exposed for the surface that owns the occurrence — a
     demonstration page mints in the browser because it has no server;
     a live site mints where its errors are logged. */
(function () {
  var ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; /* Crockford Base32 — no I, L, O, U */

  /* The inherited kit-level entries (language/error-reference-registry.json).
     A site extends this map with its own entries from its own registry;
     numbers are append-only and never reused. */
  var NUMBERS = {
    "signin.failed": "E101",
    "not.found": "E301",
    "form.invalid": "E401",
    "rate.limited": "E501",
    "server.error": "E900"
  };

  function randomChars(n) {
    var out = "";
    var buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    for (var i = 0; i < n; i++) out += ALPHABET[buf[i] % 32];
    return out;
  }

  function checkValue(seven) {
    var value = 0n;
    for (var i = 0; i < seven.length; i++) value = value * 32n + BigInt(ALPHABET.indexOf(seven[i]));
    return Number(value % 37n);
  }

  /* Mint one incident code, grouped 4-4 (e.g. "4T7A-DYQ2"). */
  function mint() {
    for (;;) {
      var seven = randomChars(7);
      var check = checkValue(seven);
      if (check < 32) {
        var code = seven + ALPHABET[check];
        return code.slice(0, 4) + "-" + code.slice(4);
      }
      /* check 32–36 would print as a symbol — redraw (pattern rule). */
    }
  }

  /* Verify a quoted code: normalises case, strips the hyphen, reads
     O as 0 and I/L as 1 (Crockford read-back), then checks the check
     character. Returns true only for a well-formed, checking code. */
  function validate(code) {
    if (!code) return false;
    var clean = String(code).toUpperCase().replace(/-/g, "")
      .replace(/O/g, "0").replace(/[IL]/g, "1");
    if (clean.length !== 8) return false;
    for (var i = 0; i < 8; i++) if (ALPHABET.indexOf(clean[i]) === -1) return false;
    return checkValue(clean.slice(0, 7)) === ALPHABET.indexOf(clean[7]);
  }

  /* The rendered line. The label is the surface's own editable text
     (data-error-label, default "Reference:"); the reference itself is
     data, joined here — never part of the editable string. */
  function format(number, incident, label) {
    var line = (label || "Reference:") + " " + number;
    if (incident) line += " · " + incident;
    return line;
  }

  function numberFor(machineCode) { return NUMBERS[machineCode] || NUMBERS["server.error"]; }

  /* Fill every [data-error-reference] element on the page:
       data-error-number="E301"            — the type half (or
       data-error-code="not.found"           the machine code, mapped)
       data-error-incident="4T7A-DYQ2"     — supplied by the surface
                                             that logged the occurrence;
                                             absent = client-only form. */
  function renderAll(root) {
    (root || document).querySelectorAll("[data-error-reference]").forEach(function (el) {
      var number = el.getAttribute("data-error-number") ||
        numberFor(el.getAttribute("data-error-code") || "server.error");
      el.textContent = format(number, el.getAttribute("data-error-incident"), el.getAttribute("data-error-label"));
    });
  }

  window.KitErrorReference = {
    mint: mint,
    validate: validate,
    format: format,
    numberFor: numberFor,
    renderAll: renderAll,
    ALPHABET: ALPHABET
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { renderAll(); });
  else renderAll();
})();
