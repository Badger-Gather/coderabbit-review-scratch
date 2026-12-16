/**
 * Compliance Training announcement - writes ONE Gmail draft, into the mailbox you are
 * signed in as. It does not send anything.
 *
 * HOW TO RUN
 *   1. Sign in to Google as the account this email should come FROM.
 *   2. script.google.com -> New project -> paste this whole file over the default code.
 *   3. Fill RECIPIENTS below.
 *   4. Run whichMailbox() first to confirm the account. Then run createComplianceDraft().
 *      Approve the permission prompt the first time.
 *   5. Open Gmail as that same account. The draft is in Drafts. Check it, then send.
 *
 * The roster goes in BCC with the sending address in To, so nobody sees anyone else's
 * address and a reply-all cannot reach the whole list.
 *
 * The two pictures load from home.badgersupports.org. Publish them before sending or
 * they arrive as alt text.
 */

// ---- fill these in -------------------------------------------------------------
var RECIPIENTS = [
  'ljheideman@wisc.edu',
  'jmlee38@wisc.edu',
  'lschmaling@wisc.edu',
  'epmorse@wisc.edu',
  'cwiener2@wisc.edu',
  'lkaras@wisc.edu',
  'mgiersch@wisc.edu',
  'rmengwasser@wisc.edu',
  'gdelfrate@wisc.edu',
  'ekau2@wisc.edu',
  'avkhan@wisc.edu',
  'emheideman@wisc.edu',
  'nkumar64@wisc.edu',
  'hmolson4@wisc.edu',
  'mmgagliardi@wisc.edu',
  'pkerkhoff@wisc.edu',
  'lrmartin3@wisc.edu',
  'sxchen4@wisc.edu',
  'azlu2@wisc.edu',
  'tmamalakis@wisc.edu',
  'memuldoon@wisc.edu',
  'ncmccormick@wisc.edu'
];
var SUBJECT   = 'Compliance Training is due Monday, August 31';
var FROM_NAME = 'Badger Supports Summer Operations';
// --------------------------------------------------------------------------------

/** Run this first. Prints the mailbox this project writes to. Changes nothing. */
function whichMailbox() {
  Logger.log('This script is running as: ' + Session.getActiveUser().getEmail());
}

function createComplianceDraft() {
  if (!RECIPIENTS.length) throw new Error('RECIPIENTS is empty - add the roster first.');
  var me = Session.getActiveUser().getEmail();
  GmailApp.createDraft(me, SUBJECT, PLAIN, {
    htmlBody: HTML,
    bcc:      RECIPIENTS.join(','),
    name:     FROM_NAME
  });
  Logger.log('Draft created in ' + me + ' - ' + RECIPIENTS.length +
             ' recipients in BCC. Nothing was sent.');
}

var PLAIN = 'Hi everyone!\n' +
'\n' +
'Badger Supports Compliance Training is now available on the Intranet. Please\n' +
'complete the training by Monday, August 31, before Fall Training.\n' +
'\n' +
'The online portion is designed to be quick and give you the background you will\n' +
'need for the rest of Compliance Training. It covers the core organizational and\n' +
'GSSF requirements that apply to your work with Badger Supports, including\n' +
'programming approvals, payroll and timekeeping, documentation, communications,\n' +
'space and equipment, and reporting concerns.\n' +
'\n' +
'To complete the training:\n' +
'\n' +
'  1. Sign in to the Badger Supports Intranet at home.badgersupports.org\n' +
'  2. Go to Training > Organizational & GSSF Compliance\n' +
'  3. Complete all 8 online modules and their Quick Checks. You can retry any\n' +
'     Quick Check question as needed.\n' +
'  4. Select "I Acknowledge" at the end to record your completion.\n' +
'\n' +
'Open Compliance Training: https://home.badgersupports.org\n' +
'\n' +
'Your progress saves automatically, so you can complete the training in more than\n' +
'one sitting if needed.\n' +
'\n' +
'These 8 modules are the first part of Compliance Training and are meant to\n' +
'prepare you for the 11 remaining modules we will cover together during Fall\n' +
'Training. Completing them ahead of time will let us spend more of our in-person\n' +
'time on the material that benefits from discussion, examples, and questions.\n' +
'\n' +
'If you have any trouble signing in or accessing the training, email\n' +
'admin@badgersupports.org.\n' +
'\n' +
'Thank you!\n' +
'\n' +
'Badger Supports Summer Operations\n' +
'home.badgersupports.org\n' +
'';

