class DataSource {
  static ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

  static sheet(name) {
    const sh = this.ss().getSheetByName(name);
    if (!sh) throw new Error(`Missing sheet: ${name}. Run "Initialize Workbook" from the Swadraj DMS menu first.`);
    return sh;
  }

  static headers(sheetName) {
    const cacheKey = `HDR_${sheetName}`;
    const cached = CacheService.getScriptCache().get(cacheKey);
    if (cached) return JSON.parse(cached);

    const sh = this.sheet(sheetName);
    const lastCol = sh.getLastColumn();
    if (lastCol < 1) return [];

    const headers = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    CacheService.getScriptCache().put(cacheKey, JSON.stringify(headers), 300);
    return headers;
  }

  static clearHeaderCache(sheetName) {
    CacheService.getScriptCache().remove(`HDR_${sheetName}`);
  }
}
