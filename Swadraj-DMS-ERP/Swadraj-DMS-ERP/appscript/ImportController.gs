class ImportController {
  // Primary path: direct from the staging sheet tab, no text payload.
  static importSkuFromSheet() { return ImportService.importSkuFromSheet(); }
  static importOutletFromSheet() { return ImportService.importOutletFromSheet(); }
  static sheetUrls() { return ImportService.sheetUrls(); }

  // Secondary path: still available for menu-driven Drive-file imports.
  static importSkuCsv(csvText, fileName) { return ImportService.importSkuCsv(csvText, fileName); }
  static importOutletCsv(csvText, fileName) { return ImportService.importOutletCsv(csvText, fileName); }

  static history() { return ImportService.history(); }
}
