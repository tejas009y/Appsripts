class WorkbookInitializer {
  /**
   * Schema-driven: every sheet in SCHEMA/COLUMNS gets created (or re-headered)
   * automatically. Adding a new module to Schema.gs is enough to get its sheet
   * provisioned -- nothing here needs to change when new modules are added.
   *
   * NOTE: this clears each sheet's contents. Safe to re-run on a fresh
   * workbook; on a live workbook use "Repair Headers" instead (does not clear).
   */
  static initialize() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    Object.keys(SCHEMA).forEach(key => {
      const def = SCHEMA[key];
      let sh = ss.getSheetByName(def.sheet);
      if (!sh) sh = ss.insertSheet(def.sheet);

      sh.clear();
      const headers = COLUMNS[key];
      if (!headers || !headers.length) return;

      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sh.getRange(1, 1, 1, headers.length).setBackground('#1f2937').setFontColor('#ffffff');
      sh.autoResizeColumns(1, headers.length);
      DataSource.clearHeaderCache(def.sheet);
    });

    const stray = ss.getSheetByName('Sheet1');
    if (stray && ss.getSheets().length > 1) ss.deleteSheet(stray);

    this._ensureStagingSheets(ss);
    this.seedDefaults();
  }

  /**
   * Creates the three staging tabs Import Data pastes into directly (see
   * ImportService.sheetToRecords) if they don't already exist, with a header
   * hint row so it's obvious what columns are expected. Never clears an
   * existing staging tab -- only adds it if missing.
   */
  static _ensureStagingSheets(ss) {
    const hints = {
      [IMPORT_SHEETS.SKU]: ['SKU Code ID', 'item_name', 'brand', 'packaging', 'volume_ml', 'case_pack', 'mrp', 'GST', 'hsn_code'],
      [IMPORT_SHEETS.OUTLET]: ['outlet_id', 'outlet_name', 'area', 'beat', 'active', 'outlet_type', 'mobile', 'gstn', 'lat', 'lng', 'pincode', 'city', 'state'],
      [IMPORT_SHEETS.ARCHIVE]: ['Outlet Name', 'Voucher No', 'Sales Date', 'Product Name', 'Quantity', 'Rate (Including Tax)', 'GST%']
    };
    Object.keys(hints).forEach(name => {
      let sh = ss.getSheetByName(name);
      if (sh) return; // never touch an existing staging tab -- it may already hold pasted data
      sh = ss.insertSheet(name);
      const headers = hints[name];
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#374151').setFontColor('#ffffff');
      sh.setFrozenRows(1);
      sh.getRange(2, 1).setValue('<- Paste your CSV data starting here (overwrite this row). Keep the header row above exactly as-is.').setFontStyle('italic').setFontColor('#9aa4bf');
    });
  }

  /** Adds headers to any sheet that is missing them, without touching existing data. */
  static repairHeaders() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    Object.keys(SCHEMA).forEach(key => {
      const def = SCHEMA[key];
      let sh = ss.getSheetByName(def.sheet);
      if (!sh) sh = ss.insertSheet(def.sheet);
      const headers = COLUMNS[key];
      if (!headers || !headers.length) return;
      const existingFirstCell = sh.getRange(1, 1).getValue();
      if (!existingFirstCell) {
        sh.getRange(1, 1, 1, headers.length).setValues([headers]);
        sh.setFrozenRows(1);
        sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
        sh.getRange(1, 1, 1, headers.length).setBackground('#1f2937').setFontColor('#ffffff');
      }
      DataSource.clearHeaderCache(def.sheet);
    });
    this._ensureStagingSheets(ss);
    this.seedDefaults();
  }

  static seedDefaults() {
    const repo = new Repository('SETTINGS');
    const existingKeys = repo.all().map(r => r['SETTING_KEY']);
    const need = (k) => existingKeys.indexOf(k) === -1;

    const rows = [
      ['COMPANY_NAME', APP.COMPANY, 'Company display name'],
      ['APP_VERSION', APP.VERSION, 'Application version'],
      ['CURRENCY', APP.CURRENCY, 'Currency'],
      ['GST_MODE', 'CGST_SGST', 'Default GST mode for intrastate documents'],
      ['HOME_STATE_CODE', COMPANY_DEFAULTS.HOME_STATE_CODE, 'First 2 digits of company GSTIN (state code)'],
      ['COMPANY_GSTIN', COMPANY_DEFAULTS.GSTIN, 'Company GSTIN'],
      ['COMPANY_ADDRESS', COMPANY_DEFAULTS.ADDRESS, 'Company address for invoice printing'],
      ['COMPANY_PHONE', COMPANY_DEFAULTS.PHONE, 'Company phone for invoice printing'],
      ['LOW_STOCK_THRESHOLD_PIECES', '240', 'Below this many pieces, a SKU is flagged low-stock on the dashboard'],
      ['DEFAULT_CREDIT_LIMIT', '5000', 'Credit limit applied to newly imported outlets with no limit set']
    ];

    const toInsert = rows.filter(r => need(r[0])).map(r => ({
      'SETTING_KEY': r[0], 'VALUE': r[1], 'DESCRIPTION': r[2], 'UPDATED_ON': isoNow()
    }));
    if (toInsert.length) repo.bulkInsert(toInsert);
  }
}
