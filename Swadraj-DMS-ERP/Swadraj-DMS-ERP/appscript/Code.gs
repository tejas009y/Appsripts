function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Swadraj DMS')
    .addItem('Open App', 'showApp')
    .addSeparator()
    .addItem('Initialize Workbook (first time only)', 'menuInitializeWorkbook')
    .addItem('Repair Headers (safe, keeps data)', 'menuRepairHeaders')
    .addSeparator()
    .addItem('Import SKU Master CSV...', 'menuImportSkuCsv')
    .addItem('Import Outlet Master CSV...', 'menuImportOutletCsv')
    .addItem('Import Archive Sales CSV (May-June Day Book)...', 'menuImportArchiveCsv')
    .addSeparator()
    .addItem('Derive Standard Rates from Archive', 'menuDeriveStandardRates')
    .addSeparator()
    .addItem('Take Dashboard Snapshot', 'menuDashboardSnapshot')
    .addToUi();
}

function showApp() {
  const template = HtmlService.createTemplateFromFile('index');
  template.appVersion = APP.VERSION;
  const html = template.evaluate().setWidth(1400).setHeight(900);
  SpreadsheetApp.getUi().showModalDialog(html, APP.NAME);
}

function menuInitializeWorkbook() {
  const ui = SpreadsheetApp.getUi();
  const resp = ui.alert('Initialize Workbook', 'This clears ALL sheet data and rebuilds headers from scratch. Continue?', ui.ButtonSet.YES_NO);
  if (resp !== ui.Button.YES) return;
  WorkbookInitializer.initialize();
  ui.alert('Workbook initialized. Now import your SKU and Outlet master CSVs from this menu.');
}

function menuRepairHeaders() {
  WorkbookInitializer.repairHeaders();
  SpreadsheetApp.getUi().alert('Headers checked/repaired. No data was cleared.');
}

/**
 * Prompts for a Drive file name containing the CSV (simplest path with no
 * extra scopes beyond what's already declared). Upload the CSV to the same
 * Drive as this spreadsheet first, then run this and type its exact name.
 */
function menuImportSkuCsv() {
  _menuImportCsv('SKU_Master_Clean.csv', (text, name) => ImportService.importSkuCsv(text, name));
}

function menuImportOutletCsv() {
  _menuImportCsv('Outlet_Master_Clean.csv', (text, name) => ImportService.importOutletCsv(text, name));
}

function menuImportArchiveCsv() {
  _menuImportCsv('Archive_Sales_MayJune.csv', (text, name) => ArchiveImportService.importArchiveSalesCsv(text, name));
}

function menuDeriveStandardRates() {
  const ui = SpreadsheetApp.getUi();
  try {
    const result = StandardRateService.deriveFromArchive();
    ui.alert(
      'Standard Rate derivation complete.\n\n' +
      'Outlet x SKU pairs found in archive: ' + result.pairsFound +
      '\nNew rate cards created: ' + result.inserted +
      '\nExisting rate cards refreshed: ' + result.updated +
      '\n\nAny Outlet x SKU combination not seen in the archive will keep using ' +
      'the Product Master default rate until sold at least once or set manually.'
    );
  } catch (e) {
    ui.alert('Derivation failed: ' + e.message);
  }
}

function _menuImportCsv(defaultName, importFn) {
  const ui = SpreadsheetApp.getUi();
  const resp = ui.prompt('Import CSV', 'Drive file name to import (must be in the same Drive account):', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  const fileName = resp.getResponseText().trim() || defaultName;

  try {
    const files = DriveApp.getFilesByName(fileName);
    if (!files.hasNext()) { ui.alert('File not found in Drive: ' + fileName); return; }
    const file = files.next();
    const text = file.getBlob().getDataAsString('UTF-8');
    const result = importFn(text, fileName);
    ui.alert(
      'Import finished for ' + fileName + '\n\n' +
      'Rows read: ' + result.read + '\nInserted: ' + result.inserted +
      '\nUpdated: ' + result.updated + '\nSkipped: ' + result.skipped +
      (result.errors.length ? '\n\nFirst errors:\n' + result.errors.join('\n') : '')
    );
  } catch (e) {
    ui.alert('Import failed: ' + e.message);
  }
}

function menuDashboardSnapshot() {
  DashboardService.snapshot();
  SpreadsheetApp.getUi().alert('Dashboard snapshot saved.');
}
