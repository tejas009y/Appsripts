/**
 * NEW in Phase 2.
 * A cheque is created automatically by SalesService when payment mode = CHEQUE.
 * This service only manages its lifecycle after that: RECEIVED -> DEPOSITED ->
 * CLEARED or RETURNED. A RETURNED (bounced) cheque re-opens the outlet's
 * outstanding balance by reversing the customer-ledger credit it had created.
 */
class ChequeService {
  static _repo() { return new Repository('CHEQUES'); }

  static list(options = {}) {
    let rows = this._repo().all();
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    if (options.outletId) rows = rows.filter(r => safeString(r['Outlet ID']) === safeString(options.outletId));
    rows.sort((a, b) => new Date(b['Cheque Date']) - new Date(a['Cheque Date']));
    return rows;
  }

  static deposit(chequeId, depositDate) {
    const repo = this._repo();
    const c = repo.findByPk(chequeId);
    if (!c) throw new Error('Cheque not found: ' + chequeId);
    Validator.chequeStatus(CHEQUE_STATUS.RECEIVED);
    if (c['Status'] !== CHEQUE_STATUS.RECEIVED) throw new Error('Only a RECEIVED cheque can be deposited (current: ' + c['Status'] + ')');
    repo.updateByPk(chequeId, { 'Status': CHEQUE_STATUS.DEPOSITED, 'Deposited Date': depositDate || today() });
    Audit.log('CHEQUE', 'DEPOSIT', chequeId, c, null);
    return repo.findByPk(chequeId);
  }

  static clear(chequeId, clearedDate) {
    const repo = this._repo();
    const c = repo.findByPk(chequeId);
    if (!c) throw new Error('Cheque not found: ' + chequeId);
    if (c['Status'] !== CHEQUE_STATUS.DEPOSITED) throw new Error('Only a DEPOSITED cheque can be cleared (current: ' + c['Status'] + ')');
    repo.updateByPk(chequeId, { 'Status': CHEQUE_STATUS.CLEARED, 'Cleared Date': clearedDate || today() });
    Audit.log('CHEQUE', 'CLEAR', chequeId, c, null);
    return repo.findByPk(chequeId);
  }

  /** Bounced cheque: reverse the payment so the outlet is outstanding again. */
  static markReturned(chequeId, remarks) {
    const repo = this._repo();
    const c = repo.findByPk(chequeId);
    if (!c) throw new Error('Cheque not found: ' + chequeId);
    if (c['Status'] === CHEQUE_STATUS.RETURNED) throw new Error('Cheque already marked RETURNED');

    repo.updateByPk(chequeId, { 'Status': CHEQUE_STATUS.RETURNED, 'Remarks': remarks || 'Bounced' });

    LedgerService.postCustomer({
      outletId: c['Outlet ID'], docType: LEDGER_DOC_TYPES.DEBIT_NOTE, docNo: c['SALES_ID'],
      docDate: today(), debit: toNumber(c['Amount']), credit: 0,
      reference: 'Cheque ' + c['Cheque No'] + ' bounced: ' + (remarks || '')
    });
    if (c['SALES_ID']) {
      const salesRepo = new SalesRepository();
      const sale = salesRepo.findByPk(c['SALES_ID']);
      if (sale) {
        salesRepo.updateByPk(c['SALES_ID'], {
          'Received Amount': round2(toNumber(sale['Received Amount']) - toNumber(c['Amount'])),
          'Outstanding Amount': round2(toNumber(sale['Outstanding Amount']) + toNumber(c['Amount']))
        });
      }
    }
    Audit.log('CHEQUE', 'RETURNED', chequeId, c, { remarks });
    return repo.findByPk(chequeId);
  }

  static pendingDeposit() { return this.list({ status: CHEQUE_STATUS.RECEIVED }); }
  static pendingClearance() { return this.list({ status: CHEQUE_STATUS.DEPOSITED }); }
}
