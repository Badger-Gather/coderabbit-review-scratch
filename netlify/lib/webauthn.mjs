/* netlify/lib/webauthn.mjs — WEBAUTHN VERIFICATION ON NODE'S BUILT-IN CRYPTO, 13 November 2026.
 *
 * WHY NO LIBRARY. Nicholas's decision of 13 November 2026 built passkeys natively in Connect
 * (QUEUE.md PASSKEYS), reversing the Auth0 route. The repo's posture is few dependencies and
 * `npm audit` at 0, and the part of WebAuthn a server must implement is small and fixed: decode
 * the authenticator's CBOR, read the authenticator data, and check one signature with Node's
 * crypto against the stored COSE public key. That is what this file is — a CBOR reader,
 * the authenticator-data and attestation parsers, a COSE-to-JWK conversion, and the two
 * signature checks (registration's attestation, authentication's assertion). It performs no
 * ceremony state of its own: challenges, counters and accounts live in
 * netlify/actions/passkeys.mjs, which calls these functions and makes every refusal.
 *
 * WHAT IS DELIBERATELY NOT SUPPORTED, and why that is safe here. Attestation is requested as
 * "none" (the ceremonies ask for no attestation), so the formats a browser can answer with are
 * "none" and "packed" self-attestation; both are verified below ("packed" carries a signature
 * by the credential's own key — or, when a certificate chain is present, by its leaf — over the
 * same bytes an assertion signs). Any other format is refused rather than half-verified.
 * Indefinite-length CBOR is refused: nothing an authenticator legitimately sends in these two
 * ceremonies needs it, and a reader that accepts it accepts a second grammar for no benefit.
 * Algorithms: ES256 (the platform-authenticator algorithm, and the one the ceremonies offer
 * first), RS256 and EdDSA, converted from COSE through JWK, which Node verifies natively.
 */
import crypto from "node:crypto";

/* ------------------------------------------------------------ base64url */
export function b64urlEncode(buf) {
  return Buffer.from(buf).toString("base64url");
}
/* A strict-enough decode for values a browser sent: the alphabet is checked, because
   Buffer.from(..., "base64url") silently skips characters outside it, and a credential id or
   signature with a skipped character in it is a different value than the one that was sent. */
export function b64urlDecode(str) {
  const s = String(str == null ? "" : str);
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("webauthn: bad base64url");
  return Buffer.from(s, "base64url");
}
export function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest();
}

/* ------------------------------------------------------------ CBOR reader
   The subset authenticator data uses: unsigned/negative integers, byte and text strings,
   arrays, maps (returned as Map, because COSE keys are integers and a plain object would
   stringify them), booleans and null, and floats (present in some attestation statements).
   Tags are skipped over. Indefinite lengths and duplicate map keys are refused. */
