// GET /.netlify/functions/documents-download?token=<access token>&doc=<document id>
// Serves ONE document file to the customer the token names. The
// document id is resolved against that customer's registry entry only
// (documents, policies, and their own invoice numbers — see
// _lib/docstore.mjs), so another customer's document and a document
// that does not exist return the identical not-found answer, and
// nothing about the rest of the store can be enumerated from here.
// Without a valid token the answer is 401 and no file is read.
// Downloads are logged (customer id and document id only).
import { findCustomer } from "./_lib/customers.mjs";
import { resolveDocument, readDocument } from "./_lib/docstore.mjs";
import { verifyToken } from "./_lib/docs-access.mjs";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export async function handler(event) {
  if (event.httpMethod !== "GET") return json(405, { status: "method_not_allowed" });
  const params = event.queryStringParameters || {};
  const customerId = verifyToken(process.env, params.token);
  const customer = customerId ? findCustomer(customerId) : null;
  if (!customer) return json(401, { status: "unauthorized" });

  const entry = resolveDocument(customer, params.doc);
  if (!entry) {
    console.log(JSON.stringify({ event: "documents_download", result: "not_found", customer: customer.id, doc: String(params.doc || "") }));
    return json(404, { status: "not_found" });
  }
  const bytes = readDocument(entry);
  if (!bytes) {
    console.error(JSON.stringify({ event: "documents_download", result: "missing_file", customer: customer.id, doc: entry.id }));
    return json(404, { status: "not_found" });
  }
  console.log(JSON.stringify({ event: "documents_download", result: "ok", customer: customer.id, doc: entry.id }));
  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${entry.filename}"`,
      "Cache-Control": "private, no-store",
    },
    body: bytes.toString("base64"),
    isBase64Encoded: true,
  };
}
