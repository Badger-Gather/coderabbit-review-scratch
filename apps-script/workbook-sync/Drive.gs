/**
 * Uploads on SPILL's onboarding forms, copied into the Badger Supports Google Drive.
 *
 *   files.pending → uploads on submitted forms that are not in Drive yet, a few at a time, bytes included
 *   Drive          → filed under SPILL_DRIVE_FOLDER_ID › program year › form › "Name (applicant ID)"
 *   files.ack      → each file's Drive ID and link (the portal shows "Open in Google Drive"), or why it
 *                    failed. Five failures and SPILL stops offering it until Operations › Health retries.
 *
 * Off until SPILL_DRIVE_FOLDER_ID is set (the ID at the end of the folder's address) and the key has
 * the ops:files scope. Files are checked against SPILL's SHA-256 before they are written. A file this
 * project already wrote (same name in the same folder) is reported again rather than written twice, so
 * a run that stops between writing and reporting does no harm. Nothing is deleted in Drive, ever, and
 * test uploads never arrive here.
 */

function pushFilesToDrive_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty(SPILL_PROP.DRIVE_FOLDER_ID);
  if (!folderId) return {skipped: SPILL_PROP.DRIVE_FOLDER_ID + ' is not set'};
  var root = DriveApp.getFolderById(folderId);
  var copied = 0;
  var failed = 0;
  for (var round = 0; round < SPILL_SYNC.DRIVE_ROUNDS; round += 1) {
    var res = spillCall_('files.pending', {limit: SPILL_SYNC.DRIVE_BATCH});
    if (!res.ok) throw new Error('files.pending refused (' + (res.code || res.httpStatus) + ')');
    var files = res.files || [];
    if (!files.length) break;
    var results = files.map(function (f) {
      try {
        var r = driveFileFor_(root, f);
        copied += 1;
        return {id: f.id, driveFileId: r.getId(), url: r.getUrl()};
      } catch (err) {
        failed += 1;
        return {id: f.id, error: spillSafeError_(err)};
      }
    });
    var ack = spillCall_('files.ack', {results: results});
    if (!ack.ok) throw new Error('files.ack refused (' + (ack.code || ack.httpStatus) + ')');
    if (!res.more) break;
  }
  props.setProperty(SPILL_PROP.LAST_DRIVE, new Date().toISOString() + ' — ' + copied + ' copied, ' + failed + ' failed');
  return {copied: copied, failed: failed};
}

/* The Drive file for one upload: the one already there under this name, or a new one. */
function driveFileFor_(root, f) {
  var bytes = Utilities.base64Decode(f.bytes);
  var digest = spillHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
  if (digest !== f.sha256) throw new Error('the file did not arrive intact (checksum differs)');
  var folder = root;
  (f.folder || []).forEach(function (name) { folder = driveChildFolder_(folder, name); });
  var same = folder.getFilesByName(f.fileName);
  if (same.hasNext()) return same.next();
  var file = folder.createFile(Utilities.newBlob(bytes, f.mime, f.fileName));
  file.setDescription('Badger SPILL upload ' + f.id + ' · form response ' + f.response + ' · ' + f.question);
  return file;
}

function driveChildFolder_(parent, name) {
  var clean = String(name || '').trim() || 'Other';
  var found = parent.getFoldersByName(clean);
  return found.hasNext() ? found.next() : parent.createFolder(clean);
}
