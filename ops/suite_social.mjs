/* ops/suite_social.mjs — INSTAGRAM AND LINKEDIN ON PROFILES (amendment 7, AM7-16; approved by Nicholas on 5 Oct 2026).
 *
 * What it proves:
 *   · socialUrlOf in netlify/lib/weburl.mjs and its twin in repo/assets/js/app.js agree on every case below: a handle or
 *     an address on the right host becomes that profile's own address; another host, a page that is not a profile, a
 *     script or a malformed handle becomes "" — and a deliberately broken copy is caught;
 *   · on the real function: a member saves their own links, a bad one is refused by name, an empty one clears it, and the
 *     directory serves only the checked address; nobody signed out can save;
 *   · the roster upload keeps a link as its address, names a row whose link is on neither site and leaves it out, and
 *     never writes over a link the member set themselves — and says so;
 *   · SOCIAL-LINKS (9 Oct 2026): a sheet with names, links and no email matches each row to the one account of that name
 *     and updates its two links only — a shared name, an unknown name and a blank one refused by name, no account
 *     created, the stored name kept, every other column named and left out, a file with no link column refused as it
 *     always was — and the two copies of the name keys agree.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_social.mjs         (or --no-http for the twins alone)
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const NO_HTTP = process.argv.includes("--no-http");
if (process.argv.slice(2).some((a) => a !== "--no-http")) { console.log("suite_social: REFUSED — the only argument is --no-http"); process.exit(0); }
if (!NO_HTTP) { const { refuseNonLocal } = await import("./target.mjs"); refuseNonLocal(SITE, "create fictional accounts and save their profile links"); }
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nProfile links — ${NO_HTTP ? "no server (the twins only)" : SITE}\n${"=".repeat(70)}`);

/* ---------------------------------------------------------------- 1 · the two copies of the rule */
const { socialUrlOf } = await import(path.join(ROOT, "netlify/lib/weburl.mjs"));
const appSrc = fs.readFileSync(path.join(ROOT, "repo/assets/js/app.js"), "utf8");
const grab = () => { const a = appSrc.indexOf("  function socialUrlOf("); if (a === -1) return null; const b = appSrc.indexOf("\n  }\n", a); return b === -1 ? null : appSrc.slice(a, b + 4); };
const twinSrc = grab();
check("the Mock's socialUrlOf was found in app.js", !!twinSrc);
const twin = (src) => new Function(src + "\nreturn socialUrlOf;")();
const CASES = [
  ["instagram", "fict.one", "https://www.instagram.com/fict.one"],
  ["instagram", "@fict_one", "https://www.instagram.com/fict_one"],
  ["instagram", "  https://www.instagram.com/fict.one/  ", "https://www.instagram.com/fict.one"],
  ["instagram", "instagram.com/fict.one?igsh=abc", "https://www.instagram.com/fict.one"],
  ["instagram", "http://instagram.com/Fict1", "https://www.instagram.com/Fict1"],
  ["instagram", "https://www.instagram.com.evil.test/fict", ""],
  ["instagram", "https://example.org/fict.one", ""],
  ["instagram", "javascript:alert(1)", ""],
  ["instagram", "fict..one", ""],
  ["instagram", ".fict", ""],
  ["instagram", "has space", ""],
  ["instagram", "", ""],
  ["linkedin", "https://www.linkedin.com/in/fict-one/", "https://www.linkedin.com/in/fict-one"],
  ["linkedin", "linkedin.com/in/fict-one", "https://www.linkedin.com/in/fict-one"],
  ["linkedin", "https://uk.linkedin.com/in/fict-one?trk=x", "https://www.linkedin.com/in/fict-one"],
  ["linkedin", "https://www.linkedin.com/pub/fict-one", "https://www.linkedin.com/in/fict-one"],
  ["linkedin", "https://www.linkedin.com/company/fict", ""],
  ["linkedin", "fict-one", ""],
  ["linkedin", "https://linkedin.com.evil.test/in/fict", ""],
  ["linkedin", "https://www.instagram.com/fict.one", ""],
  ["twitter", "fict", ""],
];
const M = twinSrc ? twin(twinSrc) : () => "?";
const bad = CASES.filter(([k, raw, want]) => socialUrlOf(k, raw) !== want);
check(`the server's rule gives the expected address in all ${CASES.length} cases`, !bad.length, JSON.stringify(bad.map(([k, r]) => [k, r, socialUrlOf(k, r)])));
const diff = CASES.filter(([k, raw]) => socialUrlOf(k, raw) !== M(k, raw));
check("the Mock's copy agrees with the server's on every case", !diff.length, JSON.stringify(diff.map(([k, r]) => [k, r, M(k, r)])));
const broken = twinSrc ? twin(twinSrc.replace('"https://www.linkedin.com/in/" + m[1]', 'm[0]')) : M;
check("a deliberately broken Mock copy is caught", CASES.some(([k, raw]) => socialUrlOf(k, raw) !== broken(k, raw)));

