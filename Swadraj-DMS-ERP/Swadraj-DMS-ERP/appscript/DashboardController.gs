class DashboardController {
  static kpis() { return DashboardService.kpis(); }
  static salesTrend(days) { return DashboardService.salesTrend(days); }
  static lowStock() { return DashboardService.lowStock(); }
  static snapshot() { return DashboardService.snapshot(); }
}