export function cborDecode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  let pos = 0;
  const readByte = () => {
    if (pos >= buf.length) throw new Error("webauthn: cbor overrun");
    return buf[pos++];
  };
  const readN = (n) => {
    if (pos + n > buf.length) throw new Error("webauthn: cbor overrun");
    const out = buf.subarray(pos, pos + n);
    pos += n;
    return out;
  };
  const argument = (ai) => {
    if (ai < 24) return ai;
    if (ai === 24) return readByte();
    if (ai === 25) return readN(2).readUInt16BE(0);
    if (ai === 26) return readN(4).readUInt32BE(0);
    if (ai === 27) {
      const v = readN(8).readBigUInt64BE(0);
      if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("webauthn: cbor integer too large");
      return Number(v);
    }
    throw new Error("webauthn: cbor indefinite or reserved length");
  };
  function decode() {
    const first = readByte();
    const major = first >> 5;
    const ai = first & 0x1f;
    if (major === 0) return argument(ai);
    if (major === 1) return -1 - argument(ai);
    if (major === 2) return Buffer.from(readN(argument(ai)));
    if (major === 3) return readN(argument(ai)).toString("utf8");
    if (major === 4) {
      const n = argument(ai);
      const arr = new Array(n);
      for (let i = 0; i < n; i++) arr[i] = decode();
      return arr;
    }
    if (major === 5) {
      const n = argument(ai);
      const map = new Map();
      for (let i = 0; i < n; i++) {
        const k = decode();
        if (map.has(k)) throw new Error("webauthn: cbor duplicate map key");
        map.set(k, decode());
      }
      return map;
    }
    if (major === 6) { argument(ai); return decode(); /* a tag: its value, untagged */ }
    /* major 7 — simple values and floats */
    if (ai === 20) return false;
    if (ai === 21) return true;
    if (ai === 22) return null;
    if (ai === 23) return undefined;
    if (ai === 25) {
      const h = readN(2).readUInt16BE(0);
      const sign = (h & 0x8000) ? -1 : 1;
      const exp = (h >> 10) & 0x1f;
      const frac = h & 0x3ff;
      if (exp === 0) return sign * (frac / 1024) * Math.pow(2, -14);
      if (exp === 31) return frac ? NaN : sign * Infinity;
      return sign * (1 + frac / 1024) * Math.pow(2, exp - 15);
    }
    if (ai === 26) return readN(4).readFloatBE(0);
    if (ai === 27) return readN(8).readDoubleBE(0);
    throw new Error("webauthn: cbor simple value not supported");
  }
  const value = decode();
  if (pos !== buf.length) throw new Error("webauthn: cbor trailing bytes");
  return value;
}

/* ------------------------------------------------------------ authenticator data
   rpIdHash (32) · flags (1) · signCount (4, big-endian) · then, when the AT flag is set,
   the attested credential data: AAGUID (16) · credential id length (2) · credential id ·
   the COSE public key (CBOR, running to the end of the buffer in these ceremonies — no
   authenticator extensions are requested, so none follow it). */
export function parseAuthenticatorData(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || []);
  if (b.length < 37) throw new Error("webauthn: authenticator data too short");
  const out = {
    rpIdHash: Buffer.from(b.subarray(0, 32)),
    flags: b[32],
    signCount: b.readUInt32BE(33),
    userPresent: !!(b[32] & 0x01),
    userVerified: !!(b[32] & 0x04),
    /* The backup flags (migration 056, V-14): BE says the credential MAY be backed up
       (synced) at all — false for a hardware key — and BS says it currently IS. Both are
       reported here for the caller to STORE; no verification in this file reads them, and
       an authenticator is never refused over either. */
    backupEligible: !!(b[32] & 0x08),
    backupState: !!(b[32] & 0x10),
    hasAttestedCredentialData: !!(b[32] & 0x40),
    hasExtensions: !!(b[32] & 0x80),
    attested: null,
    raw: b,
  };
  if (out.hasAttestedCredentialData) {
    if (b.length < 55) throw new Error("webauthn: attested credential data too short");
    const credIdLen = b.readUInt16BE(53);
    const credIdStart = 55;
    const credIdEnd = credIdStart + credIdLen;
    if (credIdEnd > b.length) throw new Error("webauthn: credential id overrun");
    out.attested = {
      aaguid: Buffer.from(b.subarray(37, 53)),
      credentialId: Buffer.from(b.subarray(credIdStart, credIdEnd)),
      publicKeyCose: Buffer.from(b.subarray(credIdEnd)),
      publicKey: cborDecode(b.subarray(credIdEnd)),
    };
  }
  return out;
}

/* The attestation object a registration answers with: { fmt, authData, attStmt }. */
export function parseAttestationObject(buf) {
  const obj = cborDecode(buf);
  if (!(obj instanceof Map)) throw new Error("webauthn: attestation object is not a map");
  const fmt = obj.get("fmt");
  const authData = obj.get("authData");
  const attStmt = obj.get("attStmt");
  if (typeof fmt !== "string" || !Buffer.isBuffer(authData)) throw new Error("webauthn: attestation object incomplete");
  return { fmt, authData, attStmt: attStmt instanceof Map ? attStmt : new Map() };
}

