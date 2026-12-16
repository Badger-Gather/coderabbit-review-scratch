/* The edit log, end to end.
 *
 * Four things to prove, and the second one is the one that matters most.
 *
 *   IT RECORDS A WRITE. Who, when, what, and what it looked like before.
 *
 *   IT RECORDS ONLY WRITES. Opening an admin pane must leave no trace in the table it is
 *   showing you. The site's privacy notice says stated actions are stored and observed
 *   behaviour is not, and an admin's reading is observed behaviour. This is enforced by the
 *   mechanism — a row exists only when a modifying statement ran — so the suite proves the
 *   mechanism, by calling every read-only admin action and asserting the count did not move.
 *
 *   IT NEVER STORES A SECRET. Passwords, the build key and whole uploaded files go in and
 *   must not come back out. Redaction is by shape, so the test uses a field name that does
 *   not exist anywhere in the codebase — an allow-list would pass this by accident.
 *
 *   THE TWO HALVES AGREE. The labels, the CSV columns and the redaction rule exist in
 *   app.js as well, because the browser cannot import server code. Same precedent as
 *   YEAR_SETUP: duplicated on purpose, compared here so they cannot drift.
 *
 * CALIBRATED 30 July 2026 against five deliberate breaks, each caught, each under a name that
 * describes the real cause:
 *
 *   A. the router's `writesSeen()` guard removed  -> eight assertions, led by "opening a pane
 *      records nothing". Note WHICH guard: removing the same check inside editlog.record()
 *      changed nothing at all, because the router already filtered. The load-bearing guard is
 *      the one in api.mjs; record()'s is defence in depth. Calibrating the wrong one first is
 *      how a duplicated guard hides which copy is doing the work.
 *   B. the credential withholding turned off      -> "stores nothing that was sent", plus the
 *      download check, printing the password it should not have had.
 *   C. asMaintenance() removed from the image sweep -> "reading the events page is not a
 *      change anybody made", and the both-halves check beside it.
 *   D. one label reworded in app.js               -> "every label is identical, word for word".
 *   E. the Mock's `authed` condition removed      -> "both halves keep signing in out of the log".
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
/* DATA-002 + the floor, 4 September 2026 — A LINKS SAVE CARRIES THE LIST IT IS SHOWING.
   `adminSaveLinks` stores DIFFERENCES: a shipped row the save leaves out is a row the director
   took off the site. This probe used to send a registry of one row, which on the live site
   would have hidden the other seventy-five — silently, until finding 6 of the 4 September
   review; and since the floor went in it is refused by name and by count instead. So the probe
   sends what a director's pane sends: the shipped registry, plus its own row. */
import { shippedList as __shippedList } from "../netlify/lib/builtin-lists.mjs";
const probeRegistry = (row) => ({ entries: __shippedList("links").concat([row]) });

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, import a roster of fictional people, then save people, areas, contacts, links, events, resources and overrides — one row in the change history directors read for each");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) { fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD; delete fx.DEMO_PASSWORD2; }

const editlog = await import("../netlify/lib/editlog.mjs");
const { ROUTES } = await import("../netlify/functions/api.mjs");
const { APP_JS } = await import("./where.mjs");
const app = fs.readFileSync(APP_JS, "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

async function api(action, payload = {}, cookie = "") {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const setCookie = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(setCookie);
  const body = await res.json();
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && body && body.ok && m) {
    const notice = (a) => fetch(`${SITE}/api`, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8", cookie: `bsi_sess=${m[1]}` },
      body: JSON.stringify({ action: a }),
    }).then((r) => r.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return { body, cookie: m ? `bsi_sess=${m[1]}` : "" };
}

console.log(`\nThe edit log — ${SITE}\n${"=".repeat(62)}\n`);

/* ---------- the two halves agree ---------- */

const m = /var EDIT_LABELS = (\{[\s\S]*?\n  \});/.exec(app);
check("the site carries the same plain-words names it can answer from in demo mode", !!m);
if (m) {
  let mine = null;
  try { mine = JSON.parse(m[1]); } catch { /* reported by the next line */ }
  check("every label is identical to the backend's, word for word",
    !!mine && JSON.stringify(mine) === JSON.stringify(editlog.LABEL),
    mine ? `${Object.keys(mine).length} here, ${Object.keys(editlog.LABEL).length} there` : "the copy could not be read as data");
}
check("the two halves derive the same fallback name for an action nobody labelled",
  editlog.labelFor("adminSaveSomethingNew") === "Save something new" &&
  /w\.charAt\(0\)\.toUpperCase\(\) \+ w\.slice\(1\)\.toLowerCase\(\)/.test(app));

const headHere = ["When", "Who", "Email", "Tier", "What", "Action", "Target", "Summary", "Before", "After"];
const headThere = /var EDIT_CSV_HEAD = (\[[^\]]*\]);/.exec(app);
check("the download has the same columns in both halves",
  !!headThere && JSON.stringify(JSON.parse(headThere[1])) === JSON.stringify(headHere),
  headThere ? headThere[1] : "the site has no column list");
check("the redaction rule is the same pattern in both halves",
  /var EDIT_SECRET = \/\(pass\|secret\|token\|hash\|salt\|credential\|cookie\)\/i;/.test(app) &&
  /var EDIT_FILE = \/\(csv\|xlsx\)\/i;/.test(app) &&
  /var EDIT_BIG = 400;/.test(app));

/* Neither half may carry a list of "actions that write". The whole design is that a write is
   detected, not declared — a list is the thing that goes stale and silently stops logging. */
check("the backend declares no list of actions to log",
  !Object.values(ROUTES).some((r) => Object.prototype.hasOwnProperty.call(r, "writes")),
  Object.entries(ROUTES).filter(([, r]) => r.writes).map(([k]) => k).join(", "));
check("the backend decides by counting real statements",
  /noteStatement/.test(fs.readFileSync(path.resolve(HERE, "..", "netlify", "lib", "db.mjs"), "utf8")));
