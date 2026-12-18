/**
 * Settle "uncertain" sends from the Sent folder.
 *
 * found     → the backend records it as sent (once, with the attempt's time).
 * not found → the backend returns it to the queue for one more send.
 *
 * Gmail's search index can lag a fresh send by minutes, and a false "not found" would send twice,
 * so a message is only judged once its claim is older than SPILL_RECONCILE_MIN_AGE_MIN (default 30).
 */

function reconcileUncertain() {
  if (!transportEnabled_()) {
    Logger.log('Badger SPILL: SPILL_TRANSPORT_ENABLED is not "true"; nothing reconciled.');
    return {skipped: 'disabled'};
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {skipped: 'locked'};
  try {
    var minAge = Number(PropertiesService.getScriptProperties().getProperty(SPILL_MAIL_PROP.RECONCILE_MIN_AGE) || SPILL_MAIL.RECONCILE_MIN_AGE_MINUTES);
    var list = spillCall_('mail.uncertainList', {});
    if (!list.ok) throw new Error('mail.uncertainList refused (' + (list.code || list.httpStatus) + ')');
    var results = [];
    (list.messages || []).forEach(function (m) {
      var claimedAt = m.claimedAt ? new Date(m.claimedAt) : null;
      if (claimedAt && !isNaN(claimedAt) && Date.now() - claimedAt.getTime() < minAge * 60000) {
        results.push({id: m.id, waiting: true});
        return;
      }
      var found = findSentByReference_(m.reference || m.id, '7d');
      var res = spillCall_('mail.reconcile', found ? Object.assign({id: m.id, found: true}, found) : {id: m.id, found: false});
      results.push({id: m.id, found: !!found, status: res.ok ? res.status : 'refused:' + res.code});
    });
    PropertiesService.getScriptProperties().setProperty(SPILL_MAIL_PROP.LAST_RECONCILE_RUN, new Date().toISOString());
    return {checked: results.length, results: results};
  } catch (err) {
    recordTransportError_('reconcileUncertain', err);
    throw err;
  } finally {
    lock.releaseLock();
  }
}
