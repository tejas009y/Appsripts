/**
 * InventoryModule.gs — Stock_Ledger (every movement is an immutable row,
 * per Ch.6 "physical stock cannot be altered directly") and Stock_Balance
 * (a cached summary rebuilt from the ledger, per Ch.10's "cached summary
 * tables"). Stock is tracked in PIECES internally; the UI converts to
 * cases + pieces for display using each product's Case_Pack.
 *
 * Movement_Type vocabulary (Ch.6): Goods_Receipt, Warehouse_Transfer,
 * Load_Out, Revised_Load_Out, Manual_Refill, Vehicle_Return, Damage,
 * Expiry, Physical_Count_Adjustment.
 */

const MOVEMENT_TYPES = ['Goods_Receipt', 'Warehouse_Transfer', 'Load_Out', 'Revised_Load_Out',
  'Manual_Refill', 'Vehicle_Return', 'Damage', 'Expiry', 'Physical_Count_Adjustment'];

const StockLedgerRepository = {
  SHEET: 'Stock_Ledger',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  forSku: function (warehouseId, skuId) {
    return this.all().filter(function (r) { return r.Warehouse_ID === warehouseId && r.SKU_ID === skuId; })
      .sort(function (a, b) { return a._row - b._row; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'STL', obj); }
};

const StockBalanceRepository = {
  SHEET: 'Stock_Balance',
  all: function () { return BaseRepository.readAll(this.SHEET); },
  find: function (warehouseId, skuId) {
    return this.all().filter(function (r) { return r.Warehouse_ID === warehouseId && r.SKU_ID === skuId; })[0] || null;
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'STB', obj); }
};

/** Converts a piece count to a "N cases, M pieces" display string using the product's Case_Pack. */
function toCasesAndPieces(totalPieces, casePack) {
  casePack = Number(casePack) || 1;
  const cases = Math.floor(totalPieces / casePack);
  const pieces = totalPieces % casePack;
  return { cases: cases, pieces: pieces, display: cases + ' case' + (cases === 1 ? '' : 's') + (pieces > 0 ? ' + ' + pieces + ' pc' : '') };
}

const InventoryService = {

  /**
   * Posts one stock movement and updates (or creates) the cached
   * Stock_Balance row for that warehouse+SKU. Quantity_Pieces is signed:
   * positive for inbound movements (Goods_Receipt, Vehicle_Return,
   * Manual_Refill reversed to warehouse), negative for outbound
   * (Load_Out, Damage, Expiry).
   */
  postMovement: function (warehouseId, skuId, movementType, quantityPieces, referenceType, referenceUid, user) {
    if (MOVEMENT_TYPES.indexOf(movementType) === -1) throw new Error('Invalid movement type: ' + movementType);
    const product = ProductRepository.bySkuId(skuId);
    const productName = product ? product.Product_Name : skuId;

    let balanceRow = StockBalanceRepository.find(warehouseId, skuId);
    const currentSaleable = balanceRow ? Number(balanceRow.Saleable_Pieces) : 0;
    const newSaleable = currentSaleable + Number(quantityPieces);
    if (newSaleable < 0) {
      throw new Error('Movement would take ' + productName + ' at ' + warehouseId + ' negative (current ' + currentSaleable + ', change ' + quantityPieces + ')');
    }

    StockLedgerRepository.insert({
      Movement_Date: todayStr(), Warehouse_ID: warehouseId, SKU_ID: skuId, Product_Name: productName,
      Movement_Type: movementType, Quantity_Pieces: Number(quantityPieces),
      Reference_Type: referenceType || '', Reference_UID: referenceUid || '', Balance_After: newSaleable
    });

    if (balanceRow) {
      BaseRepository.updateFields('Stock_Balance', balanceRow._row, {
        Saleable_Pieces: newSaleable, Total_Pieces: newSaleable
      });
    } else {
      StockBalanceRepository.insert({
        Warehouse_ID: warehouseId, SKU_ID: skuId, Product_Name: productName,
        Saleable_Pieces: newSaleable, Reserved_Pieces: 0, Vehicle_Allocated_Pieces: 0,
        Promotional_Pieces: 0, Damaged_Pieces: 0, Expired_Pieces: 0, Returned_Pieces: 0,
        Total_Pieces: newSaleable
      });
    }

    audit('Inventory', movementType, referenceUid || skuId, user,
      warehouseId + ' ' + skuId + ' ' + (quantityPieces > 0 ? '+' : '') + quantityPieces + ' pcs');
    return newSaleable;
  },

  getBalance: function (warehouseId, skuId) {
    const row = StockBalanceRepository.find(warehouseId, skuId);
    return row ? Number(row.Saleable_Pieces) : 0;
  },

  getWarehouseStock: function (warehouseId) {
    const products = ProductRepository.all();
    const productMap = {};
    products.forEach(function (p) { productMap[p.SKU_ID] = p; });

    return StockBalanceRepository.all()
      .filter(function (r) { return r.Warehouse_ID === warehouseId; })
      .map(function (r) {
        const product = productMap[r.SKU_ID];
        const casePack = product ? Number(product.Case_Pack) : 1;
        const cp = toCasesAndPieces(Number(r.Saleable_Pieces), casePack);
        return {
          SKU_ID: r.SKU_ID, Product_Name: r.Product_Name, Saleable_Pieces: Number(r.Saleable_Pieces),
          Cases: cp.cases, Pieces: cp.pieces, Display: cp.display
        };
      });
  },

  /** Low-stock alert threshold expressed in cases, converted to pieces per SKU. */
  getLowStockAlerts: function (thresholdCases) {
    thresholdCases = thresholdCases || 5;
    const products = ProductRepository.all();
    const productMap = {};
    products.forEach(function (p) { productMap[p.SKU_ID] = p; });

    return StockBalanceRepository.all().filter(function (r) {
      const product = productMap[r.SKU_ID];
      const casePack = product ? Number(product.Case_Pack) : 1;
      return Number(r.Saleable_Pieces) <= thresholdCases * casePack;
    }).sort(function (a, b) { return Number(a.Saleable_Pieces) - Number(b.Saleable_Pieces); });
  },

  /** Goods receipt from a Purchase Order — see PurchaseModule.gs for the scheme-engine calculation. */
  receiveGoods: function (warehouseId, skuId, totalPiecesReceived, poUid, user) {
    return this.postMovement(warehouseId, skuId, 'Goods_Receipt', totalPiecesReceived, 'PurchaseOrder', poUid, user);
  }
};

function api_getWarehouseStock(warehouseId) { return InventoryService.getWarehouseStock(warehouseId); }
function api_getLowStockAlerts(thresholdCases) { return InventoryService.getLowStockAlerts(thresholdCases); }
function api_postStockMovement(warehouseId, skuId, movementType, quantityPieces, referenceType, referenceUid) {
  return InventoryService.postMovement(warehouseId, skuId, movementType, quantityPieces, referenceType, referenceUid);
}