/* ------------------------------------------------------------ COSE keys
   A COSE key is a map with integer keys: 1 = kty, 3 = alg, and per family: EC2 (kty 2)
   carries -1 = curve, -2 = x, -3 = y; RSA (kty 3) carries -1 = n, -2 = e; OKP (kty 1)
   carries -1 = curve, -2 = x. JWK is the shape Node's createPublicKey takes directly. */
export const COSE_ALG = { ES256: -7, RS256: -257, EdDSA: -8 };
export function coseKeyToJwk(cose) {
  if (!(cose instanceof Map)) throw new Error("webauthn: cose key is not a map");
  const kty = cose.get(1);
  if (kty === 2) {
    const crv = cose.get(-1);
    const name = crv === 1 ? "P-256" : crv === 2 ? "P-384" : crv === 3 ? "P-521" : "";
    if (!name) throw new Error("webauthn: unsupported EC curve");
    const x = cose.get(-2), y = cose.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y)) throw new Error("webauthn: EC key incomplete");
    return { kty: "EC", crv: name, x: b64urlEncode(x), y: b64urlEncode(y) };
  }
  if (kty === 3) {
    const n = cose.get(-1), e = cose.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) throw new Error("webauthn: RSA key incomplete");
    return { kty: "RSA", n: b64urlEncode(n), e: b64urlEncode(e) };
  }
  if (kty === 1) {
    const crv = cose.get(-1);
    const x = cose.get(-2);
    if (crv !== 6 || !Buffer.isBuffer(x)) throw new Error("webauthn: unsupported OKP key");
    return { kty: "OKP", crv: "Ed25519", x: b64urlEncode(x) };
  }
  throw new Error("webauthn: unsupported key type");
}
function keyObjectFromCose(cose) {
  return crypto.createPublicKey({ format: "jwk", key: coseKeyToJwk(cose) });
}
/* An ECDSA signature as an authenticator actually sends it: DER-encoded (a SEQUENCE of the
   two INTEGERs r and s), per CTAP — browsers pass those bytes through untouched, in
   assertions and in packed attestations alike. Converted here to the raw r‖s form Node
   calls ieee-p1363. Returns null for anything that is not well-formed DER of the expected
   part length, so a raw signature falls through to be tried as it stands. */
function derToP1363(sig, partLen) {
  if (sig.length < 8 || sig[0] !== 0x30) return null;
  let off = 1;
  let len = sig[off++];
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 2) return null;
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + sig[off++];
  }
  if (off + len !== sig.length) return null;
  const readInt = () => {
    if (sig[off++] !== 0x02) return null;
    const l = sig[off++];
    if ((l & 0x80) || l === 0 || l > partLen + 1) return null;
    let v = sig.subarray(off, off + l); off += l;
    if (v.length === partLen + 1) { if (v[0] !== 0) return null; v = v.subarray(1); }
    const out = Buffer.alloc(partLen);
    v.copy(out, partLen - v.length);
    return out;
  };
  const r = readInt(); if (!r) return null;
  const s = readInt(); if (!s) return null;
  if (off !== sig.length) return null;
  return Buffer.concat([r, s]);
}
/* Verify one signature over `data` with a COSE key, under the algorithm the key declares
   (map key 3) or the one given. ECDSA signatures are tried as they arrive and, when they
   are DER-encoded as authenticators send them, after conversion to the raw form; RSA is
   PKCS#1 v1.5 with SHA-256; Ed25519 takes no hash. */