var HTML = '<body style="margin:0;padding:0;background-color:#EAE0D0;">\n' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EAE0D0" style="background-color:#EAE0D0;margin:0;padding:0;">\n' +
'<tr><td align="center" bgcolor="#EAE0D0" style="background-color:#EAE0D0;padding:24px 12px;">\n' +
'\n' +
'<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#F2EBE1" style="background-color:#F2EBE1;width:600px;max-width:600px;border:1px solid #E6DDD0;">\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:0;font-size:0;line-height:0;">\n' +
'    <img src="https://home.badgersupports.org/assets/email/bss-compliance-banner.gif"\n' +
'         width="600" height="160" alt="Badger Supports Compliance Training, 8 modules, complete by Monday August 31."\n' +
'         style="display:block;width:100%;max-width:600px;height:auto;border:0;">\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:30px 34px 4px 34px;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">Hi everyone!</p>\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">Badger Supports Compliance Training is now available on the Intranet. Please complete the training by <strong style="font-weight:700;color:#393737;">Monday, August 31</strong>, before Fall Training.</p>\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">The online portion is designed to be quick and give you the background you will need for the rest of Compliance Training. It covers the core organizational and GSSF requirements that apply to your work with Badger Supports, including programming approvals, payroll and timekeeping, documentation, communications, space and equipment, and reporting concerns.</p>\n' +
'    <p style="margin:0 0 10px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">To complete the training:</p>\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:0 34px 6px 34px;">\n' +
'    <ol style="margin:0 0 0 18px;padding:0 0 0 4px;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">\n' +
'      <li style="margin:0 0 8px 0;color:#393737;">Sign in to the Badger Supports Intranet at <a href="https://home.badgersupports.org" style="color:#B60000;text-decoration:underline;font-weight:600;">home.badgersupports.org</a>.</li>\n' +
'      <li style="margin:0 0 8px 0;color:#393737;">Go to Training &rarr; Organizational &amp; GSSF Compliance.</li>\n' +
'      <li style="margin:0 0 8px 0;color:#393737;">Complete all 8 online modules and their Quick Checks. You can retry any Quick Check question as needed.</li>\n' +
'      <li style="margin:0 0 0 0;color:#393737;">Select <strong style="font-weight:700;color:#393737;">I Acknowledge</strong> at the end to record your completion.</li>\n' +
'    </ol>\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" align="center" style="background-color:#F2EBE1;padding:24px 34px 26px 34px;">\n' +
'    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">\n' +
'      <tr><td bgcolor="#B60000" align="center" style="background-color:#B60000;padding:15px 34px;">\n' +
'        <a href="https://home.badgersupports.org" style="font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;font-weight:700;letter-spacing:0.02em;color:#FFFFFF;text-decoration:none;display:inline-block;">Open Compliance Training</a>\n' +
'      </td></tr>\n' +
'    </table>\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:0 34px 4px 34px;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">Your progress saves automatically, so you can complete the training in more than one sitting if needed.</p>\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:8px 0 10px 0;font-size:0;line-height:0;">\n' +
'    <img src="https://home.badgersupports.org/assets/email/bss-compliance-aug31.gif"\n' +
'         width="600" height="900" alt="Organizational and GSSF Compliance training: eight modules from Start Here to Reporting Concerns, ending in an acknowledgement."\n' +
'         style="display:block;width:100%;max-width:600px;height:auto;border:0;">\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:18px 34px 0 34px;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">These 8 modules are the first part of Compliance Training and are meant to prepare you for the 11 remaining modules we will cover together during Fall Training. Completing them ahead of time will let us spend more of our in-person time on the material that benefits from discussion, examples, and questions.</p>\n' +
'    <p style="margin:0 0 16px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">If you have any trouble signing in or accessing the training, email <a href="mailto:admin@badgersupports.org" style="color:#B60000;text-decoration:underline;font-weight:600;">admin@badgersupports.org</a>.</p>\n' +
'    <p style="margin:0 0 4px 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:16px;line-height:1.6;color:#393737;">Thank you!</p>\n' +
'  </td></tr>\n' +
'\n' +
'  <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;padding:20px 34px 30px 34px;">\n' +
'    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F2EBE1" style="background-color:#F2EBE1;">\n' +
'      <tr><td bgcolor="#F2EBE1" style="background-color:#F2EBE1;border-top:1px solid #E6DDD0;padding:18px 0 0 0;font-family:\'Montserrat\',\'Helvetica Neue\',Arial,sans-serif;font-size:15px;line-height:1.55;color:#393737;">\n' +
'        <span style="font-weight:700;color:#393737;">Badger Supports Summer Operations</span><br>\n' +
'        <a href="https://home.badgersupports.org" style="color:#5C5755;text-decoration:none;font-size:14px;">home.badgersupports.org</a>\n' +
'      </td></tr>\n' +
'    </table>\n' +
'  </td></tr>\n' +
'\n' +
'</table>\n' +
'\n' +
'</td></tr>\n' +
'</table>\n' +
'</body></html>\n' +
'';
