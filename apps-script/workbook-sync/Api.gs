/**
 * Signed calls to the SPILL backend — docs/contracts/SERVICE-API.md §1. This file is identical in
 * all three Badger SPILL Apps Script projects; each project holds its own key id and secret.
 *
 *   signature = base64url(HMAC-SHA256(secret,
 *                 timestamp \n nonce \n "POST" \n "/api/service" \n hex(SHA-256(body))))
 *
 * A retry re-signs with a fresh nonce and timestamp but sends the SAME body, so a command id inside
 * the body (practice sends) is never re-minted by a retry. Only network failures and HTTP 5xx are
 * retried; a refusal is final and is returned to the caller.
 */

var SPILL_API_PATH = '/api/service';
var SPILL_API_ATTEMPTS = 3;

function spillCredentials_() {
  var props = PropertiesService.getScriptProperties();
  var base = String(props.getProperty('SPILL_API_BASE') || '').replace(/\/+$/, '');
  var keyId = String(props.getProperty('SPILL_KEY_ID') || '');
  var secret = String(props.getProperty('SPILL_KEY_SECRET') || '');
  var missing = [];
  if (!/^https:\/\/[^\s/]+$/.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) missing.push('SPILL_API_BASE');
  if (!keyId) missing.push('SPILL_KEY_ID');
  if (secret.length < 32) missing.push('SPILL_KEY_SECRET');
  if (missing.length) {
    throw new Error('Badger SPILL is not configured: set the Script Properties ' + missing.join(', ') + ' (see docs/APPS-SCRIPT-INSTALL.md).');
  }
  return {base: base, keyId: keyId, secret: secret};
}

function spillHex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function spillBase64Url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function spillSignedHeaders_(keyId, secret, body, nowMs) {
  var timestamp = String(Math.floor((nowMs || Date.now()) / 1000));
  var nonce = Utilities.getUuid().replace(/-/g, '');
  var digest = spillHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8));
  var base = timestamp + '\n' + nonce + '\n' + 'POST' + '\n' + SPILL_API_PATH + '\n' + digest;
  var signature = spillBase64Url_(Utilities.computeHmacSha256Signature(base, secret, Utilities.Charset.UTF_8));
  return {
    'X-SPILL-Key-Id': keyId,
    'X-SPILL-Timestamp': timestamp,
    'X-SPILL-Nonce': nonce,
    'X-SPILL-Signature': signature,
    // Caller identification (the owner, 11 December 2026): this project's script ID, so the
    // backend can name the calling script instead of guessing from its cadence.
    'X-Badger-Caller-Id': ScriptApp.getScriptId(),
  };
}

function spillBackoffMs_(attempt) {
  return Math.min(8000, 1000 * Math.pow(2, attempt - 1));
}

/* Never let an address or a long stack reach a log line or the backend's error column. */
function spillSafeError_(err) {
  var message = String(err && err.message ? err.message : err || 'error');
  message = message.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[address]');
  return message.length > 300 ? message.slice(0, 297) + '…' : message;
}

/**
 * POST { op, ...payload } and return the parsed reply ({ ok: true, ... } or { ok: false, code, ... }).
 * Throws only when the credential is refused (401), the reply is unreadable, or the backend stays
 * unavailable after the retries.
 */
function spillCall_(op, payload, options) {
  var opts = options || {};
  var cred = spillCredentials_();
  var body = JSON.stringify(Object.assign({op: op}, payload || {}));
  var attempts = opts.attempts || SPILL_API_ATTEMPTS;
  var lastError = '';
  for (var attempt = 1; attempt <= attempts; attempt += 1) {
    var response = null;
    try {
      response = UrlFetchApp.fetch(cred.base + SPILL_API_PATH, {
        method: 'post',
        contentType: 'application/json; charset=utf-8',
        payload: body,
        headers: spillSignedHeaders_(cred.keyId, cred.secret, body),
        muteHttpExceptions: true,
        followRedirects: false,
      });
    } catch (err) {
      lastError = 'network: ' + spillSafeError_(err);
      if (attempt < attempts) Utilities.sleep(spillBackoffMs_(attempt));
      continue;
    }
    var code = response.getResponseCode();
    if (code >= 500) {
      lastError = 'HTTP ' + code;
      if (attempt < attempts) Utilities.sleep(spillBackoffMs_(attempt));
      continue;
    }
    if (code === 401) {
      // The backend refuses in JSON. Anything else came from in front of it: a site behind a sign-in
      // (Netlify's Visitor access), which no script can pass, so the key is not the thing to change.
      var refusal = null;
      try { refusal = JSON.parse(response.getContentText() || ''); } catch (e) { refusal = null; }
      if (!refusal || typeof refusal !== 'object') {
        throw new Error('The SPILL site at ' + cred.base + ' answered "' + op + '" with a sign-in page, not the backend: the site is protected (Netlify › Visitor access), and Apps Script cannot sign in. Let production deploys through, or set SPILL_API_BASE to an address that is not protected.');
      }
      throw new Error('The SPILL backend refused this project\'s credential for "' + op + '". Check SPILL_KEY_ID, SPILL_KEY_SECRET, the key\'s scopes and the clock.');
    }
    var parsed = null;
    try { parsed = JSON.parse(response.getContentText() || '{}'); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') throw new Error('The SPILL backend returned an unreadable reply to "' + op + '" (HTTP ' + code + ').');
    parsed.httpStatus = code;
    return parsed;
  }
  throw new Error('The SPILL backend is unavailable for "' + op + '" after ' + attempts + ' attempts (' + lastError + ').');
}

/* Tell the backend this project is alive and which triggers it has; shown on Operations › Health. */
function spillHeartbeat_(project, version, triggers) {
  return spillCall_('sync.heartbeat', {project: project, version: version, triggers: triggers || []}, {attempts: 1});
}

function spillTriggerCounts_() {
  var counts = {};
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var h = t.getHandlerFunction();
    counts[h] = (counts[h] || 0) + 1;
  });
  return Object.keys(counts).sort().map(function (h) { return {handler: h, count: counts[h]}; });
}
