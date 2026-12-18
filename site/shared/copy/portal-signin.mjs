/* The portal words a signed-out visitor sees (split from portal.mjs 15 November 2026 so the
 * published site carries public copy only): the sign-in screens and the shell words around them.
 * Everything else the portal shows arrives through the API after sign-in. Same format as the
 * other copy modules: [key, default, type, options]. */

const T = (key, text, max = 120, vars = []) => [key, text, "text", { label: key.split(".").slice(1).join(" › "), max, vars }];
const P = (key, text, max = 800, vars = [], extra = {}) => [key, text, "para", { label: key.split(".").slice(1).join(" › "), max, vars, ...extra }];
const R = (row) => [row[0], row[1], row[2], { ...row[3], required: true }];   // never empty (see registry.mjs)

/* The invitation panel's own steps (preview v6, approved 14 November 2026): the panel shows a line of
 * text beside the first two steps only, so it carries its own list rather than the Get Involved
 * page's (panel.involved.steps), whose cards show a line beside every step. */
const SIGNIN_PANEL_STEPS = [
  { icon: "pencil", title: "Apply", text: "Choose a training session as you apply." },
  { icon: "calendar", title: "Come to Training", text: "Learn to write supportive replies." },
  { icon: "clipboard", title: "Fill In Your Forms", text: "" },
  { icon: "heart", title: "Start Supporting", text: "" },
];

