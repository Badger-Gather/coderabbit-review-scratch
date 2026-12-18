/* The accessibility sweep's page list — the one list both engines read.

   ops/a11y.mjs (axe-core, the gate) and ops/a11y-crosscheck.mjs (pa11y /
   HTML_CodeSniffer, the report-only cross-check) scan the same pages, so the
   list lives here and both import it: a page added for one engine is scanned
   by the other, and the two reports stay comparable. Entries are
   [name, dev-auth user or null, path, optional setup, optional options];
   the cross-check scans pages at rest and does not run the setups. */
import { INFO_PAGES } from "../site/shared/pages.mjs";
import { trainingLayout } from "./training-layout-check.mjs";
import { recruitmentWizard } from "./recruitment-wizard-check.mjs";

/* Close the announcement pop-ups a fresh page opens on arrival, one after another, so the page's own controls can be
 * used and scanned. The policy pop-ups (/privacy/ and the others) are left open: they are what those pages show.
 * Defined here because two entries in the list below use it in their setups; ops/a11y.mjs imports it for its scan. */
export async function closeAnnouncements(p) {
  for (let i = 0; i < 6 && (await p.$("dialog.ann-dialog[open]")); i++) {
    await p.keyboard.press("Escape");
    await p.waitForTimeout(500);
  }
}

/* The base the list's one absolute address (the home-pencil-menu setup) is built from — the same
 * environment the sweep itself reads, so the two can never name different servers. */
const BASE = process.env.SPILL_BASE || "http://localhost:8888";