check("both halves exempt housekeeping from the log",
  /export async function asMaintenance/.test(fs.readFileSync(path.resolve(HERE, "..", "netlify", "lib", "db.mjs"), "utf8")) &&
  /asMaintenance\(\(\) => purgeEventImagesNow/.test(fs.readFileSync(path.resolve(HERE, "..", "netlify", "actions", "events.mjs"), "utf8")) &&
  /function quietPut\(s\)/.test(app) && /if \(mockPurge\(s, true\)\) quietPut\(s\);/.test(app));
/* The guard this names is `authed`, and only `authed`. It used to quote the whole condition —
   `o.ok && authed && PUTS > putsAtStart` — which made it fail for a reason that had nothing to
   do with signing in the day AUD-001 added the export branch to the same expression. The other
   half of that expression has its own assertion four lines below ("the site decides the same
   way, by counting saves"), so quoting it twice bought nothing and cost a false name. */
check("both halves keep signing in out of the log",
  /if \(!session \|\| !session\.u\) return 0;/.test(fs.readFileSync(path.resolve(HERE, "..", "netlify", "lib", "editlog.mjs"), "utf8")) &&
  /var authed = false;/.test(app) && /o && o\.ok && authed &&/.test(app));
check("the site works out a password change with ONE expression, not two copies",
  /function pwPrint\(\)/.test(app) && (app.match(/pwPrint\(\)/g) || []).length === 3,
  `pwPrint appears ${(app.match(/pwPrint\(\)/g) || []).length} times — want 3 (the definition and two calls)`);
check("the site decides the same way, by counting saves",
  /var PUTS = 0;/.test(app) && /function put\(s\) \{ PUTS\+\+;/.test(app) && /PUTS > putsAtStart/.test(app));

/* ---------- redaction, before anything touches a database ---------- */

const red = editlog.redact({
  username: "someone@wisc.edu",
  password: "hunter2", newPassword: "hunter3", currentPassword: "hunter1",
  secret: "the-build-key", sessionToken: "abc", pwHash: "deadbeef", saltValue: "x",
  /* a name that exists nowhere in this codebase: an allow-list of known fields would let
     this through, and shape-matching must not */
  vaultPassphrase: "let me in",
  csv: "a,b,c\n".repeat(300),
  note: "this is ordinary content and must survive",
});
check("a password never reaches the log", red.password === "[not stored]" && red.newPassword === "[not stored]" && red.currentPassword === "[not stored]");
check("nor does the build key, a token, a hash or a salt",
  red.secret === "[not stored]" && red.sessionToken === "[not stored]" && red.pwHash === "[not stored]" && red.saltValue === "[not stored]");
check("nor does a secret-shaped field nobody has invented yet", red.vaultPassphrase === "[not stored]",
  JSON.stringify(red.vaultPassphrase));
check("a whole uploaded file is described, not stored",
  typeof red.csv === "string" && /not stored/.test(red.csv) && red.csv.length < 60, String(red.csv).slice(0, 60));
check("ordinary content survives untouched", red.note === "this is ordinary content and must survive");
/* S4-BUNDLE / F20 — a wording under the overrides `text` map keeps its words, so a
   rewritten paragraph's previous wording is recoverable from the log; bulk anywhere
   else is still described, not stored. */
const redT = editlog.redact({
  prev: { text: { "app:home:intro": "w".repeat(5000) } },
  next: { text: { "app:home:intro": "w".repeat(25000) } },
  other: { blob: "b".repeat(5000) },
});
check("S4/F20: a wording in the text map keeps its words in the log",
  redT.prev.text["app:home:intro"] === "w".repeat(5000));
check("S4/F20: …up to the 20,000 the save allows, and no further",
  /not stored/.test(redT.next.text["app:home:intro"]), String(redT.next.text["app:home:intro"]).slice(0, 60));
check("S4/F20: …while bulk under any other parent is still described, not stored",
  /not stored/.test(redT.other.blob), String(redT.other.blob).slice(0, 60));
check("the demo's editRedact carries the same wording rule",
  app.includes('parent === "text" && value.length <= 20000'));
check("nothing in the redacted copy still contains the password",
  JSON.stringify(red).indexOf("hunter") === -1);

/* ---------- against the running rig ---------- */

const USER = "director@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;
await api("bootstrap", {
  secret: fx.BOOTSTRAP_SECRET, username: USER, password: STARTER,
  name: "Demo Director", tier: "super", replace: true,
});
const signedIn = await api("login", { username: USER, password: STARTER });
if (!signedIn.body.ok) { console.log("could not sign in:", JSON.stringify(signedIn.body)); process.exit(1); }
/* CF-5, 21 November 2026: the account signs in on its starting password, which stands as a
   must-change, and the router gate lets that session do nothing but change it. The remedy is
   completed here; a password change ends the session it rode in on, so the suite signs back
   in on the chosen password and S is that session. The password section below runs from the
   chosen password and restores to it. */
await api("changePassword", { current: STARTER, next: STARTER + "-chosen-1" }, signedIn.cookie);
let S = (await api("login", { username: USER, password: STARTER + "-chosen-1" })).cookie;

/* Returns the total, and REFUSES to return undefined. The first run of this suite compared
   two undefined counts and three assertions passed on it — the session had died at the
   password change and every later read was an error object. A helper that can return
   undefined turns a broken call into a green line. */
const count = async (q = {}) => {
  const r = (await api("adminEdits", q, S)).body;
  if (typeof r.total !== "number") throw new Error(`adminEdits did not answer: ${JSON.stringify(r).slice(0, 160)}`);
  return r.total;
};

/* A fresh rig can already hold migration-authored history. Read every page so the
   filter tests compare actual rows, rather than assuming one actor owns the log. */
async function auditRows(query = {}) {
  const rows = [];
  let total;
  do {
    const r = (await api("adminEdits", { ...query, limit: 200, offset: rows.length }, S)).body;
    if (!r.ok || !Array.isArray(r.edits) || typeof r.total !== "number"
        || (total !== undefined && r.total !== total)
        || (!r.edits.length && rows.length < r.total)) {
      throw new Error("adminEdits did not return a complete, stable page of audit rows");
    }
    total = r.total;
    rows.push(...r.edits);
  } while (rows.length < total);
  if (rows.length !== total) throw new Error("adminEdits row count disagrees with its total");
  return rows;
}
const auditIds = (rows) => rows.map((r) => String(r.id)).sort();
const initialAudit = await auditRows();

/* --- a write is recorded --- */
const before = await count();
const LINKS = Object.assign(probeRegistry({ id: "probe-link", label: "A test link", url: "https://example.org/one" }), { categories: [] });
const saved = await api("adminSaveLinks", { registry: LINKS }, S);
check("a director's save succeeds", saved.body.ok === true, JSON.stringify(saved.body).slice(0, 160));
const afterWrite = await count();
check("and it is recorded", afterWrite === before + 1, `${before} -> ${afterWrite}`);

const first = (await api("adminEdits", {}, S)).body.edits[0];
check("the row says who made the change", first && first.actor === USER, JSON.stringify(first || {}).slice(0, 120));
check("the row says when", !!(first && !isNaN(new Date(first.ts))));
check("the row says what, in words a person can read", first && first.label === "Links", first && first.label);
check("the row keeps the action's real name too", first && first.action === "adminSaveLinks");
check("the row carries what it became", !!(first && first.next));

/* --- a read is NOT recorded: the privacy property ---
   AUD-001, 3 September 2026 — AND THE LIST BELOW IS UNCHANGED, deliberately. Six actions were
   taken OUT of "a read leaves no trace" and none of them was ever in this list: the six are
   exports, and this list is panes. `adminRoster` is the roster PANE and still leaves nothing;
   `adminRosterExport` hands the file over and now leaves a row. Same for `adminSignins` here
   and `adminSigninsIps` below, and for `adminEdits` here and `adminEditsCsv` below. Opening a
   pane is still a look, which is the property this assertion is for, and the reason the
   expectation did not have to be weakened to accommodate the six. */
const beforeReads = await count();
const READS = ["adminRoster", "adminSignins", "adminTrainingMatrix", "adminEdits", "adminEventPurgeStatus"];
for (const r of READS) await api(r, {}, S);
const afterReads = await count();
check("opening a pane records nothing — reads leave no trace",
  afterReads === beforeReads, `${READS.length} reads moved the count ${beforeReads} -> ${afterReads}`);
check("including opening the edit log itself", (await api("adminEdits", {}, S)).body.total === afterReads);

/* --- AND THE TWO WAYS A READ STILL BECOMES A ROW, OR A WRITE STOPS BEING ONE ---
 *
 * Both are STATIC, and both are derived from the router's own files rather than a list kept
 * here, for the reason the export block below states: a list somebody has to remember is a
 * list that is one action out of date. The READS array above proves the rule for five panes it
 * names; these two prove the MECHANISM, over every action and every statement there is.
 *
 * LOG-002 — A HANDLER WITH NO INPUT CANNOT BE RECORDING SOMETHING SOMEBODY STATED.
 * `wallNotes` refreshes a ten-minute cache of the Wall of Support and stored it with a plain
 * kvSet. That was the only write on the path, so the router counted it and the edit log wrote a
 * row — "Wall notes", against whichever member happened to open Home when the cache went
 * stale. Nineteen of them were in the live log on 7 September 2026, four against ordinary
 * members. Iron rule 5 says a flag is written when somebody ACTS, never when something is
 * merely SHOWN, and this was a row per page view arriving through the feature built to honour
 * it — the same shape as the events-image sweep that asMaintenance() was written for.
 * The rule is the handler's own signature: `async run()` with no `body` and no `session` has
 * nothing a caller stated to record, so anything it writes is housekeeping and has to say so.
 * Exactly one action in netlify/actions matches, which is the one this was found on. */
{
  const dir = path.resolve(HERE, "..", "netlify", "actions");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".mjs")).map((f) => path.join(dir, f));
  const offenders = [];
  let handlers = 0;
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const starts = [];
    const re = /^\s{2}([A-Za-z][A-Za-z0-9_]*):\s*\{/gm;
    let m; while ((m = re.exec(src))) starts.push({ name: m[1], i: m.index });
    for (let k = 0; k < starts.length; k++) {
      const raw = src.slice(starts[k].i, k + 1 < starts.length ? starts[k + 1].i : src.length);
      /* COMMENTS OUT FIRST, AND THE FIRST RUN IS WHY. This file's handlers carry more prose
         than code, and `fieldRegistry` — a pure read — was reported as an offender because the
         paragraph above adminImportPeople contains the words "reads as an update and". A
         static check that reads documentation as code fails on the best-documented file. */
      const body = raw.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
      const run = /async run\(([^)]*)\)/.exec(body);
      if (!run) continue;
      handlers++;
      if (run[1].trim() !== "") continue;
      const writes = /kvSet\(/.test(body) || /(INSERT INTO|UPDATE \w|DELETE FROM)/i.test(body);
      if (writes && !/asMaintenance\(/.test(body)) offenders.push(path.basename(f) + " " + starts[k].name);
    }
  }
  check("a handler that takes no input never writes a row — a cache refresh is not a change",
    handlers > 40 && offenders.length === 0,
    offenders.length ? offenders.join(", ") : `only ${handlers} handlers parsed — the shape changed, fix the pattern`);
}

/* LOG-001 — AND EVERY WRITE IS STILL VISIBLE TO THE COUNTER THAT DECIDES THERE WAS ONE.
 * editlog.record() writes nothing when writesSeen() is 0, and writesSeen() counts what
 * noteStatement() (netlify/lib/db.mjs) recognises as a modifying statement. It used to read
 * only the FIRST literal fragment of the template, on the stated ground that the verb is always
 * there. restoreWritePeople() is `WITH src AS (SELECT * FROM jsonb_to_recordset(${…}) …), up AS
 * (INSERT INTO people …) DELETE FROM sessions …`: its first fragment ends inside the CTE and
 * carries no verb, so the roster half of a site restore — every tier and active flag rewritten,
 * and the sessions of everyone whose permission changed deleted — counted as zero writes and
 * could leave the change log with no row at all.
 * So the assertion is over every sql`` template in netlify/, not over a list: a statement that
 * modifies anything must be one this counter recognises. */
{
  const roots = [path.resolve(HERE, "..", "netlify")];
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const q = path.join(d, e.name);
      if (e.isDirectory()) walk(q); else if (e.name.endsWith(".mjs")) files.push(q);
    }
  })(roots[0]);
  /* `UPDATE\s+[a-z_]\w*`, not `UPDATE\s+[a-z_]`, and a calibration run is what found it: the
     trailing \b has to land at the END of the table name, so the shorter form matched
     "UPDATE k" and then demanded a word boundary between the "k" and the "v" of "kv". Every
     UPDATE statement in the tree was being read as a SELECT by this line and skipped without
     being examined at all — a static check quietly measuring less than it claims, which is the
     failure a calibration exists to find. 63 write statements before the fix, 78 after. */
  const ANY_VERB = /\b(INSERT\s+INTO|UPDATE\s+[a-z_]\w*|DELETE\s+FROM|TRUNCATE|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE|CREATE\s+INDEX)\b/i;
  /* The same expression db.mjs applies, kept here on purpose and compared to it below — and
     the comparison is REAL, which it was not when this block first shipped. The sentence said
     "compared to it below" and nothing below compared it: the only assertion against db.mjs
     tested the join, never the verb pattern, so this scanner proved that ITS OWN regex saw
     every statement while db.mjs's could have drifted to anything. An external review found
     the sentence describing a comparison that did not exist. Same precedent as the labels and
     the CSV columns: a duplicated rule is only safe while something reads both copies. */
  const WRITE_VERB = /^\s*(?:WITH\b[\s\S]*?\b)?(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE)\b/i;
  let writes = 0; const blind = [];
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const re = /\bsql`/g; let m;
    while ((m = re.exec(src))) {
      let i = m.index + m[0].length, depth = 0, full = "";
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === "\\") { full += src[i] + src[i + 1]; i++; continue; }
        if (c === "`" && depth === 0) break;
        if (c === "$" && src[i + 1] === "{") { depth++; i++; full += "${"; continue; }
        if (depth > 0) { if (c === "{") depth++; if (c === "}") depth--; continue; }
        full += c;
      }
      if (!ANY_VERB.test(full)) continue;         /* a read */
      writes++;
      /* What noteStatement() is handed: the literal fragments, joined. */
      const joined = full.split("${").join(" ");
      if (!WRITE_VERB.test(joined)) blind.push(path.basename(f) + ":" + src.slice(0, m.index).split("\n").length);
    }
  }
  check("every modifying statement is one the write counter can see",
    writes > 70 && blind.length === 0,
    blind.length ? blind.join(", ") : `only ${writes} write statements found — the walk missed the tree`);
  const dbSrc = fs.readFileSync(path.resolve(HERE, "..", "netlify", "lib", "db.mjs"), "utf8");
  check("and the counter reads every fragment, not just the first",
    /Array\.from\(strings\)\.join\(" "\)/.test(dbSrc),
    "noteStatement() in netlify/lib/db.mjs is back to strings[0] — the CTE write above is invisible again");
  /* THE COPY ABOVE IS THE ONE db.mjs USES, character for character. Read out of the file as
     source text rather than imported, because WRITE_VERB is module-private there and exporting
     it to be tested would change the shipped file to suit the test. */
  const dbVerb = /^const WRITE_VERB = (\/.*\/i);$/m.exec(dbSrc);
  check("and the pattern this scan used is the pattern db.mjs applies",
    !!dbVerb && dbVerb[1] === String(WRITE_VERB),
    dbVerb ? `db.mjs: ${dbVerb[1]}\n         p5:     ${String(WRITE_VERB)}`
           : "WRITE_VERB could not be read out of netlify/lib/db.mjs — the declaration moved or changed shape");
}

