/* ANNOUNCEMENTS & NEWSLETTERS — the leaders mailing list, imported. 3 October 2026.
 *
 * Drives netlify/actions/newsletters.mjs over HTTP against ops/dev.mjs — the real router, the
 * real tiers, a throwaway database — the way the Apps Script feeder and a member drive it. What
 * it proves, and why each is here:
 *
 *   · the feeder's door is locked: a wrong key is told "Unknown action.", the same as no door;
 *   · one email is one row, however many times the feeder sends it;
 *   · only mail addressed to the list is accepted, and automatic notices are left out;
 *   · what is stored cannot act: no script, no handler, no javascript: address, and no picture
 *     that is not on Google Drive (a third-party picture is how a mailing list tracks opens);
 *   · a reply keeps only what its author wrote; a forward keeps what it carries;
 *   · a member reads the list without bodies and one entry with its body, and never a hidden one;
 *   · Hide, Edit and the pause switch belong to the tiers that hold them, and pausing loses
 *     nothing — an import while paused is refused, not dropped;
 *   · a director's correction survives the same message being imported again;
 *   · NL-1 — the staff list is captured the same way and stored under its own name, a message
 *     sent to both lists is a leaders entry, the pause stops the staff list too, and a staff
 *     entry is read by staff and by the tiers that administer the archive — and by nobody
 *     else, in the list or opened by its id;
 *   · BLK-ANN C4 — a posted announcement is corrected in place: its id, kind, poster and time
 *     stay, two directors changing different fields both land, the same field changed by both
 *     writes nothing, every refusal writes nothing, each landed edit is one edit-log row, and
 *     the Mock's twin answers each of those calls as the server does.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_newsletters.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every email here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "import fictional emails into the newsletter archive and pause the import");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;
const KEY = process.env.NEWSLETTER_INGEST_KEY || fx.NEWSLETTER_INGEST_KEY;
const LIST = "leaders-badgersupports@g-groups.wisc.edu";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`);
  ok ? pass++ : fail++; return ok;
};

let jar = "";
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar = `bsi_sess=${m[1]}`;
  const out = await res.json();
  if (action === "login" && out && out.ok) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}
const feed = (op, extra = {}) => api("ingestNewsletter", { key: KEY, op, ...extra });

const PIC = "https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345=w1200";
const NEWSLETTER = `<div dir="ltr"><div style="text-align:center"><img src="${PIC}" alt="banner" width="562"></div>
<div style="text-align:center"><span style="font-size:24px;color:#7a1f1f"><b>Fictional Weekly Newsletter</b></span></div><hr>
<div><b><span style="font-size:18px">ACTION ITEM: Fill out the demo report</span></b></div>
<div>Please fill out the <a href="https://www.example.org/report">Demo Report</a> by Friday, October 9th.</div><hr>
<div><b>SUPPORT NEEDED: Demo Fair - October 14th</b></div><div><img src="cid:ii_demo" alt="photo"></div>
<div>Shifts from 9:30 AM - 2:30 PM. <a href="https://www.example.org/signup">Sign up here!</a></div>
<script>window.bad=1</script><a href="javascript:alert(1)" onclick="bad()">x</a>
<img src="https://tracker.example.net/open.gif" width="1" height="1"></div>`;
const REPLY = `<div dir="ltr">Correction: the Demo Fair starts at 10:00 AM on October 14th.<br>
<div class="gmail_quote"><div class="gmail_attr">On Mon someone wrote:</div><blockquote class="gmail_quote">QUOTED ORIGINAL TEXT</blockquote></div></div>`;
const FORWARD = `<div>Sharing this opportunity.</div><div id="appendonsend"></div><hr><div id="divRplyFwdMsg"><b>From:</b> A Partner</div>
<div>FORWARDED BODY: applications are due October 22nd.</div>`;
const msg = (id, html, extra = {}) => ({ messageId: `<${id}@mail.example.invalid>`, subject: "Fictional Weekly Newsletter",
  from: `'Badger Supports' via Badger Supports Leaders <${LIST}>`, to: LIST, date: "Tue, 6 Oct 2026 10:00:00 -0500", html, ...extra });

console.log(`\nAnnouncements & Newsletters — the leaders mailing list — ${SITE}\n${"=".repeat(70)}`);

/* ---- the door ---- */
check("the feeder has a key on this rig", !!KEY, "NEWSLETTER_INGEST_KEY is unset and the fixture carries none");
const wrong = await api("ingestNewsletter", { key: "not-the-key", op: "check" });
check("a wrong key is told the action does not exist", wrong.ok === false && wrong.error === "Unknown action.", JSON.stringify(wrong));
const chk = await feed("check");
check("the right key checks in, and import is on", chk.ok === true && chk.paused === false, JSON.stringify(chk));

