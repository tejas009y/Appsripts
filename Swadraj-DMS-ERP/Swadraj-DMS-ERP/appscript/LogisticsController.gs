class LogisticsController {
  static loadOut(data) { return LogisticsService.loadOut(data); }
  static loadIn(data) { return LogisticsService.loadIn(data); }
  static vehicleReconciliation(vehicleNo) { return LogisticsService.vehicleReconciliation(vehicleNo); }
  static currentLoad(vehicleNo) { return VehicleService.currentLoad(vehicleNo); }
}
