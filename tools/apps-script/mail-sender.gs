/**
 * Badger Supports — the intranet's email sender.
 * tools/apps-script/mail-sender.gs · 9 October 2026 (WELCOME-EMAIL) · version 2, 19 October 2026 (VOLUNTEER SIGN-UPS)
 *
 * >>> SCRIPT VERSION 2 <<<
 *
 * WHAT VERSION 2 ADDS. Every call to the site now says which Google account this script runs in, its version, and how
 * many more emails Gmail will send from it today. The site hands volunteer emails (confirmations, reminders, changes,
 * cancellations and directors' messages to one event's volunteers) ONLY to a version-2 sender running AS
 * directors@badgersupports.org; run anywhere else, this script keeps sending welcome and announcement emails as before
 * and the volunteer ones wait on the site, with the reason on Admin › Events › Volunteer Email. A volunteer email names
 * the address it must come from; this script sends it from that address or not at all — never from another account,
 * never from FROM_ADDRESS. Version 2 switches nothing on: upgrading is pasting this file over Code.gs, and the Script
 * Properties, the on/off switch and the schedule stay exactly as they were.
 * EXCEPT A KEY WRITTEN INTO THE CODE. The copy set up on 9 October 2026 had its key built into key_() on the Mac, so
 * pasting this file over it erases the key and every email stops. Before pasting, run keepKeyForVersion2 in the OLD
 * copy (docs/VOLUNTEER-SIGNUPS.md, Setting it up, step 1): it saves the key as the Script Property MAIL_KEY, which
 * is all this version reads.
 *
 * WHAT THIS DOES. Every 5 minutes it asks home.badgersupports.org for the emails a super admin has approved — pressed
 * Send in a review pop-up on the site — sends each one from this Google account with Gmail, and tells the site what
 * happened. The site decides everything else: what each email says, who it goes to, when it may go, and whether its
 * kind is paused. This script never writes an email and never chooses a recipient.
 *
 * WHERE IT RUNS. In the shared Badger Supports Google account the emails should come FROM — the account members will
 * see in their inbox. directors@badgersupports.org is where the newsletter feeder already runs and keeps running when any
 * one person leaves. Replies go to the "Replies Go To" address set on the site (Admin › Email), not to this account.
 *
 * WHAT IT NEVER DOES. It never sends an email the site has not handed it, never sends one twice, and never reads, labels,
 * moves or deletes mail. It reads this account's Sent folder for one reason only: when a run stopped part-way, to find
 * out whether an email it was sending actually went, before the site is told anything.
 *
 * NOTHING HERE TRACKS A READER. No tracking picture, no per-person link, no open or click is recorded anywhere.
 *
 * SETUP, ONCE (the same steps are in docs/BUILD-AND-DEPLOY.md §9):
 *   1. In Netlify, set the environment variable MAIL_TRANSPORT_KEY to a long random value, then publish the site. Until
 *      it is set, the site answers this script as if the sender did not exist.
 *   2. Signed in as the sending account, open script.google.com › New project, name it "Intranet Email Sender", paste
 *      this file over Code.gs, and save.
 *   3. Project Settings › Script Properties › Add: MAIL_KEY = the same value as MAIL_TRANSPORT_KEY.
 *   4. Run `startHere` and approve the permissions it asks for. It checks the key, the site and today's Gmail allowance
 *      and SENDS NOTHING. Read its log.
 *   5. Run `turnSendingOn`, then `installMailTrigger`. From then on `sendIntranetMail` runs every 5 minutes.
 *
 * TO TEST: on the site, Admin › Email › Send a Test to Me, then run `sendIntranetMail` here by hand. The test goes to
 * the super admin who pressed, and to nobody else — the site decides that, not this script.
 *
 * TO PAUSE: on the site, Admin › Email › Welcome Sending or Announcement Sending › Paused (nothing is lost; approved
 * emails wait), or run `turnSendingOff` here, which stops every email including tests.
 * TO STOP FOR GOOD: run `removeMailTrigger`.
 */

var MS = {
  SITE: 'https://home.badgersupports.org',   // the Script Property SITE_URL replaces this, for a test site
  CLAIM_MAX: 10,                             // the site hands out at most 10 at a time (MAIL_CLAIM_MAX)
  EVERY_MINUTES: 5,
  SENT_SEARCH_MAX: 20                        // conversations read when looking for one email in the Sent folder
};
var MS_VERSION = 3;
/* The only account volunteer email may come from. The site checks this too (VOL_SENDER in netlify/lib/volcore.mjs). */
var MS_VOLUNTEER_ACCOUNT = 'directors@badgersupports.org';

/* GMAIL'S REFUSALS BEFORE SENDING. An error matching this means the email did not leave, so the site marks it failed
   with Gmail's reason and a super admin decides whether to try again. Anything else might have been thrown after
   Gmail sent it, so the site is told "uncertain", and the next run looks in the Sent folder before saying more. */
var MS_NOT_SENT = /invalid (email|argument|address|recipient)|limit exceeded|too many times|quota|daily (limit|quota)|not (allowed|permitted) to send|not a valid send-as|invalid from|from address/i;

