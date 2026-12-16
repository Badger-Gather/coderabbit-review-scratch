/* ops/suite_myaccount.mjs — MY ACCOUNT VARIANT 2: A MEMBER'S OWN FIELDS (Nicholas's rulings of 14 Nov 2026
 * on the My Account variants: Variant 2 "Everything is a card", and Yes to self-editing).
 *
 * What it proves, on the real function:
 *   · a member saves the fields the registry classes as their own (tone "you") through saveMyFields, and the
 *     values come back cleaned by the registry's own reading — a graduation written "May 2028" is stored as
 *     the term "Spring 2028", a T-shirt size must be one of its list, an Instagram handle is stored as the
 *     handle itself (Treatment B, 15 Nov 2026) while the directory still serves it as the profile's own
 *     address, a pasted Instagram address is read down to its handle, and a link on another host is refused
 *     by name; LinkedIn takes the member's link — a schemeless one is stored as its address, a bare name is
 *     refused by name; a long fun fact is stored in full;
 *   · THE ROW IS THE SESSION'S: a body naming another member writes the caller's own row or nothing — the
 *     other member's record is untouched;
 *   · a field that is NOT the member's own (Workday ID) refuses the WHOLE save and names the field — a mixed
 *     body writes nothing at all;
 *   · an empty value clears the field; nobody signed out can save;
 *   · a later roster upload never writes over a field the member set themselves, and says so on the review —
 *     while a member who never self-edited takes the sheet's value, and blank cells clear nothing.
 *
 *   SITE=http://127.0.0.1:8899 node ops/suite_myaccount.mjs
 * Prints "N passed, M failed" — the stdout is the result. Every person here is fictional.
 */
process.env.BSI_LOCAL_DB = "1";
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const SITE = process.env.SITE || "http://127.0.0.1:8899";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "create fictional accounts and save their own profile fields");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { console.log(`${ok ? "  ok  " : " FAIL "} ${n}${ok || !d ? "" : `\n         ${d}`}`); ok ? pass++ : fail++; return ok; };
console.log(`\nMy Account — a member's own fields — ${SITE}\n${"=".repeat(70)}`);

let jar = "";
const api = async (action, payload = {}) => {
  const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar ? { cookie: jar } : {}) }, body: JSON.stringify({ action, ...payload }) });
  const m = /bsi_sess=([^;]*)/.exec(r.headers.get("set-cookie") || ""); if (m) jar = `bsi_sess=${m[1]}`;
  return r.json();
};
const signIn = async (u, p) => { jar = ""; const o = await api("login", { username: u, password: p }); if (o && o.ok && (await api("noticeState")).outstanding) await api("acceptNotice"); return o; };
const dir = async () => Object.fromEntries(((await api("directory")).people || []).map((p) => [p.email, p]));

