/**
 * VehicleModule.gs — Vehicle_Session and Vehicle_Load_Out. Per Chapter 7:
 * each vehicle has one session per day with an opening checklist (fuel,
 * odometer, tyre, load verification, GPS active) that blocks dispatch
 * until complete. Vehicle carrying value uses Standard Sale Rate, not
 * opening cash.
 */

const VehicleRepository = {
  SHEET: 'Vehicle_Master',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  byId: function (vehicleId) { return this.all().filter(function (v) { return v.Vehicle_ID === vehicleId; })[0] || null; }
};

const VehicleSessionRepository = {
  SHEET: 'Vehicle_Session',
  LOAD_SHEET: 'Vehicle_Load_Out',
  all: function () { return BaseRepository.readActive(this.SHEET); },
  forDate: function (vehicleId, date) {
    return this.all().filter(function (s) { return s.Vehicle_ID === vehicleId && String(s.Session_Date) === date; })[0] || null;
  },
  loadItems: function (sessionUid) {
    return BaseRepository.readActive(this.LOAD_SHEET).filter(function (r) { return r.Session_UID === sessionUid; });
  },
  insert: function (obj) { return BaseRepository.insert(this.SHEET, 'VSN', obj); },
  insertLoadItem: function (obj) { return BaseRepository.insert(this.LOAD_SHEET, 'VLO', obj); }
};

