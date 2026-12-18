/**
 * "Approve activation…" — a handoff to the portal, on purpose.
 *
 * Activation is Membership's recorded decision: the backend checks every required piece of
 * current-year evidence (practice approval included), issues the permanent SSID once, and only then
 * sends the "registered Student Supporter" email. The portal is where the approver's identity is
 * verified through the intranet sign-in and where the evidence is shown beside the button.
 *
 * The backend also accepts a verified workbook command (membership.activateCommand), but it needs
 * the SPILL person reference, which the workbook does not hold, and there is no service operation
 * that lists activation candidates. Rather than guess a person from a typed address, this dialog
 * points to the right screen and names the row that was selected.
 */

function showActivationDialog() {
  var template = HtmlService.createTemplateFromFile('ActivationDialog');
  template.portalUrl = portalUrl_('membership');
  template.hintName = '';
  template.hintEmail = '';
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getActiveSheet();
    var row = ss.getActiveRange().getRow();
    if (ss.getId() === SPILL_SYNC.ADMIN_ID && sheet.getName() === SPILL_SYNC.ONBOARDING_SHEET && row >= SPILL_SYNC.ADMIN_DATA_ROW) {
      var headers = sheet.getRange(SPILL_SYNC.ADMIN_HEADER_ROW, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
      var iName = headers.indexOf('Preferred Name');
      var iEmail = headers.indexOf('Wisc Email');
      if (iName >= 0) template.hintName = String(sheet.getRange(row, iName + 1).getDisplayValue() || '');
      if (iEmail >= 0) template.hintEmail = String(sheet.getRange(row, iEmail + 1).getDisplayValue() || '');
    }
  } catch (ignored) {}
  var html = template.evaluate().setSandboxMode(HtmlService.SandboxMode.IFRAME).setWidth(520).setHeight(260);
  SpreadsheetApp.getUi().showModalDialog(html, 'Approve activation');
}