export function verifyWithCoseKey(cose, data, signature, algOverride) {
  const alg = Number(algOverride != null ? algOverride : cose.get(3));
  const key = keyObjectFromCose(cose);
  const sig = Buffer.isBuffer(signature) ? signature : Buffer.from(signature || []);
  if (alg === COSE_ALG.ES256 || alg === -35 || alg === -36) {
    const hash = alg === COSE_ALG.ES256 ? "sha256" : alg === -35 ? "sha384" : "sha512";
    if (crypto.verify(hash, data, { key, dsaEncoding: "ieee-p1363" }, sig)) return true;
    const raw = derToP1363(sig, alg === COSE_ALG.ES256 ? 32 : alg === -35 ? 48 : 66);
    return !!raw && crypto.verify(hash, data, { key, dsaEncoding: "ieee-p1363" }, raw);
  }
  if (alg === COSE_ALG.RS256) {
    return crypto.verify("sha256", data, { key, padding: crypto.constants.RSA_PKCS1_PADDING }, sig);
  }
  if (alg === COSE_ALG.EdDSA) {
    return crypto.verify(null, data, key, sig);
  }
  throw new Error("webauthn: unsupported algorithm " + alg);
}

/* ------------------------------------------------------------ client data
   The JSON the browser's half of the ceremony signed over: its type, the challenge it
   answers (compared as the exact base64url string the server issued), and the origin —
   which must be this site's own, read off the request by the caller. */
export function checkClientData(clientDataJSON, { type, challenge, origin }) {
  let parsed;
  try { parsed = JSON.parse(Buffer.from(clientDataJSON || []).toString("utf8")); }
  catch { throw new Error("webauthn: client data is not JSON"); }
  if (!parsed || parsed.type !== type) throw new Error("webauthn: client data type");
  if (String(parsed.challenge || "") !== String(challenge || "")) throw new Error("webauthn: challenge mismatch");
  if (String(parsed.origin || "") !== String(origin || "")) throw new Error("webauthn: origin mismatch");
  return parsed;
}
export function checkRpId(authDataParsed, rpId) {
  const expect = sha256(Buffer.from(String(rpId || ""), "utf8"));
  if (!crypto.timingSafeEqual(expect, authDataParsed.rpIdHash)) throw new Error("webauthn: rp id mismatch");
}
function signedBytes(authDataRaw, clientDataJSON) {
  return Buffer.concat([Buffer.from(authDataRaw), sha256(Buffer.from(clientDataJSON || []))]);
}

/* ------------------------------------------------------------ the two verifications
   Registration: parse the attestation, check the client data, the RP id and the
   user-presence flag, and — for "packed" — the self-attestation signature. Answers the
   credential the action stores: its id, its COSE public key (the raw bytes, which are
   what later assertions are checked against), and the signature counter. */