/* ---- one email, one row ---- */
const a = await feed("import", { message: msg("n1", NEWSLETTER) });
check("a newsletter imports", a.ok === true && /^nl-/.test(a.id || ""), JSON.stringify(a).slice(0, 200));
check("the Drive picture is kept and the two others are counted as not kept",
      a.pictures === 1 && a.droppedPictures === 2, `kept ${a.pictures}, not kept ${a.droppedPictures}`);
check("the summary names the items, in the email's own words",
      /ACTION ITEM: Fill out the demo report/.test(a.summary || "") && /SUPPORT NEEDED: Demo Fair/.test(a.summary || ""), a.summary);
const hl = JSON.stringify(a.highlights || []);
check("the highlights carry the deadline and the sign-up link",
      hl.includes("by Friday, October 9th") && hl.includes("https://www.example.org/signup"), hl.slice(0, 300));
check("the masthead is not an item", !hl.includes("Fictional Weekly Newsletter"), hl.slice(0, 200));
const again = await feed("import", { message: msg("n1", NEWSLETTER) });
check("the same Message-ID a second time is a duplicate, not a second row", again.ok && again.duplicate === true && again.id === a.id, JSON.stringify(again));
const has = await feed("has", { messageIds: ["<n1@mail.example.invalid>", "nope@x"] });
check("`has` names exactly the messages already imported", has.ok && has.have.length === 1 && has.have[0] === "n1@mail.example.invalid", JSON.stringify(has));

/* ---- what is accepted ---- */
const elsewhere = await feed("import", { message: msg("n2", NEWSLETTER, { to: "someone-else@example.invalid" }) });
check("mail addressed to neither list is refused", elsewhere.ok === false && /not addressed to either mailing list/.test(elsewhere.error || ""), JSON.stringify(elsewhere));
const invite = await feed("import", { message: msg("n3", "<p>This invitation is for the meeting.</p>", { hasCalendar: true }) });
check("a calendar invitation is left out", invite.ok === true && invite.skipped === "notice", JSON.stringify(invite));
const share = await feed("import", { message: msg("n4", "<p>shared a folder</p>", { from: `'Badger Supports (via Google Drive)' via Badger Supports Leaders <${LIST}>` }) });
check("a Drive \"shared with you\" notice is left out", share.ok === true && share.skipped === "notice", JSON.stringify(share));
const r = await feed("import", { message: msg("n5", REPLY, { subject: "Re: Fictional Weekly Newsletter", from: "Demo Author <demo.author@example.invalid>" }) });
check("a reply imports as a reply, with the quoted copy removed", r.ok && r.kind === "reply" && r.quotedRemoved === true, JSON.stringify(r).slice(0, 200));
const f = await feed("import", { message: msg("n6", FORWARD, { subject: "Fw: A Partner Opportunity" }) });
check("a forward keeps what it forwards", f.ok && f.kind === "forward" && (f.summary + JSON.stringify(f.highlights)).includes("October 22nd"), JSON.stringify(f).slice(0, 240));

/* ---- a member ---- */
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: "director@wisc.edu", password: fx.DEMO_PASSWORD,
                         name: "Demo Super", tier: "super", replace: true });
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: "reader@wisc.edu", password: "local-member-1",
                         name: "Demo Reader", tier: "member", replace: true });
jar = "";
check("a member can sign in", (await api("login", { username: "reader@wisc.edu", password: "local-member-1" })).ok === true);
/* CF-5, 21 November 2026 — both bootstrapped accounts carry must_change from their
   starting passwords, and the router gate holds every non-remedy action until each
   chooses its own. Each completes the remedy at its first sign-in (the director's
   follows hers below); changePassword is on the gate's allowlist. Later sign-ins
   use the chosen passwords. */
await api("changePassword", { current: "local-member-1", next: "local-member-1-chosen-1" });
const list = await api("newsletters");
check("a member reads the list: the three emails, none of the left-out notices", list.ok && list.newsletters.length === 3,
      JSON.stringify(list).slice(0, 200));
