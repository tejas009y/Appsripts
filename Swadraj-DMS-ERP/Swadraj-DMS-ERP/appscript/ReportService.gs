/** NEW in Phase 2. Read-only drill-down reports on top of the ledgers above. */
class ReportService {
  static outstandingByOutlet() {
    return OutletService.list().filter(o => toNumber(o['Outstanding']) > 0)
      .sort((a, b) => toNumber(b['Outstanding']) - toNumber(a['Outstanding']));
  }

  static outstandingBySupplier() {
    return SupplierService.list().filter(s => toNumber(s['Outstanding']) > 0)
      .sort((a, b) => toNumber(b['Outstanding']) - toNumber(a['Outstanding']));
  }

  static gstSummary(fromDate, toDate) {
    const sales = new SalesRepository().list({ fromDate, toDate });
    const purchases = new PurchaseRepository().list({ fromDate, toDate });
    return {
      outputCGST: round2(sales.reduce((s, r) => s + toNumber(r['CGST']), 0)),
      outputSGST: round2(sales.reduce((s, r) => s + toNumber(r['SGST']), 0)),
      outputIGST: round2(sales.reduce((s, r) => s + toNumber(r['IGST']), 0)),
      inputCGST: round2(purchases.reduce((s, r) => s + toNumber(r['CGST Amount']), 0)),
      inputSGST: round2(purchases.reduce((s, r) => s + toNumber(r['SGST Amount']), 0)),
      inputIGST: round2(purchases.reduce((s, r) => s + toNumber(r['IGST Amount']), 0)),
      salesTaxable: round2(sales.reduce((s, r) => s + toNumber(r['Taxable Amount']), 0)),
      purchaseTaxable: round2(purchases.reduce((s, r) => s + toNumber(r['Gross Amount']), 0))
    };
  }

  static salesByOutlet(fromDate, toDate) {
    const sales = new SalesRepository().list({ fromDate, toDate });
    const byOutlet = {};
    sales.forEach(s => {
      const key = s['Outlet ID'];
      byOutlet[key] = (byOutlet[key] || 0) + toNumber(s['Invoice Total']);
    });
    const outlets = new OutletRepository().all();
    return Object.keys(byOutlet).map(id => {
      const o = outlets.find(x => x['OUTLET_ID'] === id);
      return { outletId: id, outletName: o ? o['Outlet Name'] : id, total: round2(byOutlet[id]) };
    }).sort((a, b) => b.total - a.total);
  }

  static salesByProduct(fromDate, toDate) {
    const items = new SalesItemsRepository().all();
    const salesInRange = new Set(new SalesRepository().list({ fromDate, toDate }).map(s => s['SALES_ID']));
    const byProduct = {};
    items.filter(i => salesInRange.has(i['SALES_ID'])).forEach(i => {
      const key = i['SKU_ID'];
      if (!byProduct[key]) byProduct[key] = { name: i['Product Name'], pieces: 0, value: 0 };
      byProduct[key].pieces += toNumber(i['Cases']) + toNumber(i['Pieces']); // display qty as entered
      byProduct[key].value += toNumber(i['Line Total']);
    });
    return Object.keys(byProduct).map(id => Object.assign({ skuId: id }, byProduct[id], { value: round2(byProduct[id].value) }))
      .sort((a, b) => b.value - a.value);
  }

  static stockPosition() { return StockLedgerService.stockPositionReport(); }

  static vehicleWiseStock() {
    return new VehicleRepository().all().map(v => ({
      vehicleNo: v['Vehicle No'],
      items: VehicleService.currentLoad(v['Vehicle No'])
    }));
  }
}
