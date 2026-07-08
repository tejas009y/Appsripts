/**
 * Single source of truth for customer (outlet) and supplier running balances.
 * CUSTOMER_LEDGER / SUPPLIER_LEDGER are append-only, double-entry-style rows:
 * every Sales invoice posts a Debit (increases what the outlet owes us), every
 * Payment posts a Credit. Same shape mirrored for suppliers (Purchase = Credit
 * i.e. we owe them more, Payment-out = Debit). Outlet/Supplier master rows never
 * store "Outstanding" as an editable field -- it is always this ledger's last
 * running balance, so it can never drift out of sync with the transactions.
 *
 * PERF: balances are read via one cached full-sheet pass (_balanceMap), not a
 * per-party .filter() re-scan. With 1,300+ outlets, a naive "loop outlets and
 * filter the ledger for each one" (as an earlier draft of this file did) means
 * 1,300+ full-sheet reads just to render the dashboard's Total Receivable card.
 * The single-pass version below does that in one read no matter how many parties exist.
 */
class LedgerService {
  static _customerRepo() { return new Repository('CUSTOMER_LEDGER'); }
  static _supplierRepo() { return new Repository('SUPPLIER_LEDGER'); }

  static _balanceMap(repo, partyField) {
    const rows = repo.all();
    const map = {};
    rows.forEach(r => { map[r[partyField]] = toNumber(r['Balance']); }); // last write in sheet order wins
    return map;
  }

  static _customerBalanceMap() {
    return Cache.wrap('CUST_BAL_MAP', 30, () => this._balanceMap(this._customerRepo(), 'Outlet ID'));
  }

  static _supplierBalanceMap() {
    return Cache.wrap('SUPP_BAL_MAP', 30, () => this._balanceMap(this._supplierRepo(), 'Supplier ID'));
  }

  static invalidateCustomer() { Cache.remove('CUST_BAL_MAP'); }
  static invalidateSupplier() { Cache.remove('SUPP_BAL_MAP'); }

  static postCustomer(args) {
    const repo = this._customerRepo();
    const before = this._customerBalanceMap()[args.outletId] || 0;
    const balance = round2(before + toNumber(args.debit) - toNumber(args.credit));
    const row = {
      'CUSTOMER_LEDGER_ID': uuid(), 'Outlet ID': args.outletId, 'Document Type': args.docType, 'Document No': args.docNo,
      'Document Date': args.docDate || today(), 'Debit': round2(toNumber(args.debit)), 'Credit': round2(toNumber(args.credit)),
      'Balance': balance, 'Reference': args.reference || '', 'Created On': isoNow()
    };
    repo.insert(row);
    this.invalidateCustomer();
    return row;
  }

  static postSupplier(args) {
    const repo = this._supplierRepo();
    const before = this._supplierBalanceMap()[args.supplierId] || 0;
    const balance = round2(before + toNumber(args.debit) - toNumber(args.credit));
    const row = {
      'SUPPLIER_LEDGER_ID': uuid(), 'Supplier ID': args.supplierId, 'Document Type': args.docType, 'Document No': args.docNo,
      'Document Date': args.docDate || today(), 'Debit': round2(toNumber(args.debit)), 'Credit': round2(toNumber(args.credit)),
      'Balance': balance, 'Reference': args.reference || '', 'Created On': isoNow()
    };
    repo.insert(row);
    this.invalidateSupplier();
    return row;
  }

  static customerBalance(outletId) { return this._customerBalanceMap()[outletId] || 0; }
  static supplierBalance(supplierId) { return this._supplierBalanceMap()[supplierId] || 0; }

  static customerLedger(outletId) {
    return this._customerRepo().filter(r => safeString(r['Outlet ID']) === safeString(outletId))
      .sort((a, b) => new Date(a['Document Date']) - new Date(b['Document Date']));
  }

  static supplierLedger(supplierId) {
    return this._supplierRepo().filter(r => safeString(r['Supplier ID']) === safeString(supplierId))
      .sort((a, b) => new Date(a['Document Date']) - new Date(b['Document Date']));
  }

  /** Sum of every positive customer balance -- one cached map lookup, not N sheet scans. */
  static totalReceivable() {
    const map = this._customerBalanceMap();
    return round2(Object.keys(map).reduce((sum, k) => sum + Math.max(0, map[k]), 0));
  }

  /** Sum of every positive supplier balance -- one cached map lookup, not N sheet scans. */
  static totalPayable() {
    const map = this._supplierBalanceMap();
    return round2(Object.keys(map).reduce((sum, k) => sum + Math.max(0, map[k]), 0));
  }
}
