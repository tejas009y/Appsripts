class OutletController {
  static list(options = {}) { return OutletService.list(options); }
  static save(data) { return isBlank(data['OUTLET_ID']) ? OutletService.create(data) : OutletService.update(data); }
  static delete(id) { return OutletService.delete(id); }
  static get(id) { return OutletService.get(id); }
  static beats() { return OutletService.beats(); }
  static routes() { return OutletService.routes(); }
  static topOutstanding(limit) { return OutletService.topOutstanding(limit); }
  static ledger(id) { return LedgerService.customerLedger(id); }
}
