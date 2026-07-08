/**
 * NEW in Phase 2.
 *
 * Every stock movement in the business -- supplier receipt, warehouse-to-vehicle
 * load-out, vehicle sale, vehicle return-to-warehouse, damage, adjustment --
 * is written here as ONE append-only row. Nothing else is allowed to touch
 * inventory. This is what makes "no redundant data" possible: Product Master
 * does NOT store a stock-on-hand column; it is always computed by summing
 * this ledger, so it can never drift out of sync with reality.
 *
 * Location model: 'WAREHOUSE' or 'VEHICLE'. A vehicle load-out is modeled as
 * TWO rows (warehouse -qty, vehicle +qty) so the warehouse and each vehicle
 * carry their own running balance and the total across all locations always
 * reconciles to zero net creation/destruction of stock outside PURCHASE/DAMAGE/ADJUSTMENT.
 */
class StockLedgerService {
  static _repo() { return new Repository('STOCK_LEDGER'); }

  /**
   * One full pass over the ledger, folded into a { "SKU_ID|LOCATION|VEHICLE": balance } map.
   * Every "current stock" query reuses this single scan (cached briefly) instead of
   * re-filtering the whole sheet per SKU/vehicle -- O(n) total instead of O(n*m).
   */
  static _balanceMap() {
    return Cache.wrap('STOCK_BALANCE_MAP', 30, () => {
      const rows = this._repo().all();
      const map = {};
      rows.forEach(r => {
        const key = r['SKU_ID'] + '|' + r['Location Type'] + '|' + (r['Location Type'] === 'VEHICLE' ? r['Vehicle No'] : '');
        map[key] = toNumber(r['Balance Pieces']); // last write in sheet order wins = current balance
      });
      return map;
    });
  }

  static invalidate() { Cache.remove('STOCK_BALANCE_MAP'); }

  static _rawBalance(skuId, locationType, vehicleNo) {
    const map = this._balanceMap();
    const key = skuId + '|' + locationType + '|' + (locationType === 'VEHICLE' ? vehicleNo : '');
    return map[key] || 0;
  }

  static post(entry) {
    Validator.required(entry['SKU_ID'], 'SKU_ID');
    Validator.required(entry['Movement Type'], 'Movement Type');
    Validator.oneOf(entry['Location Type'], ['WAREHOUSE', 'VEHICLE'], 'Location Type');

    const qty = toNumber(entry['Qty Pieces']); // signed: +in, -out
    const before = this._rawBalance(entry['SKU_ID'], entry['Location Type'], entry['Vehicle No'] || '');
    const after = before + qty;

    if (after < 0 && !SETTINGS.NEGATIVE_STOCK_ALLOWED) {
      throw new Error(
        'Stock would go negative for ' + entry['SKU_ID'] + ' at ' + entry['Location Type'] +
        (entry['Vehicle No'] ? ' (' + entry['Vehicle No'] + ')' : '') + ': ' + before + ' -> ' + after
      );
    }

    const row = {
      'STOCK_LEDGER_ID': uuid(),
      'Movement Date': entry['Movement Date'] || today(),
      'Document Type': entry['Document Type'] || '',
      'Document No': entry['Document No'] || '',
      'SKU_ID': entry['SKU_ID'],
      'Location Type': entry['Location Type'],
      'Vehicle No': entry['Vehicle No'] || '',
      'Movement Type': entry['Movement Type'],
      'Qty Pieces': qty,
      'Unit Value': round2(toNumber(entry['Unit Value'])),
      'Value': round2(qty * toNumber(entry['Unit Value'])),
      'Balance Pieces': after,
      'Reference': entry['Reference'] || '',
      'Created By': entry['Created By'] || '',
      'Created On': isoNow()
    };
    this._repo().insert(row);
    this.invalidate();
    return row;
  }

  /** Warehouse-to-vehicle load-out: two linked ledger rows. */
  static loadOut(args) {
    Validator.positive(args.qtyPieces, 'Load-out quantity');
    this.post({
      'SKU_ID': args.skuId, 'Location Type': 'WAREHOUSE', 'Movement Type': STOCK_MOVEMENT.LOADOUT,
      'Qty Pieces': -Math.abs(args.qtyPieces), 'Unit Value': args.unitValue, 'Document Type': DOC_TYPES.LOADOUT,
      'Document No': args.documentNo, 'Created By': args.createdBy, 'Movement Date': args.movementDate
    });
    return this.post({
      'SKU_ID': args.skuId, 'Location Type': 'VEHICLE', 'Vehicle No': args.vehicleNo, 'Movement Type': STOCK_MOVEMENT.LOADOUT,
      'Qty Pieces': Math.abs(args.qtyPieces), 'Unit Value': args.unitValue, 'Document Type': DOC_TYPES.LOADOUT,
      'Document No': args.documentNo, 'Created By': args.createdBy, 'Movement Date': args.movementDate
    });
  }

  /** Vehicle-to-warehouse return (unsold stock, end of day). */
  static loadIn(args) {
    Validator.positive(args.qtyPieces, 'Load-in quantity');
    this.post({
      'SKU_ID': args.skuId, 'Location Type': 'VEHICLE', 'Vehicle No': args.vehicleNo, 'Movement Type': STOCK_MOVEMENT.LOAD_IN,
      'Qty Pieces': -Math.abs(args.qtyPieces), 'Unit Value': args.unitValue, 'Document Type': DOC_TYPES.RETURN,
      'Document No': args.documentNo, 'Created By': args.createdBy, 'Movement Date': args.movementDate
    });
    return this.post({
      'SKU_ID': args.skuId, 'Location Type': 'WAREHOUSE', 'Movement Type': STOCK_MOVEMENT.LOAD_IN,
      'Qty Pieces': Math.abs(args.qtyPieces), 'Unit Value': args.unitValue, 'Document Type': DOC_TYPES.RETURN,
      'Document No': args.documentNo, 'Created By': args.createdBy, 'Movement Date': args.movementDate
    });
  }

  static currentStockPieces(skuId) {
    const map = this._balanceMap();
    let total = 0;
    Object.keys(map).forEach(key => { if (key.indexOf(skuId + '|') === 0) total += map[key]; });
    return total;
  }

  static warehouseStockPieces(skuId) {
    return this._rawBalance(skuId, 'WAREHOUSE', '');
  }

  /** One row per SKU currently touched on a given vehicle, with running balance. */
  static vehicleStockPieces(vehicleNo) {
    const map = this._balanceMap();
    const out = [];
    Object.keys(map).forEach(key => {
      const parts = key.split('|');
      const skuId = parts[0], loc = parts[1], veh = parts[2];
      if (loc === 'VEHICLE' && veh === safeString(vehicleNo)) out.push({ 'SKU_ID': skuId, 'Balance Pieces': map[key] });
    });
    return out;
  }

  /** Full stock position for every product -- backs the Inventory report & low-stock dashboard card. */
  static stockPositionReport() {
    const map = this._balanceMap();
    const products = new ProductRepository().all();
    return products.map(p => {
      let pieces = 0;
      Object.keys(map).forEach(key => { if (key.indexOf(p['SKU_ID'] + '|') === 0) pieces += map[key]; });
      const unitsPerCase = toNumber(p['Units/Case']) || 1;
      return {
        'SKU_ID': p['SKU_ID'], 'SKU_CODE': p['SKU_CODE'], 'Product Name': p['Product Name'], 'Brand': p['Brand'],
        'Stock Pieces': pieces, 'Stock Cases': round2(pieces / unitsPerCase),
        'Low Stock': pieces < SettingsService.lowStockThresholdPieces()
      };
    });
  }
}
