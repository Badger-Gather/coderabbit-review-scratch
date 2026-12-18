/**
 * Outbound: claim → send → report. One attempt per claim; never a retry inside the loop.
 *
 *   sent       GmailApp.sendEmail returned: Gmail accepted it. (Delivery is a separate fact; bounces
 *              arrive later as inbound mail.)
 *   failed     Gmail refused BEFORE sending (bad address, quota, send-as not allowed). The backend
 *              retries with backoff and eventually tells the coordinator.
 *   uncertain  anything else thrown while sending: it may or may not have gone. The backend never
 *              retries an uncertain message automatically — reconcileUncertain() settles it from the
 *              Sent folder, or an operator does.
 * If this script stops between sending and reporting, the backend's lease expires and the message
 * becomes uncertain too, so a crash can never cause a blind second send.
 *
 * Inline images (v13.1): the claim says this script attaches them, so each message names the SPILL logo
 * as cid:spill-logo and the claim carries the image once. It is attached to every message that names it,
 * so the logo shows in the inbox whatever the SPILL site's address serves.
 *
 * Role (v13.2): the claim names the account this script runs as; the answer says whether this is the live
 * transport or a test transport (Config.gs), and the script remembers it for the inbox scan.
 *
 * Headers (v13.3): GmailApp cannot set a message header, so a claimed message that carries headers
 * (the recruitment subscription stream's List-Unsubscribe, set by the backend's queue) is sent as a
 * raw message through the Gmail API instead, with the same outcome rules. Messages without headers
 * keep the GmailApp path exactly as before.
 */

var SPILL_PRE_SEND_ERROR = /invalid (email|argument|address|recipient)|limit exceeded|too many times|quota|daily (limit|quota)|not (allowed|permitted) to send|not a valid send-as|invalid from|from address/i;

function isPreSendError_(err) {
  return SPILL_PRE_SEND_ERROR.test(String(err && err.message ? err.message : err || ''));
}

function sendQueued() {
  if (!transportEnabled_()) {
    Logger.log('Badger SPILL: SPILL_TRANSPORT_ENABLED is not "true"; nothing was claimed or sent.');
    return {skipped: 'disabled'};
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {skipped: 'locked'};
  try {
    var claim = spillCall_('mail.claim', {worker: SPILL_MAIL.PROJECT, max: SPILL_MAIL.CLAIM_MAX, leaseSeconds: SPILL_MAIL.LEASE_SECONDS, inline: true,
      account: transportAccount_()});
    if (!claim.ok) throw new Error('mail.claim refused (' + (claim.code || claim.httpStatus) + ')');
    rememberRole_(claim);
    var images = inlineBlobs_(claim.inline);
    var outcomes = [];
    (claim.messages || []).forEach(function (m) {
      try {
        outcomes.push(sendOne_(m, images, claim.test === true));
      } catch (err) {
        // Reporting failed; the lease will expire and the backend will mark it uncertain.
        recordTransportError_('report ' + m.id, err);
        outcomes.push({id: m.id, outcome: 'unreported'});
      }
    });
    PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.LAST_SEND_RUN, new Date().toISOString());
    return {mode: claim.mode, processed: outcomes.length, outcomes: outcomes};
  } catch (err) {
    recordTransportError_('sendQueued', err);
    throw err;
  } finally {
    lock.releaseLock();
  }
}

/* The claim's images as blobs, by content id: {"spill-logo": Blob}. A malformed entry is left out (its
 * message then shows the logo's alt text), never a reason not to send. */
function inlineBlobs_(spec) {
  var out = {};
  Object.keys(spec || {}).forEach(function (cid) {
    var x = spec[cid] || {};
    if (!/^[a-z0-9-]{1,40}$/.test(cid) || !/^image\/(png|jpeg|gif)$/.test(String(x.contentType || '')) || !x.base64) return;
    try { out[cid] = Utilities.newBlob(Utilities.base64Decode(String(x.base64)), x.contentType, String(x.name || cid)); } catch (ignored) {}
  });
  return out;
}

/* Only the images this message's HTML names. */
function inlineFor_(html, images) {
  var used = null;
  Object.keys(images || {}).forEach(function (cid) {
    if (String(html || '').indexOf('cid:' + cid) === -1) return;
    used = used || {};
    used[cid] = images[cid];
  });
  return used;
}

/* A test transport sends as its own account, never as SPILL_SEND_AS: test mail never comes from the SPILL address. */
function sendOne_(m, images, test) {
  var inline = inlineFor_(m.html, images);
  var sendAs = test ? '' : sendAsAddress_();
  if (m.headers && Object.keys(m.headers).length) return sendOneRaw_(m, inline, sendAs);
  var options = {htmlBody: m.html, name: m.fromName || 'Badger SPILL'};
  if (inline) options.inlineImages = inline;
  if (m.replyTo) options.replyTo = m.replyTo;
  if (sendAs) options.from = sendAs;
  try {
    GmailApp.sendEmail(m.to, m.subject, m.text, options);
  } catch (err) {
    var outcome = isPreSendError_(err) ? 'failed' : 'uncertain';
    reportResult_(m, {outcome: outcome, error: spillSafeError_(err)});
    return {id: m.id, outcome: outcome};
  }
  var found = null;
  try { found = findSentByReference_(m.reference, '1d'); } catch (ignored) {}
  reportResult_(m, {
    outcome: 'sent',
    gmailMessageId: found ? found.gmailMessageId : undefined,
    gmailThreadId: found ? found.gmailThreadId : undefined,
    rfcMessageId: found ? found.rfcMessageId : undefined,
  });
  return {id: m.id, outcome: 'sent', located: !!found};
}

