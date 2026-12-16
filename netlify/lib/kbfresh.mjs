/* kbfresh.mjs — THE KNOWLEDGEBASE FRESHNESS CORE (EXPLORE-D-RESOURCE-FRESHNESS, 11 November 2026).
 *
 * The pure half of the check that keeps the library's UW KnowledgeBase rows honest: what the KB's
 * documented public Articles API v2 (KB User's Guide, docs 71945 and 69510) returns, turned into
 * the shapes the review queue stores, and the rules that decide whether a finding is raised at all.
 * No database, no clock of its own, no network except through kbFetchJson — the storage, the sweep
 * and the decisions live in netlify/actions/content.mjs beside the library they guard, and the
 * suites replace the fetch through useKbFetch() so no test ever touches the live KB.
 *
 * THE SERVICE, VERIFIED BEFORE BUILDING (his queue entry's own condition). The KB publishes a
 * public REST API for externally-published documents: GET https://kb.wisc.edu/api/v2/articles with
 * `q` taking a comma-delimited list of document IDs, `fields` limiting the payload, and an entity
 * form /api/v2/articles/<id>. An article answers with id, title, summary, body (entity only),
 * updated, reviewed, expiration, ownerGroup and pageUrl; a removed article answers 404; an expired
 * one carries its expiration date. No key is asked for on external documents and no rate limit is
 * published, so the sweep is polite by construction: ONE fields-limited collection call per run
 * for every tracked article at once, an entity call only for an article the collection does not
 * answer for, answers cached in the check's own state row, and a run at most once a day, driven
 * by the mail sender's ordinary beats (netlify/actions/mail.mjs) — no new timer, no new service.
 *
 * WHAT COUNTS AS A CHANGE. An article's fingerprint is the digest of its title and the plain text
 * of its summary: the words a member reads. The API's `updated` stamp moving is the other signal —
 * a body-only edit moves it without moving the summary, so a moved stamp raises the same `changed`
 * finding and the reviewer sees the review date advance. Nothing here ever proposes a change to a
 * record's `referral`: that field is the organization's own words (EXPLORE-X), and this module has
 * no shape that can carry it.
 *
 * DEDUPLICATION. A finding is (article, kind, fingerprint). kbDecideOpen is the whole rule: an open
 * row with the same three stays the one row; a declined row with the same three is not raised
 * again — the article must actually change (a new fingerprint) before it can come back; a decided
 * row with a different fingerprint never blocks a new one. */

import crypto from "node:crypto";

export const KB_API_BASE = "https://kb.wisc.edu/api/v2/articles";
export const KB_SOURCE = "uw-kb";

/* The discovery pass's standing terms: the needs the finder itself is organized around, in plain
   words the KB's own search understands. Deliberately short — discovery proposes, a person
   disposes, and a long list would fill the queue with near-misses. */
export const KB_DISCOVERY_TERMS = [
  "mental health", "counseling", "food assistance", "housing", "financial aid",
  "tutoring", "accessibility", "crisis support",
];

const text = (v) => (v == null ? "" : String(v)).trim();

/* Plain words out of the KB's HTML summaries: tags away, entities folded, whitespace single. */
export function kbPlain(html) {
  return text(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/* One API article, collection or entity shape, in the queue's words. `body` is present only on
   entity answers; the fingerprint deliberately does not depend on it (see the header). */
export function kbNormalize(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = text(raw.id);
  if (!id) return null;
  return {
    externalId: id,
    title: text(raw.title),
    summary: kbPlain(raw.summary),
    updated: text(raw.updated),
    reviewed: text(raw.reviewed),
    expiration: text(raw.expiration),
    ownerGroup: text(raw.ownerGroup),
    pageUrl: text(raw.pageUrl) || ("https://kb.wisc.edu/" + id),
  };
}

export function kbFingerprint(article) {
  const a = article || {};
  return crypto.createHash("sha256").update(text(a.title) + "\n" + text(a.summary), "utf8").digest("hex").slice(0, 32);
}

/* The source metadata an approved `changed` finding may write: the article's own facts about
   itself, never the organization's description of it. */
export function kbMetaOf(article) {
  const a = article || {};
  return {
    name: text(a.title),
    publisher: text(a.ownerGroup),
    officialUrl: text(a.pageUrl),
    reviewedAt: text(a.reviewed).slice(0, 10),
  };
}

/* Retired upstream: an expiration the KB means (not its 3000-01-01 "never" sentinel) in the past. */
export function kbExpired(article, todayISO) {
  const exp = text(article && article.expiration).slice(0, 10);
  if (!exp || exp >= "2999-01-01") return false;
  return exp < text(todayISO).slice(0, 10);
}

/* Articles out of a collection answer, normalized, in answer order. */
export function kbCollection(json) {
  const list = json && json._embedded && Array.isArray(json._embedded.article) ? json._embedded.article : [];
  return list.map(kbNormalize).filter(Boolean);
}

/* THE DEDUPLICATION RULE, whole. rows: every stored queue row for this article (any status).
   finding: { kind, fingerprint }. Answers "raise" or "skip". */
export function kbDecideOpen(rows, finding) {
  const f = finding || {};
  for (const r of rows || []) {
    if (!r || r.kind !== f.kind || r.fingerprint !== f.fingerprint) continue;
    if (r.status === "open") return "skip";
    if (r.status === "declined") return "skip";
  }
  return "raise";
}

/* The fetch seam. Production reads the KB with a UA that says who is asking and why; suites put
   fixtures in its place (useKbFetch(null) restores the real one). A non-200 answer is an error
   object { status } rather than a throw, so the sweep can tell a removed article (404) from a
   network failure (status 0). */
let kbFetchImpl = null;
export function useKbFetch(fn) { kbFetchImpl = fn || null; }

export async function kbFetchJson(url) {
  if (kbFetchImpl) return kbFetchImpl(url);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Badger Supports Connect - KnowledgeBase freshness check (review queue; contact directors@badgersupports.org)",
        "Accept": "application/json",
      },
    });
    if (!res.ok) return { error: true, status: res.status };
    return { json: await res.json() };
  } catch (e) {
    /* The exception's own words never travel (the security gate's
       error-text rule refuses them, and no caller reads them: the sweep
       reports the status, in its own words). */
    return { error: true, status: 0 };
  }
}

export function kbCollectionUrl(externalIds) {
  const fields = "id,title,summary,updated,reviewed,expiration,ownerGroup,pageUrl";
  return KB_API_BASE + "/?q=" + externalIds.map((x) => encodeURIComponent(x)).join(",") +
    "&fields=" + fields + "&size=100";
}

export function kbEntityUrl(externalId) {
  const fields = "id,title,summary,updated,reviewed,expiration,ownerGroup,pageUrl";
  return KB_API_BASE + "/" + encodeURIComponent(externalId) + "/?fields=" + fields;
}

export function kbSearchUrl(term) {
  const fields = "id,title,summary,updated,reviewed,expiration,ownerGroup,pageUrl";
  return KB_API_BASE + "/?q=" + encodeURIComponent(term).replace(/%20/g, "+") +
    "&fields=" + fields + "&size=10&sort=6";
}