const SUPER = "fields-super@wisc.edu", SPW = fx.DEMO_PASSWORD, PW = "local-fields-1";
const A = "fields-a@wisc.edu", B = "fields-b@wisc.edu";
await api("bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: SPW, name: "Fields Super", tier: "super", replace: true });
check("the seeded super admin signs in", (await signIn(SUPER, SPW)).ok === true);
const csv = (rows) => "Email,Name,Permission,Starting password,Pronouns,Expected graduation,T-shirt size\n" + rows.map((r) => r.join(",")).join("\n") + "\n";
const up = await api("adminImportPeople", { apply: true, csv: csv([
  [A, "A Fictional", "member", PW, "", "", ""],
  [B, "B Fictional", "member", PW, "", "", ""]]) });
check("two fictional members arrive by roster upload", up.ok === true, JSON.stringify(up).slice(0, 300));

jar = "";
check("signed out, nobody can save their own fields", (await api("saveMyFields", { fields: { pronouns: "x/y" } })).ok !== true);

check("member A signs in", (await signIn(A, PW)).ok === true);
const s1 = await api("saveMyFields", { fields: { pronouns: "she/her" } });
check("a member saves their own pronouns", s1.ok === true && s1.fields && s1.fields.pronouns === "she/her", JSON.stringify(s1));
let D = await dir();
check("…which the directory now serves on their profile", D[A] && D[A].pronouns === "she/her", JSON.stringify(D[A] && D[A].pronouns));

const s2 = await api("saveMyFields", { fields: { expectedGrad: "May 2028" } });
check("a graduation is stored as the term the registry reads it as", s2.ok === true && s2.fields.expectedGrad === "Spring 2028", JSON.stringify(s2));

const s3 = await api("saveMyFields", { fields: { workdayId: "WD-999" } });
check("a field that is not the member's own refuses the save and names the field",
      s3.ok !== true && /is set by the organisation/.test(s3.error || "") && /Workday/.test(s3.error || ""), JSON.stringify(s3));
const s4 = await api("saveMyFields", { fields: { pronouns: "they/them", workdayId: "WD-999" } });
D = await dir();
check("…and a mixed body writes nothing at all", s4.ok !== true && D[A].pronouns === "she/her" && !D[A].workdayId, JSON.stringify([s4.ok, D[A].pronouns, D[A].workdayId]));

const s5 = await api("saveMyFields", { fields: { tshirt: "HUGE" } });
check("a T-shirt size off its list is refused", s5.ok !== true && /from its list/.test(s5.error || ""), JSON.stringify(s5));
const s6 = await api("saveMyFields", { fields: { tshirt: "M" } });
check("…and one on the list is saved", s6.ok === true && s6.fields.tshirt === "M", JSON.stringify(s6));

const s7 = await api("saveMyFields", { fields: { instagram: "@fict.a" } });
check("an Instagram handle is stored as the handle itself (Treatment B)", s7.ok === true && s7.fields.instagram === "fict.a", JSON.stringify(s7));
D = await dir();
check("…which the directory still serves as the profile's own address", D[A] && D[A].instagram === "https://www.instagram.com/fict.a", JSON.stringify(D[A] && D[A].instagram));
const s8 = await api("saveMyFields", { fields: { instagram: "https://example.org/fict.a" } });
check("…and a link on another host is refused by name", s8.ok !== true && (s8.error || "") === "Unable to Save. That is not an Instagram handle or profile address.", JSON.stringify(s8));
const s8b = await api("saveMyFields", { fields: { instagram: "https://www.instagram.com/fict.b/" } });
check("a pasted Instagram address is read down to its handle", s8b.ok === true && s8b.fields.instagram === "fict.b", JSON.stringify(s8b));
const s8c = await api("saveMyFields", { fields: { instagram: "@@fict.a" } });
check("…and text with no handle in it is refused by name", s8c.ok !== true && (s8c.error || "") === "Unable to Save. That is not an Instagram handle or profile address.", JSON.stringify(s8c));

const l1 = await api("saveMyFields", { fields: { linkedin: "a-fictional" } });
check("LinkedIn takes the member's link — a bare name is refused by name", l1.ok !== true && (l1.error || "") === "Unable to Save. That is not a LinkedIn profile address.", JSON.stringify(l1));
const l2 = await api("saveMyFields", { fields: { linkedin: "linkedin.com/in/a-fictional" } });
check("…and a schemeless LinkedIn link is stored as its address", l2.ok === true && l2.fields.linkedin === "https://www.linkedin.com/in/a-fictional", JSON.stringify(l2));

const longFact = "Has run the same 5K every spring since 2019, collects pressed leaves from the Lakeshore Path, and once facilitated a Peer Support Group entirely in post-it notes.";
const f1 = await api("saveMyFields", { fields: { funFact: longFact } });
check("a long fun fact is stored in full (the paragraph box)", f1.ok === true && f1.fields.funFact === longFact, JSON.stringify(f1).slice(0, 300));

D = await dir();
const bPronBefore = D[B] ? D[B].pronouns : undefined;
const s9 = await api("saveMyFields", { username: B, fields: { phone: "(608) 555-0100" } });
const meA = ((await api("me")).profile || {});
check("a body naming another member writes the caller's own row only",
      s9.ok === true && !!meA.phone, JSON.stringify([s9.ok, meA.phone]));
await signIn(B, PW);
const meB = ((await api("me")).profile || {});
check("…and the member it named is exactly as they were", !meB.phone && (meB.pronouns || undefined) === (bPronBefore || undefined), JSON.stringify([meB.phone, meB.pronouns, bPronBefore]));
await signIn(A, PW);
const s10 = await api("saveMyFields", { fields: { phone: "" } });
const meA2 = ((await api("me")).profile || {});
check("an empty value clears the field", s10.ok === true && !meA2.phone, JSON.stringify([s10.ok, meA2.phone]));

/* the roster again: a new pronouns value for both — A's own stand, B takes the sheet's */
await signIn(SUPER, SPW);
const again = await api("adminImportPeople", { apply: true, csv: csv([
  [A, "A Fictional", "member", "", "ze/zir", "", ""],
  [B, "B Fictional", "member", "", "they/them", "", ""]]) });
check("a later upload says the self-set details were left as they are",
      /The personal details columns were left as they are on row \d+: those members set their own details\./.test(JSON.stringify(again)), JSON.stringify(again).slice(0, 400));
D = await dir();
await signIn(A, PW);
const meA3 = ((await api("me")).profile || {});
check("…A's own pronouns stand, B takes the sheet's, and blank cells cleared nothing of A's",
      D[A].pronouns === "she/her" && D[B].pronouns === "they/them" && meA3.tshirt === "M" && meA3.expectedGrad === "Spring 2028",
      JSON.stringify([D[A].pronouns, D[B].pronouns, meA3.tshirt, meA3.expectedGrad]));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
