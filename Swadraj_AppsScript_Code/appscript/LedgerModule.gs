/**
 * LedgerModule.gs — Customer_Ledger and Supplier_Ledger. Per Chapter 9,
 * postings are immutable: corrections happen via reversal entries, never
 * by editing history.
 */

const CustomerLedgerRepository = {
  SHEET: 'Customer_Ledger',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  forOutlet: function (outletCode) {
    return this.all().filter(function (e) { return e.Outlet_Code === outletCode; })
      .sort(function (a, b) { return a._row - b._row; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'CLE', obj); }
};

const SupplierLedgerRepository = {
  SHEET: 'Supplier_Ledger',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  forSupplier: function (supplierCode) {
    return this.all().filter(function (e) { return e.Supplier_Code === supplierCode; })
      .sort(function (a, b) { return a._row - b._row; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'SLE', obj); }
};

const LedgerService = {

  /** Posts a Debit or Credit entry for an outlet and returns the new running balance. */
  postCustomerEntry: function (outletCode, outletName, entryType, amount, referenceType, referenceUid, description) {
    const balance = this.getOutletBalance(outletCode);
    const newBalance = entryType === 'Debit' ? round2(balance + Number(amount)) : round2(balance - Number(amount));

    CustomerLedgerRepository.insert({
      Entry_Date: todayStr(),
      Outlet_Code: outletCode,
      Outlet_Name: outletName,
      Entry_Type: entryType,
      Amount: round2(Number(amount)),
      Running_Balance: newBalance,
      Reference_Type: referenceType,
      Reference_UID: referenceUid,
      Description: description
    });
    return newBalance;
  },

  getOutletBalance: function (outletCode) {
    const entries = CustomerLedgerRepository.forOutlet(outletCode);
    if (entries.length === 0) return 0;
    return Number(entries[entries.length - 1].Running_Balance) || 0;
  },

  getOutletLedger: function (outletCode) {
    return CustomerLedgerRepository.forOutlet(outletCode);
  },

  /** All outlets with a non-zero outstanding balance, sorted highest first, with over-limit flag. */
  getOutstandingSummary: function () {
    const outlets = OutletRepository.all();
    const self = this;
    const balances = outlets.map(function (o) {
      return {
        Outlet_Code: o.Outlet_Code,
        Outlet_Name: o.Outlet_Name,
        Beat: o.Beat,
        Credit_Limit: Number(o.Credit_Limit),
        Outlet_Status: o.Outlet_Status,
        Balance: self.getOutletBalance(o.Outlet_Code)
      };
    }).filter(function (b) { return b.Balance !== 0; });
    balances.forEach(function (b) { b.OverLimit = b.Balance > b.Credit_Limit; });
    return balances.sort(function (a, b) { return b.Balance - a.Balance; });
  },

  /** Reversal, not edit-in-place, per Ch.9. Posts an opposite entry referencing the original. */
  reverseEntry: function (originalReferenceUid, outletCode, outletName, amount, entryType, user, reason) {
    const oppositeType = entryType === 'Debit' ? 'Credit' : 'Debit';
    const newBalance = this.postCustomerEntry(outletCode, outletName, oppositeType, amount,
      'Reversal', originalReferenceUid, 'Reversal of ' + originalReferenceUid + ': ' + reason);
    audit('Ledger', 'Reversal', originalReferenceUid, user, reason);
    return newBalance;
  },

  /** Supplier-side equivalent of postCustomerEntry — Credit increases payable, Debit (payment) decreases it. */
  postSupplierEntry: function (supplierCode, supplierName, entryType, amount, referenceType, referenceUid, description) {
    const balance = this.getSupplierBalance(supplierCode);
    const newBalance = entryType === 'Credit' ? round2(balance + Number(amount)) : round2(balance - Number(amount));
    SupplierLedgerRepository.insert({
      Entry_Date: todayStr(), Supplier_Code: supplierCode, Supplier_Name: supplierName, Entry_Type: entryType,
      Amount: round2(Number(amount)), Running_Balance: newBalance,
      Reference_Type: referenceType, Reference_UID: referenceUid, Description: description
    });
    return newBalance;
  },

  getSupplierBalance: function (supplierCode) {
    const entries = SupplierLedgerRepository.forSupplier(supplierCode);
    if (entries.length === 0) return 0;
    return Number(entries[entries.length - 1].Running_Balance) || 0;
  },

  getSupplierLedger: function (supplierCode) { return SupplierLedgerRepository.forSupplier(supplierCode); },

  getSupplierOutstandingSummary: function () {
    const suppliers = SupplierRepository.all();
    const self = this;
    return suppliers.map(function (s) {
      return { Supplier_Code: s.Supplier_Code, Supplier_Name: s.Supplier_Name, Balance: self.getSupplierBalance(s.Supplier_Code) };
    }).filter(function (b) { return b.Balance !== 0; }).sort(function (a, b) { return b.Balance - a.Balance; });
  }
};

function api_getOutletLedger(outletCode) { return LedgerService.getOutletLedger(outletCode); }
function api_getOutstandingSummary() { return LedgerService.getOutstandingSummary(); }
function api_getSupplierLedger(supplierCode) { return LedgerService.getSupplierLedger(supplierCode); }
function api_getSupplierOutstandingSummary() { return LedgerService.getSupplierOutstandingSummary(); }
