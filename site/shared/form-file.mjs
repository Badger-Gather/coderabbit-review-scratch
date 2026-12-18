/* An old Google Form's tab read in the browser (People › Membership › Upload form answers). Before SPILL had
 * its own onboarding forms, Student Supporters answered Google Forms whose responses fill tabs of the
 * Administration workbook. Workbook Sync reads those tabs (apps-script/workbook-sync/Readiness.gs), and this
 * reads a tab downloaded as CSV, or its cells pasted, the same way: a Timestamp column, a Wisc Email column
 * and, on Coverage & Comfort, one column per topic ("How comfortable are you responding to a Spill about
 * …?"). It only turns the file into what the server takes; the server checks every value again
 * (netlify/lib/domain/form-upload.mjs). */

/* The old forms an upload takes, with the Administration workbook's tab that holds each one's responses.
 * `hint` matches the file's name: Google Sheets names a downloaded tab "<workbook> - <tab>.csv". */
export const OLD_FORMS = [
  { kind: "topic_form", tab: "Coverage & Comfort", hint: /coverage|comfort/i },
  { kind: "resource_form", tab: "Resource Experience", hint: /resource/i },
  { kind: "onboarding_form", tab: "Data Onboarding", hint: /onboarding/i },
];
export const FORM_KINDS = OLD_FORMS.map((f) => f.kind);
export const MAX_FORM_ROWS = 400;   // a request stays under the API's size limit, 23 topics a row
export const MAX_TOPICS = 60;
export const TOPIC_COLUMN = /responding to a spill about (.+?)\?/i;
/* Data Onboarding's two uploads, each a requirement of its own (the owner, 17 October 2026): the Recognize,
 * Respond, Refer screenshot and the signed Student Supporter Agreement. A filled cell (the upload's Drive
 * link) counts. */
export const UPLOAD_COLUMNS = { rrr: /recognize,? respond,? (?:and )?refer|\brrr\b/i, agreement: /agreement/i };

/* Which columns hold what, by Workbook Sync's rules: the Timestamp; "Wisc Email", or else the first column
 * that names an email; each topic; and Data Onboarding's uploads (-1 when absent). Null when the Timestamp or
 * the email column is missing. */
export function formColumns(table) {
  const keys = table.headers.map((x) => String(x || "").trim());
  let email = keys.findIndex((x) => /^wisc email$/i.test(x));
  if (email < 0) email = keys.findIndex((x) => /email/i.test(x));
  const at = keys.findIndex((x) => /^timestamp$/i.test(x));
  if (email < 0 || at < 0) return null;
  const topics = keys.map((x, i) => { const m = x.match(TOPIC_COLUMN); return m ? { i, topic: m[1].trim() } : null; }).filter(Boolean);
  const uploads = Object.fromEntries(Object.entries(UPLOAD_COLUMNS).map(([k, re]) => [k, keys.findIndex((x) => re.test(x))]));
  return { email, at, topics, uploads };
}

/* The form a file is: Coverage & Comfort by its topic columns, otherwise by the tab named in the file's name. */
export function guessForm(cols, fileName = "") {
  if (cols && cols.topics.length) return "topic_form";
  const f = OLD_FORMS.find((x) => x.kind !== "topic_form" && x.hint.test(String(fileName)));
  return f ? f.kind : "";
}

/* What the server takes: { kind, topics, rows: [{ line, email, at, answers, uploads, cells }] }. The topics are
 * named once; each row's answers follow their order, "" where a topic is unanswered. Data Onboarding's rows
 * carry which uploads were given ({ rrr, agreement }, each true or false). The other forms carry the row's
 * cells by heading, so the server can file the response itself, as the portal files a submission
 * (netlify/lib/domain/form-upload.mjs). */
export function formRequest(table, cols, kind) {
  const topics = kind === "topic_form" ? cols.topics : [];
  const uploads = kind === "onboarding_form" ? Object.entries(cols.uploads || {}).filter(([, i]) => i >= 0) : [];
  const byHeading = (cells) => Object.fromEntries(table.headers
    .map((h, i) => [String(h || "").trim(), cells[i] || ""]).filter(([h, v]) => h && String(v).trim()));
  return {
    kind,
    topics: topics.map((x) => x.topic),
    rows: table.rows.map(({ line, cells }) => ({
      line, email: cells[cols.email] || "", at: cells[cols.at] || "",
      ...(topics.length ? { answers: topics.map((x) => cells[x.i] || "") } : { cells: byHeading(cells) }),
      ...(uploads.length ? { uploads: Object.fromEntries(uploads.map(([k, i]) => [k, !!String(cells[i] || "").trim()])) } : {}),
    })),
  };
}
