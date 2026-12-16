/**
 * Badger Supports — the leaders and staff mailing lists, copied onto the intranet.
 * tools/apps-script/newsletter-import.gs · 3 October 2026
 *
 * >>> SCRIPT VERSION 5 <<< — THE WEEKLY RUN (8 December 2026, his ruling: the feeder runs
 * weekly, timed by when the newsletters actually arrive). A 90-day audit of this mailbox
 * (10 September – 30 November 2026; 31 messages to the two lists) found the mail lands on
 * weekdays late morning: Wednesday 11, Monday 9, and 17 of the 31 in the 10:00–11:59 hours,
 * none at weekends. The one weekly run is therefore Thursdays at about noon, Madison time —
 * just after that Monday-to-Wednesday window closes — and the look-back widens from 7 to 9
 * days so a message that lands just after a run is still inside the next run's window.
 * Version 4 (also 8 December 2026, his idle-site rule: "If nobody is using the site, then
 * nothing should be firing") added the local gate: a run reads the mailbox first and settles
 * locally every message it already knows — imported, already on the site, set aside, or an
 * automatic notice it can tell from here — and calls the intranet ONLY when a message it has
 * never settled is waiting. An idle run makes no call at all, so the site's database is never
 * woken to be told nothing happened. Version 3 also copies the staff list (NL-1, 21 November
 * 2026). Version 2 checked who a message was sent to before copying any picture.
 *
 * WHAT THIS DOES. Once a week, on Thursdays at about noon Madison time, it looks in this mailbox for mail sent to the leaders list
 * or the staff list, copies each new message's pictures into Google Drive (Intranet Images ›
 * Announcements & Newsletters), points the message at those copies, and posts it to
 * home.badgersupports.org, where it appears on Announcements & Newsletters with a summary, a
 * highlights pop-up and a full page. The intranet decides what is new, what is a duplicate,
 * and what to leave out — and it shows staff-list mail to staff only, from the delivery
 * headers this script already sends; nothing here tags a message itself.
 *
 * WHERE IT RUNS. In directors@badgersupports.org — the shared account, so it keeps running when
 * any one person leaves. That account must be a MEMBER of both lists, or it only sees the
 * mail it sent itself.
 *
 * WHAT IT NEVER DOES. It never sends, deletes, archives, labels, or marks mail read. It reads.
 * The one email it can send goes to this account itself, once, when a message has failed five
 * times in a row.
 *
 * SETUP, ONCE (also in docs/BUILD-AND-DEPLOY.md §7):
 *   1. In directors@badgersupports.org, open script.google.com › New project, name it
 *      "Intranet Newsletter Import", paste this file over Code.gs, save.
 *   2. The key: either paste it between the quotes of NL_KEY below, or add a Script Property
 *      INGEST_KEY (Project Settings › Script Properties). Same value as the Netlify environment
 *      variable NEWSLETTER_INGEST_KEY. The Script Property wins when both are set.
 *   3. Run `startHere` and approve the permissions it asks for. It checks the setup and imports
 *      the newest message only. Check that one on the site.
 *   4. Run `finishSetup`. It imports every older message and turns on the weekly schedule.
 *
 * TO PAUSE: Admin › Announcements & Newsletters › Pause Import on the site (a super admin), or
 * run `pauseNewsletterImport` here. Either one stops imports; nothing is lost, and the next run
 * after resuming picks up every message that arrived meanwhile.
 * TO STOP FOR GOOD: run `removeNewsletterTrigger`.
 */

var NL = {
  LIST: 'leaders-badgersupports@g-groups.wisc.edu',
  STAFF_LIST: 'staff-badgersupports@g-groups.wisc.edu',
  API: 'https://home.badgersupports.org/api',
  IMAGES_FOLDER_ID: '1N44r2tg4Yt7yvGtdg5-j9H48DdaLBD_9',   // Drive › EXEC: Intranet › Intranet Images
  SUBFOLDER: 'Announcements & Newsletters',
  WIDTH: 1200,          // pictures are linked at 1200 px wide — twice a 600 px email column
  RECENT_DAYS: 9,       // a weekly run looks back this far — the week plus two days, so a message that lands just after a run (or is indexed late) is still inside the next run's window; the intranet skips what it already has
  MAX_TRIES: 5,         // a message that fails this many runs in a row is reported and set aside
  TIME_BUDGET_MS: 4.5 * 60 * 1000,   // Apps Script stops a run at 6 minutes
  PAYLOAD_MAX: 950000   // the intranet refuses a request over 1 MB
};
/* The key, if it is not in Script Properties. Never commit a value here. */
var NL_KEY = '';
/* The lists this script copies, leaders first. One copy of the pair; query_ and forTheList_
   both read it, and the intranet's own pair (NEWSLETTER_LISTS in
   netlify/actions/newsletters.mjs) is the authority the two must agree with. */