export const PORTAL_SIGNIN_FIELDS = [

  // ---------------------------------------------------------------- shared shell
  T("portal.meta.title", "Badger SPILL Portal", 70),
  T("portal.brand", "Badger SPILL", 40),
  ["portal.brandImage", { src: "/assets/img/logo-wide-480.webp", alt: "" }, "image", { label: "Logo in the portal (header, sign-in and empty lists)", help: "Its own slot (S1 amendment, 5 November 2026): changing it changes the portal's logo only. The name is beside it, so leave the description empty." }],
  T("portal.skip", "Skip to Main Content", 40),
  T("portal.loading", "Loading…", 40),
  // ---- the failed page and the boot screens: these words are public because they are
  // the words a person sees when the portal’s internal words could not be fetched —
  // the standard failed page (portal.failed.*, portal.retry, portal.reference) is what
  // a failed words load lands on, and the boot screens (portal.boot.*) are drawn by
  // boot.js/door.js before the core loads. portal.reload is the boot screens’ button.
  T("portal.reload", "Reload", 30),
  T("portal.reference", "Reference: {{id}}", 60, ["id"]),
  T("portal.retry", "Try Again", 30),
  T("portal.failed.heading", "This Page Didn’t Load", 60),
  T("portal.failed.body", "Nothing was changed. Try again, or go back to Today.", 160),
  T("portal.failed.today", "Back to Today", 30),
  T("portal.boot.slowHeading", "This Is Taking Too Long", 60),
  T("portal.boot.slowBody", "The portal hasn’t answered yet. Check your connection, then try again.", 160),
  T("portal.boot.failedHeading", "The Portal Didn’t Load", 60),
  T("portal.boot.failedBody", "Part of the portal couldn’t be loaded. Nothing was changed. Try again.", 160),
  T("portal.boot.serverHeading", "The Site Is Having Trouble", 60),
  T("portal.boot.serverBody", "Something went wrong on our side, not with your sign-in. Try again in a little while.", 160),

  // ---- the testing bar: it sits on every page while testing mode is on, public pages
  // included, so its words are public. The note dialog the button opens is public for
  // the same reason. (The words of the testing tools themselves stay in portal.mjs.)
  T("testing.banner.public", "This site is in development mode. A message sent here is a test: it isn’t treated as a real SPILL, and no email is sent.", 200),
  T("testing.banner.tools", "Development Tools", 30),
  T("testing.note.button", "Add a Note", 30),
  T("testing.note.heading", "Leave a Review Note", 60),
  T("testing.note.help", "Describe the change needed. The current page and view are recorded with your note.", 200),
  T("testing.note.label", "Your Note", 30),
  T("testing.note.save", "Save Note", 30),
  T("testing.note.saved", "Note saved. Find every note in Development Tools.", 120),

  // ---------------------------------------------------------------- sign-in
  T("portal.signin.heading", "Sign In", 60),
  T("portal.signin.button", "Authenticate", 60),
  T("portal.signin.note", "The SPILL portal is for Student Supporters and SPILL staff only.", 120),
  T("portal.signin.devHeading", "Development Sign-In", 60),
  P("portal.signin.devBody", "Choose a fictional account. This list exists only on a development machine.", 300),
  T("portal.signin.devNoRole", "no SPILL role", 40),
  T("portal.signin.home", "Back to Homepage", 60),
  // Under the sign-in card: the way to become a Student Supporter (the owner, 17 October 2026: "offers you an opportunity
  // to apply to be a student supporter, try and have this be a stylized option").
  T("portal.signin.apply.heading", "Want to Be a Student Supporter?", 60),
  T("portal.signin.apply.body", "UW–Madison students, trained by Badger Supports, write the replies every SPILLer receives.", 160),
  T("portal.signin.apply.open", "Apply to Be a Student Supporter", 50),
  T("portal.signin.apply.short", "Apply", 30),
  T("portal.signin.learnMore", "Learn more", 40),
  T("portal.signin.showLess", "Show less", 40),
  T("portal.signin.apply.closed", "How to Get Involved", 50),
  ["portal.signin.panel.steps", SIGNIN_PANEL_STEPS, "list", { label: "Sign-in panel › steps", item: { icon: "icon", title: "text", text: "para" }, max: 8, approve: true }],
  T("portal.signin.signedOut", "You’re signed out.", 60),
  // ---- master admin sign-in (no intranet): only at /portal/a, which nothing links to
  T("portal.signin.master.heading", "Admin Sign-In", 60),
  P("portal.signin.master.body", "Admin accounts only. All other users sign in through Badger Supports Connect.", 300),
  T("portal.signin.master.user", "Account Name", 40),
  T("portal.signin.master.password", "Password", 40),
  T("portal.signin.master.submit", "Sign In", 30),
  T("portal.signin.master.working", "Signing In…", 30),
  T("portal.signin.master.missing", "Admin sign-in isn’t set up on this site yet. In Netlify, set {{names}}, then redeploy.", 200, ["names"]),
  T("portal.signin.master.connect", "Sign In with Badger Supports Connect Instead", 60),
  T("portal.signin.master.activateSummary", "First Sign-In with an Activation Code", 60),
  T("portal.signin.master.recoverSummary", "Forgot Your Password", 40),
  T("portal.signin.master.code", "Code", 30),
  T("portal.signin.master.newPassword", "New Password", 40),
  T("portal.signin.master.codeSubmit", "Continue", 30),
  T("portal.signin.master.recovered", "Your password is set. Sign in with it above.", 120),
  // ---- local account sign-in (standalone identity, Phase 2 W2): the pop-up adds this form only
  // on a campus whose config allows local accounts; UW–Madison never renders it.
  T("portal.signin.local.heading", "Sign In with a Password", 60),
  T("portal.signin.local.email", "Email", 40),
  T("portal.signin.local.password", "Password", 40),
  T("portal.signin.local.submit", "Sign In", 30),
  T("portal.signin.local.working", "Signing In…", 30),
  T("portal.signin.local.opening", "Opening the Portal…", 40),
  T("portal.signin.local.needEmail", "Enter your email.", 60),
  T("portal.signin.local.needPassword", "Enter your password.", 60),
  // ---- backup sign-in (a Connect campus's second door, 23 November 2026): the form
  // appears only after a Connect sign-in attempt has failed — Connect not answering
  // (error=auth.intranet_unavailable) or SPILL refusing Connect's answer
  // (error=auth.state_mismatch; widened by the owner, 2 December 2026) — and the door
  // is set up to run; never by default.
  // In that state the form is the email field and its button alone (the owner, 23
  // November 2026, later): the heading and the two helper lines below are registered
  // but no longer rendered, and the field's label is the owner's own wording.
  T("portal.signin.backup.heading", "Sign In with Google", 60),
  P("portal.signin.backup.note", "Use this door when Badger Supports Connect isn't working. Google checks your email. SPILL checks it against its roster.", 200),
  T("portal.signin.backup.outage", "Badger Supports Connect isn't reachable. Use this door instead.", 120),
  T("portal.signin.backup.email", "Try your @wisc.edu email.", 40),
  T("portal.signin.backup.submit", "Continue with Google", 40),
  T("portal.signin.backup.needEmail", "Enter your email.", 60),
  // ---- set a password (standalone identity, Phase 2 W2): the page a set-password link opens.
  T("portal.setpassword.heading", "Set Your Password", 60),
  P("portal.setpassword.body", "Use at least 15 characters. A memorable phrase works well.", 300),
  T("portal.setpassword.password", "New Password", 40),
  T("portal.setpassword.submit", "Set Password and Sign In", 40),
  T("portal.setpassword.working", "Setting Your Password…", 40),
  T("portal.setpassword.needPassword", "Enter a password.", 60),

  // ---------------------------------------------------------------- the frame: three places, search, updates, More, account
  T("portal.brandHome", "Badger SPILL — Today", 60),
  T("portal.loadingSlow", "Still loading… this is taking longer than usual.", 80),
  // The shared Cancel: the Cancel button of the testing note dialog shows on public
  // pages, so this one shell word is public too. Every other use is in the portal and
  // reads the same key.
  T("portal.cancel", "Cancel", 30),

  // master admin sign-in, the details
  T("portal.signin.master.show", "Show Password", 30),
  T("portal.signin.master.hide", "Hide Password", 30),
  T("portal.signin.master.needUser", "Enter your account name.", 60),
  T("portal.signin.master.needPassword", "Enter your password.", 60),
  T("portal.signin.master.opening", "Opening the Portal…", 40),
  T("portal.signin.master.security", "Admin sign-in is limited to a few tries, and every sign-in is recorded.", 120)
];
