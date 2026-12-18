#!/usr/bin/env node
/* Rewrites docs/CONTENT-APPROVAL.md from the registry: every editable text marked `approve: true`
 * (a service fact, a confidentiality limit, crisis guidance, a testimonial) with its default. */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { FIELDS } from "../site/shared/registry.mjs";

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "..");
const cell = (v) => (typeof v === "string" ? v : JSON.stringify(v)).replace(/\n/g, " ⏎ ").replace(/\|/g, "\\|");
const rows = FIELDS.filter((f) => f.approve).map((f) => `| \`${f.key}\` | ${cell(f.label)} | ${cell(f.default)} |`);
const doc = `# Copy that needs the owner’s approval before launch

These editable texts state a service fact, a confidentiality limit, crisis guidance or a testimonial.
The defaults were written from the decided workflow and the intranet’s verified resource data
(UHS crisis line 608-265-5600 option 9, verified 2026-07-28 in the intranet catalog; 988 and 911 are
national). They are drafts for your approval, not claims checked against current operating coverage.
Edit them on the page itself (signed in as a content editor, the pencil at the bottom right of any
page › Edit the words on this page) or in Portal › Website & email › Website text, then publish. All of them but one are required text: they can be
reworded but never published empty. The exception is About This Website (\`panel.policy.about.body\`), empty
since 24 October 2026, which shows nothing while it stays empty.

The Privacy Policy (the Privacy Notice until 24 October 2026), Terms of Use and Accessibility Statement (the
\`panel.policy.*\`, \`panel.privacy.*\`, \`panel.terms.*\` and \`panel.accessibility.*\` rows) are Badger Supports’
own wording, supplied on 9 October 2026, amended by the owner on 11 October 2026 and replaced by the owner with
shorter text on 24 October 2026 (“Amend these terms”). The current version is in effect once published; the ones it
replaced are kept word for word in \`docs/policy-versions.mjs\`, a record: the pages show the current version only. They are
listed so that a later edit gets the same sign-off, and a later edit adds the version it replaces to that file.
The line under the SPILL button (\`home.form.agree\`) stays a line, not a tick box: the owner’s choice, 11 October 2026.

Nothing here promises continuous monitoring or an endorsement. The testimonials are the eleven from the old
site (\`panel.testimonials.items\`, the owner’s request, 7 October 2026). One time is stated, outside this list: after
sending, the confirmation says responses usually arrive within about N hours (\`home.form.success.when\`, the owner,
10 October 2026), N worked out from the deadline settings (48 with today’s, 60 in finals); whether that matches
operating coverage is still open (\`docs/OPEN-QUESTIONS.md\`). None of the texts listed here sets a time target: the
Accessibility Statement’s five business days to acknowledge a request went with the text it replaced on 24 October
2026.

Generated from \`site/shared/registry.mjs\` (fields with \`approve: true\`) by \`node ops/content-approval.mjs\`.

| Key | Where | Default text |
|---|---|---|
${rows.join("\n")}
`;
fs.writeFileSync(path.join(ROOT, "docs", "CONTENT-APPROVAL.md"), doc);
console.log(`content-approval: ${rows.length} texts`);
