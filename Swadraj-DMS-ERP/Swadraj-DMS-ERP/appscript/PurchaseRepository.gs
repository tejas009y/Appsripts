class PurchaseRepository extends Repository {
  constructor() { super('PURCHASE'); }

  findByInvoiceNo(supplierId, invoiceNo) {
    return this.all().find(r =>
      safeString(r['Supplier ID']) === safeString(supplierId) &&
      safeString(r['Supplier Invoice No']).toUpperCase() === safeString(invoiceNo).toUpperCase()
    ) || null;
  }

  list(options = {}) {
    let rows = this.all();
    if (options.supplierId) rows = rows.filter(r => safeString(r['Supplier ID']) === safeString(options.supplierId));
    if (options.status) rows = rows.filter(r => safeString(r['Status']).toUpperCase() === safeString(options.status).toUpperCase());
    if (options.fromDate) rows = rows.filter(r => new Date(r['Invoice Date']) >= new Date(options.fromDate));
    if (options.toDate) rows = rows.filter(r => new Date(r['Invoice Date']) <= new Date(options.toDate));
    rows.sort((a, b) => new Date(b['Invoice Date']) - new Date(a['Invoice Date']));
    return rows;
  }
}

class PurchaseItemsRepository extends Repository {
  constructor() { super('PURCHASE_ITEMS'); }
  forPurchase(purchaseId) { return this.filter(r => safeString(r['PURCHASE_ID']) === safeString(purchaseId)); }
}
