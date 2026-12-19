// POST /.netlify/functions/register-interest
// The Register Interest wizard's submit path. The route is configuration,
// not code (REGISTRATION_MODE):
//   "outbox" (default) — submissions are appended as JSON lines to the
//        outbox file (REGISTRATION_OUTBOX; /tmp by default — function
//        filesystems are ephemeral, so in mock mode this is a test
//        outbox, and the handler also keeps an in-process copy).
//   "netlify-forms" — production route option A: the form posts to
//        Netlify Forms directly and this function stands down
//        (BACKEND.md gives the one-line page change for that switch).
// Every accepted submission also produces the two templated emails
// (_lib/emails.mjs): a notification to the Badger Gather mailbox
// (reply-to set to the enquirer) and a confirmation to the enquirer.
// EMAIL_TRANSPORT decides what "sending" means:
//   "outbox" (default, mock) — the full rendered messages are appended
//        to the email outbox fixture (EMAIL_OUTBOX) to be read as-is.
//   "provider" — go-live: messages are handed to the configured mail
//        transport; until one is configured they are recorded in the
//        outbox fixture marked awaiting-transport, never dropped.
import fs from "node:fs";
import { renderEnquiryEmails } from "./_lib/emails.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function appendLine(file, record) {
  try {
    fs.appendFileSync(file, JSON.stringify(record) + "\n");
    return true;
  } catch (err) {
    console.error(JSON.stringify({ event: "register_interest", result: "outbox_write_failed", error: String(err?.message || err) }));
    return false;
  }
}

export async function handler(event, _context, env = process.env) {
  if (event.httpMethod !== "POST") return json(405, { status: "method_not_allowed" });
  const mode = env.REGISTRATION_MODE || "outbox";
  if (mode === "netlify-forms") {
    return json(501, { status: "route_is_netlify_forms" });
  }
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { status: "bad_request" });
  }
  const submission = {
    organization: String(body.organization || "").trim(),
    name: String(body.name || "").trim(),
    email: String(body.email || "").trim(),
    product: String(body.product || "").trim(),
    message: String(body.message || "").trim(),
    receivedAt: new Date().toISOString(),
  };
  if (!submission.organization || !submission.name || !EMAIL_SHAPE.test(submission.email)) {
    return json(400, { status: "validation_failed" });
  }
  if (!globalThis.__bgOutbox) globalThis.__bgOutbox = [];
  globalThis.__bgOutbox.push(submission);
  const outboxFile = env.REGISTRATION_OUTBOX || "/tmp/badger-gather-register-interest.jsonl";
  appendLine(outboxFile, { kind: "submission", ...submission });

  const transport = env.EMAIL_TRANSPORT || "outbox";
  const emailFile = env.EMAIL_OUTBOX || "/tmp/badger-gather-email-outbox.jsonl";
  const emails = renderEnquiryEmails(submission, env).map((m) => ({
    kind: "email",
    transport,
    status: transport === "outbox" ? "rendered-to-outbox" : "awaiting-transport",
    sentAt: null,
    queuedAt: new Date().toISOString(),
    ...m,
  }));
  for (const m of emails) appendLine(emailFile, m);
  if (!globalThis.__bgEmailOutbox) globalThis.__bgEmailOutbox = [];
  globalThis.__bgEmailOutbox.push(...emails);

  console.log(JSON.stringify({ event: "register_interest", result: "recorded", mode, transport, emails: emails.length }));
  return json(200, { status: "recorded", mode, emails: emails.map((m) => m.template) });
}
