/**
 * CollectionModule.gs — Collection sheet. Per Chapter 8: collections can be
 * linked to a single invoice, multiple invoices, an advance payment, or a
 * credit adjustment.
 */

const CollectionRepository = {
  SHEET: 'Collection',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'COL', obj); }
};

const CollectionService = {

  record: function (payload, user) {
    const outlet = OutletRepository.byCode(payload.outletCode);
    if (!outlet) throw new Error('Outlet not found: ' + payload.outletCode);
    const amount = Number(payload.amount);
    if (!amount || amount <= 0) throw new Error('Collection amount must be greater than zero');

    const collection = CollectionRepository.insert({
      Collection_Date: todayStr(),
      Outlet_Code: outlet.Outlet_Code,
      Outlet_Name: outlet.Outlet_Name,
      Invoice_UID: payload.invoiceUid || '',
      Amount: amount,
      Payment_Mode: payload.paymentMode || 'Cash',
      Reference_No: payload.referenceNo || '',
      Cheque_Date: payload.chequeDate || '',
      Cheque_Status: payload.paymentMode === 'Cheque' ? 'Pending' : '',
      Collected_By: payload.collectedBy || user || '',
      Notes: payload.notes || ''
    });

    const newBalance = LedgerService.postCustomerEntry(outlet.Outlet_Code, outlet.Outlet_Name, 'Credit', amount,
      'Collection', collection.Row_UID, 'Collection (' + (payload.paymentMode || 'Cash') + ')');

    // If this invoice is now fully paid, update its Payment_Status
    if (payload.invoiceUid) {
      const invoice = SalesInvoiceRepository.byUid(payload.invoiceUid);
      if (invoice) {
        const alreadyReceived = Number(invoice.Cash_Received) + Number(invoice.UPI_Received) + Number(invoice.Cheque_Received);
        const totalReceived = alreadyReceived + amount;
        const newCredit = round2(Number(invoice.Grand_Total) - totalReceived);
        const status = newCredit <= 0 ? 'Paid' : (totalReceived > 0 ? 'Partial' : 'Credit');
        const field = payload.paymentMode === 'UPI' ? 'UPI_Received' : payload.paymentMode === 'Cheque' ? 'Cheque_Received' : 'Cash_Received';
        BaseRepository.updateFields('Sales_Invoice', invoice._row, {
          Credit_Amount: newCredit, Payment_Status: status,
          [field]: Number(invoice[field]) + amount
        });
      }
    }

    audit('Collection', 'Record', collection.Row_UID, user, 'Rs.' + amount + ' from ' + outlet.Outlet_Name);
    return { collectionUid: collection.Row_UID, newBalance: newBalance };
  },

  list: function (filters) {
    filters = filters || {};
    let rows = CollectionRepository.all();
    if (filters.outletCode) rows = rows.filter(function (r) { return r.Outlet_Code === filters.outletCode; });
    if (filters.dateFrom) rows = rows.filter(function (r) { return String(r.Collection_Date) >= filters.dateFrom; });
    if (filters.dateTo) rows = rows.filter(function (r) { return String(r.Collection_Date) <= filters.dateTo; });
    return rows.sort(function (a, b) { return b._row - a._row; });
  },

  /** Cheques currently Pending, for the cheque-lifecycle tracking Ch.1 calls out. */
  pendingCheques: function () {
    return CollectionRepository.all().filter(function (c) {
      return c.Payment_Mode === 'Cheque' && c.Cheque_Status === 'Pending';
    });
  },

  markChequeStatus: function (collectionUid, status, user) {
    const row = BaseRepository.findByUid('Collection', collectionUid);
    if (!row) throw new Error('Collection not found: ' + collectionUid);
    BaseRepository.updateFields('Collection', row._row, { Cheque_Status: status });
    audit('Collection', 'ChequeStatus', collectionUid, user, 'Status -> ' + status);
  }
};

function api_recordCollection(payload) { return CollectionService.record(payload); }
function api_listCollections(filters) { return CollectionService.list(filters); }
function api_getPendingCheques() { return CollectionService.pendingCheques(); }
function api_markChequeStatus(collectionUid, status) { return CollectionService.markChequeStatus(collectionUid, status); }
