class PurchaseController {
  static list(options = {}) { return PurchaseService.list(options); }
  static get(purchaseId) { return PurchaseService.get(purchaseId); }
  static create(data) { return PurchaseService.create(data); }
  static recordPayment(data) { return PurchaseService.recordPayment(data); }
}
