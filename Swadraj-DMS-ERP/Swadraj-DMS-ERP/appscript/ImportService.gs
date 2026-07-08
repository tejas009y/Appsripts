/**
 * Bulk-loads master data into MASTER_PRODUCTS / MASTER_OUTLETS using
 * Repository.bulkInsert -- one sheet write for 1,000+ rows instead of one
 * call per row. Upsert by natural key (SKU Code ID / outlet_id) so
 * re-running an import is always safe.
 *
 * TWO input paths share ONE processing core (_processSkuRecords /
 * _processOutletRecords) so there is exactly one place the field mapping,
 * validation, and upsert logic lives:
 *   1. importSkuFromSheet() / importOutletFromSheet() -- PRIMARY path.
 *      Reads directly from a staging tab (IMPORT_SHEETS.SKU / .OUTLET)
 *      inside this same spreadsheet via SpreadsheetApp, in one getValues()
 *      call. Paste your CSV into that tab with native Sheets paste (handles
 *      thousands of rows instantly) and click Import -- no text payload
 *      ever crosses the google.script.run bridge.
 *   2. importSkuCsv() / importOutletCsv() -- still available for a Drive-file
 *      driven one-off migration from the Apps Script menu (Code.gs), where
 *      a CSV string is the natural input. Not exposed anywhere in the web
 *      app UI anymore -- the sheet-based path replaced it there.
 */
class ImportService {
  static _parseCsv(text) {
    // Minimal RFC4180 parser: handles quoted fields with embedded commas.
    const rows = [];
    let row = [], field = '', inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i], next = text[i + 1];
      if (inQuotes) {
        if (c === '"' && next === '"') { field += '"'; i++; }
        else if (c === '"') { inQuotes = false; }
        else { field += c; }
      } else {
        if (c === '"') inQuotes = true;
        else if (c === ',') { row.push(field); field = ''; }
        else if (c === '\r') { /* skip */ }
        else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else field += c;
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return [];
    const headers = rows[0].map(h => h.replace(/^\uFEFF/, '').trim());
    return rows.slice(1).filter(r => r.some(v => safeString(v).trim() !== '')).map(r => {
      const obj = {};
      headers.forEach((h, i) => (obj[h] = r[i] !== undefined ? r[i].trim() : ''));
      return obj;
    });
  }

