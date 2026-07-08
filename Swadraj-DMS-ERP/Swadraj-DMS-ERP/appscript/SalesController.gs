class SalesController {
  static list(options = {}) { return SalesService.list(options); }
  static get(salesId) { return SalesService.get(salesId); }
  static create(data) { return SalesService.create(data); }
  static recordPayment(data) { return SalesService.recordPayment(data); }
}
