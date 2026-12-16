/* The fallback database door: the deployed branch of netlify/lib/db.mjs, off Netlify.
 * Run:  node --test ops/db-fallback.test.mjs
 *
 * Finding F3 of the fallback rehearsal (28 November 2026): Connect called getDatabase()
 * with no arguments, and that call finds its configuration only inside Netlify's runtime.
 * Anywhere else it throws MissingDatabaseConnectionError — even with a connection string
 * sitting in NETLIFY_DATABASE_URL — so as shipped, Connect could not run against a
 * fallback database at all. The rehearsal proved the documented form,
 * getDatabase({ connectionString }), against a restored fallback database on a scratch
 * copy; this suite pins the line that landed in the repo.
 *
 * The database here is a stub that speaks just enough of the Postgres wire protocol —
 * the startup exchange, the simple and extended query flows, one int4 column — for the
 * real pg driver to complete a round trip. No server to install, no network, nothing
 * real at the other end: the stub exists only at the address the connection string
 * names, so a returned row is proof the module dialled that address.
 *
 * The second case is the parity guard. With no string configured, the module must still
 * defer to Netlify's own configuration exactly as before — the same
 * MissingDatabaseConnectionError the no-argument call has always thrown off-platform.
 * On Netlify, NETLIFY_DATABASE_URL is not a project variable (docs/DECISIONS.md), so
 * the deployed call stays the no-argument one.
 */

/* The local mode is decided at module load, so the environment is settled before
 * db.mjs is imported anywhere below. */
delete process.env.BSI_LOCAL_DB;
const SAVED_URL = process.env.NETLIFY_DATABASE_URL;
delete process.env.NETLIFY_DATABASE_URL;

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";

/* ---------- the wire stub ---------- */

const msg = (type, body) => {
  const b = Buffer.alloc(5 + body.length);
  b.write(type, 0, "ascii");
  b.writeInt32BE(body.length + 4, 1);
  body.copy(b, 5);
  return b;
};
const cstr = (s) => Buffer.concat([Buffer.from(s, "utf8"), Buffer.from([0])]);
const i16 = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b; };
const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; };
const rowDescription = () => msg("T", Buffer.concat([
  i16(1), cstr("one"), i32(0), i16(0), i32(23), i16(4), i32(-1), i16(0),
]));
const dataRow = () => { const v = Buffer.from("1"); return msg("D", Buffer.concat([i16(1), i32(v.length), v])); };
const ready = () => msg("Z", Buffer.from("I"));
const commandComplete = () => msg("C", cstr("SELECT 1"));

function startStub() {
  const sockets = new Set();
  const server = net.createServer((sock) => {
    sockets.add(sock);
    sock.on("close", () => sockets.delete(sock));
    let buf = Buffer.alloc(0);
    let started = false;
    let parseParams = 0;
    sock.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (!started) {
          if (buf.length < 8) return;
          const len = buf.readInt32BE(0);
          if (buf.length < len) return;
          const code = buf.readInt32BE(4);
          buf = buf.subarray(len);
          if (code === 80877103 || code === 80877104) { sock.write("N"); continue; }
          started = true;
          sock.write(Buffer.concat([
            msg("R", i32(0)),
            msg("S", Buffer.concat([cstr("server_version"), cstr("16.0")])),
            msg("S", Buffer.concat([cstr("client_encoding"), cstr("UTF8")])),
            msg("S", Buffer.concat([cstr("standard_conforming_strings"), cstr("on")])),
            msg("S", Buffer.concat([cstr("integer_datetimes"), cstr("on")])),
            msg("S", Buffer.concat([cstr("DateStyle"), cstr("ISO, MDY")])),
            msg("S", Buffer.concat([cstr("TimeZone"), cstr("UTC")])),
            msg("K", Buffer.concat([i32(4242), i32(12345678)])),
            ready(),
          ]));
          continue;
        }
        if (buf.length < 5) return;
        const type = String.fromCharCode(buf[0]);
        const len = buf.readInt32BE(1);
        if (buf.length < 1 + len) return;
        const body = buf.subarray(5, 1 + len);
        buf = buf.subarray(1 + len);
        if (type === "P") {
          const text = body.toString("utf8", 0, body.indexOf(0));
          const found = text.match(/\$\d+/g);
          parseParams = found ? new Set(found).size : 0;
          sock.write(msg("1", Buffer.alloc(0)));
        } else if (type === "B") {
          sock.write(msg("2", Buffer.alloc(0)));
        } else if (type === "D") {
          if (String.fromCharCode(body[0]) === "S") sock.write(Buffer.concat([msg("t", i16(parseParams)), rowDescription()]));
          else sock.write(rowDescription());
        } else if (type === "E") {
          sock.write(Buffer.concat([dataRow(), commandComplete()]));
        } else if (type === "S") {
          sock.write(ready());
        } else if (type === "H") {
          /* a flush asks for nothing */
        } else if (type === "Q") {
          sock.write(Buffer.concat([rowDescription(), dataRow(), commandComplete(), ready()]));
        } else if (type === "X") {
          sock.end();
          return;
        }
      }
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({
      port: server.address().port,
      close: () => new Promise((done) => {
        for (const s of sockets) s.destroy();
        server.close(() => done());
      }),
    }));
  });
}

/* ---------- the cases ---------- */

let stub = null;
before(async () => { stub = await startStub(); });
after(async () => {
  if (stub) await stub.close();
  if (SAVED_URL === undefined) delete process.env.NETLIFY_DATABASE_URL;
  else process.env.NETLIFY_DATABASE_URL = SAVED_URL;
});

test("with NETLIFY_DATABASE_URL set, the deployed branch connects to that database", { timeout: 30000 }, async () => {
  process.env.NETLIFY_DATABASE_URL = `postgres://proto:proto@127.0.0.1:${stub.port}/proto`;
  const { sql, pool } = await import("../netlify/lib/db.mjs");
  const rows = await sql`SELECT 1 AS one`;
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].one), 1);
  const p = await pool();
  assert.equal(p.options.connectionString, process.env.NETLIFY_DATABASE_URL);
  await p.end();
});

test("with no connection string configured, the module still defers to Netlify", { timeout: 30000 }, async () => {
  delete process.env.NETLIFY_DATABASE_URL;
  const { sql } = await import("../netlify/lib/db.mjs?case=no-string");
  await assert.rejects(sql`SELECT 1 AS one`, (e) => !!e && e.name === "MissingDatabaseConnectionError");
});