export function verifyRegistration({ attestationObject, clientDataJSON, challenge, origin, rpId }) {
  const att = parseAttestationObject(attestationObject);
  checkClientData(clientDataJSON, { type: "webauthn.create", challenge, origin });
  const authData = parseAuthenticatorData(att.authData);
  checkRpId(authData, rpId);
  if (!authData.userPresent) throw new Error("webauthn: user presence not set");
  if (!authData.hasAttestedCredentialData || !authData.attested) throw new Error("webauthn: no attested credential");
  if (att.fmt === "packed") {
    const sig = att.attStmt.get("sig");
    if (!Buffer.isBuffer(sig)) throw new Error("webauthn: packed attestation without a signature");
    const x5c = att.attStmt.get("x5c");
    const data = signedBytes(att.authData, clientDataJSON);
    if (Array.isArray(x5c) && x5c.length && Buffer.isBuffer(x5c[0])) {
      const cert = new crypto.X509Certificate(x5c[0]);
      const alg = Number(att.attStmt.get("alg"));
      if (alg === COSE_ALG.RS256) {
        if (!crypto.verify("sha256", data, { key: cert.publicKey, padding: crypto.constants.RSA_PKCS1_PADDING }, sig)) {
          throw new Error("webauthn: attestation signature");
        }
      } else if (alg === COSE_ALG.EdDSA) {
        if (!crypto.verify(null, data, cert.publicKey, sig)) throw new Error("webauthn: attestation signature");
      } else if (!crypto.verify(alg === -35 ? "sha384" : alg === -36 ? "sha512" : "sha256", data, { key: cert.publicKey, dsaEncoding: "ieee-p1363" }, sig)) {
        throw new Error("webauthn: attestation signature");
      }
    } else if (!verifyWithCoseKey(authData.attested.publicKey, data, sig, att.attStmt.get("alg"))) {
      throw new Error("webauthn: attestation signature");
    }
  } else if (att.fmt !== "none") {
    throw new Error("webauthn: attestation format not accepted: " + att.fmt);
  }
  return {
    credentialId: authData.attested.credentialId,
    publicKeyCose: authData.attested.publicKeyCose,
    signCount: authData.signCount,
    userVerified: authData.userVerified,
    /* The record the later pass keeps (migration 056): the authenticator's AAGUID, as
       base64url text (V-15 — it was parsed into attested.aaguid and dropped until now);
       the backup flags from this ceremony's own authenticator data (V-14); and the
       algorithm the attested key DECLARES (COSE map key 3), answered so the caller can
       hold the key to the algorithms its options offered (V-8) — this file verifies a
       packed signature under whatever the key declares, but OFFERING is the caller's
       policy, so the parity refusal is the caller's too. NaN when the key declares none. */
    aaguid: b64urlEncode(authData.attested.aaguid),
    backupEligible: authData.backupEligible,
    backupState: authData.backupState,
    publicKeyAlg: Number(authData.attested.publicKey.get(3)),
  };
}
/* Authentication: check the client data, the RP id and the user-presence flag, then the
   assertion signature against the stored COSE key. The signature counter is answered for
   the caller to compare with the stored one — the refusal is the action's, because the
   action owns what happens to the account when it trips. */
export function verifyAuthentication({ authenticatorData, clientDataJSON, signature, challenge, origin, rpId, publicKeyCose }) {
  checkClientData(clientDataJSON, { type: "webauthn.get", challenge, origin });
  const authData = parseAuthenticatorData(authenticatorData);
  checkRpId(authData, rpId);
  if (!authData.userPresent) throw new Error("webauthn: user presence not set");
  const cose = cborDecode(Buffer.isBuffer(publicKeyCose) ? publicKeyCose : Buffer.from(publicKeyCose || []));
  const data = signedBytes(authenticatorData, clientDataJSON);
  if (!verifyWithCoseKey(cose, data, signature)) throw new Error("webauthn: assertion signature");
  /* backupState rides back with the counter (migration 056, V-14): an assertion reports
     whether the credential is currently backed up, and a credential can stop — or start —
     being synced after enrolment, so the caller refreshes the stored bit beside the count.
     backupEligible is answered for completeness; an assertion cannot change it in
     practice, and the caller stores the registration's value, not this one. */
  return { signCount: authData.signCount, userVerified: authData.userVerified,
           backupEligible: authData.backupEligible, backupState: authData.backupState };
}

/* A fresh ceremony challenge: 32 random bytes, answered as the base64url the client data
   will carry, and the hex SHA-256 under which the challenge row is keyed — the challenge
   itself is never stored. */
export function makeChallenge() {
  const raw = crypto.randomBytes(32);
  return { challenge: b64urlEncode(raw), hash: sha256(raw).toString("hex") };
}
/* The WebAuthn user handle for an account: a stable value that is not the address itself,
   so a member who changes address keeps one identity to their authenticators.
   THE LEGACY HANDLE, kept for one job (migration 056, V-16/V-19): a credential registered
   before handles were stored holds none on its row, and this derivation — a hash of the
   address — is the handle its options issued, so it remains the value such a credential's
   assertions are checked against. New registrations mint a random opaque handle instead
   (netlify/actions/passkeys.mjs) and store it on the credential; nothing new is derived
   from an address. */
export function userHandleFor(username) {
  return b64urlEncode(sha256(Buffer.from(String(username || ""), "utf8")));
}
