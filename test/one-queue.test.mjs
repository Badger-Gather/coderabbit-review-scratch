/* One way out for mail (X Queue 4, 25 October 2026; CLAUDE.md rule 5). Read from the code, not trusted from memory:
 *   · only netlify/lib/mail/queue.mjs writes outbound_messages, and every enqueue() call passes a dedupe key;
 *   · no server or browser module carries a mail library or a mail service's address, and in Apps Script only the Mail
 *     Transport project sends (Outbound.gs);
 *   · no form is marked for Netlify Forms, so nothing confidential is mirrored there;
 *   · docs/COMMUNICATIONS-MATRIX.md › "Where each email is queued" lists exactly the enqueue() calls there are.
 * Each guard is also shown catching a seeded violation. */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";
import { parse as parseHtml } from "parse5";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (dir, exts) => {
  const out = [];
  const walk = (d) => { for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) { const r = `${d}/${e.name}`; if (e.isDirectory()) { if (e.name !== "node_modules") walk(r); } else if (exts.some((x) => e.name.endsWith(x))) out.push({ path: r, src: fs.readFileSync(path.join(ROOT, r), "utf8") }); } };
  walk(dir);
  return out;
};
const walkAst = (n, fn, fnName = "(top)") => {
  if (!n || typeof n.type !== "string") return;
  let name = fnName;
  if (n.type === "FunctionDeclaration" && n.id) name = n.id.name;
  if (n.type === "Property" && /Function/.test(n.value.type)) name = n.key.name || n.key.value;
  if (n.type === "VariableDeclarator" && n.init && /Function/.test(n.init.type)) name = n.id.name;
  fn(n, name);
  for (const k of Object.keys(n)) { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => walkAst(x, fn, name)); else if (v && typeof v.type === "string") walkAst(v, fn, name); }
};

const MAIL_LIBRARIES = /\b(nodemailer|emailjs|@sendgrid\/|mailgun|postmark|resend|@aws-sdk\/client-sesv?2?|smtp)\b/i;
const MAIL_HOSTS = /\b(api\.sendgrid\.com|api\.mailgun\.net|api\.postmarkapp\.com|api\.resend\.com|email\.[a-z0-9-]+\.amazonaws\.com|gmail\.googleapis\.com|smtp\.[a-z0-9-]+\.[a-z]{2,}[a-z0-9.-]*)\b/i;

