/**
 * PurchaseModule.gs — Purchase_Order / Purchase_Order_Item. Per Chapter 4:
 * free goods are recorded separately from purchased stock and must not
 * distort cost/margin reporting. Workflow: supplier -> purchase planning ->
 * PO -> confirmation -> dispatch -> goods receipt -> quality verification ->
 * warehouse stock -> supplier invoice -> supplier ledger -> payment.
 */

const PurchaseOrderRepository = {
  SHEET: 'Purchase_Order',
  ITEM_SHEET: 'Purchase_Order_Item',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byUid: function (uid) { return BaseRepository.findByUid(this.SHEET, uid); },
  items: function (poUid) {
    return BaseRepository.readActive(this.ITEM_SHEET).filter(function (i) { return i.PO_UID === poUid; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'PO', obj); },
  insertItem: function (obj) { return BaseRepository.insert(this.ITEM_SHEET, 'POI', obj); }
};

const SupplierRepository = {
  SHEET: 'Supplier_Master',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byCode: function (code) { return this.all().filter(function (s) { return s.Supplier_Code === code; })[0] || null; }
};

const PurchaseService = {

  /**
   * @param payload.items [{ skuId, casesOrdered, ratePerCase, schemeType,
   *   buyTrigger, freeQty }] — schemeType 'Free Goods (Buy-Get-Free)' earns
   *   FLOOR(casesOrdered / buyTrigger) * freeQty additional cases at no cost.
   */
  createOrder: function (payload, user) {
    if (!payload.items || payload.items.length === 0) throw new Error('Purchase order must have at least one line item');
    const supplier = SupplierRepository.byCode(payload.supplierCode);
    if (!supplier) throw new Error('Supplier not found: ' + payload.supplierCode);

    const poNo = DocumentNumberService.next('PO/26-27');
    let subTotal = 0, totalGst = 0;
    const lineResults = payload.items.map(function (item) {
      const product = ProductRepository.bySkuId(item.skuId);
      if (!product) throw new Error('SKU not found: ' + item.skuId);

      const casesOrdered = Number(item.casesOrdered);
      const rate = Number(item.ratePerCase);
      const gstPercent = Number(product.GST_Percent);
      const schemeType = item.schemeType || 'Net Rate / Fixed';
      const buyTrigger = Number(item.buyTrigger || 0);
      const freeQty = Number(item.freeQty || 0);

      let freeCasesEarned = 0;
      if (schemeType === 'Free Goods (Buy-Get-Free)' && buyTrigger > 0) {
        freeCasesEarned = Math.floor(casesOrdered / buyTrigger) * freeQty;
      }
      const totalCasesReceived = casesOrdered + freeCasesEarned;

      // GST/amount charged only on cases actually paid for — free cases add no cost, per Ch.4
      const lineTaxable = round2(casesOrdered * rate / (1 + gstPercent / 100));
      const lineGst = round2(casesOrdered * rate - lineTaxable);
      const lineTotal = round2(casesOrdered * rate);
      subTotal += lineTaxable;
      totalGst += lineGst;

      const item_ = PurchaseOrderRepository.insertItem({
        SKU_ID: item.skuId, Product_Name: product.Product_Name, Cases_Ordered: casesOrdered,
        Rate_Per_Case: rate, GST_Percent: gstPercent, Scheme_Type: schemeType, Buy_Trigger: buyTrigger,
        Free_Qty: freeQty, Free_Cases_Earned: freeCasesEarned, Total_Cases_Received: totalCasesReceived,
        Row_Total: lineTotal, PO_UID: '' // set after PO insert below
      });
      return { skuId: item.skuId, casePack: Number(product.Case_Pack), casesOrdered: casesOrdered,
        freeCasesEarned: freeCasesEarned, totalCasesReceived: totalCasesReceived, lineTotal: lineTotal, itemRowUid: item_.Row_UID };
    });

    const grandTotal = round2(subTotal + totalGst);
    const po = PurchaseOrderRepository.insert({
      PO_No: poNo, PO_Date: todayStr(), Supplier_Code: supplier.Supplier_Code,
      Supplier_Name: supplier.Supplier_Name, Warehouse_ID: payload.warehouseId || '',
      Expected_Date: payload.expectedDate || '', Status: 'Draft',
      Sub_Total: round2(subTotal), Total_GST: round2(totalGst), Grand_Total: grandTotal, Notes: payload.notes || ''
    });

    // Backfill PO_UID on each item row now that the PO's Row_UID is known
    const itemSheet = sheet('Purchase_Order_Item');
    const headers = itemSheet.getRange(1, 1, 1, itemSheet.getLastColumn()).getValues()[0];
    const poUidCol = headers.indexOf('PO_UID') + 1;
    const uidCol = headers.indexOf('Row_UID') + 1;
    const values = itemSheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (lineResults.some(function (l) { return l.itemRowUid === values[i][uidCol - 1]; })) {
        itemSheet.getRange(i + 1, poUidCol).setValue(po.Row_UID);
      }
    }

    audit('Purchase', 'CreateOrder', po.Row_UID, user, poNo + ' from ' + supplier.Supplier_Name + ' Rs.' + grandTotal);
    return { poUid: po.Row_UID, poNo: poNo, subTotal: round2(subTotal), totalGst: round2(totalGst),
      grandTotal: grandTotal, lines: lineResults };
  },

  /** Goods receipt: applies (paid + free) case quantities as Goods_Receipt stock movements. */
  receiveOrder: function (poUid, warehouseId, user) {
    const po = PurchaseOrderRepository.byUid(poUid);
    if (!po) throw new Error('Purchase order not found: ' + poUid);
    const items = PurchaseOrderRepository.items(poUid);
    const wh = warehouseId || po.Warehouse_ID;

    items.forEach(function (item) {
      const product = ProductRepository.bySkuId(item.SKU_ID);
      const casePack = product ? Number(product.Case_Pack) : 1;
      const totalPieces = Number(item.Total_Cases_Received) * casePack;
      InventoryService.postMovement(wh, item.SKU_ID, 'Goods_Receipt', totalPieces, 'PurchaseOrder', poUid, user);
    });

    const row = BaseRepository.findByUid('Purchase_Order', poUid);
    BaseRepository.updateFields('Purchase_Order', row._row, { Status: 'Received' });

    LedgerService.postSupplierEntry && LedgerService.postSupplierEntry(po.Supplier_Code, po.Supplier_Name, 'Credit',
      Number(po.Grand_Total), 'PurchaseOrder', po.PO_No, 'Goods received against ' + po.PO_No);

    audit('Purchase', 'ReceiveOrder', poUid, user, items.length + ' SKUs received into ' + wh);
    return { status: 'Received', itemsApplied: items.length };
  },

  listOrders: function (filters) {
    filters = filters || {};
    let rows = PurchaseOrderRepository.all();
    if (filters.status) rows = rows.filter(function (r) { return r.Status === filters.status; });
    if (filters.supplierCode) rows = rows.filter(function (r) { return r.Supplier_Code === filters.supplierCode; });
    return rows.sort(function (a, b) { return b._row - a._row; });
  },

  getOrderDetail: function (poUid) {
    const po = PurchaseOrderRepository.byUid(poUid);
    if (!po) throw new Error('Purchase order not found: ' + poUid);
    return { po: po, items: PurchaseOrderRepository.items(poUid) };
  }
};

function api_getSuppliers() { return SupplierRepository.all(); }
function api_createPurchaseOrder(payload) { return PurchaseService.createOrder(payload); }
function api_receivePurchaseOrder(poUid, warehouseId) { return PurchaseService.receiveOrder(poUid, warehouseId); }
function api_listPurchaseOrders(filters) { return PurchaseService.listOrders(filters); }
function api_getPurchaseOrderDetail(poUid) { return PurchaseService.getOrderDetail(poUid); }