check("the list carries no message bodies", list.ok && list.newsletters.every((n) => !("html" in n)));
check("the list carries no author address", list.ok && !JSON.stringify(list).includes("@example.invalid"));
const one = await api("newsletter", { id: a.id });
const html = (one.newsletter && one.newsletter.html) || "";
check("a member opens one, with its body", one.ok && html.length > 100, JSON.stringify(one).slice(0, 160));
check("the stored body runs nothing: no script, no handler, no javascript: address",
      !/<script|onclick|javascript:/i.test(html), html.slice(0, 200));
check("the stored body loads no picture from outside Google Drive",
      !/tracker\.example|cid:/i.test(html) && html.includes(PIC));
check("links open in a new tab", /href="https:\/\/www\.example\.org\/report" target="_blank" rel="noopener noreferrer"/.test(html));
check("the email keeps its own colours and sizes", html.includes("color:#7a1f1f") && html.includes("font-size:24px"));
const rep = await api("newsletter", { id: r.id });
check("the reply's quoted copy is not stored", rep.ok && !rep.newsletter.html.includes("QUOTED ORIGINAL TEXT") && rep.newsletter.html.includes("Correction"));
check("a member may not hide an entry", (await api("adminHideNewsletter", { id: a.id })).ok === false);
check("a member may not edit an entry", (await api("adminEditNewsletter", { id: a.id, summary: "x" })).ok === false);
check("a member may not pause the import", (await api("adminSetNewsletterImport", { paused: true })).ok === false);

