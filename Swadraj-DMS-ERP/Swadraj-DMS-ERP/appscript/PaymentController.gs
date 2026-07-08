class PaymentController {
  static recordStandalone(data) { return PaymentService.recordStandalone(data); }
  static list(options = {}) { return PaymentService.list(options); }
  static forOutlet(outletId) { return PaymentService.forOutlet(outletId); }
}