/* What breaks the one-queue rule in a set of { path, src }: findings as strings. */
function mailFindings(server, browser, appsScript, pages) {
  const found = [];
  const calls = [];
  for (const f of server) {
    if (f.path !== "netlify/lib/mail/queue.mjs" && /INSERT\s+INTO\s+outbound_messages/i.test(f.src)) found.push(`${f.path}: writes outbound_messages outside the queue`);
    walkAst(acorn.parse(f.src, { ecmaVersion: "latest", sourceType: "module" }), (n, fnName) => {
      if ((n.type === "ImportDeclaration" || n.type === "ImportExpression") && n.source.type === "Literal" && MAIL_LIBRARIES.test(n.source.value)) found.push(`${f.path}: imports ${n.source.value}`);
      if (n.type === "Literal" && typeof n.value === "string" && MAIL_HOSTS.test(n.value)) found.push(`${f.path}: names a mail service (${n.value.match(MAIL_HOSTS)[0]})`);
      if (n.type === "TemplateElement" && MAIL_HOSTS.test(n.value.raw)) found.push(`${f.path}: names a mail service (${n.value.raw.match(MAIL_HOSTS)[0]})`);
      if (n.type === "CallExpression" && n.callee.type === "Identifier" && n.callee.name === "enqueue") {
        const spec = n.arguments[1];
        const props = spec && spec.type === "ObjectExpression" ? spec.properties.filter((p) => p.type === "Property") : [];
        if (!props.some((p) => (p.key.name || p.key.value) === "dedupeKey")) found.push(`${f.path} › ${fnName}: enqueue() without a dedupeKey`);
        const kind = props.find((p) => (p.key.name || p.key.value) === "kind");
        calls.push(`| \`${f.path}\` | \`${fnName}\` | ${kind && kind.value.type === "Literal" ? `\`${kind.value.value}\`` : `(${kind ? f.src.slice(kind.value.start, kind.value.end) : "?"})`} |`);
      }
    });
  }
  for (const f of browser) if (MAIL_LIBRARIES.test(f.src.match(/from\s+["'][^"']+["']/g)?.join(" ") || "") || MAIL_HOSTS.test(f.src)) found.push(`${f.path}: a browser module that names a mail library or service`);
  for (const f of appsScript) {
    const sends = (f.src.match(/\b(GmailApp|MailApp)\.sendEmail\s*\(/g) || []).length;
    if (sends && !f.path.startsWith("apps-script/mail-transport/")) found.push(`${f.path}: sends mail outside the Mail Transport`);
  }
  for (const f of pages) {
    const visit = (n) => { for (const c of n.childNodes || []) {
      if (c.nodeName === "form" && (c.attrs || []).some((a) => a.name === "data-netlify" || a.name === "netlify" || a.name === "netlify-honeypot")) found.push(`${f.path}: a form marked for Netlify Forms`);
      if (c.nodeName === "input" && (c.attrs || []).some((a) => a.name === "name" && a.value === "form-name")) found.push(`${f.path}: a Netlify Forms form-name field`);
      if (c.content) visit(c.content); visit(c);
    } };
    if (f.path.endsWith(".html")) visit(parseHtml(f.src));
    else if (/data-netlify|["']form-name["']/.test(f.src)) found.push(`${f.path}: builds a Netlify Forms form`);
  }
  return { found, calls };
}

const repo = () => mailFindings(read("netlify", [".mjs"]), [...read("site/assets/js", [".js"]), ...read("site/shared", [".mjs"])], read("apps-script", [".gs"]),
  [...read("site", [".html"]), ...read("site/assets/js", [".js"])]);

test("mail leaves only through the queue and the Mail Transport, and nothing is mirrored to Netlify Forms", () => {
  assert.deepEqual(repo().found, []);
});

test("the communications matrix lists exactly the enqueue() calls in the code", () => {
  const doc = fs.readFileSync(path.join(ROOT, "docs/COMMUNICATIONS-MATRIX.md"), "utf8");
  const start = doc.indexOf("## Where each email is queued");
  assert.ok(start >= 0, "docs/COMMUNICATIONS-MATRIX.md has its call table");
  const section = doc.slice(start, doc.indexOf("\n## ", start + 5));
  const listed = new Set(section.split("\n").filter((l) => l.startsWith("| `netlify")));
  const inCode = new Set(repo().calls);
  assert.deepEqual([...inCode].filter((c) => !listed.has(c)), [], "calls without a row");
  assert.deepEqual([...listed].filter((c) => !inCode.has(c)), [], "rows without a call");
});

test("each guard catches a seeded violation", () => {
  const { found } = mailFindings(
    [{ path: "netlify/lib/x.mjs", src: 'import nodemailer from "nodemailer";\nconst u = "https://api.sendgrid.com/v3/mail/send";\nexport const f = (db) => db.query("INSERT INTO outbound_messages (id) VALUES (1)");\nexport async function g(db) { await enqueue(db, { kind: "x", recipient: {} }); }' }],
    [{ path: "site/assets/js/y.js", src: 'fetch("https://api.resend.com/emails")' }],
    [{ path: "apps-script/workbook-sync/Z.gs", src: "function f() { MailApp.sendEmail('a', 'b', 'c'); }" }],
    [{ path: "site/w.html", src: '<form data-netlify="true"><input type="hidden" name="form-name" value="w"></form>' }]);
  for (const re of [/imports nodemailer/, /names a mail service \(api\.sendgrid\.com\)/, /writes outbound_messages outside the queue/, /enqueue\(\) without a dedupeKey/,
    /site\/assets\/js\/y\.js: a browser module/, /Z\.gs: sends mail outside the Mail Transport/, /a form marked for Netlify Forms/, /form-name field/]) {
    assert.ok(found.some((f) => re.test(f)), `${re} not caught:\n${found.join("\n")}`);
  }
});
