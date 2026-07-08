/**
 * Single entry point the frontend calls through google.script.run.
 * Every action is name-dispatched here so Scripts.html only ever needs one
 * generic callServer(action, payload) helper (see frontend/Scripts.html).
 * Errors thrown anywhere in a Service bubble up as a rejected promise on the
 * client with the original message intact.
 */
function api(action, payload) {
  payload = payload || {};
  const routes = {
    // Products
    'product.list': () => ProductController.list(payload),
    'product.get': () => ProductController.get(payload.skuId),
    'product.save': () => ProductController.save(payload),
    'product.delete': () => ProductController.delete(payload.skuId),

    // Suppliers
    'supplier.list': () => SupplierController.list(payload),
    'supplier.get': () => SupplierController.get(payload.id),
    'supplier.save': () => SupplierController.save(payload),
    'supplier.delete': () => SupplierController.delete(payload.id),
    'supplier.ledger': () => SupplierController.ledger(payload.id),

    // Outlets
    'outlet.list': () => OutletController.list(payload),
    'outlet.get': () => OutletController.get(payload.id),
    'outlet.save': () => OutletController.save(payload),
    'outlet.delete': () => OutletController.delete(payload.id),
    'outlet.ledger': () => OutletController.ledger(payload.id),
    'outlet.beats': () => OutletController.beats(),
    'outlet.routes': () => OutletController.routes(),
    'outlet.topOutstanding': () => OutletController.topOutstanding(payload.limit),

    // Vehicles
    'vehicle.list': () => VehicleController.list(payload),
    'vehicle.get': () => VehicleController.get(payload.id),
    'vehicle.save': () => VehicleController.save(payload),
    'vehicle.delete': () => VehicleController.delete(payload.id),
    'vehicle.currentLoad': () => VehicleController.currentLoad(payload.vehicleNo),

    // Purchase
    'purchase.list': () => PurchaseController.list(payload),
    'purchase.get': () => PurchaseController.get(payload.purchaseId),
    'purchase.create': () => PurchaseController.create(payload),
    'purchase.recordPayment': () => PurchaseController.recordPayment(payload),

    // Sales
    'sales.list': () => SalesController.list(payload),
    'sales.get': () => SalesController.get(payload.salesId),
    'sales.create': () => SalesController.create(payload),
    'sales.recordPayment': () => SalesController.recordPayment(payload),

    // Payments (standalone)
    'payment.recordStandalone': () => PaymentController.recordStandalone(payload),
    'payment.list': () => PaymentController.list(payload),
    'payment.forOutlet': () => PaymentController.forOutlet(payload.outletId),

    // Cheques
    'cheque.list': () => ChequeController.list(payload),
    'cheque.deposit': () => ChequeController.deposit(payload.chequeId, payload.date),
    'cheque.clear': () => ChequeController.clear(payload.chequeId, payload.date),
    'cheque.markReturned': () => ChequeController.markReturned(payload.chequeId, payload.remarks),
    'cheque.pendingDeposit': () => ChequeController.pendingDeposit(),
    'cheque.pendingClearance': () => ChequeController.pendingClearance(),

    // Logistics
    'logistics.loadOut': () => LogisticsController.loadOut(payload),
    'logistics.loadIn': () => LogisticsController.loadIn(payload),
    'logistics.reconciliation': () => LogisticsController.vehicleReconciliation(payload.vehicleNo),

    // Dashboard
    'dashboard.kpis': () => DashboardController.kpis(),
    'dashboard.salesTrend': () => DashboardController.salesTrend(payload.days),
    'dashboard.lowStock': () => DashboardController.lowStock(),
    'dashboard.snapshot': () => DashboardController.snapshot(),

    // Reports
    'report.outstandingByOutlet': () => ReportController.outstandingByOutlet(),
    'report.outstandingBySupplier': () => ReportController.outstandingBySupplier(),
    'report.gstSummary': () => ReportController.gstSummary(payload.fromDate, payload.toDate),
    'report.salesByOutlet': () => ReportController.salesByOutlet(payload.fromDate, payload.toDate),
    'report.salesByProduct': () => ReportController.salesByProduct(payload.fromDate, payload.toDate),
    'report.stockPosition': () => ReportController.stockPosition(),
    'report.vehicleWiseStock': () => ReportController.vehicleWiseStock(),

    // Import (primary: direct from staging sheet tab, no text payload)
    'import.skuFromSheet': () => ImportController.importSkuFromSheet(),
    'import.outletFromSheet': () => ImportController.importOutletFromSheet(),
    'import.sheetUrls': () => ImportController.sheetUrls(),
    'import.history': () => ImportController.history(),

    // Smart search (multi-token, multi-field prefix matching)
    'search.products': () => SmartSearchController.products(payload.query, payload.limit),
    'search.outlets': () => SmartSearchController.outlets(payload.query, payload.limit),
    'search.suppliers': () => SmartSearchController.suppliers(payload.query, payload.limit),

    // Schemes (free-goods gating)
    'scheme.list': () => SchemeController.list(payload),
    'scheme.save': () => SchemeController.save(payload),
    'scheme.delete': () => SchemeController.delete(payload.id),
    'scheme.activeForSku': () => SchemeController.activeForSku(payload.skuId),

    // Standard Rate Card (Outlet x SKU pricing)
    'standardRate.get': () => StandardRateController.getRate(payload.outletId, payload.skuId),
    'standardRate.set': () => StandardRateController.setRate(payload),
    'standardRate.forOutlet': () => StandardRateController.forOutlet(payload.outletId),
    'standardRate.deriveFromArchive': () => StandardRateController.deriveFromArchive(),

    // Archive (pre-July historical sales, e.g. May-June Day Book)
    'archive.importFromSheet': () => ArchiveController.importFromSheet(),
    'archive.list': () => ArchiveController.list(payload),
    'archive.items': () => ArchiveController.items(payload.archiveSalesId),

    // Settings
    'settings.all': () => SettingsService.all(),
    'settings.set': () => SettingsService.set(payload.key, payload.value, payload.description)
  };

  const handler = routes[action];
  if (!handler) throw new Error('Unknown API action: ' + action);
  return handler();
}

/** google.script.run entry point -- kept name-stable for the client wrapper. */
function callServer(action, payload) {
  try {
    return { ok: true, data: api(action, payload) };
  } catch (e) {
    Logger.log('API error [' + action + ']: ' + e.message + '\n' + (e.stack || ''));
    return { ok: false, error: e.message };
  }
}

function doGet() {
  const template = HtmlService.createTemplateFromFile('index');
  template.appVersion = APP.VERSION;
  return template.evaluate()
    .setTitle(APP.NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Lets index.html pull in Styles.html / Scripts.html with <?!= include('Styles') ?> */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
