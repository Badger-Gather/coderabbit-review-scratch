/* Badger Supports Style Guide — editing Worker (Cloudflare Workers, free tier).
   ===========================================================================
   Receives edits from the page and commits them to GitHub. The GitHub token
   lives here as a secret, never in the public website.

   Handles: verify (sign-in), save (text / picture addresses / added list items),
   restore (roll back to an earlier version), and a sign-in LOG.

   PICTURES ARE ADDRESSES, NOT FILES. Before 22 August 2026 this Worker accepted base64 and
   committed a file into images/ for every picture edit. It does not any more: a picture is
   changed by giving its address, which is the arrangement home.badgersupports.org already
   uses. The files already in images/ are untouched and are still what the page shows for any
   key with no override — they are the fallback, not the edit surface.

   SETUP — edit the constants below, then in the Cloudflare dashboard add two
   secrets (Settings → Variables and Secrets, or bind them from Secrets Store):
       EDIT_PASSWORD   the shared password editors type
       GH_TOKEN        a GitHub fine-grained token with Contents: Read and write
                       on BOTH repos below (the site repo AND the private log repo)
   =========================================================================== */

// --- Site repo (public, GitHub Pages) ---
const OWNER  = "nicholas-badgersupports";
const REPO   = "badgersupports-style-guide";
const BRANCH = "main";

// --- Sign-in log repo — KEEP THIS PRIVATE (it stores emails, IPs, locations) ---
// Create a PRIVATE repo (e.g. "style-guide-logs"), initialise it with a README,
// and add it to the token's repository access. Set LOG_REPO = "" to turn logging off.
const LOG_OWNER  = "nicholas-badgersupports";
const LOG_REPO   = "style-guide-logs";
const LOG_BRANCH = "main";
const LOG_PATH   = "signins.jsonl";

// Websites allowed to use this Worker:
const ALLOWED = [
  "https://style.badgersupports.org",
  "https://nicholas-badgersupports.github.io"
];

/* ---------- picture addresses: the intranet's rules, kept in step BY NAME ----------
   Same three names as cms.js in this repo, and as repo/assets/js/app.js and
   netlify/lib/store.mjs on home.badgersupports.org. Four copies, none able to import another,
   kept in step by name. This is the copy that ENFORCES: the page's checks run in the browser
   being defended and anyone can post here directly, so the host list is re-applied on arrival.
   Change one, grep the other three. */
const IMG_HOSTS = ["lh3.googleusercontent.com", "drive.google.com",
                   "badgersupports.org", "supportbadgers.org"];
const DRIVE_ID = /(?:\/file\/d\/|[?&]id=|googleusercontent\.com\/d\/)([-\w]{20,})/;

function imageHostOk(url) {
  let h;
  try { h = new URL(String(url)).hostname.toLowerCase(); } catch (e) { return false; }
  return IMG_HOSTS.some((allowed) => h === allowed || h.endsWith("." + allowed));
}

