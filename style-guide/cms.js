/* Badger Supports Style Guide — content loader + password-protected in-page editor.
   ---------------------------------------------------------------------------
   Read-only for everyone by default. Editors click the "edit" button, enter the
   shared password, then can: edit any text, format it (bold / link / color /
   font, kept to brand options), point any picture at a new ADDRESS, ADD new list
   items and glossary definitions with a "+", and restore an earlier version. Changes
   commit to GitHub through your Cloudflare Worker; the live page updates ~1 minute later.

   PICTURES ARE LINKS, NOT UPLOADS — the same arrangement home.badgersupports.org uses.
   See the note above IMG_HOSTS below.

   After deploying the Worker, put its URL in WORKER_URL below (leave blank = read-only).
*/
(function () {
  var CONFIG = {
    WORKER_URL: "https://bs-style-editor.nicholas-9d9.workers.dev"   // ← your Cloudflare Worker URL (blank = read-only)
  };

  // Brand-limited formatting choices
  var COLORS = [["Red", "#B60000"], ["Charcoal", "#393737"], ["Green", "#346B4F"],
                ["Blue", "#304674"], ["Purple", "#4F4F7D"], ["Khaki", "#8f7f52"], ["Link", "#0479A8"]];
  var FONTS = [["Body", "Montserrat"], ["Display", "Fredoka"], ["Handwritten", "Caveat"]];

  /* ---------- picture addresses: the intranet's rules, kept in step BY NAME ----------
     home.badgersupports.org declares IMG_HOSTS, imageHostOk and normalizeImageUrl TWICE on
     purpose — repo/assets/js/app.js for the browser and netlify/lib/store.mjs for the server —
     and keeps the two in step by name rather than by import, because neither half can reach the
     other. This page is a third half of that same arrangement: a different repository on a
     different host, running the same three names with the same behaviour. Change one, grep the
     other two (worker.js in this repo is the fourth, and it is the one that actually enforces).

     WHY THE PAGE NORMALISES RATHER THAN ASKING FOR THE RIGHT SHAPE: the link Drive's own Copy
     link button hands you is a web page, not a picture, and uc?export=view — the advice still
     given everywhere — stopped being served in January 2024. Nobody pasting the wrong one has
     done anything wrong, so the page takes whatever arrives, finds the file id in it, and
     builds the address that loads.

     THE HOST LIST IS A CONSTANT AND NOT A SETTING. A picture on somebody's server tells that
     server who opened the page; choosing which servers may be told is not a page-level control. */
  var IMG_HOSTS = ["lh3.googleusercontent.com", "drive.google.com",
                   "badgersupports.org", "supportbadgers.org"];
  var DRIVE_ID = /(?:\/file\/d\/|[?&]id=|googleusercontent\.com\/d\/)([-\w]{20,})/;
  function imageHostOk(url) {
    var h;
    try { h = new URL(String(url)).hostname.toLowerCase(); } catch (e) { return false; }
    return IMG_HOSTS.some(function (a) { return h === a || h.slice(-(a.length + 1)) === "." + a; });
  }
  function normalizeImageUrl(url, width) {
    var u = String(url || "").trim();
    if (!/^https:\/\//i.test(u) || !imageHostOk(u)) return u;
    if (!/google(usercontent)?\.com/i.test(u)) return u;
    var m = u.match(DRIVE_ID);
    return m ? "https://lh3.googleusercontent.com/d/" + m[1] + "=w" + (width || 1200) : u;
  }
  /* The width is CHOSEN, not copied. A key can fill more than one figure at more than one size
     — RECAP is drawn at 150 px in two places and 185 px in a third — and one key stores one
     address, so the largest drawing wins. Doubled for a 2x screen, then rounded up through the
     ladder Drive is happy to serve. Asking Drive for more pixels than the original holds just
     returns the original, so there is no ceiling to enforce here. */
  var W_LADDER = [400, 800, 1200, 1600, 2400];
  function widthFor(key) {
    var drawn = 0;
    qsa('[data-cms-img="' + key + '"]').forEach(function (el) {
      drawn = Math.max(drawn, Math.round(el.getBoundingClientRect().width));
    });
    var want = (drawn || 200) * 2;
    for (var i = 0; i < W_LADDER.length; i++) if (W_LADDER[i] >= want) return W_LADDER[i];
    return W_LADDER[W_LADDER.length - 1];
  }

  var baseline = {}, stagedImg = {}, PW = null, EMAIL = "", editing = false, exitArmed = false, dirtyAdds = false;

  /* ---------- 1) apply saved content ---------- */
  fetch("content.json?ts=" + Math.floor(Date.now() / 30000))
    .then(function (r) { return r.ok ? r.json() : { text: {}, images: {}, adds: {} }; })
    .then(applyContent).catch(function () {}).then(bootEditor);

  function applyContent(data) {
    data = data || {};
    var t = data.text || {}, im = data.images || {}, adds = data.adds || {};
    Object.keys(t).forEach(function (k) { qsa('[data-cms="' + k + '"]').forEach(function (el) { el.innerHTML = t[k]; }); });
    Object.keys(im).forEach(function (k) {
      var src = imgSrcOf(im[k]); if (!src) return;
      qsa('[data-cms-img="' + k + '"]').forEach(function (el) { setImgSrc(el, src); });
    });
    Object.keys(adds).forEach(function (k) { applyAdds(k, adds[k]); });
  }
  /* THE SAME READ AS THE INTRANET'S applyImage(): the stored shape is an OBJECT carrying src.
     A bare STRING is what this page stored before 22 August 2026 — a path to a file this
     editor had committed into images/ — and it is still what history.json hands back on a
     restore, so both shapes are read and only the object shape is ever written. */
  function imgSrcOf(v) { return typeof v === "string" ? v : (v && (v.src || v.path)) || ""; }

  /* An override falls back to the picture that ships with the page ONCE, which is what the
     intranet's photo() does and the reason a dead link there leaves the right picture rather
     than an empty box. Without it, a Drive file that stops being shared silently empties a
     figure and the page still reports itself fine. */
  function setImgSrc(el, src) {
    if (!el.hasAttribute("data-cms-built")) el.setAttribute("data-cms-built", el.getAttribute("src") || "");
    var builtIn = el.getAttribute("data-cms-built");
    el.onerror = function () { el.onerror = null; if (builtIn) el.src = builtIn; };
    el.src = src;
  }

  function applyAdds(listKey, items) {
    if (!items || !items.length) return;
    var el = document.querySelector('[data-cms-list="' + listKey + '"]'); if (!el) return;
    var isDL = el.tagName === "DL";
    items.forEach(function (it) {
      if (isDL) {
        var dt = ce("dt", "cms-added"); dt.innerHTML = (it && it.term) || "";
        var dd = ce("dd", "cms-added"); dd.innerHTML = (it && it.def) || "";
        el.appendChild(dt); el.appendChild(dd);
      } else {
        var li = ce("li", "cms-added"); li.innerHTML = (typeof it === "string" ? it : (it && it.html) || "");
        el.appendChild(li);
      }
    });
  }

  /* ---------- 2) editor ---------- */
  function bootEditor() {
    if (!CONFIG.WORKER_URL) return;
    injectStyle(); addEditButton();
    if (location.hash === "#edit") openLogin();
  }

  function addEditButton() {
    var b = ce("button", null); b.id = "cmsEdit"; b.type = "button"; b.title = "Edit this page";
    b.innerHTML = pencil() + "<span>edit</span>"; b.onclick = openLogin;
    document.body.appendChild(b);
  }

  function openLogin() {
    if (editing) return;
    var ov = ce("div", "cmsOverlay");
    ov.innerHTML =
      '<div class="cmsCard"><div class="cmsH">' + pencil() + ' Editor sign-in</div>' +
      '<p class="cmsP">Sign in to edit. Your email is recorded with each edit; the password is what unlocks editing.</p>' +
      '<input id="cmsEmail" type="email" placeholder="Your email (recorded in the edit log)" autocomplete="off" />' +
      '<input id="cmsPw" type="password" placeholder="Password" autocomplete="off" />' +
      '<div class="cmsErr" id="cmsErr"></div>' +
      '<div class="cmsRow"><button class="cmsBtn ghost" id="cmsCancel">Cancel</button>' +
      '<button class="cmsBtn" id="cmsUnlock">Unlock</button></div></div>';
    document.body.appendChild(ov);
    var pw = ov.querySelector("#cmsPw"), em = ov.querySelector("#cmsEmail"); em.focus();
    ov.querySelector("#cmsCancel").onclick = function () { ov.remove(); };
    ov.addEventListener("click", function (e) { if (e.target === ov) ov.remove(); });
    function onKey(e) { if (e.key === "Enter") unlock(); }
    pw.addEventListener("keydown", onKey); em.addEventListener("keydown", onKey);
    ov.querySelector("#cmsUnlock").onclick = unlock;
    function unlock() {
      var val = pw.value, mail = (em.value || "").trim(), err = ov.querySelector("#cmsErr"), btn = ov.querySelector("#cmsUnlock");
      var GENERIC = "Incorrect email or password.";
      var domainOK = /^[^@\s]+@badgersupports\.org$/i.test(mail);   // required, but not revealed in errors
      err.textContent = ""; btn.disabled = true; btn.textContent = "Checking…";
      // Always sent so the attempt is logged; unlock needs the right password AND a badgersupports.org email.
      post({ action: "verify", email: mail, password: val }).then(function (res) {
        if (res.ok && domainOK) { PW = val; EMAIL = mail; ov.remove(); enterEdit(); }
        else { err.textContent = GENERIC; btn.disabled = false; btn.textContent = "Unlock"; }
      }).catch(function () { err.textContent = "Can't reach the editor service."; btn.disabled = false; btn.textContent = "Unlock"; });
    }
  }

  function enterEdit() {
    editing = true; exitArmed = false; dirtyAdds = false;
    document.body.classList.add("cmsLive");
    try { document.execCommand("styleWithCSS", false, true); } catch (e) {}

    qsa("[data-cms]").forEach(function (el) { baseline[el.getAttribute("data-cms")] = el.innerHTML; el.setAttribute("contenteditable", "true"); });
    qsa(".cms-added").forEach(makeAddedEditable);
    qsa("[data-cms-img]").forEach(function (img) {
      img.classList.add("cmsImg");
      img.title = "Click to change this picture's address";
      img.addEventListener("click", onImgClick);
      addImgPencil(img);
    });
    window.addEventListener("resize", placePencils);
    qsa("[data-cms-list]").forEach(addListControl);

    var bar = ce("div", "cmsBar");
    bar.innerHTML =
      '<span class="cmsBarT">' + pencil() + ' Editing — click text to change it, select text to format it, click a picture to change its address, use + to add items.</span>' +
      '<span class="cmsStatus" id="cmsStatus"></span>' +
      '<span class="cmsBarBtns"><button class="cmsBtn ghost" id="cmsHistBtn">History</button>' +
      '<button class="cmsBtn ghost" id="cmsExit">Exit</button>' +
      '<button class="cmsBtn" id="cmsSave">Save changes</button></span>';
    document.body.appendChild(bar);
    document.getElementById("cmsSave").onclick = save;
    document.getElementById("cmsExit").onclick = exit;
    document.getElementById("cmsHistBtn").onclick = openHistory;
    var eb = document.getElementById("cmsEdit"); if (eb) eb.style.display = "none";

    buildToolbar();
    document.addEventListener("selectionchange", updateToolbar);
    document.addEventListener("mouseup", updateToolbar);
    document.addEventListener("keyup", updateToolbar);
  }

  /* ----- appendable lists (+) ----- */
  function addListControl(list) {
    var isDL = list.tagName === "DL";
    var ctl = ce("div", "cmsAddCtl");
    var b = ce("button", null); b.type = "button";
    b.innerHTML = '<span class="cmsPlus">+</span> ' + (isDL ? "add definition" : "add item");
    b.onclick = function () { addItem(list); };
    ctl.appendChild(b);
    list.parentNode.insertBefore(ctl, list.nextSibling);
  }
  function addItem(list) {
    dirtyAdds = true;
    var focusEl;
    if (list.tagName === "DL") {
      var dt = ce("dt", "cms-added"); dt.innerHTML = "New term";
      var dd = ce("dd", "cms-added"); dd.innerHTML = "New definition";
      list.appendChild(dt); list.appendChild(dd);
      makeAddedEditable(dt); makeAddedEditable(dd); focusEl = dt;
    } else {
      var li = ce("li", "cms-added"); li.innerHTML = "New item";
      list.appendChild(li); makeAddedEditable(li); focusEl = li;
    }
    selectAll(focusEl);
    setStatus("New item added — edit it, then Save.");
  }
  function makeAddedEditable(el) {
    el.setAttribute("contenteditable", "true");
    if ((el.tagName === "DT" || el.tagName === "LI") && !el.querySelector(".cms-rm")) {
      var x = ce("button", "cms-rm"); x.type = "button"; x.setAttribute("contenteditable", "false");
      x.innerHTML = "×"; x.title = "Remove this item";
      x.addEventListener("mousedown", function (e) { e.preventDefault(); });
      x.onclick = function (e) { e.stopPropagation(); removeAdded(el); };
      el.appendChild(x);
    }
  }
  function removeAdded(el) {
    dirtyAdds = true;
    if (el.tagName === "DT") { var dd = el.nextElementSibling; if (dd && dd.tagName === "DD" && dd.classList.contains("cms-added")) dd.remove(); }
    el.remove(); setStatus("Item removed — Save to keep this change.");
  }

  /* ----- picture address (link only) -----
     NO FILE PICKER. Nicholas's ruling on the intranet, 17 August 2026: a picture is changed by
     giving its address, not by pushing a file into the page. That keeps one copy of every
     photograph in Drive, where a director can see and re-use it, instead of a second copy
     committed into this repository for every edit. This panel is the intranet's "Address…"
     panel on this page: the same three refusals, the same eight-second clock, and the same
     sentence for the failure that actually happens — a file nobody has shared. */
  function onImgClick(e) {
    if (!editing) return;
    e.preventDefault(); e.stopPropagation();
    openAddress(e.currentTarget);
  }

  function openAddress(img) {
    var key = img.getAttribute("data-cms-img");
    var w = widthFor(key), drawn = Math.round(w / 2);
    var count = qsa('[data-cms-img="' + key + '"]').length;
    var ov = ce("div", "cmsOverlay");
    ov.innerHTML =
      '<div class="cmsCard cmsImgCard"><div class="cmsH">' + pencil() + ' Picture address</div>' +
      '<p class="cmsP">' + esc(key) + (count > 1 ? ' — used in ' + count + ' places on this page' : '') +
      '. Paste the Drive link; this page converts it to the address that loads, at ' + w + ' px wide ' +
      'for a picture drawn up to ' + drawn + ' px.</p>' +
      '<div class="cmsImgPrev"><img id="cmsImgPrev" alt="" /></div>' +
      '<label class="cmsLbl" for="cmsImgUrl">Address</label>' +
      '<input id="cmsImgUrl" type="text" spellcheck="false" autocomplete="off" ' +
      'placeholder="https://drive.google.com/file/d/…/view?usp=sharing" />' +
      '<div class="cmsNote" id="cmsImgNote" aria-live="polite"></div>' +
      '<div class="cmsErr" id="cmsImgErr" aria-live="polite"></div>' +
      '<div class="cmsRow"><button class="cmsBtn ghost" id="cmsImgCancel">Cancel</button>' +
      '<button class="cmsBtn" id="cmsImgUse">Use this address</button></div></div>';
    document.body.appendChild(ov);

    var inp = ov.querySelector("#cmsImgUrl"), note = ov.querySelector("#cmsImgNote"),
        err = ov.querySelector("#cmsImgErr"), prev = ov.querySelector("#cmsImgPrev"),
        use = ov.querySelector("#cmsImgUse");
    var staged = stagedImg[key];
    inp.value = (staged && staged.src) || (isOverride(img) ? img.getAttribute("src") : "");
    prev.src = img.getAttribute("src") || "";
    inp.focus(); inp.select();

    function close() { ov.remove(); }
    ov.querySelector("#cmsImgCancel").onclick = close;
    ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
    ov.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    use.onclick = apply;

    function apply() {
      var raw = String(inp.value || "").trim();
      err.textContent = ""; note.textContent = "";
      if (!raw) { err.textContent = "Paste an address first."; return; }
      if (!/^https:\/\//i.test(raw)) { err.textContent = "An address has to start with https://"; return; }
      if (!imageHostOk(raw)) {
        err.textContent = "That host is not allowed, so the site would drop it. Allowed: " + IMG_HOSTS.join(", ");
        return;
      }
      var url = normalizeImageUrl(raw, w);
      note.textContent = "Converted to " + url + " — loading…";
      use.disabled = true;

      /* A HANG IS NOT AN ERROR and neither handler fires for one. An <img> whose host never
         answers simply never settles, so a probe with no clock waits forever and reports
         nothing. Eight seconds, the same clock the intranet's panel carries. */
      var settled = false;
      var giveUp = setTimeout(function () {
        if (settled) return; settled = true; use.disabled = false;
        note.textContent = "";
        err.textContent = "No answer after 8 seconds. Nothing came back at all, which is a hang rather than a refusal.";
      }, 8000);
      var probe = new Image();
      probe.onload = function () {
        if (settled) return; settled = true; clearTimeout(giveUp); use.disabled = false;
        prev.src = url;
        qsa('[data-cms-img="' + key + '"]').forEach(function (el) { setImgSrc(el, url); });
        stagedImg[key] = { src: url };
        note.textContent = "Loaded, " + probe.naturalWidth + "×" + probe.naturalHeight + ".";
        setStatus("Picture address set — press Save to publish.");
      };
      probe.onerror = function () {
        if (settled) return; settled = true; clearTimeout(giveUp); use.disabled = false;
        note.textContent = "";
        /* THE FAILURE THAT ACTUALLY HAPPENS. A Drive file that is not shared with anyone who
           has the link answers with Google's sign-in page — a 200 and text/html — which an
           <img> cannot decode. It is not a typo and it is not a dead file. */
        err.textContent = "That address did not load. Usually the file is not shared with anyone who has the link.";
      };
      probe.src = url;
    }
  }

  function isOverride(img) {
    var built = img.getAttribute("data-cms-built");
    return built != null && built !== img.getAttribute("src");
  }

  /* ----- the round pencil -----
     The outline this editor drew on a picture in edit mode is the whole affordance today: it
     reads as decoration, says nothing about what pressing it does, and cannot be reached by
     Tab at all. The intranet answered exactly this on 17 August 2026 with a 28 px disc in a
     44 px target, edit mode only, named for the picture it edits. Same control here.

     TOP RIGHT rather than the intranet's bottom right, because most pictures on this page sit
     in a <figure> with a caption under them and bottom-right would land on the caption. It is
     placed from the image's own box inside the parent, so a picture narrower than its figure
     (the 92 px hand, the 118 px avatar) still gets its pencil on the picture. */
  var pencils = [];
  function addImgPencil(img) {
    var par = img.parentElement; if (!par || img.cmsPencil) return;
    if (getComputedStyle(par).position === "static") par.classList.add("cmsImgWrap");
    var key = img.getAttribute("data-cms-img") || "";
    var b = ce("button", "cmsImgPencil"); b.type = "button";
    /* GUARDED ON THE IMAGE, NOT THE PARENT. Two stamped pictures share one parent on this page
       — the 92 px hand and the 118 px avatar sit in the same flex row — so a guard that asks
       "does this parent already have a pencil?" gives the second picture none at all, and the
       page still looks right because the first one has hers. */
    b.setAttribute("data-cms-pencil", key);
    b.setAttribute("aria-label", "Change the address of the picture " + key);
    b.title = "Change this picture's address";
    b.innerHTML = '<span class="cmsImgPencilD" aria-hidden="true">' + pencil() + '</span>';
    b.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); openAddress(img); });
    par.appendChild(b);
    img.cmsPencil = b;
    pencils.push({ img: img, btn: b });
    placeOne(img, b);
  }
  /* Measured off the boxes rather than offsetTop/offsetLeft, because an absolutely positioned
     child resolves against its containing block's PADDING box while offsetTop counts from the
     border box — and several wrappers here carry 22 px of padding and a border. */
  function placeOne(img, b) {
    var par = b.offsetParent || img.parentElement; if (!par) return;
    var pr = par.getBoundingClientRect(), ir = img.getBoundingClientRect();
    var cs = getComputedStyle(par);
    var bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    b.style.top = Math.round(ir.top - pr.top - bt + 4) + "px";
    b.style.left = Math.round(Math.max(0, ir.left - pr.left - bl + ir.width - 48)) + "px";
  }
  function placePencils() { pencils.forEach(function (r) { placeOne(r.img, r.btn); }); }

  /* ----- formatting toolbar ----- */
  var TB;
  function buildToolbar() {
    TB = ce("div", "cmsTools"); TB.style.display = "none";
    TB.innerHTML =
      '<button data-cmd="bold" title="Bold"><b>B</b></button>' +
      '<button data-cmd="italic" title="Italic"><i>I</i></button>' +
      '<button data-cmd="link" title="Add link">🔗</button>' +
      '<span class="cmsTsep"></span><span class="cmsTlab">A</span>' +
      COLORS.map(function (c, i) { return '<button class="cmsSw" data-color="' + c[1] + '" title="' + c[0] + '" style="background:' + c[1] + '"></button>'; }).join("") +
      '<span class="cmsTsep"></span>' +
      FONTS.map(function (f) { return '<button class="cmsFont" data-font="' + f[1] + '" style="font-family:' + f[1] + '" title="' + f[0] + ' font">' + f[0] + '</button>'; }).join("") +
      '<span class="cmsTsep"></span><button data-cmd="clear" title="Clear formatting">clear</button>';
    document.body.appendChild(TB);
    // keep selection when clicking a control
    TB.addEventListener("mousedown", function (e) { e.preventDefault(); });
    TB.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      var cmd = b.getAttribute("data-cmd"), col = b.getAttribute("data-color"), fn = b.getAttribute("data-font");
      if (col) exec("foreColor", col);
      else if (fn) exec("fontName", fn);
      else if (cmd === "bold") exec("bold");
      else if (cmd === "italic") exec("italic");
      else if (cmd === "clear") { exec("removeFormat"); exec("unlink"); }
      else if (cmd === "link") addLink();
      updateToolbar();
    });
  }
  function exec(cmd, val) { try { document.execCommand(cmd, false, val || null); } catch (e) {} }
  function addLink() {
    var url = promptInline(); if (url === null) return;
    if (url === "") { exec("unlink"); return; }
    if (!/^https?:|^mailto:/i.test(url)) url = "https://" + url;
    exec("createLink", url);
  }
  function inEditable() {
    var s = window.getSelection(); if (!s || s.rangeCount === 0 || s.isCollapsed) return null;
    var n = s.anchorNode; n = n && (n.nodeType === 1 ? n : n.parentElement);
    while (n && n !== document.body) { if (n.isContentEditable) return n; n = n.parentElement; }
    return null;
  }
  function updateToolbar() {
    if (!editing || !TB) return;
    var host = inEditable();
    if (!host) { TB.style.display = "none"; return; }
    var r = window.getSelection().getRangeAt(0).getBoundingClientRect();
    if (!r || (!r.width && !r.height)) { TB.style.display = "none"; return; }
    TB.style.display = "flex";
    var top = r.top - TB.offsetHeight - 8; if (top < 6) top = r.bottom + 8;
    var left = Math.max(6, Math.min(r.left, window.innerWidth - TB.offsetWidth - 6));
    TB.style.top = (top + window.scrollY) + "px"; TB.style.left = (left + window.scrollX) + "px";
  }

  /* ----- save ----- */
  function cleanHTML(el) { var c = el.cloneNode(true); Array.prototype.forEach.call(c.querySelectorAll(".cms-rm,.cmsAddCtl"), function (x) { x.remove(); }); return c.innerHTML.trim(); }
  function collectChanges() {
    var texts = {};
    qsa("[data-cms]").forEach(function (el) { var k = el.getAttribute("data-cms"); if (el.innerHTML !== baseline[k]) texts[k] = el.innerHTML.trim(); });
    var images = {}; Object.keys(stagedImg).forEach(function (k) { images[k] = stagedImg[k]; });
    var adds = {}, anyAdds = false;
    qsa("[data-cms-list]").forEach(function (list) {
      var key = list.getAttribute("data-cms-list"), isDL = list.tagName === "DL", items = [];
      if (isDL) {
        var kids = Array.prototype.slice.call(list.children);
        for (var i = 0; i < kids.length; i++) {
          if (kids[i].tagName === "DT" && kids[i].classList.contains("cms-added")) {
            var dd = kids[i + 1] && kids[i + 1].tagName === "DD" ? kids[i + 1] : null;
            items.push({ term: cleanHTML(kids[i]), def: dd ? cleanHTML(dd) : "" });
          }
        }
      } else {
        qsaIn(list, "li.cms-added").forEach(function (li) { items.push(cleanHTML(li)); });
      }
      adds[key] = items; if (items.length) anyAdds = true;
    });
    return { texts: texts, images: images, adds: adds, anyAdds: anyAdds };
  }
  function save() {
    var ch = collectChanges();
    var nT = Object.keys(ch.texts).length, nI = Object.keys(ch.images).length;
    if (!nT && !nI && !ch.anyAdds && !dirtyAdds) { setStatus("No changes to save yet."); return; }
    var btn = document.getElementById("cmsSave"); btn.disabled = true;
    setStatus("Saving…");
    var sentImgs = Object.keys(ch.images);
    post({ password: PW, email: EMAIL, texts: ch.texts, images: ch.images, adds: ch.adds }).then(function (res) {
      btn.disabled = false;
      if (res.ok) {
        qsa("[data-cms]").forEach(function (el) { baseline[el.getAttribute("data-cms")] = el.innerHTML; });
        /* A WRITE PATH THAT DROPS PART OF ITS INPUT SAYS WHAT IT DROPPED. The editor service
           that ran before 22 August 2026 skipped any picture arriving without base64 and still
           answered ok — so an address would vanish while the bar said "Saved" and the page kept
           showing it until the next reload. imagesSaved is how the current service proves it
           took them; its ABSENCE means the old service is still deployed. */
        var kept = res.imagesSaved;
        var rejected = (res.imagesRejected || []).map(function (r) { return r.key + " (" + r.why + ")"; });
        if (sentImgs.length && !kept) {
          setStatus("Text saved. Picture addresses were NOT saved — the editor service needs redeploying.", true);
          return;
        }
        if (rejected.length) {
          stagedImg = {}; dirtyAdds = false;
          setStatus("Saved, but these pictures were refused: " + rejected.join("; "), true);
          return;
        }
        stagedImg = {}; dirtyAdds = false;
        setStatus("Saved ✓  Live on the site in about a minute.");
      } else setStatus("Couldn't save: " + (res.error || "unknown error"), true);
    }).catch(function () { btn.disabled = false; setStatus("Couldn't reach the editor service.", true); });
  }

  /* ----- version history ----- */
  function openHistory() {
    var panel = ce("div", "cmsOverlay");
    panel.innerHTML = '<div class="cmsCard cmsHistCard"><div class="cmsH">Version history</div>' +
      '<p class="cmsP">Restore the page to an earlier saved version (last 5 kept).</p>' +
      '<div id="cmsHistList" class="cmsHistList">Loading…</div>' +
      '<div class="cmsRow"><button class="cmsBtn ghost" id="cmsHistClose">Close</button></div></div>';
    document.body.appendChild(panel);
    panel.querySelector("#cmsHistClose").onclick = function () { panel.remove(); };
    panel.addEventListener("click", function (e) { if (e.target === panel) panel.remove(); });
    fetch("history.json?ts=" + Date.now()).then(function (r) { return r.ok ? r.json() : []; }).then(function (hist) {
      var list = panel.querySelector("#cmsHistList");
      if (!hist || !hist.length) { list.innerHTML = '<p class="cmsP">No earlier versions yet — they appear here after your next save.</p>'; return; }
      list.innerHTML = "";
      hist.forEach(function (h, i) {
        var row = ce("div", "cmsHistRow");
        var when = h && h.at ? new Date(h.at).toLocaleString() : ("version " + (i + 1));
        row.innerHTML = '<span>' + when + '</span>';
        var rb = ce("button", "cmsBtn ghost"); rb.textContent = "Restore"; rb.onclick = function () { restore(i, rb); };
        row.appendChild(rb); list.appendChild(row);
      });
    }).catch(function () { panel.querySelector("#cmsHistList").innerHTML = '<p class="cmsP">Couldn\'t load history.</p>'; });
  }
  function restore(index, btn) {
    btn.disabled = true; btn.textContent = "Restoring…";
    post({ password: PW, email: EMAIL, action: "restore", index: index }).then(function (res) {
      if (res.ok) { btn.textContent = "Restored ✓"; setTimeout(function () { location.reload(); }, 700); }
      else { btn.disabled = false; btn.textContent = "Restore"; alert(res.error || "Couldn't restore."); }
    }).catch(function () { btn.disabled = false; btn.textContent = "Restore"; });
  }

  function exit() {
    var ch = collectChanges();
    var dirty = Object.keys(ch.texts).length || Object.keys(ch.images).length || dirtyAdds;
    if (dirty && !exitArmed) { exitArmed = true; setStatus("Unsaved changes — click Exit again to discard.", true); return; }
    location.reload();
  }
  function setStatus(msg, warn) { var s = document.getElementById("cmsStatus"); if (s) { s.textContent = msg; s.className = "cmsStatus" + (warn ? " warn" : " ok"); } }

  /* ---------- helpers ---------- */
  function post(payload) {
    return fetch(CONFIG.WORKER_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return { error: "bad response" }; }); });
  }
  function promptInline() { var u = window.prompt("Link address (leave blank to remove the link):", "https://"); return u; }
  function selectAll(el) { try { var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); el.focus(); } catch (e) {} }
  function qsa(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function qsaIn(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function ce(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function pencil() { return '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>'; }

  function injectStyle() {
    var css =
      '#cmsEdit{position:fixed;right:16px;bottom:16px;z-index:9998;display:flex;align-items:center;gap:7px;background:#fff;color:#B60000;border:1.6px solid #B60000;border-radius:999px;padding:9px 16px;font:700 13.5px Montserrat,system-ui,sans-serif;cursor:pointer;opacity:.92;box-shadow:0 3px 14px rgba(120,20,20,.18);transition:.15s}' +
      '#cmsEdit:hover{opacity:1;background:#B60000;color:#fff}' +
      '.cmsOverlay{position:fixed;inset:0;z-index:10000;background:rgba(40,34,32,.45);display:flex;align-items:center;justify-content:center}' +
      '.cmsCard{background:#fff;border-radius:16px;padding:26px;width:360px;max-width:92vw;box-shadow:0 18px 50px rgba(40,30,10,.3);font-family:Montserrat,system-ui,sans-serif}' +
      '.cmsHistCard{width:440px}' +
      '.cmsH{font-weight:800;font-size:19px;color:#393737;display:flex;align-items:center;gap:8px}' +
      '.cmsP{font-size:14px;color:#6b6560;margin:8px 0 14px;line-height:1.5}' +
      '#cmsEmail,#cmsPw{width:100%;padding:11px 13px;border:1px solid #d8ccb6;border-radius:9px;font-size:15px;font-family:inherit}#cmsEmail{margin-bottom:9px}#cmsEmail:focus,#cmsPw:focus{outline:none;border-color:#B60000}' +
      '.cmsErr{color:#B60000;font-size:13px;font-weight:600;min-height:18px;margin:7px 2px 0}' +
      '.cmsRow{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}' +
      '.cmsBtn{background:#B60000;color:#fff;border:0;border-radius:9px;padding:10px 18px;font:700 14px Montserrat,system-ui,sans-serif;cursor:pointer}.cmsBtn:hover{filter:brightness(1.06)}.cmsBtn:disabled{opacity:.6;cursor:default}.cmsBtn.ghost{background:#f3ede2;color:#6b6560}' +
      '.cmsHistList{max-height:320px;overflow:auto;margin:4px 0}' +
      '.cmsHistRow{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 2px;border-top:1px solid #eee3d3;font-size:14px;color:#54504e}.cmsHistRow:first-child{border-top:0}' +
      '.cmsBar{position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#393737;color:#fff;display:flex;align-items:center;gap:16px;padding:11px 18px;font:600 14px Montserrat,system-ui,sans-serif;box-shadow:0 -4px 20px rgba(0,0,0,.2);flex-wrap:wrap}' +
      '.cmsBarT{display:flex;align-items:center;gap:8px}.cmsStatus{font-weight:700;font-size:13.5px}.cmsStatus.ok{color:#8fd6a6}.cmsStatus.warn{color:#ffb4a2}.cmsBarBtns{margin-left:auto;display:flex;gap:10px}' +
      '.cmsTools{position:absolute;z-index:10001;display:flex;align-items:center;gap:4px;background:#2b2a29;padding:6px 8px;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.32)}' +
      '.cmsTools button{background:transparent;color:#fff;border:0;border-radius:6px;min-width:26px;height:26px;padding:0 6px;font:700 13px Montserrat,system-ui,sans-serif;cursor:pointer}' +
      '.cmsTools button:hover{background:rgba(255,255,255,.16)}' +
      '.cmsTools .cmsSw{width:18px;height:18px;min-width:18px;padding:0;border-radius:50%;border:1.5px solid rgba(255,255,255,.5)}' +
      '.cmsTools .cmsFont{font-size:12px}.cmsTools .cmsTlab{color:#b9b3ab;font-weight:800;padding:0 2px}.cmsTsep{width:1px;height:18px;background:rgba(255,255,255,.18);margin:0 3px}' +
      'body.cmsLive [data-cms],body.cmsLive .cms-added{outline:1px dashed transparent;outline-offset:3px;border-radius:3px;transition:outline-color .12s,background .12s;cursor:text}' +
      'body.cmsLive [data-cms]:hover,body.cmsLive .cms-added:hover{outline-color:#c9a94f;background:rgba(225,191,75,.10)}' +
      'body.cmsLive [data-cms]:focus,body.cmsLive .cms-added:focus{outline:2px solid #B60000;background:#fff}' +
      'body.cmsLive .cms-added{position:relative}' +
      '.cms-rm{position:absolute;top:-8px;right:-8px;width:20px;height:20px;border-radius:50%;border:0;background:#B60000;color:#fff;font-weight:800;line-height:1;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.3);padding:0}' +
      '.cmsAddCtl{margin:8px 0 2px}.cmsAddCtl button{background:#fff;border:1.4px dashed #B60000;color:#B60000;border-radius:9px;padding:6px 13px;font:700 13px Montserrat,system-ui,sans-serif;cursor:pointer}.cmsAddCtl button:hover{background:#B60000;color:#fff}.cmsAddCtl .cmsPlus{font-size:15px;font-weight:800}' +
      'body.cmsLive .cmsImg{cursor:pointer;outline:2px solid transparent;outline-offset:2px;transition:outline-color .12s}body.cmsLive .cmsImg:hover{outline-color:#0479A8;box-shadow:0 0 0 4px rgba(4,121,168,.15)}' +
      'body.cmsLive .cmsImgWrap{position:relative}' +
      '.cmsImgPencil{position:absolute;z-index:40;width:44px;height:44px;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}' +
      '.cmsImgPencilD{width:28px;height:28px;display:grid;place-items:center;border-radius:50%;background:#fff;color:#B60000;border:1.6px solid #B60000;box-shadow:0 1px 5px rgba(120,20,20,.28)}' +
      '.cmsImgPencil:hover .cmsImgPencilD{background:#B60000;color:#fff}' +
      '.cmsImgPencil:focus-visible{outline:0}.cmsImgPencil:focus-visible .cmsImgPencilD{outline:3px solid #1f1f1f;outline-offset:2px}' +
      '.cmsImgCard{width:460px}' +
      '.cmsImgPrev{background:#f3ede2;border:1px solid #e2d6c0;border-radius:11px;height:170px;display:flex;align-items:center;justify-content:center;overflow:hidden;margin-bottom:12px}' +
      '.cmsImgPrev img{max-width:100%;max-height:100%;width:auto;border:0;border-radius:0;display:block}' +
      '.cmsLbl{display:block;font:700 12.5px Montserrat,system-ui,sans-serif;color:#6b6560;margin:0 2px 5px}' +
      '#cmsImgUrl{width:100%;padding:11px 13px;border:1px solid #d8ccb6;border-radius:9px;font-size:14px;font-family:inherit}#cmsImgUrl:focus{outline:none;border-color:#B60000}' +
      '.cmsNote{font-size:12.5px;color:#6b6560;word-break:break-all;margin:7px 2px 0;line-height:1.45}' +
      'body.cmsLive{padding-bottom:60px}';
    var s = ce("style", null); s.textContent = css; document.head.appendChild(s);
  }
})();
