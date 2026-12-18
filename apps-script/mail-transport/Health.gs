/**
 * verifyTransport() — run after install and before enabling. Read-only: it sends nothing, reads no
 * message, and creates nothing (run ensureLabels() to create missing labels).
 */

/* Which domains a TEST transport may run as (multi-campus Phase 1, W2): the Script Property
 * SPILL_TEST_DOMAINS, a comma-separated list set at install. Unset, it is the Badger SPILL pair,
 * so the existing install's check is unchanged; another campus's install names its own domains. */
function testTransportDomains_(props) {
  var raw = props.getProperty('SPILL_TEST_DOMAINS') || 'badgersupports.org,wisc.edu';
  return raw.split(',').map(function (d) { return d.trim().toLowerCase(); }).filter(function (d) { return !!d; });
}

function testTransportDomainOk_(address, props) {
  if (!address) return false;
  var at = address.lastIndexOf('@');
  if (at < 1) return false;
  return testTransportDomains_(props).indexOf(address.slice(at + 1).toLowerCase()) !== -1;
}

function testTransportDomainList_(props) {
  var list = testTransportDomains_(props).map(function (d) { return '@' + d; });
  if (list.length < 2) return list.join('');
  return list.slice(0, -1).join(', ') + ' or ' + list[list.length - 1];
}

function verifyTransport() {
  var lines = [];
  var problems = [];
  var props = PropertiesService.getScriptProperties();
  lines.push('Installed version: ' + (props.getProperty(SPILL_MAIL_PROP.VERSION) || 'not installed') + ' (source ' + SPILL_MAIL.VERSION + ')');

  ['SPILL_API_BASE', 'SPILL_KEY_ID', 'SPILL_KEY_SECRET'].forEach(function (name) {
    var present = !!props.getProperty(name);
    lines.push('Script Property ' + name + ': ' + (present ? 'set' : 'MISSING'));
    if (!present) problems.push(name + ' is not set');
  });
  lines.push('SPILL_TRANSPORT_ENABLED: ' + (transportEnabled_() ? 'true — sending and inbox scanning are ON' : 'not "true" — nothing is sent or read'));

  // The key's scopes say which transport this is: mail:test alone is a test transport (Config.gs).
  var scopes = null;
  try {
    var ping = spillCall_('ping', {}, {attempts: 1});
    if (!ping.ok) problems.push('backend ping refused: ' + (ping.code || ping.httpStatus));
    else {
      scopes = ping.scopes || [];
      lines.push('Backend reachable: contract ' + ping.version + '; key scopes ' + scopes.join(', '));
      if (scopes.indexOf(SPILL_MAIL.REQUIRED_SCOPE) === -1 && scopes.indexOf(SPILL_MAIL.TEST_SCOPE) === -1) problems.push('key has neither scope ' + SPILL_MAIL.REQUIRED_SCOPE + ' nor ' + SPILL_MAIL.TEST_SCOPE);
    }
  } catch (err) { problems.push('backend: ' + spillSafeError_(err)); }
  // Without the backend's answer, the role the last claim gave (if any); with neither, no role's checks apply.
  var role = scopes ? (scopes.indexOf(SPILL_MAIL.TEST_SCOPE) !== -1 && scopes.indexOf(SPILL_MAIL.REQUIRED_SCOPE) === -1 ? 'test' : 'live') : transportRole_();
  var known = scopes ? '' : ' (as the last claim said; the backend was not reached)';

  var box = mailboxAddress_();
  var running = transportAccount_();
  var sendAs = sendAsAddress_();
  if (role === 'test') {
    lines.push('Role: TEST transport' + known + ' — sends test mail only, from ' + (running || 'unknown') + '; never a real SPILLer\'s or supporter\'s mail');
    lines.push('Replies read: only mail to ' + (testReplyTo_() || 'the plus address the first claim gives (account+spill@…)') + ', nothing else in this account');
    if (!testTransportDomainOk_(running, props)) problems.push('a test transport must run as an ' + testTransportDomainList_(props) + ' account (running as ' + (running || 'unknown') + ')');
  } else if (role !== 'live') {
    lines.push('Role: unknown until the backend answers (its key decides: mail:test is a test transport); running as: ' + (running || 'unknown'));
  } else {
    lines.push('Role: LIVE transport' + known + '; running as: ' + (running || 'unknown') + '; SPILL mailbox: ' + box);
    if (running && running !== box && !sendAs) problems.push('running as a different account than the SPILL mailbox without SPILL_SEND_AS — mail would go out from the wrong address');
    if (running && running !== box && !props.getProperty(SPILL_MAIL_PROP.INBOUND_QUERY)) problems.push('running as a delegate: set SPILL_INBOUND_QUERY so the inbox scan can only see SPILL mail');
    try {
      var aliases = GmailApp.getAliases().map(function (a) { return String(a).toLowerCase(); });
      if (sendAs) {
        if (aliases.indexOf(sendAs.toLowerCase()) === -1) problems.push('SPILL_SEND_AS is not one of this account\'s verified send-as addresses');
        else lines.push('Send-as address verified: ' + sendAs);
      }
    } catch (err) { problems.push('could not read send-as addresses: ' + spillSafeError_(err)); }
  }

  try { lines.push('Remaining daily send quota: ' + MailApp.getRemainingDailyQuota()); } catch (err) { lines.push('Daily quota unavailable: ' + spillSafeError_(err)); }

  SPILL_MAIL.LABELS.forEach(function (name) {
    var present = false;
    try { present = !!GmailApp.getUserLabelByName(name); } catch (ignored) {}
    lines.push('Label ' + name + ': ' + (present ? 'present' : 'missing (run ensureLabels())'));
  });

  var inv = triggerInventory();
  lines.push('Triggers: ' + (inv.expected.length - inv.missing.length) + ' of ' + inv.expected.length + ' present' +
    (inv.unrelated.length ? '; unrelated left alone: ' + inv.unrelated.join(', ') : ''));
  if (inv.missing.length) problems.push('missing triggers ' + inv.missing.join(', ') + ' (run install())');
  if (inv.duplicates.length) problems.push('duplicate triggers ' + inv.duplicates.join(', ') + ' (run install())');

  ['LAST_SEND_RUN', 'LAST_SCAN_RUN', 'LAST_RECONCILE_RUN', 'LAST_ERROR'].forEach(function (k) {
    lines.push(k.toLowerCase().replace(/_/g, ' ') + ': ' + (props.getProperty(SPILL_MAIL_PROP[k]) || 'never'));
  });

  var text = (problems.length ? 'PROBLEMS:\n- ' + problems.join('\n- ') + '\n\n' : 'No problems found.\n\n') + lines.join('\n');
  Logger.log(text);
  return {ok: problems.length === 0, problems: problems, lines: lines, text: text};
}