var NL_LISTS = [NL.LIST, NL.STAFF_LIST];
var DRIVE_PICTURE = /^https:\/\/lh3\.googleusercontent\.com\/d\/[-\w]{20,}(=[-\w]*)?$/;

/* ------------------------------------------------------------------ the entry points */

/* Step 1 of 2: check everything, then import the newest message only. */
var NL_VERSION = 6;

function startHere() {
  Logger.log('Script version ' + NL_VERSION + '.');
  setupNewsletterImport();
  importNewestForTest();
}

/* Step 2 of 2, after the first import looked right: everything older, then the schedule. */
function finishSetup() {
  installNewsletterTrigger();
  backfillNewsletters();
}

function setupNewsletterImport() {
  var key = key_();
  if (!key) throw new Error('The key is missing. Paste it between the quotes of NL_KEY at the top of this file, or add the Script Property INGEST_KEY.');
  var folder = imagesFolder_();
  Logger.log('Pictures go to: ' + folder.getName() + ' — ' + folder.getUrl());
  var check = post_({ op: 'check' });
  if (!check.ok) throw new Error('The intranet refused the key: ' + (check.error || 'no reason given') + '. Check INGEST_KEY matches NEWSLETTER_INGEST_KEY in Netlify, and that the site was deployed after the variable was set.');
  Logger.log('The intranet answered. Import is ' + (check.paused ? 'PAUSED on the site.' : 'on.'));
  NL_LISTS.forEach(function (list) {
    var threads = GmailApp.search(query_(0, list), 0, 5);
    Logger.log('This mailbox can see ' + threads.length + (threads.length === 5 ? '+' : '') + ' conversation(s) sent to ' + list + '.');
  });
  if (Session.getEffectiveUser().getEmail() !== 'directors@badgersupports.org') {
    Logger.log('NOTE: this is running as ' + Session.getEffectiveUser().getEmail() + ', not directors@badgersupports.org.');
  }
}

/* The verification step: imports only the newest message, so it can be checked on the site
   before anything else is imported. Safe to run again — the intranet skips what it has. */
function importNewestForTest() {
  var r = run_({ limit: 1, sinceDays: 0, verbose: true });
  Logger.log(JSON.stringify(r, null, 2));
}

/* Every message the mailbox holds. If there are more than one run can finish, it schedules
   itself again a minute later until none are left. */
function backfillNewsletters() {
  var r = run_({ sinceDays: 0, verbose: true });
  Logger.log(JSON.stringify(r, null, 2));
  clearOneOffs_('backfillNewsletters');
  if (r.remaining > 0 && !r.paused) {
    ScriptApp.newTrigger('backfillNewsletters').timeBased().after(60 * 1000).create();
    Logger.log(r.remaining + ' message(s) left — continuing in a minute.');
  }
}

/* What the weekly trigger calls. */
function importNewsletters() {
  run_({ sinceDays: NL.RECENT_DAYS, verbose: false });
}

function installNewsletterTrigger() {
  removeNewsletterTrigger();
  ScriptApp.newTrigger('importNewsletters').timeBased().everyWeeks(1)
    .onWeekDay(ScriptApp.WeekDay.THURSDAY).atHour(12).nearMinute(0).create();
  Logger.log('Installed: importNewsletters runs weekly, Thursdays at about 12:00 in the project timezone.');
}
function removeNewsletterTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'importNewsletters') ScriptApp.deleteTrigger(t);
  });
  Logger.log('No import trigger is installed now.');
}
function pauseNewsletterImport() { props_().setProperty('PAUSED', 'true'); Logger.log('Paused here. The site is unaffected; nothing is imported until resumeNewsletterImport runs.'); }
function resumeNewsletterImport() { props_().deleteProperty('PAUSED'); Logger.log('Resumed.'); }

