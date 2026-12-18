/* A fake OpenID Connect provider for tests (multi-campus Phase 2, W2): a discovery document,
 * an authorize endpoint that signs in whoever login_hint names (the picker a real provider
 * shows, reduced to a parameter), a token endpoint that checks the PKCE verifier, and RS256
 * ID tokens signed with a key it publishes at its JWKS endpoint. It stands in for a campus's
 * Google Workspace or Microsoft 365 in unit tests, and for the test IdP in the Phase 2
 * staging proof. No database.
 *
 *   const fake = await startFakeOidc({ users: [{ sub, email, name, hd }], clientId });
 *   fake.url                 the issuer
 *   fake.tokenFor(user, extra)  a signed ID token with claims overridden — tamper tests
 */

import http from "node:http";
import crypto from "node:crypto";

export async function startFakeOidc({ users = [], clientId = "spill-test" } = {}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  jwk.kid = "fake-oidc-1";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const byEmail = new Map(users.map((u) => [String(u.email).toLowerCase(), u]));
  const codes = new Map();
  let base = "";

  const sign = (claims) => {
    const head = Buffer.from(JSON.stringify({ alg: "RS256", kid: "fake-oidc-1", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
    const sig = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${body}`), privateKey).toString("base64url");
    return `${head}.${body}.${sig}`;
  };
  const claimsFor = (user, extra = {}) => {
    const now = Math.floor(Date.now() / 1000);
    return { iss: base, sub: user.sub, aud: clientId, exp: now + 600, iat: now,
      email: user.email, email_verified: user.emailVerified !== false, name: user.name || "",
      ...(user.hd ? { hd: user.hd } : {}), ...(user.tid ? { tid: user.tid } : {}),
      ...(user.oid ? { oid: user.oid } : {}),
      ...(user.preferredUsername ? { preferred_username: user.preferredUsername } : {}), ...extra };
  };

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, base || "http://127.0.0.1");
    const json = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "GET" && u.pathname === "/.well-known/openid-configuration") {
      return json(200, { issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`,
        jwks_uri: `${base}/jwks`, response_types_supported: ["code"], subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"], scopes_supported: ["openid", "email", "profile"] });
    }
    if (req.method === "GET" && u.pathname === "/jwks") return json(200, { keys: [jwk] });
    if (req.method === "GET" && u.pathname === "/authorize") {
      const q = u.searchParams;
      const user = byEmail.get(String(q.get("login_hint") || "").toLowerCase()) || users[0];
      if (!user || q.get("client_id") !== clientId || q.get("response_type") !== "code") return json(400, { error: "invalid_request" });
      const code = crypto.randomBytes(18).toString("base64url");
      codes.set(code, { user, nonce: q.get("nonce"), challenge: q.get("code_challenge") });
      const back = new URL(String(q.get("redirect_uri") || ""));
      back.searchParams.set("code", code);
      back.searchParams.set("state", q.get("state") || "");
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (req.method === "POST" && u.pathname === "/token") {
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const form = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
      const rec = codes.get(form.get("code") || "");
      if (!rec) return json(400, { error: "invalid_grant" });
      codes.delete(form.get("code") || "");
      const challenge = crypto.createHash("sha256").update(form.get("code_verifier") || "").digest("base64url");
      if (challenge !== rec.challenge) return json(400, { error: "invalid_grant" });
      return json(200, { access_token: "fake-access", token_type: "Bearer", expires_in: 600,
        id_token: sign(claimsFor(rec.user, { nonce: rec.nonce })) });
    }
    res.writeHead(404, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: "not_found" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  return { url: base, sign, claimsFor, tokenFor: (user, extra) => sign(claimsFor(user, extra)),
    async close() { await new Promise((r) => server.close(r)); } };
}
