// Document store — the one seam between the document center and the
// files it serves. Files live under _lib/docstore/<customer-id>/,
// INSIDE the functions tree on purpose: the functions directory is
// never published as static content, so a document can only be reached
// through documents-download.mjs, which checks the caller's token
// against the customer registry first. There is no public URL for any
// stored file.
//
// The store serves metadata and bytes; it knows nothing about
// authentication. Callers resolve a document against ONE customer's
// registry entry (documents, policies, or one of their invoice
// numbers), so a document that belongs to another customer is
// indistinguishable from one that does not exist.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "docstore");

// The downloadable set for one customer: registry documents, registry
// policies, and one entry per invoice number the registry assigns to
// them. Invoice files follow the store convention
// <customer-id>/invoice-<number, lowercased>.pdf.
export function downloadableSet(customer) {
  const entries = [];
  for (const doc of customer.documents || []) entries.push({ ...doc });
  for (const policy of customer.policies || []) {
    entries.push({ kind: "policy", date: null, version: null, detail: null, ...policy });
  }
  for (const number of customer.invoiceNumbers || []) {
    entries.push({
      id: `invoice:${number}`,
      kind: "invoice",
      title: `Invoice ${number}`,
      detail: null,
      date: null,
      version: null,
      file: `${customer.id}/invoice-${number.toLowerCase()}.pdf`,
      filename: `invoice-${number}.pdf`,
      invoiceNumber: number,
    });
  }
  return entries;
}

export function resolveDocument(customer, docId) {
  const wanted = String(docId || "").trim();
  return downloadableSet(customer).find((entry) => entry.id === wanted) || null;
}

// Read a stored file by its registry path. The resolved path must stay
// inside the store root — a registry path can never reach outside it.
export function readDocument(entry) {
  const full = path.resolve(STORE_ROOT, entry.file);
  if (!full.startsWith(STORE_ROOT + path.sep)) return null;
  try {
    return fs.readFileSync(full);
  } catch {
    return null;
  }
}