/* ------------------------------------------------------------------ the entry points */

/* Checks everything and sends nothing. Safe to run at any time. */
function startHere() {
  Logger.log('Script version ' + MS_VERSION + '. Running as ' + Session.getEffectiveUser().getEmail() + '.');
  if (!key_()) throw new Error('The key is missing. Add the Script Property MAIL_KEY (Project Settings › Script Properties), the same value as MAIL_TRANSPORT_KEY in Netlify.');
  var from = props_().getProperty('FROM_ADDRESS') || '';
  if (from && GmailApp.getAliases().indexOf(from) === -1) {
    throw new Error('FROM_ADDRESS is ' + from + ', which this account cannot send as. Add it in Gmail › Settings › Accounts › Send mail as, or delete the property.');
  }
  var c = post_({ op: 'check' });
  if (!c.ok) throw new Error('The site refused the key: ' + (c.error || 'no reason given') + ' Check MAIL_KEY matches MAIL_TRANSPORT_KEY in Netlify, and that the site was published after the variable was set.');
  Logger.log('The site answered. Emails ready to send now: ' + c.due + '. Waiting to be checked in the Sent folder: ' + c.unsettled + '.');
  Logger.log('Welcome sending: ' + (c.paused.welcome ? 'PAUSED on the site.' : 'running.') + ' Announcement sending: ' + (c.paused.announce ? 'PAUSED on the site.' : 'running.'));
  if (account_() !== MS_VOLUNTEER_ACCOUNT) {
    Logger.log('VOLUNTEER EMAIL WILL NOT GO FROM HERE: this script runs as ' + (account_() || 'an account Google did not name') + '. '
      + 'Volunteer emails are only handed to a sender running as ' + MS_VOLUNTEER_ACCOUNT + '. To send them, sign in to Google as '
      + MS_VOLUNTEER_ACCOUNT + ', make this project there (steps 2 to 5 above), and stop the copy in this account with removeMailTrigger.');
  } else if (c.volunteer) {
    Logger.log('Volunteer email: ' + (!c.volunteer.on ? 'switched off on the site (Admin › Events › Volunteer Email).'
      : c.volunteer.sending ? 'the site will hand it to this sender.' : 'waiting — ' + (c.volunteer.problem || 'the site gave no reason') + '.'));
  }
  Logger.log('Gmail will send ' + MailApp.getRemainingDailyQuota() + ' more emails from this account today.');
  Logger.log('Sending here is ' + (enabled_() ? 'ON.' : 'OFF — run turnSendingOn when you are ready.') + ' Schedule: ' + (hasTrigger_() ? 'installed.' : 'not installed — run installMailTrigger.'));
  Logger.log('Nothing was sent.');
}

/* What the 5-minute schedule calls. Run it by hand to send a test straight away. */
function sendIntranetMail() {
  if (!enabled_()) { Logger.log('Sending is OFF here. Run turnSendingOn to start.'); return; }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { Logger.log('Another run is still going.'); return; }
  var out = { sent: 0, failed: 0, uncertain: 0, settled: 0 };
  try {
    var c = post_({ op: 'check' });
    if (!c.ok) { Logger.log('The site refused the key: ' + (c.error || 'no reason given')); return; }
    if (c.unsettled > 0) out.settled = settle_();
    if (c.due > 0) {
      var left = MailApp.getRemainingDailyQuota();
      var max = Math.min(MS.CLAIM_MAX, left);
      if (max < 1) {
        reportOncePerDay_('Gmail\'s daily sending limit for this account is used up. Approved emails wait and go tomorrow.');
      } else {
        var claim = post_({ op: 'claim', max: max });
        if (!claim.ok) throw new Error('claim: ' + (claim.error || 'refused'));
        (claim.emails || []).forEach(function (e) { send_(e, out); });
      }
    }
  } catch (e) {
    report_('The email sender stopped: ' + String(e && e.message || e));
    Logger.log('Stopped: ' + String(e && e.message || e));
  } finally {
    lock.releaseLock();
  }
  Logger.log('Sent ' + out.sent + ', failed ' + out.failed + ', unsure ' + out.uncertain + ', checked in the Sent folder ' + out.settled + '.');
}

function turnSendingOn() { props_().setProperty('ENABLED', 'true'); Logger.log('Sending is ON here. Approved emails go on the next run.'); }
function turnSendingOff() { props_().deleteProperty('ENABLED'); Logger.log('Sending is OFF here. Nothing is lost: approved emails wait on the site.'); }

function installMailTrigger() {
  removeMailTrigger();
  ScriptApp.newTrigger('sendIntranetMail').timeBased().everyMinutes(MS.EVERY_MINUTES).create();
  Logger.log('Installed: sendIntranetMail runs every ' + MS.EVERY_MINUTES + ' minutes.');
}
function removeMailTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendIntranetMail') ScriptApp.deleteTrigger(t);
  });
  Logger.log('No sending schedule is installed now.');
}

/* ------------------------------------------------------------------ one email */