function normalizeImageUrl(url, width = 1200) {
  const u = String(url || "").trim();
  if (!/^https:\/\//i.test(u) || !imageHostOk(u)) return u;
  if (!/google(usercontent)?\.com/i.test(u)) return u;
  const m = u.match(DRIVE_ID);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}=w${width}` : u;
}

/* THE WIDTH THE PAGE CHOSE IS THE WIDTH THAT IS STORED. normalizeImageUrl matches its own
   output, so running it again over an address that is already canonical would rewrite =w400
   to =w1200 — the page would ask for a 110 px thumbnail and be handed 1200 px, silently, with
   nothing anywhere saying a value had been changed. So an address already in the canonical
   shape is left exactly as it arrived, and only a raw Drive link is converted. */
const CANONICAL = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}=w\d+$/;

function pictureAddress(v) {
  const raw = String((v && typeof v === "object" ? v.src : v) || "").trim();
  if (!raw) return { why: "no address was sent for it" };
  if (!/^https:\/\//i.test(raw)) return { why: "an address has to start with https://" };
  if (!imageHostOk(raw)) return { why: "that host is not one this site will load a picture from" };
  return { src: CANONICAL.test(raw) ? raw : normalizeImageUrl(raw) };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "POST only" }, 405, cors);

    let body;
    try { body = await request.json(); } catch (e) { return json({ error: "bad json" }, 400, cors); }

    const token = await readSecret(env.GH_TOKEN);
    const EDIT_PASSWORD = await readSecret(env.EDIT_PASSWORD);
    const ok = await safeEqual(String(body.password || ""), String(EDIT_PASSWORD || " "));

    const action = body.action || "save";
    const event = action === "verify" ? "signin" : action;   // signin | save | restore

    // Log EVERY attempt (including wrong-password ones). Email is recorded, not checked.
    // Best-effort: logging never blocks or breaks the sign-in.
    await logAttempt(request, { event: event, email: body.email || "", ok: ok }, token);

    if (!ok) return json({ error: "Wrong password." }, 401, cors);
    if (action === "verify") return json({ ok: true }, 200, cors);
    if (!token) return json({ error: "Server not configured (missing GH_TOKEN)." }, 500, cors);

    try {
      // ----- restore a previous version -----
      if (action === "restore") {
        const idx = body.index | 0;
        const h = await ghGetJson(OWNER, REPO, "history.json", BRANCH, token);
        const arr = (h && Array.isArray(h.data)) ? h.data : [];
        if (idx < 0 || idx >= arr.length) return json({ error: "That version is no longer available." }, 400, cors);
        const snap = arr[idx];
        const cur = await ghGetJson(OWNER, REPO, "content.json", BRANCH, token);
        if (cur && cur.data) await pushHistory(cur.data, token);   // make the restore itself undoable
        const restored = { text: snap.text || {}, images: snap.images || {}, adds: snap.adds || {} };
        await ghPutText(OWNER, REPO, "content.json", b64utf8(JSON.stringify(restored, null, 2)), "Editor: restore version", cur && cur.sha, BRANCH, token);
        return json({ ok: true, committed: ["content.json"] }, 200, cors);
      }

      // ----- normal save -----
      const committed = [];

      // 1) picture addresses → checked here, stored as { src }, no file written
      const imgOverrides = {};
      const imagesSaved = [];
      const imagesRejected = [];
      const images = body.images || {};
      for (const key of Object.keys(images)) {
        const got = pictureAddress(images[key]);
        if (got.why) { imagesRejected.push({ key: safeKey(key), why: got.why }); continue; }
        imgOverrides[key] = { src: got.src };
        imagesSaved.push(key);
      }

      // 2) load current content, snapshot it into history, then merge changes
      const cur = await ghGetJson(OWNER, REPO, "content.json", BRANCH, token);
      const data = (cur && cur.data) || { text: {}, images: {}, adds: {} };
      data.text = data.text || {}; data.images = data.images || {}; data.adds = data.adds || {};
      await pushHistory(data, token);   // snapshot the pre-change state (keeps last 5)

      const texts = body.texts || {};
      for (const k of Object.keys(texts)) data.text[k] = texts[k];
      for (const k of Object.keys(imgOverrides)) data.images[k] = imgOverrides[k];
      const adds = body.adds || {};
      for (const k of Object.keys(adds)) data.adds[k] = adds[k];   // full replace per list

      await ghPutText(OWNER, REPO, "content.json", b64utf8(JSON.stringify(data, null, 2)), "Editor: update content", cur && cur.sha, BRANCH, token);
      committed.push("content.json");
      /* imagesSaved is always present, even empty. The page reads its ABSENCE as "an older
         editor service is deployed" and says so rather than reporting a save that dropped
         every picture. */
      return json({ ok: true, committed: committed, imagesSaved: imagesSaved, imagesRejected: imagesRejected }, 200, cors);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500, cors);
    }
  }
};

/* ---------- history ---------- */
async function pushHistory(prevData, token) {
  try {
    const h = await ghGetJson(OWNER, REPO, "history.json", BRANCH, token);
    let arr = (h && Array.isArray(h.data)) ? h.data : [];
    arr.unshift({ at: new Date().toISOString(), text: prevData.text || {}, images: prevData.images || {}, adds: prevData.adds || {} });
    arr = arr.slice(0, 5);
    await ghPutText(OWNER, REPO, "history.json", b64utf8(JSON.stringify(arr, null, 2)), "Editor: snapshot history", h && h.sha, BRANCH, token);
  } catch (e) { /* history is best-effort; never block a save */ }
}

/* ---------- sign-in log (to the PRIVATE log repo) ---------- */
async function logAttempt(request, info, token) {
  if (!token || !LOG_REPO) return;
  try {
    const cf = request.cf || {};
    const entry = {
      at: new Date().toISOString(),
      event: info.event,
      email: String(info.email || "").slice(0, 200),
      ok: !!info.ok,
      ip: request.headers.get("CF-Connecting-IP") || "",
      ua: request.headers.get("User-Agent") || "",
      lang: request.headers.get("Accept-Language") || "",
      referer: request.headers.get("Referer") || "",
      country: cf.country || "", region: cf.region || "", city: cf.city || "",
      postalCode: cf.postalCode || "", timezone: cf.timezone || "",
      asn: cf.asn || "", isp: cf.asOrganization || "",
      latitude: cf.latitude || "", longitude: cf.longitude || ""
    };
    const cur = await ghGetText(LOG_OWNER, LOG_REPO, LOG_PATH, LOG_BRANCH, token);
    const content = (cur ? cur.text : "") + JSON.stringify(entry) + "\n";
    await ghPutText(LOG_OWNER, LOG_REPO, LOG_PATH, b64utf8(content), "sign-in: " + info.event + (info.ok ? " ok" : " FAIL"), cur && cur.sha, LOG_BRANCH, token);
  } catch (e) { /* never block sign-in on logging */ }
}

/* ---------- GitHub REST ---------- */
function ghReq(owner, repo, path, opts, token) {
  return fetch("https://api.github.com/repos/" + owner + "/" + repo + path, Object.assign({
    headers: {
      "Authorization": "Bearer " + token,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "bs-style-guide-editor"
    }
  }, opts || {}));
}
async function ghGetText(owner, repo, path, branch, token) {
  const r = await ghReq(owner, repo, "/contents/" + encodeURI(path) + "?ref=" + branch, {}, token);
  if (r.status !== 200) return null;
  const j = await r.json();
  return { sha: j.sha, text: b64decodeUtf8((j.content || "").replace(/\n/g, "")) };
}
async function ghGetJson(owner, repo, path, branch, token) {
  const t = await ghGetText(owner, repo, path, branch, token);
  if (!t) return null;
  try { return { sha: t.sha, data: JSON.parse(t.text) }; } catch (e) { return { sha: t.sha, data: null }; }
}
async function ghPutText(owner, repo, path, contentB64, message, sha, branch, token) {
  const b = { message: message, content: contentB64, branch: branch };
  if (sha) b.sha = sha;
  const r = await ghReq(owner, repo, "/contents/" + encodeURI(path), { method: "PUT", body: JSON.stringify(b) }, token);
  if (r.status !== 200 && r.status !== 201) { const t = await r.text(); throw new Error("GitHub " + r.status + " on " + path + ": " + t.slice(0, 140)); }
  return r.json();
}

/* ---------- utils ---------- */
function corsHeaders(origin) {
  const allow = ALLOWED.indexOf(origin) !== -1 ? origin : ALLOWED[0];
  return { "Access-Control-Allow-Origin": allow, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
}
function json(obj, status, cors) {
  return new Response(JSON.stringify(obj), { status: status, headers: Object.assign({ "Content-Type": "application/json" }, cors || {}) });
}
function safeKey(k) { return String(k).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60); }
async function readSecret(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;                    // per-Worker secret / plaintext var
  if (typeof v.get === "function") return await v.get();  // Cloudflare Secrets Store binding
  return String(v);
}
async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const ha = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(a)));
  const hb = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(b)));
  let d = 0; for (let i = 0; i < ha.length; i++) d |= ha[i] ^ hb[i];
  return d === 0;
}
function b64utf8(str) { return btoa(unescape(encodeURIComponent(str))); }
function b64decodeUtf8(b64) { return decodeURIComponent(escape(atob(b64))); }
