/**
 * NEW: the rate card actually used to price every Sales line from July
 * onward. Lookup order for a given (outlet, SKU):
 *   1. An explicit STANDARD_RATES row for that exact Outlet + SKU
 *      (Source = DERIVED_FROM_DAYBOOK or MANUAL_OVERRIDE).
 *   2. Product Master's flat 'Standard Sale Rate (Including Tax)' as the
 *      universal fallback (Source = MASTER_DEFAULT), so every SKU always
 *      prices even if it never appeared in the historical Day Book data.
 *
 * The rate returned is ALWAYS tax-inclusive (matches how Day Book/paper
 * invoices quote it, and how the owner thinks about pricing). SalesService
 * is the only place that decomposes it back into Net Rate + GST for display.
 */
class StandardRateService {
  static _repo() { return new Repository('STANDARD_RATES'); }

  static _map() {
    return Cache.wrap('STD_RATE_MAP', 60, () => {
      const map = {};
      this._repo().all().forEach(r => { map[r['Outlet ID'] + '|' + r['SKU_ID']] = r; });
      return map;
    });
  }

  static invalidate() { Cache.remove('STD_RATE_MAP'); }

  static getRate(outletId, skuId) {
    const specific = this._map()[safeString(outletId) + '|' + safeString(skuId)];
    if (specific) return { rate: toNumber(specific['Standard Rate (Including Tax)']), source: specific['Source'] };

    const product = ProductService.getBySkuId(skuId);
    if (!product) throw new Error('Unknown SKU_ID: ' + skuId);
    return { rate: round2(toNumber(product['Standard Sale Rate (Including Tax)'])), source: 'MASTER_DEFAULT' };
  }

  static setRate(outletId, skuId, rate, source) {
    Validator.required(outletId, 'Outlet ID');
    Validator.required(skuId, 'SKU_ID');
    Validator.positive(rate, 'Standard Rate');
    const repo = this._repo();
    const existing = repo.filter(r => r['Outlet ID'] === outletId && r['SKU_ID'] === skuId)[0];
    const row = {
      'STANDARD_RATE_ID': existing ? existing['STANDARD_RATE_ID'] : uuid(),
      'Outlet ID': outletId, 'SKU_ID': skuId, 'Standard Rate (Including Tax)': round2(toNumber(rate)),
      'Source': source || 'MANUAL_OVERRIDE', 'Effective From': today(), 'Updated On': isoNow()
    };
    if (existing) repo.updateByPk(row['STANDARD_RATE_ID'], row); else repo.insert(row);
    this.invalidate();
    return row;
  }

  static forOutlet(outletId) {
    return this._repo().filter(r => safeString(r['Outlet ID']) === safeString(outletId));
  }

  /**
   * Batch-derives Outlet x SKU standard rates from ARCHIVE_SALES / ARCHIVE_SALES_ITEMS
   * (the imported May-June Day Book history): for each (Outlet, SKU) pair, the
   * MODE (most frequently charged tax-inclusive rate) becomes the new standard
   * rate -- a single outlier invoice can't skew it the way an average would.
   * One bulkInsert at the end regardless of how many pairs are derived, so
   * this stays well inside the free-tier per-execution time budget even for
   * a full multi-thousand-row Day Book history.
   */
  static deriveFromArchive() {
    const items = new Repository('ARCHIVE_SALES_ITEMS').all();
    const headerById = {};
    new Repository('ARCHIVE_SALES').all().forEach(h => { headerById[h['ARCHIVE_SALES_ID']] = h; });

    // group: key "outletId|skuId" -> { rate -> occurrences }
    const freq = {};
    items.forEach(it => {
      const header = headerById[it['ARCHIVE_SALES_ID']];
      const outletId = header ? header['Outlet ID'] : '';
      const skuId = it['SKU_ID'];
      if (!outletId || !skuId) return; // unmatched text rows are skipped, not guessed
      const rate = round2(toNumber(it['Rate (Including Tax)']));
      if (rate <= 0) return;
      const key = outletId + '|' + skuId;
      freq[key] = freq[key] || {};
      freq[key][rate] = (freq[key][rate] || 0) + 1;
    });

    const existingRepo = this._repo();
    const existingMap = {};
    existingRepo.all().forEach(r => { existingMap[r['Outlet ID'] + '|' + r['SKU_ID']] = r; });

    const toInsert = [];
    let updated = 0;
    Object.keys(freq).forEach(key => {
      const [outletId, skuId] = key.split('|');
      const rates = freq[key];
      const modeRate = Object.keys(rates).reduce((best, r) => rates[r] > rates[best] ? r : best, Object.keys(rates)[0]);
      const existing = existingMap[key];
      const row = {
        'STANDARD_RATE_ID': existing ? existing['STANDARD_RATE_ID'] : uuid(),
        'Outlet ID': outletId, 'SKU_ID': skuId, 'Standard Rate (Including Tax)': Number(modeRate),
        'Source': 'DERIVED_FROM_DAYBOOK', 'Effective From': '2026-07-01', 'Updated On': isoNow()
      };
      if (existing) { existingRepo.updateByPk(row['STANDARD_RATE_ID'], row); updated++; }
      else toInsert.push(row);
    });
    if (toInsert.length) existingRepo.bulkInsert(toInsert);
    this.invalidate();
    return { pairsFound: Object.keys(freq).length, inserted: toInsert.length, updated };
  }
}