/* ------------------------------------------------------------------ one run */

function run_(opt) {
  var out = { imported: 0, duplicates: 0, skippedNotices: 0, failed: 0, remaining: 0, paused: false, messages: [] };
  if (props_().getProperty('PAUSED') === 'true') { out.paused = true; return out; }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { out.note = 'another run is still going'; return out; }
  var started = Date.now();
  try {
    /* Every message, oldest first, addressed to the list and not a draft. */
    var found = [];
    var start = 0;
    for (;;) {
      var page = GmailApp.search(query_(opt.sinceDays), start, 100);
      page.forEach(function (th) {
        th.getMessages().forEach(function (m) {
          if (m.isDraft() || m.isInTrash()) return;
          /* Gmail's search matches more than the headers — a forward that QUOTES a newsletter
             came back for the list's address on 3 Oct 2026 and was refused by the site. Checked
             here first, so no picture is copied for a message the intranet will not take. */
          if (!forTheList_(m)) return;
          var id = cleanId_(m.getHeader('Message-ID'));
          if (id) found.push({ m: m, id: id });
        });
      });
      if (page.length < 100) break;
      start += 100;
    }
    found.sort(function (a, b) { return a.m.getDate() - b.m.getDate(); });
    if (opt.limit === 1) found = found.slice(-1);

    /* THE LOCAL GATE (version 4): what this script has already settled is settled here, from
       its own Script Properties — a message imported on an earlier run, one the intranet
       already had, one set aside after five failures, and an automatic notice or calendar
       invitation this script can tell from the message itself (the same two rules importOne_
       applies, read locally). Only a message none of that covers is work, and only then does
       this run call the intranet at all: an idle run — a weekly run that finds nothing new —
       ends here without a call, and the site's database stays asleep. The intranet is still
       asked about every candidate (the `has` call below), so a settled note that was lost
       (Script Properties cleared, the project recopied) costs one run's calls and no more:
       the intranet's answers settle the whole window again. */
    pruneSeen_();
    var candidates = [];
    found.forEach(function (x) {
      if (gaveUp_(x.id) || seen_(x.id)) return;
      if (isNotice_(x.m) || hasCalendar_(x.m)) { markSeen_(x.id); return; }
      candidates.push(x);
    });
    if (!candidates.length) {
      out.duplicates = found.length;
      out.note = 'nothing new in the mailbox — the intranet was not called';
      return out;
    }

    var check = post_({ op: 'check' });
    if (!check.ok) { out.error = check.error; return out; }
    if (check.paused) { out.paused = true; return out; }

    /* Ask the intranet which of the candidates it already has, 100 at a time, so no picture
       is copied twice. */
    var have = {};
    for (var i = 0; i < candidates.length; i += 100) {
      var r = post_({ op: 'has', messageIds: candidates.slice(i, i + 100).map(function (x) { return x.id; }) });
      if (!r.ok) throw new Error('has: ' + r.error);
      r.have.forEach(function (h) { have[h] = true; markSeen_(h); });
    }
    var todo = candidates.filter(function (x) { return !have[x.id]; });
    out.duplicates = found.length - todo.length;

    for (var k = 0; k < todo.length; k++) {
      if (Date.now() - started > NL.TIME_BUDGET_MS) { out.remaining = todo.length - k; break; }
      var x = todo[k];
      try {
        var res = importOne_(x.m, x.id);
        if (res.paused) { out.paused = true; out.remaining = todo.length - k; break; }
        if (!res.ok) throw new Error(res.error || 'the intranet refused it');
        markSeen_(x.id);
        props_().deleteProperty('tries:' + x.id);
        if (res.skipped) out.skippedNotices++;
        else if (res.duplicate) out.duplicates++;
        else out.imported++;
        if (opt.verbose) out.messages.push({ subject: x.m.getSubject(), result: res.skipped ? 'left out (automatic notice)' : res.duplicate ? 'already there' : 'imported',
          id: res.id || '', pictures: res.pictures, picturesNotKept: res.droppedPictures, notes: res.notes || [] });
      } catch (e) {
        out.failed++;
        failed_(x, e);
        if (opt.verbose) out.messages.push({ subject: x.m.getSubject(), result: 'FAILED', error: String(e && e.message || e) });
      }
    }
  } catch (e) {
    report_('The import run stopped: ' + String(e && e.message || e));
    out.error = String(e && e.message || e);
  } finally {
    lock.releaseLock();
  }
  return out;
}

