/* Editable display labels for internal states, and every error/success message the server can
 * return. (The staff-only errors live in system-internal.mjs, so their codes and texts never
 * publish; see isStaffErrorKey there.) The server sends a stable `code`; the browser shows the editable text for that code.
 * Internal identifiers (the part after `status.` and `errors.`) never change. */

export const SCREENS_SYSTEM = [
  { id: "status", label: "Status labels" },
  { id: "errors", label: "Messages and errors" },
  { id: "reasons", label: "Mail and filing reasons (coordinators and operations)" },
];

/* The short reasons the server records when it holds back, fails or files a message ("decision already
 * made", "sender is not the assigned supporter"). The server keeps writing its plain English (the audit
 * trail stays readable); pages show the editable wording for it, found by this key. A reason with no
 * row here (a mail provider's own error, say) is shown as it came. */

export const reasonKey = (text) => "reasons." + String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 70);

const E = (code, text) => ["errors." + code, text, "text", { label: code, max: 240 }];
const EV = (code, text, vars) => ["errors." + code, text, "text", { label: code, max: 240, vars }];
export const SYSTEM_FIELDS = [
  // The error pop-up's heading (17 November 2026): every error appears in the pop-up under
  // these words, whatever the error itself says.
  ["errors.popup.title", "Something went wrong", "text", { label: "Error pop-up heading", max: 60 }],


  // ---- errors and messages
  E("server.error", "Something went wrong on our side. Please try again."),
  E("network", "We couldn’t reach Badger SPILL. Check your connection and try again."),
  E("request.invalid", "Something in the form is missing or not allowed. Check each field and try again."),
  E("request.too_large", "That was too large to send."),
  E("photo.no_connect", "A photo goes on your Badger Supports Connect profile, and this account isn’t linked to one."),
  E("photo.too_big", "That photo is too large. Choose it again and it will be made smaller."),
  E("photo.not_picture", "That isn’t a photo SPILL can show. Choose a JPEG, PNG or WebP picture."),
  E("photo.too_large_file", "That photo is over the 12 MB limit. On a phone, share it at a smaller size, or screenshot it and use that."),
  E("request.cross_site", "That didn’t come from this site, so nothing was done."),
  E("rate.limited", "Too many attempts. Please wait a few minutes and try again."),
  // A decision or bulk send whose emails changed after they were shown (P S3, 25 October 2026).
  E("maintenance", "Badger SPILL is briefly unavailable for maintenance. Please try again soon."),
  E("config.missing", "This part of Badger SPILL hasn’t been set up yet, so nothing was done."),
  E("version.conflict", "Someone else changed this while you were working. Reload to see the latest version."),
  E("not_found", "That couldn’t be found."),
  E("auth.required", "Please sign in to continue."),
  E("auth.expired", "Your session ended. Please sign in again."),
  E("auth.revalidate_failed", "We couldn’t confirm your Badger Supports Connect account just now, so access is paused. Please try again shortly."),
  E("auth.intranet_unavailable", "Badger Supports Connect isn’t reachable right now. Please try again later."),
  // The backup sign-in door (23 November 2026): not set up yet, a roster record too old to
  // trust, and an act a backup session is barred from.
  E("auth.backup_unavailable", "The backup sign-in isn’t set up yet. Sign in through Badger Supports Connect."),
  E("auth.backup_stale", "SPILL’s copy of your record is too old to sign in with. Sign in through Badger Supports Connect."),
  E("auth.backup_limited", "This sign-in can’t do that. Sign in through Badger Supports Connect and try again."),
  E("auth.inactive", "Your Badger Supports Connect account is inactive, so Badger SPILL access is off."),
  E("auth.suspended", "Your Badger SPILL account is suspended. Contact the Membership Coordinator."),
  // G1, 30 October 2026: a Google sign-in arriving while Google sign-in is off here.
  E("auth.no_spill_access", "Your Badger Supports Connect account doesn’t have Badger SPILL access yet. Contact the Membership Coordinator."),
  E("auth.link_signin", "To link Badger Supports Connect, sign in to the Admin account with its password first, on this site’s own address, then try again."),
  E("auth.link_session", "The Admin session that started linking had ended, so nothing was linked. Sign in with the password and try again."),
  E("auth.link_taken", "That Badger Supports Connect account already signs in to the other Admin account, so nothing was linked."),
  E("auth.banned", "Badger SPILL’s portal can’t be reached from this network. If you think that’s a mistake, contact the SPILL Technical Coordinator."),
  E("auth.state_mismatch", "Your sign-in could not be confirmed between Badger Supports Connect and Badger SPILL. Please try again."),
  E("auth.master_failed", "That didn’t match. Check the account name and password, then try again."),
  // Standalone identity (multi-campus Phase 2, W2): worded for any campus — no Connect in them,
  // because the instances that show them have none.
  E("auth.local_failed", "That didn’t match. Check the email and password, then try again."),
  E("auth.not_member", "That account isn’t on this SPILL’s roster. Contact the Membership Coordinator."),
  E("auth.idp_token", "Your campus sign-in didn’t verify. Please try again."),
  E("auth.idp_unavailable", "Your campus sign-in isn’t reachable right now. Please try again later."),
  E("auth.set_token", "That set-password link has expired or already been used. Ask for a new one."),
  E("auth.password_weak", "Choose a stronger password: at least 15 characters, and not a common or obvious one."),
  E("auth.link_unavailable", "Account linking isn’t available on this site."),
  E("central.malformed", "That instruction is not in the form the central disable channel accepts. It was refused and logged.", 130),
  E("central.campus", "That instruction names another campus. It was refused and logged.", 100),
  E("central.reason", "A central disable is for safety or abuse only. That instruction was refused and logged.", 110),
  E("central.expired", "That instruction is expired, not yet valid, or lives too long. It was refused and logged.", 110),
  E("central.admin", "That instruction admin is not one this campus is set up to hear. It was refused and logged.", 110),
  E("central.signature", "That instruction signature does not verify. It was refused and logged.", 100),
  E("central.replay", "That instruction was already applied. It was refused and logged.", 100),
  E("central.no_account", "No account on this campus holds that address. The instruction was refused and logged.", 110),
  E("master.password_short", "Use at least 8 characters for the new password."),
  E("feedback.closed", "Feedback isn’t being collected right now."),
  E("feedback.consent", "Tick the box to agree before sending your testimonial."),
  E("feedback.too_short", "Write a little more before sending."),
  E("feedback.already_rated", "You’ve already rated these responses."),
  E("intake.closed", "Badger SPILL isn’t accepting new messages through this site right now."),
  E("intake.break", "Badger SPILL is on a break, so messages can’t be sent right now."),
  E("email.required", "Enter your email address."),
  E("email.invalid", "Enter a complete email address, like netid@wisc.edu."),
  E("email.domain", "Use an address ending in @wisc.edu"),
  E("message.required", "Write your message before sending."),
  E("message.too_short", "Please write a little more so a supporter has something to respond to."),
  E("message.too_long", "Your message is longer than the limit. Please shorten it."),
  E("captcha.required", "Please complete the verification check."),
  E("captcha.failed", "The verification check didn’t go through. Please try it again. If it keeps failing, email admin@badgersupports.org and a person will help you another way."),
  E("bug.describe", "Describe what went wrong in a few words."),
  E("bug.too_long", "That’s more than 2,000 characters. Shorten it and try again."),
  E("bug.limit", "That’s 30 reports today, the most for one day. Try again tomorrow."),
  // A Student Supporter's question about a SPILL (netlify/lib/domain/questions.mjs)
  // Who can't be offered a SPILL and why, each with what puts it right (netlify/lib/domain/assignments.mjs › ineligibility).
  E("response.empty", "Write your response before submitting."),
  E("response.too_long", "Your response is longer than the limit."),
  E("response.wrong_state", "A response can’t be submitted for this assignment now."),
  E("link.invalid", "This link isn’t valid."),
  E("link.expired", "This link has expired."),
  E("link.revoked", "This link is no longer active."),
  E("recipient.session_expired", "This view has closed. Open the link in your email again."),
  E("rights.session_expired", "This page has closed. Open the link in your email again."),
  E("rights.bad_kind", "Say what you are asking for."),
  E("rights.no_words", "Write what you are asking for first."),
  E("rights.too_long", "That is too long. At most 2,000 characters."),
  E("rights.already_filed", "This link has already filed a request."),
  E("rights.not_found", "That request could not be found."),
  E("rights.handled", "This request is already handled."),
  E("identity.purged", "Identity mapping purged"),
  E("identity.unavailable", "The submitter’s address can’t be shown right now."),
  E("alumni.empty", "The alumni file has no rows. Check you copied the whole spreadsheet."),
  E("alumni.too_many", "That alumni file is too long to upload at once. Split it and upload each part."),
  E("alumni.not_found", "That person isn’t on the alumni list any more. Reload the page."),
  E("alumni.closed", "Sign-ups for alumni updates are closed."),
  E("alumni.name_missing", "Enter your name."),
  E("alumni.name_long", "Use 120 characters or fewer for your name."),
  E("alumni.email_missing", "Enter your email address."),
  E("alumni.email_invalid", "Enter an email address like name@example.com."),
  E("alumni.years_long", "Use 120 characters or fewer for your years."),
  E("resources.stale", "The resource list hasn’t been refreshed recently enough to recommend from it."),
  E("resources.unavailable", "The resource list isn’t available yet."),
  E("resources.not_found", "That resource isn’t in the approved list."),
  E("saved", "Saved."),
  E("published", "Published."),
  E("sent_to_queue", "Queued to send.")
];