/* SOCIAL-LINKS (9 Oct 2026) — the spellings a name is matched by when an upload has no email: both copies, the same keys */
const { nameMatchKeys } = await import(path.join(ROOT, "netlify/lib/store.mjs"));
const cut = (head) => { const a = appSrc.indexOf(head); if (a === -1) return null; const b = appSrc.indexOf("\n  }\n", a); return b === -1 ? null : appSrc.slice(a, b + 4); };
const nkSrc = cut("  function nameMatchKeys("), npSrc = cut("  function nickParts(");
check("the Mock's nameMatchKeys was found in app.js", !!(nkSrc && npSrc));
const NK = [
  ["Katherine (Kat) Fictional-Lee", ["katherinekatfictionallee", "katfictionallee", "katherinefictionallee"]],
  ["  KAT   fictional-lee ", ["katfictionallee"]],
  ["José O'Neil", ["joseoneil"]],
  ["Alex Fictional (he/him)", ["alexfictionalhehim", "alexfictional"]],
  ["", []],
];
const nkBad = NK.filter(([raw, want]) => JSON.stringify(nameMatchKeys(raw)) !== JSON.stringify(want));
check(`the server's name keys are the expected ones in all ${NK.length} cases`, !nkBad.length, JSON.stringify(nkBad.map(([r]) => [r, nameMatchKeys(r)])));
const nkM = nkSrc && npSrc ? new Function(npSrc + nkSrc + "\nreturn nameMatchKeys;")() : null;
check("the Mock's name keys agree with the server's on every case", !!nkM && NK.every(([raw]) => JSON.stringify(nkM(raw)) === JSON.stringify(nameMatchKeys(raw))),
      nkM ? JSON.stringify(NK.map(([r]) => nkM(r))) : "");