export const PAGES = [
  ["home", null, "/"],
  // The website's announcement pop-ups open on every fresh page (lib/announcements.js): scanned open here, closed elsewhere.
  ["home-announcement", null, "/", null, { keepPopups: true }],
  ...INFO_PAGES.map((p) => [`page${p.path.replace(/\/$/, "").replace(/\//g, "-")}`, null, p.path]),
  ["page-testimonials-all", null, "/testimonials/", async (pg) => { const b = await pg.$("#stories-next"); if (b) await b.click(); }],
  ["portal-signin", null, "/portal/#/signin"],
  ["portal-set-password", null, "/portal/#/set-password"],
  ["portal-local-resources", "jordan.rivera@example.org", "/portal/#/local-resources"],
  ["portal-training-sessions", "morgan.lee@example.org", "/portal/#/training-sessions"],
  ...["question","group"].map(kind=>[`page-recruitment-${kind}`,null,"/get-involved/",async(pg)=>{
    await pg.route("**/api/public/recruitment",r=>r.fulfill({json:{ok:true,enabled:true,groupsEnabled:true,signupReady:true,captchaSiteKey:"1x00000000000000000000AA"}}));
    await pg.reload();await pg.waitForSelector(".recruit-options button");await pg.waitForTimeout(1000);await closeAnnouncements(pg);
    await pg.click(kind==="group"?".recruit-group button":".recruit-options section:not(.recruit-group) button");
  }]),
  ["page-training-joined", null, "/get-involved/", trainingLayout],
  ["response-invalid", null, "/response/#t=not-a-real-token-for-the-accessibility-scan-0000"],
  // The private page with replies, resources and the feedback form: the editors' fictional sample (no token is read).
  ["response-sample", "casey.kim@example.org", "/response/?edit=1", async (p) => { await p.waitForSelector(".reply", { timeout: 10000 }); }],
  ["portal-home-supporter", "alex.moreno@example.org", "/portal/#/"],
  ["portal-assignments", "alex.moreno@example.org", "/portal/#/assignments"],
  ["portal-practice-trainee", "harper.quinn@example.org", "/portal/#/practice"],
  ["portal-queue", "jordan.rivera@example.org", "/portal/#/queue?tab=active"],
  ["portal-triage", "jordan.rivera@example.org", "/portal/#/triage"],
  ["portal-practice-send", "morgan.lee@example.org", "/portal/#/practice-send"],
  ["portal-membership", "morgan.lee@example.org", "/portal/#/membership"],
  ["portal-recruitment-membership", "morgan.lee@example.org", "/portal/#/membership?tab=recruitment"],
  ["portal-recruitment-director", "priya.natarajan@example.org", "/portal/#/membership?tab=recruitment"],
  ["portal-ops-recruitment", "morgan.lee@example.org", "/portal/#/ops/recruitment"],
  ["portal-recruitment-contact-options", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","options")],
  ["portal-recruitment-contact-cadence", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","cadence")],
  ["portal-recruitment-contact-review", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","review")],
  ["portal-recruitment-contact-reason", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"contact","reason")],
  ["portal-recruitment-availability-review", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"availability","review")],
  ["portal-recruitment-approval-templates", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"approval","templates")],
  ["portal-recruitment-approval-reason", "priya.natarajan@example.org", "/portal/#/ops/recruitment", pg=>recruitmentWizard(pg,"approval","reason")],
  ["portal-leadership", "priya.natarajan@example.org", "/portal/#/leadership"],
  ["portal-purge", "avery.chen@example.org", "/portal/#/purge"],
  ["portal-editor-site", "casey.kim@example.org", "/portal/#/content?tab=site"],
  ["portal-editor-theme", "casey.kim@example.org", "/portal/#/content?tab=theme"],
  ["portal-editor-email", "casey.kim@example.org", "/portal/#/content?tab=email"],
  ["portal-ops", "taylor.brooks@example.org", "/portal/#/ops"],
  ["portal-ops-health", "taylor.brooks@example.org", "/portal/#/ops/health"],
  // 20 October 2026: Tools › Mail (the queue's three folds, Sent open), Announcements with its editor, one Go To menu, Help folded.
  ["portal-mail", "taylor.brooks@example.org", "/portal/#/mail"],
  ["portal-mail-sent", "taylor.brooks@example.org", "/portal/#/mail", async (pg) => { await pg.locator("#main details.fold-card > summary").nth(1).click(); await pg.waitForTimeout(300); }],
  ["portal-announcements-editor", "taylor.brooks@example.org", "/portal/#/ops/announcements"],
  ["portal-announcements", "alex.moreno@example.org", "/portal/#/announcements"],
  ["portal-go-menu", "taylor.brooks@example.org", "/portal/#/", async (pg) => { if (await pg.isVisible("#go-btn")) { await pg.click("#go-btn"); await pg.waitForTimeout(300); } }],
  // The Help fold's heading sits outside the viewport inside the More pop-up, where a pointed click
  // never lands; it is clicked by script instead, and the open state it makes is what is scanned.
  ["portal-more-help", "taylor.brooks@example.org", "/portal/#/", async (pg) => { await pg.click(await pg.isVisible("#more-btn") ? "#more-btn" : "#tabbar .tab-more"); await pg.locator(".menu-fold.help-fold > summary").evaluate((el) => el.click()); await pg.waitForTimeout(300); }],
  // Roles & Permissions: Find a permission problem in each of its views, then the table under it.
  ["portal-ops-roles", "taylor.brooks@example.org", "/portal/#/ops/roles"],
  ["portal-ops-roles-person", "taylor.brooks@example.org", "/portal/#/ops/roles", async (pg) => { await pg.fill("#find-q", "Rowan"); await pg.press("#find-q", "Enter"); await pg.waitForSelector(".find-name"); await pg.waitForTimeout(300); }],
  ["portal-ops-roles-who", "taylor.brooks@example.org", "/portal/#/ops/roles?find=who&cap=case.queue"],
  ["portal-ops-roles-refused", "taylor.brooks@example.org", "/portal/#/ops/roles?find=refused"],
  // Settings with its guided changes, the first of them open, and the roster wizard.
  ["portal-ops-settings", "taylor.brooks@example.org", "/portal/#/ops/settings"],
  // First-run setup (Phase 3, W2): on this UW-profile server the page only states setup does not apply; the wizard itself is exercised on a provisioned instance.
  ["portal-setup", "taylor.brooks@example.org", "/portal/#/setup"],
  ["portal-ops-settings-wizard", "taylor.brooks@example.org", "/portal/#/ops/settings", async (pg) => { await pg.click(".wizard-card button"); await pg.waitForSelector("dialog.wizard[open]"); await pg.waitForTimeout(300); }],
  ["portal-roster-wizard", "morgan.lee@example.org", "/portal/#/membership", async (pg) => { await pg.click(".view-tabs-tools .menu-btn:has-text('Upload')"); await pg.click(".page-menu .menu-item:has-text('Roster')"); await pg.waitForSelector("dialog.wizard[open]"); await pg.waitForTimeout(300); }],
  ["apply", null, "/apply/"],
  ["status", null, "/status/", async (pg) => { await pg.waitForSelector(".status-part", { timeout: 10000 }); }],
  ["apply-session-step", null, "/apply/", async (pg) => { await pg.evaluate(() => sessionStorage.setItem("spill.apply.draft", JSON.stringify({ answers: {}, step: 3 }))); await pg.reload(); await pg.waitForTimeout(700); }],
  ["apply-last-step", null, "/apply/", async (pg) => { await pg.evaluate(() => sessionStorage.setItem("spill.apply.draft", JSON.stringify({ answers: {}, step: 4 }))); await pg.reload(); await pg.waitForTimeout(700); }],
  ["join-invalid", null, "/join/#t=not-a-real-token-for-the-accessibility-scan-0000"],
  // The bare #/applicants address lands on Membership › Onboarding since the combine
  // (3 December 2026); the Applicants section's own first screen is its Overview.
  ["portal-applicants", "morgan.lee@example.org", "/portal/#/applicants?tab=overview"],
  ["portal-applicants-checkin", "morgan.lee@example.org", "/portal/#/applicants?tab=checkin"],
  ["portal-applicants-answers", "morgan.lee@example.org", "/portal/#/applicants?tab=responses"],
  ["portal-myforms", "jules.bennett@example.org", "/portal/#/myforms"],
  ["portal-myform", "jules.bennett@example.org", "/portal/#/myforms/topic_form"],
  ["portal-editor-forms", "casey.kim@example.org", "/portal/#/content?tab=forms"],
  // The preview: the application's second step on the form sheet, and what it says once sent.
  ["portal-editor-forms-preview", "casey.kim@example.org", "/portal/#/content?tab=forms", async (pg) => { await pg.click("#fold-preview > summary"); await pg.waitForSelector(".forms-preview .form-steps"); await pg.click(".forms-preview .form-sheet-foot .btn-primary"); await pg.waitForTimeout(300); }],
  ["portal-editor-forms-sent", "casey.kim@example.org", "/portal/#/content?tab=forms", async (pg) => { await pg.click("#fold-preview > summary"); await pg.waitForSelector(".forms-preview .form-steps"); await pg.click(".forms-preview .form-steps li:last-child button"); await pg.click(".forms-preview .form-sheet-foot .btn-accent"); await pg.waitForSelector(".forms-preview .is-done"); }],
  // The frame around every page: Today, its pop-ups and menus, search, the tour and the pencil.
  ["portal-today", "jordan.rivera@example.org", "/portal/#/"],
  ["portal-today-waiting", "jordan.rivera@example.org", "/portal/#/?show=waiting"],
  ["portal-updates", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click("#bell-btn"); await pg.waitForTimeout(500); }],
  ["portal-search", "jordan.rivera@example.org", "/portal/#/", async (pg) => { if (!(await pg.isVisible("#portal-search"))) await pg.click(".search-open"); await pg.fill("#portal-search", "Harper"); await pg.waitForTimeout(800); }],
  ["portal-more", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click(await pg.isVisible("#more-btn") ? "#more-btn" : "#tabbar .tab-more"); await pg.waitForTimeout(300); }],
  ["portal-account", "jordan.rivera@example.org", "/portal/#/", async (pg) => { await pg.click(".account-btn"); await pg.waitForTimeout(300); }],
  ["portal-tour", "sam.okafor@example.org", "/portal/#/", async (pg) => { await pg.click(".tour-prompt .tour-go"); await pg.waitForSelector("dialog.coach[open]"); await pg.waitForTimeout(400); }],   // the walkthrough (portal/coach.js)
  ["portal-people", "morgan.lee@example.org", "/portal/#/people"],
  // 11 October 2026: People › Directory, the sign-in log and bans, and Imported Applications behind the gear.
  ["portal-directory", "alex.moreno@example.org", "/portal/#/directory"],
  // Supporters › Coverage, with the first day someone is away opened (a fresh server has none: the page as it is).
  ["portal-coverage", "jordan.rivera@example.org", "/portal/#/coverage", async (pg) => { const d = await pg.$('#main details[data-coverage="away"]'); if (d) await d.click(); await pg.waitForTimeout(300); }],
  ["portal-ops-signins", "taylor.brooks@example.org", "/portal/#/ops/signins"],
  ["portal-applicants-imported", "morgan.lee@example.org", "/portal/#/applicants?imported=1", async (pg) => { await pg.waitForSelector("dialog.imported-dialog[open]"); await pg.waitForTimeout(300); }],
  // 11 October 2026: Reminders, Held Mail, Practice with its two tabs, and the pages' ⋯ and Upload ▾ menus open.
  ["portal-reminders", "morgan.lee@example.org", "/portal/#/reminders"],
  ["portal-held", "morgan.lee@example.org", "/portal/#/held"],
  ["portal-practice-review", "jordan.rivera@example.org", "/portal/#/practice-review"],
  ["portal-membership-upload", "morgan.lee@example.org", "/portal/#/membership", async (pg) => { await pg.click(".view-tabs-tools .menu-btn:has-text('Upload')"); await pg.waitForTimeout(300); }],
  ["portal-queue-more", "jordan.rivera@example.org", "/portal/#/queue", async (pg) => { await pg.click(".tabs-row > .page-menu-wrap .menu-btn"); await pg.waitForTimeout(300); }],
  ["portal-today-trainee", "harper.quinn@example.org", "/portal/#/"],
  ["portal-pencil-menu", "casey.kim@example.org", "/portal/#/", async (pg) => { await pg.click(".edit-fab"); await pg.waitForTimeout(300); }],
  // The portal leaves the editor hint when it loads; then the homepage shows the pencil.
  ["home-pencil-menu", "casey.kim@example.org", "/portal/#/", async (pg) => { await pg.goto(`${BASE}/`); await pg.waitForSelector(".edit-fab"); await pg.click(".edit-fab"); await pg.waitForTimeout(300); }],
  // 19 October 2026: the floating ? with its list open (a page with no tutorial of its own), and Supporters' ⋯ open.
  ["portal-help-fab", "jordan.rivera@example.org", "/portal/#/account", async (pg) => { await pg.click(".help-fab"); await pg.waitForSelector(".help-fab-menu:not([hidden])"); await pg.waitForTimeout(200); }],
  ["portal-subnav-more", "morgan.lee@example.org", "/portal/#/applicants", async (pg) => { await pg.click("#subnav .menu-btn"); await pg.waitForTimeout(300); }],
];