const VehicleService = {

  /** Opening checklist per Ch.7 — dispatch is blocked until all mandatory checks pass. */
  openSession: function (payload, user) {
    const vehicle = VehicleRepository.byId(payload.vehicleId);
    if (!vehicle) throw new Error('Vehicle not found: ' + payload.vehicleId);

    const existing = VehicleSessionRepository.forDate(payload.vehicleId, todayStr());
    if (existing) return existing;

    const checks = { fuelCheck: payload.fuelCheck, tyreCheck: payload.tyreCheck, gpsActive: payload.gpsActive, loadVerified: payload.loadVerified };
    const missing = Object.keys(checks).filter(function (k) { return !checks[k]; });
    if (missing.length > 0) {
      throw new Error('Cannot open session — incomplete checklist: ' + missing.join(', '));
    }

    const session = VehicleSessionRepository.insert({
      Session_Date: todayStr(), Vehicle_ID: payload.vehicleId, Salesman: payload.salesman || '',
      Route: payload.route || '', Fuel_Check: 'TRUE', Odometer_Start: payload.odometerStart || 0,
      Tyre_Check: 'TRUE', GPS_Active: 'TRUE', Load_Verified: 'TRUE', Status: 'Open',
      Cash_Collected: 0, UPI_Collected: 0, Cheque_Collected: 0, Closing_Value: 0
    });
    audit('Vehicle', 'OpenSession', session.Row_UID, user, vehicle.Vehicle_Name + ' session opened');
    return session;
  },

  /** Loads stock from a warehouse onto the vehicle — a paired Load_Out (warehouse, negative) +
   *  Vehicle_Allocated (vehicle, positive) movement, and a Vehicle_Load_Out row for the session. */
  loadOut: function (sessionUid, warehouseId, skuId, casesLoaded, user) {
    const session = BaseRepository.findByUid('Vehicle_Session', sessionUid);
    if (!session) throw new Error('Vehicle session not found: ' + sessionUid);
    const product = ProductRepository.bySkuId(skuId);
    if (!product) throw new Error('SKU not found: ' + skuId);

    const piecesLoaded = Number(casesLoaded) * Number(product.Case_Pack);
    InventoryService.postMovement(warehouseId, skuId, 'Load_Out', -piecesLoaded, 'VehicleSession', sessionUid, user);

    const existingLoad = VehicleSessionRepository.loadItems(sessionUid).filter(function (l) { return l.SKU_ID === skuId; })[0];
    if (existingLoad) {
      BaseRepository.updateFields('Vehicle_Load_Out', existingLoad._row, {
        Load_Out_Pieces: Number(existingLoad.Load_Out_Pieces) + piecesLoaded,
        Closing_Pieces: Number(existingLoad.Opening_Pieces) + Number(existingLoad.Load_Out_Pieces) + piecesLoaded
      });
    } else {
      VehicleSessionRepository.insertLoadItem({
        Session_UID: sessionUid, SKU_ID: skuId, Product_Name: product.Product_Name,
        Opening_Pieces: 0, Load_Out_Pieces: piecesLoaded, Sold_Pieces: 0, Manual_Refill_Pieces: 0,
        Returned_Pieces: 0, Missing_Pieces: 0, Closing_Pieces: piecesLoaded
      });
    }
    audit('Vehicle', 'LoadOut', sessionUid, user, skuId + ' ' + casesLoaded + ' cases');
    return { piecesLoaded: piecesLoaded };
  },

  /**
   * Vehicle "Sold" is derived live from actual invoices billed against this
   * vehicle today — not manually re-entered — matching the requirement
   * that vehicle stock movement come from real sales activity.
   */
  getSoldQuantities: function (vehicleId, date) {
    const invoices = SalesInvoiceRepository.all().filter(function (inv) {
      return inv.Vehicle_ID === vehicleId && String(inv.Invoice_Date) === date;
    });
    const invoiceUids = {};
    invoices.forEach(function (inv) { invoiceUids[inv.Row_UID] = true; });
    const details = BaseRepository.readActive('Invoice_Detail');
    const sold = {};
    details.forEach(function (d) {
      if (invoiceUids[d.Invoice_UID]) {
        sold[d.SKU_ID] = (sold[d.SKU_ID] || 0) + Number(d.Quantity_Cases);
      }
    });
    return sold;
  },

  /** End-of-day vehicle settlement per Ch.7/Ch.8: reconciles stock movement + collections. */
  closeSession: function (sessionUid, returns, user) {
    const session = BaseRepository.findByUid('Vehicle_Session', sessionUid);
    if (!session) throw new Error('Vehicle session not found: ' + sessionUid);

    const soldByS = this.getSoldQuantities(session.Vehicle_ID, session.Session_Date);
    const loadItems = VehicleSessionRepository.loadItems(sessionUid);
    const warehouseId = returns.warehouseId;

    loadItems.forEach(function (item) {
      const product = ProductRepository.bySkuId(item.SKU_ID);
      const casePack = product ? Number(product.Case_Pack) : 1;
      const soldCases = soldByS[item.SKU_ID] || 0;
      const soldPieces = soldCases * casePack;
      const returnedCases = (returns.returns && returns.returns[item.SKU_ID]) || 0;
      const returnedPieces = returnedCases * casePack;
      const closingPieces = Number(item.Load_Out_Pieces) - soldPieces - returnedPieces;

      BaseRepository.updateFields('Vehicle_Load_Out', item._row, {
        Sold_Pieces: soldPieces, Returned_Pieces: returnedPieces, Closing_Pieces: closingPieces
      });

      if (returnedPieces > 0 && warehouseId) {
        InventoryService.postMovement(warehouseId, item.SKU_ID, 'Vehicle_Return', returnedPieces, 'VehicleSession', sessionUid, user);
      }
    });

    const invoicesToday = SalesInvoiceRepository.all().filter(function (inv) {
      return inv.Vehicle_ID === session.Vehicle_ID && String(inv.Invoice_Date) === session.Session_Date;
    });
    const cash = invoicesToday.reduce(function (s, i) { return s + Number(i.Cash_Received || 0); }, 0);
    const upi = invoicesToday.reduce(function (s, i) { return s + Number(i.UPI_Received || 0); }, 0);
    const cheque = invoicesToday.reduce(function (s, i) { return s + Number(i.Cheque_Received || 0); }, 0);

    BaseRepository.updateFields('Vehicle_Session', session._row, {
      Status: 'Closed', Cash_Collected: round2(cash), UPI_Collected: round2(upi), Cheque_Collected: round2(cheque)
    });

    audit('Vehicle', 'CloseSession', sessionUid, user, 'Closed with Rs.' + round2(cash + upi + cheque) + ' collected');
    return { status: 'Closed', cashCollected: round2(cash), upiCollected: round2(upi), chequeCollected: round2(cheque) };
  },

  getTodaySummary: function () {
    const vehicles = VehicleRepository.all();
    const today = todayStr();
    return vehicles.map(function (v) {
      const session = VehicleSessionRepository.forDate(v.Vehicle_ID, today);
      const invoices = SalesInvoiceRepository.all().filter(function (i) { return i.Vehicle_ID === v.Vehicle_ID && String(i.Invoice_Date) === today; });
      const sales = invoices.reduce(function (s, i) { return s + Number(i.Grand_Total || 0); }, 0);
      const collected = invoices.reduce(function (s, i) { return s + Number(i.Cash_Received || 0) + Number(i.UPI_Received || 0) + Number(i.Cheque_Received || 0); }, 0);
      return { vehicleId: v.Vehicle_ID, vehicleName: v.Vehicle_Name, sessionStatus: session ? session.Status : 'Not Opened',
        billsToday: invoices.length, sales: round2(sales), collected: round2(collected) };
    });
  }
};

function api_getVehicles() { return VehicleRepository.all(); }
function api_openVehicleSession(payload) { return VehicleService.openSession(payload); }
function api_vehicleLoadOut(sessionUid, warehouseId, skuId, casesLoaded) {
  return VehicleService.loadOut(sessionUid, warehouseId, skuId, casesLoaded);
}
function api_closeVehicleSession(sessionUid, returns) { return VehicleService.closeSession(sessionUid, returns); }
function api_getVehicleTodaySummary() { return VehicleService.getTodaySummary(); }
