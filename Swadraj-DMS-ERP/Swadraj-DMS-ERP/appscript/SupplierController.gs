class SupplierController {
  static list(options = {}) { return SupplierService.list(options); }
  static save(data) { return isBlank(data['SUPPLIER_ID']) ? SupplierService.create(data) : SupplierService.update(data); }
  static delete(id) { return SupplierService.delete(id); }
  static get(id) { return SupplierService.get(id); }
  static ledger(id) { return LedgerService.supplierLedger(id); }
}
