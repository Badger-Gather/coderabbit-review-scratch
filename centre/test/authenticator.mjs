/* A synthetic authenticator for the centre's passkey ceremonies: a real
 * ES256 keypair signing real WebAuthn shapes (attestation "none",
 * assertions over the real authenticator data), the way Connect's own
 * passkey suite builds its own. The rpId and origin are the loopback
 * console's, which the tests address. Shared by the centre suites. */
import crypto from "node:crypto";

function cborHead(major, n) {
  const m = major << 5;
  if (n < 24) return Buffer.from([m | n]);
  if (n < 256) return Buffer.from([m | 24, n]);
  if (n < 65536) { const b = Buffer.alloc(3); b[0] = m | 25; b.writeUInt16BE(n, 1); return b; }
  const b = Buffer.alloc(5); b[0] = m | 26; b.writeUInt32BE(n, 1); return b;
}
function cborEnc(v) {
  if (typeof v === "number") return v >= 0 ? cborHead(0, v) : cborHead(1, -1 - v);
  if (Buffer.isBuffer(v)) return Buffer.concat([cborHead(2, v.length), v]);
  if (typeof v === "string") { const b = Buffer.from(v, "utf8"); return Buffer.concat([cborHead(3, b.length), b]); }
  if (Array.isArray(v)) return Buffer.concat([cborHead(4, v.length), ...v.map(cborEnc)]);
  if (v instanceof Map) { const parts = [cborHead(5, v.size)]; for (const [k, val] of v) parts.push(cborEnc(k), cborEnc(val)); return Buffer.concat(parts); }
  throw new Error("cborEnc: unsupported value");
}
export const TEST_RP = "localhost";
export const TEST_ORIGIN = "http://localhost:8921";
export const HOST_HEADERS = { host: "localhost:8921" };

export class TestAuthenticator {
  constructor() {
    const pair = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.priv = pair.privateKey;
    const jwk = pair.publicKey.export({ format: "jwk" });
    this.credId = crypto.randomBytes(32);
    this.id = this.credId.toString("base64url");
    this.cose = cborEnc(new Map([[1, 2], [3, -7], [-1, 1],
      [-2, Buffer.from(jwk.x, "base64url")], [-3, Buffer.from(jwk.y, "base64url")]]));
    this.counter = 0;
  }
  authData(flags, counter, attested) {
    const count = Buffer.alloc(4); count.writeUInt32BE(counter, 0);
    const parts = [crypto.createHash("sha256").update(TEST_RP).digest(), Buffer.from([flags]), count];
    if (attested) {
      const len = Buffer.alloc(2); len.writeUInt16BE(this.credId.length, 0);
      parts.push(Buffer.alloc(16), len, this.credId, this.cose);
    }
    return Buffer.concat(parts);
  }
  register(challenge) {
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin: TEST_ORIGIN, crossOrigin: false }));
    const attestationObject = cborEnc(new Map([["fmt", "none"], ["authData", this.authData(0x45, 0, true)], ["attStmt", new Map()]]));
    return { id: this.id, rawId: this.id, type: "public-key",
      response: { attestationObject: attestationObject.toString("base64url"), clientDataJSON: clientDataJSON.toString("base64url"), transports: ["internal"] } };
  }
  assert(challenge, { counter, userHandle = "" } = {}) {
    this.counter = counter !== undefined ? counter : this.counter + 1;
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin: TEST_ORIGIN, crossOrigin: false }));
    const authData = this.authData(0x05, this.counter, false);
    const signature = crypto.sign("sha256", Buffer.concat([authData, crypto.createHash("sha256").update(clientDataJSON).digest()]),
      { key: this.priv, dsaEncoding: "ieee-p1363" });
    return { id: this.id, rawId: this.id, type: "public-key",
      response: { authenticatorData: authData.toString("base64url"), clientDataJSON: clientDataJSON.toString("base64url"), signature: signature.toString("base64url"), userHandle } };
  }
}

/* Sign in with a starting password, change it, sign in again: the cookie of
 * a ready admin. */
export async function readyCookie(call, email, startPw, ownPw) {
  const s = await call({ action: "centre.signin", email, password: startPw });
  const c1 = s.setCookie.split(";")[0];
  await call({ action: "centre.password", current: startPw, next: ownPw }, c1);
  const s2 = await call({ action: "centre.signin", email, password: ownPw });
  return s2.setCookie.split(";")[0];
}

export async function enrol(call, cookie, auth) {
  const opts = await call({ action: "centre.passkeys.registerOptions" }, cookie);
  if (opts.status !== 200) throw new Error(`registerOptions: ${JSON.stringify(opts.json)}`);
  const fin = await call({ action: "centre.passkeys.registerFinish", credential: auth.register(opts.json.publicKey.challenge) }, cookie);
  if (fin.status !== 200) throw new Error(`registerFinish: ${JSON.stringify(fin.json)}`);
  return fin;
}

/* Run one verified act end to end: ask for its challenge, answer it, send
 * the act with the assertion riding on it. */
export async function verified(call, cookie, auth, act, params) {
  const opts = await call({ action: "centre.verify.options", act, params }, cookie);
  if (opts.status !== 200) throw new Error(`verify.options for ${act}: ${JSON.stringify(opts.json)}`);
  const assertion = auth.assert(opts.json.publicKey.challenge);
  return call({ action: act, ...params, assertion }, cookie);
}
