class ReportController {
  static outstandingByOutlet() { return ReportService.outstandingByOutlet(); }
  static outstandingBySupplier() { return ReportService.outstandingBySupplier(); }
  static gstSummary(fromDate, toDate) { return ReportService.gstSummary(fromDate, toDate); }
  static salesByOutlet(fromDate, toDate) { return ReportService.salesByOutlet(fromDate, toDate); }
  static salesByProduct(fromDate, toDate) { return ReportService.salesByProduct(fromDate, toDate); }
  static stockPosition() { return ReportService.stockPosition(); }
  static vehicleWiseStock() { return ReportService.vehicleWiseStock(); }
}