/* A message that carries headers goes as a raw Gmail API message (v13.3): GmailApp has no way to
 * set a header, and the recruitment stream's List-Unsubscribe must reach the recipient. The outcome
 * rules are the GmailApp path's: a clear refusal before sending is `failed`, anything else that
 * goes wrong is `uncertain` — never a blind second send. */
function sendOneRaw_(m, inline, sendAs) {
  var raw = buildMime_(m, inline, sendAs || m.from || transportAccount_());
  var res;
  try {
    res = UrlFetchApp.fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()},
      payload: JSON.stringify({raw: Utilities.base64EncodeWebSafe(Utilities.newBlob(raw, 'message/rfc822').getBytes())}),
    });
  } catch (err) {
    reportResult_(m, {outcome: 'uncertain', error: spillSafeError_(err)});
    return {id: m.id, outcome: 'uncertain'};
  }
  var code = res.getResponseCode();
  if (code >= 200 && code < 300) {
    var sent = {};
    try { sent = JSON.parse(res.getContentText() || '{}'); } catch (ignored) {}
    var found = null;
    try { found = findSentByReference_(m.reference, '1d'); } catch (ignored) {}
    reportResult_(m, {
      outcome: 'sent',
      gmailMessageId: sent.id || (found ? found.gmailMessageId : undefined),
      gmailThreadId: sent.threadId || (found ? found.gmailThreadId : undefined),
      rfcMessageId: found ? found.rfcMessageId : undefined,
    });
    return {id: m.id, outcome: 'sent', located: !!found};
  }
  var detail = '';
  try { detail = String(res.getContentText() || ''); } catch (ignored) {}
  var failure = new Error(detail || ('Gmail API ' + code));
  var outcome = isPreSendError_(failure) ? 'failed' : 'uncertain';
  reportResult_(m, {outcome: outcome, error: spillSafeError_(failure)});
  return {id: m.id, outcome: outcome};
}

/* The raw message for sendOneRaw_: the same from, reply-to, subject and bodies the GmailApp path
 * sends, plus the claim's headers, with any inline images as their own MIME parts. */
function mimeHeaderValue_(value) {
  var s = String(value == null ? '' : value);
  return /^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Utilities.base64Encode(s, Utilities.Charset.UTF_8) + '?=';
}

function buildMime_(m, inline, from) {
  var stamp = Utilities.getUuid().replace(/-/g, '');
  var alt = 'spill-alt-' + stamp;
  var root = 'spill-rel-' + stamp;
  var lines = [];
  lines.push('From: ' + (m.fromName ? mimeHeaderValue_(m.fromName) + ' <' + from + '>' : from));
  lines.push('To: ' + m.to);
  if (m.replyTo) lines.push('Reply-To: ' + m.replyTo);
  lines.push('Subject: ' + mimeHeaderValue_(m.subject));
  Object.keys(m.headers || {}).forEach(function (name) { lines.push(name + ': ' + m.headers[name]); });
  lines.push('MIME-Version: 1.0');
  var bodies = [
    '--' + alt,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Utilities.base64Encode(String(m.text || ''), Utilities.Charset.UTF_8),
    '--' + alt,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Utilities.base64Encode(String(m.html || ''), Utilities.Charset.UTF_8),
    '--' + alt + '--',
  ];
  var cids = inline ? Object.keys(inline) : [];
  if (!cids.length) {
    lines.push('Content-Type: multipart/alternative; boundary="' + alt + '"');
    lines.push('');
    return lines.concat(bodies).join('\r\n');
  }
  lines.push('Content-Type: multipart/related; boundary="' + root + '"');
  lines.push('');
  lines.push('--' + root);
  lines.push('Content-Type: multipart/alternative; boundary="' + alt + '"');
  lines.push('');
  lines = lines.concat(bodies);
  cids.forEach(function (cid) {
    var blob = inline[cid];
    lines.push('--' + root);
    lines.push('Content-Type: ' + blob.getContentType());
    lines.push('Content-ID: <' + cid + '>');
    lines.push('Content-Disposition: inline; filename="' + String(blob.getName() || cid).replace(/"/g, '') + '"');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(Utilities.base64Encode(blob.getBytes()));
  });
  lines.push('--' + root + '--');
  return lines.join('\r\n');
}

function reportResult_(m, result) {
  var res = spillCall_('mail.result', Object.assign({id: m.id, attempt: m.attempt}, result));
  if (!res.ok) throw new Error('mail.result refused (' + (res.code || res.httpStatus) + ')');
  return res;
}

/* Every SPILL message carries "Reference: OM-…" in its footer, so the Sent folder can be searched
 * for it. Returns Gmail ids and the RFC Message-ID, or null. */
function findSentByReference_(reference, window) {
  if (!/^OM-[0-9A-Z]{10}$/.test(String(reference || ''))) return null;
  var threads = GmailApp.search('in:sent "' + reference + '" newer_than:' + (window || '1d'), 0, 5);
  for (var i = 0; i < threads.length; i += 1) {
    var messages = threads[i].getMessages();
    for (var j = messages.length - 1; j >= 0; j -= 1) {
      var msg = messages[j];
      var text = String(msg.getPlainBody() || '') + String(msg.getBody() || '');
      if (text.indexOf(reference) === -1) continue;
      var rfc = '';
      try { rfc = String(msg.getHeader('Message-ID') || ''); } catch (ignored) {}
      return {gmailMessageId: msg.getId(), gmailThreadId: threads[i].getId(), rfcMessageId: rfc};
    }
  }
  return null;
}