  /**
   * Reads a staging tab directly (one getValues() call) into the exact same
   * { header: value } record shape _parseCsv() produces, so every downstream
   * consumer works identically no matter which path fed it.
   */
  static sheetToRecords(sheetName) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(sheetName);
    if (!sh) {
      throw new Error(
        'Sheet tab "' + sheetName + '" was not found. Use Swadraj DMS -> Initialize Workbook (or Repair Headers) ' +
        'to create it, then paste your data into that tab.'
      );
    }
    const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 1) return [];
    const values = sh.getRange(1, 1, lastRow, lastCol).getValues();
    const headers = values[0].map(h => safeString(h).replace(/^\uFEFF/, '').trim());
    return values.slice(1)
      .filter(row => row.some(v => safeString(v).trim() !== ''))
      .map(row => {
        const obj = {};
        headers.forEach((h, i) => {
          const v = row[i];
          obj[h] = v === undefined || v === null ? '' : (v instanceof Date ? v : String(v).trim());
        });
        return obj;
      });
  }

  static _log(type, fileName, started, stats, errors) {
    new Repository('IMPORT_LOG').insert({
      'IMPORT_ID': uuid(), 'Import Type': type, 'File Name': fileName || '',
      'Rows Read': stats.read, 'Rows Inserted': stats.inserted, 'Rows Updated': stats.updated,
      'Rows Skipped': stats.skipped, 'Errors': errors.join(' | ').substring(0, 5000),
      'Started On': started, 'Finished On': isoNow()
    });
  }

  /** Shared core: expects records shaped { 'SKU Code ID', item_name, brand, packaging, volume_ml, case_pack, mrp, GST, hsn_code }. */
  static _processSkuRecords(records, fileName) {
    const started = isoNow();
    const repo = new ProductRepository();
    const existingByCode = {};
    repo.all().forEach(p => { existingByCode[p['SKU_CODE']] = p; });

    const toInsert = [];
    let updated = 0, skipped = 0;
    const errors = [];

    records.forEach(r => {
      try {
        const code = r['SKU Code ID'];
        if (!code) { skipped++; return; }
        const mrp = round2(toNumber(r['mrp']));
        const gst = toNumber(r['GST']);
        Validator.gst(gst);
        const casePack = toNumber(r['case_pack']) || 1;
        // Landing Rate / Standard Sale Rate are PER-CASE fields (both PurchaseService and
        // SalesService divide by Units/Case to get a per-piece rate), while MRP is a PER-PIECE
        // retail price -- so the placeholder must scale by case pack, not just apply a margin
        // to the piece price, or every freshly-imported SKU prices ~40x too cheap until its
        // first real purchase invoice overwrites it.
        const landing = round2(mrp * casePack * 0.82); // placeholder case cost until first real purchase
        const sale = round2(mrp * casePack); // placeholder case-equivalent MRP until a real rate/rate-card applies

        const base = {
          'SKU_ID': existingByCode[code] ? existingByCode[code]['SKU_ID'] : uuid(),
          'SKU_CODE': code, 'Product Name': r['item_name'], 'Brand': r['brand'], 'Category': r['brand'],
          'Package Type': r['packaging'], 'Net Qty': r['volume_ml'], 'Units/Case': casePack, 'MRP': mrp,
          'HSN': r['hsn_code'], 'GST%': gst,
          'Landing Rate (Including Tax)': existingByCode[code] ? existingByCode[code]['Landing Rate (Including Tax)'] : landing,
          'Standard Sale Rate (Including Tax)': existingByCode[code] ? existingByCode[code]['Standard Sale Rate (Including Tax)'] : sale,
          'Status': 'ACTIVE', 'Rate Source': existingByCode[code] ? existingByCode[code]['Rate Source'] : 'IMPORT:MRP_ESTIMATE'
        };
        const priced = PricingEngine.calculate(base);

        if (existingByCode[code]) {
          repo.updateByPk(priced['SKU_ID'], Object.assign({}, priced, { 'Created On': existingByCode[code]['Created On'] }));
          updated++;
        } else {
          priced['Created On'] = isoNow();
          toInsert.push(priced);
        }
      } catch (e) {
        skipped++; errors.push((r['SKU Code ID'] || '?') + ': ' + e.message);
      }
    });

    if (toInsert.length) repo.bulkInsert(toInsert);
    const stats = { read: records.length, inserted: toInsert.length, updated, skipped };
    this._log('SKU_MASTER', fileName, started, stats, errors);
    return Object.assign({ errors: errors.slice(0, 20) }, stats);
  }

  /** Shared core: expects records shaped { outlet_id, outlet_name, area, beat, active, outlet_type, mobile, gstn, lat, lng, pincode, city, state }. */
  static _processOutletRecords(records, fileName) {
    const started = isoNow();
    const repo = new OutletRepository();
    const existingByCode = {};
    repo.all().forEach(o => { existingByCode[o['Outlet Code']] = o; });

    const toInsert = [];
    let updated = 0, skipped = 0;
    const errors = [];
    const defaultLimit = SettingsService.defaultCreditLimit();

    records.forEach(r => {
      try {
        const outletId = r['outlet_id'];
        if (!outletId) { skipped++; return; }
        const code = 'OUT' + String(outletId).padStart(7, '0');
        const gstin = safeString(r['gstn']).trim().toUpperCase();
        if (gstin) Validator.gstin(gstin, 'GSTIN');
        const address = [r['area'], r['city'], r['state'], r['pincode']].filter(Boolean).join(', ');

        const row = {
          'OUTLET_ID': existingByCode[code] ? existingByCode[code]['OUTLET_ID'] : uuid(),
          'Outlet Code': code, 'Outlet Name': titleCase(r['outlet_name']), 'Beat': r['beat'] || '',
          'Route': r['beat'] || '', 'Owner': r['outlet_type'] || '',
          'Phone': safeString(r['mobile']).replace(/[^0-9]/g, '').slice(-10),
          'GSTIN': gstin, 'Address': address, 'Latitude': r['lat'] || '', 'Longitude': r['lng'] || '',
          'Credit Limit': existingByCode[code] ? existingByCode[code]['Credit Limit'] : defaultLimit,
          'Salesman': existingByCode[code] ? existingByCode[code]['Salesman'] : '',
          'Vehicle': existingByCode[code] ? existingByCode[code]['Vehicle'] : '',
          'Status': String(r['active']).toLowerCase() === 'true' ? ENTITY_STATUS.ACTIVE : ENTITY_STATUS.INACTIVE,
          'Updated On': isoNow()
        };

        if (existingByCode[code]) {
          repo.updateByPk(row['OUTLET_ID'], Object.assign({}, row, { 'Created On': existingByCode[code]['Created On'] }));
          updated++;
        } else {
          row['Created On'] = isoNow();
          toInsert.push(row);
        }
      } catch (e) {
        skipped++; errors.push((r['outlet_id'] || '?') + ': ' + e.message);
      }
    });

    if (toInsert.length) repo.bulkInsert(toInsert);
    const stats = { read: records.length, inserted: toInsert.length, updated, skipped };
    this._log('OUTLET_MASTER', fileName, started, stats, errors);
    return Object.assign({ errors: errors.slice(0, 20) }, stats);
  }

  // ---- PRIMARY path: direct from a staging sheet tab, no text payload ----
  static importSkuFromSheet() {
    return this._processSkuRecords(this.sheetToRecords(IMPORT_SHEETS.SKU), IMPORT_SHEETS.SKU + ' (sheet)');
  }
  static importOutletFromSheet() {
    return this._processOutletRecords(this.sheetToRecords(IMPORT_SHEETS.OUTLET), IMPORT_SHEETS.OUTLET + ' (sheet)');
  }

  // ---- Secondary path: CSV text, kept for menu-driven Drive-file imports only ----
  static importSkuCsv(csvText, fileName) { return this._processSkuRecords(this._parseCsv(csvText), fileName); }
  static importOutletCsv(csvText, fileName) { return this._processOutletRecords(this._parseCsv(csvText), fileName); }

  static history() { return new Repository('IMPORT_LOG').all().reverse(); }

  /** Lets the frontend render a real "open this tab" link instead of asking the owner to hunt for it. */
  static sheetUrls() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const base = ss.getUrl();
    const urlFor = (name) => {
      const sh = ss.getSheetByName(name);
      return sh ? base + '#gid=' + sh.getSheetId() : null;
    };
    return {
      SKU: { name: IMPORT_SHEETS.SKU, url: urlFor(IMPORT_SHEETS.SKU) },
      OUTLET: { name: IMPORT_SHEETS.OUTLET, url: urlFor(IMPORT_SHEETS.OUTLET) },
      ARCHIVE: { name: IMPORT_SHEETS.ARCHIVE, url: urlFor(IMPORT_SHEETS.ARCHIVE) }
    };
  }
}