/* --- AN EXPORT IS AN ACT, NOT A LOOK. AUD-001, 3 September 2026. ---
 *
 * Read-only actions write no row by design, and that rule was applied to six actions that
 * hand a whole file over: the roster, the change log, the events file, the notice
 * acceptances, the training records and the sign-in addresses. Taking a copy of everybody's
 * details out of the building left no trace anywhere.
 *
 * EACH ONE IS CHECKED SEPARATELY — exactly one row, a count in it, and NOTHING out of the
 * file. "One row" alone would pass on a handler that logged twice for one of them; "no
 * payload" alone would pass on one that logged nothing at all. */
/* AND THE LIST BELOW IS DERIVED FROM, NOT TRUSTED AGAINST, THE ROUTER. Six exports were
   flagged when AUD-001 landed and adminSiteBackup — the whole intranet in one file — was
   flagged a day later with no entry in LABEL, so it logged as a derived "Site backup" while
   the other six said a copy had been taken. Counted 4 September 2026. This reads the flag out
   of the router's own files, so the NEXT export to arrive without a label fails here rather
   than shipping a row nobody looks twice at. */
{
  const actions = path.resolve(HERE, "..", "netlify", "actions");
  const files = fs.readdirSync(actions).filter((f) => f.endsWith(".mjs"))
    .map((f) => path.join(actions, f))
    .concat([path.resolve(HERE, "..", "netlify", "functions", "api.mjs")]);
  const flagged = new Set();
  for (const f of files) {
    let current = "";
    for (const line of fs.readFileSync(f, "utf8").split("\n")) {
      const m = /^  ([A-Za-z][A-Za-z0-9]*):\s*\{/.exec(line);
      if (m) current = m[1];
      if (/_log:\s*\{\s*export:\s*true/.test(line) && current) flagged.add(current);
    }
  }
  const names = [...flagged].sort();
  const missing = names.filter((a) => !Object.prototype.hasOwnProperty.call(editlog.LABEL, a));
  check(`every action flagged as an export has its own label (${names.length} flagged)`,
        names.length > 0 && missing.length === 0,
        missing.length ? `no LABEL entry, so it logs as "${missing.map((a) => editlog.labelFor(a)).join('", "')}": ${missing.join(" ")}`
                       : "no export flag was found at all, so this check read nothing");
}

/* --- EDIT-4, 16 September 2026 · AN OVERWRITE IS RECORDED AS A CHANGE, NOT AS A CREATION. ---
 *
 * WHAT WAS WRONG. `_log.prev` was written by exactly ONE of 125 actions —
 * `grep -rn "prev:" netlify/actions/*.mjs` returned adminSetModuleVisibility and nothing else —
 * and migration 003 documents the column as `prev JSONB, -- what it was. NULL means "nothing was
 * there"`. So a director who rewrote a paragraph, renamed a link, retyped a contact or changed a
 * person's field produced a row asserting the field had previously been empty. "The resources
 * page lost half its rows overnight" is the question that table exists to answer, and for 124 of
 * 125 actions it could say who and when but not what it was.
 *
 * THE RULE THIS ENFORCES, and it is narrow on purpose: an action that OVERWRITES a stored value
 * AND ALREADY READS THE PREVIOUS VALUE IN THE SAME REQUEST must put it in `_log.prev`. Those are
 * the eight below. An action that reads nothing before it writes is not on this list, because
 * making it read would be a second database round trip bought with somebody's page load.
 *
 * SOURCE, NOT LIVE, deliberately: the live half of this file signs in and drives the router, and
 * a rule about which handlers SET a field is answerable from the handlers. Reading the shipped
 * file is also what catches the eighth action being added next month without one.
 *
 * CALIBRATED 16 September 2026 by removing `_log: { target: username, prev: wasValue }` from
 * adminSavePerson and running this file against a fresh rig. It reported
 *     FAIL  adminSavePerson records what the value was before it changed
 *     FAIL  the actions that set a before-image are 4 handlers plus the four list saves
 * — the named check AND the count, which is the pair that says a handler stopped setting it
 * rather than that the scan stopped reading. The other eight stayed green. Restored: 108 passed,
 * 0 failed. (A THIRD line went red with it, and it is worth knowing why: "a roster upload that
 * set no password is still recorded" is a LIVE check, and it fails on a SECOND run against the
 * same rig database whatever the source says — this file mutates what it reads, which is why
 * ops/check.mjs hands every suite its own database. Run it against a fresh one.) */
{
  const dir = path.resolve(HERE, "..", "netlify", "actions");
  const src = {
    "content.mjs": fs.readFileSync(path.join(dir, "content.mjs"), "utf8"),
    "people.mjs": fs.readFileSync(path.join(dir, "people.mjs"), "utf8"),
    "events.mjs": fs.readFileSync(path.join(dir, "events.mjs"), "utf8"),
  };
  /* WHERE the before-image is set, per action. Four of them share one helper — the three list
     saves and adminSetLinkHidden all answer through listSaveReply(), which is the one place
     their `prev` is written, so the helper is what is asserted for them rather than four copies
     of the same line. A handler is bounded from its own `name: {` to the next one, the same way
     the LOG-002 scan above bounds one. */
  const handler = (file, name) => {
    const text = src[file];
    const at = text.indexOf(`
  ${name}: {`);
    if (at < 0) return "";
    const next = text.slice(at + 4).search(/^  [A-Za-z][A-Za-z0-9_]*:\s*\{/m);
    return next < 0 ? text.slice(at) : text.slice(at, at + 4 + next);
  };
  /* The four list saves route their reply through this one helper, so this is their `prev`. */
  const listReply = /function listSaveReply\(saved\) \{[\s\S]*?_log: \{ prev: saved\.prev \}/.test(src["content.mjs"]);
  const WANTS = [
    ["adminSaveLinks", "content.mjs", () => listReply],
    ["adminSaveContacts", "content.mjs", () => listReply],
    ["adminSaveWorkshops", "content.mjs", () => listReply],
    ["adminSetLinkHidden", "content.mjs", () => listReply],
    ["adminSaveOverrides", "content.mjs", (b) => /_log: \{ prev: prevApplied \}/.test(b)],
    ["adminSaveResources", "content.mjs", (b) => /_log: \{ prev \}/.test(b)],
    /* PLAT-C1, 25 October 2026: the one-resource save from the pop-up logs that record's before
       and after, not the library's. */
    ["adminSaveResource", "content.mjs", (b) => /_log: \{ target: id, prev: was, next \}/.test(b)],
    /* BLK-ANN C4, 25 October 2026: an announcement edited after it is posted logs that row's
       before and after. */
    ["adminEditAnnouncement", "content.mjs", (b) => /_log: \{ target: id, prev: was, next: merged \}/.test(b)],
    ["adminSaveArea", "content.mjs", (b) => /_log: \{ target: areaId, prev \}/.test(b)],
    /* MR-5, 4 October 2026: the after-value is the changed fields too (`next: nowValue`), so a
       person save stops recording the whole posted record — the before-image is still required. */
    ["adminSavePerson", "people.mjs", (b) => /_log: \{ target: username, prev: wasValue(, next: nowValue)? \}/.test(b)],
    /* AM7-19: and the after-value is the event AS SAVED (`next: saved`), so the log compares saved with saved */
    ["adminSaveEvent", "events.mjs", (b) => /_log = \{ target: saved\.id, prev: current(, next: saved)? \}/.test(b)],
  ];
  for (const [name, file, has] of WANTS) {
    const body = handler(file, name);
    check(`${name} records what the value was before it changed`, !!body && has(body),
          body ? `no _log.prev in netlify/actions/${file}'s ${name} — an overwrite will log as a creation`
               : `netlify/actions/${file} has no handler called ${name} — the shape changed, fix the pattern`);
  }
  /* AND THE COUNT, so this block cannot quietly stop reading. The one action that always had it
     is adminSetModuleVisibility, so the floor is the nine above plus that one. */
  const setsPrev = new Set();
  for (const [file, text] of Object.entries(src)) {
    const re = /^  ([A-Za-z][A-Za-z0-9_]*):\s*\{/gm;
    const starts = []; let m;
    while ((m = re.exec(text))) starts.push({ name: m[1], i: m.index });
    starts.forEach((st, k) => {
      const raw = text.slice(st.i, k + 1 < starts.length ? starts[k + 1].i : text.length);
      if (/_log(:|\s*=)\s*\{[^}]*\bprev\b/.test(raw.replace(/\/\*[\s\S]*?\*\//g, " "))) setsPrev.add(file + " " + st.name);
    });
  }
  /* listSaveReply() is a module function, not a handler, so the four list saves are counted
     through the helper rather than found by this scan — named here so the number reads true. */
  check(`the actions that set a before-image are ${setsPrev.size} handlers plus the four list saves`,
        setsPrev.size >= 5, [...setsPrev].sort().join(", ") || "none — the scan read nothing");

  /* AND THE OTHER HALF, which this block did not read until the independent review of 16
     September 2026. Rule 2 is that a backend change lands in both halves in the same shape, and
     a before-image that is a DIFFERENT VALUE in the Mock is exactly the drift it exists to stop.
     mockListSetOv() declared `var prev` twice — once for the previous override map, which the
     merge uses, and again forty lines down for the previous whole-list compatibility copy. `var`
     has no block scope, so the second assignment won, and the Mock's `_log.prev` for links and
     workshops was a whole list where the server's is a map of differences. Contacts was right
     only because it has no rows key and returns above that line, which is why the demo looked
     fine. Read as source for the same reason the nine above are: a rule about which value a
     handler hands over is answerable from the handler. */
  const appSrc = fs.readFileSync(path.resolve(HERE, "..", "repo", "assets", "js", "app.js"), "utf8");
  const mockSetOv = (() => {
    const at = appSrc.indexOf("function mockListSetOv(s, kind, mine, hide, base) {");
    if (at < 0) return "";
    let depth = 0, started = false;
    for (let i = at; i < appSrc.length; i++) {
      if (appSrc[i] === "{") { depth++; started = true; }
      else if (appSrc[i] === "}") { depth--; if (started && depth === 0) return appSrc.slice(at, i + 1); }
    }
    return "";
  })();
  /* Comments blanked first, the same line LOG-002 above uses and for the same reason 153be23
     gave tools/make_map.py: a static check that reads documentation as code fails on the
     best-documented file — the paragraph naming the defect contains the words it counts. */
  const mockNoDoc = mockSetOv.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  const prevDecls = (mockNoDoc.match(/\bvar prev\b/g) || []).length;
  check("the Mock's list save hands over the same before-image the server does",
        !!mockSetOv && prevDecls === 1 && /var prev = mockListOv\(s, kind\);/.test(mockNoDoc) &&
        /_log = \{ prev: saved\.prev \}/.test(appSrc),
        !mockSetOv ? "repo/assets/js/app.js has no mockListSetOv — the shape changed, fix the pattern"
                   : `mockListSetOv declares \`prev\` ${prevDecls} time(s); a second \`var prev\` ` +
                     "overwrites the override map with the whole-list copy, so the two halves log " +
                     "different values for one save");
}

const EXPORTS = [
  ["adminRosterExport", {}, "The roster, downloaded"],
  ["adminEditsCsv", {}, "The change log, downloaded"],
  ["adminEventsCsv", {}, "The events file, downloaded"],
  ["adminNoticeCsv", {}, "Who has agreed, downloaded"],
  ["adminTrainingCsv", {}, "Training records, downloaded"],
  ["adminGoalsExport", {}, "Goals, downloaded"],
  ["adminSigninsIps", { password: STARTER + "-chosen-1" }, "Sign-in addresses revealed"],
];
for (const [name, payload, label] of EXPORTS) {
  const before = await count();
  const out = await api(name, payload, S);
  const after = await count();
  check(`${name} answers`, out.body.ok === true, JSON.stringify(out.body).slice(0, 140));
  check(`${name} writes exactly one row`, after === before + 1, `${before} -> ${after}`);
  const row = (await api("adminEdits", { what: name }, S)).body.edits[0];
  check(`${name}'s row reads as a download, not as a pane`, !!row && row.label === label,
    row ? row.label : "no row");
  check(`${name}'s row says how many rows left the building`,
    !!row && typeof (row.next || {}).rows === "number",
    JSON.stringify((row || {}).next || {}).slice(0, 160));
  /* NEVER THE PAYLOAD. The file itself is the one thing that must not be in the log, and the
     row is a few short fields, so its whole JSON is compared against the size of what was
     exported rather than against a list of field names a future export could sidestep. */
  const exported = String(out.body.csv || JSON.stringify(out.body.rows || out.body.ips || out.body.people || ""));
  check(`${name} stores none of what it exported`,
    !!row && JSON.stringify(row).length < 600 && (exported.length < 40 || JSON.stringify(row).indexOf(exported.slice(0, 40)) === -1),
    `the row is ${JSON.stringify(row || {}).length} characters, the file is ${exported.length}`);
}
/* THE SEVENTH EXPORT, AND THE BIGGEST — every person's roster row and every consent record in
   one file. Not every sign-in: REQ-10, 16 September 2026 — `signins` left the file on
   4 September (F1-5) and three comments went on saying otherwise. It is not in the list above because its row counts each STORE rather than rows: the
   other six hand over one table and say `rows`, and this one says how much of the whole
   intranet went with it. What is asserted is the same three things. */
{
  const before = await count();
  const out = await api("adminSiteBackup", {}, S);
  check("adminSiteBackup answers", out.body.ok === true, JSON.stringify(out.body).slice(0, 140));
  check("adminSiteBackup writes exactly one row", (await count()) === before + 1);
  const row = (await api("adminEdits", { what: "adminSiteBackup" }, S)).body.edits[0];
  check("adminSiteBackup's row reads as a download, not as a pane",
    !!row && row.label === "The whole of Connect, downloaded", row ? row.label : "no row");
  check("adminSiteBackup's row says how much of the site left the building",
    !!row && typeof ((row.next || {}).people) === "number" && typeof ((row.next || {}).kv) === "number",
    JSON.stringify((row || {}).next || {}).slice(0, 200));
  check("adminSiteBackup stores none of the file it handed over",
    !!row && JSON.stringify(row).length < 600,
    `the row is ${JSON.stringify(row || {}).length} characters`);
}

/* AND THE PASSWORD adminSigninsIps IS UNLOCKED WITH IS NOT IN ITS ROW. */
{
  const row = (await api("adminEdits", { what: "adminSigninsIps" }, S)).body.edits[0];
  check("revealing the sign-in addresses stores neither the password nor an address",
    !!row && JSON.stringify(row).indexOf(STARTER) === -1 && !/\d+\.\d+\.\d+\.\d+/.test(JSON.stringify(row)),
    JSON.stringify(row || {}).slice(0, 200));
}

/* --- housekeeping and signing in are not edits --- */
const beforeHousekeeping = await count();
const ev1 = await api("events", {}, S);
const ev2 = await api("events", {}, S);
/* Assert it ANSWERED first. A broken events action also fails to write a row, so without
   this line "housekeeping is not logged" goes green on an action that is simply erroring —
   which is how a missing import survived a full green run once already. */
check("the events page answers at all", ev1.body.ok === true && ev2.body.ok === true,
  JSON.stringify(ev1.body).slice(0, 140));
check("reading the events page is not a change anybody made",
  (await count()) === beforeHousekeeping,
  "the image sweep runs on that read; counting it would put a row in the log per page view");
const beforeLogin = await count();
await api("login", { username: USER, password: STARTER + "-chosen-1" });
check("signing in is not an edit — that is the sign-in log's job",
  (await count()) === beforeLogin);

/* --- a failed write is not recorded as a change --- */
const beforeBad = await count();
const bad = await api("adminSaveArea", { area: "not-an-area", cards: [] }, S);
check("a refused write is refused", bad.body.ok === false, JSON.stringify(bad.body).slice(0, 120));
check("and a refused write is not logged as a change", (await count()) === beforeBad);

/* --- a real password change stores no password --- */
const NEWPW = STARTER + "-x";
const pw = await api("changePassword", { current: STARTER + "-chosen-1", next: NEWPW }, S);
check("a password change goes through", pw.body.ok === true, JSON.stringify(pw.body).slice(0, 120));
/* Changing a password ends the sessions that were open on the old one — correct, and the
   reason this suite signs back in rather than reusing the cookie. */
const dead = (await api("adminEdits", {}, S)).body;
S = (await api("login", { username: USER, password: NEWPW })).cookie;
check("the old session is gone after a password change", dead.auth === true && !!S, JSON.stringify(dead).slice(0, 120));
const pwRow = (await api("adminEdits", { what: "changePassword" }, S)).body.edits[0];
check("the password change is recorded", !!pwRow);
/* LOG-005, 7 September 2026 — THE PASSWORD IS WITHHELD, THE SHAPE OF THE REQUEST IS NOT.
   This used to assert `next.withheld`: one sentence in place of the whole body. Nicholas, on
   the live log: "if a new password is uploaded all of the other details should get wiped, it
   should just be the password that gets redacted." So the assertion is now BOTH halves, and
   both are load-bearing — "no password in the row" alone passes on a handler that stores
   nothing at all, and "the fields are still there" alone passes on one that stores everything. */
check("the row says a password was set, and stores neither password",
  !!pwRow && JSON.stringify(pwRow).indexOf(STARTER) === -1 && JSON.stringify(pwRow).indexOf(NEWPW) === -1,
  JSON.stringify(pwRow || {}).slice(0, 200));
check("every value it did send is withheld by name, not by wiping the row",
  !!pwRow && pwRow.next && typeof pwRow.next === "object"
    && Object.keys(pwRow.next).length >= 2
    && Object.keys(pwRow.next).every((k) => pwRow.next[k] === "[not stored]"),
  JSON.stringify((pwRow || {}).next || {}).slice(0, 200));
/* AND THE CASE THE OLD RULE ACTUALLY COST. adminResetPassword writes the credentials table, so
   under the all-or-nothing rule its row said a password had been set and NOT WHOSE — the one
   fact a director reading this log needs. The username is an ID_KEYS field, already stored in
   the row's own target column, so withholding it here only made the row disagree with itself. */
{
  const victim = "reset-target@wisc.edu";
  await api("adminImportPeople", { csv: `Email,Full name,Role level\n${victim},Reset Target,Volunteer\n`, apply: true }, S);
  await api("adminResetPassword", { username: victim }, S);
  const rr = (await api("adminEdits", { what: "adminResetPassword" }, S)).body.edits[0];
  check("a password reset still says whose account it was",
    !!rr && rr.target === victim && JSON.stringify(rr.next || {}).indexOf(victim) !== -1,
    JSON.stringify(rr || {}).slice(0, 220));
}
/* AND THE ACTION THE WIDER TEST USED TO COST. adminSetTier writes the sessions row on purpose,
   so that a permission change does not wait six hours for the old session to expire. While
   `sessions` counted as a credential table, a promotion logged "Permissions", the person's
   address, and nothing about what they were promoted TO. */
{
  const promoted = "tier-target@wisc.edu";
  await api("adminImportPeople", { csv: `Email,Full name,Role level\n${promoted},Tier Target,Volunteer\n`, apply: true }, S);
  await api("adminSetTier", { username: promoted, tier: "director" }, S);
  const tr = (await api("adminEdits", { what: "adminSetTier" }, S)).body.edits[0];
  check("a permission change records what the permission became",
    !!tr && JSON.stringify(tr.next || {}).indexOf("director") !== -1 && /tier/.test(tr.summary || ""),
    JSON.stringify(tr || {}).slice(0, 220));
}

/* LOG-007 — A SMALL FILE IS STILL A FILE. The credential branch fires on a write to
   `credentials`. A roster whose password-bearing row was deselected writes `people` and
   `sessions` and no credential, so the branch stays quiet — and under 400 characters redact()
   stored the request verbatim, the spreadsheet with its Starting password cell included. Under
   the wider `sessions` rule this row was withheld whole, so narrowing the rule opened it.
   Found by the pre-push review of the 7 September change and reproduced against the router.
   Both halves are load-bearing again: "no password in the row" alone passes on an import that
   was never logged. Run against the tree before FILE_KEY existed, the second line fails on the
   password and the name, and nothing else in this file moves. */
{
  const keep = "file-keep@wisc.edu", drop = "file-drop@wisc.edu", PW = "Never-Stored-77!";
  const csv = `Email,Full name,Role level,Starting password\n${drop},File Drop,Volunteer,${PW}\n${keep},File Keep,Volunteer,\n`;
  const im = await api("adminImportPeople", { csv, apply: true, only: [keep] }, S);
  const fr = (await api("adminEdits", { what: "adminImportPeople" }, S)).body.edits[0];
  const text = JSON.stringify(fr || {});
  check("a roster upload that set no password is still recorded",
    im.body.ok === true && im.body.imported === 1 && !!fr, JSON.stringify(im.body).slice(0, 160));
  check("and the file it carried is stored as a shape, never as its contents",
    !!fr && text.indexOf(PW) === -1 && text.indexOf("File Drop") === -1
      && /not stored/.test(String(((fr || {}).next || {}).csv || "")),
    JSON.stringify((fr || {}).next || {}).slice(0, 200));
}

/* LOG-006 — AND A ROW SAYS WHAT CHANGED, not only what kind of thing changed.
   Most handlers set no `_log.summary`, so most rows carried a label, a target and an empty
   middle. describe() fills it from the request's FIELD NAMES — never a value, which is what
   makes it safe to run on a body this file is otherwise careful not to store. */
check("a row with no summary of its own still says which details changed",
  !!first && /^Changed /.test(first.summary || ""), JSON.stringify((first || {}).summary || ""));
check("and the description never carries a value, only field names",
  !!first && String(first.summary || "").indexOf("http") === -1
    && String(first.summary || "").indexOf(USER) === -1,
  JSON.stringify((first || {}).summary || ""));
await api("changePassword", { current: NEWPW, next: STARTER + "-chosen-1" }, S);
S = (await api("login", { username: USER, password: STARTER + "-chosen-1" })).cookie;

/* --- filters and paging --- */
const all = await count();
const allAudit = await auditRows();
const ownAudit = await auditRows({ who: USER });
const expectedOwn = allAudit.filter((r) => r.actor === USER);
check("filtering by person finds that person's changes",
  expectedOwn.length > 0 && allAudit.length === all
    && JSON.stringify(auditIds(ownAudit)) === JSON.stringify(auditIds(expectedOwn)),
  `${ownAudit.length} returned, ${expectedOwn.length} expected by ${USER}, ${all} overall`);
check("pre-existing audit rows remain in history and other actors stay outside the person filter",
  initialAudit.every((r) => allAudit.some((x) => x.id === r.id))
    && initialAudit.filter((r) => r.actor !== USER).every((r) => !ownAudit.some((x) => x.id === r.id)),
  `${initialAudit.length} pre-existing rows`);
const dated = await count({ since: "2020-01-01T00:00:00Z" });
check("a date filter reads without falling over", dated === all, `${dated} of ${all}`);
check("an impossible date range gives nothing", (await count({ since: "2999-01-01T00:00:00Z" })) === 0);
check("filtering by a person who has changed nothing gives nothing",
  (await count({ who: "nobody@wisc.edu" })) === 0);
const nLinks = await count({ what: "adminSaveLinks" });
check("filtering by what changed narrows it", nLinks < all && nLinks > 0, `${nLinks} of ${all}`);
check("searching matches the readable columns", (await count({ q: "links" })) > 0);
check("searching for something absent matches nothing", (await count({ q: "zzzznotathing" })) === 0);
const paged = (await api("adminEdits", { limit: 1, offset: 0 }, S)).body;
check("a page returns one row and the true total", paged.edits.length === 1 && paged.total === all,
  `${paged.edits.length} rows, total ${paged.total} of ${all}`);
const page2 = (await api("adminEdits", { limit: 1, offset: 1 }, S)).body;
check("the next page is a different row", page2.edits.length === 1 && page2.edits[0].id !== paged.edits[0].id);
const facets = (await api("adminEdits", {}, S)).body;
const actorCounts = new Map();
for (const r of allAudit) actorCounts.set(r.actor, (actorCounts.get(r.actor) || 0) + 1);
const actorTally = (rows) => rows.map((r) => [r.actor, Number(r.n)])
  .sort((a, b) => a[0].localeCompare(b[0]));
const expectedActors = [...actorCounts].map(([actor, n]) => ({ actor, n }));
check("the filters offer only what is actually there",
  JSON.stringify(actorTally(facets.who || [])) === JSON.stringify(actorTally(expectedActors))
    && (facets.what || []).some((w) => w.action === "adminSaveLinks"));
for (const { actor, n } of expectedActors) {
  const filtered = await auditRows({ who: actor });
  check("each actor filter returns exactly that actor's recorded rows",
    filtered.length === n && JSON.stringify(auditIds(filtered))
      === JSON.stringify(auditIds(allAudit.filter((r) => r.actor === actor))),
    `${actor}: ${filtered.length} returned, ${n} expected`);
}

/* --- the download --- */
const dl = (await api("adminEditsCsv", {}, S)).body;
check("the download has a header row and one line per change",
  dl.ok === true && dl.csv.split("\n")[0] === headHere.join(",") && dl.csv.split("\n").length === all + 1,
  `${dl.csv.split("\n").length - 1} lines for ${all} changes`);
check("the download honours the filters on screen",
  (await api("adminEditsCsv", { what: "adminSaveLinks" }, S)).body.rows < all);
check("no password is in the download", dl.csv.indexOf(STARTER) === -1 && dl.csv.indexOf(NEWPW) === -1);
check("the download says so when it is capped rather than implying it is everything",
  dl.capped === false && /capped/.test(fs.readFileSync(path.resolve(HERE, "..", "netlify", "functions", "api.mjs"), "utf8")));

/* --- who may read it --- */
const MEMBER = "member-editlog@wisc.edu";
await api("adminImportPeople", {
  csv: `Email,Full name,Role level\n${MEMBER},Test Member,Volunteer\n`, apply: true,
}, S);
await api("adminResetPassword", { username: MEMBER }, S);
const asMember = await api("adminEdits", {}, "");
check("a signed-out visitor gets nothing", asMember.body.ok === false && asMember.body.auth === true,
  JSON.stringify(asMember.body).slice(0, 120));

/* --- CH-1 and CH-4, his addendum of 4 October 2026: a viewer's own view of Change History leaves no
   row, because it is presentation; the organization default is a super admin's, and it is recorded. --- */
const countNow = async () => (await api("adminEdits", { limit: 1 }, S)).body.total;
const beforeView = await countNow();
const savedView = (await api("savePrefObject", { key: "elogView",
  value: { landing: "dashboard", rules: { areasOff: ["people"], minRecords: 5 } } }, S)).body;
check("a viewer's Change History view is stored as they chose it",
  savedView.ok === true && savedView.prefs && savedView.prefs.elogView && savedView.prefs.elogView.landing === "dashboard"
  && savedView.prefs.elogView.rules && savedView.prefs.elogView.rules.minRecords === 5, JSON.stringify(savedView).slice(0, 160));
check("…and saving it writes no row: a view is presentation, not a change", (await countNow()) === beforeView);
const oddView = (await api("savePrefObject", { key: "elogView", value: { landing: "all", sneaky: 1 } }, S)).body;
check("a view carrying a field this site does not keep is refused in words",
  oddView.ok === false && /does not carry "sneaky"/.test(oddView.error || ""), oddView.error);
const DIRX = "elog-director@wisc.edu", DIRX_PW = "elog-dir-Start-1";
await api("adminImportPeople", { csv: `Email,Name,Permission,Starting password\n${DIRX},Elog Director,director,${DIRX_PW}\n`, apply: true }, S);
let DX = (await api("login", { username: DIRX, password: DIRX_PW })).cookie;
/* CF-5: the imported director completes the remedy as well (a password change ends the
   session, so he signs back in on the chosen password), and the refusal below is then the
   tier boundary's own answer and not the must-change gate's. */
await api("changePassword", { current: DIRX_PW, next: DIRX_PW + "-chosen-1" }, DX);
DX = (await api("login", { username: DIRX, password: DIRX_PW + "-chosen-1" })).cookie;
const dirTry = (await api("adminSetEditLogDefaults", { rules: { kindsOff: ["role"] } }, DX)).body;
check("a director cannot set the organization default", dirTry.ok === false, JSON.stringify(dirTry).slice(0, 120));
const supSet = (await api("adminSetEditLogDefaults", { rules: { kindsOff: ["role", "nonsense"] } }, S)).body;
check("a super admin can, and what is stored is cleaned",
  supSet.ok === true && supSet.defaults && JSON.stringify(supSet.defaults.kindsOff) === '["role"]', JSON.stringify(supSet).slice(0, 160));
const listedCH = (await api("adminEdits", { limit: 5 }, S)).body;
check("the organization default comes back with the history",
  !!listedCH.defaults && JSON.stringify(listedCH.defaults.kindsOff) === '["role"]');
check("…and setting it is itself recorded, with what it was and what it became",
  (listedCH.edits || []).some((e) => e.action === "adminSetEditLogDefaults" && e.prev && e.next));
const mine = (await api("savePrefObject", { key: "elogView", value: { landing: "important" } }, S)).body;
check("a personal view is the viewer's own: the organization default did not change it",
  mine.ok === true && mine.prefs.elogView.rules === null && JSON.stringify(listedCH.defaults.kindsOff) === '["role"]');

/* ================================================================ AM7-19 · ONLY WHAT REALLY CHANGED
   Amendment 7, 5 Oct 2026: "An edit lists only the fields whose saved before and after values differ, not every field
   the form sent … a no-change save says so … never invent a previous value." The summary comes from changedPaths() over
   the record as it stood and as it was saved; the Mock carries twins, compared here over the same cases. */
{
  const grabFn = (name) => { const a = app.indexOf(`  function ${name}(`); if (a === -1) return null; const b = app.indexOf("\n  }\n", a); return b === -1 ? null : app.slice(a, b + 4); };
  const twinSrc = ["editIsObj", "editFlatPaths", "editChangedPaths", "editFieldWords", "editChangeSummary"].map(grabFn);
  const fw = /var EDIT_FIELD_WORDS = (\{[^}]*\});/.exec(app), sk = /var EDIT_DIFF_SKIP = (\[[^\]]*\]);/.exec(app);
  check("the Mock's what-really-changed twins are in app.js", twinSrc.every(Boolean) && !!fw && !!sk);
  if (twinSrc.every(Boolean) && fw && sk) {
    /* the twins read app.js's fmt for their sentences; outside the page, the same substitution the server's editlog uses */
    const fmtLike = (key, tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
    const M = new Function("EDIT_FIELD_WORDS", "EDIT_DIFF_SKIP", "fmt", twinSrc.join("\n") + "\nreturn { paths: editChangedPaths, sum: editChangeSummary };")(JSON.parse(fw[1].replace(/(\w+):/g, '"$1":')), JSON.parse(sk[1]), fmtLike);
    const ev = { id: "e1", name: "Craft Night", date: "2026-11-02", location: "Union South", whoFor: "Everyone", tags: ["a"], updatedAt: "x" };
    const CASES = [
      ["one field edited", ev, { ...ev, location: "Memorial Union", updatedAt: "y" }, ["location"], "Changed location"],
      ["a save with nothing different", ev, { ...ev, updatedAt: "z" }, [], "Saved with nothing different from before."],
      ["a field cleared", ev, { ...ev, location: "" }, ["location"], "Changed location"],
      ["an empty value and a missing one are the same", { a: "" }, { a: null, b: undefined }, [], "Saved with nothing different from before."],
      ["a wrapped request against a bare record", ev, { event: { ...ev, date: "2026-11-03" } }, ["date"], "Changed date"],
      ["four fields", ev, { ...ev, name: "N", date: "D", location: "L", whoFor: "W" }, ["name", "date", "location", "whoFor"], "Changed name, date, location and 1 more"],
      ["a list changed as a whole", ev, { ...ev, tags: ["a", "b"] }, ["tags"], "Changed tags"],
    ];
    for (const [label, prev, next, wantPaths, wantSum] of CASES) {
      const sp = editlog.changedPaths(prev, next), mp = M.paths(prev, next);
      check(`what really changed — ${label}: server and Mock agree`, JSON.stringify(sp) === JSON.stringify(wantPaths) && JSON.stringify(mp) === JSON.stringify(wantPaths) &&
            editlog.changeSummary(sp) === wantSum && M.sum(mp) === wantSum, JSON.stringify([sp, mp, editlog.changeSummary(sp || [])]));
    }
    check("no previous value is never invented: without a record as it stood there is no comparison", editlog.changedPaths(undefined, ev) === null && M.paths(null, ev) === null);
  }
  /* on the real function: one event, edited one field at a time */
  const made = (await api("adminSaveEvent", { event: { name: "AM7-19 Event", date: "2026-11-20", type: "Training", location: "Union South", whoFor: "Everyone" } }, S)).body;
  const evRow = ((made && made.events) || []).find((e) => e.name === "AM7-19 Event");
  const top = async () => ((await api("adminEdits", {}, S)).body.edits || [])[0] || {};
  const created = await top();
  check("a new event: no previous value is recorded and none is invented", !!evRow && created.action === "adminSaveEvent" && created.prev == null, JSON.stringify(created).slice(0, 200));
  const base = { id: evRow && evRow.id, name: "AM7-19 Event", date: "2026-11-20", type: "Training", location: "Union South", whoFor: "Everyone" };
  await api("adminSaveEvent", { event: { ...base, location: "Memorial Union" } }, S);
  const one = await top();
  check("editing one event field: the row names that field alone, saved before and saved after",
        one.summary === "Changed location" && one.prev && one.prev.location === "Union South" && one.next && one.next.location === "Memorial Union", JSON.stringify([one.summary, one.prev && one.prev.location, one.next && one.next.location]));
  await api("adminSaveEvent", { event: { ...base, location: "Memorial Union" } }, S);
  const same = await top();
  check("a save that changed nothing says so", same.summary === "Saved with nothing different from before.", same.summary);
  /* a location is required (EV_REQUIRED_FORM), so clearing it is refused, and a refused save writes no row */
  const refusedSave = (await api("adminSaveEvent", { event: { ...base, location: "" } }, S)).body;
  const afterRefusal = await top();
  check("a save the server refuses (a required field cleared) writes no row", refusedSave.ok === false && JSON.stringify(afterRefusal) === JSON.stringify(same),
        JSON.stringify([refusedSave.ok, afterRefusal.summary]));
  await api("adminSaveEvent", { event: { ...base, location: "Memorial Union", whoFor: "" } }, S);
  const cleared = await top();
  check("clearing a field: the row names it, from its value to empty", cleared.summary === editlog.changeSummary(["whoFor"]) && cleared.prev.whoFor === "Everyone" && (cleared.next.whoFor === "" || cleared.next.whoFor == null),
        JSON.stringify([cleared.summary, cleared.prev && cleared.prev.whoFor, cleared.next && cleared.next.whoFor]));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
if (fail) process.exitCode = 1;