function importOne_(m, messageId) {
  var raw = m.getRawContent();
  var parts = mimeParts_(raw);
  var hasCalendar = parts.some(function (p) { return /text\/calendar/i.test(p.type) || /\.ics$/i.test(p.name || ''); });
  if (hasCalendar || isNotice_(m)) return { ok: true, skipped: 'notice' };
  var html = m.getBody();
  var notes = [];
  html = rehostPictures_(html, parts, m, notes).html;
  var message = {
    messageId: messageId,
    subject: m.getSubject(),
    from: m.getFrom(),
    to: m.getTo(), cc: m.getCc(), bcc: m.getBcc(),
    deliveredTo: m.getHeader('Delivered-To'), listId: m.getHeader('List-Id'),
    date: m.getDate().toISOString(),
    html: html,
    plain: m.getPlainBody().slice(0, 100000),
    hasCalendar: hasCalendar
  };
  var body = { op: 'import', message: message };
  if (JSON.stringify(body).length > NL.PAYLOAD_MAX) throw new Error('the message is larger than the intranet accepts');
  var res = post_(body);
  res.notes = notes;
  return res;
}

/* ------------------------------------------------------------------ pictures
   Every picture becomes a file in Drive, shared "anyone with the link can view", and its
   address in the email becomes the lh3.googleusercontent.com/d/<id> form the intranet shows.
   Three sources: an inline picture (cid:), a picture embedded as data:, and a picture linked
   from another site. A one-pixel picture is a mail-tracking pixel and is not copied. */
function rehostPictures_(html, parts, m, notes) {
  var byCid = {};
  parts.forEach(function (p) { if (p.cid) byCid[p.cid] = p; });
  var srcs = {};
  var re = /<img\b[^>]*?\bsrc\s*=\s*("([^"]*)"|'([^']*)')[^>]*>/gi, mm;
  while ((mm = re.exec(html))) srcs[mm[2] != null ? mm[2] : mm[3]] = mm[0];
  var folder = null, n = 0, digests = {};
  Object.keys(srcs).forEach(function (src) {
    var tag = srcs[src];
    var plain = src.replace(/&amp;/g, '&');
    if (DRIVE_PICTURE.test(plain)) return;
    if (/\bwidth\s*=\s*["']?1["'\s>]/i.test(tag) && /\bheight\s*=\s*["']?1["'\s>]/i.test(tag)) return;
    var blob = null, name = 'picture';
    try {
      if (/^cid:/i.test(plain)) {
        var p = byCid[plain.slice(4).replace(/^<|>$/g, '')];
        if (p) { blob = p.blob; name = p.name || name; }
      } else if (/^data:image\//i.test(plain)) {
        var d = /^data:(image\/[\w.+-]+);base64,(.*)$/i.exec(plain);
        if (d) blob = Utilities.newBlob(Utilities.base64Decode(d[2]), d[1], 'picture');
      } else if (/^https?:\/\//i.test(plain)) {
        var resp = UrlFetchApp.fetch(plain, { muteHttpExceptions: true, followRedirects: true });
        var type = String(resp.getHeaders()['Content-Type'] || resp.getHeaders()['content-type'] || '');
        if (resp.getResponseCode() === 200 && /^image\//i.test(type) && resp.getContent().length > 300) {
          blob = resp.getBlob();
          name = decodeURIComponent((plain.split('?')[0].split('/').pop() || 'picture')).slice(0, 80);
        } else {
          notes.push('could not copy a linked picture (' + resp.getResponseCode() + ', ' + type + ')');
        }
      }
    } catch (e) {
      notes.push('could not read a picture: ' + String(e && e.message || e));
    }
    if (!blob) return;
    var digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, blob.getBytes()));
    var url = digests[digest];
    if (!url) {
      if (!folder) folder = messageFolder_(m);
      n++;
      var fileName = ('0' + n).slice(-2) + ' ' + name;
      var existing = folder.getFilesByName(fileName);
      var file = existing.hasNext() ? existing.next() : folder.createFile(blob.setName(fileName));
      try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* the folder's own sharing applies */ }
      url = 'https://lh3.googleusercontent.com/d/' + file.getId() + '=w' + NL.WIDTH;
      /* THE CHECK THAT MATTERS: fetched with no sign-in, the way a member's browser asks. A file
         nobody else may see comes back as Google's sign-in page — 200 and text/html. */
      var probe = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
      var ptype = String(probe.getHeaders()['Content-Type'] || probe.getHeaders()['content-type'] || '');
      if (!(probe.getResponseCode() === 200 && /^image\//i.test(ptype))) {
        notes.push('picture ' + fileName + ' is not viewable without signing in (' + probe.getResponseCode() + ', ' + ptype + ')');
      }
      digests[digest] = url;
    }
    html = html.split(src).join(url);
    if (plain !== src) html = html.split(plain).join(url);
  });
  return { html: html };
}