/**
 * Archive import for pre-July historical sales (e.g. exported from Tally's
 * Day Book for May-June). Expected FLAT record shape: Outlet Name, Voucher
 * No, Sales Date, Product Name, Quantity, Rate (Including Tax), GST% -- one
 * row per invoice line. If your Tally export is the raw multi-row voucher
 * dump, flatten it to this shape first (e.g. a pivot/QUERY in a scratch
 * sheet), since Apps Script cannot parse the original .xlsx binary
 * structure directly. Outlet/Product are matched to master records by name
 * (exact match, then "contains") -- unmatched rows are still stored (so
 * totals reconcile) but are skipped by StandardRateService's derivation,
 * since a rate can't be safely attributed to a guessed outlet.
 *
 * Same shared-core pattern as ImportService: importFromSheet() and
 * importCsv() both funnel into _processArchiveRecords().
 */
class ArchiveImportService {
  static _matchOutlet(nameText, outletsByName) {
    const key = safeString(nameText).trim().toLowerCase();
    if (outletsByName.exact[key]) return outletsByName.exact[key];
    const hit = outletsByName.list.find(o => key.includes(o.nameLower) || o.nameLower.includes(key));
    return hit ? hit.id : '';
  }

  static _matchProduct(nameText, productsByName) {
    const key = safeString(nameText).trim().toLowerCase();
    if (productsByName.exact[key]) return productsByName.exact[key];
    const hit = productsByName.list.find(p => key.includes(p.nameLower) || p.nameLower.includes(key));
    return hit ? hit.id : '';
  }

