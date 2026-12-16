/* ops/suite_public_delivery.mjs — WHAT CONNECT HOLDS, ASKED BY THE PUBLIC WEBSITE (PUBLIC-DELIVERY-DETAIL,
 * 3 December 2026).
 *
 * netlify/actions/publicsite.mjs, publicDeliveryDetail: the public website's staff page shows a delivery
 * failure's details in a pop-up, fetched from here, so nobody has to go to Connect to understand why a
 * delivery stopped (Nicholas, 3 December 2026). This suite drives the real handler through the function's
 * entry point with the website's signed call and proves:
 *   · the lock — with the service keys unset, unsigned, or signed with the wrong secret, the call answers
 *     exactly like an action that does not exist;
 *   · the facts — for one answer: that Connect holds it, its state here, when it arrived and last changed,
 *     how many of its files arrived whole and how many pieces are still on their way, and the state of the
 *     mail Connect queued for it, with the failure reason the mailer recorded, word for word;
 *   · the shape — a reference Connect never stored (ingest refuses some without recording them) answers
 *     held: false, as does a reference asked under another form; bad references are dropped, and a call
 *     answers at most fifty;
 *   · the boundary — no answer content crosses, and the read changes nothing: the mail rows and the
 *     submission are exactly as they were.
 *
 *   node ops/suite_public_delivery.mjs
 * Prints "N passed, M failed" — the stdout is the result. In-process on an in-memory Postgres
 * (BSI_LOCAL_DB); no network. Every person, answer and address is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
delete process.env.BSI_LOCAL_DB_PATH;
delete process.env.SPILL_SERVICE_KEYS;
import crypto from "node:crypto";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = process.env.BSI_ROOT ? path.resolve(process.env.BSI_ROOT) : path.resolve(HERE, "..");
if (process.argv.length > 2) { console.log("suite_public_delivery: REFUSED — it takes no arguments"); process.exit(0); }
globalThis.fetch = async () => { throw new Error("network forbidden in suite_public_delivery"); };
const imp = (rel) => import(url.pathToFileURL(path.join(ROOT, rel)).href);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
const head = (t) => console.log(`\n${t}`);
const stopped = (e) => { console.log(` FAIL  the suite stopped: ${String(e && e.message || e).slice(0, 200)}`); fail++; console.log(`\n${pass} passed, ${fail} failed`); process.exit(0); };
process.on("uncaughtException", stopped); process.on("unhandledRejection", stopped);
console.log(`\nPublic delivery detail: the signed read of what Connect holds — in-process, no network\n${"=".repeat(78)}`);

const { sql } = await imp("netlify/lib/db.mjs");
const { signatureBase } = await imp("netlify/lib/spill-service.mjs");
const api = await imp("netlify/functions/api.mjs");
const handler = api.default, ROUTES = api.ROUTES;

const KEY_ID = "suite-delivery", SECRET = "suite-delivery-key-not-a-secret-anywhere-01";
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });
async function signed(action, body = {}, secret = SECRET) {
  const raw = JSON.stringify({ action, ...body });
  const ts = String(Math.floor(Date.now() / 1000)), n = crypto.randomBytes(16).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(signatureBase(ts, n, "POST", "/api", raw)).digest("base64url");
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST", headers: { "content-type": "application/json",
    "x-public-key-id": KEY_ID, "x-public-timestamp": ts, "x-public-nonce": n, "x-public-signature": sig }, body: raw }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}
async function post(action, body = {}) {
  const res = await handler(new Request("https://home.badgersupports.org/api", { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...body }) }), {});
  const text = await res.text();
  try { return { ...JSON.parse(text), _status: res.status, _text: text }; } catch { return { ok: false, error: text, _status: res.status, _text: text }; }
}

/* ---------------------------------------------------------------- fixtures, all fictional */
const REF = "pub-20261203-deliv01";
const MARKER = "Fictional answer words that must never cross";
const REASON = "fictional recorded reason: the receiving mailbox refused the message";
const SHA = "a".repeat(64);
const F1 = "resume".padEnd(32, "0"), F2 = "cover".padEnd(32, "0");
await sql`INSERT INTO people (username, name, tier, active, must_change, profile)
          VALUES ('pd-sender@example.org', 'Fictional Sender', 'member', TRUE, FALSE, '{}'::jsonb)`;
const seeded = await signed("publicFormIngest", {
  ref: REF, form: "staff-application", formTitle: "Fictional Staff Application", version: 1,
  receivedAt: new Date(Date.now() - 3600e3).toISOString(),
  columns: [{ id: "name", label: "Fictional name" }, { id: "resume", label: "Fictional résumé" }, { id: "cover_letter", label: "Fictional cover letter" }],
  answers: { name: MARKER },
  files: [
    { question: "resume", fileId: F1, name: "fictional-resume.pdf", type: "application/pdf", bytes: 5, sha256: SHA },
    { question: "cover_letter", fileId: F2, name: "fictional-cover.pdf", type: "application/pdf", bytes: 9, sha256: "b".repeat(64) },
  ],
});
check("setup: the fictional application is stored by the real ingest", seeded.ok === true && seeded.stored === "new", seeded._text);
await sql`INSERT INTO public_form_files (ref, file_id, data) VALUES (${REF}, ${F1}, ${Buffer.from("%PDF-").toString("base64")})`;
await sql`INSERT INTO public_form_file_pieces (ref, file_id, piece, pieces, data) VALUES
          (${REF}, ${F2}, 0, 2, 'AAAA'), (${REF}, ${F2}, 1, 2, 'BBBB')`;