function imagesFolder_() { return DriveApp.getFolderById(NL.IMAGES_FOLDER_ID); }
function messageFolder_(m) {
  var root = imagesFolder_();
  var it = root.getFoldersByName(NL.SUBFOLDER);
  var sub = it.hasNext() ? it.next() : root.createFolder(NL.SUBFOLDER);
  var day = Utilities.formatDate(m.getDate(), 'America/Chicago', 'yyyy-MM-dd');
  var name = (day + ' ' + m.getSubject()).replace(/[\/\\:*?"<>|]+/g, ' ').slice(0, 120);
  var it2 = sub.getFoldersByName(name);
  return it2.hasNext() ? it2.next() : sub.createFolder(name);
}

/* ------------------------------------------------------------------ the raw message
   Apps Script does not say which attachment answers which cid:, so the raw message is read for
   it. Only what this needs: each part's type, name, Content-ID and decoded bytes. */
function mimeParts_(raw) {
  var out = [];
  walk_(String(raw), out, 0);
  return out;
}
function walk_(text, out, depth) {
  if (depth > 6) return;
  var split = /\r?\n\r?\n/.exec(text);
  if (!split) return;
  var head = text.slice(0, split.index), body = text.slice(split.index + split[0].length);
  var h = headers_(head);
  var type = h['content-type'] || 'text/plain';
  var bnd = /boundary="?([^";]+)"?/i.exec(type);
  if (/^multipart\//i.test(type) && bnd) {
    var pieces = body.split('--' + bnd[1]);
    for (var i = 1; i < pieces.length; i++) {
      var piece = pieces[i];
      if (/^--/.test(piece)) break;
      walk_(piece.replace(/^\r?\n/, ''), out, depth + 1);
    }
    return;
  }
  var name = (/name\*?="?([^";\r\n]+)"?/i.exec((h['content-disposition'] || '') + ';' + type) || [])[1] || '';
  var cid = (h['content-id'] || '').replace(/^<|>$/g, '').trim();
  var part = { type: type.split(';')[0].trim().toLowerCase(), name: name, cid: cid };
  if (cid && /^image\//i.test(part.type) && /base64/i.test(h['content-transfer-encoding'] || '')) {
    try { part.blob = Utilities.newBlob(Utilities.base64Decode(body.replace(/\s+/g, '')), part.type, name || 'picture'); } catch (e) {}
  }
  out.push(part);
}
function headers_(head) {
  var h = {};
  head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/).forEach(function (line) {
    var i = line.indexOf(':');
    if (i > 0) h[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  });
  return h;
}

/* ------------------------------------------------------------------ talking to the intranet */

function post_(body) {
  var key = key_();
  if (!key) throw new Error('The key is missing (NL_KEY or the Script Property INGEST_KEY)');
  var payload = { action: 'ingestNewsletter', key: key, callerId: ScriptApp.getScriptId() };
  for (var k in body) payload[k] = body[k];
  var resp = UrlFetchApp.fetch(NL.API, {
    method: 'post', contentType: 'text/plain;charset=utf-8',
    payload: JSON.stringify(payload), muteHttpExceptions: true, followRedirects: true
  });
  var code = resp.getResponseCode();
  var text = resp.getContentText();
  try { return JSON.parse(text); }
  catch (e) { throw new Error('the intranet answered ' + code + ' with something that is not JSON'); }
}

function report_(msg) {
  try { post_({ op: 'report', error: String(msg).slice(0, 480) }); } catch (e) { Logger.log('Could not report: ' + e); }
}

