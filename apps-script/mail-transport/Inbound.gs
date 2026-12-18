/**
 * Inbound: every new message addressed to the SPILL mailbox is posted to the backend, which
 * correlates it (reply token, thread, In-Reply-To, reference line), authorises the sender, strips
 * quoted text and files it — as a response, an accept/decline, a triage item or an exception. The
 * backend answers with a label; this script applies it. Nothing is deleted, archived or marked read.
 *
 * WHY THE SEARCH DOES NOT EXCLUDE OUR OWN LABELS. GmailApp labels whole threads, and a supporter's
 * second reply (ACCEPT, then the response) arrives in the same thread as the first. Excluding
 * labelled threads would hide that second reply for ever. Instead each message id is remembered for
 * a few days, and the backend treats a repeated message id as a duplicate anyway.
 *
 * Run this as the SPILL mailbox itself. As a delegate, set SPILL_INBOUND_QUERY so the search can
 * only ever see mail addressed to the SPILL address — never the delegate's own mail.
 *
 * A TEST TRANSPORT runs as a staff account, so it reads only mail to the plus address the backend gave
 * its test mail as Reply-To (account+spill@…), whatever SPILL_INBOUND_QUERY says. Until the first claim
 * has said which role this is, nothing is read.
 */

function inboundQuery_() {
  var role = transportRole_();
  if (!role) return '';
  if (role === 'test') {
    var to = testReplyTo_();
    return to ? '{to:' + to + ' cc:' + to + ' deliveredto:' + to + '} -in:sent -in:drafts -in:chats newer_than:' + SPILL_MAIL.INBOUND_WINDOW : '';
  }
  var custom = PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.INBOUND_QUERY);
  if (custom) return custom;
  var box = mailboxAddress_();
  return '{to:' + box + ' cc:' + box + ' deliveredto:' + box + '} -in:sent -in:drafts -in:chats newer_than:' + SPILL_MAIL.INBOUND_WINDOW;
}

function loadSeen_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.SEEN) || '{}'); } catch (ignored) { return {}; }
}

function saveSeen_(seen) {
  var cutoff = Math.floor(Date.now() / 60000) - SPILL_MAIL.SEEN_KEEP_HOURS * 60;
  var ids = Object.keys(seen).filter(function (id) { return seen[id] >= cutoff; });
  ids.sort(function (a, b) { return seen[b] - seen[a]; });
  var kept = {};
  ids.slice(0, SPILL_MAIL.SEEN_MAX).forEach(function (id) { kept[id] = seen[id]; });
  PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.SEEN, JSON.stringify(kept));
}

function header_(msg, name) {
  try { return String(msg.getHeader(name) || ''); } catch (ignored) { return ''; }
}

function addressList_(value) {
  return String(value || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(function (s) { return s.trim(); }).filter(Boolean);
}

function truncate_(text, max) {
  var s = String(text || '');
  return s.length > max ? s.slice(0, max) : s;
}

/* The mailbox's own messages in a thread (our outbound copies) are never posted back. */
function isOwnMessage_(msg) {
  var from = String(msg.getFrom() || '').toLowerCase();
  var own = [mailboxAddress_(), sendAsAddress_().toLowerCase(), transportAccount_()].filter(Boolean);
  return own.some(function (a) { return from.indexOf(a) !== -1 && from.indexOf('+') === -1; });
}

function buildInbound_(msg, thread) {
  var attachments = 0;
  try { attachments = msg.getAttachments().length; } catch (ignored) {}
  return {
    gmailMessageId: msg.getId(),
    gmailThreadId: thread.getId(),
    rfcMessageId: header_(msg, 'Message-ID'),
    inReplyTo: header_(msg, 'In-Reply-To'),
    references: header_(msg, 'References'),
    from: String(msg.getFrom() || ''),
    to: addressList_(msg.getTo()),
    cc: addressList_(msg.getCc()),
    deliveredTo: addressList_(header_(msg, 'Delivered-To')).concat(addressList_(header_(msg, 'X-Original-To'))),
    subject: String(msg.getSubject() || ''),
    date: msg.getDate().toISOString(),
    authenticationResults: header_(msg, 'Authentication-Results'),
    autoSubmitted: header_(msg, 'Auto-Submitted'),
    plainBody: truncate_(msg.getPlainBody(), SPILL_MAIL.MAX_PLAIN),
    htmlBody: truncate_(msg.getBody(), SPILL_MAIL.MAX_HTML),
    attachmentCount: attachments,
  };
}

function applyLabel_(thread, name) {
  if (!name || SPILL_MAIL.LABELS.indexOf(name) === -1) return;
  var label = GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
  thread.addLabel(label);
}

function scanInbox() {
  if (!transportEnabled_()) {
    Logger.log('Badger SPILL: SPILL_TRANSPORT_ENABLED is not "true"; the inbox was not read.');
    return {skipped: 'disabled'};
  }
  var query = inboundQuery_();
  if (!query) {
    Logger.log('Badger SPILL: no claim has said yet which mail this transport may read; the inbox was not read.');
    return {skipped: 'role unknown'};
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {skipped: 'locked'};
  var seen = loadSeen_();
  var now = Math.floor(Date.now() / 60000);
  var tally = {posted: 0, skipped: 0, refused: 0, dispositions: {}};
  try {
    var threads = GmailApp.search(query, 0, SPILL_MAIL.INBOUND_THREADS);
    threads.forEach(function (thread) {
      thread.getMessages().forEach(function (msg) {
        var id = msg.getId();
        if (seen[id]) { tally.skipped += 1; return; }
        if (isOwnMessage_(msg)) { seen[id] = now; tally.skipped += 1; return; }
        var res = spillCall_('mail.inbound', {message: buildInbound_(msg, thread)});
        if (!res.ok) {
          tally.refused += 1;
          recordTransportError_('mail.inbound ' + id, new Error(res.code || ('HTTP ' + res.httpStatus)));
          return;   // not marked seen: tried again next run
        }
        applyLabel_(thread, res.label);
        seen[id] = now;
        tally.posted += 1;
        tally.dispositions[res.disposition] = (tally.dispositions[res.disposition] || 0) + 1;
      });
    });
    PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.LAST_SCAN_RUN, new Date().toISOString());
    try { spillHeartbeat_(heartbeatProject_(), SPILL_MAIL.VERSION, spillTriggerCounts_()); } catch (ignored) {}
    return tally;
  } catch (err) {
    recordTransportError_('scanInbox', err);
    throw err;
  } finally {
    saveSeen_(seen);
    lock.releaseLock();
  }
}