await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, created_by, held_at, dedupe_key, subject, body)
          VALUES ('m-pd-notice', 'pub_notify', 'pd-sender@example.org', 'team@example.org', 'approved',
                  'pd-sender@example.org', NOW(), ${"mail.notify:" + REF}, 'Fictional notice', 'Fictional notice body')`;
await sql`INSERT INTO mail_outbox (id, kind, username, to_addr, state, tries, error, created_by, dedupe_key, subject, body)
          VALUES ('m-pd-receipt', 'hir_receipt', 'pd-sender@example.org', 'applicant@example.org', 'failed', 3, ${REASON},
                  'pd-sender@example.org', ${"hir:" + REF + ":receipt"}, 'Fictional receipt', 'Fictional receipt body')`;
const before = (await sql`SELECT state, tries, error FROM mail_outbox WHERE id = 'm-pd-receipt'`)[0];
const subBefore = (await sql`SELECT updated_at FROM public_form_submissions WHERE ref = ${REF}`)[0];

/* ---------------------------------------------------------------- 1 · the lock */
head("1 · The lock");
check("the route is tier public, behind the website's own lock", ROUTES.publicDeliveryDetail?.tier === "public");
const unknown = await post("noSuchActionAnywhere", {});
const unsigned = await post("publicDeliveryDetail", { form: "staff-application", refs: [REF] });
check("an unsigned call answers exactly as an action that does not exist",
  unsigned._status === unknown._status && unsigned._text === unknown._text, unsigned._text);
const wrong = await signed("publicDeliveryDetail", { form: "staff-application", refs: [REF] }, "a-different-secret-that-is-long-enough-0123456789");
check("a call signed with the wrong secret answers the same way",
  wrong._status === unknown._status && wrong._text === unknown._text, wrong._text);
delete process.env.PUBLIC_SITE_SERVICE_KEYS;
const nokeys = await signed("publicDeliveryDetail", { form: "staff-application", refs: [REF] });
check("with the service keys unset, even a correctly signed call answers the same way",
  nokeys._status === unknown._status && nokeys._text === unknown._text, nokeys._text);
process.env.PUBLIC_SITE_SERVICE_KEYS = JSON.stringify({ [KEY_ID]: { secret: SECRET } });

/* ---------------------------------------------------------------- 2 · the facts */
head("2 · The facts for one answer");
const r = await signed("publicDeliveryDetail", { form: "staff-application", refs: [REF] });
const a = r.answers?.[0] || {};
check("a good call answers for the form, the answer held", r.ok === true && r.form === "staff-application" && a.ref === REF && a.held === true, r._text);
check("its state here and its times cross", a.status === "new" && !Number.isNaN(Date.parse(a.receivedAt)) && !Number.isNaN(Date.parse(a.updatedAt)), JSON.stringify(a));
check("its files: two listed, one arrived whole, one still on its way (in two pieces)",
  a.files?.listed === 2 && a.files?.arrived === 1 && a.files?.arriving === 1, JSON.stringify(a.files));
const notice = (a.mail || []).find((m) => m.kind === "notice") || {};
const receipt = (a.mail || []).find((m) => m.kind === "receipt") || {};
check("the notice Connect queued: approved and held, with the time it was held",
  notice.state === "approved" && !Number.isNaN(Date.parse(notice.heldAt)), JSON.stringify(notice));
check("the receipt Connect queued: failed, three tries, the recorded reason word for word",
  receipt.state === "failed" && receipt.tries === 3 && receipt.error === REASON, JSON.stringify(receipt));
check("no answer content crosses", !r._text.includes(MARKER) && !r._text.includes("Fictional notice body") && !r._text.includes("Fictional receipt body"), r._text.slice(0, 300));

/* ---------------------------------------------------------------- 3 · the shape */
head("3 · Missing, mismatched and malformed");
const missing = await signed("publicDeliveryDetail", { form: "staff-application", refs: ["pub-20261203-absent99"] });
check("a reference Connect never stored answers held: false, in the same shape",
  missing.ok === true && missing.answers?.[0]?.held === false && Object.keys(missing.answers[0]).length === 2, missing._text);
const otherForm = await signed("publicDeliveryDetail", { form: "workshop-request", refs: [REF] });
check("the same reference under another form answers held: false",
  otherForm.ok === true && otherForm.answers?.[0]?.held === false, otherForm._text);
const badForm = await signed("publicDeliveryDetail", { form: "made-up-form", refs: [REF] });
check("a form the catalogue does not list is refused in the server's words", badForm.ok === false, badForm._text);
const badRefs = await signed("publicDeliveryDetail", { form: "staff-application", refs: "not-a-list" });
check("references that are not a list are refused the same way", badRefs.ok === false, badRefs._text);
const mixed = await signed("publicDeliveryDetail", { form: "staff-application", refs: ["has spaces in it", REF, REF] });
check("a malformed reference is dropped and a repeated one answered once",
  mixed.ok === true && mixed.answers?.length === 1 && mixed.answers[0].ref === REF, mixed._text);
const many = await signed("publicDeliveryDetail", { form: "staff-application",
  refs: Array.from({ length: 60 }, (_, i) => `pub-20261203-many${String(i).padStart(2, "0")}x`) });
check("a call answers at most fifty references", many.ok === true && many.answers?.length === 50, String(many.answers?.length));

/* ---------------------------------------------------------------- 4 · the read changes nothing */
head("4 · Nothing written");
const after = (await sql`SELECT state, tries, error FROM mail_outbox WHERE id = 'm-pd-receipt'`)[0];
const subAfter = (await sql`SELECT updated_at FROM public_form_submissions WHERE ref = ${REF}`)[0];
check("the mail rows and the submission are exactly as they were",
  after.state === before.state && after.tries === before.tries && after.error === before.error &&
  String(subAfter.updated_at) === String(subBefore.updated_at));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