/* ---- a director ---- */
jar = "";
await api("login", { username: "director@wisc.edu", password: fx.DEMO_PASSWORD });
/* CF-5: the director completes the remedy at her first sign-in. */
await api("changePassword", { current: fx.DEMO_PASSWORD, next: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSetTier", { username: "reader@wisc.edu", tier: "director" });
jar = "";
check("the reader, promoted, signs in as a director", (await api("login", { username: "reader@wisc.edu", password: "local-member-1-chosen-1" })).ok === true);
const hide = await api("adminHideNewsletter", { id: a.id, hidden: true });
check("a director hides an entry", hide.ok === true && hide.hidden === true, JSON.stringify(hide));
const dl = await api("newsletters");
check("a director still sees it, marked hidden", dl.ok && dl.newsletters.some((n) => n.id === a.id && n.hidden === true));
const ed = await api("adminEditNewsletter", { id: f.id, summary: "Corrected <b>summary</b>",
  highlights: [{ head: "Deadline", lines: [{ text: "Apply by October 22nd", href: "javascript:alert(1)" }, { text: "Apply", href: "https://www.example.org/apply" }] }] });
check("a director corrects a summary — tags stripped, a javascript: link dropped",
      ed.ok && ed.newsletter.summary === "Corrected summary" && !JSON.stringify(ed.newsletter.highlights).includes("javascript:") &&
      JSON.stringify(ed.newsletter.highlights).includes("https://www.example.org/apply"), JSON.stringify(ed).slice(0, 300));
check("a director may not pause the import — it is a super admin's switch", (await api("adminSetNewsletterImport", { paused: true })).ok === false);
const st = await api("adminNewsletterImport");
check("the admin pane reads the feeder's state without the key", st.ok && st.keySet === true && st.count === 3 && st.hiddenCount === 1 &&
      !JSON.stringify(st).includes(KEY), JSON.stringify(st).slice(0, 200));

/* ---- the member again: hidden means hidden ---- */
jar = "";
await api("login", { username: "director@wisc.edu", password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSetTier", { username: "reader@wisc.edu", tier: "member" });
jar = "";
await api("login", { username: "reader@wisc.edu", password: "local-member-1-chosen-1" });
const ml = await api("newsletters");
check("a hidden entry is not in a member's list", ml.ok && !ml.newsletters.some((n) => n.id === a.id), JSON.stringify(ml).slice(0, 160));
const mo = await api("newsletter", { id: a.id });
check("a hidden entry cannot be opened by a member", mo.ok === false, JSON.stringify(mo).slice(0, 160));

/* ---- the pause, and a correction surviving a re-import ---- */
jar = "";
await api("login", { username: "director@wisc.edu", password: fx.DEMO_PASSWORD + "-chosen-1" });
const pz = await api("adminSetNewsletterImport", { paused: true });
check("a super admin pauses the import", pz.ok && pz.settings.paused === true, JSON.stringify(pz));
const during = await feed("import", { message: msg("n7", NEWSLETTER) });
check("an import while paused is refused and says so", during.ok === false && during.paused === true, JSON.stringify(during));
check("…and the check-in reports the pause", (await feed("check")).paused === true);
await api("adminSetNewsletterImport", { paused: false });
const after = await feed("import", { message: msg("n7", NEWSLETTER) });
check("after resuming, the same message imports", after.ok === true && after.duplicate === false, JSON.stringify(after).slice(0, 160));
const re = await feed("import", { replace: true, message: msg("n6", FORWARD, { subject: "Fw: A Partner Opportunity" }) });
check("a re-import of a corrected entry keeps the director's correction", re.ok && re.summary === "Corrected summary", JSON.stringify(re).slice(0, 200));
await feed("report", { error: "a fictional failure for the admin pane" });
const st2 = await api("adminNewsletterImport");
check("a reported failure reaches the admin pane", st2.ok && /fictional failure/.test(st2.settings.lastError) && !!st2.settings.lastErrorAt);
/* NL3OCT-1 — an import after a failure makes the failure history; a failure after the last import is shown */
const later = await feed("import", { message: msg("n8", NEWSLETTER) });
const st3 = await api("adminNewsletterImport");
check("NL3OCT-1: an import that succeeds after the failure takes it off the pane", later.ok === true && st3.settings.lastError === "" && st3.settings.lastErrorAt === "", JSON.stringify(st3.settings));
await feed("report", { error: "a second fictional failure" });
const st4 = await api("adminNewsletterImport");
check("NL3OCT-1: a failure newer than the last import is shown", /second fictional failure/.test(st4.settings.lastError) && !!st4.settings.lastErrorAt, JSON.stringify(st4.settings));

/* ---- NL-1: the staff list — captured the same way, read by staff only ----
   The jar holds the super admin's session here. The reader is the suite's one member
   account: first with no classification, then with memberType set to Staff by the person
   editor, then cleared again, so who may read a staff entry is proven on the one account
   both ways. */
const STAFF_LIST = "staff-badgersupports@g-groups.wisc.edu";
const smsg = (id, html, extra = {}) => ({ messageId: `<${id}@mail.example.invalid>`, subject: "Fictional Staff Newsletter",
  from: `'Badger Supports' via Badger Supports Staff <${STAFF_LIST}>`, to: STAFF_LIST, date: "Wed, 7 Oct 2026 09:00:00 -0500", html, ...extra });
check("NL-1: the check-in names both lists the archive reads",
      Array.isArray(chk.lists) && chk.lists.includes(LIST) && chk.lists.includes(STAFF_LIST), JSON.stringify(chk));
const s1 = await feed("import", { message: smsg("s1", NEWSLETTER) });
check("NL-1: a staff-list message imports, stored under the staff list's name",
      s1.ok === true && s1.list === STAFF_LIST, JSON.stringify(s1).slice(0, 200));
const s1again = await feed("import", { message: smsg("s1", NEWSLETTER) });
check("NL-1: …and a second sending is a duplicate carrying the same name",
      s1again.ok && s1again.duplicate === true && s1again.list === STAFF_LIST, JSON.stringify(s1again));
const both = await feed("import", { message: msg("n9", NEWSLETTER, { to: `${LIST}, ${STAFF_LIST}` }) });
check("NL-1: a message sent to both lists is a leaders entry — its sender chose that audience too",
      both.ok === true && both.list === LIST, JSON.stringify(both).slice(0, 200));
const pane1 = await api("adminNewsletterImport");
check("NL-1: the admin pane counts the two lists apart",
      pane1.ok && pane1.staffCount === 1 && pane1.leadersCount === 6 && pane1.count === 7, JSON.stringify(pane1).slice(0, 200));
const superList = await api("newsletters");
check("NL-1: a director's list carries the staff entry, named as the staff list's",
      superList.ok && superList.newsletters.some((n) => n.id === s1.id && n.list === STAFF_LIST));

/* the member, unclassified: the staff entry is not there, in the list or by its id */
jar = "";
await api("login", { username: "reader@wisc.edu", password: "local-member-1-chosen-1" });
const memList = await api("newsletters");
check("NL-1: a member's list has no staff entry — and does have the message sent to both lists",
      memList.ok && !memList.newsletters.some((n) => n.id === s1.id) && memList.newsletters.some((n) => n.id === both.id),
      JSON.stringify(memList).slice(0, 200));
const memOne = await api("newsletter", { id: s1.id });
check("NL-1: …and the staff entry cannot be opened by its id either",
      memOne.ok === false && /not available/.test(memOne.error || ""), JSON.stringify(memOne).slice(0, 160));

/* the same member, classified Staff: the entry is theirs to read */
jar = "";
await api("login", { username: "director@wisc.edu", password: fx.DEMO_PASSWORD + "-chosen-1" });
const classified = await api("adminSavePerson", { username: "reader@wisc.edu", fields: { memberType: "Staff" } });
check("NL-1: the reader is classified Staff", classified.ok === true, JSON.stringify(classified).slice(0, 200));
jar = "";
await api("login", { username: "reader@wisc.edu", password: "local-member-1-chosen-1" });
const staffList = await api("newsletters");
check("NL-1: a staff member's list carries the staff entry",
      staffList.ok && staffList.newsletters.some((n) => n.id === s1.id && n.list === STAFF_LIST), JSON.stringify(staffList).slice(0, 200));
const staffOne = await api("newsletter", { id: s1.id });
check("NL-1: …and a staff member opens it, with its body",
      staffOne.ok === true && ((staffOne.newsletter || {}).html || "").length > 100, JSON.stringify(staffOne).slice(0, 160));
jar = "";
await api("login", { username: "director@wisc.edu", password: fx.DEMO_PASSWORD + "-chosen-1" });
await api("adminSavePerson", { username: "reader@wisc.edu", fields: { memberType: "" } });

/* the one pause stops the staff list too */
await api("adminSetNewsletterImport", { paused: true });
const sDuring = await feed("import", { message: smsg("s2", NEWSLETTER) });
check("NL-1: an import of staff mail while paused is refused and says so",
      sDuring.ok === false && sDuring.paused === true, JSON.stringify(sDuring));
await api("adminSetNewsletterImport", { paused: false });
const sAfter = await feed("import", { message: smsg("s2", NEWSLETTER) });
check("NL-1: after resuming, the same staff message imports",
      sAfter.ok === true && sAfter.duplicate === false && sAfter.list === STAFF_LIST, JSON.stringify(sAfter).slice(0, 160));

/* ---- BLK-ANN C4: an announcement corrected after it is posted ----
   adminEditAnnouncement takes { id, fields }, each changed field { value, base } with base the
   digest of the value it was edited from, and merges by netlify/lib/merge.mjs — the rule the
   resource pencil uses. Two directors are two sessions here, the super admin and the reader
   promoted, so "who edited" is a real second account and not the same cookie twice. Then every
   director call is replayed against the Mock's twin, cut out of app.js, and each reply must match. */
const { digest } = await import("../netlify/lib/merge.mjs");
const baseOf = (row, f) => (Object.prototype.hasOwnProperty.call(row || {}, f) ? digest(row[f]) : null);
const isNow = (t) => typeof t === "string" && Math.abs(Date.parse(t) - Date.now()) < 600000;
const J = { super: "", other: "", member: "" };
const as = async (who, action, payload) => { jar = J[who]; const out = await api(action, payload); J[who] = jar; return out; };
const UA = "director@wisc.edu", UB = "reader@wisc.edu";
const STEPS = [];
async function step(id, who, payload) {
  const reply = await as(who, "adminEditAnnouncement", payload);
  STEPS.push({ id, u: who === "super" ? UA : UB, payload: JSON.parse(JSON.stringify(payload)), reply });
  return reply;
}
const rowOf = (r, aid) => ((r && r.announcements) || []).find((x) => x && x.id === aid) || null;

jar = "";
await api("login", { username: UA, password: fx.DEMO_PASSWORD + "-chosen-1" }); J.super = jar;
const C4T = "C4 fictional notice " + Date.now();
const posted = await as("super", "adminPostAnnouncement", { type: "popup", title: C4T, html: "<p>Fictional text, first draft.</p>", img: "" });
const A0 = (posted.announcements || []).find((x) => x && x.title === C4T) || null;
check("C4: a director posts a pop-up to correct", posted.ok === true && !!A0, JSON.stringify(posted).slice(0, 200));
const AID = A0 ? A0.id : "missing";
const at0 = (posted.announcements || []).findIndex((x) => x && x.id === AID);

/* a member first, before the reader is promoted */
jar = "";
await api("login", { username: UB, password: "local-member-1-chosen-1" }); J.member = jar;
const mem = await as("member", "adminEditAnnouncement", { id: AID, fields: { title: { value: "a member's title", base: baseOf(A0, "title") } } });
check("C4: a member may not edit an announcement", mem.ok === false, JSON.stringify(mem).slice(0, 160));
check("C4: …and the row is as posted", JSON.stringify(rowOf(await as("member", "announcements", {}), AID)) === JSON.stringify(A0));

await as("super", "adminSetTier", { username: UB, tier: "director" });
jar = "";
check("C4: the reader, promoted, signs in as the second director",
      (await api("login", { username: UB, password: "local-member-1-chosen-1" })).ok === true); J.other = jar;

/* 1 · the title, in place */
const T1 = C4T + ", corrected";
const r1 = await step("1 the title", "super", { id: AID, fields: { title: { value: T1, base: baseOf(A0, "title") } } });
const A1 = r1.announcement || {};
check("C4: the title is corrected and the text is untouched", r1.ok === true && A1.title === T1 && A1.html === A0.html, JSON.stringify(r1).slice(0, 200));
check("C4: where it appears, who posted it and when stay as posted",
      A1.id === AID && A1.type === "popup" && A1.by === A0.by && A1.ts === A0.ts, JSON.stringify({ id: A1.id, type: A1.type, by: A1.by, ts: A1.ts }));
check("C4: the server stamps who edited it and when", A1.editedBy === UA && isNow(A1.editedAt), JSON.stringify({ editedBy: A1.editedBy, editedAt: A1.editedAt }));
check("C4: it is still one row, in the place it was posted",
      (r1.announcements || []).filter((x) => x && x.id === AID).length === 1 && (r1.announcements || []).findIndex((x) => x && x.id === AID) === at0);

/* 2 · two directors, two fields, both from the copy they opened */
const H2 = "<p>Fictional text, corrected by the first director.</p>";
const IMG_IN = "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view?usp=sharing";
const IMG_OUT = "https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345=w1200";
const r2a = await step("2a first director, the text", "super", { id: AID, fields: { html: { value: H2, base: baseOf(A1, "html") } } });
const r2b = await step("2b second director, the picture", "other", { id: AID, fields: { img: { value: IMG_IN, base: baseOf(A1, "img") } } });
const A2 = r2b.announcement || {};
check("C4: two directors changing different fields both land", r2a.ok === true && r2b.ok === true && A2.html === H2 && A2.img === IMG_OUT && A2.title === T1,
      JSON.stringify({ a: r2a.error, b: r2b.error, html: A2.html, img: A2.img }).slice(0, 240));
check("C4: the picture link is stored as the address that works", A2.img === IMG_OUT, A2.img);
check("C4: the second save names the second director", A2.editedBy === UB, A2.editedBy);

/* 3 · the same field, both from the same copy */
const T3A = C4T + ", the first director's wording";
const T3B = C4T + ", the second director's wording";
const r3a = await step("3a first to the title", "super", { id: AID, fields: { title: { value: T3A, base: baseOf(A2, "title") } } });
const r3b = await step("3 the clash", "other", { id: AID, fields: { title: { value: T3B, base: baseOf(A2, "title") } } });
check("C4: the same field changed by both is refused", r3a.ok === true && r3b.ok === false && !!r3b.conflicts && r3b.conflicts.title === T3A,
      JSON.stringify(r3b).slice(0, 240));
check("C4: the refusal hands back the row as it stands", !!r3b.current && r3b.current.title === T3A && r3b.current.editedBy === UA);
const after3 = rowOf(await as("super", "announcements", {}), AID) || {};
check("C4: …and wrote nothing", after3.title === T3A && after3.editedBy === UA && after3.html === H2, JSON.stringify(after3).slice(0, 200));

/* 4 · refusals, each of which writes nothing */
const before4 = JSON.stringify(after3);
const r4a = await step("4a a gone announcement", "super", { id: "no-such-announcement", fields: { title: { value: "x", base: null } } });
check("C4: an announcement that is gone is refused", r4a.ok === false && /already gone/.test(r4a.error || ""), JSON.stringify(r4a));
const r4b = await step("4b where it appears is not editable", "super", { id: AID, fields: { type: { value: "banner", base: baseOf(after3, "type") } } });
check("C4: where it appears cannot be changed by an edit", r4b.ok === false && /type is not a field/.test(r4b.error || ""), JSON.stringify(r4b));
const r4c = await step("4c a bare value", "super", { id: AID, fields: { title: "a value with no base" } });
check("C4: a value sent without the copy it was edited from is refused", r4c.ok === false && /title is not a field/.test(r4c.error || ""), JSON.stringify(r4c));
const r4d = await step("4d nothing", "super", { id: AID, fields: {} });
check("C4: an edit that changes nothing says so", r4d.ok === false && r4d.error === "Nothing to save.", JSON.stringify(r4d));
const r4e = await step("4e a picture from elsewhere", "super", { id: AID, fields: { img: { value: "https://tracker.example.net/open.gif", base: baseOf(after3, "img") } } });
check("C4: a picture that is not on Google Drive is refused", r4e.ok === false && /not a Google Drive picture link/.test(r4e.error || ""), JSON.stringify(r4e));
const r4f = await step("4f emptied", "super", { id: AID, fields: { title: { value: "", base: baseOf(after3, "title") }, html: { value: "<p> </p>", base: baseOf(after3, "html") } } });
check("C4: emptying both the title and the text is refused", r4f.ok === false && r4f.error === "Add a title or some text first.", JSON.stringify(r4f));
check("C4: none of the six wrote anything", JSON.stringify(rowOf(await as("super", "announcements", {}), AID)) === before4);

/* 5 · what is stored cannot act, and the title keeps its cap */
const r5 = await step("5 cleaned and capped", "super", { id: AID, fields: {
  title: { value: "<b>" + "T".repeat(200) + "</b>", base: baseOf(after3, "title") },
  html: { value: '<p onclick="bad()">Fixed.</p><script>window.bad=1</script><a href="javascript:alert(1)">x</a>', base: baseOf(after3, "html") } } });
const A5 = r5.announcement || {};
check("C4: an edit stores no script, handler or javascript: link", r5.ok === true && !/<script|onclick|javascript:/i.test(A5.html || "") && /Fixed\./.test(A5.html || ""),
      JSON.stringify(r5).slice(0, 240));
check("C4: an edited title is plain text, at most 120 characters", A5.title === "T".repeat(120), String(A5.title).slice(0, 40) + "… " + String(A5.title).length);

/* 6 · the edit log */
const LANDED = STEPS.filter((x) => x.reply && x.reply.ok === true);
const log6 = await as("super", "adminEdits", { what: "adminEditAnnouncement" });
const rows6 = (log6.edits || []).filter((e) => e.target === AID);
check("C4: each edit that landed is one row in the edit log, and a refused one is none",
      log6.ok === true && rows6.length === LANDED.length, `${rows6.length} rows for ${LANDED.length} edits`);
const e6 = rows6[0] || {};
check("C4: the newest row is labelled, names who, and keeps the row before and after",
      e6.label === "Announcement edited" && e6.actor === UA && !!e6.prev && !!e6.next && e6.prev.title === T3A && e6.next.title === "T".repeat(120),
      JSON.stringify({ label: e6.label, actor: e6.actor }));

/* 7 · a member sees the correction, and the reader goes back to a member */
await as("super", "adminSetTier", { username: UB, tier: "member" });
jar = "";
await api("login", { username: UB, password: "local-member-1-chosen-1" }); J.member = jar;
const seen = rowOf(await as("member", "announcements", {}), AID) || {};
check("C4: a member reads the corrected announcement under the same id", seen.title === "T".repeat(120) && seen.ts === A0.ts, JSON.stringify(seen).slice(0, 160));

/* ---- the same calls against the Mock's twin ---- */
const acorn = await import("acorn"), walk = await import("acorn-walk");
const appSrc = fs.readFileSync(path.join(HERE, "..", "repo/assets/js/app.js"), "utf8");
const NEEDS = ["plainOnly", "reqPlainCap", "STORED_ALLOWED", "STORED_KILL", "storedHref", "storedClass", "SANITIZE_ALLOWED_CLASSES",
               "storedHTML", "IMG_HOSTS", "DRIVE_ID", "imageHostOk", "normalizeImageUrl", "DRIVE_IMG", "checkAnnouncementImage",
               "PROTOTYPE_KEYS", "isSafeKey", "unsafeKeyMessage", "firstUnsafeKey", "ovText", "fmt",
               "ovStableStringify", "ovDigest", "ovIsChangeEntry", "ovMergeBucket"];
const found = new Map();
let twinSrc = null, twins = 0;
walk.full(acorn.parse(appSrc, { ecmaVersion: 2022, locations: true }), (n) => {
  if (n.type === "FunctionDeclaration" && n.loc.start.column === 2 && NEEDS.includes(n.id.name)) {
    found.set(n.id.name, (found.get(n.id.name) || []).concat([n]));
  }
  if (n.type === "VariableDeclaration" && n.loc.start.column === 2) {
    for (const d of n.declarations) {
      if (d.id.type === "Identifier" && NEEDS.includes(d.id.name)) found.set(d.id.name, (found.get(d.id.name) || []).concat([n]));
    }
  }
  if (n.type === "IfStatement" && appSrc.slice(n.test.start, n.test.end) === 'action === "adminEditAnnouncement"') {
    twinSrc = appSrc.slice(n.start, n.end); twins++;
  }
});
const unfound = NEEDS.filter((k) => (found.get(k) || []).length !== 1);
check("C4: the Mock's twin and each helper it reads are found once", twins === 1 && !unfound.length,
      `twin ${twins}, not found once: ${unfound.join(", ")}`);
if (twins === 1 && !unfound.length && A0) {
  const helpers = [...new Set(NEEDS.map((k) => found.get(k)[0]))].sort((x, y) => x.start - y.start)
    .map((n) => appSrc.slice(n.start, n.end)).join("\n");
  const build = (block) => new Function("put", "done",
    helpers + "\nreturn function (action, p, s, u) {\n" + block + "\nreturn undefined; };")(() => {}, (o) => o);
  const replay = (twin) => {
    const s = { announcements: [JSON.parse(JSON.stringify(A0))] };
    return STEPS.map((x) => {
      try {
        const r = twin("adminEditAnnouncement", JSON.parse(JSON.stringify(x.payload)), s, x.u);
        return r === undefined ? { "(no reply)": true } : JSON.parse(JSON.stringify(r));
      } catch (e) { return { "(threw)": String((e && e.message) || e) }; }
    });
  };
  /* Not compared: the log entry, which neither half sends, and the whole list, which on the rig
     holds other suites' rows — only this announcement's row in it. A time within ten minutes is "now". */
  const normal = (v, top = true) => {
    if (Array.isArray(v)) return v.map((x) => normal(x, false));
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v).sort()) {
        if (top && (k === "_log" || k === "version" || k === "pruned")) continue;
        o[k] = top && k === "announcements" ? normal(v[k].filter((x) => x && x.id === AID), false) : normal(v[k], false);
      }
      return o;
    }
    if (typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(v) && isNow(v)) return "<now>";
    return v;
  };
  function firstGap(a, b, p = "") {
    if (JSON.stringify(a) === JSON.stringify(b)) return null;
    if (a && b && typeof a === "object" && typeof b === "object") {
      const keys = [...new Set(Object.keys(a).concat(Object.keys(b)))];
      for (const k of keys) { const g = firstGap(a[k], b[k], p + "." + k); if (g) return g; }
    }
    return `${p || "(the reply)"}: server ${String(JSON.stringify(a)).slice(0, 160)} · Mock ${String(JSON.stringify(b)).slice(0, 160)}`;
  }
  const gaps = (mock) => STEPS.map((x, i) => firstGap(normal(x.reply), normal(mock[i])));
  const real = gaps(replay(build(twinSrc)));
  STEPS.forEach((x, i) => check(`C4: the Mock answers as the server does: ${x.id}`, !real[i], real[i] || ""));
  /* CALIBRATION, Mock: the twin with its conflict test switched off. */
  const OFF = "if (Object.keys(eaMg.conflicts).length)";
  const offs = twinSrc.split(OFF).length - 1;
  const broken = offs === 1 ? gaps(replay(build(twinSrc.replace(OFF, "if (false)")))) : [];
  const firstBad = broken.findIndex((g) => !!g);
  check("C4 calibration: a Mock that never refuses a clash first disagrees on the clash",
        offs === 1 && firstBad >= 0 && STEPS[firstBad].id === "3 the clash",
        offs === 1 ? `first gap at ${firstBad < 0 ? "none" : STEPS[firstBad].id}` : `${offs} conflict tests found`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
