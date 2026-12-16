  /* ==================================================================== ADD AN ACCOUNT ====
     THE STEP-BY-STEP, 24 August 2026. Launched by the ✨ in the People pane's bottom toolbar,
     built on BSI.components.wizard() — not a second wizard, per bss-intranet-wizards.

     WHERE IT WRITES: nowhere new. adminAddPerson has always built a ONE-ROW CSV and handed it
     to adminImportPeople — dry run, then apply. This does the same thing through the same two
     calls, so the wizard and the full form are one write path, and the review screen is the
     importer's own report.

     WHAT IT ADDED TO THE BACKEND: one action, adminFieldValues, because adminRoster returns
     four profile fields and the dropdowns need all of them. See netlify/actions/people.mjs. */

  var AP_VALUES = null;   /* what other people have, per field key. One call per session. */

  function apLoadValues(then) {
    if (AP_VALUES) { then(); return; }
    api("adminFieldValues", {}).then(function (r) {
      AP_VALUES = (r && r.ok && r.values) || {};
      then();
    }, function () { AP_VALUES = {}; then(); });
  }

  var AP_TIERS = [["member", "Member"], ["director", "Director"], ["super", "Super Admin"]];

  /* THE SIX STEPS COME FROM THE REGISTRY'S OWN `tone`, not from a list written here. A field
     added to netlify/lib/fields.mjs lands in the right step with no second edit — the property
     ops/p2_registry.mjs already proves for the full form. An unrecognised tone goes to
     Personal, decided here rather than by accident. */
  function apGroups() { return [
    { tab: edt("app:addperson:tab-account",  "Account"),
      q:   edt("app:addperson:q-account",    "Account Information"),
      pick: function (f) { return f.key === "username" || f.key === "name"; } },
    { tab: edt("app:addperson:tab-role",     "Role"),
      q:   edt("app:addperson:q-role",       "Role Information"),
      pick: function (f) { return f.tone === "role" || f.tone === "program"; } },
    { tab: edt("app:addperson:tab-payroll",  "Payroll"),
      q:   edt("app:addperson:q-payroll",    "Payroll Information"),
      pick: function (f) { return f.tone === "money"; } },
    { tab: edt("app:addperson:tab-personal", "Personal"),
      q:   edt("app:addperson:q-personal",   "Personal Information"),
      pick: function (f) { return apIsPersonal(f); } },
    { tab: edt("app:addperson:tab-access",   "Access"),
      q:   edt("app:addperson:q-access",     "Access Information"),
      pick: function (f) { return f.key === "tier" || f.key === "active"; } }
  ]; }
  var AP_KNOWN_TONES = { role: 1, program: 1, money: 1 };
  function apIsPersonal(f) {
    if (f.core) return false;                       /* the five core fields have their own steps */
    return f.tone === "you" || !AP_KNOWN_TONES[f.tone];
  }
  function apFieldsFor(g) { return regFields("all").filter(g.pick); }

  /* The words, not the stored values. "super" and "TRUE" are what the database holds; nobody
     reading a review screen or a saved file should have to translate them. One function, used
     by the review step and by the read-only viewer. */
  function apWord(f, raw) {
    if (raw === undefined || raw === null || String(raw).trim() === "") return "—";
    if (f.type === "tier") {
      for (var i = 0; i < AP_TIERS.length; i++) if (AP_TIERS[i][0] === String(raw)) return AP_TIERS[i][1];
      return String(raw);
    }
    if (f.type === "bool") return /^(true|yes|1)$/i.test(String(raw))
      ? edt("app:addperson:yes", "Yes") : edt("app:addperson:no", "No");
    return String(raw);
  }

  /* WHICH FIELDS GET A DROPDOWN — one rule, and the SERVER applies it: does any value repeat.
     A vocabulary is words people reuse. A Workday number, a phone and a fun fact never repeat,
     and a list of six answers no two people share is noise dressed as help. Because the filter
     runs server-side, a value only one person holds is never in the response at all — see the
     note on adminFieldValues. Expected graduation is the exception and keeps its own list,
     because its useful answers include terms nobody has reached yet. */
  function apSuggest(f) {
    if (f.type === "term") {
      return gradTermOptions().map(function (t) { return { v: t, n: 0 }; });
    }
    var list = (AP_VALUES && AP_VALUES[f.key]) || null;
    return (list && list.length) ? list : null;
  }

  function apCombo(f, el, list) {
    var d = BSI.dom, C = BSI.components, open = false, idx = -1;
    var panel = d.h("div", { class: "ap-drop", role: "listbox", hidden: "hidden",
      aria: { label: edf("app:addperson:drop-show", "What other people have for {field}", { field: f.label }) } });
    var chev = d.h("button", { type: "button", class: "ap-chev",
      aria: { label: edf("app:addperson:drop-show", "What other people have for {field}", { field: f.label }),
              expanded: "false" } }, d.icon("chevron"));

    function rows() {
      var q = String(el.value || "").trim().toLowerCase();
      return list.filter(function (x) { return !q || x.v.toLowerCase().indexOf(q) !== -1; });
    }
    function draw() {
      var got = rows();
      idx = Math.min(idx, got.length - 1);
      d.mount(panel, got.length
        ? d.frag.apply(null, got.map(function (x, i) {
            return d.h("button", { type: "button", class: "ap-opt", role: "option",
                aria: { selected: String(i === idx) }, on: { click: function () { pick(x.v); } } },
              d.h("span", { class: "ap-opt-v", text: x.v }),
              x.n ? d.h("span", { class: "ap-opt-n", text: x.n === 1
                ? edt("app:addperson:drop-1", "1 person")
                : edf("app:addperson:drop-n", "{n} people", { n: x.n }) }) : null);
          }))
        : d.h("p", { class: "ap-opt-none",
            text: edt("app:addperson:drop-none", "Nobody has that yet. It is still accepted.") }));
    }
    /* FIXED, AND PARENTED TO THE DIALOG. .dlg-body scrolls, so a panel inside it is clipped as
       soon as its field is near the bottom of a step; <body> is worse, because showModal()
       makes everything outside the dialog inert. Flips above the box where there is more room
       there, and closes on a scroll rather than drifting away from the field it belongs to. */
    function place() {
      var r = el.getBoundingClientRect();
      var below = window.innerHeight - r.bottom, above = r.top, down = below >= 160 || below >= above;
      panel.style.width = Math.max(r.width, 200) + "px";
      panel.style.maxHeight = Math.round(Math.max(120, Math.min(232, (down ? below : above) - 12))) + "px";
      panel.style.left = Math.round(r.left) + "px";
      if (down) { panel.style.top = Math.round(r.bottom + 4) + "px"; panel.style.bottom = "auto"; }
      else { panel.style.bottom = Math.round(window.innerHeight - r.top + 4) + "px"; panel.style.top = "auto"; }
    }
    function onScroll() { if (open) show(false); }
    function show(v) {
      open = v; panel.hidden = !v; chev.setAttribute("aria-expanded", String(v));
      if (v) {
        if (!panel.parentNode) (el.closest("dialog") || document.body).appendChild(panel);
        idx = -1; draw(); place();
        window.addEventListener("scroll", onScroll, true);
        window.addEventListener("resize", onScroll);
      } else {
        window.removeEventListener("scroll", onScroll, true);
        window.removeEventListener("resize", onScroll);
      }
    }
    function pick(v) {
      el.value = v; el.dispatchEvent(new Event("input", { bubbles: true }));
      show(false); el.focus();
    }
    /* ESCAPE CLOSES THE DROPDOWN, NEVER THE WIZARD. Bound to the box, the chevron AND the
       panel, in the CAPTURE phase, because <dialog> closes itself on Escape and the innermost
       open thing is what the key means. Without this, opening a dropdown and changing your
       mind threw away every field already filled in. */
    function onKey(ev) {
      if (ev.key === "Escape" && open) { ev.preventDefault(); ev.stopPropagation(); show(false); el.focus(); return; }
      if (ev.key === "ArrowDown") { ev.preventDefault(); if (!open) show(true); idx = Math.min(idx + 1, rows().length - 1); draw(); }
      else if (ev.key === "ArrowUp" && open) { ev.preventDefault(); idx = Math.max(idx - 1, 0); draw(); }
      else if (ev.key === "Enter" && open && idx >= 0) { ev.preventDefault(); pick(rows()[idx].v); }
    }
    chev.addEventListener("click", function () { show(!open); });
    el.addEventListener("input", function () { if (open) draw(); });
    el.addEventListener("keydown", onKey, true);
    chev.addEventListener("keydown", onKey, true);
    panel.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", function (ev) {
      if (!open) return;
      if (panel.contains(ev.target) || chev.contains(ev.target) || ev.target === el) return;
      show(false);
    }, true);
    return chev;
  }

  /* ONE ROW PER FIELD, through components.frow(). This is what replaces the sentence that used
     to sit under every control: the label beside its box, not above it with prose underneath. */
  function apControl(f, state) {
    var d = BSI.dom, C = BSI.components, el, after = null;
    if (f.type === "tier") {
      el = d.h("select", { class: "ctl" }, AP_TIERS.map(function (t) {
        return d.h("option", { value: t[0], text: t[1] }); }));
      el.value = state[f.key] || "member";
      el.addEventListener("change", function () { state[f.key] = el.value; });
    } else if (f.type === "bool") {
      el = d.h("input", { type: "checkbox" });
      el.checked = state[f.key] !== "FALSE";
      el.addEventListener("change", function () { state[f.key] = el.checked ? "TRUE" : "FALSE"; });
    } else {
      var list = apSuggest(f);
      el = d.h("input", { class: "ctl", type: f.type === "email" ? "email" : "text", autocomplete: "off" });
      el.value = state[f.key] || "";
      el.addEventListener("input", function () { state[f.key] = el.value; });
      if (list) after = apCombo(f, el, list);
    }
    return C.frow({ label: f.label, control: el, required: !!f.required, after: after,
                    class: after ? "ap-has-drop" : null });
  }

  /* THE ONLY BLOCKING CHECK, and it is on the address. Everything else warns on the review step
     and carries on: bss-intranet-wizards blocks only where the system cannot tell what to
     create. The operative clause is the same sentence the full form uses; the wizard prepends
     its own lead, which is how one check prints two sentences. */
  function apCheckAddress(state) {
    var u = String(state.username || "").trim().toLowerCase();
    if (!u) return edt("app:addperson:no-email", "Enter an email address.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(u)) {
      return edt("app:addperson:bad-email", "An email address must look like name@wisc.edu.");
    }
    var known = (ROSTER_CACHE || []).filter(function (r) {
      return String(r.username || "").toLowerCase() === u; })[0];
    if (known) return edt("app:addperson:exists",
      "This account already exists. Open it from the roster to make changes.");
    return null;
  }

  function apSteps() {
    var d = BSI.dom, C = BSI.components;
    var steps = apGroups().map(function (g) {
      return {
        tab: g.tab, q: g.q,
        render: function (state) {
          var wrap = d.h("div", { class: "ap-fields" });
          apFieldsFor(g).forEach(function (f) { wrap.appendChild(apControl(f, state)); });
          /* RULE 0. The starting password is a ROW with the registry's own label, because what
             it says is this field's VALUE — not commentary on the fields above it. */
          if (g.pick(regFields("all")[2])) {
            wrap.appendChild(C.frow({ label: edt("app:addperson:pw-label", "Starting password"),
              control: d.h("p", { class: "ap-made",
                text: edt("app:addperson:pw-made", "Made by the site and shown once.") }) }));
          }
          return wrap;
        },
        validate: function (state) { return g.tab === apGroups()[0].tab ? apCheckAddress(state) : null; }
      };
    });
    steps.push(apReviewStep());
    return steps;
  }

  /* THE REVIEW STEP STATES WHAT THE BACKEND WILL DO, in importReport's own shape and classes,
     so a director who has used the roster upload has already learned this screen. */
  function apReviewStep() {
    var d = BSI.dom;
    return {
      tab: edt("app:addperson:tab-review", "Review"),
      q: edt("app:addperson:q-review", "Review"),
      render: function (state) {
        var all = regFields("all");
        var filled = all.filter(function (f) {
          return f.key !== "startingPassword" && String(state[f.key] || "").trim() !== ""; });
        var blank = all.length - filled.length - 1;
        return d.frag(
          d.h("p", null, d.h("strong", { text: edt("app:addperson:one-row", "1 row read") }),
            d.text(" · " + edt("app:addperson:one-new", "1 new"))),
          d.h("div", { class: "table-scroll" },
            d.h("table", { class: "admin" },
              d.h("thead", null, d.h("tr", null,
                d.h("th", { text: edt("app:import:row", "Row") }),
                d.h("th", { text: edt("app:import:email-2", "Email") }),
                d.h("th", { text: edt("app:import:name-2", "Name") }),
                d.h("th", { text: edt("app:import:what-happens", "Review Changes") }))),
              d.h("tbody", null,
                d.h("tr", null,
                  d.h("td", { text: "1" }),
                  d.h("td", { text: state.username || "" }),
                  d.h("td", { text: state.name || "" }),
                  d.h("td", null,
                    d.h("span", { class: "state state-req", text: edt("app:import:new", "New") }),
                    d.h("ul", { class: "imp-diff" }, filled.map(function (f) {
                      return d.h("li", null, d.h("strong", { text: f.label }), d.text(" "),
                        d.h("span", { class: "imp-to", text: apWord(f, state[f.key]) })); })),
                    d.h("ul", { class: "imp-tidied" },
                      d.h("li", { text: edt("app:addperson:pw-will",
                        "A starting password is made and shown once.") }))))))),
          blank > 0 ? d.h("p", { class: "imp-note", text: edf("app:addperson:blank",
            "{n} details left blank. Fill them in on their own page later.", { n: blank }) }) : null);
      },
      validate: function () { return null; }
    };
  }

  function apOpenWizard(from) {
    apLoadValues(function () {
      var C = BSI.components;
      var state = { tier: "member", active: "TRUE" };
      var wiz = C.wizard({
        title: edt("app:addperson:wiz-title", "Add An Account"),
        class: "ap-wiz", state: state, steps: apSteps(),
        leads: { next: edt("app:addperson:lead-next", "Unable to Continue. "),
                 apply: edt("app:addperson:lead-apply", "Unable to Add. ") },
        startNodes: C.button({ kind: "quiet", label: edt("app:addperson:cancel", "Cancel"),
          onClick: function () { wiz.dialog.close("cancel"); } }),
        apply: { label: edt("app:addperson:wiz-apply", "Add Account"),
                 onApply: function (s) { apFinish(s, from); } }
      });
      wiz.open(from);
    });
  }

  /* THE TWO WRITES, IN ORDER, THROUGH THE ACTIONS THAT ALREADY EXIST.
     adminImportPeople creates a person with must_change = TRUE and writes a credential ONLY if
     the row carried a password — so a person added with the box blank cannot sign in at all
     until somebody notices. That is the gap this closes: the password is made every time. */
  function apFinish(state, from) {
    var csv = oneRowCsv(state);
    var only = [String(state.username || "").trim().toLowerCase()];
    api("adminImportPeople", { csv: csv, apply: true, only: only }).then(function (r) {
      if (!r.ok) { toast(r.error || edt("app:addperson:not-added", "Unable to Add. Try Again.")); return; }
      ROSTER_CACHE = null;
      api("adminResetPassword", { username: only[0] }).then(function (r2) {
        adminPeople({ id: "people", title: edt("app:top:people-2", "People") });
        if (!r2.ok || !r2.starter) {
          /* The person exists either way. Say what happened and where to finish it — never
             roll a person back because a password call failed. */
          toast(edt("app:addperson:added-no-code",
            "Added. Use Reset password on their row to give them a starting password."));
          return;
        }
        apShowCode(state.name || only[0], r2.starter, from);
      });
    });
  }

  /* A POP-UP, NOT A CARD LEFT ON THE PAGE. It is the only thing on screen while it is up, so it
     cannot be scrolled past — which is the whole risk with a value that is never readable
     again. Same words as the card adminResetPassword already draws on the roster. */
  function apShowCode(name, code, from) {
    var d = BSI.dom, C = BSI.components;
    var dlg = C.dialog({
      title: edt("app:addperson:pw-title", "Starting Password") + " · " + name,
      class: "ap-code",
      body: d.frag(
        d.h("p", { class: "code-big", text: code }),
        d.h("p", { class: "imp-note", text: edt("app:adminPeople:shown-once-valid-for-one",
          "Temporary Password - Shown once and valid for one sign-in.") })),
      startNodes: C.button({ kind: "secondary", icon: "copy", label: edt("app:adminPeople:copy", "Copy"),
        onClick: function () { copyText(code, edt("app:adminPeople:copied", "Copied.")); } }),
      foot: C.button({ kind: "primary", label: edt("app:addperson:done", "Done"),
        onClick: function () { dlg.close("done"); } })
    });
    dlg.open(from);
  }

  /* ------------------------------------------------- one person, saved and read back -------
     READ ONLY BOTH WAYS, ruled 24 August 2026. Saving gives a snapshot to keep, print or send.
     Opening one shows the details and stops — there is no button that stores anything, and to
     change somebody you go to their own page. */

  /* 25 COLUMNS, NOT 26. A starting password is scrambled the moment it arrives and is never
     readable again, so that column could only ever be empty, and an always-empty column in a
     file a person reads looks like missing information. */
  function apSavedFields() {
    return regFields("all").filter(function (f) { return f.key !== "startingPassword"; });
  }
  function apPersonCsv(values) {
    var fs_ = apSavedFields();
    return fs_.map(function (f) { return csvCell(f.label); }).join(",") + "\n" +
           fs_.map(function (f) { return csvCell(values[f.key]); }).join(",") + "\n";
  }

  function apSaveOne(from) {
    var d = BSI.dom, C = BSI.components, chosen = null;
    var roster = scopeRoster(ROSTER_CACHE || []);
    var list = d.h("div", { class: "ap-picklist" });
    function draw(q) {
      d.mount(list, d.frag.apply(null, roster.filter(function (r) {
        return !q || (r.name + " " + r.username + " " + (r.directorate || "")).toLowerCase().indexOf(q) !== -1;
      }).map(function (r) {
        return C.button({ kind: chosen === r ? "primary" : "quiet", compact: true,
          label: r.name + " · " + r.username,
          onClick: function () { chosen = r; draw(q); } });
      })));
    }
    var q = d.h("input", { class: "ctl", type: "search",
      placeholder: edt("app:addperson:search-roster", "Search by name or address"),
      aria: { label: edt("app:addperson:search-roster", "Search by name or address") } });
    q.addEventListener("input", function () { draw(q.value.trim().toLowerCase()); });
    draw("");
    var dlg = C.dialog({
      title: edt("app:adminPeople:save-one", "Save one person"),
      body: d.frag(q, list),
      startNodes: C.button({ kind: "quiet", label: edt("app:addperson:cancel", "Cancel"),
        onClick: function () { dlg.close("cancel"); } }),
      foot: C.button({ kind: "primary", label: edt("app:addperson:save-file", "Save the file"),
        onClick: function () {
          if (!chosen) return;
          /* The record, not the roster row — the roster row carries four profile fields and a
             saved file carries all of them. */
          api("adminPerson", { username: chosen.username }).then(function (r) {
            if (!r.ok) { toast(r.error); return; }
            var v = {}, prof = (r.person && r.person.profile) || {};
            regFields("all").forEach(function (f) { v[f.key] = prof[f.key] || ""; });
            v.username = r.person.username; v.name = r.person.name;
            v.tier = r.person.tier; v.active = r.person.active ? "TRUE" : "FALSE";
            downloadText(apPersonCsv(v), "person-" + chosen.username.split("@")[0] + ".csv", "text/csv");
            dlg.close("done");
            toast(edf("app:addperson:saved", "Saved {name}.", { name: chosen.name }));
          });
        } })
    });
    dlg.open(from);
  }

  function apOpenOne(from) {
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".csv,text/csv"; inp.className = "sr-only";
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      var f = inp.files && inp.files[0];
      if (!f) { inp.remove(); return; }
      var rd = new FileReader();
      rd.onload = function () { inp.remove(); apReadOnly(String(rd.result || ""), f.name, from); };
      rd.readAsText(f);
    });
    inp.click();
  }

  function apReadOnly(text, filename, from) {
    var d = BSI.dom, C = BSI.components;
    var grid = csvRows(text);
    if (!grid || grid.length < 2) {
      toast(edt("app:addperson:bad-file",
        "Unable to Open. The file needs a heading row and one person under it."));
      return;
    }
    var byLabel = {}, all = regFields("all");
    all.forEach(function (f) { byLabel[String(f.label).toLowerCase()] = f.key; });
    var v = {}, extra = [];
    grid[0].forEach(function (head, i) {
      var k = byLabel[String(head).trim().toLowerCase()];
      if (k) v[k] = String(grid[1][i] == null ? "" : grid[1][i]).trim();
      else if (String(head).trim()) extra.push(String(head).trim());
    });
    var known = (ROSTER_CACHE || []).filter(function (r) {
      return String(r.username || "").toLowerCase() === String(v.username || "").toLowerCase(); })[0];
    var dlg = C.dialog({
      title: v.name || v.username || edt("app:addperson:one-person", "One person"),
      sub: filename, size: "lg",
      body: d.frag(
        d.h("p", { class: "imp-note", text:
          edt("app:addperson:ro-note", "Read only. Nothing on this screen is stored.") + " " +
          (known
            ? edf("app:addperson:ro-known", "This account is on the roster. Open {name}’s own page to make changes.", { name: known.name })
            : edt("app:addperson:ro-unknown", "This address is not on the roster.")) }),
        extra.length ? d.h("ul", { class: "imp-problems" }, extra.map(function (c) {
          return d.h("li", { text: edf("app:import:unknown-column",
            "The column {name} is not a field this site knows, so it was ignored.", { name: c }) }); })) : null,
        d.h("div", { class: "table-scroll" },
          d.h("table", { class: "admin ap-ro" },
            d.h("tbody", null, apSavedFields().map(function (f) {
              return d.h("tr", null, d.h("th", { scope: "row", text: f.label }),
                                     d.h("td", { text: apWord(f, v[f.key]) }));
            }))))),
      /* ONE BUTTON. No Apply, no Store, no route into the wizard. */
      foot: C.button({ kind: "primary", label: edt("app:addperson:close", "Close"),
        onClick: function () { dlg.close("done"); } })
    });
    dlg.open(from);
  }

