/**
 * NEW in Phase 2.
 * Thin validation + orchestration layer over StockLedgerService.loadOut/loadIn
 * so the frontend never has to know about the two-row warehouse<->vehicle
 * ledger mechanics -- it just calls "load this vehicle" / "return this vehicle".
 */
class LogisticsService {
  static loadOut({ vehicleNo, items, documentDate, createdBy }) {
    const vehicle = new VehicleRepository().findByVehicleNo(vehicleNo);
    if (!vehicle) throw new Error('Vehicle not found: ' + vehicleNo);
    if (!items || !items.length) throw new Error('Add at least one SKU to load');

    const documentNo = 'LOUT-' + uuid().substring(0, 8).toUpperCase();
    const results = items.map(it => {
      const product = ProductService.getBySkuId(it['SKU_ID']);
      if (!product) throw new Error('Unknown SKU_ID: ' + it['SKU_ID']);
      const unitsPerCase = toNumber(product['Units/Case']) || 1;
      const qtyPieces = toNumber(it['Cases']) * unitsPerCase + toNumber(it['Pieces']);
      Validator.positive(qtyPieces, 'Load-out quantity for ' + it['SKU_ID']);
      return StockLedgerService.loadOut({
        skuId: it['SKU_ID'], vehicleNo, qtyPieces, unitValue: toNumber(product['Landing Rate (Including Tax)']) / unitsPerCase,
        documentNo, createdBy, movementDate: documentDate
      });
    });
    Audit.log('LOGISTICS', 'LOAD_OUT', documentNo, null, { vehicleNo, lines: results.length });
    return { documentNo, vehicleNo, lines: results.length };
  }

  static loadIn({ vehicleNo, items, documentDate, createdBy }) {
    const vehicle = new VehicleRepository().findByVehicleNo(vehicleNo);
    if (!vehicle) throw new Error('Vehicle not found: ' + vehicleNo);
    if (!items || !items.length) throw new Error('Add at least one SKU to return');

    const documentNo = 'LIN-' + uuid().substring(0, 8).toUpperCase();
    const results = items.map(it => {
      const product = ProductService.getBySkuId(it['SKU_ID']);
      if (!product) throw new Error('Unknown SKU_ID: ' + it['SKU_ID']);
      const unitsPerCase = toNumber(product['Units/Case']) || 1;
      const qtyPieces = toNumber(it['Cases']) * unitsPerCase + toNumber(it['Pieces']);
      Validator.positive(qtyPieces, 'Load-in quantity for ' + it['SKU_ID']);
      return StockLedgerService.loadIn({
        skuId: it['SKU_ID'], vehicleNo, qtyPieces, unitValue: toNumber(product['Landing Rate (Including Tax)']) / unitsPerCase,
        documentNo, createdBy, movementDate: documentDate
      });
    });
    Audit.log('LOGISTICS', 'LOAD_IN', documentNo, null, { vehicleNo, lines: results.length });
    return { documentNo, vehicleNo, lines: results.length };
  }

  /** End-of-day reconciliation: what SHOULD be on the vehicle (loaded - sold) vs what's actually being returned. */
  static vehicleReconciliation(vehicleNo) {
    const load = StockLedgerService.vehicleStockPieces(vehicleNo).filter(r => toNumber(r['Balance Pieces']) !== 0);
    return load.map(r => {
      const product = ProductService.getBySkuId(r['SKU_ID']);
      return { 'SKU_ID': r['SKU_ID'], 'Product Name': product ? product['Product Name'] : r['SKU_ID'], 'Expected On Vehicle (Pieces)': r['Balance Pieces'] };
    });
  }
}
