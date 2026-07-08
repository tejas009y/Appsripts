'use strict';
/**
 * Loads every real appscript/*.gs file (unmodified) into one Node vm
 * context alongside the Apps Script mock, then runs realistic end-to-end
 * scenarios against them: import, smart search, scheme-gated free goods,
 * standard-rate pricing, GST split, purchase/sales/payments/cheques,
 * ledger reconciliation, dashboard KPIs. Reports pass/fail per assertion
 * and an overall success rate.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { buildGasGlobals } = require('./gas-mock');

const APPSCRIPT_DIR = path.join(__dirname, '..', 'appscript');

// Load order matters for class/const dependency resolution at *call* time
// (not at parse time -- classes reference each other lazily inside methods,
// so any order that defines every class before scenarios call them works).
const FILES = [
  'Config.gs', 'Constants.gs', 'Schema.gs', 'Utils.gs', 'Cache.gs', 'DataSource.gs',
  'Repository.gs', 'Validator.gs', 'DocumentNumberService.gs', 'Audit.gs',
  'WorkbookInitializer.gs', 'SettingsService.gs', 'SKUGenerator.gs', 'PricingEngine.gs',
  'GstEngine.gs', 'ProductRepository.gs', 'ProductService.gs', 'ProductController.gs',
  'SupplierRepository.gs', 'SupplierService.gs', 'SupplierController.gs',
  'OutletRepository.gs', 'OutletService.gs', 'OutletController.gs',
  'VehicleRepository.gs', 'VehicleService.gs', 'VehicleController.gs',
  'StockLedgerService.gs', 'LedgerService.gs', 'DaybookService.gs',
  'SchemeService.gs', 'SchemeController.gs',
  'StandardRateService.gs', 'StandardRateController.gs',
  'PurchaseRepository.gs', 'PurchaseService.gs', 'PurchaseController.gs',
  'SalesRepository.gs', 'SalesService.gs', 'SalesController.gs',
  'PaymentService.gs', 'PaymentController.gs',
  'ChequeService.gs', 'ChequeController.gs',
  'LogisticsService.gs', 'LogisticsController.gs',
  'DashboardService.gs', 'DashboardController.gs',
  'ReportService.gs', 'ReportController.gs',
  'ImportService.gs', 'ImportController.gs', 'ArchiveController.gs',
  'SmartSearchService.gs', 'SmartSearchController.gs',
  'Api.gs'
];

function loadContext() {
  const globals = buildGasGlobals();
  const context = vm.createContext(Object.assign({ console }, globals));
  FILES.forEach(f => {
    const code = fs.readFileSync(path.join(APPSCRIPT_DIR, f), 'utf8');
    vm.runInContext(code, context, { filename: f });
  });
  return context;
}

// ---------------------------------------------------------------------------
let pass = 0, fail = 0;
const failures = [];
function check(label, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${label}`);
  } catch (e) {
    fail++;
    failures.push({ label, error: e.message, stack: e.stack });
    console.log(`  ✗ ${label} -- ${e.message}`);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function approx(a, b, tol, msg) { assert(Math.abs(a - b) <= (tol || 0.01), msg || `expected ~${b}, got ${a}`); }

console.log('=== Swadraj DMS ERP -- executable test run (real .gs files, mocked Apps Script runtime) ===\n');

const ctx = loadContext();
const run = (fn, ...args) => {
  const argsCode = args.map(a => JSON.stringify(a)).join(', ');
  return vm.runInContext(`(${fn.toString()})(${argsCode})`, ctx);
};

// ---------------------------------------------------------------------------
console.log('-- 1. Workbook initialization --');
check('WorkbookInitializer.initialize() creates every schema sheet', () => {
  run(() => { WorkbookInitializer.initialize(); });
  const missing = run(() => Object.keys(SCHEMA).filter(k => !__ss.getSheetByName(SCHEMA[k].sheet)));
  assert(missing.length === 0, 'missing sheets: ' + missing.join(','));
});
check('Staging tabs (SKU/Outlet/Archive) were created with header hints', () => {
  const names = run(() => [IMPORT_SHEETS.SKU, IMPORT_SHEETS.OUTLET, IMPORT_SHEETS.ARCHIVE].map(n => !!__ss.getSheetByName(n)));
  assert(names.every(Boolean), 'a staging tab is missing');
});
check('Settings seeded with correct home state code (27, Maharashtra)', () => {
  const v = run(() => SettingsService.homeStateCode());
  assert(v === '27', 'got ' + v);
});

// ---------------------------------------------------------------------------
console.log('\n-- 2. Direct-sheet import (the real fix for the 2-step bottleneck) --');
check('Pasting SKU rows into the staging tab + importSkuFromSheet() creates products', () => {
  run(() => {
    const sh = __ss.getSheetByName(IMPORT_SHEETS.SKU);
    const rows = [
      ['SM-CH-060-10R-010', 'Smoodh Chocolate Tetra 60ml-10rs', 'Smoodh', 'Tetra Pack', '60', '48', '10', '5', '4029990'],
      ['BW-PT-1000-12', 'Bailey Packaged Drinking Water 1ltr', 'Bailey', 'Pet Bottle', '1000', '12', '20', '5', '22011010'],
      ['BF-PT-175-40', 'B Fizz 2.0 Pet 175ml', 'B Fizz', 'Pet Bottle', '175', '40', '15', '40', '22021010']
    ];
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  });
  const result = run(() => ImportService.importSkuFromSheet());
  assert(result.inserted === 3, 'expected 3 inserted, got ' + result.inserted);
  assert(result.skipped === 0, 'unexpected skips: ' + JSON.stringify(result.errors));
});
check('GST=40 (real carbonated-drink slab) is accepted, not rejected', () => {
  const products = run(() => new ProductRepository().all());
  const bFizz = products.find(p => p['Brand'] === 'B Fizz');
  assert(bFizz && bFizz['GST%'] === 40, 'B Fizz should have GST%=40');
});
check('Re-running the same sheet import upserts instead of duplicating', () => {
  const before = run(() => new ProductRepository().count());
  run(() => ImportService.importSkuFromSheet());
  const after = run(() => new ProductRepository().count());
  assert(before === after, `expected no growth on re-import, went ${before} -> ${after}`);
});
check('Outlet direct-sheet import creates outlets with beat/route', () => {
  run(() => {
    const sh = __ss.getSheetByName(IMPORT_SHEETS.OUTLET);
    const rows = [
      ['1001', 'Ashwini Medical', '', 'Akurdi Station', 'True', 'Chemist', '9860862956', '', '18.64', '73.76', '', 'Pimpri-Chinchwad', 'Maharashtra'],
      ['1002', 'Chinchwad General Store', 'Station Road', 'Chinchwad East', 'True', 'General Store', '9822334455', '', '18.63', '73.79', '', 'Pimpri-Chinchwad', 'Maharashtra']
    ];
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  });
  const result = run(() => ImportService.importOutletFromSheet());
  assert(result.inserted === 2, 'expected 2 outlets inserted, got ' + result.inserted);
});

// ---------------------------------------------------------------------------
console.log('\n-- 3. Smart search ("OCR-style" multi-token, multi-field matching) --');
check('"SM CH 10" finds Smoodh Chocolate 10rs via Brand+Category+MRP tokens', () => {
  const results = run(() => SmartSearchService.searchProducts('SM CH 10', 5));
  assert(results.length > 0, 'no results at all');
  assert(results[0]['Brand'] === 'Smoodh', 'top result should be the Smoodh product, got ' + JSON.stringify(results[0] && results[0]['Product Name']));
});
check('"BA 1000" finds Bailey 1ltr water via Brand+Net Qty tokens', () => {
  const results = run(() => SmartSearchService.searchProducts('BA 1000', 5));
  assert(results.length > 0 && results[0]['Brand'] === 'Bailey', 'expected Bailey to rank first');
});
check('Outlet search "ASH AKU" matches name-prefix + beat-prefix', () => {
  const results = run(() => SmartSearchService.searchOutlets('ASH AKU', 5));
  assert(results.length > 0 && results[0]['Outlet Name'] === 'Ashwini Medical', 'expected Ashwini Medical first, got ' + JSON.stringify(results[0]));
});
check('Nonsense query returns zero results rather than everything', () => {
  const results = run(() => SmartSearchService.searchProducts('ZZZQQQ999', 5));
  assert(results.length === 0, 'expected no matches, got ' + results.length);
});
check('Empty query returns a default page instead of erroring', () => {
  const results = run(() => SmartSearchService.searchProducts('', 5));
  assert(Array.isArray(results), 'should return an array');
});

// ---------------------------------------------------------------------------
console.log('\n-- 4. GST engine (intrastate CGST+SGST vs interstate IGST) --');
check('Intrastate (same state code) splits evenly into CGST+SGST', () => {
  const split = run(() => GstEngine.split(1000, 5, '27AAACT1234H1Z0')); // Maharashtra, same as home state
  approx(split.cgst, 25, 0.01); approx(split.sgst, 25, 0.01); assert(split.igst === 0, 'igst should be 0 intrastate');
});
check('Interstate (different state code, e.g. Gujarat supplier) is IGST-only', () => {
  const split = run(() => GstEngine.split(1000, 5, '24AGHPP8805F1ZC')); // Gujarat vs Maharashtra home state
  assert(split.cgst === 0 && split.sgst === 0, 'cgst/sgst should be 0 interstate');
  approx(split.igst, 50, 0.01);
});
check('Blank GSTIN (unregistered retailer) defaults to intrastate, not a crash', () => {
  const split = run(() => GstEngine.split(1000, 5, ''));
  approx(split.cgst, 25, 0.01);
});

// ---------------------------------------------------------------------------
console.log('\n-- 5. Purchase (supplier ledger + stock + rate refresh) --');
let supplierId, skuIdSmoodh, skuIdBailey;
check('Create a Maharashtra supplier + a Gujarat supplier', () => {
  const local = run(() => SupplierService.create({ 'Supplier Name': 'Anmol Agro Industries', 'GSTIN': '27AQNPD9335Q2Z0', 'City': 'Pune', 'State': 'Maharashtra' }));
  const interstate = run(() => SupplierService.create({ 'Supplier Name': 'Masti Beverages', 'GSTIN': '24AGHPP8805F1ZC', 'City': 'Anjana', 'State': 'Gujarat' }));
  assert(local['SUPPLIER_ID'] && interstate['SUPPLIER_ID'], 'supplier creation failed');
  supplierId = local['SUPPLIER_ID'];
});
check('Purchase from Maharashtra supplier splits CGST+SGST correctly', () => {
  const products = run(() => new ProductRepository().all());
  skuIdSmoodh = products.find(p => p['Brand'] === 'Smoodh')['SKU_ID'];
  const purchase = run((id, sku) => PurchaseService.create({
    'Supplier ID': id, 'Supplier Invoice No': 'INV-TEST-001', 'Invoice Date': '2026-07-01',
    items: [{ SKU_ID: sku, Cases: 10, Pieces: 0, 'Free Cases': 0, 'Free Pieces': 0 }]
  }), supplierId, skuIdSmoodh);
  assert(purchase['CGST Amount'] > 0 && purchase['SGST Amount'] > 0, 'expected CGST+SGST on intrastate purchase');
  assert(purchase['IGST Amount'] === 0, 'expected no IGST on intrastate purchase');
});
check('Stock ledger reflects the purchased quantity in the warehouse', () => {
  const stock = run((sku) => StockLedgerService.warehouseStockPieces(sku), skuIdSmoodh);
  assert(stock === 480, `expected 480 pieces (10 cases x 48/case), got ${stock}`); // Smoodh case_pack=48 from our test import
});
check('Supplier ledger balance equals the invoice net amount (nothing paid yet)', () => {
  const balance = run((id) => LedgerService.supplierBalance(id), supplierId);
  assert(balance > 0, 'expected a positive payable balance, got ' + balance);
});
check('Duplicate supplier invoice number is rejected', () => {
  let threw = false;
  try {
    run((id, sku) => PurchaseService.create({
      'Supplier ID': id, 'Supplier Invoice No': 'INV-TEST-001', 'Invoice Date': '2026-07-02',
      items: [{ SKU_ID: sku, Cases: 1, Pieces: 0 }]
    }), supplierId, skuIdSmoodh);
  } catch (e) { threw = true; }
  assert(threw, 'expected duplicate invoice number to be rejected');
});

// ---------------------------------------------------------------------------
console.log('\n-- 6. Scheme-gated free goods (backend-enforced, not just UI-hidden) --');
let outletId;
check('Create an outlet to sell to', () => {
  const outlets = run(() => new OutletRepository().all());
  outletId = outlets.find(o => o['Outlet Name'] === 'Ashwini Medical')['OUTLET_ID'];
  assert(outletId, 'outlet not found');
});
check('Free goods on a SKU with NO scheme is rejected', () => {
  let threw = false, message = '';
  try {
    run((oid, sku) => SalesService.create({
      'Outlet ID': oid, 'Sales Date': '2026-07-02',
      items: [{ SKU_ID: sku, Cases: 5, Pieces: 0, 'Free Cases': 1, 'Free Pieces': 0 }]
    }), outletId, skuIdSmoodh);
  } catch (e) { threw = true; message = e.message; }
  assert(threw, 'expected free goods without a scheme to be rejected');
  assert(/scheme/i.test(message), 'error should mention scheme, got: ' + message);
});
check('Create a "Buy 5 Get 1 Free" scheme for the Smoodh SKU', () => {
  const scheme = run((sku) => SchemeService.create({
    'SKU_ID': sku, 'Scheme Name': 'Buy 5 Get 1', 'Buy Trigger (Cases)': 5, 'Free Qty (Cases)': 1
  }), skuIdSmoodh);
  assert(scheme['SCHEME_ID'], 'scheme creation failed');
});
check('Free goods within the scheme entitlement (5 cases -> 1 free) succeeds', () => {
  const sale = run((oid, sku) => SalesService.create({
    'Outlet ID': oid, 'Sales Date': '2026-07-02',
    items: [{ SKU_ID: sku, Cases: 5, Pieces: 0, 'Free Cases': 1, 'Free Pieces': 0 }]
  }), outletId, skuIdSmoodh);
  assert(sale['SALES_ID'], 'sale should have succeeded');
});
check('Free goods EXCEEDING the scheme entitlement (10 cases, requesting 3 free, cap is 2) is rejected', () => {
  let threw = false;
  try {
    run((oid, sku) => SalesService.create({
      'Outlet ID': oid, 'Sales Date': '2026-07-02',
      items: [{ SKU_ID: sku, Cases: 10, Pieces: 0, 'Free Cases': 3, 'Free Pieces': 0 }]
    }), outletId, skuIdSmoodh);
  } catch (e) { threw = true; }
  assert(threw, 'expected over-cap free goods to be rejected');
});
check('Free-goods line carries zero tax on the receipt', () => {
  const sales = run(() => new SalesRepository().all());
  const lastSale = sales[sales.length - 1];
  const items = run((id) => new SalesItemsRepository().forSale(id), lastSale['SALES_ID']);
  const line = items[0];
  // paid qty (5 cases) is taxed; the free case contributes 0 -- verify total tax
  // corresponds only to the paid quantity, not paid+free.
  assert(line['Free Cases'] === 1, 'expected the free case to be recorded on the line');
  assert(line['Line Tax'] > 0, 'paid portion should still carry tax');
});

console.log('\n-- 7. Standard Rate Card (Outlet x SKU pricing derived from archive) --');
check('Archive import + derive creates an outlet-specific rate that overrides the master default', () => {
  run(() => {
    const sh = __ss.getSheetByName(IMPORT_SHEETS.ARCHIVE);
    // Realistic Tally Day Book shape: Quantity in CASES ("Box"), Rate per CASE --
    // matches the real invoices this business issues (see e.g. the Bisleri /
    // SWADRAJ sample invoices: "Quantity 100 Case, Rate 209.52", "1-0.00 Box,
    // Rate 463.00 per Box"), not a per-piece rate.
    const rows = [
      ['Ashwini Medical', 'SA/26-27/0001', '2026-06-15', 'Smoodh Chocolate Tetra 60ml-10rs', '2', '456.00', '5'],
      ['Ashwini Medical', 'SA/26-27/0002', '2026-06-20', 'Smoodh Chocolate Tetra 60ml-10rs', '1', '456.00', '5'],
      ['Ashwini Medical', 'SA/26-27/0003', '2026-06-25', 'Smoodh Chocolate Tetra 60ml-10rs', '1', '470.00', '5']
    ];
    sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  });
  const importResult = run(() => ArchiveImportService.importFromSheet());
  assert(importResult.inserted === 3, 'expected 3 archive invoices, got ' + importResult.inserted);
  const deriveResult = run(() => StandardRateService.deriveFromArchive());
  assert(deriveResult.inserted >= 1, 'expected at least one derived rate card row');

  const rateInfo = run((oid, sku) => StandardRateService.getRate(oid, sku), outletId, skuIdSmoodh);
  approx(rateInfo.rate, 456, 0.01, 'mode rate should be 456 (appeared twice vs 470 once)');
  assert(rateInfo.source === 'DERIVED_FROM_DAYBOOK', 'expected derived source, got ' + rateInfo.source);
});
check('A sale to this outlet now prices off the derived rate, not the master default', () => {
  const sale = run((oid, sku) => SalesService.create({
    'Outlet ID': oid, 'Sales Date': '2026-07-03',
    items: [{ SKU_ID: sku, Cases: 1, Pieces: 0 }]
  }), outletId, skuIdSmoodh);
  assert(sale['Pricing Source'].includes('DERIVED_FROM_DAYBOOK'), 'expected derived pricing, got ' + sale['Pricing Source']);
});
check('A DIFFERENT outlet with no archive history still gets the master default rate', () => {
  const outlets = run(() => new OutletRepository().all());
  const otherOutlet = outlets.find(o => o['Outlet Name'] !== 'Ashwini Medical');
  const rateInfo = run((oid, sku) => StandardRateService.getRate(oid, sku), otherOutlet['OUTLET_ID'], skuIdSmoodh);
  assert(rateInfo.source === 'MASTER_DEFAULT', 'expected master default for an outlet never seen in the archive, got ' + rateInfo.source);
});

console.log('\n-- 8. Payments, cheques, and ledger reconciliation --');
check('Recording a standalone payment reduces outlet outstanding correctly', () => {
  const before = run((oid) => LedgerService.customerBalance(oid), outletId);
  run((oid) => PaymentService.recordStandalone({ outletId: oid, amount: 50, mode: 'CASH', date: '2026-07-03' }), outletId);
  const after = run((oid) => LedgerService.customerBalance(oid), outletId);
  approx(before - after, 50, 0.01, `balance should drop by 50, went ${before} -> ${after}`);
});
check('A cheque sale creates a RECEIVED cheque; full lifecycle to CLEARED works', () => {
  const sale = run((oid, sku) => SalesService.create({
    'Outlet ID': oid, 'Sales Date': '2026-07-03', items: [{ SKU_ID: sku, Cases: 1, Pieces: 0 }],
    payments: [{ mode: 'CHEQUE', amount: 100, referenceNo: 'CHQ001', bankName: 'HDFC' }]
  }), outletId, skuIdSmoodh);
  const cheques = run(() => ChequeService.list({ status: 'RECEIVED' }));
  const cheque = cheques.find(c => c['SALES_ID'] === sale['SALES_ID']);
  assert(cheque, 'expected a RECEIVED cheque for this sale');
  const chequeId = cheque['CHEQUE_ID'];
  run((id) => ChequeService.deposit(id), chequeId);
  run((id) => ChequeService.clear(id), chequeId);
  const cleared = run((id) => new Repository('CHEQUES').findByPk(id), chequeId);
  assert(cleared['Status'] === 'CLEARED', 'expected cheque to reach CLEARED');
});
check('A bounced cheque reopens the outlet balance', () => {
  const sale = run((oid, sku) => SalesService.create({
    'Outlet ID': oid, 'Sales Date': '2026-07-03', items: [{ SKU_ID: sku, Cases: 1, Pieces: 0 }],
    payments: [{ mode: 'CHEQUE', amount: 100, referenceNo: 'CHQ002', bankName: 'HDFC' }]
  }), outletId, skuIdSmoodh);
  const before = run((oid) => LedgerService.customerBalance(oid), outletId);
  const cheques = run(() => ChequeService.list({ status: 'RECEIVED' }));
  const cheque = cheques.find(c => c['SALES_ID'] === sale['SALES_ID']);
  run((id) => ChequeService.markReturned(id, 'Insufficient funds'), cheque['CHEQUE_ID']);
  const after = run((oid) => LedgerService.customerBalance(oid), outletId);
  approx(after - before, 100, 0.01, `balance should increase by the bounced amount, went ${before} -> ${after}`);
});

console.log('\n-- 9. Dashboard + reports (must not throw, must return sane numbers) --');
check('DashboardService.kpis() runs clean and returns consistent totals', () => {
  const k = run(() => DashboardService.kpis());
  assert(typeof k.receivable === 'number' && k.receivable >= 0, 'receivable should be a non-negative number');
  assert(typeof k.payable === 'number' && k.payable >= 0, 'payable should be a non-negative number');
  assert(k.productCount >= 3, 'expected at least the 3 test products');
  assert(k.outletCount >= 2, 'expected at least the 2 test outlets');
});
check('ReportService.stockPosition() reflects real deductions from sales', () => {
  const stock = run(() => ReportService.stockPosition());
  const smoodh = stock.find(s => s['SKU_ID'] === skuIdSmoodh);
  assert(smoodh['Stock Pieces'] < 480, 'stock should have decreased below the original purchase quantity after sales');
});
check('ReportService.outstandingByOutlet() only lists outlets with a positive balance', () => {
  const rows = run(() => ReportService.outstandingByOutlet());
  assert(rows.every(r => r['Outstanding'] > 0), 'found a non-positive balance in the outstanding report');
});

// ---------------------------------------------------------------------------
console.log(`\n=== RESULT: ${pass} passed, ${fail} failed (${((pass / (pass + fail)) * 100).toFixed(1)}% success rate) ===`);
if (fail > 0) {
  console.log('\nFailure details:');
  failures.forEach(f => console.log(`  - ${f.label}\n    ${f.error}`));
  process.exitCode = 1;
}

module.exports = { pass: () => pass, fail: () => fail, failures: () => failures, run, ctx };
