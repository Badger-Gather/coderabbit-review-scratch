/* The centre console's wording table (Connect multi-organisation Phase 5).
 * Lean by design: every line the console shows or answers with is a default
 * here, in the console's own short, direct voice. There is no editable-text
 * store in this phase — a wording change is a code change, reviewed like one.
 * Placeholders ({name} and the like) are information only: a placeholder with
 * no value at render time is left standing rather than erroring. */

export const TEXT_DEFAULTS = {
  "brand.title": "Centre Console — Connect",
  "brand.name": "Connect",
  "brand.suffix": "Centre Console",

  "centre.keyMissing": "The centre signing key is not set on this console, so no signed act can run.",

  "password.tooShort": "Passwords are at least 15 characters.",
  "password.tooLong": "Passwords are at most 128 characters.",
  "password.blocklisted": "That password is on the blocklist. Choose another.",
  "password.containsEmail": "The password must not contain your email name.",
  "password.containsName": "The password must not contain your name.",

  "auth.adminIncomplete": "An admin needs a name and an email address.",
  "auth.adminUnknown": "No admin with that record exists.",
  "auth.currentMismatch": "The current password does not match.",
  "auth.failed": "Sign-in failed. Check the email and password and try again.",
  "auth.locked": "Too many failed sign-ins. Wait for the lock window to pass.",
  "auth.passwordReused": "The new password must differ from the current one.",
  "auth.revokeSelf": "An admin cannot revoke themselves.",

  "errors.notFound": "Not found.",
  "errors.tooLarge": "That request is too large.",
  "errors.badJson": "That request was not valid JSON.",
  "errors.unknownAction": "Unknown action.",
  "errors.signedOut": "Sign in first.",
  "errors.passwordChangeRequired": "Change your starting password first.",
  "errors.internal": "The console hit an error. The act was not done.",

  "registry.configInvalid": "That file is not an organisation config the registry can read.",
  "registry.configMissingField": "The config is missing its {field}.",
  "registry.instanceUnknown": "No instance with that id is registered.",
  "registry.closed": "That instance's channel is closed: its config pins no centre key, so the console sends it nothing.",

  "detail.noBaseUrl": "The console has no address for {program}.",
  "detail.badReply": "{program} answered in a form the console cannot read.",
  "detail.unreachableTimeout": "{program} did not answer in time.",
  "detail.unreachableFailed": "{program} could not be reached.",
  "detail.statusRefused": "The status read was refused: {code}.",
  "detail.statusRefusedShort": "refused: {code}",
  "detail.checksFailing": "One or more of the instance's own checks are failing.",
  "detail.notAnswering": "The instance is not answering: {code}.",

  "centre.reasonOnly": "An instance is disabled for safety or abuse only.",
  "centre.disableUnknown": "No disable with that record exists for this instance.",

  "passkey.failed": "That passkey proof did not verify.",
  "passkey.badRequest": "That passkey request is incomplete.",
  "passkey.signInAgain": "Prove it is you first, then try again.",
  "passkey.enrolPaused": "Too many refused passkey changes. Wait for the window to pass.",
  "passkey.already": "That passkey is already enrolled.",
  "passkey.notYours": "That passkey is not on your account.",
  "passkey.noneEnrolled": "Enrol a passkey first.",
  "passkey.defaultLabel": "Passkey {n}",
  "passkey.verificationRequired": "This act needs a fresh passkey proof bound to the act.",
};

let current = { ...TEXT_DEFAULTS };

/* No override store in this phase: the snapshot is the defaults. Kept in the
 * reference console's shape so the app can refresh wording per request. */
export async function refreshTexts() { current = { ...TEXT_DEFAULTS }; }
export function allTexts() { return { ...current }; }

export function txt(key, params = {}) {
  let line = current[key] || TEXT_DEFAULTS[key] || key;
  for (const [k, v] of Object.entries(params || {})) line = line.split(`{${k}}`).join(String(v));
  return line;
}
