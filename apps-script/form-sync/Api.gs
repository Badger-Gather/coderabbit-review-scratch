/**
 * Signed calls to the Connect backend — the same scheme as Badger SPILL's service door and
 * the public website's, byte for byte (netlify/lib/form-sync-service.mjs):
 *
 *   signature = base64url(HMAC-SHA256(secret,
 *                 timestamp \n nonce \n "POST" \n "/api" \n hex(SHA-256(body))))
 *
 * carried in x-public-key-id / x-public-timestamp / x-public-nonce / x-public-signature,
 * under this project's own keyring (Connect's FORM_SYNC_SERVICE_KEYS), so a key for one
 * door opens nothing at another. A retry re-signs with a fresh nonce and timestamp but
 * sends the SAME body, so an event id inside the body is never re-minted by a retry. Only
 * network failures and HTTP 5xx are retried; a refusal is final.
 */

var CONNECT_API_ATTEMPTS = 3;

function connectCredentials_() {
  var props = PropertiesService.getScriptProperties();
  var base = String(props.getProperty(CONNECT_PROP.API_BASE) || '').replace(/\/+$/, '');
  var keyId = String(props.getProperty(CONNECT_PROP.KEY_ID) || '');
  var secret = String(props.getProperty(CONNECT_PROP.KEY_SECRET) || '');
  var missing = [];
  if (!/^https:\/\/[^\s/]+$/.test(base) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) missing.push(CONNECT_PROP.API_BASE);
  if (!keyId) missing.push(CONNECT_PROP.KEY_ID);
  if (secret.length < 32) missing.push(CONNECT_PROP.KEY_SECRET);
  if (missing.length) {
    throw new Error('Connect form sync is not configured: set the Script Properties ' + missing.join(', ') + ' (see SETUP.md).');
  }
  return {base: base, keyId: keyId, secret: secret};
}

function connectHex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function connectBase64Url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function connectSignedHeaders_(keyId, secret, body, nowMs) {
  var timestamp = String(Math.floor((nowMs || Date.now()) / 1000));
  var nonce = Utilities.getUuid().replace(/-/g, '');
  var digest = connectHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, body, Utilities.Charset.UTF_8));
  var base = timestamp + '\n' + nonce + '\n' + 'POST' + '\n' + CONNECT_SYNC.API_PATH + '\n' + digest;
  var signature = connectBase64Url_(Utilities.computeHmacSha256Signature(base, secret, Utilities.Charset.UTF_8));
  return {
    'X-Public-Key-Id': keyId,
    'X-Public-Timestamp': timestamp,
    'X-Public-Nonce': nonce,
    'X-Public-Signature': signature,
  };
}

function connectBackoffMs_(attempt) {
  return Math.min(8000, 1000 * Math.pow(2, attempt - 1));
}

/* Never let an address or a long stack reach a log line or the status tab. */
function connectSafeError_(err) {
  var message = String(err && err.message ? err.message : err || 'error');
  message = message.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[address]');
  return message.length > 300 ? message.slice(0, 297) + '…' : message;
}

/**
 * POST { action: "formSyncPush", events } and return the parsed reply. Throws only when the
 * credential is refused (401), the reply is unreadable, or the backend stays unavailable
 * after the retries.
 */
function connectPush_(events) {
  var cred = connectCredentials_();
  var body = JSON.stringify({action: CONNECT_SYNC.ACTION, events: events, callerId: ScriptApp.getScriptId()});
  var lastError = '';
  for (var attempt = 1; attempt <= CONNECT_API_ATTEMPTS; attempt += 1) {
    var response = null;
    try {
      response = UrlFetchApp.fetch(cred.base + CONNECT_SYNC.API_PATH, {
        method: 'post',
        contentType: 'application/json; charset=utf-8',
        payload: body,
        headers: connectSignedHeaders_(cred.keyId, cred.secret, body),
        muteHttpExceptions: true,
        followRedirects: false,
      });
    } catch (err) {
      lastError = 'network: ' + connectSafeError_(err);
      if (attempt < CONNECT_API_ATTEMPTS) Utilities.sleep(connectBackoffMs_(attempt));
      continue;
    }
    var code = response.getResponseCode();
    if (code >= 500) {
      lastError = 'HTTP ' + code;
      if (attempt < CONNECT_API_ATTEMPTS) Utilities.sleep(connectBackoffMs_(attempt));
      continue;
    }
    if (code === 401 || code === 403 || code === 404) {
      var refusal = null;
      try { refusal = JSON.parse(response.getContentText() || ''); } catch (e) { refusal = null; }
      if (!refusal || typeof refusal !== 'object') {
        throw new Error('The Connect site at ' + cred.base + ' answered with a sign-in page, not the backend: the site is protected, and Apps Script cannot sign in.');
      }
      throw new Error('Connect refused this project\'s credential. Check CONNECT_KEY_ID, CONNECT_KEY_SECRET and the clock.');
    }
    var parsed = null;
    try { parsed = JSON.parse(response.getContentText() || '{}'); } catch (e) { parsed = null; }
    if (!parsed || typeof parsed !== 'object') throw new Error('Connect returned an unreadable reply (HTTP ' + code + ').');
    parsed.httpStatus = code;
    return parsed;
  }
  throw new Error('Connect is unavailable after ' + CONNECT_API_ATTEMPTS + ' attempts (' + lastError + ').');
}
