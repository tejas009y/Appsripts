/**
 * DashboardModule.gs — Aggregated KPIs. Reads directly from the
 * transactional sheets so figures are always current — no caching layer,
 * appropriate at single-user, moderate-volume scale.
 */

const DashboardService = {

  getSummary: function () {
    const today = todayStr();
    const invoices = SalesInvoiceRepository.all();
    const todayInvoices = invoices.filter(function (i) { return String(i.Invoice_Date) === today; });

    const totalSalesToday = round2(todayInvoices.reduce(function (s, i) { return s + Number(i.Grand_Total || 0); }, 0));
    const cashCollectedToday = round2(todayInvoices.reduce(function (s, i) {
      return s + Number(i.Cash_Received || 0) + Number(i.UPI_Received || 0) + Number(i.Cheque_Received || 0);
    }, 0));

    const outstanding = LedgerService.getOutstandingSummary();
    const totalOutstanding = round2(outstanding.reduce(function (s, o) { return s + o.Balance; }, 0));
    const overLimitCount = outstanding.filter(function (o) { return o.OverLimit; }).length;

    const lowStock = InventoryService.getLowStockAlerts(5);
    const vehicleSummary = VehicleService.getTodaySummary();
    const pendingCheques = CollectionService.pendingCheques();

    return {
      date: today,
      billsToday: todayInvoices.length,
      totalSalesToday: totalSalesToday,
      cashCollectedToday: cashCollectedToday,
      totalOutstanding: totalOutstanding,
      overLimitCount: overLimitCount,
      lowStockCount: lowStock.length,
      lowStockItems: lowStock.slice(0, 10),
      vehicleSummary: vehicleSummary,
      topOutstanding: outstanding.slice(0, 10),
      pendingChequesCount: pendingCheques.length
    };
  }
};

function api_getDashboardSummary() { return DashboardService.getSummary(); }