/* ---------------------------------------------------------------- 2 · the real function */
if (!NO_HTTP) {
  let jar = "";
  const api = async (action, payload = {}) => {
    const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify({ action, ...payload }) });
    const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || ""); if (m) jar = `bsi_sess=${m[1]}`;
    return r.json();
  };
  /* CF-5, 21 November 2026 — every account here arrives on a starting password, so
     must_change stands and the router gate holds every non-remedy action until the
     person chooses their own. This helper completes the remedy on a first sign-in
     (changePassword is on the gate's allowlist) and remembers the chosen password —
     in this Map only, never in a fixture — so a later sign-in uses the word that now
     works; a sign-in the remembered word fails falls back to the starting one, for
     an account a later section has re-seeded. */
  const chosenPw = new Map();
  const signIn = async (u, p) => { jar = ""; let pw = chosenPw.get(u) || p; let o = await api("login", { username: u, password: pw }); if ((!o || !o.ok) && pw !== p) { pw = p; o = await api("login", { username: u, password: p }); } if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice"); if (o && o.ok && o.user && o.user.mustChange) { await api("changePassword", { current: pw, next: p + "-chosen-1" }); chosenPw.set(u, p + "-chosen-1"); } return o; };
  const SUPER = "social-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-social-1";
  const ONE = "social-one@wisc.edu", TWO = "social-two@wisc.edu", THREE = "social-three@wisc.edu";
  await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Social Super", tier: "super", replace: true });
  check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
  const csv = (rows) => "Email,Name,Permission,Starting password,Instagram,LinkedIn\n" + rows.map((r) => r.join(",")).join("\n") + "\n";
  const up = await api("adminImportPeople", { apply: true, csv: csv([
    [ONE, "One Fictional", "member", PW, "@fict.one", "linkedin.com/in/fict-one"],
    [TWO, "Two Fictional", "member", PW, "https://example.org/fict.two", ""],
    [THREE, "Three Fictional", "member", PW, "", ""]]) });
  const said = (up.problems || up.warnings || []).concat(up.notes || []).join(" | ");
  check("three fictional members arrive by roster upload", up.ok === true, JSON.stringify(up).slice(0, 300));
  check("…the row whose link is on neither site is named and that link left out", /The Instagram or LinkedIn column on row 3 is not a profile on either site, so it was left out\./.test(JSON.stringify(up)), said.slice(0, 300));
  const dir = async () => Object.fromEntries(((await api("directory")).people || []).map((p) => [p.email, p]));
  let D = await dir();
  check("the directory serves the uploaded links as each profile's own address",
        D[ONE] && D[ONE].instagram === "https://www.instagram.com/fict.one" && D[ONE].linkedin === "https://www.linkedin.com/in/fict-one", JSON.stringify(D[ONE] && [D[ONE].instagram, D[ONE].linkedin]));
  check("…and nothing for the link that was left out", D[TWO] && !D[TWO].instagram && !D[TWO].linkedin);

  jar = "";
  check("signed out, nobody can save links", (await api("saveMyLinks", { instagram: "fict.x" })).ok !== true);
  check("a member signs in", (await signIn(THREE, PW)).ok === true);
  check("a bad Instagram link is refused by name", (await api("saveMyLinks", { instagram: "https://example.org/x", linkedin: "" })).error === "Unable to Save. That is not an Instagram handle or profile address.");
  check("a bad LinkedIn link is refused by name", (await api("saveMyLinks", { instagram: "", linkedin: "https://www.linkedin.com/company/x" })).error === "Unable to Save. That is not a LinkedIn profile address.");
  const s1 = await api("saveMyLinks", { instagram: "@fict.three", linkedin: "https://uk.linkedin.com/in/fict-three/" });
  check("a member saves their own links, and gets back the checked addresses",
        s1.ok === true && s1.instagram === "https://www.instagram.com/fict.three" && s1.linkedin === "https://www.linkedin.com/in/fict-three", JSON.stringify(s1));
  D = await dir();
  check("…which every member now sees on that profile", D[THREE] && D[THREE].instagram === "https://www.instagram.com/fict.three" && D[THREE].linkedin === "https://www.linkedin.com/in/fict-three");
  const s2 = await api("saveMyLinks", { linkedin: "" });
  D = await dir();
  check("an empty link clears it and leaves the other as it was", s2.ok === true && !D[THREE].linkedin && D[THREE].instagram === "https://www.instagram.com/fict.three", JSON.stringify(s2));
  check("a member's save carries no username: it writes their own row only", (await api("saveMyLinks", { username: ONE, instagram: "fict.hijack" })).ok === true &&
        (await dir())[ONE].instagram === "https://www.instagram.com/fict.one");
  await api("saveMyLinks", { instagram: "@fict.three", linkedin: "" });

  /* the roster again: a different link for a member who set their own, and a new one for a member who did not */
  await signIn(SUPER, SPW);
  const again = await api("adminImportPeople", { apply: true, csv: csv([
    [ONE, "One Fictional", "member", "", "@fict.one.new", ""],
    [THREE, "Three Fictional", "member", "", "@fict.sheet", "linkedin.com/in/fict-sheet"]]) });
  check("a later upload never writes over a link the member set, and says so",
        /The Instagram and LinkedIn columns were left as they are on row 3: those members set their own links\./.test(JSON.stringify(again)), JSON.stringify(again).slice(0, 300));
  D = await dir();
  check("…the member's own link stands, while a member who set none takes the sheet's",
        D[THREE].instagram === "https://www.instagram.com/fict.three" && !D[THREE].linkedin && D[ONE].instagram === "https://www.instagram.com/fict.one.new",
        JSON.stringify([D[THREE].instagram, D[THREE].linkedin, D[ONE].instagram]));

  /* ---------------------------------------------------------------- 3 · a sheet with names and no email (SOCIAL-LINKS)
     His answer of 9 Oct 2026: "Both, I want you to edit the database to upload the profile buttons". His links sheet has
     names and no email, so the upload matches each row to the one account of that name, and only ever updates it. */
  const FOUR = "social-four@wisc.edu", FIVE = "social-five@wisc.edu", SIX = "social-six@wisc.edu";
  const more = await api("adminImportPeople", { apply: true, csv: csv([
    [FOUR, "Katherine (Kat) Fictional-Lee", "member", PW, "", ""],
    [FIVE, "Sam Twin", "member", PW, "", ""],
    [SIX, "Sam Twin", "member", PW, "", ""]]) });
  check("three more fictional members arrive by email, two of them with one name", more.ok === true, JSON.stringify(more).slice(0, 200));
  const nameCsv = "Name,Instagram Handle,LinkedIn URL\n" + [
    ["Kat Fictional-Lee", "@fict.kat", "linkedin.com/in/fict-kat"],
    ["TWO  FICTIONAL", "@fict.two.sheet", ""],
    ["Sam Twin", "@fict.sam", ""],
    ["Nobody Fictional", "@fict.nobody", ""],
    ["Three Fictional", "@fict.sheet.again", ""],
    ["", "@fict.noname", ""],
    ["Katherine Fictional-Lee", "@fict.kat.two", ""]].map((r) => r.join(",")).join("\n") + "\n";
  const dry = await api("adminImportPeople", { csv: nameCsv });
  const rowN = (rs, n) => ((rs && rs.rows) || []).find((x) => x.row === n) || {};
  check("a file with names and no email is read, its link columns known by their usual headers",
        dry.ok === true && !(dry.problems || []).some((p) => /is not a field this site knows/.test(p)), JSON.stringify(dry).slice(0, 400));
  check("…each name reaches its one account, by the nickname or in capitals, and the stored name is the one shown",
        rowN(dry, 2).username === FOUR && rowN(dry, 2).state === "update" && rowN(dry, 2).name === "Katherine (Kat) Fictional-Lee" &&
        rowN(dry, 3).username === TWO && rowN(dry, 3).state === "update", JSON.stringify([rowN(dry, 2), rowN(dry, 3)]));
  check("…a name two accounts share is refused, and says how to choose",
        rowN(dry, 4).state === "reject" && rowN(dry, 4).reason === 'More than one account is named "Sam Twin". Match this row by email instead.', JSON.stringify(rowN(dry, 4)));
  check("…a name nobody has is refused by name, and no account is created",
        rowN(dry, 5).state === "reject" && rowN(dry, 5).reason === 'No account is named "Nobody Fictional". Check the spelling against the roster.' && dry.created === 0,
        JSON.stringify([rowN(dry, 5), dry.created]));
  check("…a member's own link still stands, and a row with no name is refused",
        rowN(dry, 6).username === THREE && rowN(dry, 6).state === "nochange" &&
        rowN(dry, 7).state === "reject" && rowN(dry, 7).reason === "Name Required. This row cannot be matched to an account.", JSON.stringify([rowN(dry, 6), rowN(dry, 7)]));
  check("…and a second row for the same person is refused as a duplicate", rowN(dry, 8).state === "reject" && /is also on row 2/.test(rowN(dry, 8).reason || ""), JSON.stringify(rowN(dry, 8)));
  const done = await api("adminImportPeople", { csv: nameCsv, apply: true });
  D = await dir();
  check("applied, the two matched profiles carry the sheet's links, and nobody else changed",
        done.ok === true && D[FOUR] && D[FOUR].instagram === "https://www.instagram.com/fict.kat" && D[FOUR].linkedin === "https://www.linkedin.com/in/fict-kat" &&
        D[TWO].instagram === "https://www.instagram.com/fict.two.sheet" && D[FIVE] && !D[FIVE].instagram && D[SIX] && !D[SIX].instagram &&
        D[THREE].instagram === "https://www.instagram.com/fict.three", JSON.stringify({ done: JSON.stringify(done).slice(0, 200), four: D[FOUR] && [D[FOUR].instagram, D[FOUR].linkedin] }));
  const dry2 = await api("adminImportPeople", { csv: nameCsv });
  check("…the name it was matched by did not replace the stored one: the same file again changes nothing",
        rowN(dry2, 2).name === "Katherine (Kat) Fictional-Lee" && rowN(dry2, 2).state === "nochange" && rowN(dry2, 3).state === "nochange", JSON.stringify([rowN(dry2, 2), rowN(dry2, 3)]));
  const neither = await api("adminImportPeople", { csv: "Instagram,LinkedIn\n@fict.x,\n" });
  check("a file with neither an Email nor a Name column is refused, and says to add the email column",
        neither.ok !== true && neither.error === "The header is missing an email column. Download the file again and edit that copy.", JSON.stringify(neither));
  /* a name and no link column is an ordinary roster file with its email missing: refused as it always was (p2_accept) */
  const noLinks = await api("adminImportPeople", { csv: "Name,Directorate\nKat Fictional-Lee,Programs\n" });
  check("a file with names but no Instagram or LinkedIn column is refused as before, naming the email column",
        noLinks.ok !== true && noLinks.error === "The header is missing an email column. Download the file again and edit that copy.", JSON.stringify(noLinks));
  /* every other column a file matched by name carries is left out and named, so a name match moves the two links only */
  const extra = await api("adminImportPeople", { csv: "Name,Instagram,Title,Phone number\nKat Fictional-Lee,@fict.kat.extra,Fictional Title,(608) 555-0100\n" });
  check("a file matched by name names every other column it carries as left out",
        extra.ok === true && (extra.problems || []).includes('The column "Title" was left out: a file matched by name updates Instagram and LinkedIn only.') &&
        (extra.problems || []).includes('The column "Phone number" was left out: a file matched by name updates Instagram and LinkedIn only.'), JSON.stringify(extra.problems));
  check("…and its row changes the Instagram link and nothing else",
        rowN(extra, 2).username === FOUR && rowN(extra, 2).state === "update" && JSON.stringify(rowN(extra, 2).changes) === JSON.stringify(["Instagram"]),
        JSON.stringify(rowN(extra, 2)));
}

console.log(`\n${pass} passed, ${fail} failed`);
