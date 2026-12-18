/**
 * "Send practice SPILL…" — the Administration entry point to the backend's practice workflow.
 *
 * The dialog mints ONE command id when it opens. Every Preview/Send from that dialog, and every
 * automatic retry, carries the same id, so the backend executes the send once however many times
 * the button or the network repeats it.
 *
 * Who pressed Send is proved with a Google-signed identity token for the person running the dialog
 * (ScriptApp.getIdentityToken()), never by the trigger owner and never by an address typed in a
 * cell. If the token cannot be verified, the backend answers "needs_portal_confirmation" with a link:
 * the coordinator signs in to the portal through the intranet and confirms there.
 */

function showPracticeDialog() {
  var template = HtmlService.createTemplateFromFile('PracticeDialog');
  template.commandId = Utilities.getUuid();
  var html = template.evaluate().setSandboxMode(HtmlService.SandboxMode.IFRAME).setWidth(760).setHeight(680);
  SpreadsheetApp.getUi().showModalDialog(html, 'Send practice SPILL');
}

function practiceReply_(res) {
  if (!res.ok) return {ok: false, code: res.code || 'error', message: res.message || ''};
  delete res.httpStatus;
  return res;
}

/** Ready trainees, published scenarios, reviewing coordinators and deadline policies. */
function practiceOptions() {
  return practiceReply_(spillCall_('practice.options', {}));
}

function practiceSelection_(payload) {
  var p = payload || {};
  var refs = Array.isArray(p.personRefs) ? p.personRefs.map(String).filter(Boolean) : [];
  if (!refs.length) throw new Error('Choose at least one trainee.');
  if (!p.scenarioVersionId) throw new Error('Choose a scenario.');
  if (!p.reviewerRef) throw new Error('Choose a reviewing coordinator.');
  if (!p.policyVersionId) throw new Error('Choose a deadline policy.');
  return {personRefs: refs, scenarioVersionId: String(p.scenarioVersionId), reviewerRef: String(p.reviewerRef), policyVersionId: String(p.policyVersionId)};
}

/** Who will receive it and exactly what it will say, before anything is sent. */
function practicePreview(payload) {
  return practiceReply_(spillCall_('practice.preview', practiceSelection_(payload)));
}

function practiceActor_() {
  var actor = {};
  try {
    var token = ScriptApp.getIdentityToken();
    if (token) actor.idToken = token;
  } catch (ignored) {}
  try {
    var email = Session.getActiveUser().getEmail();
    if (email) actor.claimedEmail = email;
  } catch (ignored) {}
  return actor;
}

/** Send. `payload.commandId` must be the id the dialog was opened with — never minted here. */
function practiceSend(payload) {
  var commandId = String((payload && payload.commandId) || '');
  if (!/^[A-Za-z0-9-]{8,80}$/.test(commandId)) {
    throw new Error('This dialog has no request id. Close it and open Badger SPILL › Send practice SPILL… again.');
  }
  var selection = practiceSelection_(payload);
  var body = Object.assign({commandId: commandId}, selection, {actor: practiceActor_()});
  return practiceReply_(spillCall_('practice.command', body));
}