  static _processArchiveRecords(records, fileName) {
    const started = isoNow();

    const outlets = new OutletRepository().all();
    const outletsByName = {
      exact: Object.fromEntries(outlets.map(o => [safeString(o['Outlet Name']).toLowerCase(), o['OUTLET_ID']])),
      list: outlets.map(o => ({ id: o['OUTLET_ID'], nameLower: safeString(o['Outlet Name']).toLowerCase() }))
    };
    const products = new ProductRepository().all();
    const productsByName = {
      exact: Object.fromEntries(products.map(p => [safeString(p['Product Name']).toLowerCase(), p['SKU_ID']])),
      list: products.map(p => ({ id: p['SKU_ID'], nameLower: safeString(p['Product Name']).toLowerCase() }))
    };

    const groups = {};
    let skipped = 0;
    const errors = [];
    records.forEach((r, idx) => {
      try {
        const outletText = r['Outlet Name'], voucherNo = r['Voucher No'] || ('ROW-' + idx);
        if (!outletText || !r['Product Name']) { skipped++; return; }
        const key = outletText + '||' + voucherNo;
        if (!groups[key]) groups[key] = { outletText, voucherNo, date: r['Sales Date'], lines: [] };
        groups[key].lines.push(r);
      } catch (e) { skipped++; errors.push('Row ' + idx + ': ' + e.message); }
    });

    const salesRepo = new Repository('ARCHIVE_SALES');
    const itemsRepo = new Repository('ARCHIVE_SALES_ITEMS');
    const headerRows = [], itemRows = [];

    Object.keys(groups).forEach(key => {
      const g = groups[key];
      const outletId = this._matchOutlet(g.outletText, outletsByName);
      const archiveSalesId = uuid();
      let taxable = 0, cgst = 0, sgst = 0, invoiceTotal = 0;

      g.lines.forEach(line => {
        const skuId = this._matchProduct(line['Product Name'], productsByName);
        const qty = toNumber(line['Quantity']);
        const rateIncl = round2(toNumber(line['Rate (Including Tax)']));
        const gst = toNumber(line['GST%']);
        const lineTotal = round2(qty * rateIncl);
        const lineTaxable = gst > 0 ? round2(lineTotal / (1 + gst / 100)) : lineTotal;
        const lineTax = round2(lineTotal - lineTaxable);
        taxable += lineTaxable; cgst += lineTax / 2; sgst += lineTax / 2; invoiceTotal += lineTotal;

        itemRows.push({
          'ARCHIVE_SALES_ITEM_ID': uuid(), 'ARCHIVE_SALES_ID': archiveSalesId,
          'Product Name Text': line['Product Name'], 'SKU_ID': skuId, 'Quantity': qty,
          'Rate (Including Tax)': rateIncl, 'GST%': gst, 'Line Total': lineTotal, 'Created On': isoNow()
        });
      });

      headerRows.push({
        'ARCHIVE_SALES_ID': archiveSalesId, 'Outlet Name Text': g.outletText, 'Outlet ID': outletId,
        'Voucher No': g.voucherNo, 'Sales Date': g.date, 'Taxable Amount': round2(taxable),
        'CGST': round2(cgst), 'SGST': round2(sgst), 'IGST': 0, 'Invoice Total': round2(invoiceTotal),
        'Source File': fileName || '', 'Imported On': isoNow()
      });
    });

    if (headerRows.length) salesRepo.bulkInsert(headerRows);
    if (itemRows.length) itemsRepo.bulkInsert(itemRows);

    const stats = { read: records.length, inserted: headerRows.length, updated: 0, skipped };
    ImportService._log('ARCHIVE_SALES', fileName, started, stats, errors);
    return Object.assign(
      { errors: errors.slice(0, 20), lineItemsImported: itemRows.length, unmatchedOutlets: headerRows.filter(h => !h['Outlet ID']).length },
      stats
    );
  }

  static importFromSheet() {
    return this._processArchiveRecords(ImportService.sheetToRecords(IMPORT_SHEETS.ARCHIVE), IMPORT_SHEETS.ARCHIVE + ' (sheet)');
  }
  static importArchiveSalesCsv(csvText, fileName) {
    return this._processArchiveRecords(ImportService._parseCsv(csvText), fileName);
  }

  static list(options = {}) {
    let rows = new Repository('ARCHIVE_SALES').all();
    if (options.fromDate) rows = rows.filter(r => new Date(r['Sales Date']) >= new Date(options.fromDate));
    if (options.toDate) rows = rows.filter(r => new Date(r['Sales Date']) <= new Date(options.toDate));
    rows.sort((a, b) => new Date(b['Sales Date']) - new Date(a['Sales Date']));
    return rows;
  }

  static items(archiveSalesId) {
    return new Repository('ARCHIVE_SALES_ITEMS').filter(r => r['ARCHIVE_SALES_ID'] === archiveSalesId);
  }
}