/* AN EMAIL THAT NAMES ITS SENDER (a volunteer email, from version 2) goes from that address or not at all: from this
   account itself when the address is this account's own, from one of its Gmail aliases when it is one, and otherwise
   it is reported as not sent, with the reason. FROM_ADDRESS is for the emails that name none. */
function send_(e, out) {
  var opts = { htmlBody: e.html, name: e.fromName || 'Badger Supports' };
  if (e.replyTo) opts.replyTo = e.replyTo;
  var want = String(e.from || '').trim().toLowerCase();
  if (want) {
    if (want !== account_()) {
      var alias = GmailApp.getAliases().filter(function (a) { return String(a).toLowerCase() === want; })[0];
      if (!alias) { out.failed++; result_(e, 'failed', 'Not sent: this sender runs as ' + (account_() || 'an unnamed account') + ' and cannot send as ' + want + '.'); return; }
      opts.from = alias;
    }
  } else {
    var from = props_().getProperty('FROM_ADDRESS');
    if (from) opts.from = from;
  }
  try {
    GmailApp.sendEmail(e.to, e.subject, e.body, opts);
  } catch (err) {
    var why = String(err && err.message || err).slice(0, 480);
    if (MS_NOT_SENT.test(why)) { out.failed++; result_(e, 'failed', why); }
    else { out.uncertain++; result_(e, 'uncertain', why); }
    return;
  }
  out.sent++;
  result_(e, 'sent', '');
}

/* A report that cannot reach the site is not retried here: the row stays `sending`, its lease runs out, and the next
   run finds it with `unsettled` and looks in the Sent folder — so the site hears the truth either way. */
function result_(e, outcome, error) {
  try { post_({ op: 'result', id: e.id, lease: e.lease, outcome: outcome, error: error }); }
  catch (x) { Logger.log('Could not tell the site about one email: ' + x); }
}

/* THE EMAILS A RUN STOPPED PART-WAY THROUGH. For each, look in the Sent folder for an email to that address with that
   subject, sent after it was claimed, and tell the site what was found. */
function settle_() {
  var r = post_({ op: 'unsettled' });
  if (!r.ok) return 0;
  var n = 0;
  (r.emails || []).forEach(function (e) {
    var found = inSent_(e.to, e.subject, new Date(e.claimedAt).getTime());
    result_(e, found ? 'sent' : 'failed', '');
    n++;
  });
  return n;
}
function inSent_(to, subject, claimedMs) {
  var addr = String(to || '').toLowerCase().replace(/[^a-z0-9._%+@-]/g, '');
  if (!addr || !isFinite(claimedMs)) return false;
  var since = claimedMs - 60 * 1000;
  var threads = GmailApp.search('in:sent to:' + addr + ' after:' + Math.floor(since / 1000), 0, MS.SENT_SEARCH_MAX);
  var want = norm_(subject);
  for (var i = 0; i < threads.length; i++) {
    var msgs = threads[i].getMessages();
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j];
      if (m.getDate().getTime() >= since && norm_(m.getSubject()) === want && String(m.getTo()).toLowerCase().indexOf(addr) !== -1) return true;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ talking to the site */

function post_(body) {
  var key = key_();
  if (!key) throw new Error('The key is missing (the Script Property MAIL_KEY)');
  /* WHO IS SENDING, said on every call (version 2): the account decides whether volunteer email may be handed here. */
  var payload = { action: 'mailTransport', key: key, account: account_(), version: MS_VERSION, quota: quota_(), callerId: ScriptApp.getScriptId() };
  for (var k in body) payload[k] = body[k];
  var site = (props_().getProperty('SITE_URL') || MS.SITE).replace(/\/+$/, '');
  var resp = UrlFetchApp.fetch(site + '/api', {
    method: 'post', contentType: 'text/plain;charset=utf-8',
    payload: JSON.stringify(payload), muteHttpExceptions: true, followRedirects: true
  });
  var code = resp.getResponseCode();
  try { return JSON.parse(resp.getContentText()); }
  catch (e) { throw new Error('the site answered ' + code + ' with something that is not JSON'); }
}

/* A problem shown on Admin › Email as "Last Problem", so the site says when the sender is in trouble. */
function report_(msg) {
  try { post_({ op: 'report', error: String(msg).slice(0, 480) }); } catch (e) { Logger.log('Could not report: ' + e); }
}
function reportOncePerDay_(msg) {
  var today = Utilities.formatDate(new Date(), 'America/Chicago', 'yyyy-MM-dd');
  if (props_().getProperty('REPORTED_LIMIT') === today) return;
  props_().setProperty('REPORTED_LIMIT', today);
  report_(msg);
}

/* ------------------------------------------------------------------ small things */

function props_() { return PropertiesService.getScriptProperties(); }
function key_() { return props_().getProperty('MAIL_KEY') || ''; }
function account_() { return String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); }
function quota_() { try { return MailApp.getRemainingDailyQuota(); } catch (e) { return null; } }
function enabled_() { return props_().getProperty('ENABLED') === 'true'; }
function hasTrigger_() {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sendIntranetMail'; });
}
function norm_(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