/* A failure is retried on every run. After MAX_TRIES in a row the message is set aside,
   reported to the site, and this account gets one email saying which message and why. */
function failed_(x, e) {
  var key = 'tries:' + x.id;
  var n = Number(props_().getProperty(key) || 0) + 1;
  props_().setProperty(key, String(n));
  var why = String(e && e.message || e);
  report_('"' + x.m.getSubject() + '" (' + Utilities.formatDate(x.m.getDate(), 'America/Chicago', 'MMM d, yyyy') + '): ' + why + ' — try ' + n + ' of ' + NL.MAX_TRIES);
  if (n >= NL.MAX_TRIES) {
    props_().setProperty('gaveup:' + x.id, why.slice(0, 400));
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      'Intranet newsletter import: one message could not be imported',
      'The mailing-list message "' + x.m.getSubject() + '" failed ' + n + ' times and has been set aside.\n\nReason: ' + why +
      '\n\nTo try it again, delete the Script Property gaveup:' + x.id + ' in the "Intranet Newsletter Import" project.');
  }
}
function gaveUp_(id) { return !!props_().getProperty('gaveup:' + id); }

/* THE SETTLED STORE (version 4's local gate): one Script Property per message this script has
   finished with — `seen:<Message-ID>` with the day it was settled. Read before any call to the
   intranet; written when the intranet says it already has the message and when an import (or a
   local notice-skip) settles one. A message that FAILED is never marked: it is retried on the
   next run, and its retry is work, so that run calls the intranet as before. */
function seen_(id) { return !!props_().getProperty('seen:' + id); }
function markSeen_(id) { props_().setProperty('seen:' + id, new Date().toISOString()); }
/* Settled notes older than the search window are dropped, so the store stays the size of the
   window instead of growing for ever. Dropping one costs nothing: if that message is ever a
   candidate again, the intranet's `has` answer settles it again. */
function pruneSeen_() {
  var cutoff = Date.now() - (NL.RECENT_DAYS + 2) * 86400000;
  var all = props_().getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('seen:') !== 0) return;
    var t = Date.parse(all[k]);
    if (isNaN(t) || t < cutoff) props_().deleteProperty(k);
  });
}
/* A calendar invitation, told from the message itself — the same test importOne_ makes from
   the same parts, so a message this settles locally is one importOne_ would have set aside
   without posting too. */
function hasCalendar_(m) {
  var parts = mimeParts_(m.getRawContent());
  return parts.some(function (p) { return /text\/calendar/i.test(p.type) || /\.ics$/i.test(p.name || ''); });
}

/* ------------------------------------------------------------------ small things */

function query_(sinceDays, onlyList) {
  var lists = onlyList ? [onlyList] : NL_LISTS;
  var parts = [];
  lists.forEach(function (list) {
    parts.push('to:' + list, 'cc:' + list, 'bcc:' + list, 'list:' + list.replace('@', '.'));
  });
  var q = '(' + parts.join(' OR ') + ')';
  return sinceDays ? q + ' newer_than:' + sinceDays + 'd' : q;
}
/* The intranet's two acceptance rules, mirrored so that nothing is copied for a message it will
   refuse. netlify/actions/newsletters.mjs and netlify/lib/mailhtml.mjs stay the authority: if
   these two ever disagree with the site, the site's answer is what happens. */
function forTheList_(m) {
  var r = [m.getTo(), m.getCc(), m.getBcc(), m.getHeader('Delivered-To'), m.getHeader('List-Id')].join(' ').toLowerCase();
  return NL_LISTS.some(function (list) {
    return r.indexOf(list) >= 0 || r.indexOf(list.replace('@', '.')) >= 0;
  });
}
function isNotice_(m) {
  return /\(via Google (Drive|Docs|Sheets|Slides|Forms)\)|calendar-notification@google\.com|comments-noreply@docs\.google\.com|drive-shares-[a-z-]*noreply@google\.com/i.test(m.getFrom());
}
function cleanId_(v) { return String(v || '').trim().replace(/^<|>$/g, ''); }
function props_() { return PropertiesService.getScriptProperties(); }
function key_() { return props_().getProperty('INGEST_KEY') || NL_KEY; }
function clearOneOffs_(fn) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === fn) ScriptApp.deleteTrigger(t);
  });
}
