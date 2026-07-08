/**
 * NEW in Phase 2. Every number here is computed live from the ledgers/repos
 * above (nothing is duplicated into a stored "dashboard cache row" that could
 * go stale) except a lightweight snapshot written to DASHBOARD for the
 * printable end-of-day summary via DashboardService.snapshot().
 */
class DashboardService {
  static kpis() {
    return Cache.wrap('DASHBOARD_KPIS', 20, () => {
      const todayStr = today();
      const salesToday = new SalesRepository().filter(r => toDateOnly(r['Sales Date']) === todayStr);
      const daybook = DaybookService.summary(todayStr);
      const stock = StockLedgerService.stockPositionReport();
      const lowStock = stock.filter(s => s.Low_Stock === true || s['Low Stock'] === true);

      return {
        salesToday: {
          invoices: salesToday.length,
          invoiceTotal: round2(salesToday.reduce((s, r) => s + toNumber(r['Invoice Total']), 0)),
          received: round2(salesToday.reduce((s, r) => s + toNumber(r['Received Amount']), 0)),
          outstanding: round2(salesToday.reduce((s, r) => s + toNumber(r['Outstanding Amount']), 0))
        },
        collectionsToday: daybook,
        receivable: round2(LedgerService.totalReceivable()),
        payable: round2(LedgerService.totalPayable()),
        lowStockCount: lowStock.length,
        productCount: new ProductRepository().count(),
        outletCount: new OutletRepository().count(),
        supplierCount: new SupplierRepository().count(),
        vehicleCount: new VehicleRepository().count(),
        chequesPendingDeposit: ChequeService.pendingDeposit().length,
        chequesPendingClearance: ChequeService.pendingClearance().length,
        topOutstandingOutlets: OutletService.topOutstanding(5)
          .map(o => ({ name: o['Outlet Name'], outstanding: o['Outstanding'] }))
      };
    });
  }

  static salesTrend(days) {
    const n = days || 14;
    const rows = new SalesRepository().all();
    const byDate = {};
    rows.forEach(r => {
      const d = toDateOnly(r['Sales Date']);
      byDate[d] = (byDate[d] || 0) + toNumber(r['Invoice Total']);
    });
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = Utilities.formatDate(d, APP.TIMEZONE, 'yyyy-MM-dd');
      out.push({ date: key, total: round2(byDate[key] || 0) });
    }
    return out;
  }

  static lowStock() {
    return StockLedgerService.stockPositionReport().filter(s => s['Low Stock']);
  }

  /** Writes today's KPI snapshot to the DASHBOARD sheet -- for a printable/archivable end-of-day record. */
  static snapshot() {
    const repo = new Repository('DASHBOARD');
    const k = this.kpis();
    const rows = Object.keys(k).map(key => ({
      'DASHBOARD_ID': uuid(), 'Key': key, 'Value': JSON.stringify(k[key]), 'Updated On': isoNow()
    }));
    repo.bulkInsert(rows);
    return k;
  }
}
