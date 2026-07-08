/**
 * NEW in Phase 2.
 * Handles a customer payment that is NOT tied to one specific invoice --
 * e.g. "outlet paid ₹5,000 against their running balance", common when an
 * outlet clears several old bills with one payment. Applies the amount as a
 * single customer-ledger credit (oldest-balance-first is a reporting concern,
 * not a ledger concern -- the ledger only needs the total to be right).
 * Invoice-specific collections should use SalesService.recordPayment instead
 * so the specific invoice's Outstanding Amount stays accurate.
 */
class PaymentService {
  static recordStandalone({ outletId, amount, mode, referenceNo, bankName, date, receivedBy }) {
    const outlet = new OutletRepository().findByPk(outletId);
    if (!outlet) throw new Error('Outlet not found: ' + outletId);
    const amt = round2(toNumber(amount));
    Validator.positive(amt, 'Payment amount');
    Validator.oneOf(safeString(mode).toUpperCase(), Object.values(PAYMENT_MODE), 'Payment Mode');

    const paymentId = uuid();
    new Repository('PAYMENTS').insert({
      'PAYMENT_ID': paymentId, 'SALES_ID': '', 'Outlet ID': outletId, 'Payment Date': date || today(),
      'Payment Mode': safeString(mode).toUpperCase(), 'Amount': amt, 'Reference No': referenceNo || '',
      'Bank Name': bankName || '', 'Cheque Status': safeString(mode).toUpperCase() === PAYMENT_MODE.CHEQUE ? CHEQUE_STATUS.RECEIVED : '',
      'Status': DOC_STATUS.POSTED, 'Received By': receivedBy || '', 'Created On': isoNow()
    });

    LedgerService.postCustomer({
      outletId, docType: LEDGER_DOC_TYPES.PAYMENT_IN, docNo: paymentId, docDate: date || today(),
      debit: 0, credit: amt, reference: (mode || 'CASH') + (referenceNo ? ' Ref#' + referenceNo : '') + ' (against balance)'
    });

    DaybookService.post({
      docDate: date || today(), docType: DOC_TYPES.PAYMENT, docNo: paymentId, partyId: outletId,
      cash: mode === PAYMENT_MODE.CASH ? amt : 0, online: mode === PAYMENT_MODE.ONLINE ? amt : 0,
      cheque: mode === PAYMENT_MODE.CHEQUE ? amt : 0, credit: 0, reference: outlet['Outlet Name'] + ' - balance payment'
    });

    Audit.log('PAYMENT', 'CREATE', paymentId, null, { outletId, amt, mode });
    return { paymentId, outletId, amount: amt, newBalance: LedgerService.customerBalance(outletId) };
  }

  static forOutlet(outletId) {
    return new Repository('PAYMENTS').filter(r => safeString(r['Outlet ID']) === safeString(outletId));
  }

  static list(options = {}) {
    let rows = new Repository('PAYMENTS').all();
    if (options.outletId) rows = rows.filter(r => safeString(r['Outlet ID']) === safeString(options.outletId));
    if (options.fromDate) rows = rows.filter(r => new Date(r['Payment Date']) >= new Date(options.fromDate));
    if (options.toDate) rows = rows.filter(r => new Date(r['Payment Date']) <= new Date(options.toDate));
    rows.sort((a, b) => new Date(b['Payment Date']) - new Date(a['Payment Date']));
    return rows;
  }
}
