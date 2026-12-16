/* netlify/lib/fields.mjs's FIELDS, as JSON, for export_copy.py.

   The roster columns are content: a label a director types into their spreadsheet, a sentence
   explaining what the cell takes, and the other headings the importer will accept. All three are
   read on #/admin/import and none of them could be changed by any route — the file is server-side,
   so no key helper exists in it, and export_copy.py never read it.

   They are deliberately NOT made clickable. `label` and `aliases` are the headings the parser
   actually matches on; a director who edited those on the page would make the screen lie about
   what the importer accepts. Under the 28 August standard a string reachable through the sheet is
   reachable, and the sheet is the right route for a machine fact somebody may still need to reword.
*/
import { FIELDS } from "../../netlify/lib/fields.mjs";

const rows = [];
for (const f of FIELDS) {
  if (f.label) rows.push({ key: `roster:col:${f.key}:label`, text: String(f.label), kind: "Column heading" });
  if (f.takes) rows.push({ key: `roster:col:${f.key}:takes`, text: String(f.takes), kind: "Column requirement" });
  for (const a of f.aliases || []) {
    if (a) rows.push({ key: `roster:col:${f.key}:alias:${String(a).replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`,
                       text: String(a), kind: "Accepted heading" });
  }
}
process.stdout.write(JSON.stringify(rows));
